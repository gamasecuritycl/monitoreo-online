'use client'

import React, { useCallback, useEffect, useState } from 'react'
import { CheckCircle2, Pause, Play, RefreshCw, Signal } from 'lucide-react'

interface LiveSignalRow {
  id: number
  fecha_hora: string
  cuenta: string
  evento: string
  nombre_abonado: string
  zona: string
  usuario: string
}

interface LiveSignalsMonitorProps {
  cuenta: string
  confirmed: boolean
  onConfirm: (ok: boolean) => void
}

function formatChileTime(iso: string): string {
  try {
    const d = new Date(iso)
    return d.toLocaleString('es-CL', {
      timeZone: 'America/Santiago',
      day: '2-digit',
      month: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
      hour12: false,
    })
  } catch {
    return iso
  }
}

function getEventStyle(evento: string): { bg: string; color: string; border: string } {
  const e = (evento || '').toUpperCase()
  if (e.includes('ALARMA') || e.includes('ROBO') || e.includes('PANICO') || e.includes('SABOTAJE')) {
    return { bg: '#fef2f2', color: '#991b1b', border: '#fecaca' }
  }
  if (e.includes('FALLA') || e.includes('BATERIA') || e.includes('ERRONEO')) {
    return { bg: '#fffbeb', color: '#92400e', border: '#fde68a' }
  }
  if (e.includes('APERTURA') || e.includes('CIERRE')) {
    return { bg: '#eff6ff', color: '#1e40af', border: '#bfdbfe' }
  }
  if (e.includes('RESTABLEC') || e.includes('AUTOTEST') || e.includes('TEST')) {
    return { bg: '#ecfdf5', color: '#065f46', border: '#a7f3d0' }
  }
  return { bg: '#f8fafc', color: '#334155', border: '#e2e8f0' }
}

