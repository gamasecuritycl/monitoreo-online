@echo off
title GAMA SEGURIDAD - Preconfigurador Automatico MikroTik (1 Clic)
color 0B
powershell -NoProfile -ExecutionPolicy Bypass -Command "$c = Get-Content -LiteralPath '%~f0' -Raw; $tag = '###POWERSHELL_START###'; $i = $c.LastIndexOf($tag); Invoke-Expression ($c.Substring($i + $tag.Length))"
pause
exit /b

###POWERSHELL_START###
$ErrorActionPreference = 'Stop'
[Net.ServicePointManager]::SecurityProtocol = [Net.SecurityProtocolType]::Tls12

$DO_IP = '137.184.214.22'
$DO_WG_PUB = 'YKaaDFfITCrDr9RGnr/AqHQszb93l8OHcwF8XNO1qRI='
$DO_URL = 'https://137-184-214-22.sslip.io'
$SUPA_URL = 'https://onxwyrwmpjxtwlmjrosr.supabase.co/rest/v1/integra_santiago_silia?id=eq.__VIDEO_VERIFICACION_CAMERAS__'
$SUPA_KEY = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6Im9ueHd5cndtcGp4dHdsbWpyb3NyIiwicm9sZSI6InNlcnZpY2Vfcm9sZSIsImlhdCI6MTc4Mjg1NTE0NCwiZXhwIjoyMDk4NDMxMTQ0fQ.mCg5_fItAU1LxAfvN2ZhETB6NfxO1U_ODZ1QwUICA1Q'

Clear-Host
Write-Host '============================================================' -ForegroundColor Cyan
Write-Host '   GAMA SEGURIDAD - PRECONFIGURADOR AUTOMATICO MIKROTIK     ' -ForegroundColor White
Write-Host '   Modo 192.168.88.1 + Pool 2-IP (.11-.12) + Camaras 123456 ' -ForegroundColor Cyan
Write-Host '============================================================' -ForegroundColor Cyan
Write-Host ''

# 1. Pedir numero de Kit / Jardin y Abonado
$numRaw = Read-Host '1) Ingresa el NUMERO de Kit o Jardin (1 al 102, ej: 18)'
$n = 0
if (-not [int]::TryParse($numRaw.Trim(), [ref]$n) -or $n -lt 1 -or $n -gt 250) {
    Write-Host 'ERROR: Debes ingresar un numero entre 1 y 250.' -ForegroundColor Red
    return
}

$abRaw = Read-Host "2) Ingresa el Nro de ABONADO (ej: C871) o Enter para KIT$n"
$abonado = if ([string]::IsNullOrWhiteSpace($abRaw)) { "KIT$n" } else { $abRaw.Trim().ToUpper() }
$abSlug = ($abonado.ToLower() -replace '[^a-z0-9_-]', '')
if ([string]::IsNullOrWhiteSpace($abSlug)) { $abSlug = "kit$n" }

$nombreRaw = Read-Host "3) Nombre del Jardin (opcional, o Enter para dejar $abonado)"
$nombre = if ([string]::IsNullOrWhiteSpace($nombreRaw)) { "Kit #$n ($abonado)" } else { $nombreRaw.Trim() }

Write-Host ''
Write-Host "[1/4] Buscando MikroTik en 192.168.88.1..." -ForegroundColor Yellow
while (-not (Test-Connection -ComputerName '192.168.88.1' -Count 1 -Quiet)) {
    Write-Host '  -> No responde 192.168.88.1.' -ForegroundColor Red
    Write-Host '     Conecta tu PC al PUERTO 2 del MikroTik (o a su Wi-Fi de fabrica MikroTik-XXXXXX).' -ForegroundColor Gray
    Read-Host '     Presiona ENTER para volver a intentar'
}
Write-Host '  OK: MikroTik detectado en 192.168.88.1!' -ForegroundColor Green

