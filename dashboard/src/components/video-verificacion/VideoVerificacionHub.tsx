'use client'

import React, { useEffect, useMemo, useRef, useState } from 'react'
import Link from 'next/link'
import { loadCloudIntegraState } from '@/lib/integra-santiago/supabaseSync'
import { INITIAL_INTEGRA_GARDENS } from '@/lib/integra-santiago/gardensData'
import type { IntegraGarden } from '@/lib/integra-santiago/types'
import {
  buildUniviewRtsp,
  createEmptySlot,
  detectStreamType,
  loadVideoVerificacionCloud,
  saveVideoVerificacionCloud,
  type CameraSlotConfig,
  type CameraStreamType,
  type SubscriberCameraRecord,
  type VideoCloudSettings,
} from '@/lib/video-verificacion/videoSync'

const LOCAL_STORAGE_KEY = 'gama_video_verificacion_v1'
const AUTH_STORAGE_KEY = 'gama_integra_santiago_auth_v1'
const VIDEO_ROLE_STORAGE_KEY = 'gama_video_verificacion_role_v1'

type VideoUserRole = 'admin' | 'monitora' | null

interface MergedSubscriber extends SubscriberCameraRecord {
  prioridad?: IntegraGarden['prioridad']
  telefonoContacto?: string
  nombreContacto?: string
}

