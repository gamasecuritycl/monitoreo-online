'use client'

import React, { useEffect, useMemo, useState } from 'react'
import {
  AlertTriangle,
  Building2,
  Camera,
  CheckCircle2,
  ClipboardCheck,
  Copy,
  Download,
  Edit3,
  ExternalLink,
  FileSpreadsheet,
  FileText,
  Lock,
  LogOut,
  MapPin,
  Package,
  Plus,
  Printer,
  Shield,
  Signal,
  Sparkles,
  Trash2,
  UserCheck,
  X,
} from 'lucide-react'
import {
  INITIAL_PROVIDENCIA_CENTERS,
  TABLA_B_UF_CATALOG,
  type Enlace4GMode,
  type ProvidenciaCategory,
  type ProvidenciaCenter,
  type ProvidenciaStatus,
  type RiscoLockState,
  type ZoneHealth,
} from '@/lib/cds-providencia/providenciaData'
import {
  loadCloudProvidenciaState,
  saveCloudProvidenciaCenters,
} from '@/lib/cds-providencia/providenciaSync'
import { saveCloudPreconfiguredKits } from '@/lib/integra-santiago/supabaseSync'
import {
  formatSimValue,
  lookupSimEntry,
  normalizeDigits,
  searchSimCatalog,
} from '@/lib/integra-santiago/simCatalog'
import type { PreconfiguredKit, SimType } from '@/lib/integra-santiago/types'
import SignaturePad from '@/components/integra-santiago/SignaturePad'
import LiveSignalsMonitor from '@/components/integra-santiago/LiveSignalsMonitor'
import '@/components/integra-santiago/integraSantiago.css'

const STORAGE_CDSP_KEY = 'gama_cds_providencia_centers_v1'
const AUTH_SESSION_KEY = 'gama_integra_santiago_role_v1'
const CUADRILLA_SESSION_KEY = 'gama_integra_santiago_cuadrilla_v1'
const ADMIN_PASSCODE = process.env.NEXT_PUBLIC_INTEGRA_ADMIN_PASS || 'GamaAdmin2027'
const CUADRILLA_PRESETS = [
  'Cuadrilla 1 — Tomás / Andrés (Gama)',
  'Cuadrilla 2 — Sebastián Torres',
  'Cuadrilla 3 — Apoyo Terreno',
]

function compressImageFile(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => {
      const img = new Image()
      img.onload = () => {
        const maxW = 900
        const scale = Math.min(1, maxW / img.width)
        const canvas = document.createElement('canvas')
        canvas.width = Math.round(img.width * scale)
        canvas.height = Math.round(img.height * scale)
        const ctx = canvas.getContext('2d')
        if (!ctx) {
          resolve(String(reader.result || ''))
          return
        }
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height)
        resolve(canvas.toDataURL('image/jpeg', 0.72))
      }
      img.onerror = reject
      img.src = String(reader.result || '')
    }
    reader.onerror = reject
    reader.readAsDataURL(file)
  })
}

function calcCenterUfTotals(center: ProvidenciaCenter): { ufNeto: number; ufIva: number } {
  let ufNeto = 0
  let ufIva = 0
  for (const line of center.cotizacionTablaB || []) {
    const cat = TABLA_B_UF_CATALOG.find((c) => c.item === line.item)
    if (cat && line.cantidad > 0) {
      ufNeto += cat.ufNeto * line.cantidad
      ufIva += cat.ufIvaIncl * line.cantidad
    }
  }
  return { ufNeto, ufIva }
}

