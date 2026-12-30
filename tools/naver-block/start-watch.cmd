@echo off
chcp 65001 >nul
title Mongcastle auto block
node "%~dp0watch.mjs"
pause