# Detectar credenciales REST (fabrica sin clave o GamaAdmin2027!)
$routerPass = $null
foreach ($tryPass in @('', 'GamaAdmin2027!')) {
    try {
        $pair = "admin:$tryPass"
        $b64 = [Convert]::ToBase64String([Text.Encoding]::ASCII.GetBytes($pair))
        $hdr = @{ Authorization = "Basic $b64" }
        $res = Invoke-RestMethod -Uri 'http://192.168.88.1/rest/system/identity' -Headers $hdr -TimeoutSec 5
        $routerPass = $tryPass
        Write-Host "  OK: Acceso RouterOS verificado (identidad actual: $($res.name))." -ForegroundColor Green
        break
    } catch {}
}

if ($null -eq $routerPass) {
    $routerPass = Read-Host 'Ingresa la clave actual del usuario admin del MikroTik'
}

$authB64 = [Convert]::ToBase64String([Text.Encoding]::ASCII.GetBytes("admin:$routerPass"))
$headers = @{ Authorization = "Basic $authB64"; 'Content-Type' = 'application/json' }

function Invoke-Mt($method, $path, $bodyObj = $null) {
    $uri = "http://192.168.88.1/rest$path"
    if ($null -ne $bodyObj) {
        $json = $bodyObj | ConvertTo-Json -Depth 5 -Compress
        return Invoke-RestMethod -Method $method -Uri $uri -Headers $headers -Body $json -TimeoutSec 8
    }
    return Invoke-RestMethod -Method $method -Uri $uri -Headers $headers -TimeoutSec 8
}

Write-Host "[2/4] Programando MikroTik (192.168.88.1 + Pool .11-.12 + WireGuard + NAT)..." -ForegroundColor Yellow

# a) Identidad
Invoke-Mt 'POST' '/system/identity/set' @{ name = "KIT-$n-$abonado" } | Out-Null

# b) Pool DHCP de solo 2 IPs (.11 y .12) manteniendo 192.168.88.1 de fabrica
try {
    $pools = Invoke-Mt 'GET' '/ip/pool'
    $defPool = $pools | Where-Object { $_.name -eq 'default-dhcp' } | Select-Object -First 1
    if ($defPool) {
        Invoke-Mt 'PATCH' "/ip/pool/$($defPool.'.id')" @{ ranges = '192.168.88.11-192.168.88.12' } | Out-Null
    }
} catch { Write-Host "  Aviso pool DHCP: $($_.Exception.Message)" -ForegroundColor DarkYellow }

# c) Interfaz WireGuard wg-gama
$wgs = @()
try { $wgs = Invoke-Mt 'GET' '/interface/wireguard' } catch {}
$wg = $wgs | Where-Object { $_.name -eq 'wg-gama' } | Select-Object -First 1
if (-not $wg) {
    $wg = Invoke-Mt 'PUT' '/interface/wireguard' @{ name = 'wg-gama'; 'listen-port' = '51820' }
}
$wgPubKey = $wg.'public-key'
Write-Host "  OK: WireGuard Public Key = $wgPubKey" -ForegroundColor Green

# d) IP en wg-gama (10.100.<n>.1/16)
$ips = Invoke-Mt 'GET' '/ip/address'
$wgIp = $ips | Where-Object { $_.interface -eq 'wg-gama' } | Select-Object -First 1
if ($wgIp) {
    Invoke-Mt 'PATCH' "/ip/address/$($wgIp.'.id')" @{ address = "10.100.$n.1/16" } | Out-Null
} else {
    Invoke-Mt 'PUT' '/ip/address' @{ address = "10.100.$n.1/16"; interface = 'wg-gama' } | Out-Null
}

# e) Peer DigitalOcean
$peers = @()
try { $peers = Invoke-Mt 'GET' '/interface/wireguard/peers' } catch {}
$doPeer = $peers | Where-Object { $_.'public-key' -eq $DO_WG_PUB } | Select-Object -First 1
if (-not $doPeer) {
    Invoke-Mt 'PUT' '/interface/wireguard/peers' @{
        interface = 'wg-gama'
        'public-key' = $DO_WG_PUB
        'endpoint-address' = $DO_IP
        'endpoint-port' = '51820'
        'allowed-address' = '10.100.0.0/16'
        'persistent-keepalive' = '25s'
    } | Out-Null
}

