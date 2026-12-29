'use client'

import React, { useCallback, useEffect, useMemo, useState } from 'react'
import Link from 'next/link'
import { loadCloudIntegraState, saveCloudGarden } from '@/lib/integra-santiago/supabaseSync'
import { INITIAL_INTEGRA_GARDENS } from '@/lib/integra-santiago/gardensData'
import type { IntegraGarden } from '@/lib/integra-santiago/types'
import { DEFAULT_GAMA_VIDEO_SERVER } from '@/lib/video-verificacion/videoSync'

const AUTH_STORAGE_KEY = 'gama_integra_santiago_auth_v1'
const BRIDGE_URL = 'http://127.0.0.1:7788'
const GAMA_API_TOKEN = 'GamaKit2027!AutoSecret99'

type WizardStep = 1 | 2 | 3 | 4

export default function PreconfiguracionHub() {
  const [authorized, setAuthorized] = useState(false)
  const [password, setPassword] = useState('')
  const [authError, setAuthError] = useState('')

  const [gardens, setGardens] = useState<IntegraGarden[]>(INITIAL_INTEGRA_GARDENS)

  // Live bridge & central server status
  const [bridgeOnline, setBridgeOnline] = useState(false)
  const [mikrotikReachable, setMikrotikReachable] = useState(false)
  const [nextFreeKit, setNextFreeKit] = useState<number>(1)

  // Wizard state (1 question per screen)
  const [step, setStep] = useState<WizardStep>(1)
  const [kitNumber, setKitNumber] = useState<string>('1')
  const [abonado, setAbonado] = useState<string>('')
  const [routerPass, setRouterPass] = useState<string>('')

  const [configuring, setConfiguring] = useState(false)
  const [errorMsg, setErrorMsg] = useState('')
  const [doneInfo, setDoneInfo] = useState<{
    kitNum: number
    abonado: string
    nombre: string
    comuna: string
    direccion: string
  } | null>(null)

  useEffect(() => {
    try {
      if (localStorage.getItem(AUTH_STORAGE_KEY) === 'ok') setAuthorized(true)
    } catch {}
  }, [])

  const refreshNextKit = useCallback(async () => {
    try {
      const res = await fetch(`${DEFAULT_GAMA_VIDEO_SERVER}/gama-kit-api/next-kit`, {
        headers: { 'X-Gama-Token': GAMA_API_TOKEN },
        cache: 'no-store',
      })
      if (res.ok) {
        const data = await res.json()
        if (data?.ok && data.nextFree) {
          const nf = Number(data.nextFree)
          setNextFreeKit(nf)
          setKitNumber(String(nf))
          return nf
        }
      }
    } catch {}
    return null
  }, [])

  const checkBridge = useCallback(async () => {
    try {
      const ctrl = new AbortController()
      const t = setTimeout(() => ctrl.abort(), 2500)
      const res = await fetch(`${BRIDGE_URL}/status`, { signal: ctrl.signal, cache: 'no-store' })
      clearTimeout(t)
      if (res.ok) {
        const data = await res.json()
        setBridgeOnline(true)
        setMikrotikReachable(Boolean(data?.mikrotikReachable))
        return
      }
    } catch {}
    setBridgeOnline(false)
    setMikrotikReachable(false)
  }, [])

  useEffect(() => {
    if (!authorized) return
    checkBridge()
    refreshNextKit()
    loadCloudIntegraState().then((res) => {
      if (res.gardens.length > 0) setGardens(res.gardens)
    })
    const id = setInterval(checkBridge, 4000)
    return () => clearInterval(id)
  }, [authorized, checkBridge, refreshNextKit])

  // Auto-match garden by typed abonado so user sees the garden name immediately
  const matchedGarden = useMemo(() => {
    const ab = abonado.trim().toUpperCase()
    if (!ab) return null
    return gardens.find((g) => (g.numeroAbonado || '').trim().toUpperCase() === ab) || null
  }, [gardens, abonado])

  const handleLogin = (e: React.FormEvent) => {
    e.preventDefault()
    if (password.trim() === 'GamaAdmin2027') {
      setAuthorized(true)
      setAuthError('')
      try {
        localStorage.setItem(AUTH_STORAGE_KEY, 'ok')
      } catch {}
    } else {
      setAuthError('Clave incorrecta.')
    }
  }

  const handleRunConfigure = async (e: React.FormEvent) => {
    e.preventDefault()
    setErrorMsg('')
    const kNum = parseInt(kitNumber.trim(), 10)
    if (isNaN(kNum) || kNum < 1 || kNum > 250) {
      setErrorMsg('Número de Kit inválido (debe ser entre 1 y 250).')
      return
    }
    const abClean = abonado.trim().toUpperCase() || `KIT${kNum}`
    const gardenName = matchedGarden ? matchedGarden.nombre : `Kit #${kNum} (${abClean})`

    if (!bridgeOnline) {
      setErrorMsg('Primero abre "GAMA_PUENTE_TALLER.bat" en este PC (botón azul arriba) y vuelve a intentar.')
      return
    }

    setConfiguring(true)
    try {
      const res = await fetch(`${BRIDGE_URL}/configure`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          numero: kNum,
          abonado: abClean,
          nombre: gardenName,
          routerPass: routerPass.trim(),
        }),
      })
      const data = await res.json()

      if (!res.ok || !data?.ok) {
        setErrorMsg(data?.error || 'No se pudo configurar el MikroTik. Revisa la conexión y clave.')
        if (data?.nextFree) {
          setNextFreeKit(Number(data.nextFree))
          setKitNumber(String(data.nextFree))
        }
        setConfiguring(false)
        return
      }

      if (matchedGarden) {
        await saveCloudGarden({
          ...matchedGarden,
          mikrotikMac: data.mac || '',
          mikrotikWgPubKey: data.wgPubKey || '',
          cam1StreamUrl: data.cam1 || '',
          cam2StreamUrl: data.cam2 || '',
          camarasAsociadas: true,
          updatedAt: new Date().toISOString(),
        })
      }

      setDoneInfo({
        kitNum: kNum,
        abonado: abClean,
        nombre: gardenName,
        comuna: matchedGarden?.comuna || 'Integra Santiago',
        direccion: matchedGarden?.direccion || '',
      })
      setStep(4)
      refreshNextKit()
    } catch {
      setErrorMsg('Se perdió conexión con el Puente Taller. Verifica que GAMA_PUENTE_TALLER.bat esté abierto.')
    }
    setConfiguring(false)
  }

  const handleStartAnother = async () => {
    setErrorMsg('')
    setAbonado('')
    setRouterPass('')
    setDoneInfo(null)
    await refreshNextKit()
    setStep(1)
  }

  const handlePrintSticker = () => {
    if (!doneInfo) return
    const win = window.open('', '_blank', 'width=560,height=440')
    if (!win) return
    win.document.write(`<!doctype html>
<html lang="es"><head><meta charset="utf-8" /><title>KIT #${doneInfo.kitNum} · ${doneInfo.abonado}</title>
<style>
  * { box-sizing: border-box; font-family: Arial, sans-serif; }
  body { margin: 16px; color: #0f172a; }
  .card { border: 3px solid #0f172a; border-radius: 12px; padding: 16px; max-width: 500px; }
  .top { display: flex; justify-content: space-between; align-items: center; border-bottom: 2px solid #0f172a; padding-bottom: 10px; margin-bottom: 12px; }
  .badge { background: #0f172a; color: #fff; padding: 6px 12px; border-radius: 8px; font-size: 20px; font-weight: 900; }
  .ports { border: 2px solid #0284c7; background: #f0f9ff; border-radius: 8px; padding: 10px; margin: 10px 0; }
  @media print { .no-print { display: none; } }
</style></head><body>
  <div class="card">
    <div class="top">
      <div><b>GAMA SEGURIDAD</b><br/><small>Kit Cámaras 24/7 (Fábrica 123456)</small></div>
      <div class="badge">KIT #${doneInfo.kitNum} · ${doneInfo.abonado}</div>
    </div>
    <h2 style="margin:0 0 4px;">${doneInfo.nombre}</h2>
    <div style="font-size:13px;color:#475569;margin-bottom:8px;">${doneInfo.comuna} ${doneInfo.direccion ? '· ' + doneInfo.direccion : ''}</div>
    <div class="ports">
      <b>Conexión en Jardín:</b>
      <ul style="margin:6px 0 0;padding-left:18px;line-height:1.6;">
        <li><b>PUERTO 1:</b> Cable al Router de Integra (Internet)</li>
        <li><b>PUERTO 2:</b> Cámara 1 + Transformador 12V 2A</li>
        <li><b>PUERTO 3:</b> Cámara 2 + Transformador 12V 2A</li>
      </ul>
    </div>
  </div>
  <div class="no-print" style="margin-top:12px;"><button onclick="window.print()" style="padding:10px 18px;background:#0f172a;color:#fff;border:none;border-radius:8px;font-weight:700;cursor:pointer;">🖨️ Imprimir</button></div>
</body></html>`)
    win.document.close()
  }

  if (!authorized) {
    return (
      <div className="min-h-screen bg-slate-950 text-slate-100 flex items-center justify-center p-4">
        <div className="w-full max-w-sm rounded-2xl border border-slate-800 bg-slate-900 p-6 shadow-2xl">
          <h1 className="text-xl font-extrabold text-white mb-1">⚙️ Configurar MikroTik</h1>
          <p className="text-xs text-slate-400 mb-4">Asistente paso a paso · Gama Seguridad</p>
          <form onSubmit={handleLogin} className="space-y-3">
            <input
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="Clave Administrador"
              className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3.5 py-3 text-sm text-white focus:border-emerald-500 focus:outline-none"
              autoFocus
            />
            {authError && <p className="text-xs text-rose-400 font-bold">{authError}</p>}
            <button type="submit" className="w-full rounded-xl bg-emerald-600 hover:bg-emerald-500 py-3 text-sm font-extrabold text-white">
              Ingresar
            </button>
          </form>
        </div>
      </div>
    )
  }

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100 flex flex-col">
      {/* Minimal Responsive Header */}
      <header className="sticky top-0 z-20 border-b border-slate-800 bg-slate-900/95 backdrop-blur">
        <div className="mx-auto max-w-2xl px-3 sm:px-4 py-2.5 flex flex-wrap items-center justify-between gap-2">
          <div className="text-sm sm:text-base font-black text-white">⚙️ Configurar MikroTik</div>
          <div className="flex items-center gap-1.5 sm:gap-2">
            <Link
              href="/video-verificacion"
              className="rounded-xl border border-emerald-500/40 bg-emerald-500/15 hover:bg-emerald-500/25 px-2.5 sm:px-3 py-1.5 text-[11px] sm:text-xs font-bold text-emerald-200"
            >
              📹 Cámaras
            </Link>
            <Link
              href="/integra-santiago"
              className="rounded-xl border border-slate-700 bg-slate-800 hover:bg-slate-700 px-2.5 sm:px-3 py-1.5 text-[11px] sm:text-xs font-bold text-slate-200"
            >
              🏫 Jardines
            </Link>
          </div>
        </div>
      </header>

      {/* Centered Responsive Single-Question Wizard */}
      <main className="flex-1 flex flex-col items-center justify-center px-3 py-5 sm:p-6">
        <div className="w-full max-w-md sm:max-w-lg space-y-3.5 sm:space-y-4">
          {/* Compact Connection Strip */}
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 rounded-2xl border border-slate-800 bg-slate-900 px-3.5 py-2.5 text-xs font-bold">
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
              <span className={bridgeOnline ? 'text-emerald-300' : 'text-amber-300'}>
                {bridgeOnline ? '🟢 Puente OK' : '🟡 Puente Apagado'}
              </span>
              <span className={mikrotikReachable ? 'text-emerald-300' : 'text-slate-400'}>
                {mikrotikReachable ? '🟢 MikroTik Conectado' : '⚪ Conecta el MikroTik'}
              </span>
            </div>
            {!bridgeOnline && (
              <a
                href="/GAMA_PUENTE_TALLER.bat"
                download
                className="w-full sm:w-auto text-center rounded-xl bg-sky-600 hover:bg-sky-500 px-3 py-2 sm:py-1.5 text-xs font-extrabold text-white"
              >
                ⬇️ Abrir Puente Taller
              </a>
            )}
          </div>

          {/* Progress Dots */}
          <div className="flex items-center justify-between px-1 sm:px-2 text-[11px] sm:text-xs font-bold text-slate-400">
            <span className={step >= 1 ? 'text-emerald-300' : ''}>1. Kit</span>
            <span className="h-px flex-1 mx-1.5 sm:mx-2 bg-slate-800" />
            <span className={step >= 2 ? 'text-emerald-300' : ''}>2. Abonado</span>
            <span className="h-px flex-1 mx-1.5 sm:mx-2 bg-slate-800" />
            <span className={step >= 3 ? 'text-emerald-300' : ''}>3. Clave</span>
            <span className="h-px flex-1 mx-1.5 sm:mx-2 bg-slate-800" />
            <span className={step >= 4 ? 'text-emerald-300' : ''}>4. Listo</span>
          </div>

          {/* Wizard Card */}
          <div className="rounded-2xl sm:rounded-3xl border border-slate-800 bg-slate-900 p-5 sm:p-8 shadow-2xl">
            {/* PASO 1: Número de Kit */}
            {step === 1 && (
              <form
                onSubmit={(e) => {
                  e.preventDefault()
                  setErrorMsg('')
                  setStep(2)
                }}
                className="space-y-5"
              >
                <div>
                  <div className="text-xs font-extrabold uppercase tracking-wider text-sky-400">Paso 1 de 3</div>
                  <h2 className="mt-1 text-2xl font-black text-white">Número de Kit</h2>
                  <p className="mt-1 text-xs text-slate-400">
                    La central te asignó automáticamente el siguiente número libre (sin duplicados).
                  </p>
                </div>

                <input
                  type="number"
                  min={1}
                  max={250}
                  value={kitNumber}
                  onChange={(e) => setKitNumber(e.target.value)}
                  className="w-full rounded-2xl border-2 border-sky-500/60 bg-slate-950 px-4 py-4 text-center text-4xl font-black text-sky-300 focus:border-sky-400 focus:outline-none"
                  autoFocus
                  required
                />
                <p className="text-center text-xs text-slate-400">
                  Siguiente libre en el servidor: <b className="text-emerald-300">KIT #{nextFreeKit}</b>
                </p>

                <button
                  type="submit"
                  className="w-full rounded-2xl bg-sky-600 hover:bg-sky-500 py-4 text-base font-black text-white shadow-lg"
                >
                  Continuar →
                </button>
              </form>
            )}

            {/* PASO 2: Número de Abonado */}
            {step === 2 && (
              <form
                onSubmit={(e) => {
                  e.preventDefault()
                  if (!abonado.trim()) {
                    setErrorMsg('Ingresa el número de abonado (ej. C871).')
                    return
                  }
                  setErrorMsg('')
                  setStep(3)
                }}
                className="space-y-5"
              >
                <div>
                  <div className="text-xs font-extrabold uppercase tracking-wider text-sky-400">
                    Paso 2 de 3 · KIT #{kitNumber}
                  </div>
                  <h2 className="mt-1 text-2xl font-black text-white">Número de Abonado</h2>
                  <p className="mt-1 text-xs text-slate-400">
                    Escribe el código de abonado (ej. <code>C871</code>).
                  </p>
                </div>

                <input
                  type="text"
                  value={abonado}
                  onChange={(e) => {
                    setAbonado(e.target.value.toUpperCase())
                    setErrorMsg('')
                  }}
                  placeholder="Ej. C871"
                  className="w-full rounded-2xl border-2 border-emerald-500/60 bg-slate-950 px-4 py-4 text-center text-3xl font-black text-emerald-300 uppercase focus:border-emerald-400 focus:outline-none"
                  autoFocus
                  required
                />

                {matchedGarden && (
                  <div className="rounded-xl border border-emerald-500/40 bg-emerald-500/10 px-4 py-2.5 text-center text-xs font-bold text-emerald-200">
                    ✅ Jardín #{matchedGarden.numero}: <b>{matchedGarden.nombre}</b> ({matchedGarden.comuna})
                  </div>
                )}

                {errorMsg && <p className="text-center text-xs font-bold text-rose-400">{errorMsg}</p>}

                <div className="flex gap-3">
                  <button
                    type="button"
                    onClick={() => setStep(1)}
                    className="rounded-2xl border border-slate-700 bg-slate-800 hover:bg-slate-700 px-5 py-4 text-sm font-bold text-slate-200"
                  >
                    ← Atrás
                  </button>
                  <button
                    type="submit"
                    className="flex-1 rounded-2xl bg-sky-600 hover:bg-sky-500 py-4 text-base font-black text-white shadow-lg"
                  >
                    Continuar →
                  </button>
                </div>
              </form>
            )}

            {/* PASO 3: Clave del MikroTik + Botón Configurar */}
            {step === 3 && (
              <form onSubmit={handleRunConfigure} className="space-y-5">
                <div>
                  <div className="text-xs font-extrabold uppercase tracking-wider text-amber-400">
                    Paso 3 de 3 · KIT #{kitNumber} · {abonado}
                  </div>
                  <h2 className="mt-1 text-2xl font-black text-white">Clave del MikroTik</h2>
                  <p className="mt-1 text-xs text-slate-400">
                    Ingresa el <b>&quot;Password&quot;</b> impreso en la etiqueta debajo del router (distinto a WiFi Key).
                  </p>
                </div>

                <input
                  type="text"
                  value={routerPass}
                  onChange={(e) => {
                    setRouterPass(e.target.value)
                    setErrorMsg('')
                  }}
                  placeholder="Ej. 3K4AY3LN6F"
                  className="w-full rounded-2xl border-2 border-amber-500/60 bg-slate-950 px-4 py-4 text-center text-2xl font-mono font-black text-white focus:border-amber-400 focus:outline-none"
                  autoFocus
                  required
                />

                {errorMsg && (
                  <div className="rounded-xl border border-rose-500/50 bg-rose-500/15 p-3 text-xs font-bold text-rose-200">
                    {errorMsg}
                  </div>
                )}

                <div className="flex gap-3">
                  <button
                    type="button"
                    disabled={configuring}
                    onClick={() => {
                      setErrorMsg('')
                      setStep(2)
                    }}
                    className="rounded-2xl border border-slate-700 bg-slate-800 hover:bg-slate-700 px-5 py-4 text-sm font-bold text-slate-200 disabled:opacity-50"
                  >
                    ← Atrás
                  </button>
                  <button
                    type="submit"
                    disabled={configuring}
                    className="flex-1 rounded-2xl bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 py-4 text-base font-black text-white shadow-xl"
                  >
                    {configuring ? '⏳ Configurando...' : '⚡ Configurar Ahora'}
                  </button>
                </div>
              </form>
            )}

            {/* PASO 4: ¡LISTO! */}
            {step === 4 && doneInfo && (
              <div className="space-y-5 text-center">
                <div className="inline-flex h-16 w-16 items-center justify-center rounded-full bg-emerald-500/20 border-2 border-emerald-400 text-3xl">
                  ✅
                </div>
                <div>
                  <h2 className="text-2xl font-black text-emerald-300">
                    ¡KIT #{doneInfo.kitNum} ({doneInfo.abonado}) LISTO!
                  </h2>
                  <p className="mt-1 text-xs text-slate-300">{doneInfo.nombre}</p>
                </div>

                <div className="rounded-2xl border border-slate-800 bg-slate-950 p-4 text-left text-xs text-slate-200 space-y-1.5">
                  <div><b>Puerto 1:</b> Cable al Router de Integra (Internet)</div>
                  <div><b>Puerto 2:</b> Cámara 1 nueva sellada (clave <code>123456</code>)</div>
                  <div><b>Puerto 3:</b> Cámara 2 nueva sellada (clave <code>123456</code>)</div>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <button
                    type="button"
                    onClick={handlePrintSticker}
                    className="rounded-2xl border border-amber-500/40 bg-amber-500/15 hover:bg-amber-500/25 py-3 text-xs font-extrabold text-amber-200"
                  >
                    🏷️ Imprimir Etiqueta
                  </button>
                  <Link
                    href={`/video-verificacion?abonado=${encodeURIComponent(doneInfo.abonado)}`}
                    target="_blank"
                    className="rounded-2xl border border-emerald-500/40 bg-emerald-500/15 hover:bg-emerald-500/25 py-3 text-xs font-extrabold text-emerald-200"
                  >
                    📹 Ver Cámaras
                  </Link>
                </div>

                <button
                  type="button"
                  onClick={handleStartAnother}
                  className="w-full rounded-2xl bg-sky-600 hover:bg-sky-500 py-4 text-base font-black text-white shadow-lg"
                >
                  + Configurar Otro MikroTik
                </button>
              </div>
            )}
          </div>
        </div>
      </main>
    </div>
  )
}
