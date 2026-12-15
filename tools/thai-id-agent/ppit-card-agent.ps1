# PPIT Card Agent - Local Windows Smart Card Bridge for Thai National ID (PC/SC)
# Runs strictly on http://127.0.0.1:47891 and reads ONLY the 13-digit CID in RAM (never saves to disk).

param(
  [int]$Port = 47891
)

$ErrorActionPreference = 'Stop'

$csharpSource = @'
using System;
using System.Collections.Generic;
using System.Runtime.InteropServices;
using System.Text;

public class PpitThaiIdReader {
    private const uint SCARD_SCOPE_USER = 0;
    private const uint SCARD_SHARE_SHARED = 2;
    private const uint SCARD_PROTOCOL_T0 = 1;
    private const uint SCARD_PROTOCOL_T1 = 2;
    private const uint SCARD_LEAVE_CARD = 0;

    [StructLayout(LayoutKind.Sequential)]
    private struct SCARD_IO_REQUEST {
        public uint dwProtocol;
        public uint cbPciLength;
    }

    [DllImport("winscard.dll")]
    private static extern int SCardEstablishContext(uint dwScope, IntPtr pvReserved1, IntPtr pvReserved2, out IntPtr phContext);

    [DllImport("winscard.dll")]
    private static extern int SCardReleaseContext(IntPtr hContext);

    [DllImport("winscard.dll", CharSet = CharSet.Unicode)]
    private static extern int SCardListReaders(IntPtr hContext, string mszGroups, byte[] mszReaders, ref uint pcchReaders);

    [DllImport("winscard.dll", CharSet = CharSet.Unicode)]
    private static extern int SCardConnect(IntPtr hContext, string szReader, uint dwShareMode, uint dwPreferredProtocols, out IntPtr phCard, out uint pdwActiveProtocol);

    [DllImport("winscard.dll")]
    private static extern int SCardDisconnect(IntPtr hCard, uint dwDisposition);

    [DllImport("winscard.dll")]
    private static extern int SCardTransmit(IntPtr hCard, ref SCARD_IO_REQUEST pioSendPci, byte[] pbSendBuffer, int cbSendLength, IntPtr pioRecvPci, byte[] pbRecvBuffer, ref int pcbRecvLength);

    public static string[] ListReaders() {
        IntPtr ctx;
        int rc = SCardEstablishContext(SCARD_SCOPE_USER, IntPtr.Zero, IntPtr.Zero, out ctx);
        if (rc != 0) throw new Exception("SCardEstablishContext failed: 0x" + rc.ToString("X"));
        try {
            uint pcch = 0;
            rc = SCardListReaders(ctx, null, null, ref pcch);
            if (rc != 0 || pcch == 0) return new string[0];
            byte[] buf = new byte[pcch * 2];
            rc = SCardListReaders(ctx, null, buf, ref pcch);
            if (rc != 0) return new string[0];
            string multi = Encoding.Unicode.GetString(buf);
            List<string> list = new List<string>();
            foreach (string s in multi.Split('\0')) {
                if (!string.IsNullOrEmpty(s)) list.Add(s);
            }
            return list.ToArray();
        } finally {
            SCardReleaseContext(ctx);
        }
    }

    private static byte[] Transmit(IntPtr hCard, uint activeProto, byte[] apdu) {
        SCARD_IO_REQUEST pci = new SCARD_IO_REQUEST();
        pci.dwProtocol = activeProto;
        pci.cbPciLength = 8;
        byte[] recv = new byte[258];
        int recvLen = recv.Length;
        int rc = SCardTransmit(hCard, ref pci, apdu, apdu.Length, IntPtr.Zero, recv, ref recvLen);
        if (rc != 0) throw new Exception("SCardTransmit failed: 0x" + rc.ToString("X"));
        byte[] outBytes = new byte[recvLen];
        Array.Copy(recv, outBytes, recvLen);
        return outBytes;
    }

    private static byte[] SendWithGetResponse(IntPtr hCard, uint activeProto, byte[] apdu) {
        byte[] res = Transmit(hCard, activeProto, apdu);
        if (res.Length >= 2 && res[res.Length - 2] == 0x61) {
            byte len = res[res.Length - 1];
            byte[] getResp = new byte[] { 0x00, 0xC0, 0x00, 0x00, len };
            return Transmit(hCard, activeProto, getResp);
        }
        return res;
    }

