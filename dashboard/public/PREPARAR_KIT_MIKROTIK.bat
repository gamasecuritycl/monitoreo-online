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
$GAMA_TOKEN = 'GamaKit2027!AutoSecret99'

Clear-Host
Write-Host '============================================================' -ForegroundColor Cyan
Write-Host '   GAMA SEGURIDAD - PRECONFIGURADOR AUTOMATICO MIKROTIK     ' -ForegroundColor White
Write-Host '   192.168.88.1 + Pool 2-IP (.11-.12) + Auto DigitalOcean   ' -ForegroundColor Cyan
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
$nombreRaw = Read-Host "3) Nombre del Jardin (opcional, o Enter para dejar $abonado)"
$nombre = if ([string]::IsNullOrWhiteSpace($nombreRaw)) { "Kit #$n ($abonado)" } else { $nombreRaw.Trim() }

Write-Host ''
Write-Host '[1/3] Buscando MikroTik en 192.168.88.1...' -ForegroundColor Yellow
while (-not (Test-Connection -ComputerName '192.168.88.1' -Count 1 -Quiet)) {
    Write-Host '  -> No responde 192.168.88.1.' -ForegroundColor Red
    Write-Host '     Conecta tu PC al PUERTO 2 del MikroTik (o a su Wi-Fi de fabrica MikroTik-XXXXXX).' -ForegroundColor Gray
    Read-Host '     Presiona ENTER para volver a intentar'
}
Write-Host '  OK: MikroTik detectado en 192.168.88.1!' -ForegroundColor Green

function Test-MtPass($passTry) {
    try {
        $pair = "admin:$passTry"
        $b64 = [Convert]::ToBase64String([Text.Encoding]::ASCII.GetBytes($pair))
        $hdr = @{ Authorization = "Basic $b64" }
        $res = Invoke-RestMethod -Uri 'http://192.168.88.1/rest/system/identity' -Headers $hdr -TimeoutSec 5
        return $res.name
    } catch {
        return $null
    }
}

# Detectar credenciales REST automaticamente o pedir con validacion (sin crashear con 401)
$routerPass = $null
foreach ($tryPass in @('', 'GamaAdmin2027!', 'E9FMK4XAR9')) {
    $idName = Test-MtPass $tryPass
    if ($null -ne $idName) {
        $routerPass = $tryPass
        Write-Host "  OK: Acceso RouterOS verificado (identidad actual: $idName)." -ForegroundColor Green
        break
    }
}

