"""Логика без Telegram: проверка initData и лица, имена, база, лимиты. Тестируется без токена."""
import hashlib, hmac, json, re, secrets, sqlite3, time, unicodedata
from urllib.parse import parse_qsl

ALPHABET = "abcdefghijklmnopqrstuvwxyz234567"
# Сколько деталей в каждом списке src/parts.js (тест сверяет с JS)
PART_COUNTS = (12, 22, 16, 12, 14, 16, 12, 11, 7)
MARKS, SKINS, HAIRS = 16, 8, 12
NAME_MAX, ALBUM_MAX = 20, 60
RID = re.compile(r"[a-z2-7]{10}")
BAD = re.compile(r"ху[йяюеё]|пизд|бля[дт]|\bбля\b|\b(?:за|вы|на|по|отъ|разъ|долбо|у)?[её]б[аоу]|\bсук[аи]\b|пид[оа]р|муд[аи]к|залуп|гандон", re.I)


class Refused(Exception):
    def __init__(self, code, status=400):
        super().__init__(code)
        self.code, self.status = code, status


def clean_name(raw):
    s = unicodedata.normalize("NFC", str(raw or ""))
    s = "".join(" " if unicodedata.category(c)[0] == "C" or c in "\u2028\u2029" else c for c in s)
    s = re.sub(r"(https?://|www\.|t\.me/)\S*", " ", s, flags=re.I)
    s = re.sub(r"\b[\w-]+\.(ru|com|org|net|me|рф|io|su)\b\S*", " ", s, flags=re.I)
    s = " ".join(re.sub(r"[<>@]", "", s).split())[:NAME_MAX].strip()
    return "" if BAD.search(s) else s


def valid_face(code):
    """Тот же формат, что в src/face.js: 24 байта в base32."""
    if not isinstance(code, str) or len(code) != 39 or any(c not in ALPHABET for c in code):
        return False
    acc = n = 0
    b = []
    for c in code:
        acc = (acc << 5) | ALPHABET.index(c)
        n += 5
        if n >= 8:
            n -= 8
            b.append(acc >> n & 255)
            acc &= (1 << n) - 1
    if acc or len(b) != 24 or b[0] != 1:
        return False
    crc = 0
    for x in b[:23]:
        crc ^= x
        for _ in range(8):
            crc = ((crc << 1) ^ 7) & 255 if crc & 128 else (crc << 1) & 255
    if crc != b[23]:
        return False
    for i, count in enumerate(PART_COUNTS):
        v = b[1 + i * 2] << 8 | b[2 + i * 2]
        if v >> 10 >= count or v & 1023 > 728:
            return False
    return (b[19] << 8 | b[20]) < 1 << MARKS and b[21] < SKINS and b[22] < HAIRS


def check_init_data(raw, token, max_age=86400, now=None):
    """Подпись Mini App: https://core.telegram.org/bots/webapps#validating-data-received-via-the-mini-app"""
    try:
        pairs = parse_qsl(raw, keep_blank_values=True, strict_parsing=True, errors="strict")
        fields = dict(pairs)
        if not token or len(fields) != len(pairs):
            raise ValueError
        got = fields.pop("hash")
        key = hmac.new(b"WebAppData", token.encode(), hashlib.sha256).digest()
        check = "\n".join(f"{k}={fields[k]}" for k in sorted(fields))
        want = hmac.new(key, check.encode(), hashlib.sha256).hexdigest()
        if not hmac.compare_digest(want.encode(), got.encode()):
            raise ValueError
        if (now or time.time()) - int(fields["auth_date"]) > max_age:
            raise ValueError
        user = json.loads(fields["user"])
        return {"id": int(user["id"]), "name": clean_name(user.get("first_name"))}
    except (ValueError, KeyError, TypeError, AttributeError):
        raise Refused("auth", 401) from None


class Limiter:
    """Счётчик в памяти: не больше limit действий за window секунд."""

    def __init__(self, clock=time.monotonic):
        self.clock, self.hits = clock, {}

    def check(self, key, limit, window):
        now = self.clock()
        if len(self.hits) > 10000:
            self.hits = {k: v for k, v in self.hits.items() if v and now - v[-1] < 86400}
        recent = [t for t in self.hits.get(key, []) if now - t < window]
        if len(recent) >= limit:
            self.hits[key] = recent
            raise Refused("rate", 429)
        self.hits[key] = recent + [now]


