@echo off
title Evolved
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0server.ps1" -Open
if errorlevel 1 timeout /t 5 >nul
