; Removes the "Start with Windows" entry the app wrote. An update also runs the uninstaller, and
; must keep the user's choice.
!macro customUnInstall
  ${ifNot} ${isUpdated}
    DeleteRegValue HKCU "Software\Microsoft\Windows\CurrentVersion\Run" "com.poscloud.desktop"
  ${endIf}
!macroend
