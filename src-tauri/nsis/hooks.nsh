; Install and uninstall hooks for the NSIS installer.
;
; The app stages nobi-hook.exe into %LOCALAPPDATA%\Nobi\bin at launch, so
; the installer never recorded it and the default uninstaller leaves it behind.
; The log lives in the same place and is ours too.
;
; Claude Code, Codex, Cursor and Gemini CLI: only Nobi's own hook entries are removed, via
; `nobi.exe --remove-hooks`, which keeps a dated backup next to each file and
; leaves every other setting and every other tool's hooks untouched. Uninstalling
; is the user asking for Nobi to go; dead entries would be worse than none.
;
; An update is not the user leaving. installer.nsi runs the old version's
; uninstaller with /UPDATE whenever a different version replaces it, and then the
; hooks, the relay, the log, "Start with Windows" and the data all stay.

; 1 when --remove-hooks failed: some hook may still point at the relay, so the
; relay and the log (which says why) stay.
Var nobi.HooksKept

; The app's name before 3.0: its folders, shortcuts and registry keys, and its
; programs and bundle id.
!define NOBI_OLD "Nobetci"
!define NOBI_OLD_EXE "nobetci"

; The Codex that Nobi fetches to talk through: VERSION in src-tauri/src/live/fetch.rs
; (a test there holds the two together).
!define NOBI_CODEX "0.180.0"

; 1 while an install from before 3.0 is still there (reinstalled next to Nobi, or
; one whose uninstaller failed): its relay and data are its own (nobi.FindOld).
Var nobi.OldThere

; The old install's folder once its uninstaller has run (NSIS_HOOK_PREINSTALL),
; empty otherwise.
Var nobi.Legacy

!macro nobi.FindOld
  StrCpy $nobi.OldThere 0
  ReadRegStr $R7 HKCU "Software\Microsoft\Windows\CurrentVersion\Uninstall\${NOBI_OLD}" "UninstallString"
  ${If} $R7 != ""
  ${OrIf} ${FileExists} "$LOCALAPPDATA\${NOBI_OLD}\${NOBI_OLD_EXE}.exe"
  ${OrIf} ${FileExists} "$LOCALAPPDATA\${NOBI_OLD}\uninstall.exe"
    StrCpy $nobi.OldThere 1
  ${EndIf}
  ClearErrors
!macroend

; Deletes everything in `dir` but the entries named `keep1` and `keep2`.
!macro nobi.EmptyFolderBut dir keep1 keep2
  FindFirst $R8 $R9 "${dir}\*"
  ${DoUntil} $R9 == ""
    ${If} $R9 != "."
    ${AndIf} $R9 != ".."
    ${AndIf} $R9 != "${keep1}"
    ${AndIf} $R9 != "${keep2}"
      RMDir /r "${dir}\$R9"
      Delete "${dir}\$R9"
    ${EndIf}
    FindNext $R8 $R9
  ${Loop}
  FindClose $R8
!macroend

