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
Write-Host '   Camaras en Puertos 2 y 3 (.101/.102) | Wi-Fi/P4 Aislado  ' -ForegroundColor Cyan
Write-Host '============================================================' -ForegroundColor Cyan
Write-Host ''

# 1. Pedir numero de Kit / Jardin, Abonado y rango IP camaras (>100)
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

$ipBaseRaw = Read-Host '4) IP inicial para Camaras sobre .100 (Enter = 101 -> usa .101 y .102)'
$ipCam1Octet = 101
if (-not [string]::IsNullOrWhiteSpace($ipBaseRaw)) {
    $parsedIp = 0
    if ([int]::TryParse($ipBaseRaw.Trim(), [ref]$parsedIp) -and $parsedIp -ge 100 -and $parsedIp -le 253) {
        $ipCam1Octet = $parsedIp
    } else {
        Write-Host '   Aviso: valor fuera de 100..253, usando 101 (.101 y .102).' -ForegroundColor DarkYellow
    }
}
$ipCam2Octet = $ipCam1Octet + 1
$cam1Ip = "192.168.88.$ipCam1Octet"
$cam2Ip = "192.168.88.$ipCam2Octet"

Write-Host ''
Write-Host "  -> Camara 1 (Puerto 2): $cam1Ip | Camara 2 (Puerto 3): $cam2Ip" -ForegroundColor Cyan
Write-Host '  -> Wi-Fi y Puerto 4 (PC/Celular): red separada 192.168.89.100+ (NUNCA choca con camaras)' -ForegroundColor Cyan
Write-Host ''