# f) Agregar wg-gama a lista LAN (permite trafico desde servidor DigitalOcean)
$members = Invoke-Mt 'GET' '/interface/list/member'
$hasLan = $members | Where-Object { $_.list -eq 'LAN' -and $_.interface -eq 'wg-gama' } | Select-Object -First 1
if (-not $hasLan) {
    Invoke-Mt 'PUT' '/interface/list/member' @{ list = 'LAN'; interface = 'wg-gama' } | Out-Null
}

# g) NAT Port Forwarding: 5541 -> 192.168.88.11:554 (Cam 1) y 5542 -> 192.168.88.12:554 (Cam 2)
$nats = @()
try { $nats = Invoke-Mt 'GET' '/ip/firewall/nat' } catch {}
foreach ($rule in @(
    @{ comment = 'GAMA-CAM1'; dstPort = '5541'; toAddr = '192.168.88.11' },
    @{ comment = 'GAMA-CAM2'; dstPort = '5542'; toAddr = '192.168.88.12' }
)) {
    $exists = $nats | Where-Object { $_.comment -eq $rule.comment } | Select-Object -First 1
    if (-not $exists) {
        Invoke-Mt 'PUT' '/ip/firewall/nat' @{
            chain = 'dstnat'
            'in-interface' = 'wg-gama'
            protocol = 'tcp'
            'dst-port' = $rule.dstPort
            action = 'dst-nat'
            'to-addresses' = $rule.toAddr
            'to-ports' = '554'
            comment = $rule.comment
        } | Out-Null
    }
}

# Obtener MAC del MikroTik
$mac = ''
try {
    $eths = Invoke-Mt 'GET' '/interface/ethernet'
    $e1 = $eths | Where-Object { $_.name -eq 'ether1' } | Select-Object -First 1
    if ($e1) { $mac = $e1.'mac-address' }
} catch {}

Write-Host "  OK: MikroTik programado! MAC=$mac" -ForegroundColor Green

# 3. Registrar en DigitalOcean (si el PC tiene llave SSH)
Write-Host "[3/4] Registrando Kit #$n en servidor DigitalOcean ($DO_IP)..." -ForegroundColor Yellow
$sshKey = "$env:USERPROFILE\.ssh\gama_hetzner_ed25519"
$doRegistered = $false
if (Test-Path $sshKey) {
    $bashScript = @(
        "cat << 'EOF' >> /etc/wireguard/wg0.conf"
        ""
        "# KIT $n - $abonado"
        "[Peer]"
        "PublicKey = $wgPubKey"
        "AllowedIPs = 10.100.$n.1/32"
        "EOF"
        "cat << 'EOF' >> /opt/go2rtc/go2rtc.yaml"
        "  ${abSlug}_cam1:"
        "    - ""rtsp://admin:123456@10.100.$n.1:5541/media/video2"""
        "  ${abSlug}_cam2:"
        "    - ""rtsp://admin:123456@10.100.$n.1:5542/media/video2"""
        "EOF"
        "systemctl restart wg-quick@wg0 go2rtc"
        "echo DO_OK"
    ) -join "`n"
    $b64Script = [Convert]::ToBase64String([Text.Encoding]::UTF8.GetBytes($bashScript + "`n"))
    $out = & ssh -i $sshKey -o StrictHostKeyChecking=no -o ConnectTimeout=8 "root@$DO_IP" "echo $b64Script | base64 -d | bash" 2>&1
    if ($out -match 'DO_OK') {
        $doRegistered = $true
        Write-Host '  OK: Registrado automaticamente en DigitalOcean!' -ForegroundColor Green
    } else {
        Write-Host "  Aviso SSH DigitalOcean: $out" -ForegroundColor DarkYellow
    }
} else {
    Write-Host '  INFO: Este PC no tiene llave SSH de DigitalOcean.' -ForegroundColor DarkYellow
    Write-Host "        Copia esta WireGuard Public Key y pegala en https://www.gamasecurity.cl/preconfiguracion :" -ForegroundColor White
    Write-Host "        $wgPubKey" -ForegroundColor Cyan
}