function CameraViewerCard({
  slotNumber,
  slot,
  abonado,
  go2rtcBaseUrl,
  reloadToken,
  canEdit,
  onEdit,
}: {
  slotNumber: 1 | 2
  slot: CameraSlotConfig
  abonado: string
  go2rtcBaseUrl: string
  reloadToken: number
  canEdit: boolean
  onEdit: () => void
}) {
  const containerRef = useRef<HTMLDivElement>(null)
  const [tick, setTick] = useState(0)
  const [paused, setPaused] = useState(false)
  const [copied, setCopied] = useState(false)

  const primaryUrl = (slot.url || '').trim()
  const rtspUrl = (slot.rtspUrl || '').trim() || (primaryUrl.toLowerCase().startsWith('rtsp://') ? primaryUrl : '')
  const effectiveUrl = primaryUrl || rtspUrl
  const mode = detectStreamType(effectiveUrl, slot.tipo)

  // If RTSP and a go2rtc bridge is configured, build WebRTC iframe URL automatically
  const go2rtcWebUrl = useMemo(() => {
    if (mode !== 'rtsp' || !go2rtcBaseUrl.trim() || !rtspUrl) return ''
    const base = go2rtcBaseUrl.trim().replace(/\/+$/, '')
    const streamName = `${(abonado || 'cam').replace(/[^a-zA-Z0-9_-]/g, '')}_cam${slotNumber}`
    return `${base}/stream.html?src=${encodeURIComponent(streamName)}&mode=webrtc,mse,mjpeg`
  }, [mode, go2rtcBaseUrl, rtspUrl, abonado, slotNumber])

  useEffect(() => {
    if (mode !== 'snapshot' || !primaryUrl || paused) return
    const ms = Math.max(1, slot.refreshSec || 2) * 1000
    const id = window.setInterval(() => setTick((t) => t + 1), ms)
    return () => window.clearInterval(id)
  }, [mode, primaryUrl, paused, slot.refreshSec])

  const snapshotSrc = useMemo(() => {
    if (!primaryUrl) return ''
    const sep = primaryUrl.includes('?') ? '&' : '?'
    return `${primaryUrl}${sep}_t=${reloadToken}_${tick}`
  }, [primaryUrl, reloadToken, tick])

  const handleFullscreen = () => {
    const el = containerRef.current
    if (!el) return
    if (document.fullscreenElement) {
      document.exitFullscreen().catch(() => {})
    } else {
      el.requestFullscreen?.().catch(() => {})
    }
  }

  const handleCopy = (val: string) => {
    if (!val) return
    navigator.clipboard?.writeText(val).then(() => {
      setCopied(true)
      setTimeout(() => setCopied(false), 1800)
    })
  }

  return (
    <div
      ref={containerRef}
      className="flex flex-col rounded-2xl border-2 border-slate-700 bg-slate-900 shadow-xl overflow-hidden"
    >
      {/* Header de cámara */}
      <div className="flex flex-wrap items-center justify-between gap-2 bg-slate-800 px-4 py-3 border-b border-slate-700">
        <div className="flex items-center gap-2.5">
          <span
            className={`inline-flex h-3 w-3 rounded-full ${
              effectiveUrl ? 'bg-emerald-400 shadow-[0_0_8px_#34d399]' : 'bg-slate-500'
            }`}
          />
          <div>
            <div className="text-base font-bold text-white leading-tight">
              CÁMARA {slotNumber} · {slot.label || (slotNumber === 1 ? 'Acceso Principal' : 'Interior / Patio')}
            </div>
            <div className="text-xs text-slate-400">
              {effectiveUrl
                ? mode === 'rtsp'
                  ? go2rtcWebUrl
                    ? 'RTSP → Puente WebRTC (go2rtc)'
                    : 'RTSP directo (requiere VLC / go2rtc)'
                  : mode === 'snapshot'
                    ? `Snapshot JPEG (refresco cada ${slot.refreshSec || 2}s)`
                    : mode === 'mjpeg'
                      ? 'Stream MJPEG en vivo'
                      : mode === 'hls'
                        ? 'Video HLS (.m3u8)'
                        : 'Visor Web en vivo'
                : 'Sin URL configurada todavía'}
            </div>
          </div>
        </div>

        <div className="flex items-center gap-1.5">
          {mode === 'snapshot' && primaryUrl && (
            <button
              type="button"
              onClick={() => setPaused((p) => !p)}
              className="rounded-lg bg-slate-700 hover:bg-slate-600 px-2.5 py-1.5 text-xs font-semibold text-white"
            >
              {paused ? '▶ Reanudar' : '⏸ Pausar'}
            </button>
          )}
          <button
            type="button"
            onClick={() => setTick((t) => t + 1)}
            className="rounded-lg bg-slate-700 hover:bg-slate-600 px-2.5 py-1.5 text-xs font-semibold text-white"
            title="Recargar imagen"
          >
            🔄 Recargar
          </button>
          <button
            type="button"
            onClick={handleFullscreen}
            className="rounded-lg bg-slate-700 hover:bg-slate-600 px-2.5 py-1.5 text-xs font-semibold text-white"
            title="Pantalla completa"
          >
            ⛶ Agrandar
          </button>
          {canEdit && (
            <button
              type="button"
              onClick={onEdit}
              className="rounded-lg bg-sky-600 hover:bg-sky-500 px-2.5 py-1.5 text-xs font-semibold text-white"
            >
              ⚙️ URL
            </button>
          )}
        </div>
      </div>

      {/* Área de video 16:9 */}
      <div className="relative aspect-video w-full bg-black flex items-center justify-center">
        {!effectiveUrl ? (
          <div className="flex flex-col items-center justify-center p-6 text-center">
            <div className="text-4xl mb-2">📷</div>
            <p className="text-base font-semibold text-slate-200 mb-1">Cámara {slotNumber} sin URL ingresada</p>
            <p className="text-xs text-slate-400 max-w-sm mb-4">
              {canEdit
                ? 'Ingresa la URL web, Snapshot, RTSP o Cloud ID de esta cámara para verla aquí en vivo.'
                : 'Cámara pendiente de configuración por Administración Técnica.'}
            </p>
            {canEdit && (
              <button
                type="button"
                onClick={onEdit}
                className="rounded-xl bg-sky-600 hover:bg-sky-500 px-5 py-2.5 text-sm font-bold text-white shadow"
              >
                + Ingresar URL de Cámara {slotNumber}
              </button>
            )}
          </div>
        ) : mode === 'rtsp' && !go2rtcWebUrl ? (
          <div className="flex flex-col items-center justify-center p-6 text-center max-w-md">
            <div className="rounded-full bg-amber-500/20 border border-amber-400/50 px-3 py-1 text-xs font-bold text-amber-300 mb-3">
              FLUJO RTSP GUARDADO (PUERTO 554)
            </div>
            <p className="text-sm text-slate-200 mb-2">
              Chrome no reproduce <code className="text-amber-300">rtsp://</code> directamente sin servidor puente{' '}
              <strong>go2rtc</strong>.
            </p>
            <div className="w-full rounded-lg bg-slate-800 border border-slate-700 p-2.5 text-xs font-mono text-sky-300 break-all mb-3">
              {rtspUrl}
            </div>
            <div className="flex flex-wrap justify-center gap-2">
              <button
                type="button"
                onClick={() => handleCopy(rtspUrl)}
                className="rounded-lg bg-sky-600 hover:bg-sky-500 px-4 py-2 text-xs font-bold text-white"
              >
                {copied ? '✅ Copiada!' : '📋 Copiar URL RTSP (VLC)'}
              </button>
              <a
                href={rtspUrl}
                className="rounded-lg bg-emerald-600 hover:bg-emerald-500 px-4 py-2 text-xs font-bold text-white"
              >
                ▶ Abrir en Reproductor
              </a>
            </div>
            {slot.cloudId && (
              <div className="mt-3 text-xs text-slate-400">
                Cloud ID EZCloud: <strong className="text-white font-mono">{slot.cloudId}</strong>
              </div>
            )}
          </div>
        ) : mode === 'rtsp' && go2rtcWebUrl ? (
          <iframe
            key={`${reloadToken}_${tick}_${go2rtcWebUrl}`}
            src={go2rtcWebUrl}
            title={`Cámara ${slotNumber} ${abonado}`}
            className="h-full w-full border-0"
            allow="autoplay; fullscreen"
          />
        ) : mode === 'snapshot' ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={snapshotSrc}
            alt={`Cámara ${slotNumber} - ${abonado}`}
            className="h-full w-full object-contain"
          />
        ) : mode === 'mjpeg' ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            key={`${reloadToken}_${tick}`}
            src={primaryUrl}
            alt={`Cámara ${slotNumber} - ${abonado}`}
            className="h-full w-full object-contain"
          />
        ) : mode === 'hls' ? (
          <video
            key={`${reloadToken}_${tick}`}
            src={primaryUrl}
            controls
            autoPlay
            muted
            playsInline
            className="h-full w-full object-contain"
          />
        ) : (
          <iframe
            key={`${reloadToken}_${tick}_${primaryUrl}`}
            src={primaryUrl}
            title={`Cámara ${slotNumber} ${abonado}`}
            className="h-full w-full border-0 bg-black"
            allow="autoplay; fullscreen"
          />
        )}
      </div>

      {/* Pie informativo */}
      {effectiveUrl && (
        <div className="flex flex-wrap items-center justify-between gap-2 bg-slate-950 px-4 py-2 text-xs text-slate-400 border-t border-slate-800">
          <span className="truncate max-w-[65%] font-mono" title={effectiveUrl}>
            {effectiveUrl}
          </span>
          <div className="flex items-center gap-2">
            {slot.cloudId && (
              <span className="rounded bg-slate-800 px-2 py-0.5 text-slate-300 font-mono">
                EZCloud: {slot.cloudId}
              </span>
            )}
            <button
              type="button"
              onClick={() => handleCopy(effectiveUrl)}
              className="text-sky-400 hover:text-sky-300 font-semibold"
            >
              {copied ? '✅ Copiado' : 'Copiar URL'}
            </button>
            {effectiveUrl.startsWith('http') && (
              <a
                href={effectiveUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="text-emerald-400 hover:text-emerald-300 font-semibold"
              >
                Abrir aparte ↗
              </a>
            )}
          </div>
        </div>
      )}
    </div>
  )
}