    public static Dictionary<string, string> ReadCid() {
        string[] readers = ListReaders();
        if (readers.Length == 0) {
            throw new Exception("NO_READER");
        }

        IntPtr ctx;
        int rc = SCardEstablishContext(SCARD_SCOPE_USER, IntPtr.Zero, IntPtr.Zero, out ctx);
        if (rc != 0) throw new Exception("SCardEstablishContext failed: 0x" + rc.ToString("X"));

        try {
            string lastErr = "NO_CARD";
            foreach (string readerName in readers) {
                IntPtr hCard;
                uint activeProto;
                rc = SCardConnect(ctx, readerName, SCARD_SHARE_SHARED, SCARD_PROTOCOL_T0 | SCARD_PROTOCOL_T1, out hCard, out activeProto);
                if (rc != 0) {
                    lastErr = "NO_CARD";
                    continue;
                }
                try {
                    // SELECT Thai Ministry of Interior Applet
                    byte[] selectCmd = new byte[] { 0x00, 0xA4, 0x04, 0x00, 0x08, 0xA0, 0x00, 0x00, 0x00, 0x54, 0x48, 0x00, 0x01 };
                    byte[] selRes = SendWithGetResponse(hCard, activeProto, selectCmd);
                    if (selRes.Length < 2 || !(selRes[selRes.Length - 2] == 0x90 && selRes[selRes.Length - 1] == 0x00)) {
                        lastErr = "NOT_THAI_ID";
                        continue;
                    }

                    // READ CID (13 bytes at 00 04)
                    byte[] cidCmd = new byte[] { 0x80, 0xB0, 0x00, 0x04, 0x02, 0x00, 0x0D };
                    byte[] cidRes = SendWithGetResponse(hCard, activeProto, cidCmd);
                    if (cidRes.Length >= 15 && cidRes[cidRes.Length - 2] == 0x90 && cidRes[cidRes.Length - 1] == 0x00) {
                        string rawCid = Encoding.ASCII.GetString(cidRes, 0, 13).Trim();
                        Dictionary<string, string> d = new Dictionary<string, string>();
                        d["cid"] = rawCid;
                        d["reader"] = readerName;
                        return d;
                    }
                    lastErr = "READ_FAILED";
                } finally {
                    SCardDisconnect(hCard, SCARD_LEAVE_CARD);
                }
            }
            throw new Exception(lastErr);
        } finally {
            SCardReleaseContext(ctx);
        }
    }
}
'@

Add-Type -TypeDefinition $csharpSource -Language CSharp

function Test-AllowedOrigin {
    param([string]$Origin)
    if ([string]::IsNullOrWhiteSpace($Origin)) { return $true }
    $allowed = @(
        'https://183.89.207.216:3443',
        'http://localhost',
        'https://localhost',
        'http://127.0.0.1',
        'https://127.0.0.1'
    )
    if ($env:PPIT_ALLOWED_ORIGINS) {
        $extra = $env:PPIT_ALLOWED_ORIGINS -split ','
        foreach ($item in $extra) {
            $trimmed = $item.Trim()
            if ($trimmed) { $allowed += $trimmed }
        }
    }
    foreach ($prefix in $allowed) {
        if ($Origin -eq $prefix -or $Origin.StartsWith($prefix + ':')) {
            return $true
        }
    }
    if ($Origin -match '^https://([a-zA-Z0-9-]+\.)+duckdns\.org(:\d+)?$') {
        return $true
    }
    return $false
}

function Write-JsonResponse {
    param(
        $Response,
        [int]$StatusCode,
        [hashtable]$Payload,
        [string]$Origin
    )
    $Response.StatusCode = $StatusCode
    $Response.ContentType = 'application/json; charset=utf-8'
    if ($Origin) {
        $Response.Headers['Access-Control-Allow-Origin'] = $Origin
        $Response.Headers['Vary'] = 'Origin'
        $Response.Headers['Access-Control-Allow-Methods'] = 'GET, OPTIONS'
        $Response.Headers['Access-Control-Allow-Headers'] = 'Content-Type'
        $Response.Headers['Access-Control-Allow-Private-Network'] = 'true'
    }
    $json = $Payload | ConvertTo-Json -Compress -Depth 4
    $bytes = [System.Text.Encoding]::UTF8.GetBytes($json)
    $Response.ContentLength64 = $bytes.Length
    $Response.OutputStream.Write($bytes, 0, $bytes.Length)
    $Response.OutputStream.Close()
}