export default function LiveSignalsMonitor({
  cuenta,
  confirmed,
  onConfirm,
}: LiveSignalsMonitorProps) {
  const cleanCuenta = (cuenta || '').trim().toUpperCase()
  const [liveActive, setLiveActive] = useState(true)
  const [loading, setLoading] = useState(false)
  const [centralOnline, setCentralOnline] = useState<boolean | null>(null)
  const [lastUpdated, setLastUpdated] = useState<string>('')
  const [events, setEvents] = useState<LiveSignalRow[]>([])
  const [error, setError] = useState<string | null>(null)

  const fetchSignals = useCallback(async () => {
    if (!cleanCuenta || cleanCuenta.length < 2) {
      setEvents([])
      return
    }
    setLoading(true)
    setError(null)
    try {
      const res = await fetch(
        `/api/integra-santiago/live-signals?cuenta=${encodeURIComponent(cleanCuenta)}`,
        { cache: 'no-store' }
      )
      const data = await res.json()
      if (!res.ok || !data.ok) {
        setError(data.error || 'No se pudo consultar Monitoreo Online')
      } else {
        setCentralOnline(Boolean(data.centralOnline))
        setEvents(Array.isArray(data.events) ? data.events : [])
        setLastUpdated(
          new Date().toLocaleTimeString('es-CL', {
            hour: '2-digit',
            minute: '2-digit',
            second: '2-digit',
            hour12: false,
          })
        )
      }
    } catch {
      setError('Sin conexión para consultar señales')
    } finally {
      setLoading(false)
    }
  }, [cleanCuenta])

  useEffect(() => {
    if (!cleanCuenta || cleanCuenta.length < 2) return
    void fetchSignals()
    if (!liveActive) return
    const interval = setInterval(() => {
      void fetchSignals()
    }, 5000)
    return () => clearInterval(interval)
  }, [cleanCuenta, liveActive, fetchSignals])

  if (!cleanCuenta || cleanCuenta.length < 2) {
    return (
      <div
        style={{
          marginTop: '10px',
          padding: '10px 12px',
          borderRadius: '10px',
          background: '#ffffff',
          border: '1px dashed #94a3b8',
          fontSize: '12.5px',
          color: '#475569',
        }}
      >
        Ingresa el <strong>N° de Abonado</strong> arriba (ej. <code>C803</code>) para ver las señales llegando en vivo desde <strong>Monitoreo Online</strong> sin tener que llamar a Central.
      </div>
    )
  }

  const latestEv = events[0]
  const latestDiffMin = latestEv
    ? Math.round((Date.now() - new Date(latestEv.fecha_hora).getTime()) / 60000)
    : null
  const hasFreshSignal = latestDiffMin !== null && latestDiffMin <= 20

  return (
    <div
      style={{
        marginTop: '10px',
        padding: '12px',
        borderRadius: '10px',
        background: '#ffffff',
        border: '1px solid #bae6fd',
        display: 'flex',
        flexDirection: 'column',
        gap: '10px',
      }}
    >
      <div
        style={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          gap: '8px',
          flexWrap: 'wrap',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
          <span
            style={{
              fontFamily: 'monospace',
              fontWeight: 900,
              fontSize: '13.5px',
              background: '#0b2545',
              color: '#ffffff',
              padding: '3px 9px',
              borderRadius: '6px',
            }}
          >
            Abonado {cleanCuenta}
          </span>
          {centralOnline !== null && (
            <span
              style={{
                fontSize: '11.5px',
                fontWeight: 800,
                padding: '3px 8px',
                borderRadius: '999px',
                background: centralOnline ? '#dcfce7' : '#fef3c7',
                color: centralOnline ? '#166534' : '#92400e',
              }}
            >
              {centralOnline ? '● Central Scorpion EN LÍNEA' : '● Central sin latido reciente'}
            </span>
          )}
          {lastUpdated && (
            <span style={{ fontSize: '11px', color: '#64748b' }}>Act. {lastUpdated}</span>
          )}
        </div>

        <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap' }}>
          <button
            type="button"
            onClick={() => setLiveActive((v) => !v)}
            className="is-btn is-btn-light"
            style={{ minHeight: '34px', padding: '5px 10px', fontSize: '12px' }}
          >
            {liveActive ? <Pause size={14} /> : <Play size={14} />}
            {liveActive ? 'En vivo (5s)' : 'Reanudar'}
          </button>
          <button
            type="button"
            onClick={() => void fetchSignals()}
            className="is-btn is-btn-blue"
            style={{ minHeight: '34px', padding: '5px 10px', fontSize: '12px' }}
          >
            <RefreshCw size={14} className={loading ? 'animate-spin' : ''} />
            Actualizar
          </button>
        </div>
      </div>

      {hasFreshSignal && !confirmed && (
        <div
          style={{
            padding: '8px 12px',
            borderRadius: '8px',
            background: '#ecfdf5',
            border: '1px solid #6ee7b7',
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            gap: '8px',
            flexWrap: 'wrap',
            fontSize: '12.5px',
            color: '#065f46',
          }}
        >
          <span>
            <Signal size={14} style={{ display: 'inline', marginRight: '5px' }} />
            <strong>¡Señal recibida en vivo!</strong> Último evento:{' '}
            <strong>{latestEv.evento}</strong> ({latestDiffMin === 0 ? 'hace segundos' : `hace ${latestDiffMin} min`})
          </span>
          <button
            type="button"
            onClick={() => onConfirm(true)}
            style={{
              background: '#059669',
              color: '#ffffff',
              border: 'none',
              borderRadius: '8px',
              padding: '6px 12px',
              fontSize: '12px',
              fontWeight: 800,
              cursor: 'pointer',
              display: 'inline-flex',
              alignItems: 'center',
              gap: '5px',
            }}
          >
            <CheckCircle2 size={14} /> Confirmar Señales OK
          </button>
        </div>
      )}

      {error && (
        <div style={{ fontSize: '12px', color: '#b91c1c', fontWeight: 700 }}>{error}</div>
      )}

      {events.length === 0 ? (
        <div style={{ fontSize: '12.5px', color: '#64748b', padding: '8px 4px' }}>
          Aún no se registran señales en Monitoreo Online para el abonado <strong>{cleanCuenta}</strong>. Envía una apertura, cierre o prueba de zona y aparecerá aquí en 5–10 segundos.
        </div>
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '5px', maxHeight: '220px', overflowY: 'auto' }}>
          {events.map((ev) => {
            const st = getEventStyle(ev.evento)
            return (
              <div
                key={ev.id}
                style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  gap: '8px',
                  flexWrap: 'wrap',
                  padding: '6px 9px',
                  borderRadius: '8px',
                  background: st.bg,
                  border: `1px solid ${st.border}`,
                  fontSize: '12px',
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                  <span style={{ fontFamily: 'monospace', fontWeight: 700, color: '#334155' }}>
                    {formatChileTime(ev.fecha_hora)}
                  </span>
                  <span style={{ fontWeight: 800, color: st.color }}>{ev.evento}</span>
                </div>
                <div style={{ fontSize: '11.5px', color: '#475569', fontFamily: 'monospace' }}>
                  {ev.zona && ev.zona !== '----' ? `Zona: ${ev.zona} ` : ''}
                  {ev.usuario && ev.usuario !== '----' ? `· Usu: ${ev.usuario}` : ''}
                </div>
              </div>
            )
          })}
        </div>
      )}
    </div>
  )
}
