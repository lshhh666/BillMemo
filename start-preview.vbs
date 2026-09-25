Option Explicit

Dim base, sh, fso, logFile, rc
base = "C:\Users\lishenghui\Desktop\desk\claude\BillMemo"
Set sh = CreateObject("WScript.Shell")
Set fso = CreateObject("Scripting.FileSystemObject")
sh.CurrentDirectory = base
Set logFile = fso.OpenTextFile(base & "\run-log.txt", 2, True)
logFile.WriteLine "=== start " & Now & " ==="

' 1) detect Node.js / npm by exit code, locale independent
rc = sh.Run("cmd /c where node > nul 2>&1", 0, True)
If rc <> 0 Then
  logFile.WriteLine "NODE_NOT_FOUND"
  logFile.Close
  MsgBox "Node.js was NOT found on this computer." & vbCrLf & vbCrLf & _
         "1. Open https://nodejs.org and download the LTS version" & vbCrLf & _
         "2. Install it (keep clicking Next)" & vbCrLf & _
         "3. Double-click this file again", 48, "PureCash Preview"
  WScript.Quit
End If

rc = sh.Run("cmd /c where npm > nul 2>&1", 0, True)
If rc <> 0 Then
  logFile.WriteLine "NPM_NOT_FOUND"
  logFile.Close
  MsgBox "npm was NOT found (Node.js install may be broken). Please reinstall Node.js LTS from https://nodejs.org", 48, "PureCash Preview"
  WScript.Quit
End If

sh.Run "cmd /c (node -v & npm -v) > env.txt 2>&1", 0, True
If fso.FileExists(base & "\env.txt") Then
  logFile.WriteLine "--- versions ---"
  logFile.WriteLine fso.OpenTextFile(base & "\env.txt", 1).ReadAll
End If

' 2) install dependencies if missing (silent, logged to install-log.txt)
If Not fso.FolderExists(base & "\node_modules\expo-quick-actions") Then
  MsgBox "Dependencies need to be installed first." & vbCrLf & _
         "This runs silently and can take a few minutes." & vbCrLf & _
         "Please wait for the next message box.", 64, "PureCash Preview - Step 1/2"
  logFile.WriteLine "npm install begin " & Now
  sh.Run "cmd /c npm install > install-log.txt 2>&1", 0, True
  If Not fso.FolderExists(base & "\node_modules\expo-quick-actions") Then
    logFile.WriteLine "NPM_INSTALL_FAILED see install-log.txt"
    logFile.Close
    MsgBox "npm install FAILED." & vbCrLf & _
           "Tell the assistant - it will read install-log.txt in the project folder.", 48, "PureCash Preview"
    WScript.Quit
  End If
  logFile.WriteLine "npm install done " & Now
Else
  logFile.WriteLine "deps already installed, skip install"
End If

' 3) start proxy + expo in two visible windows
MsgBox "Starting servers now." & vbCrLf & _
       "TWO black windows will open - keep both open." & vbCrLf & _
       "Browser opens automatically in about 25 seconds." & vbCrLf & vbCrLf & _
       "If the EXPO window asks a question, type N and press Enter.", 64, "PureCash Preview - Step 2/2"

sh.Run "cmd /k title PureCash-PROXY-keep-open && node scripts\web-preview.js", 1, False
logFile.WriteLine "proxy window started " & Now
sh.Run "cmd /k title PureCash-EXPO-keep-open && npx expo start --port 8081", 1, False
logFile.WriteLine "expo window started " & Now

' 4) open default browser after warm-up
WScript.Sleep 25000
sh.Run "http://localhost:8082"
logFile.WriteLine "browser opened " & Now
logFile.Close
