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
Write-Host '   192.168.88.1 Normal | Camaras .101/.102 | Wi-Fi Encendido' -ForegroundColor Cyan
Write-Host '============================================================' -ForegroundColor Cyan
Write-Host ''

# 1. Consultar al servidor el siguiente numero de Kit libre (candado anti-duplicados)
$suggestedKit = 1
try {
    $nk = Invoke-RestMethod -Method GET -Uri "$DO_URL/gama-kit-api/next-kit" -Headers @{ 'X-Gama-Token' = $GAMA_TOKEN } -TimeoutSec 6
    if ($nk.ok -eq $true -and $nk.nextFree) {
        $suggestedKit = [int]$nk.nextFree
        Write-Host "  Servidor DigitalOcean: $($nk.usedCount) kit(s) registrados | Siguiente Kit LIBRE: #$suggestedKit" -ForegroundColor Green
        Write-Host ''
    }
} catch {}

# Pedir numero de Kit / Jardin, Abonado y rango IP camaras (>100)
$numRaw = Read-Host "1) Ingresa el NUMERO de Kit o Jardin (Enter = #$suggestedKit libre)"
$n = $suggestedKit
if (-not [string]::IsNullOrWhiteSpace($numRaw)) {
    if (-not [int]::TryParse($numRaw.Trim(), [ref]$n) -or $n -lt 1 -or $n -gt 250) {
        Write-Host 'ERROR: Debes ingresar un numero entre 1 y 250.' -ForegroundColor Red
        return
    }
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
Write-Host "  -> Red MikroTik: 192.168.88.1 (normal) | Camara 1: $cam1Ip | Camara 2: $cam2Ip" -ForegroundColor Cyan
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
        return Invoke-RestMethod -Method $method -Uri $uri -Headers $headers -Body $json -TimeoutSec 15
    }
    return Invoke-RestMethod -Method $method -Uri $uri -Headers $headers -TimeoutSec 15
}

Write-Host "[2/3] Programando MikroTik (192.168.88.1 + Camaras $cam1Ip-$cam2Ip + WireGuard + NAT)..." -ForegroundColor Yellow

# a) Identidad + Hora oficial de Chile (America/Santiago + NTP)
Invoke-Mt 'POST' '/system/identity/set' @{ name = "KIT-$n-$abonado" } | Out-Null
try {
    Invoke-Mt 'POST' '/system/clock/set' @{ 'time-zone-name' = 'America/Santiago' } | Out-Null
    Invoke-Mt 'POST' '/system/ntp/client/set' @{ enabled = 'yes'; servers = 'pool.ntp.org,time.cloudflare.com' } | Out-Null
} catch {}

# b) Detectar automaticamente camaras Uniview (48:EA:63) si ya estan enchufadas, o reservar .201/.202 + next-pool (.10-.99) para PCs
try {
    $detectedCams = @()
    foreach ($l in @(Invoke-Mt 'GET' '/ip/dhcp-server/lease')) {
        $lmac = "$($l.'mac-address')".ToUpper()
        if ($lmac.StartsWith('48:EA:63') -and $l.address) {
            if ($l.dynamic -eq 'true') {
                try { Invoke-Mt 'POST' '/ip/dhcp-server/lease/make-static' @{ '.id' = $l.'.id' } | Out-Null } catch {}
            }
            $detectedCams += $l.address
        }
    }
    if ($detectedCams.Count -ge 1) { $cam1Ip = $detectedCams[0] }
    if ($detectedCams.Count -ge 2) { $cam2Ip = $detectedCams[1] }

    $pools = @(Invoke-Mt 'GET' '/ip/pool')
    if (-not ($pools | Where-Object { $_.name -eq 'pool-visitas' })) {
        Invoke-Mt 'PUT' '/ip/pool' @{ name = 'pool-visitas'; ranges = '192.168.88.10-192.168.88.99' } | Out-Null
    }
    $defPool = $pools | Where-Object { $_.name -eq 'default-dhcp' } | Select-Object -First 1
    if ($defPool) {
        if ($detectedCams.Count -ge 2) {
            Invoke-Mt 'PATCH' "/ip/pool/$($defPool.'.id')" @{ ranges = '192.168.88.10-192.168.88.99' } | Out-Null
        } else {
            Invoke-Mt 'PATCH' "/ip/pool/$($defPool.'.id')" @{ ranges = "$cam1Ip-$cam2Ip"; 'next-pool' = 'pool-visitas' } | Out-Null
        }
    }
} catch { Write-Host "  Aviso pool DHCP: $($_.Exception.Message)" -ForegroundColor DarkYellow }

