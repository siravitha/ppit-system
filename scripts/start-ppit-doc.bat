@echo off
cd /d c:\ppit-doc
node server/index.js >> data\ppit-doc-server.log 2>&1
