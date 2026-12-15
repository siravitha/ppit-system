@echo off
chcp 65001 >nul
echo =========================================================
echo   ติดตั้งให้ PPIT Doc เปิดทำงานอัตโนมัติเมื่อเปิดเครื่อง Windows
echo   (Windows Task Scheduler - ไม่ต้องดับเบิลคลิก start.bat เอง)
echo =========================================================
echo.
schtasks /Create /TN "PPIT-Doc-Server" /TR "cmd /c cd /d C:\ppit-doc && node server\index.js" /SC ONSTART /RU SYSTEM /RL HIGHEST /F
if %errorlevel%==0 (
  echo [สำเร็จ] ตั้งค่าเปิดอัตโนมัติแล้ว!
  echo กำลังทดสอบรันบริการ...
  schtasks /Run /TN "PPIT-Doc-Server"
) else (
  echo [ไม่สำเร็จ] กรุณาคลิกขวาที่ไฟล์นี้แล้วเลือก "Run as administrator"
)
echo.
pause
