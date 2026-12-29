'use client'

import React, { useCallback, useEffect, useMemo, useState } from 'react'
import Link from 'next/link'
import { loadCloudIntegraState, saveCloudGarden } from '@/lib/integra-santiago/supabaseSync'
import { INITIAL_INTEGRA_GARDENS } from '@/lib/integra-santiago/gardensData'
import type { IntegraGarden } from '@/lib/integra-santiago/types'
import { DEFAULT_GAMA_VIDEO_SERVER } from '@/lib/video-verificacion/videoSync'

const AUTH_STORAGE_KEY = 'gama_integra_santiago_auth_v1'
const GAMA_API_TOKEN = 'GamaKit2027!AutoSecret99'

type WizardStep = 1 | 2 | 3

interface LiveKitItem {
  numero: number
  abonado: string
  online: boolean
  lastHandshakeSec: number | null
}

export default function PreconfiguracionHub() {
  const [authorized, setAuthorized] = useState(false)
  const [password, setPassword] = useState('')
  const [authError, setAuthError] = useState('')

  const [gardens, setGardens] = useState<IntegraGarden[]>(INITIAL_INTEGRA_GARDENS)
  const [liveKits, setLiveKits] = useState<LiveKitItem[]>([])
  const [loadingKits, setLoadingKits] = useState(true)

  // Ultra-clean 3-step phone-first wizard (ZERO .bat, ZERO PC needed!)
  const [step, setStep] = useState<WizardStep>(1)
  const [kitNumber, setKitNumber] = useState<string>('')
  const [abonado, setAbonado] = useState<string>('')

  const [saving, setSaving] = useState(false)
  const [errorMsg, setErrorMsg] = useState('')
  const [doneInfo, setDoneInfo] = useState<{
    kitNum: number
    abonado: string
    nombre: string
  } | null>(null)

  useEffect(() => {
    try {
      if (localStorage.getItem(AUTH_STORAGE_KEY) === 'ok') setAuthorized(true)
    } catch {}
  }, [])

  const refreshLiveKits = useCallback(async () => {
    setLoadingKits(true)
    try {
      const res = await fetch(`${DEFAULT_GAMA_VIDEO_SERVER}/gama-kit-api/kits-live`, {
        headers: { 'X-Gama-Token': GAMA_API_TOKEN },
        cache: 'no-store',
      })
      if (res.ok) {
        const data = await res.json()
        if (data?.ok && Array.isArray(data.kits)) {
          setLiveKits(data.kits)
          if (!kitNumber && data.kits.length > 0) {
            const firstOnline = data.kits.find((k: LiveKitItem) => k.online) || data.kits[0]
            setKitNumber(String(firstOnline.numero))
          }
        }
      }
    } catch {}
    setLoadingKits(false)
  }, [kitNumber])

  useEffect(() => {
    if (!authorized) return
    refreshLiveKits()
    loadCloudIntegraState().then((res) => {
      if (res.gardens.length > 0) setGardens(res.gardens)
    })
    const id = setInterval(refreshLiveKits, 10000)
    return () => clearInterval(id)
  }, [authorized, refreshLiveKits])

  const matchedGarden = useMemo(() => {
    const ab = abonado.trim().toUpperCase()
    if (!ab) return null
    return gardens.find((g) => (g.numeroAbonado || '').trim().toUpperCase() === ab) || null
  }, [gardens, abonado])

  const selectedLiveKit = useMemo(() => {
    const n = parseInt(kitNumber.trim(), 10)
    return liveKits.find((k) => k.numero === n) || null
  }, [liveKits, kitNumber])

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

  // 100% Cloud HTTPS call directly from ANY phone (iPhone/Android) or PC — ZERO .bat!
  const handleAssociateNow = async (e: React.FormEvent) => {
    e.preventDefault()
    setErrorMsg('')
    const kNum = parseInt(kitNumber.trim(), 10)
    if (isNaN(kNum) || kNum < 1 || kNum > 250) {
      setErrorMsg('Ingresa un número de Kit válido.')
      return
    }
    const abClean = abonado.trim().toUpperCase()
    if (!abClean) {
      setErrorMsg('Ingresa el número de Abonado (ej. C871).')
      return
    }
    const gardenName = matchedGarden ? matchedGarden.nombre : `Kit #${kNum} (${abClean})`

    setSaving(true)
    try {
      const res = await fetch(`${DEFAULT_GAMA_VIDEO_SERVER}/gama-kit-api/associate-kit`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-Gama-Token': GAMA_API_TOKEN,
        },
        body: JSON.stringify({
          numero: kNum,
          abonado: abClean,
          nombre: gardenName,
        }),
      })
      const data = await res.json()
      if (!res.ok || !data?.ok) {
        setErrorMsg(data?.error || 'No se pudo asociar el Kit. Verifica que el número de Kit exista.')
        setSaving(false)
        return
      }

      if (matchedGarden) {
        await saveCloudGarden({
          ...matchedGarden,
          cam1StreamUrl: data.cam1 || '',
          cam2StreamUrl: data.cam2 || '',
          camarasAsociadas: true,
          updatedAt: new Date().toISOString(),
        })
      }

      setDoneInfo({ kitNum: kNum, abonado: abClean, nombre: gardenName })
      setStep(3)
      refreshLiveKits()
    } catch {
      setErrorMsg('Error de red al conectar con el servidor central. Revisa tu señal e intenta de nuevo.')
    }
    setSaving(false)
  }

  const handleReset = () => {
    setErrorMsg('')
    setAbonado('')
    setDoneInfo(null)
    setStep(1)
    refreshLiveKits()
  }

  if (!authorized) {
    return (
      <div className="min-h-screen bg-slate-950 text-slate-100 flex items-center justify-center p-4">
        <div className="w-full max-w-sm rounded-2xl border border-slate-800 bg-slate-900 p-6 shadow-2xl">
          <h1 className="text-xl font-extrabold text-white mb-1">📹 Asociar Kit Cámaras</h1>
          <p className="text-xs text-slate-400 mb-4">Directo desde celular o PC · Sin programas</p>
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
            <button
              type="submit"
              className="w-full rounded-xl bg-emerald-600 hover:bg-emerald-500 py-3 text-sm font-extrabold text-white"
            >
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
        <div className="mx-auto max-w-lg px-3 sm:px-4 py-2.5 flex items-center justify-between gap-2">
          <div className="text-sm sm:text-base font-black text-white">📹 Asociar Kit en Terreno</div>
          <div className="flex items-center gap-1.5">
            <Link
              href="/video-verificacion"
              className="rounded-xl border border-emerald-500/40 bg-emerald-500/15 hover:bg-emerald-500/25 px-2.5 py-1.5 text-[11px] sm:text-xs font-bold text-emerald-200"
            >
              📹 Ver Cámaras
            </Link>
            <Link
              href="/integra-santiago"
              className="rounded-xl border border-slate-700 bg-slate-800 hover:bg-slate-700 px-2.5 py-1.5 text-[11px] sm:text-xs font-bold text-slate-200"
            >
              🏫 Jardines
            </Link>
          </div>
        </div>
      </header>

      {/* Centered Mobile-First 3-Step Wizard */}
      <main className="flex-1 flex flex-col items-center justify-center px-3 py-5 sm:p-6">
        <div className="w-full max-w-md space-y-4">
          {/* Progress */}
          <div className="flex items-center justify-between px-2 text-xs font-bold text-slate-400">
            <span className={step >= 1 ? 'text-emerald-300' : ''}>1. Elegir Kit</span>
            <span className="h-px flex-1 mx-2 bg-slate-800" />
            <span className={step >= 2 ? 'text-emerald-300' : ''}>2. Abonado</span>
            <span className="h-px flex-1 mx-2 bg-slate-800" />
            <span className={step >= 3 ? 'text-emerald-300' : ''}>3. Listo</span>
          </div>

          <div className="rounded-3xl border border-slate-800 bg-slate-900 p-5 sm:p-7 shadow-2xl">
            {/* PASO 1: Elegir Kit enchufado */}
            {step === 1 && (
              <form
                onSubmit={(e) => {
                  e.preventDefault()
                  if (!kitNumber.trim()) {
                    setErrorMsg('Elige o escribe el número de Kit de la caja.')
                    return
                  }
                  setErrorMsg('')
                  setStep(2)
                }}
                className="space-y-5"
              >
                <div>
                  <div className="text-xs font-extrabold uppercase tracking-wider text-sky-400">Paso 1 de 2</div>
                  <h2 className="mt-1 text-2xl font-black text-white">¿Qué Kit enchufaste?</h2>
                  <p className="mt-1 text-xs text-slate-400">
                    Funciona directo desde tu celular (4G/Wi-Fi), sin PC ni programas.
                  </p>
                </div>

                {/* Live Kits Tap Pills */}
                <div className="space-y-2">
                  <div className="flex items-center justify-between text-[11px] font-bold text-slate-400">
                    <span>Kits detectados en la Central:</span>
                    <button
                      type="button"
                      onClick={refreshLiveKits}
                      className="text-sky-400 hover:text-sky-300 font-bold"
                    >
                      🔄 Actualizar
                    </button>
                  </div>
                  {loadingKits && liveKits.length === 0 ? (
                    <div className="text-xs text-slate-400 py-2">Buscando kits en línea...</div>
                  ) : liveKits.length > 0 ? (
                    <div className="grid grid-cols-2 gap-2">
                      {liveKits.map((k) => {
                        const selected = kitNumber === String(k.numero)
                        return (
                          <button
                            key={k.numero}
                            type="button"
                            onClick={() => {
                              setKitNumber(String(k.numero))
                              setErrorMsg('')
                            }}
                            className={`rounded-2xl border p-3 text-left transition ${
                              selected
                                ? 'border-emerald-400 bg-emerald-500/20'
                                : 'border-slate-800 bg-slate-950 hover:border-slate-600'
                            }`}
                          >
                            <div className="flex items-center justify-between">
                              <span className="text-base font-black text-white">KIT #{k.numero}</span>
                              <span className="text-xs">{k.online ? '🟢' : '⚪'}</span>
                            </div>
                            <div className="mt-0.5 text-[11px] font-bold text-slate-400 truncate">
                              {k.online ? 'En línea ahora' : 'Desconectado'} · {k.abonado}
                            </div>
                          </button>
                        )
                      })}
                    </div>
                  ) : (
                    <div className="rounded-xl border border-slate-800 bg-slate-950 p-3 text-xs text-slate-400">
                      Aún no hay kits preparados en bodega.
                    </div>
                  )}
                </div>

                <div>
                  <label className="block text-[11px] font-bold text-slate-400 mb-1">
                    O escribe el N° de Kit de la caja:
                  </label>
                  <input
                    type="number"
                    min={1}
                    max={250}
                    value={kitNumber}
                    onChange={(e) => {
                      setKitNumber(e.target.value)
                      setErrorMsg('')
                    }}
                    placeholder="Ej. 1"
                    className="w-full rounded-2xl border-2 border-sky-500/50 bg-slate-950 px-4 py-3 text-center text-2xl font-black text-sky-300 focus:border-sky-400 focus:outline-none"
                    required
                  />
                </div>

                {errorMsg && <p className="text-center text-xs font-bold text-rose-400">{errorMsg}</p>}

                <button
                  type="submit"
                  className="w-full rounded-2xl bg-sky-600 hover:bg-sky-500 py-4 text-base font-black text-white shadow-lg"
                >
                  Continuar →
                </button>
              </form>
            )}

            {/* PASO 2: Abonado + Asociar directo en la nube */}
            {step === 2 && (
              <form onSubmit={handleAssociateNow} className="space-y-5">
                <div>
                  <div className="text-xs font-extrabold uppercase tracking-wider text-emerald-400">
                    Paso 2 de 2 · KIT #{kitNumber} {selectedLiveKit?.online ? '🟢 En Línea' : ''}
                  </div>
                  <h2 className="mt-1 text-2xl font-black text-white">¿A qué Abonado lo asociamos?</h2>
                  <p className="mt-1 text-xs text-slate-400">
                    Escribe el código de abonado de este jardín (ej. <code>C871</code>).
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

                {errorMsg && (
                  <div className="rounded-xl border border-rose-500/50 bg-rose-500/15 p-3 text-xs font-bold text-rose-200">
                    {errorMsg}
                  </div>
                )}

                <div className="flex gap-3">
                  <button
                    type="button"
                    disabled={saving}
                    onClick={() => {
                      setErrorMsg('')
                      setStep(1)
                    }}
                    className="rounded-2xl border border-slate-700 bg-slate-800 hover:bg-slate-700 px-5 py-4 text-sm font-bold text-slate-200 disabled:opacity-50"
                  >
                    ← Atrás
                  </button>
                  <button
                    type="submit"
                    disabled={saving}
                    className="flex-1 rounded-2xl bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 py-4 text-base font-black text-white shadow-xl"
                  >
                    {saving ? '⏳ Asociando...' : '🔗 Asociar Cámaras'}
                  </button>
                </div>
              </form>
            )}

            {/* PASO 3: ¡LISTO! */}
            {step === 3 && doneInfo && (
              <div className="space-y-5 text-center">
                <div className="inline-flex h-16 w-16 items-center justify-center rounded-full bg-emerald-500/20 border-2 border-emerald-400 text-3xl">
                  ✅
                </div>
                <div>
                  <h2 className="text-2xl font-black text-emerald-300">
                    ¡KIT #{doneInfo.kitNum} ASOCIADO A {doneInfo.abonado}!
                  </h2>
                  <p className="mt-1 text-xs text-slate-300">{doneInfo.nombre}</p>
                </div>

                <Link
                  href={`/video-verificacion?abonado=${encodeURIComponent(doneInfo.abonado)}`}
                  className="block w-full rounded-2xl bg-emerald-600 hover:bg-emerald-500 py-4 text-base font-black text-white shadow-xl"
                >
                  📹 Ver las 2 Cámaras en Vivo Ahora
                </Link>

                <button
                  type="button"
                  onClick={handleReset}
                  className="w-full rounded-2xl border border-slate-700 bg-slate-800 hover:bg-slate-700 py-3.5 text-sm font-bold text-slate-200"
                >
                  + Asociar Otro Jardín
                </button>
              </div>
            )}
          </div>
        </div>
      </main>
    </div>
  )
}
