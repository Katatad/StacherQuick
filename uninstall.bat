@echo off
rem Removes the Firefox helper registration. Then remove the add-on in Firefox and delete this folder.
reg delete "HKCU\Software\Mozilla\NativeMessagingHosts\com.stacherquick.host" /f >nul 2>&1
echo StacherQuick helper unregistered. Remove the add-on in Firefox (about:addons or about:debugging), then delete this folder.
pause