export default function CdsProvidenciaHub() {
  const [userRole, setUserRole] = useState<'admin' | 'cuadrilla' | 'central' | null>(null)
  const [loggedCuadrilla, setLoggedCuadrilla] = useState('')
  const [cuadrillaSelection, setCuadrillaSelection] = useState(CUADRILLA_PRESETS[0])
  const [customCuadrillaInput, setCustomCuadrillaInput] = useState('')
  const [authReady, setAuthReady] = useState(false)
  const [adminInput, setAdminInput] = useState('')
  const [authError, setAuthError] = useState('')

  const [activeTab, setActiveTab] = useState<'centros' | 'central' | 'kits' | 'tablab'>('centros')
  const [centers, setCenters] = useState<ProvidenciaCenter[]>(INITIAL_PROVIDENCIA_CENTERS)
  const [preconfiguredKits, setPreconfiguredKits] = useState<PreconfiguredKit[]>([])
  const [cloudOnline, setCloudOnline] = useState(false)
  const [syncingCloud, setSyncingCloud] = useState(false)
  const [toast, setToast] = useState<string | null>(null)

  // Filters
  const [search, setSearch] = useState('')
  const [catFilter, setCatFilter] = useState<'TODAS' | ProvidenciaCategory>('TODAS')
  const [statusFilter, setStatusFilter] = useState<'TODOS' | ProvidenciaStatus>('TODOS')
  const [centralSearch, setCentralSearch] = useState('')
  const [centralFilter, setCentralFilter] = useState<'pendientes' | 'ingresados' | 'todos'>('pendientes')

  // Taller Kits shared pool state (30 per page)
  const [kitsSearch, setKitsSearch] = useState('')
  const [kitsStatusFilter, setKitsStatusFilter] = useState<'todos' | 'disponibles' | 'vinculados' | 'incompletos'>('todos')
  const [kitsSort, setKitsSort] = useState<'recientes' | 'asc' | 'desc'>('recientes')
  const [kitsPage, setKitsPage] = useState(1)
  const [newKitForm, setNewKitForm] = useState<{
    abonado: string
    simTipo: SimType
    simIccid: string
    panelMac: string
    notas: string
  }>({ abonado: '', simTipo: 'propia_1100', simIccid: '', panelMac: '', notas: '' })

  // Modal state
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [drawerTab, setDrawerTab] = useState<'ficha' | 'tablab'>('ficha')
  const [draftCenter, setDraftCenter] = useState<ProvidenciaCenter | null>(null)
  const [newQuoteItem, setNewQuoteItem] = useState<number>(4)
  const [newQuoteQty, setNewQuoteQty] = useState<number>(1)
  const [newQuoteReason, setNewQuoteReason] = useState<string>('')

  const showToast = (msg: string) => {
    setToast(msg)
    setTimeout(() => setToast(null), 3400)
  }

  const syncFromCloud = async (silent = false) => {
    setSyncingCloud(true)
    const res = await loadCloudProvidenciaState()
    setCloudOnline(res.online)
    if (res.online) {
      setCenters(res.centers)
      setPreconfiguredKits(res.preconfiguredKits)
      try {
        localStorage.setItem(STORAGE_CDSP_KEY, JSON.stringify(res.centers))
      } catch {
        // ignore quota
      }
      if (!silent) showToast('Sincronizado con la nube (Supabase).')
    } else if (!silent) {
      showToast('Modo local activo — sin conexión a nube.')
    }
    setSyncingCloud(false)
  }

  useEffect(() => {
    try {
      const savedRole = sessionStorage.getItem(AUTH_SESSION_KEY)
      const savedCrew =
        sessionStorage.getItem(CUADRILLA_SESSION_KEY) ||
        localStorage.getItem(CUADRILLA_SESSION_KEY) ||
        ''
      if (savedCrew) setLoggedCuadrilla(savedCrew)
      if (savedRole === 'admin' || savedRole === 'cuadrilla' || savedRole === 'central') {
        setUserRole(savedRole)
        if (savedRole === 'central') setActiveTab('central')
      }
      const localRaw = localStorage.getItem(STORAGE_CDSP_KEY)
      if (localRaw) {
        const parsed = JSON.parse(localRaw)
        if (Array.isArray(parsed) && parsed.length === 25) setCenters(parsed)
      }
    } catch {
      // ignore
    }
    setAuthReady(true)
    void syncFromCloud(true)
  }, [])

  const persistCenters = async (next: ProvidenciaCenter[]) => {
    setCenters(next)
    try {
      localStorage.setItem(STORAGE_CDSP_KEY, JSON.stringify(next))
    } catch {
      // ignore
    }
    const ok = await saveCloudProvidenciaCenters(next)
    setCloudOnline(ok)
  }

  const stats = useMemo(() => {
    const enlazados = centers.filter((c) => c.estado === 'enlazado_ok').length
    const levantamiento = centers.filter((c) => c.estado === 'en_levantamiento').length
    const bloqueados = centers.filter(
      (c) => c.estado === 'bloqueado_falla' || c.riscoEstadoBloqueo === 'bloqueado_overcom' || c.riscoEstadoBloqueo === 'requiere_reemplazo'
    ).length
    let totalUfNeto = 0
    let totalUfIva = 0
    let centrosConTablaB = 0
    for (const c of centers) {
      const t = calcCenterUfTotals(c)
      if (t.ufNeto > 0) {
        centrosConTablaB++
        totalUfNeto += t.ufNeto
        totalUfIva += t.ufIva
      }
    }
    return { enlazados, levantamiento, bloqueados, totalUfNeto, totalUfIva, centrosConTablaB }
  }, [centers])

  const filteredCenters = useMemo(() => {
    const q = search.trim().toLowerCase()
    return centers.filter((c) => {
      if (catFilter !== 'TODAS' && c.categoria !== catFilter) return false
      if (statusFilter !== 'TODOS' && c.estado !== statusFilter) return false
      if (!q) return true
      return (
        c.nombre.toLowerCase().includes(q) ||
        c.direccion.toLowerCase().includes(q) ||
        (c.numeroAbonado || '').toLowerCase().includes(q) ||
        String(c.numero).includes(q)
      )
    })
  }, [centers, search, catFilter, statusFilter])

  const handleGuestLogin = () => {
    const crew = cuadrillaSelection === '__OTRA__' ? customCuadrillaInput.trim() : cuadrillaSelection
    if (!crew) {
      setAuthError('Indica el nombre de tu cuadrilla.')
      return
    }
    sessionStorage.setItem(AUTH_SESSION_KEY, 'cuadrilla')
    sessionStorage.setItem(CUADRILLA_SESSION_KEY, crew)
    localStorage.setItem(CUADRILLA_SESSION_KEY, crew)
    setLoggedCuadrilla(crew)
    setUserRole('cuadrilla')
  }

  const handleCentralLogin = () => {
    sessionStorage.setItem(AUTH_SESSION_KEY, 'central')
    setUserRole('central')
    setActiveTab('central')
  }

  const handleAdminLogin = (e: React.FormEvent) => {
    e.preventDefault()
    if (adminInput.trim() === ADMIN_PASSCODE) {
      sessionStorage.setItem(AUTH_SESSION_KEY, 'admin')
      setUserRole('admin')
      setAuthError('')
    } else {
      setAuthError('Clave de administrador incorrecta.')
    }
  }

  const handleLogout = () => {
    sessionStorage.removeItem(AUTH_SESSION_KEY)
    setUserRole(null)
  }

  const openCenterModal = (c: ProvidenciaCenter) => {
    setSelectedId(c.id)
    setDrawerTab('ficha')
    setDraftCenter({
      ...c,
      acta: {
        ...c.acta,
        tecnicos: c.acta.tecnicos || loggedCuadrilla || c.cuadrillaAsignada,
      },
    })
  }

  const saveDraftCenter = async (markEnlazado = false) => {
    if (!draftCenter) return
    if (markEnlazado) {
      if (!draftCenter.numeroAbonado.trim()) {
        showToast('Falta ingresar el N° de Abonado Scorpion antes de marcar ENLAZADO OK.')
        return
      }
      if (!draftCenter.fotoFachadaDataUrl || !draftCenter.entreCalles.trim() || !draftCenter.descripcionInmueble.trim()) {
        showToast('Obligatorio para Tamara: sube Foto Fachada, Entre Calles y Descripción del Inmueble.')
        return
      }
    }
    const updated: ProvidenciaCenter = {
      ...draftCenter,
      estado: markEnlazado ? 'enlazado_ok' : draftCenter.estado === 'pendiente' ? 'en_levantamiento' : draftCenter.estado,
      cuadrillaAsignada: loggedCuadrilla || draftCenter.cuadrillaAsignada,
    }
    const next = centers.map((c) => (c.id === updated.id ? updated : c))
    await persistCenters(next)
    setDraftCenter(updated)
    if (markEnlazado) {
      setSelectedId(null)
      showToast(`✅ #${updated.numero} ${updated.nombre} marcado ENLAZADO 4G OK.`)
    } else {
      showToast(`Avance guardado en la nube para #${updated.numero} ${updated.nombre}.`)
    }
  }

  const printInformeOrActa = (c: ProvidenciaCenter, mode: 'acta' | 'informe_tabla_b') => {
    const totals = calcCenterUfTotals(c)
    const fallaZones = c.zonas.filter((z) => z.estado !== 'operativa')
    const quoteRowsHtml = (c.cotizacionTablaB || [])
      .map((line) => {
        const cat = TABLA_B_UF_CATALOG.find((x) => x.item === line.item)
        if (!cat) return ''
        return `<tr>
          <td>Ítem ${cat.item}</td>
          <td><strong>${cat.nombre}</strong><br/><span style="color:#475569;font-size:11px;">${line.motivo || ''}</span></td>
          <td style="text-align:center;">${line.cantidad}</td>
          <td style="text-align:right;">${cat.ufNeto.toFixed(2)} UF</td>
          <td style="text-align:right;">${(cat.ufNeto * line.cantidad).toFixed(2)} UF</td>
          <td style="text-align:right;"><strong>${(cat.ufIvaIncl * line.cantidad).toFixed(2)} UF</strong></td>
        </tr>`
      })
      .join('')

    const zonesHtml = c.zonas
      .map(
        (z) => `<tr>
        <td style="font-family:monospace;font-weight:700;">${z.zona}</td>
        <td>${z.sector ? `[${z.sector}] ` : ''}${z.descripcion}</td>
        <td><strong>${z.estado === 'operativa' ? 'OPERATIVA' : z.estado === 'falla' ? 'CON FALLA' : 'FALTANTE'}</strong> ${z.nota ? `— ${z.nota}` : ''}</td>
      </tr>`
      )
      .join('')

    const win = window.open('', '_blank', 'width=960,height=780')
    if (!win) return
    win.document.write(`<!doctype html><html><head><meta charset="utf-8"/>
      <title>${mode === 'acta' ? 'Acta de Habilitación Monitoreo 4G' : 'Informe Técnico Art. 3° N°5 (Tabla B UF)'} — ${c.nombre}</title>
      <style>
        body{font-family:Segoe UI,Arial,sans-serif;padding:24px;color:#0f172a;font-size:12.5px;line-height:1.45;}
        h1{font-size:17px;margin:0;color:#0b2545;}
        h2{font-size:13.5px;background:#0b2545;color:#fff;padding:6px 10px;border-radius:5px;margin:14px 0 8px 0;}
        table{width:100%;border-collapse:collapse;margin-bottom:10px;}
        th,td{border:1px solid #cbd5e1;padding:6px 8px;text-align:left;font-size:12px;}
        th{background:#f1f5f9;font-weight:800;}
        .grid{display:grid;grid-template-columns:1fr 1fr;gap:10px;}
        .box{border:1px solid #cbd5e1;border-radius:6px;padding:8px 10px;background:#f8fafc;}
      </style></head><body>
      <div style="display:flex;justify-content:space-between;align-items:flex-start;border-bottom:2.5px solid #0b2545;padding-bottom:10px;">
        <div>
          <h1>INVERSIONES GAMA SpA — GAMA SEGURIDAD (RUT 78.297.009-7)</h1>
          <div style="color:#475569;font-size:12px;">Corporación de Desarrollo Social de Providencia · Licitación ID 552975-84-LE26</div>
        </div>
        <div style="text-align:right;">
          <strong style="color:#1d4ed8;">${mode === 'acta' ? 'ACTA DE HABILITACIÓN Y ENLACE 24/7' : 'INFORME TÉCNICO ART. 3° N°5 (TABLA B UF)'}</strong>
          <div>Fecha: ${c.acta.fechaVisita} · Centro #${String(c.numero).padStart(2, '0')}</div>
        </div>
      </div>

      <h2>1. Identificación del Establecimiento y Enlace</h2>
      <div class="grid">
        <div class="box">
          <div><strong>Establecimiento:</strong> #${String(c.numero).padStart(2, '0')} — ${c.nombre}</div>
          <div><strong>Dirección:</strong> ${c.direccion}, Providencia</div>
          <div><strong>Categoría:</strong> ${c.categoria}</div>
        </div>
        <div class="box">
          <div><strong>N° Abonado Central Gama:</strong> ${c.numeroAbonado || 'En asignación'}</div>
          <div><strong>Panel Preexistente:</strong> ${c.riscoModelo} (${c.riscoEstadoBloqueo.toUpperCase()})</div>
          <div><strong>Comunicador 4G / MAC:</strong> ${c.comunicadorMacSerial || '-'} · Armado Remoto: ${c.armadoRemotoHabilitado ? 'SÍ' : 'Por habilitar'}</div>
        </div>
      </div>

      <h2>2. Diagnóstico de Zonas (${c.zonas.length} registradas · ${fallaZones.length} con observación)</h2>
      <table><thead><tr><th style="width:70px;">Zona</th><th>Descripción Oficial Bases Técnicas</th><th style="width:210px;">Estado Levantamiento</th></tr></thead>
      <tbody>${zonesHtml}</tbody></table>

      ${
        (c.cotizacionTablaB || []).length > 0
          ? `<h2>3. Propuesta de Reposición / Nuevos Dispositivos — Tabla B Anexo N°2 (UF)</h2>
             <table><thead><tr><th>Ítem</th><th>Dispositivo / Justificación Técnica</th><th>Cant.</th><th>Unit. Neto</th><th>Total Neto</th><th>Total IVA Incl.</th></tr></thead>
             <tbody>${quoteRowsHtml}
             <tr style="background:#eff6ff;font-weight:800;"><td colspan="4" style="text-align:right;">TOTALES SEGÚN TABLA B ANEXO N°2:</td><td style="text-align:right;">${totals.ufNeto.toFixed(2)} UF</td><td style="text-align:right;">${totals.ufIva.toFixed(2)} UF</td></tr>
             </tbody></table>`
          : ''
      }

      <h2>Observaciones Técnicas</h2>
      <div class="box">${c.acta.observacionesTecnicas || 'Revisión efectuada conforme a Bases Técnicas ID 552975-84-LE26.'}</div>

      <div class="grid" style="margin-top:18px;">
        <div class="box" style="text-align:center;min-height:110px;">
          ${c.acta.firmaTecnicoDataUrl ? `<img src="${c.acta.firmaTecnicoDataUrl}" style="max-height:70px;"/>` : '<div style="height:70px;"></div>'}
          <div style="border-top:1px solid #94a3b8;padding-top:4px;"><strong>Técnico Gama Seguridad</strong><br/>${c.acta.tecnicos || '-'}</div>
        </div>
        <div class="box" style="text-align:center;min-height:110px;">
          ${c.acta.firmaReceptorDataUrl ? `<img src="${c.acta.firmaReceptorDataUrl}" style="max-height:70px;"/>` : '<div style="height:70px;"></div>'}
          <div style="border-top:1px solid #94a3b8;padding-top:4px;"><strong>Recepción Establecimiento / CDSP</strong><br/>${c.acta.receptorNombre || '-'} ${c.acta.receptorCargo ? `(${c.acta.receptorCargo})` : ''}</div>
        </div>
      </div>
      <script>window.print();</script>
    </body></html>`)
    win.document.close()
  }

  const exportProvidenciaCSV = () => {
    const headers = [
      'N°',
      'Establecimiento',
      'Categoria',
      'Direccion',
      'Estado',
      'Abonado',
      'Chip_4G',
      'MAC_Comunicador',
      'Estado_RISCO',
      'Zonas_Totales',
      'Zonas_Con_Falla',
      'Cotizacion_Neto_UF',
      'Cotizacion_IVA_UF',
      'Ingresado_Scorpion',
    ]
    const rows = centers.map((c) => {
      const t = calcCenterUfTotals(c)
      return [
        c.numero,
        c.nombre,
        c.categoria,
        c.direccion,
        c.estado,
        c.numeroAbonado,
        c.simIccid,
        c.comunicadorMacSerial,
        c.riscoEstadoBloqueo,
        c.zonas.length,
        c.zonas.filter((z) => z.estado !== 'operativa').length,
        t.ufNeto.toFixed(2),
        t.ufIva.toFixed(2),
        c.ingresadoScorpion ? 'SI' : 'NO',
      ]
    })
    const esc = (v: unknown) => `"${String(v ?? '').replace(/"/g, '""')}"`
    const csv = '\uFEFF' + [headers.map(esc).join(';'), ...rows.map((r) => r.map(esc).join(';'))].join('\n')
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' })
    const a = document.createElement('a')
    a.href = URL.createObjectURL(blob)
    a.download = `CDS_Providencia_25_Centros_${new Date().toISOString().slice(0, 10)}.csv`
    a.click()
    URL.revokeObjectURL(a.href)
  }

  if (!authReady) {
    return (
      <div className="is-root" style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', minHeight: '100vh' }}>
        <div style={{ fontWeight: 700, color: '#0b2545', fontSize: '18px' }}>Cargando CDS Providencia...</div>
      </div>
    )
  }

  if (!userRole) {
    return (
      <div
        className="is-root"
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          minHeight: '100dvh',
          padding: '20px',
          background: 'linear-gradient(155deg, #064e3b 0%, #0b2545 55%, #0f172a 100%)',
        }}
      >
        <div style={{ width: '100%', maxWidth: '430px', background: '#fff', borderRadius: '20px', padding: '26px', boxShadow: '0 20px 50px rgba(0,0,0,0.35)' }}>
          <div style={{ textAlign: 'center', marginBottom: '18px' }}>
            <div style={{ width: '54px', height: '54px', borderRadius: '14px', background: '#065f46', color: '#6ee7b7', display: 'inline-flex', alignItems: 'center', justifyContent: 'center', marginBottom: '10px' }}>
              <Shield size={30} />
            </div>
            <h1 style={{ fontSize: '21px', fontWeight: 800, color: '#0b2545' }}>GAMA SEGURIDAD</h1>
            <p style={{ fontSize: '13.5px', color: '#475569', marginTop: '4px' }}>
              CDS Providencia (25 Establecimientos · ID 552975-84-LE26)
            </p>
          </div>

          <div style={{ background: '#f0fdf4', border: '1.5px solid #86efac', borderRadius: '14px', padding: '14px', marginBottom: '12px', display: 'flex', flexDirection: 'column', gap: '9px' }}>
            <div style={{ fontSize: '13px', fontWeight: 800, color: '#166534', textTransform: 'uppercase' }}>Acceso Terreno / Cuadrilla</div>
            <select value={cuadrillaSelection} onChange={(e) => setCuadrillaSelection(e.target.value)} className="is-select" style={{ background: '#fff' }}>
              {CUADRILLA_PRESETS.map((c) => (
                <option key={c} value={c}>{c}</option>
              ))}
              <option value="__OTRA__">Otra cuadrilla...</option>
            </select>
            {cuadrillaSelection === '__OTRA__' && (
              <input value={customCuadrillaInput} onChange={(e) => setCustomCuadrillaInput(e.target.value)} placeholder="Nombre técnico / cuadrilla" className="is-input" />
            )}
            <button type="button" onClick={handleGuestLogin} className="is-btn is-btn-green" style={{ width: '100%' }}>
              <UserCheck size={18} /> Ingresar con mi Cuadrilla
            </button>
          </div>

          <div style={{ background: '#eef2ff', border: '1.5px solid #a5b4fc', borderRadius: '14px', padding: '14px', marginBottom: '14px' }}>
            <div style={{ fontSize: '13px', fontWeight: 800, color: '#3730a3', textTransform: 'uppercase', marginBottom: '6px' }}>
              Central de Monitoreo · Tamara Zamora
            </div>
            <button type="button" onClick={handleCentralLogin} className="is-btn" style={{ width: '100%', background: '#4f46e5', color: '#fff' }}>
              <ClipboardCheck size={18} /> Entrar como Central / Monitoras
            </button>
          </div>

          <form onSubmit={handleAdminLogin} style={{ background: '#f8fafc', border: '1.5px solid #cbd5e1', borderRadius: '14px', padding: '16px', display: 'flex', flexDirection: 'column', gap: '10px' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '6px', fontSize: '13px', fontWeight: 800, color: '#0b2545', textTransform: 'uppercase' }}>
              <Lock size={15} /> Acceso Administrador
            </div>
            <input type="password" value={adminInput} onChange={(e) => { setAdminInput(e.target.value); setAuthError('') }} placeholder="Ingresa clave de administrador" className="is-input" />
            {authError && <div style={{ fontSize: '13px', fontWeight: 700, color: '#be123c' }}>{authError}</div>}
            <button type="submit" className="is-btn is-btn-blue" style={{ width: '100%' }}>
              <Lock size={17} /> Ingresar como Administrador
            </button>
          </form>
        </div>
      </div>
    )
  }

  const isAdmin = userRole === 'admin'
  const isCentral = userRole === 'central'

  return (
    <div className="is-root">
      {toast && (
        <div style={{ position: 'fixed', bottom: '20px', right: '20px', zIndex: 90, background: '#0b2545', color: '#fff', padding: '12px 18px', borderRadius: '12px', fontWeight: 700, fontSize: '14px', boxShadow: '0 12px 30px rgba(0,0,0,0.3)' }}>
          {toast}
        </div>
      )}

      <header className="is-header" style={{ background: 'linear-gradient(135deg, #064e3b 0%, #0b2545 100%)' }}>
        <div className="is-container">
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: '14px', flexWrap: 'wrap' }}>
            <div>
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap', marginBottom: '4px' }}>
                <span style={{ background: '#10b981', color: '#022c22', fontWeight: 900, fontSize: '11.5px', padding: '3px 9px', borderRadius: '999px' }}>
                  ADJUDICADA · RES. N° 964
                </span>
                <h1 className="is-title" style={{ margin: 0 }}>
                  CDS Providencia — 25 Establecimientos (RISCO + 4G)
                </h1>
                {loggedCuadrilla && !isAdmin && !isCentral && (
                  <span style={{ display: 'inline-flex', alignItems: 'center', gap: '5px', padding: '4px 10px', borderRadius: '999px', background: 'rgba(16,185,129,0.28)', color: '#ecfdf5', fontSize: '12px', fontWeight: 800 }}>
                    <UserCheck size={14} /> {loggedCuadrilla}
                  </span>
                )}
                <button
                  type="button"
                  onClick={() => void syncFromCloud(false)}
                  style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', padding: '4px 10px', borderRadius: '999px', border: '1px solid rgba(255,255,255,0.25)', background: cloudOnline ? 'rgba(16,185,129,0.25)' : 'rgba(245,158,11,0.25)', color: '#fff', fontSize: '12px', fontWeight: 700, cursor: 'pointer' }}
                >
                  <Signal size={13} />
                  {syncingCloud ? 'Sincronizando...' : cloudOnline ? 'Nube Activa' : 'Modo Local'}
                </button>
                <a
                  href="/integra-santiago"
                  style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', padding: '5px 11px', borderRadius: '999px', background: 'linear-gradient(135deg, #2563eb, #4f46e5)', border: '1px solid rgba(255,255,255,0.38)', color: '#fff', fontSize: '12px', fontWeight: 800, textDecoration: 'none' }}
                >
                  <Building2 size={13} />
                  ← Volver a Integra Santiago (102)
                </a>
                <button
                  type="button"
                  onClick={handleLogout}
                  style={{ display: 'inline-flex', alignItems: 'center', gap: '5px', padding: '4px 10px', borderRadius: '999px', border: '1px solid rgba(255,255,255,0.3)', background: 'rgba(255,255,255,0.1)', color: '#e2e8f0', fontSize: '12px', fontWeight: 700, cursor: 'pointer' }}
                >
                  <LogOut size={12} /> Salir
                </button>
              </div>
              <p className="is-subtitle">
                ID 552975-84-LE26 · 606,90 UF (24 meses) · Adm. Contrato: Olga Aguirre (oaguirre@cdsprovidencia.cl) · Plazo implementación: máx. 10 días hábiles
              </p>
            </div>
            {isAdmin && (
              <button onClick={exportProvidenciaCSV} className="is-btn is-btn-green">
                <FileSpreadsheet size={18} /> Exportar Planilla CDSP (.CSV)
              </button>
            )}
          </div>

          <div className="is-desktop-tabs" style={{ marginTop: '12px' }}>
            <button onClick={() => setActiveTab('centros')} className={`is-tab ${activeTab === 'centros' ? 'active' : ''}`}>
              <Building2 size={17} /> 25 Establecimientos ({stats.enlazados}/25)
            </button>
            {(isAdmin || isCentral) && (
              <button onClick={() => setActiveTab('central')} className={`is-tab ${activeTab === 'central' ? 'active' : ''}`}>
                <Shield size={17} /> Expedientes Scorpion · Tamara ({centers.filter((c) => c.ingresadoScorpion).length}/25)
              </button>
            )}
            {isAdmin && (
              <>
                <button onClick={() => setActiveTab('kits')} className={`is-tab ${activeTab === 'kits' ? 'active' : ''}`}>
                  <Package size={17} /> Kits Taller Compartido ({preconfiguredKits.length})
                </button>
                <button onClick={() => setActiveTab('tablab')} className={`is-tab ${activeTab === 'tablab' ? 'active' : ''}`}>
                  <FileText size={17} /> Adicionales Tabla B ({stats.totalUfIva.toFixed(2)} UF)
                </button>
              </>
            )}
          </div>
        </div>
      </header>

      <main className="is-container">
        <div className="is-kpi-grid">
          <div className="is-kpi green">
            <div className="is-kpi-label">Enlazados 4G OK</div>
            <div className="is-kpi-val" style={{ color: '#047857' }}>
              {stats.enlazados} <span style={{ fontSize: '18px', color: '#64748b' }}>/ 25</span>
            </div>
          </div>
          <div className="is-kpi amber">
            <div className="is-kpi-label">En Levantamiento</div>
            <div className="is-kpi-val" style={{ color: '#b45309' }}>{stats.levantamiento}</div>
          </div>
          <div className="is-kpi">
            <div className="is-kpi-label">RISCO Bloqueado / Falla</div>
            <div className="is-kpi-val" style={{ color: stats.bloqueados > 0 ? '#be123c' : '#334155' }}>{stats.bloqueados}</div>
          </div>
          <div className="is-kpi">
            <div className="is-kpi-label">Adicionales Tabla B (IVA Incl.)</div>
            <div className="is-kpi-val" style={{ color: '#1d4ed8', fontSize: '22px' }}>
              {stats.totalUfIva.toFixed(2)} UF
            </div>
          </div>
        </div>

        {/* TAB 1: 25 ESTABLECIMIENTOS */}
        {activeTab === 'centros' && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
            <div className="is-filters-bar">
              <div style={{ display: 'flex', gap: '10px', flexWrap: 'wrap', alignItems: 'center' }}>
                <input
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Buscar centro, dirección o N° abonado..."
                  className="is-input"
                  style={{ flex: 1, minWidth: '220px' }}
                />
                <select value={catFilter} onChange={(e) => setCatFilter(e.target.value as 'TODAS' | ProvidenciaCategory)} className="is-select" style={{ width: 'auto' }}>
                  <option value="TODAS">Todas las áreas (25)</option>
                  <option value="Educación">Educación (Liceos / Colegios / Jardín)</option>
                  <option value="Salud">Salud (CESFAM / SAPU / CECOSF)</option>
                  <option value="Administración y Farmacias">Administración y Farmacias</option>
                </select>
                <select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value as 'TODOS' | ProvidenciaStatus)} className="is-select" style={{ width: 'auto' }}>
                  <option value="TODOS">Todos los estados</option>
                  <option value="pendiente">Pendientes</option>
                  <option value="en_levantamiento">En Levantamiento</option>
                  <option value="enlazado_ok">Enlazados 4G OK</option>
                  <option value="bloqueado_falla">Bloqueado Overcom / Falla</option>
                </select>
              </div>
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(330px, 1fr))', gap: '14px' }}>
              {filteredCenters.map((c) => {
                const uf = calcCenterUfTotals(c)
                const fallasZ = c.zonas.filter((z) => z.estado !== 'operativa').length
                return (
                  <div
                    key={c.id}
                    className="is-panel"
                    style={{
                      padding: '15px',
                      display: 'flex',
                      flexDirection: 'column',
                      justifyContent: 'space-between',
                      gap: '10px',
                      borderLeft:
                        c.estado === 'enlazado_ok'
                          ? '5px solid #10b981'
                          : c.estado === 'bloqueado_falla'
                          ? '5px solid #ef4444'
                          : c.estado === 'en_levantamiento'
                          ? '5px solid #f59e0b'
                          : '5px solid #94a3b8',
                    }}
                  >
                    <div>
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '8px', marginBottom: '6px' }}>
                        <span style={{ fontSize: '12px', fontWeight: 800, color: '#065f46', background: '#d1fae5', padding: '2px 8px', borderRadius: '999px' }}>
                          #{String(c.numero).padStart(2, '0')} · {c.categoria}
                        </span>
                        <span className={`is-badge ${c.estado === 'enlazado_ok' ? 'is-badge-instalado' : c.estado === 'bloqueado_falla' ? 'is-badge-pendiente' : 'is-badge-proceso'}`} style={{ fontSize: '11.5px' }}>
                          {c.estado === 'enlazado_ok' ? 'ENLAZADO 4G OK' : c.estado === 'bloqueado_falla' ? 'BLOQUEADO / FALLA' : c.estado === 'en_levantamiento' ? 'EN LEVANTAMIENTO' : 'PENDIENTE'}
                        </span>
                      </div>
                      <h3 style={{ fontSize: '15.5px', fontWeight: 800, color: '#0b2545', margin: '0 0 4px 0' }}>{c.nombre}</h3>
                      <div style={{ fontSize: '13px', color: '#475569', display: 'flex', alignItems: 'center', gap: '5px' }}>
                        <MapPin size={14} /> {c.direccion}, Providencia
                      </div>
                      <div style={{ marginTop: '8px', display: 'flex', gap: '6px', flexWrap: 'wrap', fontSize: '12px' }}>
                        <span style={{ background: '#f1f5f9', padding: '3px 8px', borderRadius: '6px', fontWeight: 700, color: '#334155' }}>
                          {c.zonas.length} zonas BT {fallasZ > 0 ? `(${fallasZ} obs.)` : ''}
                        </span>
                        <span style={{ background: '#eff6ff', padding: '3px 8px', borderRadius: '6px', fontWeight: 700, color: '#1e40af' }}>
                          {c.numeroAbonado ? `Abonado ${c.numeroAbonado}` : 'Sin Abonado'}
                        </span>
                        {uf.ufIva > 0 && (
                          <span style={{ background: '#fef3c7', padding: '3px 8px', borderRadius: '6px', fontWeight: 800, color: '#92400e' }}>
                            Tabla B: {uf.ufIva.toFixed(2)} UF
                          </span>
                        )}
                      </div>
                    </div>

                    <div style={{ display: 'flex', gap: '8px', marginTop: '4px' }}>
                      <a href={c.googleMapsUrl} target="_blank" rel="noopener noreferrer" className="is-btn is-btn-light" style={{ padding: '7px 11px', fontSize: '12.5px', textDecoration: 'none' }}>
                        <MapPin size={15} /> Maps
                      </a>
                      <button type="button" onClick={() => openCenterModal(c)} className="is-btn is-btn-blue" style={{ flex: 1, padding: '7px 12px', fontSize: '13px' }}>
                        Abrir Levantamiento / Acta
                      </button>
                    </div>
                  </div>
                )
              })}
            </div>
          </div>
        )}

        {/* TAB 2: CENTRAL / SCORPION (TAMARA) */}
        {activeTab === 'central' && (isAdmin || isCentral) && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
            <div className="is-panel" style={{ background: '#eef2ff', borderColor: '#a5b4fc', padding: '16px' }}>
              <h2 style={{ fontSize: '18px', fontWeight: 800, color: '#312e81', margin: 0 }}>
                Expedientes SCORPION — CDS Providencia (Encargada: Tamara Zamora)
              </h2>
              <p style={{ fontSize: '13.5px', color: '#3730a3', margin: '4px 0 0 0' }}>
                Formato sugerido en Scorpion: <strong>CDS PROVIDENCIA (NOMBRE CENTRO)</strong>. Incluye las zonas oficiales preexistentes, foto de fachada, entre calles y los 3+ usuarios de apertura/cierre.
              </p>
            </div>

            <div className="is-filters-bar">
              <div style={{ display: 'flex', gap: '10px', flexWrap: 'wrap' }}>
                <input value={centralSearch} onChange={(e) => setCentralSearch(e.target.value)} placeholder="Buscar centro, abonado o dirección..." className="is-input" style={{ flex: 1, minWidth: '220px' }} />
                {(['pendientes', 'ingresados', 'todos'] as const).map((k) => (
                  <button key={k} type="button" onClick={() => setCentralFilter(k)} className={`is-btn ${centralFilter === k ? 'is-btn-blue' : 'is-btn-light'}`} style={{ minHeight: '38px', fontSize: '13px' }}>
                    {k === 'pendientes' ? 'Pendientes Scorpion' : k === 'ingresados' ? 'Ingresados OK' : 'Todos (25)'}
                  </button>
                ))}
              </div>
            </div>

            {centers
              .filter((c) => {
                if (centralFilter === 'pendientes' && c.ingresadoScorpion) return false
                if (centralFilter === 'ingresados' && !c.ingresadoScorpion) return false
                const q = centralSearch.trim().toLowerCase()
                if (!q) return true
                return c.nombre.toLowerCase().includes(q) || c.direccion.toLowerCase().includes(q) || (c.numeroAbonado || '').toLowerCase().includes(q)
              })
              .map((c) => {
                const scorpionName = `CDS PROVIDENCIA (${c.nombre})`
                const expText = [
                  `NOMBRE SCORPION: ${scorpionName}`,
                  `N° ABONADO: ${c.numeroAbonado || 'POR ASIGNAR'}`,
                  `DIRECCIÓN: ${c.direccion}, PROVIDENCIA`,
                  `ENTRE CALLES: ${c.entreCalles || 'Pendiente'}`,
                  `DESCRIPCIÓN FACHADA: ${c.descripcionInmueble || 'Pendiente'}`,
                  `CHIP 4G: ${c.simIccid || '-'} · MAC COMUNICADOR: ${c.comunicadorMacSerial || '-'}`,
                  `PANEL: ${c.riscoModelo} (${c.riscoEstadoBloqueo}) · ARMADO REMOTO: ${c.armadoRemotoHabilitado ? 'SÍ' : 'NO'}`,
                  `CONTACTOS EMERGENCIA:`,
                  ...c.contactosEmergencia.map((x) => `  - ${x.cargo}: ${x.nombre || '-'} · ${x.telefono || '-'}`),
                  `USUARIOS APERTURA/CIERRE:`,
                  ...c.usuariosAperturaCierre.map((u) => `  - Usuario ${u.slot}: ${u.nombre || '-'} (${u.cargo}) · ${u.telefono || '-'}`),
                  `ZONIFICACIÓN (${c.zonas.length} ZONAS):`,
                  ...c.zonas.map((z) => `  - Z${z.zona}: ${z.sector ? `[${z.sector}] ` : ''}${z.descripcion} (${z.estado.toUpperCase()})`),
                ].join('\n')

                return (
                  <div key={c.id} className="is-panel" style={{ padding: '15px' }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
                      <div>
                        <strong style={{ fontSize: '15.5px', color: '#0b2545' }}>
                          #{String(c.numero).padStart(2, '0')} · {scorpionName}
                        </strong>
                        <div style={{ fontSize: '13px', color: '#475569' }}>
                          Abonado: <strong>{c.numeroAbonado || 'Pendiente'}</strong> · {c.direccion} · Entre: <strong>{c.entreCalles || 'Pendiente'}</strong>
                        </div>
                      </div>
                      <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
                        <button
                          type="button"
                          onClick={() => {
                            void navigator.clipboard.writeText(expText)
                            showToast(`Expediente copiado: ${scorpionName}`)
                          }}
                          className="is-btn is-btn-light"
                          style={{ minHeight: '36px', fontSize: '12.5px' }}
                        >
                          <Copy size={14} /> Copiar Expediente
                        </button>
                        <button
                          type="button"
                          onClick={async () => {
                            const next = centers.map((x) => (x.id === c.id ? { ...x, ingresadoScorpion: !x.ingresadoScorpion } : x))
                            await persistCenters(next)
                          }}
                          className={`is-btn ${c.ingresadoScorpion ? 'is-btn-green' : 'is-btn-blue'}`}
                          style={{ minHeight: '36px', fontSize: '12.5px' }}
                        >
                          <CheckCircle2 size={15} /> {c.ingresadoScorpion ? 'Ingresado en Scorpion ✓' : 'Marcar Ingresado'}
                        </button>
                      </div>
                    </div>
                    {c.fotoFachadaDataUrl && (
                      <div style={{ marginTop: '10px', display: 'flex', gap: '12px', alignItems: 'center', background: '#f8fafc', padding: '8px', borderRadius: '10px', border: '1px solid #e2e8f0' }}>
                        <img src={c.fotoFachadaDataUrl} alt="Fachada" style={{ width: '110px', height: '78px', objectFit: 'cover', borderRadius: '8px' }} />
                        <div style={{ fontSize: '12.5px', color: '#334155' }}>
                          <div><strong>Fachada:</strong> {c.descripcionInmueble}</div>
                          <a href={c.fotoFachadaDataUrl} download={`Fachada_CDSP_${c.numero}_${c.nombre}.jpg`} style={{ color: '#2563eb', fontWeight: 700 }}>
                            <Download size={13} style={{ display: 'inline' }} /> Descargar foto fachada
                          </a>
                        </div>
                      </div>
                    )}
                  </div>
                )
              })}
          </div>
        )}

        {/* TAB 3: KITS TALLER COMPARTIDO (30 POR PÁGINA) */}
        {activeTab === 'kits' && isAdmin && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
            <div className="is-panel" style={{ background: '#ecfdf5', borderColor: '#6ee7b7', padding: '16px' }}>
              <h2 style={{ fontSize: '18px', fontWeight: 800, color: '#065f46', margin: 0 }}>
                Pool Compartido de Kits / Comunicadores 4G en Taller ({preconfiguredKits.length} registrados)
              </h2>
              <p style={{ fontSize: '13.5px', color: '#047857', margin: '4px 0 0 0' }}>
                Sincronizado con el taller de Gama (comparte stock de 160 SIM Alai Secure). Al escribir el N° de Abonado en cualquiera de los 25 centros de Providencia, carga automático el Chip y la MAC.
              </p>
            </div>

            <div className="is-panel" style={{ padding: '16px' }}>
              <h3 style={{ fontSize: '15px', fontWeight: 800, color: '#0b2545', marginTop: 0 }}>+ Agregar Comunicador / Kit 4G al Pool</h3>
              <div className="is-form-grid-2">
                <div>
                  <label className="is-label">N° Abonado *</label>
                  <input value={newKitForm.abonado} onChange={(e) => setNewKitForm({ ...newKitForm, abonado: e.target.value.toUpperCase() })} placeholder="Ej. C910" className="is-input" />
                </div>
                <div>
                  <label className="is-label">Chip Alai * (últimos dígitos o teléfono)</label>
                  <input value={newKitForm.simIccid} onChange={(e) => setNewKitForm({ ...newKitForm, simIccid: e.target.value })} placeholder="Ej. 15008 o 926714536" className="is-input" />
                  {(() => {
                    const suggestions = searchSimCatalog(newKitForm.simIccid, 5)
                    if (!suggestions.length) return null
                    return (
                      <div style={{ marginTop: '4px', border: '1px solid #cbd5e1', borderRadius: '8px', background: '#fff' }}>
                        {suggestions.map((s) => (
                          <button key={s.chip} type="button" onClick={() => setNewKitForm({ ...newKitForm, simIccid: formatSimValue(s) })} style={{ width: '100%', textAlign: 'left', padding: '6px 10px', border: 'none', borderTop: '1px solid #e2e8f0', background: '#fff', fontSize: '12px', cursor: 'pointer' }}>
                            <strong>+56 {s.numero}</strong> · Chip ...{s.chip.slice(-6)}
                          </button>
                        ))}
                      </div>
                    )
                  })()}
                </div>
                <div>
                  <label className="is-label">MAC / Serie Comunicador 4G (Netio / Vetti)</label>
                  <input value={newKitForm.panelMac} onChange={(e) => setNewKitForm({ ...newKitForm, panelMac: e.target.value.toUpperCase() })} placeholder="Ej. 44B7D0..." className="is-input" />
                </div>
                <div style={{ display: 'flex', alignItems: 'flex-end' }}>
                  <button
                    type="button"
                    onClick={() => {
                      const ab = newKitForm.abonado.trim().toUpperCase()
                      let chipVal = newKitForm.simIccid.trim()
                      if (!ab || !chipVal) return showToast('Ingresa Abonado y Chip.')
                      const m = lookupSimEntry(chipVal)
                      if (m) chipVal = formatSimValue(m)
                      const idx = preconfiguredKits.findIndex((k) => k.abonado.trim().toUpperCase() === ab)
                      const entry: PreconfiguredKit = {
                        id: idx >= 0 ? preconfiguredKits[idx].id : `kit-${Date.now()}`,
                        abonado: ab,
                        simTipo: 'propia_1100',
                        simIccid: chipVal,
                        panelMac: newKitForm.panelMac.trim().toUpperCase(),
                        notas: 'Providencia / Taller',
                        createdAt: new Date().toISOString(),
                      }
                      const next = idx >= 0 ? preconfiguredKits.map((k, i) => (i === idx ? entry : k)) : [entry, ...preconfiguredKits]
                      setPreconfiguredKits(next)
                      void saveCloudPreconfiguredKits(next)
                      setNewKitForm({ abonado: '', simTipo: 'propia_1100', simIccid: '', panelMac: '', notas: '' })
                      showToast(`Kit ${ab} guardado en el pool compartido.`)
                    }}
                    className="is-btn is-btn-green"
                    style={{ width: '100%' }}
                  >
                    <Plus size={17} /> Guardar en Pool
                  </button>
                </div>
              </div>
            </div>

            <div className="is-panel" style={{ padding: '16px' }}>
              {(() => {
                const PER_PAGE = 30
                const usedInProv = (ab: string) => centers.find((c) => c.numeroAbonado.trim().toUpperCase() === ab.trim().toUpperCase())
                const q = kitsSearch.trim().toLowerCase()
                const filtered = preconfiguredKits
                  .filter((k) => {
                    const u = usedInProv(k.abonado)
                    if (kitsStatusFilter === 'disponibles' && u) return false
                    if (kitsStatusFilter === 'vinculados' && !u) return false
                    if (kitsStatusFilter === 'incompletos' && k.simIccid?.trim() && k.panelMac?.trim()) return false
                    if (!q) return true
                    return k.abonado.toLowerCase().includes(q) || (k.simIccid || '').toLowerCase().includes(q) || (k.panelMac || '').toLowerCase().includes(q)
                  })
                  .sort((a, b) => {
                    if (kitsSort === 'recientes') return (b.createdAt || '').localeCompare(a.createdAt || '')
                    const cmp = a.abonado.localeCompare(b.abonado, undefined, { numeric: true })
                    return kitsSort === 'asc' ? cmp : -cmp
                  })
                const totalPages = Math.max(1, Math.ceil(filtered.length / PER_PAGE))
                const safePage = Math.min(Math.max(1, kitsPage), totalPages)
                const slice = filtered.slice((safePage - 1) * PER_PAGE, safePage * PER_PAGE)

                return (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', gap: '8px', flexWrap: 'wrap' }}>
                      <input value={kitsSearch} onChange={(e) => { setKitsSearch(e.target.value); setKitsPage(1) }} placeholder="Filtrar Abonado, Chip o MAC..." className="is-input" style={{ maxWidth: '280px' }} />
                      <select value={kitsSort} onChange={(e) => setKitsSort(e.target.value as 'asc' | 'desc' | 'recientes')} className="is-select" style={{ width: 'auto' }}>
                        <option value="recientes">Últimos ingresados primero</option>
                        <option value="asc">Orden: C800 → C999</option>
                        <option value="desc">Orden: C999 → C800</option>
                      </select>
                    </div>
                    <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap' }}>
                      {([['todos', 'Todos'], ['disponibles', 'Disponibles'], ['vinculados', 'En Providencia'], ['incompletos', 'Sin Chip/MAC']] as const).map(([k, lbl]) => (
                        <button key={k} type="button" onClick={() => { setKitsStatusFilter(k); setKitsPage(1) }} className={`is-btn ${kitsStatusFilter === k ? 'is-btn-blue' : 'is-btn-light'}`} style={{ minHeight: '34px', fontSize: '12.5px' }}>
                          {lbl}
                        </button>
                      ))}
                    </div>
                    <div style={{ fontSize: '13px', fontWeight: 700, color: '#334155' }}>
                      Página {safePage} de {totalPages} · {filtered.length} abonados (30 por página)
                    </div>
                    {slice.map((k) => {
                      const u = usedInProv(k.abonado)
                      const fechaTxt = k.createdAt
                        ? new Date(k.createdAt).toLocaleString('es-CL', {
                            timeZone: 'America/Santiago',
                            day: '2-digit',
                            month: '2-digit',
                            year: 'numeric',
                            hour: '2-digit',
                            minute: '2-digit',
                            hour12: false,
                          })
                        : 'Sin fecha'
                      return (
                        <div key={k.id} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '9px 12px', borderRadius: '10px', border: '1px solid #cbd5e1', background: u ? '#eef2ff' : '#f0fdf4', flexWrap: 'wrap', gap: '8px' }}>
                          <div>
                            <strong style={{ fontFamily: 'monospace', fontSize: '15px', marginRight: '10px' }}>{k.abonado}</strong>
                            <span style={{ fontSize: '13px' }}>Chip: {k.simIccid || 'Sin chip'} {k.panelMac ? `· MAC: ${k.panelMac}` : ''}</span>
                            <div style={{ fontSize: '11.5px', color: '#0369a1', fontWeight: 700, marginTop: '2px' }}>📅 Ingreso Taller: {fechaTxt} hrs</div>
                          </div>
                          <span className={`is-badge ${u ? 'is-badge-proceso' : 'is-badge-instalado'}`} style={{ fontSize: '12px' }}>
                            {u ? `Providencia #${u.numero} ${u.nombre}` : 'En Taller / Integra'}
                          </span>
                        </div>
                      )
                    })}
                    {totalPages > 1 && (
                      <div style={{ display: 'flex', gap: '6px', justifyContent: 'center', marginTop: '6px' }}>
                        <button type="button" disabled={safePage <= 1} onClick={() => setKitsPage(safePage - 1)} className="is-btn is-btn-light" style={{ minHeight: '34px' }}>← Anterior</button>
                        <button type="button" disabled={safePage >= totalPages} onClick={() => setKitsPage(safePage + 1)} className="is-btn is-btn-light" style={{ minHeight: '34px' }}>Siguiente →</button>
                      </div>
                    )}
                  </div>
                )
              })()}
            </div>
          </div>
        )}

        {/* TAB 4: CONSOLIDADO ADICIONALES TABLA B (UF) */}
        {activeTab === 'tablab' && isAdmin && (
          <div className="is-panel" style={{ padding: '16px' }}>
            <h2 style={{ fontSize: '18px', fontWeight: 800, color: '#0b2545', marginTop: 0 }}>
              Consolidado de Reposiciones / Nuevos Dispositivos — Tabla B Anexo N°2 (UF)
            </h2>
            <p style={{ fontSize: '13.5px', color: '#475569' }}>
              Contrato base monitoreo 25 centros (24 meses): <strong>510,00 UF neto / 606,90 UF IVA incl.</strong> Todo dispositivo preexistente dañado, faltante o panel RISCO bloqueado se cotiza aparte mediante Informe Técnico (Art. 3° N°5) a los valores oficiales adjudicados:
            </p>
            <div style={{ overflowX: 'auto', marginTop: '12px' }}>
              <table className="is-table" style={{ width: '100%', borderCollapse: 'collapse' }}>
                <thead>
                  <tr>
                    <th>Centro</th>
                    <th>Estado RISCO</th>
                    <th>Ítems Tabla B Detectados</th>
                    <th>Neto (UF)</th>
                    <th>IVA Incl. (UF)</th>
                    <th>Informe PDF</th>
                  </tr>
                </thead>
                <tbody>
                  {centers.filter((c) => (c.cotizacionTablaB || []).length > 0).length === 0 ? (
                    <tr>
                      <td colSpan={6} style={{ textAlign: 'center', color: '#64748b', padding: '18px' }}>
                        Aún no se han cargado reposiciones Tabla B en terreno. Ábrelas desde cada establecimiento en la pestaña &quot;Informe Técnico Tabla B (UF)&quot;.
                      </td>
                    </tr>
                  ) : (
                    centers
                      .filter((c) => (c.cotizacionTablaB || []).length > 0)
                      .map((c) => {
                        const t = calcCenterUfTotals(c)
                        return (
                          <tr key={c.id}>
                            <td><strong>#{c.numero} {c.nombre}</strong></td>
                            <td>{c.riscoEstadoBloqueo}</td>
                            <td>{c.cotizacionTablaB.length} ítem(s)</td>
                            <td><strong>{t.ufNeto.toFixed(2)} UF</strong></td>
                            <td><strong>{t.ufIva.toFixed(2)} UF</strong></td>
                            <td>
                              <button type="button" onClick={() => printInformeOrActa(c, 'informe_tabla_b')} className="is-btn is-btn-blue" style={{ minHeight: '32px', fontSize: '12px' }}>
                                <Printer size={14} /> Imprimir Informe
                              </button>
                            </td>
                          </tr>
                        )
                      })
                  )}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </main>

      {/* MODAL ESTABLECIMIENTO PROVIDENCIA */}
      {selectedId && draftCenter && (
        <div className="is-modal-backdrop">
          <div className="is-modal">
            <div className="is-modal-header" style={{ background: '#064e3b' }}>
              <div>
                <div style={{ fontSize: '12.5px', fontWeight: 700, color: '#6ee7b7' }}>
                  CENTRO #{String(draftCenter.numero).padStart(2, '0')} · {draftCenter.categoria.toUpperCase()} · {draftCenter.direccion}
                </div>
                <h2 style={{ fontSize: '20px', fontWeight: 800, color: '#fff', margin: 0 }}>{draftCenter.nombre}</h2>
              </div>
              <button type="button" onClick={() => setSelectedId(null)} style={{ background: 'rgba(255,255,255,0.15)', border: 'none', color: '#fff', borderRadius: '10px', padding: '8px', cursor: 'pointer' }}>
                <X size={20} />
              </button>
            </div>

            <div className="is-modal-subtabs">
              <button type="button" onClick={() => setDrawerTab('ficha')} className={`is-btn ${drawerTab === 'ficha' ? 'is-btn-blue' : 'is-btn-light'}`}>
                1. Levantamiento RISCO, Zonas ({draftCenter.zonas.length}) &amp; 4G
              </button>
              <button type="button" onClick={() => setDrawerTab('tablab')} className={`is-btn ${drawerTab === 'tablab' ? 'is-btn-blue' : 'is-btn-light'}`}>
                2. Informe Técnico Tabla B (UF) &amp; Acta Firmada
              </button>
            </div>

            <div className="is-modal-body">
              {drawerTab === 'ficha' ? (
                <>
                  {/* Diagnóstico Panel RISCO + Comunicador 4G */}
                  <div className="is-panel" style={{ background: '#f0fdf4', borderColor: '#86efac', padding: '14px' }}>
                    <h3 style={{ fontSize: '15px', fontWeight: 800, color: '#065f46', marginTop: 0 }}>
                      A. Diagnóstico Central RISCO Preexistente &amp; Enlace 4G
                    </h3>
                    <div className="is-form-grid-2">
                      <div>
                        <label className="is-label">N° Abonado Scorpion * (auto-carga Chip y MAC de Taller)</label>
                        <input
                          value={draftCenter.numeroAbonado}
                          onChange={(e) => {
                            const ab = e.target.value.toUpperCase()
                            const kit = preconfiguredKits.find((k) => k.abonado.trim().toUpperCase() === ab.trim())
                            if (kit) {
                              setDraftCenter({
                                ...draftCenter,
                                numeroAbonado: ab,
                                simTipo: kit.simTipo,
                                simIccid: kit.simIccid,
                                comunicadorMacSerial: kit.panelMac || draftCenter.comunicadorMacSerial,
                              })
                            } else {
                              setDraftCenter({ ...draftCenter, numeroAbonado: ab })
                            }
                          }}
                          placeholder="Ej. C901"
                          className="is-input"
                        />
                      </div>
                      <div>
                        <label className="is-label">Estado Bloqueo Central RISCO</label>
                        <select
                          value={draftCenter.riscoEstadoBloqueo}
                          onChange={(e) => {
                            const val = e.target.value as RiscoLockState
                            setDraftCenter({
                              ...draftCenter,
                              riscoEstadoBloqueo: val,
                              estado: val === 'bloqueado_overcom' || val === 'requiere_reemplazo' ? 'bloqueado_falla' : draftCenter.estado,
                            })
                          }}
                          className="is-select"
                        >
                          <option value="por_verificar">Por verificar en terreno</option>
                          <option value="liberado_ok">✅ Panel RISCO liberado y operativo</option>
                          <option value="bloqueado_overcom">🚨 Bloqueado por Overcom (pedir clave / Tabla B)</option>
                          <option value="requiere_reemplazo">❌ Panel dañado — Cotizar Central Tabla B (6,50 UF)</option>
                        </select>
                      </div>
                      <div>
                        <label className="is-label">Modelo RISCO &amp; Código Instalador</label>
                        <input
                          value={draftCenter.riscoModelo}
                          onChange={(e) => setDraftCenter({ ...draftCenter, riscoModelo: e.target.value })}
                          placeholder="Ej. RISCO LightSYS2 / ProSYS · Clave 0132"
                          className="is-input"
                        />
                      </div>
                      <div>
                        <label className="is-label">Modo de Enlace 4G &amp; Armado Remoto</label>
                        <select
                          value={draftCenter.modoEnlace4G}
                          onChange={(e) => setDraftCenter({ ...draftCenter, modoEnlace4G: e.target.value as Enlace4GMode })}
                          className="is-select"
                        >
                          <option value="netio_4g_tipring">Comunicador Netio 4G por TIP/RING (+ PGM Keyswitch)</option>
                          <option value="comunicador_ip_4g">Comunicador 4G / IP directo a Receptora</option>
                          <option value="central_nueva_tabla_b">Reemplazo Central Completa (Tabla B 6,50 UF)</option>
                        </select>
                      </div>
                      <div>
                        <label className="is-label">Chip Alai 4G</label>
                        <input value={draftCenter.simIccid} onChange={(e) => setDraftCenter({ ...draftCenter, simIccid: e.target.value })} placeholder="Teléfono / ICCID Alai" className="is-input" />
                      </div>
                      <div>
                        <label className="is-label">MAC / Serie Comunicador 4G</label>
                        <input value={draftCenter.comunicadorMacSerial} onChange={(e) => setDraftCenter({ ...draftCenter, comunicadorMacSerial: e.target.value.toUpperCase() })} placeholder="MAC / Serie" className="is-input" />
                      </div>
                    </div>
                    <label style={{ display: 'inline-flex', alignItems: 'center', gap: '8px', marginTop: '10px', fontSize: '13.5px', fontWeight: 700, color: '#065f46', cursor: 'pointer' }}>
                      <input
                        type="checkbox"
                        checked={draftCenter.armadoRemotoHabilitado}
                        onChange={(e) => setDraftCenter({ ...draftCenter, armadoRemotoHabilitado: e.target.checked })}
                      />
                      Conexión / Armado Remoto probado y habilitado (Art. 3° N°3 BT)
                    </label>
                  </div>

                  {/* Monitor de señales en vivo */}
                  <LiveSignalsMonitor
                    cuenta={draftCenter.numeroAbonado}
                    confirmed={draftCenter.senalesMonitoreoConfirmadas}
                    onConfirm={(ok) => setDraftCenter({ ...draftCenter, senalesMonitoreoConfirmadas: ok })}
                  />

                  {/* Datos obligatorios Tamara (Fachada + Entre Calles) */}
                  <div className="is-panel" style={{ background: '#eff6ff', borderColor: '#93c5fd', padding: '14px' }}>
                    <h3 style={{ fontSize: '15px', fontWeight: 800, color: '#1e3a8a', marginTop: 0 }}>
                      B. Expediente Exclusivo Central / Tamara (Obligatorio para cerrar orden)
                    </h3>
                    <div className="is-form-grid-2">
                      <div>
                        <label className="is-label">Entre qué calles se encuentra *</label>
                        <input value={draftCenter.entreCalles} onChange={(e) => setDraftCenter({ ...draftCenter, entreCalles: e.target.value })} placeholder="Ej. Entre Av. Providencia y Nueva Providencia" className="is-input" />
                      </div>
                      <div>
                        <label className="is-label">Descripción exterior / fachada *</label>
                        <input value={draftCenter.descripcionInmueble} onChange={(e) => setDraftCenter({ ...draftCenter, descripcionInmueble: e.target.value })} placeholder="Color fachada, reja, acceso guardia..." className="is-input" />
                      </div>
                    </div>
                    <div style={{ marginTop: '10px', display: 'flex', alignItems: 'center', gap: '12px', flexWrap: 'wrap' }}>
                      <label className="is-btn is-btn-blue" style={{ cursor: 'pointer', minHeight: '38px', fontSize: '13px' }}>
                        <Camera size={16} /> {draftCenter.fotoFachadaDataUrl ? 'Cambiar Foto Fachada' : 'Subir Foto Fachada Exterior *'}
                        <input
                          type="file"
                          accept="image/*"
                          capture="environment"
                          style={{ display: 'none' }}
                          onChange={async (e) => {
                            const f = e.target.files?.[0]
                            if (!f) return
                            const dataUrl = await compressImageFile(f)
                            setDraftCenter({ ...draftCenter, fotoFachadaDataUrl: dataUrl })
                          }}
                        />
                      </label>
                      {draftCenter.fotoFachadaDataUrl && (
                        <img src={draftCenter.fotoFachadaDataUrl} alt="Fachada" style={{ width: '96px', height: '68px', objectFit: 'cover', borderRadius: '8px', border: '2px solid #2563eb' }} />
                      )}
                    </div>
                  </div>

                  {/* Usuarios Apertura/Cierre (mín 3 Art. 3° N°1) */}
                  <div className="is-panel" style={{ padding: '14px' }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '8px' }}>
                      <h3 style={{ fontSize: '15px', fontWeight: 800, color: '#0b2545', margin: 0 }}>
                        C. Usuarios Apertura / Cierre (mín. 3 exigidos por Art. 3° N°1)
                      </h3>
                      <button
                        type="button"
                        onClick={() =>
                          setDraftCenter({
                            ...draftCenter,
                            usuariosAperturaCierre: [
                              ...draftCenter.usuariosAperturaCierre,
                              { slot: String(draftCenter.usuariosAperturaCierre.length + 1).padStart(2, '0'), nombre: '', cargo: 'Autorizado', telefono: '' },
                            ],
                          })
                        }
                        className="is-btn is-btn-light"
                        style={{ minHeight: '32px', fontSize: '12px' }}
                      >
                        + Agregar Usuario
                      </button>
                    </div>
                    <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
                      {draftCenter.usuariosAperturaCierre.map((u, idx) => (
                        <div key={idx} style={{ display: 'grid', gridTemplateColumns: '60px 1.3fr 1fr 1fr', gap: '6px' }}>
                          <input value={u.slot} onChange={(e) => { const arr = [...draftCenter.usuariosAperturaCierre]; arr[idx] = { ...u, slot: e.target.value }; setDraftCenter({ ...draftCenter, usuariosAperturaCierre: arr }) }} className="is-input" placeholder="Slot" />
                          <input value={u.nombre} onChange={(e) => { const arr = [...draftCenter.usuariosAperturaCierre]; arr[idx] = { ...u, nombre: e.target.value }; setDraftCenter({ ...draftCenter, usuariosAperturaCierre: arr }) }} className="is-input" placeholder="Nombre completo" />
                          <input value={u.cargo} onChange={(e) => { const arr = [...draftCenter.usuariosAperturaCierre]; arr[idx] = { ...u, cargo: e.target.value }; setDraftCenter({ ...draftCenter, usuariosAperturaCierre: arr }) }} className="is-input" placeholder="Cargo" />
                          <input value={u.telefono} onChange={(e) => { const arr = [...draftCenter.usuariosAperturaCierre]; arr[idx] = { ...u, telefono: e.target.value }; setDraftCenter({ ...draftCenter, usuariosAperturaCierre: arr }) }} className="is-input" placeholder="+56 9 ..." />
                        </div>
                      ))}
                    </div>
                  </div>

                  {/* Checklist de Zonas Reales Bases Técnicas */}
                  <div className="is-panel" style={{ padding: '14px' }}>
                    <h3 style={{ fontSize: '15px', fontWeight: 800, color: '#0b2545', marginTop: 0 }}>
                      D. Verificación de Zonas Preexistentes Bases Técnicas ({draftCenter.zonas.length} zonas)
                    </h3>
                    <div style={{ display: 'flex', flexDirection: 'column', gap: '6px', maxHeight: '300px', overflowY: 'auto' }}>
                      {draftCenter.zonas.map((z, idx) => (
                        <div key={idx} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '8px', padding: '7px 10px', borderRadius: '8px', background: z.estado === 'operativa' ? '#f8fafc' : '#fef2f2', border: '1px solid #cbd5e1', flexWrap: 'wrap' }}>
                          <div style={{ fontSize: '13px' }}>
                            <strong style={{ fontFamily: 'monospace', marginRight: '8px' }}>Z{z.zona}</strong>
                            {z.sector && <span style={{ fontSize: '11px', background: '#e2e8f0', padding: '1px 6px', borderRadius: '4px', marginRight: '6px', fontWeight: 700 }}>{z.sector}</span>}
                            {z.descripcion}
                          </div>
                          <select
                            value={z.estado}
                            onChange={(e) => {
                              const nextZ = [...draftCenter.zonas]
                              nextZ[idx] = { ...z, estado: e.target.value as ZoneHealth }
                              setDraftCenter({ ...draftCenter, zonas: nextZ })
                            }}
                            className="is-select"
                            style={{ width: 'auto', minHeight: '32px', padding: '3px 8px', fontSize: '12px' }}
                          >
                            <option value="operativa">✅ Operativa</option>
                            <option value="falla">⚠️ Con Falla (Cotizar Tabla B)</option>
                            <option value="faltante">❌ Faltante (Cotizar Tabla B)</option>
                          </select>
                        </div>
                      ))}
                    </div>
                  </div>
                </>
              ) : (
                <>
                  {/* TAB 2 MODAL: COTIZADOR TABLA B UF + FIRMAS */}
                  <div className="is-panel" style={{ background: '#fffbeb', borderColor: '#fde68a', padding: '14px' }}>
                    <h3 style={{ fontSize: '15px', fontWeight: 800, color: '#92400e', marginTop: 0 }}>
                      Cotizador Oficial de Reposición / Nuevos Dispositivos — Tabla B Anexo N°2 (UF)
                    </h3>
                    <p style={{ fontSize: '12.5px', color: '#78350f', marginTop: 0 }}>
                      Conforme al Art. 3° N°5 de las Bases Técnicas, agrega aquí cualquier sensor dañado, faltante o central bloqueada detectada en el levantamiento para generar el Informe Técnico oficial a doña Olga Aguirre:
                    </p>
                    <div style={{ display: 'grid', gridTemplateColumns: '1.6fr 85px 1.4fr auto', gap: '8px', alignItems: 'end', flexWrap: 'wrap' }}>
                      <div>
                        <label className="is-label">Dispositivo Tabla B</label>
                        <select value={newQuoteItem} onChange={(e) => setNewQuoteItem(Number(e.target.value))} className="is-select">
                          {TABLA_B_UF_CATALOG.map((item) => (
                            <option key={item.item} value={item.item}>
                              #{item.item} {item.nombre} — {item.ufNeto.toFixed(2)} UF neto ({item.ufIvaIncl.toFixed(2)} UF IVA incl.)
                            </option>
                          ))}
                        </select>
                      </div>
                      <div>
                        <label className="is-label">Cant.</label>
                        <input type="number" min={1} value={newQuoteQty} onChange={(e) => setNewQuoteQty(Math.max(1, Number(e.target.value)))} className="is-input" />
                      </div>
                      <div>
                        <label className="is-label">Ubicación / Motivo de falla</label>
                        <input value={newQuoteReason} onChange={(e) => setNewQuoteReason(e.target.value)} placeholder="Ej. Zona 04 PIR dañado sin detección" className="is-input" />
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          setDraftCenter({
                            ...draftCenter,
                            cotizacionTablaB: [
                              ...(draftCenter.cotizacionTablaB || []),
                              { item: newQuoteItem, cantidad: newQuoteQty, motivo: newQuoteReason.trim() },
                            ],
                          })
                          setNewQuoteReason('')
                        }}
                        className="is-btn is-btn-blue"
                      >
                        <Plus size={16} /> Agregar
                      </button>
                    </div>

                    {(draftCenter.cotizacionTablaB || []).length > 0 && (
                      <div style={{ marginTop: '12px', display: 'flex', flexDirection: 'column', gap: '6px' }}>
                        {draftCenter.cotizacionTablaB.map((line, idx) => {
                          const cat = TABLA_B_UF_CATALOG.find((x) => x.item === line.item)
                          if (!cat) return null
                          return (
                            <div key={idx} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', background: '#fff', padding: '8px 10px', borderRadius: '8px', border: '1px solid #fde68a', fontSize: '13px' }}>
                              <div>
                                <strong>{line.cantidad}x {cat.nombre}</strong> — {(cat.ufNeto * line.cantidad).toFixed(2)} UF neto ({(cat.ufIvaIncl * line.cantidad).toFixed(2)} UF IVA incl.)
                                {line.motivo && <div style={{ fontSize: '12px', color: '#64748b' }}>Motivo: {line.motivo}</div>}
                              </div>
                              <button
                                type="button"
                                onClick={() =>
                                  setDraftCenter({
                                    ...draftCenter,
                                    cotizacionTablaB: draftCenter.cotizacionTablaB.filter((_, i) => i !== idx),
                                  })
                                }
                                style={{ background: 'none', border: 'none', color: '#be123c', cursor: 'pointer' }}
                              >
                                <Trash2 size={16} />
                              </button>
                            </div>
                          )
                        })}
                        <div style={{ textAlign: 'right', fontWeight: 900, fontSize: '14.5px', color: '#0b2545', marginTop: '4px' }}>
                          Total Adicional Tabla B: {calcCenterUfTotals(draftCenter).ufNeto.toFixed(2)} UF neto · {calcCenterUfTotals(draftCenter).ufIva.toFixed(2)} UF IVA incl.
                        </div>
                      </div>
                    )}
                  </div>

                  <div className="is-panel" style={{ padding: '14px' }}>
                    <label className="is-label">Observaciones Técnicas / Diagnóstico General del Recinto</label>
                    <textarea
                      rows={3}
                      value={draftCenter.acta.observacionesTecnicas}
                      onChange={(e) => setDraftCenter({ ...draftCenter, acta: { ...draftCenter.acta, observacionesTecnicas: e.target.value } })}
                      placeholder="Detalle estado del panel RISCO, respaldo de batería, pruebas con Central 24/7..."
                      className="is-input"
                    />
                    <div className="is-form-grid-2" style={{ marginTop: '10px' }}>
                      <div>
                        <label className="is-label">Nombre Funcionario Receptor CDSP</label>
                        <input value={draftCenter.acta.receptorNombre} onChange={(e) => setDraftCenter({ ...draftCenter, acta: { ...draftCenter.acta, receptorNombre: e.target.value } })} className="is-input" />
                      </div>
                      <div>
                        <label className="is-label">Cargo Receptor</label>
                        <input value={draftCenter.acta.receptorCargo} onChange={(e) => setDraftCenter({ ...draftCenter, acta: { ...draftCenter.acta, receptorCargo: e.target.value } })} className="is-input" />
                      </div>
                    </div>

                    <div className="is-form-grid-2" style={{ marginTop: '12px' }}>
                      <SignaturePad
                        signerName={draftCenter.acta.tecnicos || 'Técnico Gama Seguridad'}
                        signerRole="Técnico Instalador · Gama Seguridad"
                        value={draftCenter.acta.firmaTecnicoDataUrl}
                        onChange={(v) => setDraftCenter({ ...draftCenter, acta: { ...draftCenter.acta, firmaTecnicoDataUrl: v } })}
                      />
                      <SignaturePad
                        signerName={draftCenter.acta.receptorNombre || 'Recepción CDSP'}
                        signerRole={draftCenter.acta.receptorCargo || 'Encargado Establecimiento CDSP'}
                        value={draftCenter.acta.firmaReceptorDataUrl}
                        onChange={(v) => setDraftCenter({ ...draftCenter, acta: { ...draftCenter.acta, firmaReceptorDataUrl: v } })}
                      />
                    </div>
                  </div>
                </>
              )}
            </div>

            <div className="is-modal-footer">
              <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
                <button type="button" onClick={() => printInformeOrActa(draftCenter, 'acta')} className="is-btn is-btn-light" style={{ fontSize: '13px' }}>
                  <Printer size={16} /> PDF Acta Habilitación
                </button>
                <button type="button" onClick={() => printInformeOrActa(draftCenter, 'informe_tabla_b')} className="is-btn is-btn-light" style={{ fontSize: '13px' }}>
                  <FileText size={16} /> PDF Informe Técnico Tabla B (UF)
                </button>
              </div>
              <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
                <button type="button" onClick={() => void saveDraftCenter(false)} className="is-btn is-btn-blue" style={{ fontSize: '13px' }}>
                  Guardar Avance
                </button>
                <button type="button" onClick={() => void saveDraftCenter(true)} className="is-btn is-btn-green" style={{ fontSize: '13px' }}>
                  <CheckCircle2 size={16} /> Guardar y Marcar ENLAZADO 4G OK
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