class Store:
    def __init__(self, path=":memory:"):
        self.db = sqlite3.connect(path, check_same_thread=False)
        self.db.executescript("""
          PRAGMA secure_delete=ON;
          CREATE TABLE IF NOT EXISTS owners(user INTEGER PRIMARY KEY, rid TEXT UNIQUE NOT NULL, name TEXT NOT NULL);
          CREATE TABLE IF NOT EXISTS versions(id INTEGER PRIMARY KEY AUTOINCREMENT, owner INTEGER NOT NULL,
            sender INTEGER NOT NULL, face TEXT NOT NULL, sender_name TEXT NOT NULL, created INTEGER NOT NULL,
            UNIQUE(owner, sender, face));
          CREATE TABLE IF NOT EXISTS blocks(owner INTEGER, sender INTEGER, PRIMARY KEY(owner, sender));
        """)

    def _one(self, sql, *args):
        return self.db.execute(sql, args).fetchone()

    @staticmethod
    def _rid():
        return "".join(secrets.choice(ALPHABET) for _ in range(10))

    def request(self, user, name):
        with self.db:
            self.db.execute("INSERT INTO owners VALUES(?,?,?) ON CONFLICT(user) DO UPDATE SET name=excluded.name",
                            (user, self._rid(), clean_name(name)))
        return self.mine(user)

    def rotate(self, user):
        with self.db:
            self.db.execute("UPDATE owners SET rid=? WHERE user=?", (self._rid(), user))
        return self.mine(user)

    def mine(self, user):
        row = self._one("SELECT rid, name FROM owners WHERE user=?", user)
        rows = self.db.execute("SELECT id, face, sender_name FROM versions WHERE owner=? ORDER BY id", (user,))
        out = {"list": [{"id": i, "face": f, "from": n} for i, f, n in rows]}
        if row:
            out.update(rid=row[0], name=row[1])
        return out

    def owner_of(self, rid, sender):
        row = self._one("SELECT user, name FROM owners WHERE rid=?", rid) if RID.fullmatch(rid or "") else None
        if not row:
            raise Refused("gone", 404)
        if row[0] == sender:
            raise Refused("self")
        # Заблокированный не должен узнать о блокировке: для него просьба просто закрыта.
        if self._one("SELECT 1 FROM blocks WHERE owner=? AND sender=?", row[0], sender):
            raise Refused("gone", 404)
        return {"user": row[0], "name": row[1]}

    def answer(self, rid, sender, sender_name, face):
        owner = self.owner_of(rid, sender)["user"]
        if not valid_face(face):
            raise Refused("face")
        if self._one("SELECT 1 FROM versions WHERE owner=? AND sender=? AND face=?", owner, sender, face):
            return owner, False
        if self._one("SELECT COUNT(*) FROM versions WHERE owner=? AND sender=?", owner, sender)[0] >= 3:
            raise Refused("rate", 429)
        if self._one("SELECT COUNT(*) FROM versions WHERE owner=?", owner)[0] >= ALBUM_MAX:
            raise Refused("full", 409)
        with self.db:
            self.db.execute("INSERT INTO versions(owner, sender, face, sender_name, created) VALUES(?,?,?,?,?)",
                            (owner, sender, face, clean_name(sender_name), int(time.time())))
        return owner, True

    def delete(self, user, version_id, block=False):
        row = self._one("SELECT sender FROM versions WHERE id=? AND owner=?", version_id, user)
        if not row:
            return False
        with self.db:
            if block:
                self.db.execute("INSERT OR IGNORE INTO blocks VALUES(?,?)", (user, row[0]))
                self.db.execute("DELETE FROM versions WHERE owner=? AND sender=?", (user, row[0]))
            else:
                self.db.execute("DELETE FROM versions WHERE id=?", (version_id,))
        return True

    def wipe(self, user):
        """Всё своё: ссылка, полученные и отправленные портреты, свой список блокировок.
        Чужие блокировки этого человека остаются, иначе их обходили бы удалением данных."""
        with self.db:
            self.db.execute("DELETE FROM owners WHERE user=?", (user,))
            self.db.execute("DELETE FROM versions WHERE owner=? OR sender=?", (user, user))
            self.db.execute("DELETE FROM blocks WHERE owner=?", (user,))