; Before 3.0 the app had another name (NOBI_OLD), with its own folder, shortcuts
; and uninstaller. That install goes first, silently and as an update (/UPDATE):
; the move to the new name is not the user leaving, so its uninstaller leaves
; every agent's hook entries alone (Settings shows them as out of date, to be
; replaced through the reviewed diff), and its settings, rules, history and
; agenda stay in its folders under %APPDATA% and %LOCALAPPDATA%, where Nobi copies
; them from at its first start. What an update keeps for a version
; that never comes goes here: the shortcuts, the registry key that remembers
; the folder, "Start with Windows" and the ChatGPT Web bridge's registration
; (the extension now talks to io.github.tahap0l.nobi.chatgpt). The relay stays
; for the old hooks (see NSIS_HOOK_POSTINSTALL).
;
; The old installer asked for a folder; its registry key says which. "_?="
; runs the uninstaller in place, so ExecWait waits for it and its exit code
; counts. An uninstaller that failed stays, so Settings > Apps (or the next
; install) can try again.
!macro NSIS_HOOK_PREINSTALL
  SetShellVarContext current
  StrCpy $nobi.Legacy ""
  ReadRegStr $R0 HKCU "Software\tahap0l\${NOBI_OLD}" ""
  ${If} $R0 == ""
  ${OrIfNot} ${FileExists} "$R0\uninstall.exe"
    StrCpy $R0 "$LOCALAPPDATA\${NOBI_OLD}"
  ${EndIf}
  ${If} ${FileExists} "$R0\uninstall.exe"
    DetailPrint "$(nobiRemovingOld)"
    ClearErrors
    ExecWait '"$R0\uninstall.exe" /S /UPDATE _?=$R0' $0
    ${If} ${Errors}
    ${OrIf} $0 <> 0
    ${OrIf} ${FileExists} "$R0\${NOBI_OLD_EXE}.exe"
      DetailPrint "$(nobiOldNotRemoved)"
    ${Else}
      StrCpy $nobi.Legacy $R0
      Delete "$R0\uninstall.exe"
      ; Only when empty: the default folder holds the old install's history too.
      RMDir "$R0"
      DeleteRegKey HKCU "Software\tahap0l\${NOBI_OLD}"

      !insertmacro IsShortcutTarget "$SMPROGRAMS\${NOBI_OLD}.lnk" "$nobi.Legacy\${NOBI_OLD_EXE}.exe"
      Pop $0
      ${If} $0 = 1
        !insertmacro UnpinShortcut "$SMPROGRAMS\${NOBI_OLD}.lnk"
        Delete "$SMPROGRAMS\${NOBI_OLD}.lnk"
      ${EndIf}
      !insertmacro IsShortcutTarget "$DESKTOP\${NOBI_OLD}.lnk" "$nobi.Legacy\${NOBI_OLD_EXE}.exe"
      Pop $0
      ${If} $0 = 1
        !insertmacro UnpinShortcut "$DESKTOP\${NOBI_OLD}.lnk"
        Delete "$DESKTOP\${NOBI_OLD}.lnk"
      ${EndIf}

      ; Nobi makes its own entry at its first start when the copied setting
      ; asks for it. Without administrator rights the HKLM ones fail quietly.
      DeleteRegValue HKCU "Software\Microsoft\Windows\CurrentVersion\Run" "${NOBI_OLD}"
      DeleteRegValue HKCU "Software\Microsoft\Windows\CurrentVersion\Explorer\StartupApproved\Run" "${NOBI_OLD}"
      DeleteRegValue HKLM "Software\Microsoft\Windows\CurrentVersion\Run" "${NOBI_OLD}"
      DeleteRegValue HKLM "Software\Microsoft\Windows\CurrentVersion\Explorer\StartupApproved\Run" "${NOBI_OLD}"

      DeleteRegKey HKCU "Software\Google\Chrome\NativeMessagingHosts\io.github.tahap0l.${NOBI_OLD_EXE}.chatgpt"
      DeleteRegKey HKCU "Software\Microsoft\Edge\NativeMessagingHosts\io.github.tahap0l.${NOBI_OLD_EXE}.chatgpt"
      Delete "$LOCALAPPDATA\${NOBI_OLD}\chatgpt-native-host-Chrome.json"
      Delete "$LOCALAPPDATA\${NOBI_OLD}\chatgpt-native-host-Edge.json"
    ${EndIf}
    ClearErrors
  ${EndIf}
!macroend

