'use client'

import React, { useCallback, useEffect, useMemo, useState } from 'react'
import Link from 'next/link'
import { loadCloudIntegraState, saveCloudGarden } from '@/lib/integra-santiago/supabaseSync'
import { INITIAL_INTEGRA_GARDENS } from '@/lib/integra-santiago/gardensData'
import type { IntegraGarden } from '@/lib/integra-santiago/types'
import {
  DEFAULT_GAMA_VIDEO_SERVER,
  loadPreconfigManagerCloud,
  savePreconfigManagerCloud,
  type GardenPreconfigEntry,
  type PreconfigStage,
} from '@/lib/video-verificacion/videoSync'

const AUTH_STORAGE_KEY = 'gama_integra_santiago_auth_v1'
const LOCAL_PRECONFIG_KEY = 'gama_mikrotik_preconfig_v1'
const BRIDGE_URL = 'http://127.0.0.1:7788'
const GAMA_API_TOKEN = 'GamaKit2027!AutoSecret99'

type FilterMode =
  | 'all'
  | 'instalados_sin_kit'
  | 'pendiente'
  | 'router_programado'
  | 'en_linea'
  | 'zona_roja'

interface ServerKitInfo {
  numero: number
  abonado: string
}

const STAGE_META: Record<
  PreconfigStage,
  { label: string; short: string; badgeClass: string; icon: string }
> = {
  pendiente: {
    label: 'Pendiente Taller',
    short: 'Pendiente',
    badgeClass: 'bg-slate-800 text-slate-300 border-slate-700',
    icon: '⏳',
  },
  router_programado: {
    label: 'Kit Programado',
    short: 'Programado',
    badgeClass: 'bg-sky-500/15 text-sky-300 border-sky-500/40',
    icon: '✅',
  },
  despachado: {
    label: 'Despachado',
    short: 'Despachado',
    badgeClass: 'bg-amber-500/15 text-amber-300 border-amber-500/40',
    icon: '🚚',
  },
  en_linea: {
    label: 'En Línea 24/7',
    short: 'En Línea',
    badgeClass: 'bg-emerald-500/15 text-emerald-300 border-emerald-500/40',
    icon: '🟢',
  },
}

