'use client'

import React, { useEffect, useMemo, useState } from 'react'
import Link from 'next/link'
import { loadCloudIntegraState, saveCloudGarden } from '@/lib/integra-santiago/supabaseSync'
import { INITIAL_INTEGRA_GARDENS } from '@/lib/integra-santiago/gardensData'
import type { IntegraGarden } from '@/lib/integra-santiago/types'
import {
  buildDigitalOceanServerScript,
  buildMikrotikRouterScript,
  DEFAULT_GAMA_VIDEO_SERVER,
  GAMA_DO_SERVER_IP,
  loadPreconfigManagerCloud,
  normalizeAbonadoSlug,
  savePreconfigManagerCloud,
  upsertGardenCamerasInVideoCloud,
  type GardenPreconfigEntry,
  type PreconfigStage,
} from '@/lib/video-verificacion/videoSync'

const AUTH_STORAGE_KEY = 'gama_integra_santiago_auth_v1'
const LOCAL_PRECONFIG_KEY = 'gama_mikrotik_preconfig_v1'

type FilterMode =
  | 'all'
  | 'instalados_sin_kit'
  | 'pendiente'
  | 'router_programado'
  | 'despachado'
  | 'en_linea'
  | 'zona_roja'

const STAGE_META: Record<
  PreconfigStage,
  { label: string; short: string; badgeClass: string; activeBtn: string; icon: string }