!macro NSIS_HOOK_POSTINSTALL
  ; Put the relay where the hooks point right away; the app does the same at
  ; every launch. Uninstallers up to 2.4.1 delete it even during an update, and
  ; every hook would fail until Nobi started again.
  SetShellVarContext current
  CreateDirectory "$LOCALAPPDATA\Nobi\bin"
  CopyFiles /SILENT "$INSTDIR\nobi-hook.exe" "$LOCALAPPDATA\Nobi\bin"
  ; A hook running right now holds the old copy open; that copy is fine to keep.
  ClearErrors

  ; Hooks written before 3.0 run the relay in the old install's folder until they
  ; are replaced through the reviewed diff. Uninstallers up to 2.4.1 delete
  ; that relay even in an update, and Cursor refuses every command whose hook
  ; program is missing, so the current relay goes there under the old name: it
  ; never looks at its own path, and it reaches Nobi. A copy that is still there
  ; gets the current relay's bytes at every start of Nobi (hooks::ensure_hook_exe).
  ${If} $nobi.Legacy != ""
  ${AndIf} ${FileExists} "$LOCALAPPDATA\${NOBI_OLD}\*.*"
  ${AndIfNot} ${FileExists} "$LOCALAPPDATA\${NOBI_OLD}\bin\${NOBI_OLD_EXE}-hook.exe"
    CreateDirectory "$LOCALAPPDATA\${NOBI_OLD}\bin"
    CopyFiles /SILENT "$INSTDIR\nobi-hook.exe" "$LOCALAPPDATA\${NOBI_OLD}\bin"
    Rename "$LOCALAPPDATA\${NOBI_OLD}\bin\nobi-hook.exe" "$LOCALAPPDATA\${NOBI_OLD}\bin\${NOBI_OLD_EXE}-hook.exe"
    ClearErrors
  ${EndIf}
!macroend

; installer.nsi inserts this after asking about a running Nobi, so Cancel
; there leaves everything as it was.
!macro NSIS_HOOK_PREUNINSTALL
  StrCpy $nobi.HooksKept 0
  ${If} $UpdateMode <> 1
    !insertmacro nobi.FindOld
    ; Take Nobi's entries out of ~/.claude/settings.json and the Codex and
    ; Cursor hooks.json files (with dated backups) while the relay is still
    ; there; otherwise each tool would report a missing hook command.
    ClearErrors
    ExecWait '"$INSTDIR\nobi.exe" --remove-hooks' $0
    ${If} ${Errors}
    ${OrIf} $0 <> 0
      StrCpy $nobi.HooksKept 1
      DetailPrint "$(nobiHooksKeptDetail)"
      ; Not in an unattended (/P or /S) run, which nobody is there to answer.
      ${If} $PassiveMode <> 1
        MessageBox MB_ICONEXCLAMATION|MB_OK "$(nobiHooksKept)" /SD IDOK
      ${EndIf}
    ${Else}
      RMDir /r "$LOCALAPPDATA\Nobi\bin"
      Delete "$LOCALAPPDATA\Nobi\nobi.log"
      ; --remove-hooks takes the entries from before 3.0 out too, so nothing runs
      ; the relay NSIS_HOOK_POSTINSTALL left under the old name any more.
      ${If} $nobi.OldThere = 0
        RMDir /r "$LOCALAPPDATA\${NOBI_OLD}\bin"
      ${EndIf}
    ${EndIf}
  ${EndIf}
!macroend