# 4. Registrar en Supabase (gamasecurity.cl/video-verificacion)
Write-Host "[4/4] Asociando en plataforma https://www.gamasecurity.cl/video-verificacion ..." -ForegroundColor Yellow
try {
    $sHdr = @{ apikey = $SUPA_KEY; Authorization = "Bearer $SUPA_KEY"; 'Content-Type' = 'application/json' }
    $rows = Invoke-RestMethod -Method GET -Uri $SUPA_URL -Headers $sHdr -TimeoutSec 10
    $data = $rows[0].data
    $records = @($data.records | Where-Object { ($_.abonado -as [string]).ToUpper() -ne $abonado })
    $newRec = @{
        id = "KIT-$n"
        abonado = $abonado
        nombre = $nombre
        comuna = 'Integra Santiago'
        direccion = "Kit #$n (192.168.88.1 · VPN 10.100.$n.1)"
        proyecto = 'Integra Santiago'
        modelo = 'Uniview IPC2122SR3-PF40-B (MikroTik 192.168.88.x Plug & Play)'
        cam1 = @{
            label = 'Camara 1 - Fabrica (.88.11)'
            url = "$DO_URL/stream.html?src=${abSlug}_cam1"
            rtspUrl = "rtsp://admin:123456@10.100.$n.1:5541/media/video2"
            cloudId = ''
            usuario = 'admin'
            clave = '123456'
            tipo = 'auto'
            refreshSec = 2
        }
        cam2 = @{
            label = 'Camara 2 - Fabrica (.88.12)'
            url = "$DO_URL/stream.html?src=${abSlug}_cam2"
            rtspUrl = "rtsp://admin:123456@10.100.$n.1:5542/media/video2"
            cloudId = ''
            usuario = 'admin'
            clave = '123456'
            tipo = 'auto'
            refreshSec = 2
        }
        notas = "MAC MikroTik: $mac | WG PubKey: $wgPubKey"
        updatedAt = (Get-Date).ToUniversalTime().ToString('o')
    }
    $data.records = @($newRec) + $records
    $patchBody = @{ data = $data; updated_at = (Get-Date).ToUniversalTime().ToString('o') } | ConvertTo-Json -Depth 10
    Invoke-RestMethod -Method PATCH -Uri $SUPA_URL -Headers ($sHdr + @{ Prefer = 'return=minimal' }) -Body $patchBody -TimeoutSec 10 | Out-Null
    Write-Host '  OK: Asociado en Video Verificacion 24/7!' -ForegroundColor Green
} catch {
    Write-Host "  Aviso Supabase: $($_.Exception.Message)" -ForegroundColor DarkYellow
}

# Guardar log en el Escritorio
$logFile = "$env:USERPROFILE\Desktop\REGISTRO_KITS_MIKROTIK.txt"
$logLine = "$(Get-Date -Format 'yyyy-MM-dd HH:mm') | KIT #$n | Abonado: $abonado | MAC: $mac | WG: $wgPubKey | DO: $doRegistered"
Add-Content -Path $logFile -Value $logLine -Encoding UTF8

Write-Host ''
Write-Host '============================================================' -ForegroundColor Green
Write-Host "   LISTO!! PEGA ETIQUETA EN LA CAJA:  KIT #$n ($abonado)    " -ForegroundColor Green
Write-Host '============================================================' -ForegroundColor Green
Write-Host '  En el Jardin (30 segundos, CERO configuracion):' -ForegroundColor White
Write-Host '   - PUERTO 1 -> Cable al Router de Integra' -ForegroundColor Cyan
Write-Host '   - PUERTO 2 -> Camara 1 (caja sellada 123456) + 12V 2A' -ForegroundColor Cyan
Write-Host '   - PUERTO 3 -> Camara 2 (caja sellada 123456) + 12V 2A' -ForegroundColor Cyan
Write-Host ''
Write-Host "  Ver en vivo: https://www.gamasecurity.cl/video-verificacion" -ForegroundColor Yellow
Write-Host "  Registro guardado en: $logFile" -ForegroundColor Gray