function normText(s: string): string {
  return (s || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim()
}

function buildDefaultEntry(garden: IntegraGarden): GardenPreconfigEntry {
  const hasWg = Boolean((garden.mikrotikWgPubKey || '').trim())
  const isAssociated = Boolean(garden.camarasAsociadas)
  return {
    gardenId: garden.id,
    numero: garden.numero,
    abonado: (garden.numeroAbonado || '').trim().toUpperCase(),
    stage: isAssociated ? 'en_linea' : hasWg ? 'router_programado' : 'pendiente',
    mikrotikMac: garden.mikrotikMac || '',
    mikrotikSerial: '',
    mikrotikWgPubKey: garden.mikrotikWgPubKey || '',
    cam1Serial: garden.acta?.camara1Serial || '',
    cam2Serial: garden.acta?.camara2Serial || '',
    responsable: 'Andrés Alzamora',
    notasTaller: '',
    updatedAt: garden.updatedAt || '',
  }
}

export default function PreconfiguracionHub() {
  const [authorized, setAuthorized] = useState(false)
  const [password, setPassword] = useState('')
  const [authError, setAuthError] = useState('')

  const [gardens, setGardens] = useState<IntegraGarden[]>(INITIAL_INTEGRA_GARDENS)
  const [entries, setEntries] = useState<Record<string, GardenPreconfigEntry>>({})
  const [loading, setLoading] = useState(true)
  const [toast, setToast] = useState('')

  // Live Local Bridge status (http://127.0.0.1:7788)
  const [bridgeOnline, setBridgeOnline] = useState(false)
  const [mikrotikReachable, setMikrotikReachable] = useState(false)

  // Live DigitalOcean central registry (anti-duplicate brain)
  const [nextFreeKit, setNextFreeKit] = useState<number>(1)
  const [serverUsedKits, setServerUsedKits] = useState<ServerKitInfo[]>([])
  const [serverOnline, setServerOnline] = useState(false)

  // Filters & selection
  const [search, setSearch] = useState('')
  const [filterMode, setFilterMode] = useState<FilterMode>('all')
  const [selectedGardenId, setSelectedGardenId] = useState<string>(INITIAL_INTEGRA_GARDENS[0]?.id || 'IS-001')

  // Simple 1-click form fields
  const [kitNumberInput, setKitNumberInput] = useState<string>('1')
  const [abonadoInput, setAbonadoInput] = useState<string>('')
  const [routerPassInput, setRouterPassInput] = useState<string>('')
  const [ipStartInput, setIpStartInput] = useState<string>('101')

  // Live execution state
  const [configuring, setConfiguring] = useState(false)
  const [configResult, setConfigResult] = useState<{
    type: 'success' | 'error'
    message: string
    kitNum?: number
    abonado?: string
    mac?: string
  } | null>(null)

  const showToast = (msg: string) => {
    setToast(msg)
    setTimeout(() => setToast(''), 3600)
  }

  // Restore admin session
  useEffect(() => {
    try {
      if (localStorage.getItem(AUTH_STORAGE_KEY) === 'ok') {
        setAuthorized(true)
      }
      const cached = localStorage.getItem(LOCAL_PRECONFIG_KEY)
      if (cached) {
        const parsed = JSON.parse(cached)
        if (parsed && typeof parsed === 'object') setEntries(parsed)
      }
    } catch {}
  }, [])

  // Fetch central DigitalOcean next-kit & used kits list
  const refreshServerKits = useCallback(async () => {
    try {
      const res = await fetch(`${DEFAULT_GAMA_VIDEO_SERVER}/gama-kit-api/next-kit`, {
        headers: { 'X-Gama-Token': GAMA_API_TOKEN },
        cache: 'no-store',
      })
      if (res.ok) {
        const data = await res.json()
        if (data?.ok) {
          setServerOnline(true)
          const nf = Number(data.nextFree) || 1
          setNextFreeKit(nf)
          setServerUsedKits(Array.isArray(data.used) ? data.used : [])
          setKitNumberInput((prev) => (prev ? prev : String(nf)))
          return nf
        }
      }
    } catch {}
    setServerOnline(false)
    return null
  }, [])

  // Poll local workshop bridge (127.0.0.1:7788) every 4s
  const checkBridge = useCallback(async () => {
    try {
      const ctrl = new AbortController()
      const timer = setTimeout(() => ctrl.abort(), 2500)
      const res = await fetch(`${BRIDGE_URL}/status`, { signal: ctrl.signal, cache: 'no-store' })
      clearTimeout(timer)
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
    refreshServerKits()
    const id = setInterval(checkBridge, 4000)
    return () => clearInterval(id)
  }, [authorized, checkBridge, refreshServerKits])

  // Load 102 gardens + cloud preconfig entries
  useEffect(() => {
    if (!authorized) return
    let mounted = true
    ;(async () => {
      setLoading(true)
      const [integraRes, preconfigRes] = await Promise.all([
        loadCloudIntegraState(),
        loadPreconfigManagerCloud(),
      ])
      if (!mounted) return
      const loadedGardens = integraRes.gardens.length > 0 ? integraRes.gardens : INITIAL_INTEGRA_GARDENS
      setGardens(loadedGardens)

      const merged: Record<string, GardenPreconfigEntry> = {}
      for (const g of loadedGardens) {
        const base = buildDefaultEntry(g)
        const saved = preconfigRes.entries[g.id]
        merged[g.id] = saved ? { ...base, ...saved, abonado: saved.abonado || base.abonado } : base
      }
      setEntries(merged)
      try {
        localStorage.setItem(LOCAL_PRECONFIG_KEY, JSON.stringify(merged))
      } catch {}

      const firstPriority =
        loadedGardens.find((g) => g.estado === 'instalado' && merged[g.id]?.stage === 'pendiente') ||
        loadedGardens[0]
      if (firstPriority) setSelectedGardenId(firstPriority.id)
      setLoading(false)
    })()
    return () => {
      mounted = false
    }
  }, [authorized])

  const selectedGarden = useMemo(
    () => gardens.find((g) => g.id === selectedGardenId) || gardens[0],
    [gardens, selectedGardenId]
  )

  // Update simple form when selecting another garden
  useEffect(() => {
    if (!selectedGarden) return
    const current = entries[selectedGarden.id] || buildDefaultEntry(selectedGarden)
    setAbonadoInput((current.abonado || selectedGarden.numeroAbonado || '').trim().toUpperCase())
    setKitNumberInput(String(nextFreeKit))
    setConfigResult(null)
  }, [selectedGarden, entries, nextFreeKit])

  const stats = useMemo(() => {
    let pendiente = 0
    let programado = 0
    let enLinea = 0
    let instaladosSinKit = 0
    for (const g of gardens) {
      const e = entries[g.id] || buildDefaultEntry(g)
      if (e.stage === 'pendiente') pendiente++
      else if (e.stage === 'router_programado' || e.stage === 'despachado') programado++
      else if (e.stage === 'en_linea') enLinea++
      if (g.estado === 'instalado' && e.stage === 'pendiente') instaladosSinKit++
    }
    return { pendiente, programado, enLinea, instaladosSinKit }
  }, [gardens, entries])

  const filteredGardens = useMemo(() => {
    const tokens = normText(search).split(/\s+/).filter(Boolean)
    return gardens.filter((g) => {
      const e = entries[g.id] || buildDefaultEntry(g)
      if (filterMode === 'instalados_sin_kit' && !(g.estado === 'instalado' && e.stage === 'pendiente')) return false
      if (filterMode === 'zona_roja' && g.prioridad !== 'zona_roja') return false
      if (filterMode === 'pendiente' && e.stage !== 'pendiente') return false
      if (filterMode === 'router_programado' && e.stage !== 'router_programado' && e.stage !== 'despachado')
        return false
      if (filterMode === 'en_linea' && e.stage !== 'en_linea') return false
      if (tokens.length === 0) return true
      const haystack = normText(`#${g.numero} ${g.nombre} ${g.comuna} ${g.direccion} ${e.abonado} ${g.numeroAbonado}`)
      return tokens.every((t) => haystack.includes(t))
    })
  }, [gardens, entries, search, filterMode])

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

  const handleLogout = () => {
    setAuthorized(false)
    setPassword('')
    try {
      localStorage.removeItem(AUTH_STORAGE_KEY)
    } catch {}
  }

  // THE 1-CLICK GREEN BUTTON: configures MikroTik + DigitalOcean (with anti-duplicate) + Supabase!
  const handleConfigureNow = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!selectedGarden) return
    const kitNum = parseInt(kitNumberInput.trim(), 10)
    if (isNaN(kitNum) || kitNum < 1 || kitNum > 250) {
      setConfigResult({ type: 'error', message: 'El número de Kit debe estar entre 1 y 250.' })
      return
    }
    const abClean = abonadoInput.trim().toUpperCase() || `KIT${kitNum}`
    const ipStart = parseInt(ipStartInput.trim(), 10) || 101

    if (!bridgeOnline) {
      setConfigResult({
        type: 'error',
        message:
          'Primero abre "GAMA_PUENTE_TALLER.bat" en este PC (botón azul arriba) para que la página pueda conectarse al MikroTik.',
      })
      return
    }

    setConfiguring(true)
    setConfigResult(null)
    try {
      const res = await fetch(`${BRIDGE_URL}/configure`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          numero: kitNum,
          abonado: abClean,
          nombre: selectedGarden.nombre,
          routerPass: routerPassInput.trim(),
          ipStart,
        }),
      })
      const data = await res.json()

      if (!res.ok || !data?.ok) {
        setConfigResult({
          type: 'error',
          message: data?.error || 'No se pudo configurar el MikroTik. Revisa la conexión y clave.',
        })
        if (data?.nextFree) {
          setKitNumberInput(String(data.nextFree))
        }
        setConfiguring(false)
        return
      }

      // Persist workshop state + garden record in Supabase
      const now = new Date().toISOString()
      const nextEntry: GardenPreconfigEntry = {
        ...(entries[selectedGarden.id] || buildDefaultEntry(selectedGarden)),
        abonado: abClean,
        stage: 'router_programado',
        mikrotikMac: data.mac || '',
        mikrotikWgPubKey: data.wgPubKey || '',
        updatedAt: now,
      }
      const nextEntries = { ...entries, [selectedGarden.id]: nextEntry }
      setEntries(nextEntries)
      try {
        localStorage.setItem(LOCAL_PRECONFIG_KEY, JSON.stringify(nextEntries))
      } catch {}

      const updatedGarden: IntegraGarden = {
        ...selectedGarden,
        numeroAbonado: abClean || selectedGarden.numeroAbonado,
        mikrotikMac: data.mac || '',
        mikrotikWgPubKey: data.wgPubKey || '',
        cam1StreamUrl: data.cam1 || '',
        cam2StreamUrl: data.cam2 || '',
        camarasAsociadas: true,
        updatedAt: now,
      }
      setGardens((prev) => prev.map((g) => (g.id === updatedGarden.id ? updatedGarden : g)))

      await Promise.all([savePreconfigManagerCloud(nextEntries), saveCloudGarden(updatedGarden)])

      const nf = await refreshServerKits()
      if (nf) setKitNumberInput(String(nf))

      setConfigResult({
        type: 'success',
        kitNum,
        abonado: abClean,
        mac: data.mac,
        message: `¡LISTO! KIT #${kitNum} (${abClean}) configurado, con hora oficial de Chile y asociado en Video Verificación 24/7. Ya puedes enchufar las 2 cámaras nuevas en Puertos 2 y 3.`,
      })
      showToast(`✅ KIT #${kitNum} (${abClean}) listo!`)
    } catch {
      setConfigResult({
        type: 'error',
        message: 'Se perdió la conexión con el Puente de Taller. Verifica que GAMA_PUENTE_TALLER.bat siga abierto.',
      })
    }
    setConfiguring(false)
  }

  const handlePrintSticker = () => {
    if (!selectedGarden) return
    const kNum = configResult?.kitNum || parseInt(kitNumberInput, 10) || nextFreeKit
    const ab = (abonadoInput || selectedGarden.numeroAbonado || `KIT${kNum}`).trim().toUpperCase()
    const ip1 = parseInt(ipStartInput, 10) || 101
    const win = window.open('', '_blank', 'width=600,height=480')
    if (!win) return
    win.document.write(`<!doctype html>
<html lang="es"><head><meta charset="utf-8" /><title>Etiqueta KIT #${kNum} (${ab})</title>
<style>
  * { box-sizing: border-box; font-family: Arial, sans-serif; }
  body { margin: 16px; color: #0f172a; }
  .card { border: 3px solid #0f172a; border-radius: 12px; padding: 16px; max-width: 520px; }
  .top { display: flex; justify-content: space-between; align-items: center; border-bottom: 2px solid #0f172a; padding-bottom: 10px; margin-bottom: 12px; }
  .badge { background: #0f172a; color: #fff; padding: 6px 12px; border-radius: 8px; font-size: 20px; font-weight: 900; }
  .ports { border: 2px solid #0284c7; background: #f0f9ff; border-radius: 8px; padding: 10px; margin: 10px 0; }
  .warn { background: #fef3c7; border: 1.5px solid #f59e0b; border-radius: 8px; padding: 8px; font-size: 12px; font-weight: 800; text-align: center; }
  @media print { .no-print { display: none; } }
</style></head><body>
  <div class="card">
    <div class="top">
      <div><b>GAMA SEGURIDAD · KIT CÁMARAS 24/7</b><br/><small>100% Plug &amp; Play · Clave Fábrica 123456</small></div>
      <div class="badge">KIT #${kNum} · ${ab}</div>
    </div>
    <h2 style="margin:0 0 4px;">${selectedGarden.nombre}</h2>
    <div style="font-size:13px;color:#475569;margin-bottom:8px;">${selectedGarden.comuna} · ${selectedGarden.direccion}</div>
    <div class="ports">
      <b>Conexión en Terreno (30 segundos):</b>
      <ul style="margin:6px 0 0;padding-left:18px;line-height:1.6;">
        <li><b>PUERTO 1:</b> Cable al Router de Integra (Internet)</li>
        <li><b>PUERTO 2:</b> Cámara 1 (192.168.88.${ip1}) + Transformador 12V 2A</li>
        <li><b>PUERTO 3:</b> Cámara 2 (192.168.88.${ip1 + 1}) + Transformador 12V 2A</li>
      </ul>
    </div>
    <div class="warn">NO ABRIR NI CAMBIAR CLAVES DE CÁMARAS · ENCHUFAR Y LISTO</div>
  </div>
  <div class="no-print" style="margin-top:12px;"><button onclick="window.print()" style="padding:10px 18px;background:#0f172a;color:#fff;border:none;border-radius:8px;font-weight:700;cursor:pointer;">🖨️ Imprimir Etiqueta</button></div>
</body></html>`)
    win.document.close()
  }

  if (!authorized) {
    return (
      <div className="min-h-screen bg-slate-950 text-slate-100 flex items-center justify-center p-4">
        <div className="w-full max-w-md rounded-2xl border border-slate-800 bg-slate-900 p-6 shadow-2xl">
          <h1 className="text-xl font-extrabold text-white mb-1">⚙️ Preconfiguración 1-Clic</h1>
          <p className="text-xs text-slate-400 mb-4">Plataforma de Taller Gama Seguridad (MikroTik + Cámaras 24/7)</p>
          <form onSubmit={handleLogin} className="space-y-3">
            <input
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="Clave Administrador"
              className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2.5 text-sm text-white focus:border-sky-500 focus:outline-none"
              autoFocus
            />
            {authError && <p className="text-xs text-rose-400 font-bold">{authError}</p>}
            <button type="submit" className="w-full rounded-xl bg-emerald-600 hover:bg-emerald-500 py-2.5 text-sm font-extrabold text-white">
              Ingresar
            </button>
          </form>
        </div>
      </div>
    )
  }

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100 flex flex-col">
      {/* Header */}
      <header className="sticky top-0 z-30 border-b border-slate-800 bg-slate-900/95 backdrop-blur">
        <div className="mx-auto max-w-[1440px] px-4 py-3 flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="text-lg font-black text-white">⚡ Preconfiguración 1-Clic · MikroTik &amp; Cámaras</h1>
            <p className="text-xs text-slate-400">
              Sin código ni consola · Control central anti-duplicados · Cámaras selladas de fábrica (<code className="text-emerald-300">123456</code>)
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Link
              href="/integra-santiago"
              className="rounded-xl border border-slate-700 bg-slate-800 hover:bg-slate-700 px-3 py-2 text-xs font-bold text-slate-200"
            >
              🏫 Integra Santiago
            </Link>
            <Link
              href="/video-verificacion"
              className="rounded-xl border border-emerald-500/40 bg-emerald-500/15 hover:bg-emerald-500/25 px-3 py-2 text-xs font-bold text-emerald-200"
            >
              📹 Video Verificación 24/7
            </Link>
            <button
              type="button"
              onClick={handleLogout}
              className="rounded-xl border border-slate-700 bg-slate-800 hover:bg-rose-700 px-3 py-2 text-xs font-bold text-slate-200"
            >
              Salir
            </button>
          </div>
        </div>
      </header>

      {toast && (
        <div className="fixed bottom-4 right-4 z-50 rounded-xl border border-emerald-500/40 bg-slate-900 px-4 py-3 text-xs font-bold text-emerald-200 shadow-2xl">
          {toast}
        </div>
      )}

      {/* Live Connection Status Bar */}
      <section className="mx-auto w-full max-w-[1440px] px-4 pt-4">
        <div className="rounded-2xl border border-slate-800 bg-slate-900 p-3.5 flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2.5">
            <span
              className={`rounded-xl px-3 py-1.5 text-xs font-extrabold border ${
                bridgeOnline
                  ? 'border-emerald-500/40 bg-emerald-500/15 text-emerald-300'
                  : 'border-amber-500/40 bg-amber-500/15 text-amber-200'
              }`}
            >
              {bridgeOnline ? '🟢 Puente Taller Conectado' : '🟡 Puente Taller Apagado'}
            </span>
            <span
              className={`rounded-xl px-3 py-1.5 text-xs font-extrabold border ${
                mikrotikReachable
                  ? 'border-emerald-500/40 bg-emerald-500/15 text-emerald-300'
                  : 'border-slate-700 bg-slate-800 text-slate-400'
              }`}
            >
              {mikrotikReachable ? '🟢 MikroTik Detectado (192.168.88.1)' : '⚪ Conecta tu PC al MikroTik'}
            </span>
            <span
              className={`rounded-xl px-3 py-1.5 text-xs font-extrabold border ${
                serverOnline
                  ? 'border-sky-500/40 bg-sky-500/15 text-sky-200'
                  : 'border-rose-500/40 bg-rose-500/15 text-rose-300'
              }`}
            >
              {serverOnline
                ? `☁️ Central: ${serverUsedKits.length} Kit(s) activos · Siguiente libre: #${nextFreeKit}`
                : '⚠️ Sin conexión con Central'}
            </span>
          </div>

          {!bridgeOnline && (
            <a
              href="/GAMA_PUENTE_TALLER.bat"
              download
              className="rounded-xl bg-sky-600 hover:bg-sky-500 px-4 py-2 text-xs font-extrabold text-white shadow"
            >
              ⬇️ Descargar Puente Taller (abrir 1 vez y minimizar)
            </a>
          )}
        </div>
      </section>

      {/* Main 2 Columns */}
      <main className="mx-auto w-full max-w-[1440px] px-4 py-4 flex-1 grid grid-cols-1 lg:grid-cols-12 gap-4">
        {/* Left: Simple 102 Gardens List */}
        <section className="lg:col-span-5 rounded-2xl border border-slate-800 bg-slate-900 flex flex-col max-h-[calc(100vh-210px)]">
          <div className="p-3 border-b border-slate-800 space-y-2.5">
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Buscar jardín, comuna o abonado (ej. C871)..."
              className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-xs text-white placeholder-slate-500 focus:border-sky-500 focus:outline-none"
            />
            <div className="flex flex-wrap gap-1.5">
              {(
                [
                  ['all', `Todos (${gardens.length})`],
                  ['instalados_sin_kit', `🔥 Alarma OK (${stats.instaladosSinKit})`],
                  ['router_programado', `✅ Programados (${stats.programado})`],
                  ['en_linea', `🟢 En Línea (${stats.enLinea})`],
                  ['zona_roja', '🔴 Zona Roja'],
                ] as [FilterMode, string][]
              ).map(([mode, label]) => (
                <button
                  key={mode}
                  type="button"
                  onClick={() => setFilterMode(mode)}
                  className={`rounded-lg px-2.5 py-1 text-[11px] font-bold border ${
                    filterMode === mode
                      ? 'bg-sky-600 text-white border-sky-400'
                      : 'bg-slate-950 text-slate-300 border-slate-800 hover:border-slate-600'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>

          <div className="flex-1 overflow-y-auto divide-y divide-slate-800/70">
            {loading ? (
              <div className="p-6 text-center text-xs text-slate-400">Cargando jardines...</div>
            ) : (
              filteredGardens.map((g) => {
                const e = entries[g.id] || buildDefaultEntry(g)
                const meta = STAGE_META[e.stage]
                const active = selectedGarden?.id === g.id
                const ab = (e.abonado || g.numeroAbonado || '').trim().toUpperCase()
                return (
                  <button
                    key={g.id}
                    type="button"
                    onClick={() => setSelectedGardenId(g.id)}
                    className={`w-full text-left px-3 py-2.5 transition flex items-center justify-between gap-2 ${
                      active
                        ? 'bg-emerald-500/15 border-l-4 border-l-emerald-400'
                        : 'hover:bg-slate-800/60 border-l-4 border-l-transparent'
                    }`}
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5">
                        <span className="rounded bg-slate-800 px-1.5 py-0.5 text-[10px] font-black text-sky-300">
                          #{g.numero}
                        </span>
                        {ab && (
                          <span className="rounded bg-emerald-500/15 border border-emerald-500/30 px-1.5 py-0.5 text-[10px] font-extrabold text-emerald-300">
                            {ab}
                          </span>
                        )}
                        {g.estado === 'instalado' && (
                          <span className="rounded bg-amber-500/15 px-1.5 py-0.5 text-[10px] font-bold text-amber-300">
                            Alarma OK
                          </span>
                        )}
                      </div>
                      <div className="mt-1 text-xs font-extrabold text-white truncate">{g.nombre}</div>
                      <div className="text-[11px] text-slate-400 truncate">{g.comuna}</div>
                    </div>
                    <span className={`shrink-0 rounded-lg border px-2 py-1 text-[10px] font-bold ${meta.badgeClass}`}>
                      {meta.icon} {meta.short}
                    </span>
                  </button>
                )
              })
            )}
          </div>
        </section>

        {/* Right: 1-Click Zero-Code Configurator */}
        <section className="lg:col-span-7 space-y-4">
          {selectedGarden && (
            <div className="rounded-2xl border border-slate-800 bg-slate-900 p-5 space-y-5">
              <div className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-800 pb-4">
                <div>
                  <span className="rounded-lg bg-sky-500/20 border border-sky-500/40 px-2.5 py-1 text-xs font-black text-sky-300">
                    JARDÍN #{selectedGarden.numero}
                  </span>
                  <h2 className="mt-2 text-2xl font-black text-white">{selectedGarden.nombre}</h2>
                  <p className="text-xs text-slate-400">
                    {selectedGarden.comuna} · {selectedGarden.direccion}
                  </p>
                </div>
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={handlePrintSticker}
                    className="rounded-xl border border-amber-500/40 bg-amber-500/15 hover:bg-amber-500/25 px-3 py-2 text-xs font-extrabold text-amber-200"
                  >
                    🏷️ Imprimir Etiqueta
                  </button>
                  <Link
                    href={`/video-verificacion?abonado=${encodeURIComponent(abonadoInput || selectedGarden.numeroAbonado || '')}`}
                    target="_blank"
                    className="rounded-xl border border-emerald-500/40 bg-emerald-500/15 hover:bg-emerald-500/25 px-3 py-2 text-xs font-extrabold text-emerald-200"
                  >
                    📹 Ver Cámaras
                  </Link>
                </div>
              </div>

              <form onSubmit={handleConfigureNow} className="space-y-4">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-bold text-slate-300 mb-1">
                      1. Número de Kit (Automático sin repetir)
                    </label>
                    <input
                      type="number"
                      min={1}
                      max={250}
                      value={kitNumberInput}
                      onChange={(e) => setKitNumberInput(e.target.value)}
                      className="w-full rounded-xl border border-sky-500/50 bg-slate-950 px-3.5 py-3 text-base font-black text-sky-300 focus:border-sky-400 focus:outline-none"
                      required
                    />
                    <p className="mt-1 text-[11px] text-slate-400">
                      Siguiente número libre en la central: <b className="text-emerald-300">#{nextFreeKit}</b>
                    </p>
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-slate-300 mb-1">
                      2. Número de Abonado (Scorpion)
                    </label>
                    <input
                      type="text"
                      value={abonadoInput}
                      onChange={(e) => setAbonadoInput(e.target.value.toUpperCase())}
                      placeholder="Ej. C871"
                      className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3.5 py-3 text-base font-black text-emerald-300 uppercase focus:border-emerald-400 focus:outline-none"
                      required
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-slate-300 mb-1">
                      3. Clave &quot;Password&quot; de la etiqueta del MikroTik
                    </label>
                    <input
                      type="text"
                      value={routerPassInput}
                      onChange={(e) => setRouterPassInput(e.target.value)}
                      placeholder="Ej. 3K4AY3LN6F (distinta a WiFi Key)"
                      className="w-full rounded-xl border border-amber-500/50 bg-slate-950 px-3.5 py-3 text-sm font-mono font-bold text-white focus:border-amber-400 focus:outline-none"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-slate-300 mb-1">
                      4. IP inicial de cámaras (sobre .100)
                    </label>
                    <input
                      type="number"
                      min={100}
                      max={253}
                      value={ipStartInput}
                      onChange={(e) => setIpStartInput(e.target.value)}
                      className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3.5 py-3 text-sm font-mono font-bold text-white focus:border-sky-400 focus:outline-none"
                    />
                    <p className="mt-1 text-[11px] text-slate-400">
                      Cámara 1 = <code>.88.{parseInt(ipStartInput, 10) || 101}</code> · Cámara 2 ={' '}
                      <code>.88.{(parseInt(ipStartInput, 10) || 101) + 1}</code>
                    </p>
                  </div>
                </div>

                <button
                  type="submit"
                  disabled={configuring}
                  className="w-full rounded-2xl bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 py-4 text-base font-black text-white shadow-xl transition"
                >
                  {configuring
                    ? '⏳ Configurando MikroTik, Reloj de Chile y Central 24/7...'
                    : `⚡ CONFIGURAR MIKROTIK AHORA (KIT #${kitNumberInput || nextFreeKit})`}
                </button>
              </form>

              {configResult && (
                <div
                  className={`rounded-xl border p-4 text-sm font-bold ${
                    configResult.type === 'success'
                      ? 'border-emerald-500/50 bg-emerald-500/15 text-emerald-200'
                      : 'border-rose-500/50 bg-rose-500/15 text-rose-200'
                  }`}
                >
                  {configResult.message}
                </div>
              )}

              {/* Simple 3-step visual reminder */}
              <div className="rounded-xl border border-slate-800 bg-slate-950 p-3.5 text-xs text-slate-300 space-y-1">
                <div className="font-extrabold text-white">📌 Orden rápido en taller (20 segundos):</div>
                <div>1. Conecta Internet al <b>Puerto 1</b> del MikroTik nuevo y tu PC al MikroTik (Wi-Fi o cable).</div>
                <div>2. Aprieta el botón verde <b>CONFIGURAR MIKROTIK AHORA</b> de arriba.</div>
                <div>3. Al salir verde, enchufa las <b>2 cámaras nuevas selladas (123456)</b> en <b>Puertos 2 y 3</b> y pega la etiqueta.</div>
              </div>
            </div>
          )}

          {/* Central Active Kits Registry (Live from DigitalOcean) */}
          <div className="rounded-2xl border border-slate-800 bg-slate-900 p-4">
            <div className="flex items-center justify-between mb-3">
              <h3 className="text-sm font-extrabold text-white">
                ☁️ Kits Activos en Servidor Central ({serverUsedKits.length})
              </h3>
              <button
                type="button"
                onClick={refreshServerKits}
                className="rounded-lg border border-slate-700 bg-slate-800 hover:bg-slate-700 px-2.5 py-1 text-[11px] font-bold text-slate-200"
              >
                🔄 Actualizar
              </button>
            </div>
            {serverUsedKits.length === 0 ? (
              <p className="text-xs text-slate-400">Aún no hay kits registrados en la central.</p>
            ) : (
              <div className="flex flex-wrap gap-2">
                {serverUsedKits.map((k) => (
                  <Link
                    key={k.numero}
                    href={`/video-verificacion?abonado=${encodeURIComponent(k.abonado)}`}
                    target="_blank"
                    className="rounded-xl border border-emerald-500/40 bg-emerald-500/10 hover:bg-emerald-500/20 px-3 py-1.5 text-xs font-extrabold text-emerald-200"
                  >
                    🟢 KIT #{k.numero} · {k.abonado}
                  </Link>
                ))}
              </div>
            )}
          </div>
        </section>
      </main>
    </div>
  )
}
