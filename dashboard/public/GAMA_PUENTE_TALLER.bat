@echo off
title GAMA SEGURIDAD - Puente Taller Web (Dejar abierto minimizado)
color 0A
powershell -NoProfile -ExecutionPolicy Bypass -Command "$c = Get-Content -LiteralPath '%~f0' -Raw; $tag = '###POWERSHELL_START###'; $i = $c.LastIndexOf($tag); Invoke-Expression ($c.Substring($i + $tag.Length))"
pause
exit /b

###POWERSHELL_START###
$ErrorActionPreference = 'Stop'
[Net.ServicePointManager]::SecurityProtocol = [Net.SecurityProtocolType]::Tls12

$PORT = 7788
$DO_IP = '137.184.214.22'
$DO_WG_PUB = 'YKaaDFfITCrDr9RGnr/AqHQszb93l8OHcwF8XNO1qRI='
$DO_URL = 'https://137-184-214-22.sslip.io'
$GAMA_TOKEN = 'GamaKit2027!AutoSecret99'

Clear-Host
Write-Host '============================================================' -ForegroundColor Green
Write-Host '   GAMA SEGURIDAD - PUENTE TALLER WEB (ACTIVO EN SEGUNDO PLANO)' -ForegroundColor White
Write-Host '   Abre https://www.gamasecurity.cl/preconfiguracion        ' -ForegroundColor Cyan
Write-Host '   (Puedes minimizar esta ventana, no la cierres)           ' -ForegroundColor Gray
Write-Host '============================================================' -ForegroundColor Green
Write-Host ''

function Send-Json($ctx, $code, $obj) {
    $res = $ctx.Response
    $res.StatusCode = $code
    $res.Headers.Add('Access-Control-Allow-Origin', '*')
    $res.Headers.Add('Access-Control-Allow-Headers', 'Content-Type, X-Gama-Token')
    $res.Headers.Add('Access-Control-Allow-Methods', 'GET, POST, OPTIONS')
    $res.Headers.Add('Access-Control-Allow-Private-Network', 'true')
    $res.ContentType = 'application/json; charset=utf-8'
    $bytes = [Text.Encoding]::UTF8.GetBytes(($obj | ConvertTo-Json -Depth 6 -Compress))
    $res.ContentLength64 = $bytes.Length
    $res.OutputStream.Write($bytes, 0, $bytes.Length)
    $res.Close()
}

function Invoke-Mt($headers, $method, $path, $bodyObj = $null) {
    $uri = "http://192.168.88.1/rest$path"
    if ($null -ne $bodyObj) {
        $json = $bodyObj | ConvertTo-Json -Depth 5 -Compress
        return Invoke-RestMethod -Method $method -Uri $uri -Headers $headers -Body $json -TimeoutSec 15
    }
    return Invoke-RestMethod -Method $method -Uri $uri -Headers $headers -TimeoutSec 15
}

$listener = New-Object System.Net.HttpListener
$listener.Prefixes.Add("http://127.0.0.1:$PORT/")
try {
    $listener.Start()
} catch {
    Write-Host "ERROR: El puerto $PORT ya esta en uso (quizas ya tienes otro Puente Taller abierto)." -ForegroundColor Red
    return
}
Write-Host "[OK] Puente escuchando en http://127.0.0.1:$PORT - listo para recibir ordenes desde gamasecurity.cl!" -ForegroundColor Green

