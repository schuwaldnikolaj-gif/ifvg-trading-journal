@echo off
if not exist "%LOCALAPPDATA%\IFVG\Screenshots" mkdir "%LOCALAPPDATA%\IFVG\Screenshots"
explorer.exe "%LOCALAPPDATA%\IFVG\Screenshots"