Write-Host '[1/3] Buscando MikroTik en 192.168.88.1...' -ForegroundColor Yellow
while (-not (Test-Connection -ComputerName '192.168.88.1' -Count 1 -Quiet)) {
    Write-Host '  -> No responde 192.168.88.1.' -ForegroundColor Red
    Write-Host '     Conecta tu PC al PUERTO 2 o 4 del MikroTik (o a su Wi-Fi MikroTik-XXXXXX).' -ForegroundColor Gray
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
        Write-Host '  ERROR: Clave incorrecta (401). Revisa la etiqueta "Password" debajo del MikroTik (distinta a WiFi Key).' -ForegroundColor Red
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

Write-Host "[2/3] Programando MikroTik (Camaras $cam1Ip-$cam2Ip + WireGuard + NAT + Wi-Fi Aislado)..." -ForegroundColor Yellow

# a) Identidad
Invoke-Mt 'POST' '/system/identity/set' @{ name = "KIT-$n-$abonado" } | Out-Null

# b) Pool DHCP de solo 2 IPs sobre .100 para las 2 camaras (Puertos 2 y 3) + lease corto 2m
try {
    $pools = Invoke-Mt 'GET' '/ip/pool'
    $defPool = $pools | Where-Object { $_.name -eq 'default-dhcp' } | Select-Object -First 1
    if ($defPool) {
        Invoke-Mt 'PATCH' "/ip/pool/$($defPool.'.id')" @{ ranges = "$cam1Ip-$cam2Ip" } | Out-Null
    }
    $dhcpServers = Invoke-Mt 'GET' '/ip/dhcp-server'
    foreach ($ds in $dhcpServers) {
        if ($ds.interface -eq 'bridge') {
            Invoke-Mt 'PATCH' "/ip/dhcp-server/$($ds.'.id')" @{ 'lease-time' = '2m' } | Out-Null
        }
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

# f) Agregar wg-gama a lista LAN
$members = Invoke-Mt 'GET' '/interface/list/member'
$hasLan = $members | Where-Object { $_.list -eq 'LAN' -and $_.interface -eq 'wg-gama' } | Select-Object -First 1
if (-not $hasLan) {
    Invoke-Mt 'PUT' '/interface/list/member' @{ list = 'LAN'; interface = 'wg-gama' } | Out-Null
}

# g) NAT Port Forwarding actualizado al rango elegido (.101 y .102)
$nats = @()
try { $nats = Invoke-Mt 'GET' '/ip/firewall/nat' } catch {}
foreach ($rule in @(
    @{ comment = 'GAMA-CAM1'; dstPort = '5541'; toAddr = $cam1Ip },
    @{ comment = 'GAMA-CAM2'; dstPort = '5542'; toAddr = $cam2Ip }
)) {
    $exists = $nats | Where-Object { $_.comment -eq $rule.comment } | Select-Object -First 1
    if ($exists) {
        Invoke-Mt 'PATCH' "/ip/firewall/nat/$($exists.'.id')" @{ 'to-addresses' = $rule.toAddr } | Out-Null
    } else {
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

# h) Registrar primero en DigitalOcean + Plataforma 24/7 ANTES de aislar Wi-Fi/P4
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
        }
    }
} catch {
    Write-Host "  ERROR servidor (verifica Internet en Puerto 1): $($_.Exception.Message)" -ForegroundColor Red
}

# i) Aislar Wi-Fi (wlan1) y Puerto 4 (ether4) en red separada de mantenimiento (192.168.89.100+)
#    Asi ningun PC/celular conectado por Wi-Fi o Puerto 4 le roba jamas las IPs a las 2 camaras!
Write-Host '  -> Separando Wi-Fi y Puerto 4 en red de mantenimiento (192.168.89.100+)...' -ForegroundColor Gray
try {
    $bridges = Invoke-Mt 'GET' '/interface/bridge'
    $bMant = $bridges | Where-Object { $_.name -eq 'bridge-mant' } | Select-Object -First 1
    if (-not $bMant) {
        Invoke-Mt 'PUT' '/interface/bridge' @{ name = 'bridge-mant' } | Out-Null
    }
    $ips2 = Invoke-Mt 'GET' '/ip/address'
    if (-not ($ips2 | Where-Object { $_.interface -eq 'bridge-mant' })) {
        Invoke-Mt 'PUT' '/ip/address' @{ address = '192.168.89.1/24'; interface = 'bridge-mant' } | Out-Null
    }
    $members2 = Invoke-Mt 'GET' '/interface/list/member'
    if (-not ($members2 | Where-Object { $_.list -eq 'LAN' -and $_.interface -eq 'bridge-mant' })) {
        Invoke-Mt 'PUT' '/interface/list/member' @{ list = 'LAN'; interface = 'bridge-mant' } | Out-Null
    }
    $pools2 = Invoke-Mt 'GET' '/ip/pool'
    if (-not ($pools2 | Where-Object { $_.name -eq 'pool-mant' })) {
        Invoke-Mt 'PUT' '/ip/pool' @{ name = 'pool-mant'; ranges = '192.168.89.100-192.168.89.150' } | Out-Null
    }
    $nets = Invoke-Mt 'GET' '/ip/dhcp-server/network'
    if (-not ($nets | Where-Object { $_.address -eq '192.168.89.0/24' })) {
        Invoke-Mt 'PUT' '/ip/dhcp-server/network' @{ address = '192.168.89.0/24'; gateway = '192.168.89.1'; 'dns-server' = '8.8.8.8,1.1.1.1' } | Out-Null
    }
    $ds2 = Invoke-Mt 'GET' '/ip/dhcp-server'
    if (-not ($ds2 | Where-Object { $_.name -eq 'dhcp-mant' })) {
        Invoke-Mt 'PUT' '/ip/dhcp-server' @{ name = 'dhcp-mant'; interface = 'bridge-mant'; 'address-pool' = 'pool-mant'; disabled = 'no' } | Out-Null
    }
    # Mover ether4 y wlan1 a bridge-mant (puertos 2 y 3 quedan 100% exclusivos para las 2 camaras!)
    $bPorts = Invoke-Mt 'GET' '/interface/bridge/port'
    foreach ($bp in $bPorts) {
        if ($bp.interface -in @('ether4', 'wlan1') -and $bp.bridge -ne 'bridge-mant') {
            try { Invoke-Mt 'PATCH' "/interface/bridge/port/$($bp.'.id')" @{ bridge = 'bridge-mant' } | Out-Null } catch {}
        }
    }
    # Limpiar leases DHCP viejos en bridge de camaras
    $leases = Invoke-Mt 'GET' '/ip/dhcp-server/lease'
    foreach ($l in $leases) {
        if ($l.dynamic -eq 'true' -and $l.server -ne 'dhcp-mant') {
            try { Invoke-Mt 'DELETE' "/ip/dhcp-server/lease/$($l.'.id')" | Out-Null } catch {}
        }
    }
    Write-Host '  OK: Wi-Fi y Puerto 4 aislados! Puertos 2 y 3 100% exclusivos para camaras.' -ForegroundColor Green
} catch {
    Write-Host "  Aviso red mantenimiento (no afecta camaras): $($_.Exception.Message)" -ForegroundColor DarkYellow
}

# Guardar log en el Escritorio
$logFile = "$env:USERPROFILE\Desktop\REGISTRO_KITS_MIKROTIK.txt"
$logLine = "$(Get-Date -Format 'yyyy-MM-dd HH:mm') | KIT #$n | Abonado: $abonado | CamIPs: $cam1Ip-$cam2Ip | MAC: $mac | WG: $wgPubKey | DO: $doRegistered | Web: $supaOk"
Add-Content -Path $logFile -Value $logLine -Encoding UTF8

Write-Host ''
Write-Host '============================================================' -ForegroundColor Green
Write-Host "   LISTO!! PEGA ETIQUETA EN LA CAJA:  KIT #$n ($abonado)    " -ForegroundColor Green
Write-Host '============================================================' -ForegroundColor Green
Write-Host '  Mapa de Puertos del MikroTik (CERO conflictos con PCs):' -ForegroundColor White
Write-Host '   - PUERTO 1 -> Router de Integra (Internet)' -ForegroundColor Cyan
Write-Host "   - PUERTO 2 -> Camara 1 (fabrica 123456) -> $cam1Ip" -ForegroundColor Cyan
Write-Host "   - PUERTO 3 -> Camara 2 (fabrica 123456) -> $cam2Ip" -ForegroundColor Cyan
Write-Host '   - PUERTO 4 / Wi-Fi -> Mantenimiento / PC (192.168.89.100+)' -ForegroundColor Yellow
Write-Host ''
Write-Host '  Ver en vivo: https://www.gamasecurity.cl/video-verificacion' -ForegroundColor White
Write-Host "  Registro guardado en: $logFile" -ForegroundColor Gray
