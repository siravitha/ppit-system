$taskName = "PPIT-Doc-Server"
$action = New-ScheduledTaskAction -Execute "cmd.exe" -Argument '/c "c:\ppit-doc\scripts\start-ppit-doc.bat"' -WorkingDirectory "c:\ppit-doc"
$trigger = New-ScheduledTaskTrigger -AtLogOn -User $env:USERNAME
$settings = New-ScheduledTaskSettingsSet -AllowStartIfOnBatteries -DontStopIfGoingOnBatteries -StartWhenAvailable -ExecutionTimeLimit (New-TimeSpan -Days 365)
Register-ScheduledTask -TaskName $taskName -Action $action -Trigger $trigger -Settings $settings -Description "Auto-start PPIT Doc Node.js Server at logon" -Force | Out-Null
Get-ScheduledTask -TaskName $taskName | Select-Object TaskName, State
