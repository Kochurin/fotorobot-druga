' Starts the bot hidden; does nothing if it is already running. Log: bot.log
Set fso = CreateObject("Scripting.FileSystemObject")
Set sh = CreateObject("WScript.Shell")
dir = fso.GetParentFolderName(WScript.ScriptFullName)
Set wmi = GetObject("winmgmts:\\.\root\cimv2")
For Each p In wmi.ExecQuery("SELECT CommandLine FROM Win32_Process WHERE Name='python.exe'")
    If Not IsNull(p.CommandLine) Then
        If InStr(1, p.CommandLine, dir & "\main.py", 1) > 0 Then WScript.Quit
    End If
Next
sh.Run "cmd /c python """ & dir & "\main.py"" 2> """ & dir & "\bot.log""", 0, False