# c) Interfaz WireGuard wg-gama (idempotente: nunca falla si ya existe)
$wgs = @()
try { $wgs = @(Invoke-Mt 'GET' '/interface/wireguard') } catch {}
$wg = $wgs | Where-Object { $_.name -eq 'wg-gama' } | Select-Object -First 1
if (-not $wg) {
    try {
        $wg = Invoke-Mt 'PUT' '/interface/wireguard' @{ name = 'wg-gama'; 'listen-port' = '51820' }
    } catch {
        Start-Sleep -Seconds 1
        $wgs = @(Invoke-Mt 'GET' '/interface/wireguard')
        $wg = $wgs | Where-Object { $_.name -eq 'wg-gama' } | Select-Object -First 1
    }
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

# e) Peer DigitalOcean (idempotente: ignora si ya existe)
try {
    $peers = @(Invoke-Mt 'GET' '/interface/wireguard/peers')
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
} catch {}

# f) Agregar wg-gama a lista LAN (idempotente: ignora si ya existe)
try {
    $members = @(Invoke-Mt 'GET' '/interface/list/member')
    $hasLan = $members | Where-Object { $_.list -eq 'LAN' -and $_.interface -eq 'wg-gama' } | Select-Object -First 1
    if (-not $hasLan) {
        Invoke-Mt 'PUT' '/interface/list/member' @{ list = 'LAN'; interface = 'wg-gama' } | Out-Null
    }
} catch {}

# g) NAT Port Forwarding: RTSP (5541/5542) + Hora Chile ONVIF automatica (8081/8082)
$nats = @()
try { $nats = Invoke-Mt 'GET' '/ip/firewall/nat' } catch {}
foreach ($rule in @(
    @{ comment = 'GAMA-CAM1'; dstPort = '5541'; toAddr = $cam1Ip; toPort = '554' },
    @{ comment = 'GAMA-CAM2'; dstPort = '5542'; toAddr = $cam2Ip; toPort = '554' },
    @{ comment = 'GAMA-CAM1-HTTP'; dstPort = '8081'; toAddr = $cam1Ip; toPort = '80' },
    @{ comment = 'GAMA-CAM2-HTTP'; dstPort = '8082'; toAddr = $cam2Ip; toPort = '80' }
)) {
    $exists = $nats | Where-Object { $_.comment -eq $rule.comment } | Select-Object -First 1
    if ($exists) {
        Invoke-Mt 'PATCH' "/ip/firewall/nat/$($exists.'.id')" @{ 'to-addresses' = $rule.toAddr; 'to-ports' = $rule.toPort } | Out-Null
    } else {
        Invoke-Mt 'PUT' '/ip/firewall/nat' @{
            chain = 'dstnat'
            'in-interface' = 'wg-gama'
            protocol = 'tcp'
            'dst-port' = $rule.dstPort
            action = 'dst-nat'
            'to-addresses' = $rule.toAddr
            'to-ports' = $rule.toPort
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
    $errBody = ''
    try {
        $stream = $_.Exception.Response.GetResponseStream()
        if ($stream) { $errBody = (New-Object System.IO.StreamReader($stream)).ReadToEnd() }
    } catch {}
    if ($errBody -match 'kit_duplicado') {
        $errObj = $errBody | ConvertFrom-Json
        Write-Host '' -ForegroundColor Red
        Write-Host "  CANDADO ANTI-DUPLICADOS: $($errObj.message)" -ForegroundColor Red
        Write-Host "  Vuelve a correr el .bat y presiona Enter para usar el Kit #$($errObj.nextFree) libre!" -ForegroundColor Yellow
        return
    }
    Write-Host "  ERROR servidor (verifica Internet en Puerto 1): $($_.Exception.Message)" -ForegroundColor Red
}

# i) Mantener Wi-Fi ENCENDIDO y limpiar solo leases dinamicos viejos (sin tocar subred .88 ni apagar Wi-Fi)
Write-Host '  -> Verificando Wi-Fi encendido en 192.168.88.1...' -ForegroundColor Gray
try {
    $wlans = Invoke-Mt 'GET' '/interface/wireless'
    foreach ($w in $wlans) {
        if ($w.disabled -eq 'true') {
            try { Invoke-Mt 'PATCH' "/interface/wireless/$($w.'.id')" @{ disabled = 'no' } | Out-Null } catch {}
        }
    }
    Write-Host "  OK: Wi-Fi activo en 192.168.88.1. Camaras en $cam1Ip y $cam2Ip." -ForegroundColor Green
} catch {}

# Guardar log en el Escritorio
$logFile = "$env:USERPROFILE\Desktop\REGISTRO_KITS_MIKROTIK.txt"
$logLine = "$(Get-Date -Format 'yyyy-MM-dd HH:mm') | KIT #$n | Abonado: $abonado | CamIPs: $cam1Ip-$cam2Ip | MAC: $mac | WG: $wgPubKey | DO: $doRegistered | Web: $supaOk"
Add-Content -Path $logFile -Value $logLine -Encoding UTF8

Write-Host ''
Write-Host '============================================================' -ForegroundColor Green
Write-Host "   LISTO!! PEGA ETIQUETA EN LA CAJA:  KIT #$n ($abonado)    " -ForegroundColor Green
Write-Host '============================================================' -ForegroundColor Green
Write-Host '  Mapa de Puertos del MikroTik (todo en 192.168.88.1):' -ForegroundColor White
Write-Host '   - PUERTO 1 -> Router de Integra (Internet)' -ForegroundColor Cyan
Write-Host "   - PUERTO 2 -> Camara 1 (fabrica 123456) -> $cam1Ip" -ForegroundColor Cyan
Write-Host "   - PUERTO 3 -> Camara 2 (fabrica 123456) -> $cam2Ip" -ForegroundColor Cyan
Write-Host ''
Write-Host '  Ver en vivo: https://www.gamasecurity.cl/video-verificacion' -ForegroundColor White
Write-Host "  Registro guardado en: $logFile" -ForegroundColor Gray