!macro NSIS_HOOK_POSTUNINSTALL
  ${If} $UpdateMode <> 1
    ; "Start with Windows" from a run with administrator rights is written to
    ; the machine-wide Run key, which the template leaves behind. Without those
    ; rights these fail quietly. Task Manager keeps its own switch next to each.
    DeleteRegValue HKCU "Software\Microsoft\Windows\CurrentVersion\Explorer\StartupApproved\Run" "${PRODUCTNAME}"
    DeleteRegValue HKLM "Software\Microsoft\Windows\CurrentVersion\Run" "${PRODUCTNAME}"
    DeleteRegValue HKLM "Software\Microsoft\Windows\CurrentVersion\Explorer\StartupApproved\Run" "${PRODUCTNAME}"
    ClearErrors

    ; The ChatGPT Web bridge, if integrations\chatgpt-web\register-windows.ps1
    ; was run: Chrome's and Edge's per-user native-messaging keys and the two
    ; manifests they point to, as unregister-windows.ps1 removes them. Nobi
    ; is leaving, so its bridge goes too, even when the relay stays for hooks
    ; that could not be removed. Missing keys and files are fine.
    SetShellVarContext current
    DeleteRegKey HKCU "Software\Google\Chrome\NativeMessagingHosts\io.github.tahap0l.nobi.chatgpt"
    DeleteRegKey HKCU "Software\Microsoft\Edge\NativeMessagingHosts\io.github.tahap0l.nobi.chatgpt"
    Delete "$LOCALAPPDATA\Nobi\chatgpt-native-host-Chrome.json"
    Delete "$LOCALAPPDATA\Nobi\chatgpt-native-host-Edge.json"
    ClearErrors

    ; The Codex that Nobi fetched to talk through (live/fetch.rs), finished or not:
    ; 400 MB that nobody else uses. Its sign-in stays with the rest of the data.
    ; Only what Nobi has put there, by its name; and nothing where the folder is a
    ; link, because behind that lies one of the user's own.
    ${GetFileAttributes} "$LOCALAPPDATA\Nobi\codex" "REPARSE_POINT" $R8
    ${If} $R8 != 1
      RMDir /r "$LOCALAPPDATA\Nobi\codex\${NOBI_CODEX}"
      RMDir /r "$LOCALAPPDATA\Nobi\codex\${NOBI_CODEX}.part"
      Delete "$LOCALAPPDATA\Nobi\codex\${NOBI_CODEX}.tgz.part"
      ; Only when empty.
      RMDir "$LOCALAPPDATA\Nobi\codex"
    ${EndIf}
    ; What a Codex was writing down for itself when Nobi was ended (live/notes.rs).
    ${GetFileAttributes} "$LOCALAPPDATA\Nobi\codex-notes" "REPARSE_POINT" $R8
    ${If} $R8 != 1
      RMDir /r "$LOCALAPPDATA\Nobi\codex-notes"
    ${EndIf}
    ClearErrors

    ; "Delete the application data": the template removes only the WebView's
    ; folders, named after the bundle id. Nobi's settings, agenda, history
    ; and log are in %APPDATA%\Nobi and %LOCALAPPDATA%\Nobi.
    ${If} $DeleteAppDataCheckboxState = 1
      SetShellVarContext current
      RMDir /r "$APPDATA\Nobi"
      ${If} $nobi.HooksKept = 1
        ; Everything but the relay and the log (see NSIS_HOOK_PREUNINSTALL).
        !insertmacro nobi.EmptyFolderBut "$LOCALAPPDATA\Nobi" "bin" "nobi.log"
      ${Else}
        RMDir /r "$LOCALAPPDATA\Nobi"
      ${EndIf}

      ; The old install's data Nobi copied its own from at its first start, and
      ; the old WebView's folders, unless an old install still uses them. With
      ; hooks that could not be removed, the old relay stays for them too.
      ${If} $nobi.OldThere = 0
        RMDir /r "$APPDATA\${NOBI_OLD}"
        RMDir /r "$APPDATA\io.github.tahap0l.${NOBI_OLD_EXE}"
        RMDir /r "$LOCALAPPDATA\io.github.tahap0l.${NOBI_OLD_EXE}"
        ${If} $nobi.HooksKept = 1
          !insertmacro nobi.EmptyFolderBut "$LOCALAPPDATA\${NOBI_OLD}" "bin" "bin"
        ${Else}
          RMDir /r "$LOCALAPPDATA\${NOBI_OLD}"
        ${EndIf}
      ${EndIf}
    ${EndIf}
  ${EndIf}
!macroend

; ── Look ─────────────────────────────────────────────────────────────────────
; Included before the pages, so these shape every page of the installer: dark
; welcome and finish pages and header in Nobi's colours, with the owl. The
; pictures come from scripts/installer-art.mjs; installer-ui.nsh animates them.

!define NOBI_NSIS "${__FILEDIR__}"
!define NOBI_ART "${__FILEDIR__}\art"
; PAGE in src/baykus/installer-art.ts.
!define MUI_BGCOLOR "120B2E"
!define MUI_TEXTCOLOR "F2F2F5"
!define MUI_HEADERIMAGE_RIGHT
!define MUI_WELCOMEFINISHPAGE_BITMAP_STRETCH FitControl
!define MUI_HEADERIMAGE_BITMAP_STRETCH FitControl
!define MUI_WELCOMEPAGE_TITLE "$(nobiWelcomeTitle)"
!define MUI_WELCOMEPAGE_TEXT "$(nobiWelcomeText)"
!define MUI_FINISHPAGE_TITLE "$(nobiFinishTitle)"
!define MUI_FINISHPAGE_TEXT "$(nobiFinishText)"