while ($null -eq $routerPass) {
    $inputPass = Read-Host 'Ingresa la clave (Password) de la etiqueta del MikroTik'
    $idName = Test-MtPass $inputPass.Trim()
    if ($null -ne $idName) {
        $routerPass = $inputPass.Trim()
        Write-Host "  OK: Clave correcta! (identidad actual: $idName)." -ForegroundColor Green
    } else {
        Write-Host '  ERROR: Clave incorrecta (401). Revisa la etiqueta "Password" debajo del MikroTik (distinta a WiFi Key) y vuelve a intentar.' -ForegroundColor Red
    }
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

Write-Host '[2/3] Programando MikroTik (192.168.88.1 + Pool .11-.12 + WireGuard + NAT)...' -ForegroundColor Yellow

# a) Identidad
Invoke-Mt 'POST' '/system/identity/set' @{ name = "KIT-$n-$abonado" } | Out-Null

# b) Pool DHCP de solo 2 IPs (.11 y .12) manteniendo 192.168.88.1 de fabrica + lease-time corto 2m
try {
    $pools = Invoke-Mt 'GET' '/ip/pool'
    $defPool = $pools | Where-Object { $_.name -eq 'default-dhcp' } | Select-Object -First 1
    if ($defPool) {
        Invoke-Mt 'PATCH' "/ip/pool/$($defPool.'.id')" @{ ranges = '192.168.88.11-192.168.88.12' } | Out-Null
    }
    $dhcpServers = Invoke-Mt 'GET' '/ip/dhcp-server'
    foreach ($ds in $dhcpServers) {
        Invoke-Mt 'PATCH' "/ip/dhcp-server/$($ds.'.id')" @{ 'lease-time' = '2m' } | Out-Null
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

# Limpiar leases DHCP viejos para que las 2 camaras tomen .88.11 y .88.12 apenas se enchufen
try {
    $leases = Invoke-Mt 'GET' '/ip/dhcp-server/lease'
    foreach ($l in $leases) {
        if ($l.dynamic -eq 'true') {
            try { Invoke-Mt 'DELETE' "/ip/dhcp-server/lease/$($l.'.id')" | Out-Null } catch {}
        }
    }
} catch {}

Write-Host "  OK: MikroTik programado! MAC=$mac" -ForegroundColor Green

# 3. Registrar atomicamente en DigitalOcean + Video Verificacion 24/7 via HTTPS (SIN SSH!)
Write-Host "[3/3] Registrando Kit #$n ($abonado) en DigitalOcean + Plataforma 24/7..." -ForegroundColor Yellow
$doRegistered = $false
$supaOk = $false
try {
    $apiHdr = @{ 'X-Gama-Token' = $GAMA_TOKEN; 'Content-Type' = 'application/json; charset=utf-8' }
    $apiJson = @{
        numero = $n
        abonado = $abonado
        nombre = $nombre
        mac = $mac
        wgPubKey = $wgPubKey
    } | ConvertTo-Json -Compress
    $apiBytes = [Text.Encoding]::UTF8.GetBytes($apiJson)
    $apiRes = Invoke-RestMethod -Method POST -Uri "$DO_URL/gama-kit-api/register-kit" -Headers $apiHdr -Body $apiBytes -TimeoutSec 20
    if ($apiRes.ok -eq $true) {
        $doRegistered = $true
        $supaOk = ($apiRes.supabaseOk -eq $true)
        Write-Host '  OK: DigitalOcean (WireGuard + go2rtc) actualizado!' -ForegroundColor Green
        if ($supaOk) {
            Write-Host '  OK: Abonado y 2 camaras visibles en https://www.gamasecurity.cl/video-verificacion !' -ForegroundColor Green
        } else {
            Write-Host "  Aviso plataforma web: $($apiRes.supabaseErr)" -ForegroundColor DarkYellow
        }
    }
} catch {
    Write-Host "  ERROR de conexion con servidor (verifica Internet en Puerto 1 del MikroTik): $($_.Exception.Message)" -ForegroundColor Red
}

# Guardar log en el Escritorio
$logFile = "$env:USERPROFILE\Desktop\REGISTRO_KITS_MIKROTIK.txt"
$logLine = "$(Get-Date -Format 'yyyy-MM-dd HH:mm') | KIT #$n | Abonado: $abonado | MAC: $mac | WG: $wgPubKey | DO: $doRegistered | Web: $supaOk"
Add-Content -Path $logFile -Value $logLine -Encoding UTF8

Write-Host ''
Write-Host '============================================================' -ForegroundColor Green
Write-Host "   LISTO!! PEGA ETIQUETA EN LA CAJA:  KIT #$n ($abonado)    " -ForegroundColor Green
Write-Host '============================================================' -ForegroundColor Green
Write-Host '  IMPORTANTE: Desconecta tu PC del MikroTik y enchufa las 2 camaras:' -ForegroundColor Yellow
Write-Host '   - PUERTO 1 -> Cable al Router de Integra (Internet)' -ForegroundColor Cyan
Write-Host '   - PUERTO 2 -> Camara 1 (fabrica 123456) -> 192.168.88.11' -ForegroundColor Cyan
Write-Host '   - PUERTO 3 -> Camara 2 (fabrica 123456) -> 192.168.88.12' -ForegroundColor Cyan
Write-Host ''
Write-Host '  Ver en vivo: https://www.gamasecurity.cl/video-verificacion' -ForegroundColor White
Write-Host "  Registro guardado en: $logFile" -ForegroundColor Gray