> = {
  pendiente: {
    label: 'Pendiente Taller',
    short: 'Pendiente',
    badgeClass: 'bg-slate-800 text-slate-300 border-slate-700',
    activeBtn: 'bg-slate-700 text-white border-slate-400',
    icon: '⏳',
  },
  router_programado: {
    label: 'Router Programado',
    short: 'Programado',
    badgeClass: 'bg-sky-500/15 text-sky-300 border-sky-500/40',
    activeBtn: 'bg-sky-600 text-white border-sky-300',
    icon: '🛠️',
  },
  despachado: {
    label: 'Despachado a Terreno',
    short: 'Despachado',
    badgeClass: 'bg-amber-500/15 text-amber-300 border-amber-500/40',
    activeBtn: 'bg-amber-600 text-white border-amber-300',
    icon: '🚚',
  },
  en_linea: {
    label: 'En Línea 24/7',
    short: 'En Línea',
    badgeClass: 'bg-emerald-500/15 text-emerald-300 border-emerald-500/40',
    activeBtn: 'bg-emerald-600 text-white border-emerald-300',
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
  const inferredStage: PreconfigStage = isAssociated
    ? 'en_linea'
    : hasWg
      ? 'router_programado'
      : 'pendiente'
  return {
    gardenId: garden.id,
    numero: garden.numero,
    abonado: (garden.numeroAbonado || '').trim().toUpperCase(),
    stage: inferredStage,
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
  const [cloudOnline, setCloudOnline] = useState(true)
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [toast, setToast] = useState('')

  const [search, setSearch] = useState('')
  const [filterMode, setFilterMode] = useState<FilterMode>('all')
  const [selectedGardenId, setSelectedGardenId] = useState<string>(INITIAL_INTEGRA_GARDENS[0]?.id || 'IS-001')

  // Editable draft for the currently selected garden
  const [draft, setDraft] = useState<GardenPreconfigEntry | null>(null)
  const [copiedKey, setCopiedKey] = useState<string>('')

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

  // Load gardens + preconfig state from Supabase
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
      setCloudOnline(integraRes.online && preconfigRes.online)

      // Merge cloud preconfig entries with garden defaults
      const merged: Record<string, GardenPreconfigEntry> = {}
      for (const g of loadedGardens) {
        const base = buildDefaultEntry(g)
        const saved = preconfigRes.entries[g.id]
        merged[g.id] = saved
          ? {
              ...base,
              ...saved,
              abonado: saved.abonado || base.abonado,
              mikrotikMac: saved.mikrotikMac || base.mikrotikMac,
              mikrotikWgPubKey: saved.mikrotikWgPubKey || base.mikrotikWgPubKey,
            }
          : base
      }
      setEntries(merged)
      try {
        localStorage.setItem(LOCAL_PRECONFIG_KEY, JSON.stringify(merged))
      } catch {}

      // Default selection: first installed garden without cameras, else #1
      const firstPriority =
        loadedGardens.find((g) => g.estado === 'instalado' && merged[g.id]?.stage === 'pendiente') ||
        loadedGardens[0]
      if (firstPriority) {
        setSelectedGardenId(firstPriority.id)
      }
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

  // Keep draft synced when selecting another garden
  useEffect(() => {
    if (!selectedGarden) return
    const current = entries[selectedGarden.id] || buildDefaultEntry(selectedGarden)
    setDraft(current)
  }, [selectedGarden, entries])

  // KPI counters
  const stats = useMemo(() => {
    let pendiente = 0
    let router_programado = 0
    let despachado = 0
    let en_linea = 0
    let instaladosSinKit = 0
    for (const g of gardens) {
      const e = entries[g.id] || buildDefaultEntry(g)
      if (e.stage === 'pendiente') pendiente++
      else if (e.stage === 'router_programado') router_programado++
      else if (e.stage === 'despachado') despachado++
      else if (e.stage === 'en_linea') en_linea++
      if (g.estado === 'instalado' && e.stage === 'pendiente') {
        instaladosSinKit++
      }
    }
    const avanzados = router_programado + despachado + en_linea
    const pct = gardens.length > 0 ? Math.round((avanzados / gardens.length) * 100) : 0
    return { pendiente, router_programado, despachado, en_linea, instaladosSinKit, avanzados, pct }
  }, [gardens, entries])

  // Filtered garden list
  const filteredGardens = useMemo(() => {
    const tokens = normText(search).split(/\s+/).filter(Boolean)
    return gardens.filter((g) => {
      const e = entries[g.id] || buildDefaultEntry(g)
      if (filterMode === 'instalados_sin_kit' && !(g.estado === 'instalado' && e.stage === 'pendiente')) {
        return false
      }
      if (filterMode === 'zona_roja' && g.prioridad !== 'zona_roja') return false
      if (
        (filterMode === 'pendiente' ||
          filterMode === 'router_programado' ||
          filterMode === 'despachado' ||
          filterMode === 'en_linea') &&
        e.stage !== filterMode
      ) {
        return false
      }
      if (tokens.length === 0) return true
      const haystack = normText(
        `#${g.numero} ${g.numero} ${g.id} ${g.nombre} ${g.comuna} ${g.direccion} ${e.abonado} ${g.numeroAbonado} ${e.mikrotikMac} ${e.mikrotikSerial} ${e.cam1Serial} ${e.cam2Serial}`
      )
      return tokens.every((t) => haystack.includes(t))
    })
  }, [gardens, entries, search, filterMode])

  const copyText = (text: string, key: string, label: string) => {
    navigator.clipboard?.writeText(text).then(() => {
      setCopiedKey(key)
      showToast(`📋 ${label} copiado al portapapeles`)
      setTimeout(() => setCopiedKey(''), 2000)
    })
  }

  const handleLogin = (e: React.FormEvent) => {
    e.preventDefault()
    if (password.trim() === 'GamaAdmin2027') {
      setAuthorized(true)
      setAuthError('')
      try {
        localStorage.setItem(AUTH_STORAGE_KEY, 'ok')
      } catch {}
    } else {
      setAuthError('Clave incorrecta. Usa la clave de Administrador.')
    }
  }

  const handleLogout = () => {
    setAuthorized(false)
    setPassword('')
    try {
      localStorage.removeItem(AUTH_STORAGE_KEY)
    } catch {}
  }

  const handleDownloadRsc = () => {
    if (!selectedGarden || !draft) return
    const script = buildMikrotikRouterScript({
      numero: selectedGarden.numero,
      abonado: draft.abonado,
    })
    const slug = normalizeAbonadoSlug(draft.abonado, selectedGarden.numero).toUpperCase()
    const blob = new Blob([script + '\n'], { type: 'text/plain;charset=utf-8' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = `JARDIN_${selectedGarden.numero}_${slug}.rsc`
    a.click()
    URL.revokeObjectURL(url)
    showToast(`⬇️ Archivo JARDIN_${selectedGarden.numero}_${slug}.rsc descargado`)
  }

  const handleSaveAndSync = async (overrideStage?: PreconfigStage) => {
    if (!selectedGarden || !draft) return
    setSaving(true)
    const now = new Date().toISOString()
    const nextStage = overrideStage || draft.stage
    const abUpper = (draft.abonado || selectedGarden.numeroAbonado || '').trim().toUpperCase()
    const abSlug = normalizeAbonadoSlug(abUpper, selectedGarden.numero)
    const baseServer = DEFAULT_GAMA_VIDEO_SERVER.replace(/\/+$/, '')
    const cam1Url = `${baseServer}/stream.html?src=${abSlug}_cam1`
    const cam2Url = `${baseServer}/stream.html?src=${abSlug}_cam2`

    const nextEntry: GardenPreconfigEntry = {
      ...draft,
      abonado: abUpper,
      stage: nextStage,
      updatedAt: now,
    }

    const nextEntries = {
      ...entries,
      [selectedGarden.id]: nextEntry,
    }
    setEntries(nextEntries)
    setDraft(nextEntry)
    try {
      localStorage.setItem(LOCAL_PRECONFIG_KEY, JSON.stringify(nextEntries))
    } catch {}

    const updatedGarden: IntegraGarden = {
      ...selectedGarden,
      numeroAbonado: abUpper || selectedGarden.numeroAbonado,
      mikrotikMac: nextEntry.mikrotikMac.trim(),
      mikrotikWgPubKey: nextEntry.mikrotikWgPubKey.trim(),
      cam1StreamUrl: cam1Url,
      cam2StreamUrl: cam2Url,
      camarasAsociadas: nextStage !== 'pendiente',
      updatedAt: now,
    }
    setGardens((prev) => prev.map((g) => (g.id === updatedGarden.id ? updatedGarden : g)))

    const [okPreconfig, okGarden, okVideo] = await Promise.all([
      savePreconfigManagerCloud(nextEntries),
      saveCloudGarden(updatedGarden),
      upsertGardenCamerasInVideoCloud({
        id: updatedGarden.id,
        abonado: abUpper || `IS-${updatedGarden.numero}`,
        numero: updatedGarden.numero,
        nombre: updatedGarden.nombre,
        comuna: updatedGarden.comuna,
        direccion: updatedGarden.direccion,
        cam1Url,
        cam2Url,
        mikrotikMac: nextEntry.mikrotikMac.trim(),
        mikrotikWgPubKey: nextEntry.mikrotikWgPubKey.trim(),
      }),
    ])

    setSaving(false)
    const allOk = okPreconfig && okGarden && okVideo
    setCloudOnline(allOk)
    showToast(
      allOk
        ? `✅ Jardín #${selectedGarden.numero} (${abUpper || selectedGarden.nombre}) guardado y asociado en Video Verificación 24/7`
        : `⚠️ Guardado local (revisar conexión nube para Jardín #${selectedGarden.numero})`
    )
  }

  const handlePrintSticker = () => {
    if (!selectedGarden || !draft) return
    const n = selectedGarden.numero
    const ab = (draft.abonado || selectedGarden.numeroAbonado || `IS-${n}`).trim().toUpperCase()
    const win = window.open('', '_blank', 'width=640,height=520')
    if (!win) {
      showToast('⚠️ Permite ventanas emergentes para imprimir la etiqueta.')
      return
    }
    win.document.write(`<!doctype html>
<html lang="es">
<head>
  <meta charset="utf-8" />
  <title>Etiqueta Kit MikroTik — Jardín #${n} (${ab})</title>
  <style>
    * { box-sizing: border-box; font-family: Arial, Helvetica, sans-serif; }
    body { margin: 18px; background: #fff; color: #0f172a; }
    .card { border: 3px solid #0f172a; border-radius: 12px; padding: 16px; max-width: 540px; }
    .top { display: flex; justify-content: space-between; align-items: center; border-bottom: 2px solid #0f172a; padding-bottom: 10px; margin-bottom: 12px; }
    .brand { font-size: 13px; font-weight: 800; letter-spacing: 0.5px; }
    .badge { background: #0f172a; color: #fff; padding: 6px 12px; border-radius: 8px; font-size: 18px; font-weight: 900; }
    .garden { font-size: 20px; font-weight: 900; margin: 0 0 4px; }
    .sub { font-size: 13px; color: #334155; margin: 0 0 12px; }
    .grid { display: grid; grid-template-columns: 1fr 1fr; gap: 8px; margin-bottom: 12px; font-size: 12px; }
    .box { border: 1.5px solid #cbd5e1; border-radius: 8px; padding: 8px; background: #f8fafc; }
    .box b { display: block; font-size: 10px; text-transform: uppercase; color: #475569; margin-bottom: 2px; }
    .ports { border: 2px solid #0284c7; background: #f0f9ff; border-radius: 8px; padding: 10px; margin-bottom: 10px; }
    .ports h3 { margin: 0 0 6px; font-size: 12px; text-transform: uppercase; color: #0369a1; }
    .ports ul { margin: 0; padding-left: 18px; font-size: 12.5px; line-height: 1.55; }
    .warn { background: #fef3c7; border: 1.5px solid #f59e0b; border-radius: 8px; padding: 8px; font-size: 11.5px; font-weight: 700; text-align: center; }
    @media print { .no-print { display: none; } body { margin: 0; } }
  </style>
</head>
<body>
  <div class="card">
    <div class="top">
      <div>
        <div class="brand">GAMA SEGURIDAD · KIT PLUG &amp; PLAY 24/7</div>
        <div style="font-size:11px;color:#475569;">MikroTik hAP lite + 2 Cámaras Uniview (Fábrica 123456)</div>
      </div>
      <div class="badge">#${n} · ${ab}</div>
    </div>
    <div class="garden">${selectedGarden.nombre}</div>
    <div class="sub">${selectedGarden.comuna} · ${selectedGarden.direccion}</div>
    <div class="grid">
      <div class="box"><b>Subred LAN / VPN</b>10.10.${n}.0/24 · VPN 10.100.${n}.1</div>
      <div class="box"><b>MAC / Serie MikroTik</b>${draft.mikrotikMac || '—'} ${draft.mikrotikSerial ? '/ ' + draft.mikrotikSerial : ''}</div>
      <div class="box"><b>Serie Cámara 1 (.11)</b>${draft.cam1Serial || 'Sin registrar (caja sellada)'}</div>
      <div class="box"><b>Serie Cámara 2 (.12)</b>${draft.cam2Serial || 'Sin registrar (caja sellada)'}</div>
    </div>
    <div class="ports">
      <h3>Conexión en Terreno (30 segundos)</h3>
      <ul>
        <li><b>PUERTO 1 (Internet):</b> Cable de red al Router de Integra.</li>
        <li><b>PUERTO 2:</b> Cámara 1 (toma IP <b>10.10.${n}.11</b> automático) + Transformador 12V.</li>
        <li><b>PUERTO 3:</b> Cámara 2 (toma IP <b>10.10.${n}.12</b> automático) + Transformador 12V.</li>
      </ul>
    </div>
    <div class="warn">NO CAMBIAR CLAVES NI CONFIGURAR CÁMARAS · ENCHUFAR Y AVISAR A CENTRAL</div>
  </div>
  <div class="no-print" style="margin-top:14px;">
    <button onclick="window.print()" style="padding:10px 18px;font-weight:700;background:#0f172a;color:#fff;border:none;border-radius:8px;cursor:pointer;">🖨️ Imprimir Etiqueta</button>
  </div>
</body>
</html>`)
    win.document.close()
  }

  const handleExportCsv = () => {
    const headers = [
      'Numero',
      'ID',
      'Jardin',
      'Comuna',
      'Abonado',
      'Alarma_Estado',
      'Preconfig_Estado',
      'LAN_Subred',
      'VPN_IP',
      'MikroTik_MAC',
      'MikroTik_Serie',
      'WG_PublicKey',
      'Cam1_Serie',
      'Cam2_Serie',
      'Responsable',
      'URL_Cam1',
      'URL_Cam2',
      'Notas',
    ]
    const baseServer = DEFAULT_GAMA_VIDEO_SERVER.replace(/\/+$/, '')
    const rows = gardens.map((g) => {
      const e = entries[g.id] || buildDefaultEntry(g)
      const ab = (e.abonado || g.numeroAbonado || '').trim().toUpperCase()
      const slug = normalizeAbonadoSlug(ab, g.numero)
      return [
        g.numero,
        g.id,
        g.nombre,
        g.comuna,
        ab,
        g.estado,
        STAGE_META[e.stage].label,
        `10.10.${g.numero}.0/24`,
        `10.100.${g.numero}.1`,
        e.mikrotikMac,
        e.mikrotikSerial,
        e.mikrotikWgPubKey,
        e.cam1Serial,
        e.cam2Serial,
        e.responsable,
        `${baseServer}/stream.html?src=${slug}_cam1`,
        `${baseServer}/stream.html?src=${slug}_cam2`,
        e.notasTaller,
      ]
        .map((v) => `"${String(v ?? '').replace(/"/g, '""')}"`)
        .join(';')
    })
    const csv = '\uFEFF' + [headers.join(';'), ...rows].join('\n')
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = `PRECONFIGURACION_MIKROTIK_102_JARDINES_${new Date().toISOString().slice(0, 10)}.csv`
    a.click()
    URL.revokeObjectURL(url)
    showToast('📊 Planilla CSV de los 102 kits descargada')
  }

  // Scripts for currently selected garden
  const mikrotikScript = useMemo(() => {
    if (!selectedGarden || !draft) return ''
    return buildMikrotikRouterScript({
      numero: selectedGarden.numero,
      abonado: draft.abonado || selectedGarden.numeroAbonado,
    })
  }, [selectedGarden, draft])

  const digitalOceanScript = useMemo(() => {
    if (!selectedGarden || !draft) return ''
    return buildDigitalOceanServerScript({
      numero: selectedGarden.numero,
      nombre: selectedGarden.nombre,
      abonado: draft.abonado || selectedGarden.numeroAbonado,
      wgPubKey: draft.mikrotikWgPubKey,
    })
  }, [selectedGarden, draft])

  const digitalOceanOneLinerPs = useMemo(() => {
    if (!selectedGarden || !draft) return ''
    const n = selectedGarden.numero
    const abClean = normalizeAbonadoSlug(draft.abonado || selectedGarden.numeroAbonado, n)
    const wgPub = (draft.mikrotikWgPubKey || '').trim() || '<PEGAR_PUBLIC_KEY_DEL_MIKROTIK>'
    const safeName = (selectedGarden.nombre || `Jardin ${n}`).replace(/['"]/g, '')
    const remoteCmd = `printf '\\n# Jardin ${n} - ${safeName} (${abClean.toUpperCase()})\\n[Peer]\\nPublicKey = ${wgPub}\\nAllowedIPs = 10.100.${n}.1/32, 10.10.${n}.0/24\\n' >> /etc/wireguard/wg0.conf && printf '  ${abClean}_cam1:\\n    - \"rtsp://admin:123456@10.10.${n}.11:554/media/video2\"\\n  ${abClean}_cam2:\\n    - \"rtsp://admin:123456@10.10.${n}.12:554/media/video2\"\\n' >> /opt/go2rtc/go2rtc.yaml && systemctl restart wg-quick@wg0 go2rtc && echo OK_JARDIN_${n}`
    return `ssh -i "$env:USERPROFILE\\.ssh\\gama_hetzner_ed25519" root@${GAMA_DO_SERVER_IP} "${remoteCmd.replace(/"/g, '\\"')}"`
  }, [selectedGarden, draft])

  const isWgKeyValid = Boolean(draft?.mikrotikWgPubKey && draft.mikrotikWgPubKey.trim().length >= 42)

  if (!authorized) {
    return (
      <div className="min-h-screen bg-slate-950 text-slate-100 flex items-center justify-center p-4">
        <div className="w-full max-w-md rounded-2xl border border-slate-800 bg-slate-900 p-6 shadow-2xl">
          <div className="flex items-center gap-3 mb-4">
            <div className="h-11 w-11 rounded-xl bg-sky-500/20 border border-sky-500/40 flex items-center justify-center text-2xl">
              ⚙️
            </div>
            <div>
              <h1 className="text-xl font-extrabold text-white">Gestor de Preconfiguración</h1>
              <p className="text-xs text-slate-400">Taller MikroTik hAP lite + Cámaras Plug &amp; Play (102 Jardines)</p>
            </div>
          </div>
          <form onSubmit={handleLogin} className="space-y-3">
            <div>
              <label className="block text-xs font-bold text-slate-300 mb-1">Clave Administrador Gama</label>
              <input
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Ingresa clave de taller / admin"
                className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2.5 text-sm text-white focus:border-sky-500 focus:outline-none"
                autoFocus
              />
            </div>
            {authError && <p className="text-xs font-semibold text-rose-400">{authError}</p>}
            <button
              type="submit"
              className="w-full rounded-xl bg-sky-600 hover:bg-sky-500 py-2.5 text-sm font-extrabold text-white shadow"
            >
              Ingresar al Panel de Taller
            </button>
          </form>
        </div>
      </div>
    )
  }

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100 flex flex-col">
      {/* Top Header */}
      <header className="sticky top-0 z-30 border-b border-slate-800 bg-slate-900/95 backdrop-blur">
        <div className="mx-auto max-w-[1600px] px-4 py-3 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="h-10 w-10 rounded-xl bg-sky-500/20 border border-sky-500/40 flex items-center justify-center text-xl">
              ⚙️
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h1 className="text-lg font-extrabold text-white">Gestor de Preconfiguración · Taller MikroTik</h1>
                <span
                  className={`rounded-full px-2 py-0.5 text-[10px] font-bold border ${
                    cloudOnline
                      ? 'border-emerald-500/40 bg-emerald-500/15 text-emerald-300'
                      : 'border-amber-500/40 bg-amber-500/15 text-amber-300'
                  }`}
                >
                  {cloudOnline ? '☁️ Nube Sincronizada' : '⚠️ Modo Local'}
                </span>
              </div>
              <p className="text-xs text-slate-400">
                Modo Fábrica 102 Jardines · Pool 2-IP (.11-.12) · Cámaras selladas <code className="text-emerald-300">admin / 123456</code> · DigitalOcean <code className="text-sky-300">{GAMA_DO_SERVER_IP}</code>
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={handleExportCsv}
              className="rounded-xl border border-slate-700 bg-slate-800 hover:bg-slate-700 px-3 py-2 text-xs font-bold text-slate-200"
            >
              📊 Exportar CSV (102)
            </button>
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

      {/* Toast */}
      {toast && (
        <div className="fixed bottom-4 right-4 z-50 rounded-xl border border-emerald-500/40 bg-slate-900 px-4 py-3 text-xs font-bold text-emerald-200 shadow-2xl">
          {toast}
        </div>
      )}

      {/* KPI Strip */}
      <section className="mx-auto w-full max-w-[1600px] px-4 pt-4">
        <div className="grid grid-cols-2 md:grid-cols-5 gap-3">
          <button
            type="button"
            onClick={() => setFilterMode('instalados_sin_kit')}
            className={`text-left rounded-xl border p-3 transition ${
              filterMode === 'instalados_sin_kit'
                ? 'border-amber-400 bg-amber-500/20'
                : 'border-amber-500/30 bg-amber-500/10 hover:bg-amber-500/15'
            }`}
          >
            <div className="text-[11px] font-bold uppercase text-amber-300">🔥 Prioridad (Alarma Instalada)</div>
            <div className="mt-1 text-2xl font-black text-white">{stats.instaladosSinKit}</div>
            <div className="text-[11px] text-amber-200/80">Sin router programado aún</div>
          </button>

          <button
            type="button"
            onClick={() => setFilterMode('pendiente')}
            className={`text-left rounded-xl border p-3 transition ${
              filterMode === 'pendiente'
                ? 'border-slate-400 bg-slate-800'
                : 'border-slate-800 bg-slate-900 hover:bg-slate-800/70'
            }`}
          >
            <div className="text-[11px] font-bold uppercase text-slate-400">⏳ Pendientes Taller</div>
            <div className="mt-1 text-2xl font-black text-white">{stats.pendiente}</div>
            <div className="text-[11px] text-slate-400">De {gardens.length} jardines</div>
          </button>

          <button
            type="button"
            onClick={() => setFilterMode('router_programado')}
            className={`text-left rounded-xl border p-3 transition ${
              filterMode === 'router_programado'
                ? 'border-sky-400 bg-sky-500/20'
                : 'border-slate-800 bg-slate-900 hover:bg-slate-800/70'
            }`}
          >
            <div className="text-[11px] font-bold uppercase text-sky-400">🛠️ Router Programado</div>
            <div className="mt-1 text-2xl font-black text-sky-300">{stats.router_programado}</div>
            <div className="text-[11px] text-slate-400">Listos en bodega</div>
          </button>

          <button
            type="button"
            onClick={() => setFilterMode('despachado')}
            className={`text-left rounded-xl border p-3 transition ${
              filterMode === 'despachado'
                ? 'border-amber-400 bg-amber-500/20'
                : 'border-slate-800 bg-slate-900 hover:bg-slate-800/70'
            }`}
          >
            <div className="text-[11px] font-bold uppercase text-amber-400">🚚 Despachado a Terreno</div>
            <div className="mt-1 text-2xl font-black text-amber-300">{stats.despachado}</div>
            <div className="text-[11px] text-slate-400">En cuadrilla / caja rotulada</div>
          </button>

          <button
            type="button"
            onClick={() => setFilterMode('en_linea')}
            className={`text-left rounded-xl border p-3 transition ${
              filterMode === 'en_linea'
                ? 'border-emerald-400 bg-emerald-500/20'
                : 'border-slate-800 bg-slate-900 hover:bg-slate-800/70'
            }`}
          >
            <div className="text-[11px] font-bold uppercase text-emerald-400">🟢 En Línea 24/7</div>
            <div className="mt-1 flex items-baseline gap-2">
              <span className="text-2xl font-black text-emerald-300">{stats.en_linea}</span>
              <span className="text-xs font-bold text-slate-400">({stats.pct}% avance)</span>
            </div>
            <div className="text-[11px] text-slate-400">Cámaras verificadas</div>
          </button>
        </div>
      </section>

      {/* Main 2-Column Workspace */}
      <main className="mx-auto w-full max-w-[1600px] px-4 py-4 flex-1 grid grid-cols-1 lg:grid-cols-12 gap-4">
        {/* Left Column: Garden Queue */}
        <section className="lg:col-span-4 rounded-2xl border border-slate-800 bg-slate-900 flex flex-col max-h-[calc(100vh-230px)]">
          <div className="p-3 border-b border-slate-800 space-y-2.5">
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Buscar #N, jardín, comuna, abonado (ej. C871) o MAC..."
              className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-xs text-white placeholder-slate-500 focus:border-sky-500 focus:outline-none"
            />
            <div className="flex flex-wrap gap-1.5">
              {(
                [
                  ['all', `Todos (${gardens.length})`],
                  ['instalados_sin_kit', `Alarma OK (${stats.instaladosSinKit})`],
                  ['zona_roja', '🔴 Zona Roja'],
                  ['router_programado', '🛠️ Programados'],
                  ['en_linea', '🟢 En Línea'],
                ] as [FilterMode, string][]
              ).map(([mode, label]) => (
                <button
                  key={mode}
                  type="button"
                  onClick={() => setFilterMode(mode)}
                  className={`rounded-lg px-2.5 py-1 text-[11px] font-bold border transition ${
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
              <div className="p-6 text-center text-xs text-slate-400">Cargando 102 jardines desde la nube...</div>
            ) : filteredGardens.length === 0 ? (
              <div className="p-6 text-center text-xs text-slate-400">No hay jardines con este filtro.</div>
            ) : (
              filteredGardens.map((g) => {
                const e = entries[g.id] || buildDefaultEntry(g)
                const meta = STAGE_META[e.stage]
                const isSelected = selectedGarden?.id === g.id
                const ab = (e.abonado || g.numeroAbonado || '').trim().toUpperCase()
                return (
                  <button
                    key={g.id}
                    type="button"
                    onClick={() => setSelectedGardenId(g.id)}
                    className={`w-full text-left px-3 py-2.5 transition flex items-start justify-between gap-2 ${
                      isSelected
                        ? 'bg-sky-500/15 border-l-4 border-l-sky-400'
                        : 'hover:bg-slate-800/60 border-l-4 border-l-transparent'
                    }`}
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <span className="rounded bg-slate-800 px-1.5 py-0.5 text-[10px] font-black text-sky-300">
                          #{g.numero}
                        </span>
                        {ab && (
                          <span className="rounded bg-emerald-500/15 border border-emerald-500/30 px-1.5 py-0.5 text-[10px] font-extrabold text-emerald-300">
                            {ab}
                          </span>
                        )}
                        {g.estado === 'instalado' && (
                          <span className="rounded bg-amber-500/15 border border-amber-500/30 px-1.5 py-0.5 text-[10px] font-bold text-amber-300">
                            Alarma OK
                          </span>
                        )}
                        {g.prioridad === 'zona_roja' && <span className="text-[10px]">🔴</span>}
                      </div>
                      <div className="mt-1 text-xs font-extrabold text-white truncate">{g.nombre}</div>
                      <div className="text-[11px] text-slate-400 truncate">
                        {g.comuna} · LAN 10.10.{g.numero}.0/24
                      </div>
                    </div>
                    <span
                      className={`shrink-0 rounded-lg border px-2 py-1 text-[10px] font-bold ${meta.badgeClass}`}
                    >
                      {meta.icon} {meta.short}
                    </span>
                  </button>
                )
              })
            )}
          </div>
        </section>

        {/* Right Column: 4-Step Workshop Station */}
        <section className="lg:col-span-8 space-y-4">
          {selectedGarden && draft ? (
            <>
              {/* Garden Banner & Auto Network Map */}
              <div className="rounded-2xl border border-slate-800 bg-slate-900 p-4">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="rounded-lg bg-sky-500/20 border border-sky-500/40 px-2.5 py-1 text-xs font-black text-sky-300">
                        JARDÍN #{selectedGarden.numero} ({selectedGarden.id})
                      </span>
                      {selectedGarden.estado === 'instalado' && (
                        <span className="rounded-lg bg-emerald-500/15 border border-emerald-500/40 px-2.5 py-1 text-xs font-bold text-emerald-300">
                          ✅ Alarma Instalada
                        </span>
                      )}
                      {selectedGarden.prioridad === 'zona_roja' && (
                        <span className="rounded-lg bg-rose-500/15 border border-rose-500/40 px-2.5 py-1 text-xs font-bold text-rose-300">
                          🔴 Zona Roja
                        </span>
                      )}
                    </div>
                    <h2 className="mt-2 text-xl font-black text-white">{selectedGarden.nombre}</h2>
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
                      🏷️ Imprimir Etiqueta Caja
                    </button>
                    <Link
                      href={`/video-verificacion?abonado=${encodeURIComponent(draft.abonado || selectedGarden.numeroAbonado || '')}&id=${encodeURIComponent(selectedGarden.id)}`}
                      target="_blank"
                      className="rounded-xl border border-emerald-500/40 bg-emerald-500/15 hover:bg-emerald-500/25 px-3 py-2 text-xs font-extrabold text-emerald-200"
                    >
                      📹 Probar en Vivo
                    </Link>
                  </div>
                </div>

                {/* Auto Network Map */}
                <div className="mt-4 grid grid-cols-2 sm:grid-cols-4 gap-2">
                  <div className="rounded-xl border border-slate-800 bg-slate-950 p-2.5">
                    <div className="text-[10px] font-bold uppercase text-slate-400">Subred LAN MikroTik</div>
                    <div className="text-xs font-black text-sky-300 font-mono mt-0.5">
                      10.10.{selectedGarden.numero}.0/24
                    </div>
                  </div>
                  <div className="rounded-xl border border-slate-800 bg-slate-950 p-2.5">
                    <div className="text-[10px] font-bold uppercase text-slate-400">IP Túnel WireGuard</div>
                    <div className="text-xs font-black text-indigo-300 font-mono mt-0.5">
                      10.100.{selectedGarden.numero}.1
                    </div>
                  </div>
                  <div className="rounded-xl border border-slate-800 bg-slate-950 p-2.5">
                    <div className="text-[10px] font-bold uppercase text-slate-400">Pool 2-IP Plug &amp; Play</div>
                    <div className="text-xs font-black text-emerald-300 font-mono mt-0.5">
                      .11 (Cam1) · .12 (Cam2)
                    </div>
                  </div>
                  <div className="rounded-xl border border-slate-800 bg-slate-950 p-2.5">
                    <div className="text-[10px] font-bold uppercase text-slate-400">Clave Fábrica Cámaras</div>
                    <div className="text-xs font-black text-amber-300 font-mono mt-0.5">
                      admin / 123456
                    </div>
                  </div>
                </div>
              </div>

              {/* PASO 1: Kit Info & Stage */}
              <div className="rounded-2xl border border-slate-800 bg-slate-900 p-4 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h3 className="text-sm font-extrabold text-white">
                    1️⃣ Identificación del Kit y Estado en Taller
                  </h3>
                  <div className="flex flex-wrap gap-1.5">
                    {(['pendiente', 'router_programado', 'despachado', 'en_linea'] as PreconfigStage[]).map(
                      (st) => {
                        const meta = STAGE_META[st]
                        const active = draft.stage === st
                        return (
                          <button
                            key={st}
                            type="button"
                            onClick={() => setDraft({ ...draft, stage: st })}
                            className={`rounded-lg border px-2.5 py-1 text-xs font-bold transition ${
                              active
                                ? meta.activeBtn
                                : 'bg-slate-950 text-slate-400 border-slate-800 hover:border-slate-600'
                            }`}
                          >
                            {meta.icon} {meta.short}
                          </button>
                        )
                      }
                    )}
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div>
                    <label className="block text-[11px] font-bold text-slate-400 mb-1">N° Abonado (Scorpion)</label>
                    <input
                      value={draft.abonado}
                      onChange={(e) => setDraft({ ...draft, abonado: e.target.value.toUpperCase() })}
                      placeholder="Ej. C871"
                      className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-xs font-bold text-emerald-300 uppercase focus:border-sky-500 focus:outline-none"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-bold text-slate-400 mb-1">MAC MikroTik hAP lite</label>
                    <input
                      value={draft.mikrotikMac}
                      onChange={(e) => setDraft({ ...draft, mikrotikMac: e.target.value.toUpperCase() })}
                      placeholder="Ej. 04:F4:1C:91:DA:38"
                      className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-xs font-mono text-white focus:border-sky-500 focus:outline-none"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-bold text-slate-400 mb-1">Serie MikroTik (Etiqueta)</label>
                    <input
                      value={draft.mikrotikSerial}
                      onChange={(e) => setDraft({ ...draft, mikrotikSerial: e.target.value.toUpperCase() })}
                      placeholder="Ej. HK60AJJ5WTD/r3"
                      className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-xs font-mono text-white focus:border-sky-500 focus:outline-none"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-bold text-slate-400 mb-1">Serie Cámara 1 (de la caja sellada)</label>
                    <input
                      value={draft.cam1Serial}
                      onChange={(e) => setDraft({ ...draft, cam1Serial: e.target.value })}
                      placeholder="Opcional · sin abrir caja"
                      className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-xs font-mono text-white focus:border-sky-500 focus:outline-none"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-bold text-slate-400 mb-1">Serie Cámara 2 (de la caja sellada)</label>
                    <input
                      value={draft.cam2Serial}
                      onChange={(e) => setDraft({ ...draft, cam2Serial: e.target.value })}
                      placeholder="Opcional · sin abrir caja"
                      className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-xs font-mono text-white focus:border-sky-500 focus:outline-none"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-bold text-slate-400 mb-1">Responsable Taller</label>
                    <input
                      value={draft.responsable}
                      onChange={(e) => setDraft({ ...draft, responsable: e.target.value })}
                      placeholder="Ej. Andrés Alzamora"
                      className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-xs text-white focus:border-sky-500 focus:outline-none"
                    />
                  </div>
                </div>
              </div>

              {/* PASO 2: MikroTik Script */}
              <div className="rounded-2xl border border-slate-800 bg-slate-900 p-4 space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h3 className="text-sm font-extrabold text-white">
                      2️⃣ Script MikroTik hAP lite (RouterOS v7 · Plug &amp; Play)
                    </h3>
                    <p className="text-[11px] text-slate-400">
                      Conectar PC al Puerto 2 del MikroTik nuevo → abrir WinBox o{' '}
                      <code className="text-sky-300">http://192.168.88.1</code> → Terminal → Pegar todo este bloque.
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => copyText(mikrotikScript, 'mk', `Script MikroTik #${selectedGarden.numero}`)}
                      className="rounded-xl bg-sky-600 hover:bg-sky-500 px-3 py-1.5 text-xs font-extrabold text-white"
                    >
                      {copiedKey === 'mk' ? '✅ Copiado' : '📋 Copiar Script'}
                    </button>
                    <button
                      type="button"
                      onClick={handleDownloadRsc}
                      className="rounded-xl border border-slate-700 bg-slate-800 hover:bg-slate-700 px-3 py-1.5 text-xs font-bold text-slate-200"
                    >
                      ⬇️ Descargar .rsc
                    </button>
                  </div>
                </div>
                <pre className="rounded-xl border border-slate-800 bg-slate-950 p-3 text-[11px] font-mono text-sky-200 overflow-x-auto leading-relaxed">
                  {mikrotikScript}
                </pre>
              </div>

              {/* PASO 3: WireGuard Public Key + DigitalOcean Command */}
              <div className="rounded-2xl border border-slate-800 bg-slate-900 p-4 space-y-3">
                <div>
                  <h3 className="text-sm font-extrabold text-white">
                    3️⃣ Pegar Llave Pública WireGuard → Registrar en Servidor DigitalOcean ({GAMA_DO_SERVER_IP})
                  </h3>
                  <p className="text-[11px] text-slate-400">
                    La última línea del MikroTik imprime la <code className="text-amber-300">public-key</code>. Pégala aquí y el comando del servidor se arma solo.
                  </p>
                </div>

                <div>
                  <div className="flex items-center justify-between mb-1">
                    <label className="text-[11px] font-bold text-slate-300">WireGuard Public Key del MikroTik</label>
                    {isWgKeyValid ? (
                      <span className="text-[11px] font-bold text-emerald-400">✅ Formato válido</span>
                    ) : (
                      <span className="text-[11px] text-amber-400">Pendiente pegar llave (44 caracteres)</span>
                    )}
                  </div>
                  <input
                    value={draft.mikrotikWgPubKey}
                    onChange={(e) => setDraft({ ...draft, mikrotikWgPubKey: e.target.value.trim() })}
                    placeholder="Ej. CdnN4RskWz6QAEVKo2I3ZWQwmWKrqAuZBprdI77q2Xo="
                    className={`w-full rounded-xl border bg-slate-950 px-3 py-2.5 text-xs font-mono text-white focus:outline-none ${
                      isWgKeyValid ? 'border-emerald-500/60' : 'border-amber-500/50 focus:border-sky-500'
                    }`}
                  />
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-[11px] font-bold text-slate-400">
                    Comando para DigitalOcean (agrega túnel WireGuard + 2 cámaras fábrica 123456):
                  </span>
                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      onClick={() =>
                        copyText(digitalOceanScript, 'do_bash', `Bloque Bash DigitalOcean #${selectedGarden.numero}`)
                      }
                      className="rounded-xl bg-emerald-600 hover:bg-emerald-500 px-3 py-1.5 text-xs font-extrabold text-white"
                    >
                      {copiedKey === 'do_bash' ? '✅ Copiado' : '📋 Copiar Bloque SSH'}
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        copyText(
                          digitalOceanOneLinerPs,
                          'do_ps',
                          `Comando PowerShell 1-Clic #${selectedGarden.numero}`
                        )
                      }
                      className="rounded-xl border border-indigo-500/40 bg-indigo-500/20 hover:bg-indigo-500/30 px-3 py-1.5 text-xs font-extrabold text-indigo-200"
                    >
                      {copiedKey === 'do_ps' ? '✅ Copiado' : '⚡ Copiar 1-Clic PowerShell'}
                    </button>
                  </div>
                </div>

                <pre className="rounded-xl border border-slate-800 bg-slate-950 p-3 text-[11px] font-mono text-emerald-200 overflow-x-auto leading-relaxed">
                  {digitalOceanScript}
                </pre>
              </div>

              {/* PASO 4: Notes & Save Actions */}
              <div className="rounded-2xl border border-slate-800 bg-slate-900 p-4 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="flex-1 min-w-[220px]">
                    <label className="block text-[11px] font-bold text-slate-400 mb-1">
                      4️⃣ Observaciones de Taller / Entrega a Cuadrilla
                    </label>
                    <input
                      value={draft.notasTaller}
                      onChange={(e) => setDraft({ ...draft, notasTaller: e.target.value })}
                      placeholder="Ej. Entregado a Sebastián Torres con 2 transformadores 12V + caja rotulada"
                      className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-xs text-white focus:border-sky-500 focus:outline-none"
                    />
                  </div>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                  <div className="text-[11px] text-slate-400">
                    Al guardar se actualiza automáticamente <b>Integra Santiago</b> + <b>Video Verificación 24/7</b> en Supabase.
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      disabled={saving}
                      onClick={() => handleSaveAndSync('router_programado')}
                      className="rounded-xl border border-sky-500/40 bg-sky-500/20 hover:bg-sky-500/30 px-4 py-2.5 text-xs font-extrabold text-sky-200 disabled:opacity-50"
                    >
                      🛠️ Marcar Programado y Guardar
                    </button>
                    <button
                      type="button"
                      disabled={saving}
                      onClick={() => handleSaveAndSync()}
                      className="rounded-xl bg-emerald-600 hover:bg-emerald-500 px-5 py-2.5 text-xs font-extrabold text-white shadow-lg disabled:opacity-50"
                    >
                      {saving ? '⏳ Guardando...' : '💾 Guardar y Asociar en Plataforma 24/7'}
                    </button>
                  </div>
                </div>
              </div>
            </>
          ) : null}
        </section>
      </main>
    </div>
  )
}