while ($listener.IsListening) {
    $ctx = $listener.GetContext()
    $req = $ctx.Request
    $path = $req.Url.AbsolutePath

    if ($req.HttpMethod -eq 'OPTIONS') {
        $res = $ctx.Response
        $res.StatusCode = 204
        $res.Headers.Add('Access-Control-Allow-Origin', '*')
        $res.Headers.Add('Access-Control-Allow-Headers', 'Content-Type, X-Gama-Token')
        $res.Headers.Add('Access-Control-Allow-Methods', 'GET, POST, OPTIONS')
        $res.Headers.Add('Access-Control-Allow-Private-Network', 'true')
        $res.Close()
        continue
    }

    if ($req.HttpMethod -eq 'GET' -and $path -eq '/status') {
        $mtUp = Test-Connection -ComputerName '192.168.88.1' -Count 1 -Quiet
        Send-Json $ctx 200 @{ ok = $true; bridge = 'gama-puente-v1'; mikrotikReachable = $mtUp }
        continue
    }

    if ($req.HttpMethod -eq 'POST' -and $path -eq '/configure') {
        try {
            $reader = New-Object System.IO.StreamReader($req.InputStream, [Text.Encoding]::UTF8)
            $raw = $reader.ReadToEnd()
            $payload = $raw | ConvertFrom-Json

            $n = [int]$payload.numero
            $abonado = if ($payload.abonado) { "$($payload.abonado)".Trim().ToUpper() } else { "KIT$n" }
            $nombre = if ($payload.nombre) { "$($payload.nombre)".Trim() } else { "Kit #$n ($abonado)" }
            $routerPass = if ($null -ne $payload.routerPass) { "$($payload.routerPass)".Trim() } else { '' }
            $ipStart = 201
            $cam1Ip = "192.168.88.$ipStart"
            $cam2Ip = "192.168.88.$($ipStart + 1)"

            Write-Host "[$(Get-Date -Format 'HH:mm:ss')] Configurando KIT #$n ($abonado) ..." -ForegroundColor Cyan

            if (-not (Test-Connection -ComputerName '192.168.88.1' -Count 1 -Quiet)) {
                Send-Json $ctx 400 @{ ok = $false; error = 'No se detecta el MikroTik en 192.168.88.1. Conecta este PC al MikroTik (cable o Wi-Fi) y reintenta.' }
                continue
            }

            # Validar clave contra MikroTik
            $validPass = $null
            $tryList = @()
            if ($routerPass -ne '') { $tryList += $routerPass }
            $tryList += @('', 'GamaAdmin2027!')
            foreach ($tp in $tryList) {
                try {
                    $b64 = [Convert]::ToBase64String([Text.Encoding]::ASCII.GetBytes("admin:$tp"))
                    $testHdr = @{ Authorization = "Basic $b64" }
                    $idRes = Invoke-RestMethod -Uri 'http://192.168.88.1/rest/system/identity' -Headers $testHdr -TimeoutSec 5
                    $validPass = $tp
                    break
                } catch {}
            }
            if ($null -eq $validPass) {
                Send-Json $ctx 401 @{ ok = $false; error = 'Clave incorrecta (401). Revisa la etiqueta "Password" debajo del MikroTik (distinta a WiFi Key).' }
                continue
            }

            $authB64 = [Convert]::ToBase64String([Text.Encoding]::ASCII.GetBytes("admin:$validPass"))
            $headers = @{ Authorization = "Basic $authB64"; 'Content-Type' = 'application/json' }

            # 1. Identidad + Hora Chile
            Invoke-Mt $headers 'POST' '/system/identity/set' @{ name = "KIT-$n-$abonado" } | Out-Null
            try {
                Invoke-Mt $headers 'POST' '/system/clock/set' @{ 'time-zone-name' = 'America/Santiago' } | Out-Null
                Invoke-Mt $headers 'POST' '/system/ntp/client/set' @{ enabled = 'yes'; servers = 'pool.ntp.org,time.cloudflare.com' } | Out-Null
            } catch {}

            # 2. Pool automatico sin colisiones: Camaras (.201-.202) + next-pool visitas/PC (.10-.99) todo en 192.168.88.1
            try {
                $pools = @(Invoke-Mt $headers 'GET' '/ip/pool')
                $visPool = $pools | Where-Object { $_.name -eq 'pool-visitas' } | Select-Object -First 1
                if (-not $visPool) {
                    Invoke-Mt $headers 'PUT' '/ip/pool' @{ name = 'pool-visitas'; ranges = '192.168.88.10-192.168.88.99' } | Out-Null
                }
                $defPool = $pools | Where-Object { $_.name -eq 'default-dhcp' } | Select-Object -First 1
                if ($defPool) {
                    Invoke-Mt $headers 'PATCH' "/ip/pool/$($defPool.'.id')" @{ ranges = "$cam1Ip-$cam2Ip"; 'next-pool' = 'pool-visitas' } | Out-Null
                }
                $dServers = @(Invoke-Mt $headers 'GET' '/ip/dhcp-server')
                foreach ($ds in $dServers) {
                    if ($ds.interface -eq 'bridge') {
                        Invoke-Mt $headers 'PATCH' "/ip/dhcp-server/$($ds.'.id')" @{ 'lease-time' = '5m' } | Out-Null
                    }
                }
                # Fijar cualquier PC/movil conectado ahora (que NO sea camara Uniview 48:EA:63) en .50+ para que nunca toque .201/.202
                $pcOctet = 50
                foreach ($l in @(Invoke-Mt $headers 'GET' '/ip/dhcp-server/lease')) {
                    $lmac = "$($l.'mac-address')".ToUpper()
                    if ($lmac -and (-not $lmac.StartsWith('48:EA:63')) -and ($l.address -eq $cam1Ip -or $l.address -eq $cam2Ip)) {
                        try {
                            Invoke-Mt $headers 'DELETE' "/ip/dhcp-server/lease/$($l.'.id')" | Out-Null
                            Invoke-Mt $headers 'PUT' '/ip/dhcp-server/lease' @{ 'mac-address' = $lmac; address = "192.168.88.$pcOctet"; comment = 'PC-Taller' } | Out-Null
                            $pcOctet++
                        } catch {}
                    }
                }
            } catch {}

            # 3. WireGuard wg-gama (idempotente)
            $wgs = @()
            try { $wgs = @(Invoke-Mt $headers 'GET' '/interface/wireguard') } catch {}
            $wg = $wgs | Where-Object { $_.name -eq 'wg-gama' } | Select-Object -First 1
            if (-not $wg) {
                try {
                    $wg = Invoke-Mt $headers 'PUT' '/interface/wireguard' @{ name = 'wg-gama'; 'listen-port' = '51820' }
                } catch {
                    Start-Sleep -Seconds 1
                    $wgs = @(Invoke-Mt $headers 'GET' '/interface/wireguard')
                    $wg = $wgs | Where-Object { $_.name -eq 'wg-gama' } | Select-Object -First 1
                }
            }
            $wgPubKey = $wg.'public-key'

            # 4. IP WireGuard 10.100.<n>.1/16
            $ips = @(Invoke-Mt $headers 'GET' '/ip/address')
            $wgIp = $ips | Where-Object { $_.interface -eq 'wg-gama' } | Select-Object -First 1
            if ($wgIp) {
                Invoke-Mt $headers 'PATCH' "/ip/address/$($wgIp.'.id')" @{ address = "10.100.$n.1/16" } | Out-Null
            } else {
                Invoke-Mt $headers 'PUT' '/ip/address' @{ address = "10.100.$n.1/16"; interface = 'wg-gama' } | Out-Null
            }

            # 5. Peer DigitalOcean + LAN list (idempotente)
            try {
                $peers = @(Invoke-Mt $headers 'GET' '/interface/wireguard/peers')
                if (-not ($peers | Where-Object { $_.'public-key' -eq $DO_WG_PUB })) {
                    Invoke-Mt $headers 'PUT' '/interface/wireguard/peers' @{
                        interface = 'wg-gama'
                        'public-key' = $DO_WG_PUB
                        'endpoint-address' = $DO_IP
                        'endpoint-port' = '51820'
                        'allowed-address' = '10.100.0.0/16'
                        'persistent-keepalive' = '25s'
                    } | Out-Null
                }
            } catch {}
            try {
                $members = @(Invoke-Mt $headers 'GET' '/interface/list/member')
                if (-not ($members | Where-Object { $_.list -eq 'LAN' -and $_.interface -eq 'wg-gama' })) {
                    Invoke-Mt $headers 'PUT' '/interface/list/member' @{ list = 'LAN'; interface = 'wg-gama' } | Out-Null
                }
            } catch {}

            # 6. NAT RTSP (5541/5542) + Hora Chile ONVIF (8081/8082)
            $nats = @()
            try { $nats = @(Invoke-Mt $headers 'GET' '/ip/firewall/nat') } catch {}
            foreach ($rule in @(
                @{ comment = 'GAMA-CAM1'; dstPort = '5541'; toAddr = $cam1Ip; toPort = '554' },
                @{ comment = 'GAMA-CAM2'; dstPort = '5542'; toAddr = $cam2Ip; toPort = '554' },
                @{ comment = 'GAMA-CAM1-HTTP'; dstPort = '8081'; toAddr = $cam1Ip; toPort = '80' },
                @{ comment = 'GAMA-CAM2-HTTP'; dstPort = '8082'; toAddr = $cam2Ip; toPort = '80' }
            )) {
                $ex = $nats | Where-Object { $_.comment -eq $rule.comment } | Select-Object -First 1
                if ($ex) {
                    Invoke-Mt $headers 'PATCH' "/ip/firewall/nat/$($ex.'.id')" @{ 'to-addresses' = $rule.toAddr; 'to-ports' = $rule.toPort } | Out-Null
                } else {
                    Invoke-Mt $headers 'PUT' '/ip/firewall/nat' @{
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

            # 7. Mantener Wi-Fi encendido + leer MAC
            try {
                foreach ($w in @(Invoke-Mt $headers 'GET' '/interface/wireless')) {
                    if ($w.disabled -eq 'true') { Invoke-Mt $headers 'PATCH' "/interface/wireless/$($w.'.id')" @{ disabled = 'no' } | Out-Null }
                }
            } catch {}
            $mac = ''
            try {
                $e1 = @(Invoke-Mt $headers 'GET' '/interface/ethernet') | Where-Object { $_.name -eq 'ether1' } | Select-Object -First 1
                if ($e1) { $mac = $e1.'mac-address' }
            } catch {}

            # 8. Registrar atomicamente en DigitalOcean (con candado anti-duplicados) + Supabase
            $apiHdr = @{ 'X-Gama-Token' = $GAMA_TOKEN; 'Content-Type' = 'application/json; charset=utf-8' }
            $apiJson = @{ numero = $n; abonado = $abonado; nombre = $nombre; mac = $mac; wgPubKey = $wgPubKey } | ConvertTo-Json -Compress
            $apiBytes = [Text.Encoding]::UTF8.GetBytes($apiJson)
            try {
                $apiRes = Invoke-RestMethod -Method POST -Uri "$DO_URL/gama-kit-api/register-kit" -Headers $apiHdr -Body $apiBytes -TimeoutSec 20
                Write-Host "  [OK] KIT #$n ($abonado) LISTO!" -ForegroundColor Green
                Send-Json $ctx 200 @{
                    ok = $true
                    numero = $n
                    abonado = $abonado
                    mac = $mac
                    wgPubKey = $wgPubKey
                    cam1 = $apiRes.cam1
                    cam2 = $apiRes.cam2
                    supabaseOk = $apiRes.supabaseOk
                }
            } catch {
                $errBody = ''
                try {
                    $st = $_.Exception.Response.GetResponseStream()
                    if ($st) { $errBody = (New-Object System.IO.StreamReader($st)).ReadToEnd() }
                } catch {}
                if ($errBody -match 'kit_duplicado') {
                    $errObj = $errBody | ConvertFrom-Json
                    Write-Host "  [BLOQUEADO] $($errObj.message)" -ForegroundColor Yellow
                    Send-Json $ctx 409 @{ ok = $false; error = $errObj.message; nextFree = $errObj.nextFree }
                } else {
                    Send-Json $ctx 500 @{ ok = $false; error = "Error servidor DigitalOcean: $($_.Exception.Message)" }
                }
            }
        } catch {
            Write-Host "  [ERR] $($_.Exception.Message)" -ForegroundColor Red
            Send-Json $ctx 500 @{ ok = $false; error = $_.Exception.Message }
        }
        continue
    }

    Send-Json $ctx 404 @{ ok = $false; error = 'not_found' }
}