$listener = New-Object System.Net.HttpListener
$prefix = "http://127.0.0.1:$Port/"
$listener.Prefixes.Add($prefix)
$listener.Start()

Write-Host "==========================================================" -ForegroundColor Cyan
Write-Host "  PPIT Card Agent (Thai National ID Smart Card Bridge)" -ForegroundColor Cyan
Write-Host "  Listening on $prefix" -ForegroundColor Green
Write-Host "  Keep this window open while using Smart Card Login/Sign." -ForegroundColor Gray
Write-Host "  Press Ctrl+C to stop." -ForegroundColor Gray
Write-Host "==========================================================" -ForegroundColor Cyan

try {
    while ($listener.IsListening) {
        $ctx = $listener.GetContext()
        $req = $ctx.Request
        $res = $ctx.Response
        $origin = $req.Headers['Origin']

        if (-not (Test-AllowedOrigin -Origin $origin)) {
            Write-JsonResponse -Response $res -StatusCode 403 -Payload @{ ok = $false; error = 'Origin not allowed' } -Origin ''
            continue
        }

        if ($req.HttpMethod -eq 'OPTIONS') {
            $res.StatusCode = 204
            if ($origin) {
                $res.Headers['Access-Control-Allow-Origin'] = $origin
                $res.Headers['Access-Control-Allow-Methods'] = 'GET, OPTIONS'
                $res.Headers['Access-Control-Allow-Headers'] = 'Content-Type'
                $res.Headers['Access-Control-Allow-Private-Network'] = 'true'
            }
            $res.Close()
            continue
        }

        $path = $req.Url.AbsolutePath
        if ($path -eq '/health') {
            $readers = @()
            try { $readers = [PpitThaiIdReader]::ListReaders() } catch { $readers = @() }
            Write-JsonResponse -Response $res -StatusCode 200 -Payload @{
                ok = $true
                agent = 'ppit-card-agent'
                version = '1.0.0'
                readers = $readers
            } -Origin $origin
            continue
        }

        if ($path -eq '/read-cid') {
            try {
                $info = [PpitThaiIdReader]::ReadCid()
                $cid = $info['cid']
                $last4 = $cid.Substring($cid.Length - 4)
                Write-JsonResponse -Response $res -StatusCode 200 -Payload @{
                    ok = $true
                    cid = $cid
                    last4 = $last4
                    reader = $info['reader']
                } -Origin $origin
            } catch {
                $code = $_.Exception.Message
                if ($_.Exception.InnerException) {
                    $code = $_.Exception.InnerException.Message
                }
                $msg = 'Unable to read Smart Card'
                if ($code -match 'NO_READER') { $msg = 'ไม่พบเครื่องอ่านบัตร Smart Card ที่เชื่อมต่ออยู่' }
                elseif ($code -match 'NO_CARD') { $msg = 'กรุณาเสียบบัตรประชาชนลงในเครื่องอ่านให้สนิทแล้วลองใหม่' }
                elseif ($code -match 'NOT_THAI_ID') { $msg = 'บัตรที่เสียบอยู่ไม่ใช่บัตรประชาชนไทย หรือชิปอ่านไม่สำเร็จ' }
                elseif ($code -match 'READ_FAILED') { $msg = 'อ่านข้อมูลจากชิปบัตรประชาชนไม่สำเร็จ กรุณาเช็ดหน้าสัมผัสชิปแล้วลองใหม่' }
                Write-JsonResponse -Response $res -StatusCode 400 -Payload @{
                    ok = $false
                    code = $code
                    error = $msg
                } -Origin $origin
            }
            continue
        }

        Write-JsonResponse -Response $res -StatusCode 404 -Payload @{ ok = $false; error = 'Not found' } -Origin $origin
    }
} finally {
    $listener.Stop()
}
