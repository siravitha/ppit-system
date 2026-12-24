$content = Get-Content 'c:\ppit-system\ppit-sale\client\pages\InventoryPage.jsx' -Raw 
Set-Content 'c:\ppit-system\ppit-sale\client\pages\InventoryPage.jsx' -Value $content -Encoding UTF8 