export default function VideoVerificacionHub() {
  const [role, setRole] = useState<VideoUserRole>(null)
  const authorized = role !== null
  const isAdmin = role === 'admin'
  const [password, setPassword] = useState('')
  const [authError, setAuthError] = useState('')

  const [cloudOnline, setCloudOnline] = useState(false)
  const [saving, setSaving] = useState(false)
  const [saveToast, setSaveToast] = useState('')

  const [integraGardens, setIntegraGardens] = useState<IntegraGarden[]>(INITIAL_INTEGRA_GARDENS)
  const [settings, setSettings] = useState<VideoCloudSettings>({ go2rtcBaseUrl: '', records: [] })

  const [searchQuery, setSearchQuery] = useState('')
  const [filterMode, setFilterMode] = useState<'all' | 'configured' | 'zona_roja'>('all')
  const [selectedId, setSelectedId] = useState<string>('')
  const [activeCamView, setActiveCamView] = useState<'cam1' | 'cam2' | 'both'>('cam1')
  const [reloadToken, setReloadToken] = useState(1)

  useEffect(() => {
    setActiveCamView('cam1')
  }, [selectedId])

  // Modal de edición / ingreso de URLs
  const [editingRecord, setEditingRecord] = useState<SubscriberCameraRecord | null>(null)
  const [isNewRecord, setIsNewRecord] = useState(false)
  const [univiewIp1, setUniviewIp1] = useState('')
  const [univiewIp2, setUniviewIp2] = useState('')

  // Modal de configuración global de servidor puente go2rtc
  const [showBridgeModal, setShowBridgeModal] = useState(false)
  const [bridgeDraft, setBridgeDraft] = useState('')

  useEffect(() => {
    try {
      const savedRole = localStorage.getItem(VIDEO_ROLE_STORAGE_KEY)
      if (savedRole === 'admin' || savedRole === 'monitora') {
        setRole(savedRole)
      } else if (localStorage.getItem(AUTH_STORAGE_KEY) === 'ok') {
        setRole('admin')
      }
      const cached = localStorage.getItem(LOCAL_STORAGE_KEY)
      if (cached) {
        const parsed = JSON.parse(cached) as VideoCloudSettings
        if (parsed && Array.isArray(parsed.records)) setSettings(parsed)
      }
    } catch {}
  }, [])

  useEffect(() => {
    if (!authorized) return
    let active = true
    ;(async () => {
      const [integraRes, videoRes] = await Promise.all([loadCloudIntegraState(), loadVideoVerificacionCloud()])
      if (!active) return
      if (integraRes.gardens?.length) setIntegraGardens(integraRes.gardens)
      if (videoRes.online) {
        setCloudOnline(true)
        setSettings(videoRes.settings)
        try {
          localStorage.setItem(LOCAL_STORAGE_KEY, JSON.stringify(videoRes.settings))
        } catch {}
      }
    })()
    return () => {
      active = false
    }
  }, [authorized])

  const mergedSubscribers: MergedSubscriber[] = useMemo(() => {
    const savedById = new Map<string, SubscriberCameraRecord>()
    const savedByAbonado = new Map<string, SubscriberCameraRecord>()
    for (const r of settings.records) {
      savedById.set(r.id, r)
      if (r.abonado.trim()) savedByAbonado.set(r.abonado.trim().toUpperCase(), r)
    }

    const usedIds = new Set<string>()
    const list: MergedSubscriber[] = []

    for (const g of integraGardens) {
      if (g.id === 'IS-TEST') continue
      const ab = (g.numeroAbonado || '').trim().toUpperCase()
      const saved = savedById.get(g.id) || (ab ? savedByAbonado.get(ab) : undefined)
      if (saved) usedIds.add(saved.id)
      const c0 = g.contactos?.[0]
      list.push({
        id: g.id,
        abonado: saved?.abonado || ab || '',
        nombre: saved?.nombre || g.nombre,
        comuna: saved?.comuna || g.comuna,
        direccion: saved?.direccion || g.direccion,
        proyecto: saved?.proyecto || 'Integra Santiago',
        modelo: saved?.modelo || 'Uniview IPC2122SR3-PF40-B (2MP PoE)',
        cam1: saved?.cam1?.url
          ? saved.cam1
          : g.cam1StreamUrl
          ? {
              ...createEmptySlot('Cámara 1 — Acceso Principal'),
              url: g.cam1StreamUrl,
              rtspUrl: `rtsp://admin:GamaAdmin2027!@10.10.${g.numero}.11:554/media/video2`,
            }
          : saved?.cam1 || createEmptySlot('Acceso Principal'),
        cam2: saved?.cam2?.url
          ? saved.cam2
          : g.cam2StreamUrl
          ? {
              ...createEmptySlot('Cámara 2 — Interior / Patio'),
              url: g.cam2StreamUrl,
              rtspUrl: `rtsp://admin:GamaAdmin2027!@10.10.${g.numero}.12:554/media/video2`,
            }
          : saved?.cam2 || createEmptySlot('Interior / Patio'),
        notas: saved?.notas || '',
        updatedAt: saved?.updatedAt || '',
        prioridad: g.prioridad,
        nombreContacto: c0?.nombre || '',
        telefonoContacto: c0?.telefono || '',
      })
    }

    // Agregar clientes/abonados adicionales creados manualmente fuera de los 102 de Integra
    for (const r of settings.records) {
      if (!usedIds.has(r.id)) {
        list.unshift({ ...r })
      }
    }

    return list
  }, [integraGardens, settings.records])

  const configuredCount = useMemo(
    () => mergedSubscribers.filter((s) => Boolean(s.cam1.url || s.cam1.rtspUrl || s.cam2.url || s.cam2.rtspUrl)).length,
    [mergedSubscribers]
  )

  const filteredList = useMemo(() => {
    const q = searchQuery.trim().toLowerCase()
    return mergedSubscribers.filter((s) => {
      if (filterMode === 'configured' && !(s.cam1.url || s.cam1.rtspUrl || s.cam2.url || s.cam2.rtspUrl)) return false
      if (filterMode === 'zona_roja' && s.prioridad !== 'zona_roja') return false
      if (!q) return true
      return (
        s.abonado.toLowerCase().includes(q) ||
        s.nombre.toLowerCase().includes(q) ||
        s.comuna.toLowerCase().includes(q) ||
        s.direccion.toLowerCase().includes(q) ||
        s.id.toLowerCase().includes(q)
      )
    })
  }, [mergedSubscribers, searchQuery, filterMode])

  const selectedSubscriber = useMemo(
    () => mergedSubscribers.find((s) => s.id === selectedId) || null,
    [mergedSubscribers, selectedId]
  )

  // Auto-open garden cameras when arriving from /integra-santiago?abonado=C871 (or ?id=IS-018)
  const autoSelectedFromUrlRef = useRef(false)
  useEffect(() => {
    if (autoSelectedFromUrlRef.current || mergedSubscribers.length === 0) return
    try {
      const params = new URLSearchParams(window.location.search)
      const qAb = (params.get('abonado') || '').trim().toUpperCase()
      const qId = (params.get('id') || '').trim()
      if (!qAb && !qId) return
      const match = mergedSubscribers.find(
        (s) => (qId && s.id === qId) || (qAb && s.abonado.trim().toUpperCase() === qAb)
      )
      if (match) {
        autoSelectedFromUrlRef.current = true
        setSearchQuery(match.abonado || match.nombre)
        setSelectedId(match.id)
      }
    } catch {}
  }, [mergedSubscribers])

  const handleSearchEnter = (e: React.FormEvent) => {
    e.preventDefault()
    const q = searchQuery.trim().toLowerCase()
    if (!q) return
    const exactAb = mergedSubscribers.find((s) => s.abonado.trim().toLowerCase() === q)
    if (exactAb) {
      setSelectedId(exactAb.id)
      return
    }
    if (filteredList.length > 0) {
      setSelectedId(filteredList[0].id)
    }
  }

  const persistSettings = async (next: VideoCloudSettings, msg: string) => {
    setSettings(next)
    try {
      localStorage.setItem(LOCAL_STORAGE_KEY, JSON.stringify(next))
    } catch {}
    setSaving(true)
    const ok = await saveVideoVerificacionCloud(next)
    setSaving(false)
    setCloudOnline(ok)
    setSaveToast(ok ? `✅ ${msg} (guardado en la nube)` : `⚠️ ${msg} (guardado local, sin conexión nube)`)
    setTimeout(() => setSaveToast(''), 3200)
  }

  const openEditModal = (sub: MergedSubscriber) => {
    if (!isAdmin) return
    setIsNewRecord(false)
    setUniviewIp1('')
    setUniviewIp2('')
    setEditingRecord({
      id: sub.id,
      abonado: sub.abonado,
      nombre: sub.nombre,
      comuna: sub.comuna,
      direccion: sub.direccion,
      proyecto: sub.proyecto,
      modelo: sub.modelo || 'Uniview IPC2122SR3-PF40-B (2MP PoE)',
      cam1: { ...createEmptySlot('Acceso Principal'), ...sub.cam1 },
      cam2: { ...createEmptySlot('Interior / Patio'), ...sub.cam2 },
      notas: sub.notas || '',
      updatedAt: sub.updatedAt || '',
    })
  }

  const openNewSubscriberModal = () => {
    if (!isAdmin) return
    setIsNewRecord(true)
    setUniviewIp1('')
    setUniviewIp2('')
    setEditingRecord({
      id: `VID-${Date.now()}`,
      abonado: '',
      nombre: '',
      comuna: '',
      direccion: '',
      proyecto: 'Integra Santiago',
      modelo: 'Uniview IPC2122SR3-PF40-B (2MP PoE)',
      cam1: createEmptySlot('Acceso Principal'),
      cam2: createEmptySlot('Interior / Patio'),
      notas: '',
      updatedAt: '',
    })
  }

  const handleSaveRecord = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!editingRecord) return
    if (!editingRecord.nombre.trim() && !editingRecord.abonado.trim()) return
    const cleaned: SubscriberCameraRecord = {
      ...editingRecord,
      abonado: editingRecord.abonado.trim().toUpperCase(),
      nombre: editingRecord.nombre.trim() || `Abonado ${editingRecord.abonado.trim().toUpperCase()}`,
      updatedAt: new Date().toISOString(),
    }
    const exists = settings.records.some((r) => r.id === cleaned.id)
    const nextRecords = exists
      ? settings.records.map((r) => (r.id === cleaned.id ? cleaned : r))
      : [cleaned, ...settings.records]
    await persistSettings({ ...settings, records: nextRecords }, `Cámaras de ${cleaned.abonado || cleaned.nombre} actualizadas`)
    setSelectedId(cleaned.id)
    setEditingRecord(null)
  }

  const handleLogin = (e: React.FormEvent) => {
    e.preventDefault()
    const clean = password.trim()
    if (clean === 'GamaAdmin2027') {
      setRole('admin')
      setAuthError('')
      try {
        localStorage.setItem(AUTH_STORAGE_KEY, 'ok')
        localStorage.setItem(VIDEO_ROLE_STORAGE_KEY, 'admin')
      } catch {}
    } else if (clean === 'monitoreo2027' || clean === 'Gama2027') {
      setRole('monitora')
      setAuthError('')
      try {
        localStorage.setItem(VIDEO_ROLE_STORAGE_KEY, 'monitora')
      } catch {}
    } else {
      setAuthError('Clave incorrecta. Usa la clave de Monitoreo (solo visualización) o Administración.')
    }
  }

  const handleLogout = () => {
    setRole(null)
    setPassword('')
    setEditingRecord(null)
    setShowBridgeModal(false)
    try {
      localStorage.removeItem(VIDEO_ROLE_STORAGE_KEY)
    } catch {}
  }

  if (!authorized) {
    return (
      <div className="min-h-screen bg-slate-950 flex items-center justify-center p-4">
        <form
          onSubmit={handleLogin}
          className="w-full max-w-md rounded-2xl border border-slate-800 bg-slate-900 p-8 shadow-2xl"
        >
          <div className="text-center mb-6">
            <div className="inline-flex h-14 w-14 items-center justify-center rounded-2xl bg-sky-600/20 text-3xl mb-3">
              📹
            </div>
            <h1 className="text-2xl font-extrabold text-white">Gama Video Verificación 24/7</h1>
            <p className="text-sm text-slate-400 mt-1">
              Central de Monitoreo · Acceso rápido a cámaras por N° de Abonado
            </p>
          </div>
          <label className="block text-xs font-bold uppercase tracking-wider text-slate-400 mb-2">
            Clave de Acceso (Monitoras / Admin)
          </label>
          <input
            type="password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            placeholder="Ingresa clave de acceso..."
            className="w-full rounded-xl border border-slate-700 bg-slate-950 px-4 py-3 text-base text-white focus:border-sky-500 focus:outline-none mb-3"
            autoFocus
          />
          {authError && <p className="text-xs font-semibold text-rose-400 mb-3">{authError}</p>}
          <button
            type="submit"
            className="w-full rounded-xl bg-sky-600 hover:bg-sky-500 py-3 text-base font-bold text-white shadow-lg"
          >
            Ingresar a Video Verificación
          </button>
        </form>
      </div>
    )
  }

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100">
      {/* Topbar */}
      <header className="sticky top-0 z-30 border-b border-slate-800 bg-slate-900/95 backdrop-blur">
        <div className="mx-auto max-w-7xl px-4 py-3 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <span className="inline-flex h-10 w-10 items-center justify-center rounded-xl bg-sky-600 text-xl shadow">
              📹
            </span>
            <div>
              <h1 className="text-lg font-extrabold text-white leading-tight">
                Gama Video Verificación 24/7
              </h1>
              <div className="flex items-center gap-2 text-xs text-slate-400">
                <span className={`inline-block h-2 w-2 rounded-full ${cloudOnline ? 'bg-emerald-400' : 'bg-amber-400'}`} />
                <span>{cloudOnline ? 'Sincronizado en la nube' : 'Modo local'}</span>
                <span>·</span>
                <span>{configuredCount} abonados con cámaras</span>
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <span
              className={`rounded-xl px-3 py-2 text-xs font-extrabold border ${
                isAdmin
                  ? 'border-amber-500/40 bg-amber-500/15 text-amber-300'
                  : 'border-sky-500/40 bg-sky-500/15 text-sky-300'
              }`}
            >
              {isAdmin ? '🔑 Administrador' : '👁️ Monitoreo (Solo Ver)'}
            </span>
            {isAdmin && (
              <>
                <Link
                  href="/preconfiguracion"
                  className="rounded-xl border border-sky-500/40 bg-sky-500/15 hover:bg-sky-500/25 px-3 py-2 text-xs font-extrabold text-sky-200"
                >
                  ⚙️ Gestor Preconfiguración
                </Link>
                <Link
                  href="/integra-santiago"
                  className="rounded-xl border border-slate-700 bg-slate-800 hover:bg-slate-700 px-3 py-2 text-xs font-bold text-slate-200"
                >
                  🏫 Integra Santiago (102)
                </Link>
                <Link
                  href="/cds-providencia"
                  className="rounded-xl border border-slate-700 bg-slate-800 hover:bg-slate-700 px-3 py-2 text-xs font-bold text-slate-200"
                >
                  🏢 CDS Providencia (25)
                </Link>
                <button
                  type="button"
                  onClick={() => {
                    setBridgeDraft(settings.go2rtcBaseUrl || '')
                    setShowBridgeModal(true)
                  }}
                  className="rounded-xl border border-slate-700 bg-slate-800 hover:bg-slate-700 px-3 py-2 text-xs font-bold text-slate-200"
                >
                  🌐 Puente RTSP {settings.go2rtcBaseUrl ? '✅' : ''}
                </button>
                <button
                  type="button"
                  onClick={openNewSubscriberModal}
                  className="rounded-xl bg-emerald-600 hover:bg-emerald-500 px-4 py-2 text-xs font-extrabold text-white shadow"
                >
                  + Nuevo Abonado / URL
                </button>
              </>
            )}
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

      {saveToast && (
        <div className="mx-auto max-w-7xl px-4 pt-3">
          <div className="rounded-xl border border-emerald-500/40 bg-emerald-950/70 px-4 py-2.5 text-sm font-semibold text-emerald-200">
            {saveToast}
          </div>
        </div>
      )}

      <main className="mx-auto max-w-7xl px-4 py-6 space-y-6">
        {/* Buscador gigante para monitoras */}
        <section className="rounded-2xl border-2 border-sky-600/50 bg-slate-900 p-5 shadow-xl">
          <form onSubmit={handleSearchEnter} className="flex flex-col md:flex-row gap-3">
            <div className="relative flex-1">
              <span className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-2xl">🔎</span>
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Digita el N° de Abonado (ej: C801) o nombre del jardín y presiona Enter..."
                className="w-full rounded-xl border-2 border-slate-700 bg-slate-950 pl-12 pr-4 py-4 text-lg font-semibold text-white placeholder:text-slate-500 focus:border-sky-500 focus:outline-none"
                autoFocus
              />
            </div>
            <button
              type="submit"
              className="rounded-xl bg-sky-600 hover:bg-sky-500 px-7 py-4 text-base font-extrabold text-white shadow-lg whitespace-nowrap"
            >
              Abrir Cámaras ↵
            </button>
          </form>

          <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => setFilterMode('all')}
                className={`rounded-lg px-3 py-1.5 text-xs font-bold ${
                  filterMode === 'all' ? 'bg-sky-600 text-white' : 'bg-slate-800 text-slate-300 hover:bg-slate-700'
                }`}
              >
                Todos ({mergedSubscribers.length})
              </button>
              <button
                type="button"
                onClick={() => setFilterMode('configured')}
                className={`rounded-lg px-3 py-1.5 text-xs font-bold ${
                  filterMode === 'configured'
                    ? 'bg-emerald-600 text-white'
                    : 'bg-slate-800 text-slate-300 hover:bg-slate-700'
                }`}
              >
                🟢 Con Cámaras Listas ({configuredCount})
              </button>
              <button
                type="button"
                onClick={() => setFilterMode('zona_roja')}
                className={`rounded-lg px-3 py-1.5 text-xs font-bold ${
                  filterMode === 'zona_roja'
                    ? 'bg-rose-600 text-white'
                    : 'bg-slate-800 text-slate-300 hover:bg-slate-700'
                }`}
              >
                🔴 31 Prioritarios Integra
              </button>
            </div>
            <div className="text-xs text-slate-400">
              Tip: Al llegar una alarma en Scorpion, escribe el abonado aquí y aprieta <strong>Enter</strong>.
            </div>
          </div>
        </section>

        {/* Visor Dual de 2 Cámaras del Abonado Seleccionado */}
        {selectedSubscriber && (
          <section className="rounded-2xl border-2 border-emerald-500/40 bg-slate-900/90 p-5 shadow-2xl space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-800 pb-4">
              <div className="flex flex-wrap items-center gap-3">
                <span className="rounded-xl bg-sky-600 px-4 py-2 text-xl font-black tracking-wider text-white shadow">
                  {selectedSubscriber.abonado || 'SIN ABONADO'}
                </span>
                <div>
                  <h2 className="text-xl font-extrabold text-white">{selectedSubscriber.nombre}</h2>
                  <p className="text-sm text-slate-300">
                    {selectedSubscriber.comuna} · {selectedSubscriber.direccion}
                    {selectedSubscriber.telefonoContacto ? ` · Tel: ${selectedSubscriber.telefonoContacto}` : ''}
                  </p>
                </div>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => setReloadToken((n) => n + 1)}
                  className="rounded-xl bg-slate-800 hover:bg-slate-700 px-4 py-2.5 text-sm font-bold text-white"
                >
                  🔄 Recargar Ambas
                </button>
                {isAdmin && (
                  <button
                    type="button"
                    onClick={() => openEditModal(selectedSubscriber)}
                    className="rounded-xl bg-sky-600 hover:bg-sky-500 px-4 py-2.5 text-sm font-bold text-white"
                  >
                    ✏️ Ingresar / Editar URLs
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setSelectedId('')}
                  className="rounded-xl bg-slate-800 hover:bg-rose-700 px-3.5 py-2.5 text-sm font-bold text-slate-200"
                >
                  ✕ Cerrar
                </button>
              </div>
            </div>

            {(() => {
              const hasCam1 = Boolean((selectedSubscriber.cam1.url || selectedSubscriber.cam1.rtspUrl || '').trim())
              const hasCam2 = Boolean((selectedSubscriber.cam2.url || selectedSubscriber.cam2.rtspUrl || '').trim())
              const effectiveView: 'cam1' | 'cam2' | 'both' = !hasCam2
                ? 'cam1'
                : !hasCam1
                ? 'cam2'
                : activeCamView

              return (
                <>
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        onClick={() => setActiveCamView('cam1')}
                        className={`rounded-xl px-4 py-2 text-sm font-extrabold transition ${
                          effectiveView === 'cam1'
                            ? 'bg-emerald-600 text-white shadow'
                            : 'bg-slate-800 text-slate-300 hover:bg-slate-700'
                        }`}
                      >
                        📹 Cámara 1 {selectedSubscriber.cam1.label ? `· ${selectedSubscriber.cam1.label}` : ''}
                      </button>
                      {hasCam2 && (
                        <>
                          <button
                            type="button"
                            onClick={() => setActiveCamView('cam2')}
                            className={`rounded-xl px-4 py-2 text-sm font-extrabold transition ${
                              effectiveView === 'cam2'
                                ? 'bg-emerald-600 text-white shadow'
                                : 'bg-slate-800 text-slate-300 hover:bg-slate-700'
                            }`}
                          >
                            📹 Cámara 2 {selectedSubscriber.cam2.label ? `· ${selectedSubscriber.cam2.label}` : ''}
                          </button>
                          <button
                            type="button"
                            onClick={() => setActiveCamView('both')}
                            className={`rounded-xl px-4 py-2 text-sm font-bold transition ${
                              effectiveView === 'both'
                                ? 'bg-sky-600 text-white shadow'
                                : 'bg-slate-800 text-slate-300 hover:bg-slate-700'
                            }`}
                          >
                            ⊞ Ver Ambas (1 + 2)
                          </button>
                        </>
                      )}
                    </div>
                    {!hasCam2 && (
                      <span className="text-xs text-slate-400">
                        Solo Cámara 1 configurada {isAdmin ? '· (Puedes agregar Cámara 2 en "Ingresar / Editar URLs")' : ''}
                      </span>
                    )}
                  </div>

                  <div className={effectiveView === 'both' ? 'grid grid-cols-1 lg:grid-cols-2 gap-5' : 'max-w-4xl mx-auto'}>
                    {(effectiveView === 'cam1' || effectiveView === 'both') && (
                      <CameraViewerCard
                        slotNumber={1}
                        slot={selectedSubscriber.cam1}
                        abonado={selectedSubscriber.abonado || selectedSubscriber.id}
                        go2rtcBaseUrl={settings.go2rtcBaseUrl}
                        reloadToken={reloadToken}
                        canEdit={isAdmin}
                        onEdit={() => openEditModal(selectedSubscriber)}
                      />
                    )}
                    {hasCam2 && (effectiveView === 'cam2' || effectiveView === 'both') && (
                      <CameraViewerCard
                        slotNumber={2}
                        slot={selectedSubscriber.cam2}
                        abonado={selectedSubscriber.abonado || selectedSubscriber.id}
                        go2rtcBaseUrl={settings.go2rtcBaseUrl}
                        reloadToken={reloadToken}
                        canEdit={isAdmin}
                        onEdit={() => openEditModal(selectedSubscriber)}
                      />
                    )}
                  </div>
                </>
              )
            })()}

            {selectedSubscriber.notas && (
              <div className="rounded-xl bg-slate-950 border border-slate-800 px-4 py-2.5 text-xs text-slate-300">
                <strong className="text-sky-400">Notas técnicas del recinto:</strong> {selectedSubscriber.notas}
              </div>
            )}
          </section>
        )}

        {/* Listado rápido de abonados para clic directo */}
        <section className="rounded-2xl border border-slate-800 bg-slate-900 overflow-hidden">
          <div className="flex items-center justify-between px-5 py-3.5 border-b border-slate-800 bg-slate-900">
            <h3 className="text-sm font-extrabold uppercase tracking-wider text-slate-300">
              Directorio de Abonados y Cámaras ({filteredList.length})
            </h3>
            <span className="text-xs text-slate-400">Haz clic en cualquier fila para abrir sus 2 cámaras</span>
          </div>
          <div className="divide-y divide-slate-800 max-h-[520px] overflow-y-auto">
            {filteredList.slice(0, 60).map((s) => {
              const c1Ok = Boolean(s.cam1.url || s.cam1.rtspUrl)
              const c2Ok = Boolean(s.cam2.url || s.cam2.rtspUrl)
              const count = (c1Ok ? 1 : 0) + (c2Ok ? 1 : 0)
              const isSel = selectedId === s.id
              return (
                <div
                  key={s.id}
                  onClick={() => setSelectedId(s.id)}
                  className={`flex flex-wrap items-center justify-between gap-3 px-5 py-3.5 cursor-pointer transition ${
                    isSel ? 'bg-sky-950/60 border-l-4 border-sky-500' : 'hover:bg-slate-800/70'
                  }`}
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <span
                      className={`shrink-0 rounded-lg px-2.5 py-1 text-sm font-black font-mono ${
                        s.abonado ? 'bg-sky-600/20 text-sky-300 border border-sky-500/40' : 'bg-slate-800 text-slate-500'
                      }`}
                    >
                      {s.abonado || 'S/N'}
                    </span>
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <span className="font-bold text-white truncate">{s.nombre}</span>
                        {s.prioridad === 'zona_roja' && (
                          <span className="rounded bg-rose-600/25 border border-rose-500/40 px-1.5 py-0.5 text-[10px] font-bold text-rose-300">
                            PRIORITARIO
                          </span>
                        )}
                      </div>
                      <div className="text-xs text-slate-400 truncate">
                        {s.comuna} · {s.direccion}
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center gap-2">
                    <span
                      className={`rounded-full px-3 py-1 text-xs font-bold ${
                        count === 2
                          ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/40'
                          : count === 1
                            ? 'bg-amber-500/20 text-amber-300 border border-amber-500/40'
                            : 'bg-slate-800 text-slate-400'
                      }`}
                    >
                      {count === 2 ? '🟢 2 Cámaras Listas' : count === 1 ? '🟡 1 Cámara' : '⚪ Sin URL'}
                    </span>
                    {isAdmin && (
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation()
                          openEditModal(s)
                        }}
                        className="rounded-lg bg-slate-800 hover:bg-sky-600 px-3 py-1.5 text-xs font-bold text-white"
                      >
                        ⚙️ URLs
                      </button>
                    )}
                  </div>
                </div>
              )
            })}
            {filteredList.length === 0 && (
              <div className="p-8 text-center text-slate-400">
                No se encontraron abonados con "{searchQuery}". Puedes crear uno nuevo con el botón{' '}
                <strong>+ Nuevo Abonado / URL</strong>.
              </div>
            )}
          </div>
        </section>
      </main>

      {/* Modal para Ingresar / Editar URLs de Cámaras */}
      {isAdmin && editingRecord && (
        <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4 overflow-y-auto">
          <form
            onSubmit={handleSaveRecord}
            className="w-full max-w-3xl rounded-2xl border border-slate-700 bg-slate-900 shadow-2xl overflow-hidden my-6"
          >
            <div className="flex items-center justify-between bg-slate-800 px-6 py-4 border-b border-slate-700">
              <div>
                <h2 className="text-lg font-extrabold text-white">
                  {isNewRecord ? '+ Nuevo Abonado de Video Verificación' : `Configurar Cámaras — ${editingRecord.nombre}`}
                </h2>
                <p className="text-xs text-slate-400">
                  Ingresa las URLs web, Snapshot, RTSP o Cloud ID EZCloud de cada cámara (Uniview IPC2122SR3-PF40-B)
                </p>
              </div>
              <button
                type="button"
                onClick={() => setEditingRecord(null)}
                className="rounded-lg bg-slate-700 hover:bg-slate-600 px-3 py-1.5 text-sm font-bold text-white"
              >
                ✕
              </button>
            </div>

            <div className="p-6 space-y-5 max-h-[75vh] overflow-y-auto">
              {/* Datos del Abonado */}
              <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-bold text-slate-300 mb-1">N° Abonado (Scorpion) *</label>
                  <input
                    type="text"
                    value={editingRecord.abonado}
                    onChange={(e) => setEditingRecord({ ...editingRecord, abonado: e.target.value })}
                    placeholder="Ej: C801"
                    className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-sm font-mono font-bold text-white"
                  />
                </div>
                <div className="md:col-span-2">
                  <label className="block text-xs font-bold text-slate-300 mb-1">Nombre del Jardín / Cliente *</label>
                  <input
                    type="text"
                    value={editingRecord.nombre}
                    onChange={(e) => setEditingRecord({ ...editingRecord, nombre: e.target.value })}
                    placeholder="Ej: Jardín Infantil El Carrusel"
                    className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-300 mb-1">Comuna</label>
                  <input
                    type="text"
                    value={editingRecord.comuna}
                    onChange={(e) => setEditingRecord({ ...editingRecord, comuna: e.target.value })}
                    className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white"
                  />
                </div>
                <div className="md:col-span-2">
                  <label className="block text-xs font-bold text-slate-300 mb-1">Dirección</label>
                  <input
                    type="text"
                    value={editingRecord.direccion}
                    onChange={(e) => setEditingRecord({ ...editingRecord, direccion: e.target.value })}
                    className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white"
                  />
                </div>
              </div>

              {/* Bloque Cámara 1 y Cámara 2 */}
              {([1, 2] as const).map((num) => {
                const key = num === 1 ? 'cam1' : 'cam2'
                const slot = editingRecord[key]
                const ipVal = num === 1 ? univiewIp1 : univiewIp2
                const setIpVal = num === 1 ? setUniviewIp1 : setUniviewIp2
                const updateSlot = (patch: Partial<CameraSlotConfig>) =>
                  setEditingRecord({ ...editingRecord, [key]: { ...slot, ...patch } })

                return (
                  <div key={num} className="rounded-xl border border-slate-700 bg-slate-950/70 p-4 space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="text-sm font-extrabold text-sky-400">📷 CÁMARA {num}</span>
                      <input
                        type="text"
                        value={slot.label}
                        onChange={(e) => updateSlot({ label: e.target.value })}
                        placeholder="Ubicación (ej: Acceso Principal)"
                        className="rounded-lg border border-slate-700 bg-slate-900 px-3 py-1 text-xs text-white w-56"
                      />
                    </div>

                    <div>
                      <label className="block text-xs font-bold text-slate-300 mb-1">
                        URL Web / Visor en Vivo (HTTPS, go2rtc, MJPEG, Snapshot o RTSP)
                      </label>
                      <input
                        type="text"
                        value={slot.url}
                        onChange={(e) => updateSlot({ url: e.target.value })}
                        placeholder="https://... o http://IP/cgi-bin/snapshot.cgi?... o rtsp://..."
                        className="w-full rounded-xl border border-slate-700 bg-slate-900 px-3 py-2 text-xs font-mono text-white"
                      />
                    </div>

                    {/* Asistente rápido Uniview IPC2122SR3-PF40-B */}
                    <div className="rounded-lg border border-slate-800 bg-slate-900/90 p-3 space-y-2">
                      <div className="text-[11px] font-bold text-slate-400">
                        ⚡ Asistente Rápido Uniview (IPC2122SR3-PF40-B) — arma la URL automáticamente:
                      </div>
                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                        <input
                          type="text"
                          value={ipVal}
                          onChange={(e) => setIpVal(e.target.value)}
                          placeholder="IP o DDNS (ej: 190.x.x.x)"
                          className="rounded-lg border border-slate-700 bg-slate-950 px-2.5 py-1.5 text-xs font-mono text-white"
                        />
                        <input
                          type="text"
                          value={slot.usuario}
                          onChange={(e) => updateSlot({ usuario: e.target.value })}
                          placeholder="Usuario (admin)"
                          className="rounded-lg border border-slate-700 bg-slate-950 px-2.5 py-1.5 text-xs text-white"
                        />
                        <input
                          type="text"
                          value={slot.clave}
                          onChange={(e) => updateSlot({ clave: e.target.value })}
                          placeholder="Contraseña cámara"
                          className="rounded-lg border border-slate-700 bg-slate-950 px-2.5 py-1.5 text-xs text-white"
                        />
                      </div>
                      <div className="flex flex-wrap gap-2">
                        <button
                          type="button"
                          onClick={() => {
                            const r = buildUniviewRtsp(ipVal, slot.usuario, slot.clave, true)
                            if (r) updateSlot({ rtspUrl: r, url: slot.url || r })
                          }}
                          className="rounded-lg bg-slate-800 hover:bg-sky-700 px-3 py-1 text-[11px] font-bold text-sky-300"
                        >
                          Armar RTSP Sub-Stream (:554/media/video2)
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            const clean = ipVal.trim().replace(/^https?:\/\//i, '').replace(/\/.*$/, '')
                            if (!clean) return
                            const snap = `http://${clean}/cgi-bin/snapshot.cgi?loginuse=${encodeURIComponent(
                              slot.usuario || 'admin'
                            )}&loginpas=${encodeURIComponent(slot.clave || '')}`
                            updateSlot({ url: snap, tipo: 'snapshot' })
                          }}
                          className="rounded-lg bg-slate-800 hover:bg-emerald-700 px-3 py-1 text-[11px] font-bold text-emerald-300"
                        >
                          Armar Snapshot JPEG Directo
                        </button>
                      </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                      <div>
                        <label className="block text-[11px] font-bold text-slate-400 mb-1">URL RTSP (respaldo)</label>
                        <input
                          type="text"
                          value={slot.rtspUrl}
                          onChange={(e) => updateSlot({ rtspUrl: e.target.value })}
                          placeholder="rtsp://admin:clave@IP:554/media/video2"
                          className="w-full rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-1.5 text-xs font-mono text-white"
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] font-bold text-slate-400 mb-1">
                          Cloud ID / Serie EZCloud (P2P)
                        </label>
                        <input
                          type="text"
                          value={slot.cloudId}
                          onChange={(e) => updateSlot({ cloudId: e.target.value })}
                          placeholder="Código QR / Serie Uniview"
                          className="w-full rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-1.5 text-xs font-mono text-white"
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] font-bold text-slate-400 mb-1">Modo de Reproducción</label>
                        <select
                          value={slot.tipo}
                          onChange={(e) => updateSlot({ tipo: e.target.value as CameraStreamType })}
                          className="w-full rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-1.5 text-xs text-white"
                        >
                          <option value="auto">Automático (Recomendado)</option>
                          <option value="iframe">Visor Web / WebRTC / iframe</option>
                          <option value="snapshot">Snapshot JPEG (Auto-refresco)</option>
                          <option value="mjpeg">Stream MJPEG</option>
                          <option value="hls">Video HLS (.m3u8)</option>
                          <option value="rtsp">RTSP Directo</option>
                        </select>
                      </div>
                    </div>
                  </div>
                )
              })}

              <div>
                <label className="block text-xs font-bold text-slate-300 mb-1">Notas técnicas (router, PoE, etc.)</label>
                <input
                  type="text"
                  value={editingRecord.notas}
                  onChange={(e) => setEditingRecord({ ...editingRecord, notas: e.target.value })}
                  placeholder="Ej: Inyector PoE en dirección, router Movistar CGNAT..."
                  className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white"
                />
              </div>
            </div>

            <div className="flex items-center justify-end gap-2 bg-slate-800 px-6 py-4 border-t border-slate-700">
              <button
                type="button"
                onClick={() => setEditingRecord(null)}
                className="rounded-xl bg-slate-700 hover:bg-slate-600 px-4 py-2.5 text-sm font-bold text-white"
              >
                Cancelar
              </button>
              <button
                type="submit"
                disabled={saving}
                className="rounded-xl bg-emerald-600 hover:bg-emerald-500 px-6 py-2.5 text-sm font-extrabold text-white shadow"
              >
                {saving ? 'Guardando...' : '💾 Guardar Cámaras'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Modal de Servidor Puente go2rtc */}
      {isAdmin && showBridgeModal && (
        <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="w-full max-w-lg rounded-2xl border border-slate-700 bg-slate-900 p-6 shadow-2xl space-y-4">
            <h3 className="text-lg font-extrabold text-white">🌐 Servidor Puente RTSP → WebRTC (go2rtc)</h3>
            <p className="text-xs text-slate-300 leading-relaxed">
              Si instalas <strong>go2rtc</strong> (gratuito) en tu servidor o PC de central, ingresa aquí su URL base
              (ej: <code className="text-sky-300">https://video.gamasecurity.cl</code>). Así todas las cámaras que solo
              tengan <code className="text-amber-300">rtsp://</code> se reproducirán en vivo directamente dentro de
              Chrome.
            </p>
            <input
              type="text"
              value={bridgeDraft}
              onChange={(e) => setBridgeDraft(e.target.value)}
              placeholder="Ej: https://video.gamasecurity.cl (o déjalo vacío)"
              className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2.5 text-sm font-mono text-white"
            />
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setShowBridgeModal(false)}
                className="rounded-xl bg-slate-700 px-4 py-2 text-xs font-bold text-white"
              >
                Cancelar
              </button>
              <button
                type="button"
                onClick={async () => {
                  await persistSettings({ ...settings, go2rtcBaseUrl: bridgeDraft.trim() }, 'Servidor puente actualizado')
                  setShowBridgeModal(false)
                }}
                className="rounded-xl bg-sky-600 hover:bg-sky-500 px-5 py-2 text-xs font-extrabold text-white"
              >
                Guardar Puente
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
