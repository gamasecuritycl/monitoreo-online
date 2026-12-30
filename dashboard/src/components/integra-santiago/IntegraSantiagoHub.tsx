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
  Filter,
  Lock,
  LogOut,
  MapPin,
  Package,
  Phone,
  Plus,
  Send,
  Shield,
  ShoppingCart,
  Signal,
  Sparkles,
  Trash2,
  Upload,
  UserCheck,
  X,
} from 'lucide-react'
import { INITIAL_INTEGRA_GARDENS } from '@/lib/integra-santiago/gardensData'
import {
  formatSimValue,
  lookupSimEntry,
  normalizeDigits,
  searchSimCatalog,
} from '@/lib/integra-santiago/simCatalog'
import { generateIntegraActaPdf } from '@/lib/integra-santiago/generateActaPdf'
import {
  exportGardensToExcel,
  exportSiliaInventoryToExcel,
} from '@/lib/integra-santiago/exportExcel'
import {
  DEFAULT_GAMA_VIDEO_SERVER,
  upsertGardenCamerasInVideoCloud,
} from '@/lib/video-verificacion/videoSync'
import {
  type AiMemoryNote,
  deleteCloudSiliaItem,
  loadCloudIntegraState,
  saveCloudAiMemory,
  saveCloudGarden,
  saveCloudPreconfiguredKits,
  saveCloudShoppingList,
  saveCloudSiliaItem,
} from '@/lib/integra-santiago/supabaseSync'
import type {
  ActaRecord,
  ExpenseCategory,
  GardenPriority,
  GardenStatus,
  IntegraGarden,
  PreconfiguredKit,
  ShoppingExpenseItem,
  SiliaInventoryItem,
  SiliaItemStatus,
  SiliaModalidad,
  SimType,
  ZoneEntry,
} from '@/lib/integra-santiago/types'
import SignaturePad from './SignaturePad'
import LiveSignalsMonitor from './LiveSignalsMonitor'
import './integraSantiago.css'

const STORAGE_GARDENS_KEY = 'gama_integra_santiago_gardens_v2'
const LEGACY_STORAGE_GARDENS_KEY = 'gama_integra_santiago_gardens_v1'
const STORAGE_SILIA_KEY = 'gama_integra_santiago_silia_v1'
const AUTH_SESSION_KEY = 'gama_integra_santiago_role_v1'
const CUADRILLA_SESSION_KEY = 'gama_integra_santiago_cuadrilla_v1'
const CUADRILLA_PRESETS = [
  'Cuadrilla 1 — Tomás / Andrés (Gama)',
  'Cuadrilla 2 — Sebastián Torres',
  'Cuadrilla 3 — Apoyo Terreno',
]
const STORAGE_REPORTS_KEY = 'gama_integra_santiago_reports_v1'
const STORAGE_SHOPPING_KEY = 'gama_integra_santiago_shopping_v1'
const STORAGE_AI_MEM_KEY = 'gama_integra_santiago_ai_mem_v1'
const ADMIN_PASSCODE = process.env.NEXT_PUBLIC_INTEGRA_ADMIN_PASS || 'GamaAdmin2027'

const INITIAL_SHOPPING_ITEMS: ShoppingExpenseItem[] = [
  {
    id: 'SHOP-1',
    nombre: 'Punta de taladro',
    categoria: 'Herramientas / Ferretería',
    cantidad: 'Set / repuestos',
    monto: 0,
    moneda: 'CLP',
    tipo: 'compra',
    frecuencia: 'Compra terreno',
    comprado: false,
    notas: 'Para instalaciones en terreno',
    createdAt: '2026-12-13',
  },
  {
    id: 'SHOP-2',
    nombre: 'Pilas (CR2032 y AA)',
    categoria: 'Pilas / Insumos',
    cantidad: 'Mayorista sensores',
    monto: 0,
    moneda: 'CLP',
    tipo: 'compra',
    frecuencia: 'Compra inicial',
    comprado: false,
    notas: 'Sensores magnéticos, PIR y controles remotos',
    createdAt: '2026-12-13',
  },
  {
    id: 'SHOP-3',
    nombre: 'Alimentación diaria',
    categoria: 'Alimentación',
    cantidad: 'Diaria cuadrilla',
    monto: 0,
    moneda: 'CLP',
    tipo: 'compra',
    frecuencia: 'Diario L-V',
    comprado: false,
    notas: 'Colaciones en terreno',
    createdAt: '2026-12-13',
  },
  {
    id: 'SHOP-4',
    nombre: 'Útiles de aseo',
    categoria: 'Útiles de Aseo',
    cantidad: 'Kit limpieza',
    monto: 0,
    moneda: 'CLP',
    tipo: 'compra',
    frecuencia: 'Compra inicial',
    comprado: false,
    notas: 'Para dejar jardines y alojamiento impecables',
    createdAt: '2026-12-13',
  },
  {
    id: 'SHOP-5',
    nombre: 'Terasoft — Rango de abonados anual',
    categoria: 'Servicios / Software',
    cantidad: '1 rango anual',
    monto: 300,
    moneda: 'USD',
    tipo: 'gasto',
    frecuencia: 'Pago único anual',
    comprado: false,
    notas: 'Entrega de rango de abonados para plataforma de monitoreo',
    createdAt: '2026-12-13',
  },
]

const EMPTY_ACTA: ActaRecord = {
  fechaInstalacion: new Date().toISOString().slice(0, 10),
  tecnicos: '',
  panelSerial: '',
  camara1Serial: '',
  camara2Serial: '',
  sd1Info: 'MicroSD 64GB Industrial (>=30d)',
  sd2Info: 'MicroSD 64GB Industrial (>=30d)',
  receptorNombre: '',
  receptorCargo: 'Directora Jardín Infantil',
  receptorRut: '',
  observaciones:
    'Sistema instalado en caja informática, probado en línea con Central 24/7 vía 4G y recibido conforme.',
  requiereAdicionales: false,
  detalleAdicionales: '',
  firmaDataUrl: '',
  fotos: [],
}

const SILIA_SKU_PRESETS = [
  { sku: 'VT2000K', desc: 'Kit Smart Alarm Vetti (Panel + 1 PIR + 1 Mag + 1 Ctrl + Sirena + Bat 12V)' },
  { sku: 'VT2020A', desc: 'Sensor de Presencia PIR PET Inmune a Mascotas' },
  { sku: 'VT2022A', desc: 'Sensor Magnético de Apertura PLUS' },
  { sku: 'VT2016A', desc: 'Control Remoto 4 Botones con Pánico' },
  { sku: 'VT2019C', desc: 'Repetidor RF Bidireccional' },
  { sku: 'SIM-MULTI', desc: 'SIM Multicarrier Silia (US$ 2,30/mes)' },
  { sku: 'CAM-IP-OUT', desc: 'Cámara IP Exterior 1080p + MicroSD' },
]

function compressImageToDataUrl(file: File): Promise<string> {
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

export default function IntegraSantiagoHub() {
  const [userRole, setUserRole] = useState<'admin' | 'cuadrilla' | 'central' | null>(null)
  const [loggedCuadrilla, setLoggedCuadrilla] = useState<string>('')
  const [cuadrillaSelection, setCuadrillaSelection] = useState<string>(CUADRILLA_PRESETS[0])
  const [customCuadrillaInput, setCustomCuadrillaInput] = useState<string>('')
  const [authReady, setAuthReady] = useState(false)
  const [adminInput, setAdminInput] = useState('')
  const [authError, setAuthError] = useState('')

  const [activeTab, setActiveTab] = useState<'jardines' | 'silia' | 'reporte' | 'compras' | 'ia' | 'central' | 'kits'>('jardines')
  const [qrLightbox, setQrLightbox] = useState<{ label: string; src: string } | null>(null)
  const [preconfiguredKits, setPreconfiguredKits] = useState<PreconfiguredKit[]>([])
  const [kitsSearch, setKitsSearch] = useState('')
  const [kitsStatusFilter, setKitsStatusFilter] = useState<'todos' | 'disponibles' | 'vinculados' | 'incompletos'>('todos')
  const [kitsSort, setKitsSort] = useState<'recientes' | 'asc' | 'desc'>('recientes')
  const [kitsDateFilter, setKitsDateFilter] = useState<string>('')
  const [kitsPage, setKitsPage] = useState(1)
  const [newKitForm, setNewKitForm] = useState<{
    abonado: string
    simTipo: SimType
    simIccid: string
    panelMac: string
    notas: string
  }>({
    abonado: '',
    simTipo: 'propia_1100',
    simIccid: '',
    panelMac: '',
    notas: '',
  })
  const [centralFilter, setCentralFilter] = useState<'pendientes' | 'ingresados' | 'todos'>('pendientes')
  const [centralSearch, setCentralSearch] = useState('')
  const [gardens, setGardens] = useState<IntegraGarden[]>(INITIAL_INTEGRA_GARDENS)
  const [siliaItems, setSiliaItems] = useState<SiliaInventoryItem[]>([])
  const [shoppingItems, setShoppingItems] = useState<ShoppingExpenseItem[]>(INITIAL_SHOPPING_ITEMS)
  const [aiMessages, setAiMessages] = useState<Array<{ role: 'user' | 'assistant'; content: string }>>([
    {
      role: 'assistant',
      content:
        'Hola socio. Tengo todo el proyecto Integra Santiago (102 jardines, 33 Zona Roja, 2 Fases, Marcha Blanca, Silia, ProGarantía, Sebastián y licitaciones) + los datos en vivo de Supabase. Pregúntame lo que necesites o dime "anota que..." para guardar memoria compartida.',
    },
  ])
  const [aiInput, setAiInput] = useState('')
  const [aiLoading, setAiLoading] = useState(false)
  const [aiMemory, setAiMemory] = useState<AiMemoryNote[]>([])
  const [manualMemoryInput, setManualMemoryInput] = useState('')
  const [shoppingFilter, setShoppingFilter] = useState<'todos' | 'pendientes' | 'comprados'>('todos')
  const [newShopForm, setNewShopForm] = useState<{
    nombre: string
    categoria: ExpenseCategory
    cantidad: string
    monto: string
    moneda: 'CLP' | 'USD'
    tipo: 'compra' | 'gasto'
    frecuencia: string
    notas: string
  }>({
    nombre: '',
    categoria: 'Herramientas / Ferretería',
    cantidad: '1',
    monto: '',
    moneda: 'CLP',
    tipo: 'compra',
    frecuencia: 'Pago único',
    notas: '',
  })
  const [hydrated, setHydrated] = useState(false)

  // Filters
  const [search, setSearch] = useState('')
  const [comunaFilter, setComunaFilter] = useState('TODAS')
  const [cuadrillaFilter, setCuadrillaFilter] = useState<'TODAS' | 'Cuadrilla 1' | 'Cuadrilla 2'>('TODAS')
  const [statusFilter, setStatusFilter] = useState<'TODOS' | GardenStatus>('TODOS')
  const [priorityFilter, setPriorityFilter] = useState<'TODAS' | GardenPriority>('TODAS')
  const [sortBy, setSortBy] = useState<
    'instalados_primero' | 'pendientes_primero' | 'recientes' | 'numero' | 'comuna' | 'abonado'
  >('instalados_primero')

  // Selected Garden Modal
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [drawerTab, setDrawerTab] = useState<'ficha' | 'acta'>('ficha')
  const [draftGarden, setDraftGarden] = useState<IntegraGarden | null>(null)

  // Silia CRUD Form
  const [siliaSearch, setSiliaSearch] = useState('')
  const [siliaStatusFilter, setSiliaStatusFilter] = useState<'TODOS' | SiliaItemStatus>('TODOS')
  const [editingSiliaId, setEditingSiliaId] = useState<string | null>(null)
  const [siliaForm, setSiliaForm] = useState<Omit<SiliaInventoryItem, 'id'>>({
    lote: 'LOTE-01',
    sku: 'VT2000K',
    descripcion: SILIA_SKU_PRESETS[0].desc,
    serial: '',
    modalidad: 'comodato_12m',
    estado: 'bodega_providencia',
    cuadrilla: '',
    jardinId: '',
    jardinNombre: '',
    fechaEntrega: new Date().toISOString().slice(0, 10),
    observaciones: '',
  })

  const [copiedReport, setCopiedReport] = useState(false)
  const [reportDate, setReportDate] = useState<string>(new Date().toISOString().slice(0, 10))
  const [reportsByDate, setReportsByDate] = useState<Record<string, string>>({})
  const [reportScopeAll, setReportScopeAll] = useState<boolean>(false)
  const [showMobileFilters, setShowMobileFilters] = useState(false)
  const [toast, setToast] = useState<string | null>(null)
  const [cloudOnline, setCloudOnline] = useState<boolean>(false)
  const [syncingCloud, setSyncingCloud] = useState<boolean>(false)

  const syncFromCloud = async (silent = false) => {
    setSyncingCloud(true)
    const res = await loadCloudIntegraState()
    setCloudOnline(res.online)
    if (res.online) {
      setGardens(res.gardens)
      setSiliaItems(res.siliaItems)
      if (res.shoppingItems && res.shoppingItems.length > 0) {
        setShoppingItems(res.shoppingItems)
      }
      if (res.aiMemory) {
        setAiMemory(res.aiMemory)
      }
      if (res.preconfiguredKits) {
        setPreconfiguredKits(res.preconfiguredKits)
      }
      if (!silent) showToast('Sincronizado con la nube (Supabase).')
    } else if (!silent) {
      showToast('Sin conexión a nube — trabajando en modo local.')
    }
    setSyncingCloud(false)
  }

  const showToast = (msg: string) => {
    setToast(msg)
    setTimeout(() => setToast(null), 3200)
  }

  useEffect(() => {
    try {
      const savedRole = sessionStorage.getItem(AUTH_SESSION_KEY)
      const savedCrew =
        sessionStorage.getItem(CUADRILLA_SESSION_KEY) ||
        localStorage.getItem(CUADRILLA_SESSION_KEY) ||
        ''
      if (savedCrew) {
        setLoggedCuadrilla(savedCrew)
        if (CUADRILLA_PRESETS.includes(savedCrew)) {
          setCuadrillaSelection(savedCrew)
        } else {
          setCuadrillaSelection('__OTRA__')
          setCustomCuadrillaInput(savedCrew)
        }
      }
      if (savedRole === 'admin' || savedRole === 'cuadrilla' || savedRole === 'central') {
        setUserRole(savedRole)
        if (savedRole === 'central') setActiveTab('central')
      }
      const savedG = localStorage.getItem(STORAGE_GARDENS_KEY)
      if (savedG) {
        const parsed = JSON.parse(savedG) as IntegraGarden[]
        if (Array.isArray(parsed) && parsed.length >= 102) {
          setGardens(
            parsed.map((g, idx) => ({
              ...INITIAL_INTEGRA_GARDENS[idx],
              ...g,
              centroGestor: g.centroGestor || INITIAL_INTEGRA_GARDENS[idx]?.centroGestor || '',
              planCuadranteFono: g.planCuadranteFono || '',
            }))
          )
        }
      } else {
        const legacyG = localStorage.getItem(LEGACY_STORAGE_GARDENS_KEY)
        if (legacyG) {
          const parsedLegacy = JSON.parse(legacyG) as IntegraGarden[]
          if (Array.isArray(parsedLegacy) && parsedLegacy.length >= 102) {
            const byId = new Map(parsedLegacy.map((x) => [x.id, x]))
            setGardens(
              INITIAL_INTEGRA_GARDENS.map((fresh) => {
                const old = byId.get(fresh.id)
                if (!old) return fresh
                return {
                  ...old,
                  centroGestor: old.centroGestor || fresh.centroGestor,
                  prioridad: fresh.prioridad === 'zona_roja' ? 'zona_roja' : old.prioridad,
                  cuadrillaAsignada: fresh.cuadrillaAsignada,
                  planCuadranteFono: old.planCuadranteFono || '',
                }
              })
            )
          }
        }
      }
      const savedS = localStorage.getItem(STORAGE_SILIA_KEY)
      if (savedS) {
        const parsedS = JSON.parse(savedS) as SiliaInventoryItem[]
        if (Array.isArray(parsedS)) setSiliaItems(parsedS)
      }
      const savedR = localStorage.getItem(STORAGE_REPORTS_KEY)
      if (savedR) {
        const parsedR = JSON.parse(savedR) as Record<string, string>
        if (parsedR && typeof parsedR === 'object') setReportsByDate(parsedR)
      }
      const savedShop = localStorage.getItem(STORAGE_SHOPPING_KEY)
      if (savedShop) {
        const parsedShop = JSON.parse(savedShop) as ShoppingExpenseItem[]
        if (Array.isArray(parsedShop) && parsedShop.length > 0) setShoppingItems(parsedShop)
      }
      const savedMem = localStorage.getItem(STORAGE_AI_MEM_KEY)
      if (savedMem) {
        const parsedMem = JSON.parse(savedMem) as AiMemoryNote[]
        if (Array.isArray(parsedMem)) setAiMemory(parsedMem)
      }
    } catch {
      // Fallback to defaults
    } finally {
      setHydrated(true)
      setAuthReady(true)
      void syncFromCloud(true)
    }
  }, [])

  const handleAdminLogin = (e: React.FormEvent) => {
    e.preventDefault()
    if (adminInput.trim() === ADMIN_PASSCODE) {
      sessionStorage.setItem(AUTH_SESSION_KEY, 'admin')
      setUserRole('admin')
      setAdminInput('')
      setAuthError('')
    } else {
      setAuthError('Clave de administrador incorrecta.')
    }
  }

  const handleGuestLogin = () => {
    const chosen =
      cuadrillaSelection === '__OTRA__' ? customCuadrillaInput.trim() : cuadrillaSelection.trim()
    if (!chosen || chosen.length < 2) {
      setAuthError('Selecciona o escribe el nombre de tu cuadrilla antes de ingresar.')
      return
    }
    sessionStorage.setItem(AUTH_SESSION_KEY, 'cuadrilla')
    sessionStorage.setItem(CUADRILLA_SESSION_KEY, chosen)
    try {
      localStorage.setItem(CUADRILLA_SESSION_KEY, chosen)
    } catch {
      // ignore
    }
    setLoggedCuadrilla(chosen)
    setUserRole('cuadrilla')
    setActiveTab('jardines')
    setAuthError('')
  }

  const handleCentralLogin = () => {
    sessionStorage.setItem(AUTH_SESSION_KEY, 'central')
    setUserRole('central')
    setActiveTab('central')
    setAuthError('')
  }

  const quickUpdateGarden = (id: string, patch: Partial<IntegraGarden>, msg?: string) => {
    setGardens((prev) =>
      prev.map((g) => {
        if (g.id !== id) return g
        const updated: IntegraGarden = { ...g, ...patch, updatedAt: new Date().toISOString() }
        void saveCloudGarden(updated).then((ok) => setCloudOnline(ok))
        return updated
      })
    )
    if (msg) showToast(msg)
  }

  const handleLogout = () => {
    sessionStorage.removeItem(AUTH_SESSION_KEY)
    sessionStorage.removeItem(CUADRILLA_SESSION_KEY)
    setUserRole(null)
    setLoggedCuadrilla('')
    setSelectedId(null)
    setDraftGarden(null)
    setActiveTab('jardines')
  }

  useEffect(() => {
    if (selectedId) return
    const timer = setInterval(() => {
      void syncFromCloud(true)
    }, 30000)
    return () => clearInterval(timer)
  }, [selectedId])

  useEffect(() => {
    if (!hydrated) return
    try {
      localStorage.setItem(STORAGE_GARDENS_KEY, JSON.stringify(gardens))
    } catch {
      // Ignore quota
    }
  }, [gardens, hydrated])

  useEffect(() => {
    if (!hydrated) return
    try {
      localStorage.setItem(STORAGE_SILIA_KEY, JSON.stringify(siliaItems))
    } catch {
      // Ignore quota
    }
  }, [siliaItems, hydrated])

  useEffect(() => {
    if (!hydrated) return
    try {
      localStorage.setItem(STORAGE_REPORTS_KEY, JSON.stringify(reportsByDate))
    } catch {
      // Ignore quota
    }
  }, [reportsByDate, hydrated])

  useEffect(() => {
    if (!hydrated) return
    try {
      localStorage.setItem(STORAGE_SHOPPING_KEY, JSON.stringify(shoppingItems))
    } catch {
      // Ignore quota
    }
  }, [shoppingItems, hydrated])

  const updateShoppingAndSync = (next: ShoppingExpenseItem[]) => {
    setShoppingItems(next)
    void saveCloudShoppingList(next).then((ok) => setCloudOnline(ok))
  }

  const updateAiMemoryAndSync = (next: AiMemoryNote[]) => {
    setAiMemory(next)
    try {
      localStorage.setItem(STORAGE_AI_MEM_KEY, JSON.stringify(next))
    } catch {
      // ignore
    }
    void saveCloudAiMemory(next).then((ok) => setCloudOnline(ok))
  }

  const handleAskAssistant = async (overridePrompt?: string) => {
    const prompt = (overridePrompt ?? aiInput).trim()
    if (!prompt || aiLoading) return
    const nextHistory = [...aiMessages, { role: 'user' as const, content: prompt }]
    setAiMessages(nextHistory)
    if (!overridePrompt) setAiInput('')
    setAiLoading(true)

    const clickPendientes = gardens
      .filter((g) => (g.correosAppClick || '').trim().length > 0 && !g.appClickHabilitada)
      .map((g) => `#${g.numero} ${g.nombre} (${g.correosAppClick})`)
      .slice(0, 15)
    const extrasList = gardens
      .filter((g) => g.acta?.requiereAdicionales || (g.acta?.detalleAdicionales || '').trim().length > 0)
      .map((g) => `#${g.numero} ${g.nombre}: ${g.acta?.detalleAdicionales || 'Marcado'}`)
      .slice(0, 15)
    const pendingShop = shoppingItems
      .filter((s) => !s.comprado)
      .map((s) => `${s.nombre}${s.monto > 0 ? ` (${s.moneda} ${s.monto})` : ''}`)

    const liveSummary = [
      `Fecha actual: ${new Date().toISOString().slice(0, 10)}`,
      `Avance jardines: ${stats.instalados}/102 instalados | ${stats.enProceso} en proceso | ${stats.pendientes} pendientes | Zona Roja: ${stats.zonaRojaOk}/${stats.zonaRoja}`,
      `SIMs Multicarrier asignadas: ${stats.multicarrier}`,
      `Equipos en Planilla Silia: ${siliaItems.length}`,
      `Correos App Click pendientes de activar (${clickPendientes.length}): ${clickPendientes.join('; ') || 'Ninguno'}`,
      `Jardines con solicitud de elementos adicionales (${extrasList.length}): ${extrasList.join('; ') || 'Ninguno'}`,
      `Lista de compras/gastos pendientes (${pendingShop.length}): ${pendingShop.join(', ') || 'Todo comprado'}`,
    ].join('\n')

    try {
      const res = await fetch('/api/integra-santiago/assistant', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          message: prompt,
          history: aiMessages.slice(-8),
          liveSummary,
          memoryNotes: aiMemory,
        }),
      })
      const data = await res.json()
      if (!res.ok || data.error) {
        setAiMessages((prev) => [
          ...prev,
          { role: 'assistant', content: `No pude conectar con la IA: ${data.error || 'Error de servidor'}` },
        ])
      } else {
        setAiMessages((prev) => [...prev, { role: 'assistant', content: data.reply }])
        if (data.savedNote) {
          const newNote: AiMemoryNote = {
            id: `MEM-${Date.now()}`,
            text: data.savedNote,
            createdAt: new Date().toISOString().slice(0, 16).replace('T', ' '),
          }
          updateAiMemoryAndSync([newNote, ...aiMemory])
          showToast('Nota guardada en Memoria Compartida (Supabase).')
        }
      }
    } catch {
      setAiMessages((prev) => [
        ...prev,
        { role: 'assistant', content: 'Error de red al consultar el asistente IA.' },
      ])
    } finally {
      setAiLoading(false)
    }
  }

  const handleAddShoppingItem = (e: React.FormEvent) => {
    e.preventDefault()
    if (!newShopForm.nombre.trim()) {
      showToast('Ingresa el nombre del elemento o gasto.')
      return
    }
    const item: ShoppingExpenseItem = {
      id: `SHOP-${Date.now()}`,
      nombre: newShopForm.nombre.trim(),
      categoria: newShopForm.categoria,
      cantidad: newShopForm.cantidad.trim() || '1',
      monto: Number(newShopForm.monto) || 0,
      moneda: newShopForm.moneda,
      tipo: newShopForm.tipo,
      frecuencia: newShopForm.frecuencia.trim() || 'Pago único',
      comprado: false,
      notas: newShopForm.notas.trim(),
      createdAt: new Date().toISOString().slice(0, 10),
    }
    updateShoppingAndSync([item, ...shoppingItems])
    setNewShopForm({
      nombre: '',
      categoria: 'Herramientas / Ferretería',
      cantidad: '1',
      monto: '',
      moneda: 'CLP',
      tipo: 'compra',
      frecuencia: 'Pago único',
      notas: '',
    })
    showToast('Elemento agregado a Lista de Compras y Gastos.')
  }

  const comunas = useMemo(
    () => Array.from(new Set(gardens.map((g) => g.comuna))).sort(),
    [gardens]
  )

  const stats = useMemo(() => {
    const instalados = gardens.filter((g) => g.estado === 'instalado').length
    const enProceso = gardens.filter((g) => g.estado === 'en_proceso').length
    const pendientes = gardens.filter((g) => g.estado === 'pendiente').length
    const zonaRoja = gardens.filter((g) => g.prioridad === 'zona_roja').length
    const zonaRojaOk = gardens.filter(
      (g) => g.prioridad === 'zona_roja' && g.estado === 'instalado'
    ).length
    const multicarrier = gardens.filter((g) => g.simTipo === 'multicarrier_silia_230').length
    return { instalados, enProceso, pendientes, zonaRoja, zonaRojaOk, multicarrier }
  }, [gardens])

  const filteredGardens = useMemo(() => {
    const norm = (s: string) =>
      (s || '')
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .toLowerCase()

    // Tolerant word match: prefix/substring OR 1-typo/transposition for words >= 4 chars (e.g. "acroiris" -> "arcoiris")
    const isOneEditOrSwap = (a: string, b: string): boolean => {
      if (a === b) return true
      if (Math.abs(a.length - b.length) > 1) return false
      // Adjacent transposition check (e.g. acroiris vs arcoiris)
      if (a.length === b.length) {
        let diffs: number[] = []
        for (let i = 0; i < a.length; i++) {
          if (a[i] !== b[i]) diffs.push(i)
          if (diffs.length > 2) return false
        }
        if (diffs.length === 1) return true
        if (diffs.length === 2) {
          const [i, j] = diffs
          return j === i + 1 && a[i] === b[j] && a[j] === b[i]
        }
        return false
      }
      // 1 insertion/deletion
      const [shortStr, longStr] = a.length < b.length ? [a, b] : [b, a]
      let i = 0
      let j = 0
      let skipped = false
      while (i < shortStr.length && j < longStr.length) {
        if (shortStr[i] === longStr[j]) {
          i++
          j++
        } else if (!skipped) {
          skipped = true
          j++
        } else {
          return false
        }
      }
      return true
    }

    const tokens = norm(search.trim())
      .split(/\s+/)
      .filter(Boolean)

    const filtered = gardens.filter((g) => {
      if (comunaFilter !== 'TODAS' && g.comuna !== comunaFilter) return false
      if (cuadrillaFilter !== 'TODAS' && !g.cuadrillaAsignada.startsWith(cuadrillaFilter)) return false
      if (statusFilter === 'instalado' && g.estado !== 'instalado') return false
      if (statusFilter === 'pendiente' && g.estado === 'instalado') return false
      if (priorityFilter !== 'TODAS' && g.prioridad !== priorityFilter) return false
      if (tokens.length === 0) return true

      const haystack = norm(
        [
          `#${g.numero}`,
          g.id,
          g.nombre,
          g.comuna,
          g.direccion,
          g.entreCalles || '',
          g.descripcionInmueble || '',
          g.centroGestor || '',
          g.numeroAbonado || '',
          g.acta?.panelSerial || '',
          g.cuadrillaAsignada || '',
          g.planCuadrante || '',
        ].join(' ')
      )
      const words = haystack.split(/[^a-z0-9]+/).filter(Boolean)

      return tokens.every((tok) => {
        if (haystack.includes(tok)) return true
        if (tok.length >= 4) {
          return words.some((w) => {
            if (w.startsWith(tok)) return true
            if (w.length >= tok.length && isOneEditOrSwap(tok, w.slice(0, tok.length))) return true
            return isOneEditOrSwap(tok, w)
          })
        }
        return false
      })
    })

    const ts = (g: IntegraGarden) => (g.updatedAt ? new Date(g.updatedAt).getTime() || 0 : 0)
    return [...filtered].sort((a, b) => {
      if (sortBy === 'instalados_primero') {
        const aInst = a.estado === 'instalado' ? 1 : 0
        const bInst = b.estado === 'instalado' ? 1 : 0
        if (aInst !== bInst) return bInst - aInst
        if (aInst === 1) return ts(b) - ts(a)
        const aHasAb = a.numeroAbonado?.trim() ? 1 : 0
        const bHasAb = b.numeroAbonado?.trim() ? 1 : 0
        if (aHasAb !== bHasAb) return bHasAb - aHasAb
        return a.numero - b.numero
      }
      if (sortBy === 'pendientes_primero') {
        const aPend = a.estado !== 'instalado' ? 1 : 0
        const bPend = b.estado !== 'instalado' ? 1 : 0
        if (aPend !== bPend) return bPend - aPend
        const aZr = a.prioridad === 'zona_roja' ? 1 : 0
        const bZr = b.prioridad === 'zona_roja' ? 1 : 0
        if (aZr !== bZr) return bZr - aZr
        return a.numero - b.numero
      }
      if (sortBy === 'recientes') {
        const diff = ts(b) - ts(a)
        return diff !== 0 ? diff : a.numero - b.numero
      }
      if (sortBy === 'comuna') {
        const cmp = a.comuna.localeCompare(b.comuna, 'es')
        return cmp !== 0 ? cmp : a.nombre.localeCompare(b.nombre, 'es')
      }
      if (sortBy === 'abonado') {
        const aAb = (a.numeroAbonado || '').trim().toUpperCase()
        const bAb = (b.numeroAbonado || '').trim().toUpperCase()
        if (aAb && !bAb) return -1
        if (!aAb && bAb) return 1
        if (aAb && bAb) return aAb.localeCompare(bAb, 'es')
        return a.numero - b.numero
      }
      return a.numero - b.numero
    })
  }, [gardens, search, comunaFilter, cuadrillaFilter, statusFilter, priorityFilter, sortBy])

  const openGarden = (g: IntegraGarden, tab: 'ficha' | 'acta' = 'ficha') => {
    setSelectedId(g.id)
    setDrawerTab(tab)
    const baseActa = g.acta ? { ...g.acta, fotos: [...g.acta.fotos] } : { ...EMPTY_ACTA }
    if (!baseActa.tecnicos.trim() && loggedCuadrilla) {
      baseActa.tecnicos = loggedCuadrilla
    }
    setDraftGarden({
      ...g,
      zonas: g.zonas.map((z) => ({ ...z })),
      contactos: g.contactos.map((c) => ({ ...c })),
      acta: baseActa,
    })
  }

  const saveDraftGarden = (markInstalled = false) => {
    if (!draftGarden) return
    const hasSignature = Boolean((draftGarden.acta?.firmaDataUrl || '').trim())
    const effectiveMarkInstalled = markInstalled || (!isAdmin && hasSignature)
    if (effectiveMarkInstalled) {
      const abonado = (draftGarden.numeroAbonado || '').trim()
      const descInmueble = (draftGarden.descripcionInmueble || '').trim()
      const entreCalles = (draftGarden.entreCalles || '').trim()
      const recName = (draftGarden.acta?.receptorNombre || '').trim()
      const recCargo = (draftGarden.acta?.receptorCargo || '').trim()
      const firma = (draftGarden.acta?.firmaDataUrl || '').trim()
      if (abonado.length < 3) {
        setDrawerTab('ficha')
        showToast('EXCLUYENTE: Debes ingresar el N° de Abonado (ej. C871) antes de cerrar la orden como INSTALADO.')
        return
      }
      if (entreCalles.length < 4) {
        setDrawerTab('acta')
        showToast('EXCLUYENTE: Debes indicar Entre qué Calles se encuentra el inmueble (para Central / Tamara) antes de cerrar la orden.')
        return
      }
      if (descInmueble.length < 5) {
        setDrawerTab('acta')
        showToast('EXCLUYENTE: Debes ingresar la Descripción del Inmueble (para Central / Tamara) antes de cerrar la orden.')
        return
      }
      if (recName.length < 3 || recCargo.length < 2) {
        setDrawerTab('acta')
        showToast('EXCLUYENTE: Debes ingresar el Nombre Completo y Cargo (Directora / Encargada) antes de firmar y cerrar.')
        return
      }
      if (!firma) {
        setDrawerTab('acta')
        showToast('EXCLUYENTE: Falta la Firma Digital en pantalla de quien recibe conforme.')
        return
      }
    }
    const finalTecnicos =
      (draftGarden.acta?.tecnicos || '').trim() ||
      loggedCuadrilla ||
      (userRole === 'admin' ? 'Administración Gama' : '')
    const updated: IntegraGarden = {
      ...draftGarden,
      estado: effectiveMarkInstalled ? 'instalado' : draftGarden.estado,
      instaladoPorCuadrilla: effectiveMarkInstalled
        ? finalTecnicos || draftGarden.instaladoPorCuadrilla || ''
        : draftGarden.instaladoPorCuadrilla,
      acta: draftGarden.acta
        ? { ...draftGarden.acta, tecnicos: finalTecnicos || draftGarden.acta.tecnicos }
        : undefined,
      updatedAt: new Date().toISOString(),
    }
    setGardens((prev) => prev.map((g) => (g.id === updated.id ? updated : g)))
    setDraftGarden(updated)
    void saveCloudGarden(updated).then((ok) => setCloudOnline(ok))

    const panelSn = updated.acta?.panelSerial?.trim()
    if (effectiveMarkInstalled && panelSn) {
      setSiliaItems((prev) => {
        const exists = prev.find((i) => i.serial.toLowerCase() === panelSn.toLowerCase())
        if (exists) {
          const updatedSilia: SiliaInventoryItem = {
            ...exists,
            estado: 'instalado',
            jardinId: updated.id,
            jardinNombre: updated.nombre,
          }
          void saveCloudSiliaItem(updatedSilia)
          return prev.map((i) => (i.id === exists.id ? updatedSilia : i))
        }
        const createdSilia: SiliaInventoryItem = {
          id: `SIL-${Date.now()}`,
          lote: 'AUTO-ACTA',
          sku: 'VT2000K',
          descripcion: SILIA_SKU_PRESETS[0].desc,
          serial: panelSn,
          modalidad: 'comodato_12m',
          estado: 'instalado',
          cuadrilla: updated.cuadrillaAsignada || updated.acta?.tecnicos || '',
          jardinId: updated.id,
          jardinNombre: updated.nombre,
          fechaEntrega: updated.acta?.fechaInstalacion || new Date().toISOString().slice(0, 10),
          observaciones: 'Vinculado automáticamente desde Acta Digital',
        }
        void saveCloudSiliaItem(createdSilia)
        return [createdSilia, ...prev]
      })
    }

    showToast(
      effectiveMarkInstalled
        ? `✅ Jardín #${updated.numero} (${updated.nombre}) cerrado como INSTALADO y enviado a Revisión de Administración.`
        : `Cambios guardados en Jardín #${updated.numero}.`
    )
  }

  const handleFacadePhotoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    if (!draftGarden || !e.target.files?.length) return
    const file = e.target.files[0]
    try {
      const compressed = await compressImageToDataUrl(file)
      setDraftGarden({
        ...draftGarden,
        fotoFachadaDataUrl: compressed,
      })
      showToast('Foto de fachada del inmueble cargada para Central / Tamara.')
    } catch {
      showToast('No se pudo procesar la foto de fachada. Intenta nuevamente.')
    }
  }

  const handleCameraQrUpload = async (slot: 1 | 2, e: React.ChangeEvent<HTMLInputElement>) => {
    if (!draftGarden || !e.target.files?.length) return
    const file = e.target.files[0]
    try {
      const compressed = await compressImageToDataUrl(file)
      setDraftGarden({
        ...draftGarden,
        ...(slot === 1 ? { cam1QrPhotoDataUrl: compressed } : { cam2QrPhotoDataUrl: compressed }),
      })
      showToast(`Foto QR de Cámara ${slot} guardada (lista para escanear remotamente).`)
    } catch {
      showToast(`No se pudo procesar la foto QR de Cámara ${slot}.`)
    }
  }

  const handlePhotoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    if (!draftGarden || !e.target.files?.length) return
    const files = Array.from(e.target.files).slice(0, 3)
    const compressed: string[] = []
    for (const f of files) {
      try {
        compressed.push(await compressImageToDataUrl(f))
      } catch {
        // Skip failed image
      }
    }
    setDraftGarden({
      ...draftGarden,
      acta: {
        ...(draftGarden.acta || EMPTY_ACTA),
        fotos: [...(draftGarden.acta?.fotos || []), ...compressed].slice(0, 4),
      },
    })
  }

  const handleSaveSiliaItem = (e: React.FormEvent) => {
    e.preventDefault()
    if (!siliaForm.serial.trim()) {
      showToast('Ingresa el N° de Serie (SN) del equipo.')
      return
    }
    const matchedGarden = gardens.find((g) => g.id === siliaForm.jardinId)
    const payload: Omit<SiliaInventoryItem, 'id'> = {
      ...siliaForm,
      jardinNombre: matchedGarden ? `${matchedGarden.nombre} (${matchedGarden.comuna})` : '',
    }
    if (editingSiliaId) {
      const updatedItem: SiliaInventoryItem = { ...payload, id: editingSiliaId }
      setSiliaItems((prev) =>
        prev.map((item) => (item.id === editingSiliaId ? updatedItem : item))
      )
      void saveCloudSiliaItem(updatedItem).then((ok) => setCloudOnline(ok))
      setEditingSiliaId(null)
      showToast('Equipo Silia actualizado.')
    } else {
      const newItem: SiliaInventoryItem = { ...payload, id: `SIL-${Date.now()}` }
      setSiliaItems((prev) => [newItem, ...prev])
      void saveCloudSiliaItem(newItem).then((ok) => setCloudOnline(ok))
      showToast('Equipo agregado a Planilla Silia.')
    }
    setSiliaForm((prev) => ({ ...prev, serial: '', observaciones: '' }))
  }

  const handleEditSilia = (item: SiliaInventoryItem) => {
    setEditingSiliaId(item.id)
    setSiliaForm({
      lote: item.lote,
      sku: item.sku,
      descripcion: item.descripcion,
      serial: item.serial,
      modalidad: item.modalidad,
      estado: item.estado,
      cuadrilla: item.cuadrilla,
      jardinId: item.jardinId,
      jardinNombre: item.jardinNombre,
      fechaEntrega: item.fechaEntrega,
      observaciones: item.observaciones,
    })
  }

  const handleDeleteSilia = (id: string) => {
    setSiliaItems((prev) => prev.filter((i) => i.id !== id))
    void deleteCloudSiliaItem(id).then((ok) => setCloudOnline(ok))
    showToast('Registro eliminado de Planilla Silia.')
  }

  const filteredSilia = useMemo(() => {
    const q = siliaSearch.trim().toLowerCase()
    return siliaItems.filter((i) => {
      if (siliaStatusFilter !== 'TODOS' && i.estado !== siliaStatusFilter) return false
      if (!q) return true
      return (
        i.serial.toLowerCase().includes(q) ||
        i.sku.toLowerCase().includes(q) ||
        i.lote.toLowerCase().includes(q) ||
        i.jardinNombre.toLowerCase().includes(q) ||
        i.cuadrilla.toLowerCase().includes(q)
      )
    })
  }, [siliaItems, siliaSearch, siliaStatusFilter])

  const buildAutoReportForDate = (targetDate: string) => {
    const installedAll = gardens.filter((g) => g.estado === 'instalado')
    const dayInstalled = installedAll.filter((g) => g.acta?.fechaInstalacion === targetDate)
    const dayWithExtras = dayInstalled.filter(
      (g) => g.acta?.requiereAdicionales || (g.acta?.detalleAdicionales || '').trim().length > 0
    )
    const pct = ((stats.instalados / 102) * 100).toFixed(1)
    return [
      `Estimada Natashcha, junto con saludar, comparto informe diario de instalaciones, actas de recepción final y observaciones — Licitación Alarmas Integra RM Norponiente (ID 707429-39-LP26):`,
      ``,
      `• Fecha del informe: ${targetDate}`,
      `• Instalados en la jornada (${targetDate}): ${dayInstalled.length} jardín(es)`,
      `• Avance acumulado total: ${stats.instalados} de 102 jardines (${pct}%)`,
      `• En proceso: ${stats.enProceso} | Pendientes: ${stats.pendientes}`,
      `• Prioritarios Zona Roja: ${stats.zonaRojaOk} de ${stats.zonaRoja} completados`,
      ``,
      ...(dayInstalled.length > 0
        ? [
            `JARDINES INSTALADOS EL ${targetDate} (se adjuntan Actas de Recepción Final PDF):`,
            ...dayInstalled.map(
              (g) =>
                `  - #${g.numero} ${g.nombre} (${g.comuna}) · Cuadrilla: ${g.instaladoPorCuadrilla || g.acta?.tecnicos || g.cuadrillaAsignada} · Receptor: ${g.acta?.receptorNombre || 'Conforme'}${g.acta?.observaciones ? ` · Obs: ${g.acta.observaciones}` : ''}`
            ),
            ``,
          ]
        : [`(Sin instalaciones registradas aún para la fecha ${targetDate})`, ``]),
      ...(dayWithExtras.length > 0
        ? [
            `OBSERVACIONES DE ELEMENTOS ADICIONALES EN RECEPCIÓN FINAL (${dayWithExtras.length}):`,
            ...dayWithExtras.map(
              (g) =>
                `  - #${g.numero} ${g.nombre} (${g.comuna}): ${g.acta?.detalleAdicionales || 'Registrado en Acta PDF'}`
            ),
            ``,
          ]
        : []),
      `Atentamente,`,
      `Tomás E. Toro-Moreno Olavarría — Inversiones Gama SpA (Gama Seguridad)`,
    ].join('\n')
  }

  const currentReportText = useMemo(() => {
    if (Object.prototype.hasOwnProperty.call(reportsByDate, reportDate)) {
      return reportsByDate[reportDate]
    }
    return buildAutoReportForDate(reportDate)
  }, [reportsByDate, reportDate, gardens, stats])

  const handleExportJson = () => {
    const blob = new Blob(
      [JSON.stringify({ exportedAt: new Date().toISOString(), gardens, siliaItems }, null, 2)],
      { type: 'application/json' }
    )
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = `RESPALDO_INTEGRA_SANTIAGO_${new Date().toISOString().slice(0, 10)}.json`
    a.click()
    URL.revokeObjectURL(url)
    showToast('Respaldo JSON descargado.')
  }

  const handleImportJson = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    if (!file) return
    const reader = new FileReader()
    reader.onload = () => {
      try {
        const parsed = JSON.parse(String(reader.result || '{}'))
        if (Array.isArray(parsed.gardens) && parsed.gardens.length === 102) setGardens(parsed.gardens)
        if (Array.isArray(parsed.siliaItems)) setSiliaItems(parsed.siliaItems)
        showToast('Respaldo JSON restaurado correctamente.')
      } catch {
        showToast('Error: archivo JSON inválido.')
      }
    }
    reader.readAsText(file)
  }

  if (!authReady) {
    return (
      <div className="is-root" style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', minHeight: '100vh' }}>
        <div style={{ fontWeight: 700, color: '#0b2545', fontSize: '18px' }}>Cargando Gama Seguridad...</div>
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
          background: 'linear-gradient(155deg, #0b2545 0%, #163a6b 55%, #0f172a 100%)',
        }}
      >
        <div
          style={{
            width: '100%',
            maxWidth: '430px',
            background: '#ffffff',
            borderRadius: '20px',
            padding: '26px',
            boxShadow: '0 20px 50px rgba(0,0,0,0.35)',
          }}
        >
          <div style={{ textAlign: 'center', marginBottom: '20px' }}>
            <div
              style={{
                width: '54px',
                height: '54px',
                borderRadius: '14px',
                background: '#0b2545',
                color: '#60a5fa',
                display: 'inline-flex',
                alignItems: 'center',
                justifyContent: 'center',
                marginBottom: '10px',
              }}
            >
              <Shield size={30} />
            </div>
            <h1 style={{ fontSize: '21px', fontWeight: 800, color: '#0b2545' }}>
              GAMA SEGURIDAD
            </h1>
            <p style={{ fontSize: '14px', color: '#475569', marginTop: '4px' }}>
              Plataforma Terreno · Integra Santiago (102 Jardines)
            </p>
          </div>

          <div
            style={{
              background: '#f0fdf4',
              border: '1.5px solid #86efac',
              borderRadius: '14px',
              padding: '14px',
              marginBottom: '12px',
              display: 'flex',
              flexDirection: 'column',
              gap: '9px',
            }}
          >
            <div style={{ fontSize: '13px', fontWeight: 800, color: '#166534', textTransform: 'uppercase' }}>
              Acceso Terreno / Login de Cuadrilla
            </div>
            <p style={{ fontSize: '12.5px', color: '#334155', margin: 0 }}>
              Selecciona tu cuadrilla: cada jardín que instales quedará registrado automáticamente a tu nombre en las actas e informes diarios.
            </p>
            <select
              value={cuadrillaSelection}
              onChange={(e) => {
                setCuadrillaSelection(e.target.value)
                setAuthError('')
              }}
              className="is-select"
              style={{ background: '#ffffff' }}
            >
              {CUADRILLA_PRESETS.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
              <option value="__OTRA__">Otra cuadrilla / Escribir nombre...</option>
            </select>
            {cuadrillaSelection === '__OTRA__' && (
              <input
                value={customCuadrillaInput}
                onChange={(e) => {
                  setCustomCuadrillaInput(e.target.value)
                  setAuthError('')
                }}
                placeholder="Ej. Cuadrilla 4 — Nombre Técnico"
                className="is-input"
              />
            )}
            <button
              type="button"
              onClick={handleGuestLogin}
              className="is-btn is-btn-green"
              style={{ width: '100%' }}
            >
              <UserCheck size={18} />
              Ingresar con mi Cuadrilla
            </button>
          </div>

          <div
            style={{
              background: '#eef2ff',
              border: '1.5px solid #a5b4fc',
              borderRadius: '14px',
              padding: '14px',
              marginBottom: '14px',
            }}
          >
            <div style={{ fontSize: '13px', fontWeight: 800, color: '#3730a3', textTransform: 'uppercase', marginBottom: '4px' }}>
              Central de Monitoreo · Tamara Zamora
            </div>
            <p style={{ fontSize: '12.5px', color: '#334155', marginBottom: '10px' }}>
              Expedientes nuevos abonados para ingreso a <strong>SCORPION MONITORING SOFTWARE</strong> y activación App Click.
            </p>
            <button
              type="button"
              onClick={handleCentralLogin}
              className="is-btn"
              style={{ width: '100%', background: '#4f46e5', color: '#ffffff' }}
            >
              <ClipboardCheck size={18} />
              Entrar como Central / Monitoras
            </button>
          </div>

          <form
            onSubmit={handleAdminLogin}
            style={{
              background: '#f8fafc',
              border: '1.5px solid #cbd5e1',
              borderRadius: '14px',
              padding: '16px',
              display: 'flex',
              flexDirection: 'column',
              gap: '10px',
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: '6px', fontSize: '13px', fontWeight: 800, color: '#0b2545', textTransform: 'uppercase' }}>
              <Lock size={15} /> Acceso Administrador (Control Total)
            </div>
            <input
              type="password"
              value={adminInput}
              onChange={(e) => {
                setAdminInput(e.target.value)
                setAuthError('')
              }}
              placeholder="Ingresa clave de administrador"
              className="is-input"
              autoComplete="current-password"
            />
            {authError && (
              <div style={{ fontSize: '13px', fontWeight: 700, color: '#be123c' }}>{authError}</div>
            )}
            <button type="submit" className="is-btn is-btn-blue" style={{ width: '100%' }}>
              <Lock size={17} />
              Ingresar como Administrador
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
      {toast && <div className="is-toast">{toast}</div>}

      {/* Header */}
      <header className="is-header">
        <div className="is-container">
          <div className="is-header-row">
            <div>
              <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
                <Shield size={24} color="#60a5fa" />
                <h1 className="is-title">GAMA SEGURIDAD · Integra Santiago (102 Jardines)</h1>
                {userRole === 'cuadrilla' && loggedCuadrilla && (
                  <span
                    style={{
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: '5px',
                      padding: '4px 10px',
                      borderRadius: '999px',
                      background: 'rgba(16,185,129,0.22)',
                      border: '1px solid rgba(110,231,183,0.65)',
                      color: '#d1fae5',
                      fontSize: '12px',
                      fontWeight: 800,
                    }}
                  >
                    <UserCheck size={14} /> {loggedCuadrilla}
                  </span>
                )}
                <button
                  type="button"
                  onClick={() => void syncFromCloud(false)}
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '6px',
                    padding: '4px 10px',
                    borderRadius: '999px',
                    border: '1px solid rgba(255,255,255,0.25)',
                    background: cloudOnline ? 'rgba(16,185,129,0.22)' : 'rgba(245,158,11,0.22)',
                    color: cloudOnline ? '#a7f3d0' : '#fde68a',
                    fontSize: '12px',
                    fontWeight: 700,
                    cursor: 'pointer',
                  }}
                >
                  <Signal size={13} />
                  {syncingCloud ? 'Sincronizando...' : cloudOnline ? 'Nube Activa' : 'Modo Local'}
                </button>
                <span
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '5px',
                    padding: '4px 10px',
                    borderRadius: '999px',
                    background: isAdmin ? 'rgba(59,130,246,0.28)' : 'rgba(16,185,129,0.28)',
                    color: '#ffffff',
                    fontSize: '12px',
                    fontWeight: 800,
                  }}
                >
                  {isAdmin ? <Lock size={12} /> : <UserCheck size={12} />}
                  {isAdmin ? 'ADMIN' : isCentral ? 'CENTRAL / TAMARA' : 'CUADRILLA'}
                </span>
                <a
                  href="https://notebook.google.com/notebook/961a3757-1a0b-4775-894c-c5f5ceab24ad?pli=1"
                  target="_blank"
                  rel="noopener noreferrer"
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '6px',
                    padding: '5px 11px',
                    borderRadius: '999px',
                    background: 'linear-gradient(135deg, #4f46e5, #0ea5e9)',
                    border: '1px solid rgba(255,255,255,0.35)',
                    color: '#ffffff',
                    fontSize: '12px',
                    fontWeight: 800,
                    textDecoration: 'none',
                    cursor: 'pointer',
                  }}
                  title="Abrir Asistente Técnico IA Vetti + BEAT + Click (25 manuales oficiales)"
                >
                  <Sparkles size={13} />
                  Soporte IA Vetti
                  <ExternalLink size={12} />
                </a>
                <a
                  href="/cds-providencia"
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '6px',
                    padding: '5px 11px',
                    borderRadius: '999px',
                    background: 'linear-gradient(135deg, #059669, #0d9488)',
                    border: '1px solid rgba(255,255,255,0.38)',
                    color: '#ffffff',
                    fontSize: '12px',
                    fontWeight: 800,
                    textDecoration: 'none',
                    cursor: 'pointer',
                  }}
                  title="Cambiar al portal operativo CDS Providencia (25 Establecimientos · ID 552975-84-LE26)"
                >
                  <Building2 size={13} />
                  CDS Providencia (25)
                </a>
                <button
                  type="button"
                  onClick={handleLogout}
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '5px',
                    padding: '4px 10px',
                    borderRadius: '999px',
                    border: '1px solid rgba(255,255,255,0.3)',
                    background: 'rgba(255,255,255,0.1)',
                    color: '#e2e8f0',
                    fontSize: '12px',
                    fontWeight: 700,
                    cursor: 'pointer',
                  }}
                >
                  <LogOut size={12} />
                  Salir
                </button>
              </div>
              <p className="is-subtitle">
                Base: General Holley 2326, Providencia · ID 707429-39-LP26 · Actas Digitales, CRUD Silia y Despacho Jurisdiccional
              </p>
            </div>
            {isAdmin && (
              <div className="is-desktop-only" style={{ display: 'flex', flexWrap: 'wrap', gap: '10px' }}>
                <button onClick={() => exportGardensToExcel(gardens)} className="is-btn is-btn-green">
                  <FileSpreadsheet size={18} />
                  Excel 102 Jardines
                </button>
                <button onClick={() => exportSiliaInventoryToExcel(siliaItems)} className="is-btn is-btn-outline-white">
                  <Package size={18} />
                  Excel Planilla Silia
                </button>
              </div>
            )}
          </div>

          <div className="is-desktop-tabs" style={isAdmin ? { display: 'none' } : undefined}>
            {isCentral ? (
              <>
                <button
                  onClick={() => setActiveTab('central')}
                  className={`is-tab ${activeTab === 'central' ? 'active' : ''}`}
                >
                  <ClipboardCheck size={18} />
                  Expedientes Scorpion · Tamara ({gardens.filter((g) => g.ingresadoScorpion).length}/102)
                </button>
                <button
                  onClick={() => setActiveTab('jardines')}
                  className={`is-tab ${activeTab === 'jardines' ? 'active' : ''}`}
                >
                  <Building2 size={18} />
                  Vista 102 Jardines ({stats.instalados}/102)
                </button>
              </>
            ) : (
              <button
                onClick={() => setActiveTab('jardines')}
                className={`is-tab ${activeTab === 'jardines' ? 'active' : ''}`}
              >
                <Building2 size={18} />
                102 Jardines + Actas Draw ({stats.instalados}/102)
              </button>
            )}
          </div>
        </div>
      </header>

      <main className="is-container">
        <div className={isAdmin ? 'is-admin-shell' : ''}>
          {isAdmin && (
            <aside className="is-sidebar" aria-label="Menú Administrador">
              <div className="is-sidebar-title">Panel Administrador</div>
              <button
                type="button"
                onClick={() => setActiveTab('jardines')}
                className={`is-sidebar-btn ${activeTab === 'jardines' ? 'active' : ''}`}
              >
                <span style={{ display: 'inline-flex', alignItems: 'center', gap: '8px' }}>
                  <Building2 size={17} /> 102 Jardines
                </span>
                <span className="is-sidebar-pill">{stats.instalados}/102</span>
              </button>
              <button
                type="button"
                onClick={() => setActiveTab('kits')}
                className={`is-sidebar-btn ${activeTab === 'kits' ? 'active' : ''}`}
              >
                <span style={{ display: 'inline-flex', alignItems: 'center', gap: '8px' }}>
                  <Package size={17} color="#34d399" /> Kits Listos (Taller)
                </span>
                <span className="is-sidebar-pill">{preconfiguredKits.length}</span>
              </button>
              <button
                type="button"
                onClick={() => setActiveTab('central')}
                className={`is-sidebar-btn ${activeTab === 'central' ? 'active' : ''}`}
              >
                <span style={{ display: 'inline-flex', alignItems: 'center', gap: '8px' }}>
                  <Shield size={17} color="#a5b4fc" /> Central / Scorpion
                </span>
                <span className="is-sidebar-pill">
                  {gardens.filter((g) => g.ingresadoScorpion).length}/102
                </span>
              </button>
              <button
                type="button"
                onClick={() => setActiveTab('compras')}
                className={`is-sidebar-btn ${activeTab === 'compras' ? 'active' : ''}`}
              >
                <span style={{ display: 'inline-flex', alignItems: 'center', gap: '8px' }}>
                  <ShoppingCart size={17} /> Compras y Gastos
                </span>
                <span className="is-sidebar-pill">
                  {shoppingItems.filter((i) => !i.comprado).length}
                </span>
              </button>
              <button
                type="button"
                onClick={() => setActiveTab('reporte')}
                className={`is-sidebar-btn ${activeTab === 'reporte' ? 'active' : ''}`}
              >
                <span style={{ display: 'inline-flex', alignItems: 'center', gap: '8px' }}>
                  <ClipboardCheck size={17} /> Informes por Día
                </span>
                <span className="is-sidebar-pill">{Object.keys(reportsByDate).length}</span>
              </button>
              <button
                type="button"
                onClick={() => setActiveTab('silia')}
                className={`is-sidebar-btn ${activeTab === 'silia' ? 'active' : ''}`}
              >
                <span style={{ display: 'inline-flex', alignItems: 'center', gap: '8px' }}>
                  <Package size={17} /> Planilla Silia
                </span>
                <span className="is-sidebar-pill">{siliaItems.length}</span>
              </button>
              <button
                type="button"
                onClick={() => setActiveTab('ia')}
                className={`is-sidebar-btn ${activeTab === 'ia' ? 'active' : ''}`}
                style={activeTab === 'ia' ? undefined : { background: 'rgba(16, 185, 129, 0.16)', borderColor: 'rgba(52, 211, 153, 0.35)' }}
              >
                <span style={{ display: 'inline-flex', alignItems: 'center', gap: '8px' }}>
                  <Sparkles size={17} color="#6ee7b7" /> Socio IA (Memoria)
                </span>
                <span className="is-sidebar-pill">{aiMemory.length}</span>
              </button>
            </aside>
          )}
          <div style={{ minWidth: 0 }}>
        {/* KPI Strip */}
        <div className="is-kpi-grid">
          <div className="is-kpi green">
            <div className="is-kpi-label">Instalados</div>
            <div className="is-kpi-val" style={{ color: '#047857' }}>
              {stats.instalados} <span style={{ fontSize: '18px', color: '#64748b' }}>/ 102</span>
            </div>
          </div>
          <div className="is-kpi hide-mobile">
            <div className="is-kpi-label">Pendientes de Instalación</div>
            <div className="is-kpi-val">{stats.pendientes + stats.enProceso}</div>
          </div>
          <div className="is-kpi rose">
            <div className="is-kpi-label">Zona Roja</div>
            <div className="is-kpi-val" style={{ color: '#be123c' }}>
              {stats.zonaRojaOk}/{stats.zonaRoja}
            </div>
          </div>
          <div className="is-kpi sky hide-mobile">
            <div className="is-kpi-label">SIM Multicarrier</div>
            <div className="is-kpi-val" style={{ color: '#0369a1' }}>{stats.multicarrier}</div>
          </div>
        </div>

        {/* TAB 1: 102 GARDENS */}
        {activeTab === 'jardines' && (
          <div>
            <div className="is-filters-bar">
              <div style={{ display: 'flex', gap: '10px', alignItems: 'center' }}>
                <input
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Buscar jardín, comuna o dirección..."
                  className="is-input"
                  style={{ flex: 1 }}
                />
                <button
                  type="button"
                  onClick={() => setShowMobileFilters((v) => !v)}
                  className="is-btn is-btn-light is-mobile-only"
                >
                  <Filter size={18} />
                  Filtros
                </button>
              </div>
              <div className={`is-filters-grid ${showMobileFilters ? '' : 'is-desktop-only'}`}>
                <select
                  value={cuadrillaFilter}
                  onChange={(e) =>
                    setCuadrillaFilter(e.target.value as 'TODAS' | 'Cuadrilla 1' | 'Cuadrilla 2')
                  }
                  className="is-select"
                >
                  <option value="TODAS">Todas las cuadrillas</option>
                  <option value="Cuadrilla 1">Cuadrilla 1</option>
                  <option value="Cuadrilla 2">Cuadrilla 2</option>
                </select>
                <select
                  value={comunaFilter}
                  onChange={(e) => setComunaFilter(e.target.value)}
                  className="is-select"
                >
                  <option value="TODAS">Todas las comunas (31)</option>
                  {comunas.map((c) => (
                    <option key={c} value={c}>{c}</option>
                  ))}
                </select>
                <select
                  value={statusFilter}
                  onChange={(e) => setStatusFilter(e.target.value as 'TODOS' | GardenStatus)}
                  className="is-select"
                >
                  <option value="TODOS">Todos los estados</option>
                  <option value="pendiente">Pendiente de Instalación</option>
                  <option value="instalado">Instalado</option>
                </select>
                <select
                  value={priorityFilter}
                  onChange={(e) => setPriorityFilter(e.target.value as 'TODAS' | GardenPriority)}
                  className="is-select"
                >
                  <option value="TODAS">Todas las prioridades</option>
                  <option value="zona_roja">Zona Roja (33)</option>
                  <option value="estandar">Estándar</option>
                  <option value="vacaciones_post13">Vacaciones Post-13</option>
                </select>
                <select
                  value={sortBy}
                  onChange={(e) =>
                    setSortBy(
                      e.target.value as
                        | 'instalados_primero'
                        | 'pendientes_primero'
                        | 'recientes'
                        | 'numero'
                        | 'comuna'
                        | 'abonado'
                    )
                  }
                  className="is-select"
                  aria-label="Ordenar jardines"
                >
                  <option value="instalados_primero">Orden: Instalados primero</option>
                  <option value="pendientes_primero">Orden: Pendientes primero</option>
                  <option value="recientes">Orden: Últimos actualizados</option>
                  <option value="abonado">Orden: N° Abonado</option>
                  <option value="comuna">Orden: Comuna (A-Z)</option>
                  <option value="numero">Orden: N° Jardín (1-102)</option>
                </select>
              </div>
              <div style={{ fontSize: '13px', fontWeight: 700, color: '#475569' }}>
                Mostrando {filteredGardens.length} de 102 jardines · Busca por nombre, comuna, Día (ej. &quot;Día 1&quot;), Centro Gestor o Abonado
              </div>
            </div>

            <div className="is-cards-grid">
              {filteredGardens.map((g) => (
                <div key={g.id} className="is-card">
                  <div>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: '10px' }}>
                      <div>
                        <div style={{ fontSize: '13px', fontWeight: 700, color: '#1d4ed8' }}>
                          #{g.numero} · {g.id}
                          {g.centroGestor ? ` · CG ${g.centroGestor}` : ''}
                          {g.numeroAbonado ? ` · Abonado ${g.numeroAbonado}` : ''}
                        </div>
                        <h3 className="is-card-title">{g.nombre}</h3>
                        {g.cuadrillaAsignada && (
                          <div style={{ fontSize: '12px', fontWeight: 700, color: '#047857', marginTop: '2px' }}>
                            {g.cuadrillaAsignada}
                          </div>
                        )}
                      </div>
                      <span
                        className={`is-badge ${
                          g.estado === 'instalado'
                            ? 'is-badge-instalado'
                            : 'is-badge-pendiente'
                        }`}
                      >
                        {g.estado === 'instalado' ? 'INSTALADO' : 'PENDIENTE DE INSTALACIÓN'}
                      </span>
                    </div>

                    <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px', marginTop: '10px' }}>
                      <span className="is-badge is-badge-comuna">{g.comuna}</span>
                      {g.prioridad === 'zona_roja' && (
                        <span className="is-badge is-badge-roja">
                          <AlertTriangle size={13} /> ZONA ROJA
                        </span>
                      )}
                      {g.prioridad === 'vacaciones_post13' && (
                        <span className="is-badge is-badge-post13">POST-13 VACACIONES</span>
                      )}
                      {g.simTipo === 'multicarrier_silia_230' && (
                        <span className="is-badge is-badge-sim">
                          <Signal size={13} /> SIM Multicarrier
                        </span>
                      )}
                      {g.appClickHabilitada ? (
                        <span className="is-badge is-badge-instalado">App Click OK</span>
                      ) : g.correosAppClick ? (
                        <span className="is-badge is-badge-proceso">Activar Click</span>
                      ) : null}
                      {g.acta?.requiereAdicionales && (
                        <span className="is-badge is-badge-post13">+ Adicionales</span>
                      )}
                      {(g.camarasAsociadas || g.cam1StreamUrl) && (
                        <span className="is-badge" style={{ background: '#dbeafe', color: '#1d4ed8', border: '1px solid #93c5fd' }}>
                          <Camera size={13} /> Cámaras 24/7
                        </span>
                      )}
                      {(['IS-060', 'IS-066', 'IS-072', 'IS-085'].includes(g.id) || (g.cuadrillaAsignada || '').includes('EN OBRA')) && (
                        <span
                          className="is-badge"
                          style={{
                            background: '#fef3c7',
                            color: '#92400e',
                            border: '1.5px solid #f59e0b',
                            fontWeight: 900,
                          }}
                        >
                          🚧 EN OBRA · POSPUESTO (NO VISITAR)
                        </span>
                      )}
                    </div>

                    {(['IS-060', 'IS-066', 'IS-072', 'IS-085'].includes(g.id) || (g.cuadrillaAsignada || '').includes('EN OBRA')) && (
                      <div
                        style={{
                          marginTop: '8px',
                          padding: '7px 10px',
                          borderRadius: '8px',
                          background: '#fffbeb',
                          border: '1.5px solid #f59e0b',
                          color: '#92400e',
                          fontSize: '12.5px',
                          fontWeight: 800,
                        }}
                      >
                        🚧 JARDÍN EN OBRA — POSPUESTO HASTA AVISO DE JUAN PABLO TORO ({g.id === 'IS-066' ? 'hasta 31-03-2027' : g.id === 'IS-072' ? 'hasta 15-02-2027' : g.id === 'IS-060' ? 'hasta 27-02-2027' : 'hasta 16-03-2027'}). NO INCLUIR EN RUTA.
                      </div>
                    )}

                    <p style={{ marginTop: '10px', fontSize: '15px', color: '#334155', fontWeight: 500 }}>
                      {g.direccion}
                    </p>

                    <div className="is-dispatch-box">
                      <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                        <Phone size={15} color="#059669" />
                        <span>
                          {g.seguridadCiudadanaNombre}:{' '}
                          <a href={`tel:${g.seguridadCiudadanaFono.replace(/\s+/g, '')}`} className="is-tel-link">
                            {g.seguridadCiudadanaFono}
                          </a>
                        </span>
                      </div>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                        <Shield size={15} color="#1d4ed8" />
                        <span>
                          {g.comisariaJurisdiccional}
                          {g.planCuadrante ? ` · ${g.planCuadrante}` : ''}
                          {g.planCuadranteFono ? (
                            <>
                              {' '}
                              <a href={`tel:${g.planCuadranteFono.replace(/\s+/g, '')}`} className="is-tel-link">
                                {g.planCuadranteFono}
                              </a>
                            </>
                          ) : null}
                        </span>
                      </div>
                    </div>
                  </div>

                  <div className="is-card-actions">
                    <a
                      href={g.googleMapsUrl}
                      target="_blank"
                      rel="noreferrer"
                      className="is-btn is-btn-light"
                    >
                      <MapPin size={17} color="#e11d48" />
                      Maps
                      <ExternalLink size={14} />
                    </a>
                    <button onClick={() => openGarden(g, 'ficha')} className="is-btn is-btn-light">
                      <Edit3 size={17} color="#1d4ed8" />
                      Ficha
                    </button>
                    {(g.camarasAsociadas || g.cam1StreamUrl || g.numeroAbonado) && (
                      <a
                        href={`/video-verificacion?abonado=${encodeURIComponent(g.numeroAbonado || '')}&id=${encodeURIComponent(g.id)}`}
                        target="_blank"
                        rel="noreferrer"
                        className="is-btn"
                        style={{
                          background: g.camarasAsociadas || g.cam1StreamUrl ? '#0f172a' : '#f1f5f9',
                          color: g.camarasAsociadas || g.cam1StreamUrl ? '#ffffff' : '#334155',
                          border: '1px solid #cbd5e1',
                          textDecoration: 'none',
                        }}
                      >
                        <Camera size={16} />
                        Cámaras
                      </a>
                    )}
                    <button
                      onClick={() => openGarden(g, 'acta')}
                      className="is-btn is-btn-green is-btn-primary-full"
                    >
                      <FileText size={17} />
                      {g.acta?.firmaDataUrl ? 'Ver / PDF Acta' : 'Firmar Acta'}
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* TAB 2: SILIA INVENTORY CRUD */}
        {activeTab === 'silia' && (
          <div>
            <form onSubmit={handleSaveSiliaItem} className="is-panel">
              <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '14px' }}>
                <h2 style={{ fontSize: '19px', fontWeight: 800, color: '#0b2545' }}>
                  {editingSiliaId ? 'Editar Equipo — Planilla Silia' : 'Ingresar Equipo a Planilla Silia (CRUD)'}
                </h2>
                {editingSiliaId && (
                  <button
                    type="button"
                    onClick={() => setEditingSiliaId(null)}
                    className="is-btn is-btn-light"
                  >
                    Cancelar edición
                  </button>
                )}
              </div>

              <div
                style={{
                  display: 'grid',
                  gridTemplateColumns: 'repeat(auto-fit, minmax(230px, 1fr))',
                  gap: '14px',
                }}
              >
                <div>
                  <label className="is-label">Lote Silia</label>
                  <input
                    value={siliaForm.lote}
                    onChange={(e) => setSiliaForm({ ...siliaForm, lote: e.target.value })}
                    className="is-input"
                  />
                </div>
                <div>
                  <label className="is-label">SKU / Tipo</label>
                  <select
                    value={siliaForm.sku}
                    onChange={(e) => {
                      const preset = SILIA_SKU_PRESETS.find((p) => p.sku === e.target.value)
                      setSiliaForm({
                        ...siliaForm,
                        sku: e.target.value,
                        descripcion: preset ? preset.desc : siliaForm.descripcion,
                      })
                    }}
                    className="is-select"
                  >
                    {SILIA_SKU_PRESETS.map((p) => (
                      <option key={p.sku} value={p.sku}>
                        {p.sku} — {p.desc.slice(0, 34)}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="is-label">N° de Serie (SN) *</label>
                  <input
                    value={siliaForm.serial}
                    onChange={(e) => setSiliaForm({ ...siliaForm, serial: e.target.value })}
                    placeholder="Ej. VT2000-26120001"
                    className="is-input"
                  />
                </div>
                <div>
                  <label className="is-label">Modalidad</label>
                  <select
                    value={siliaForm.modalidad}
                    onChange={(e) =>
                      setSiliaForm({ ...siliaForm, modalidad: e.target.value as SiliaModalidad })
                    }
                    className="is-select"
                  >
                    <option value="comodato_12m">Comodato 12 meses (Silia)</option>
                    <option value="consignacion">Consignación / Reserva</option>
                    <option value="compra_directa">Compra Directa</option>
                  </select>
                </div>
                <div>
                  <label className="is-label">Estado Actual</label>
                  <select
                    value={siliaForm.estado}
                    onChange={(e) =>
                      setSiliaForm({ ...siliaForm, estado: e.target.value as SiliaItemStatus })
                    }
                    className="is-select"
                  >
                    <option value="bodega_providencia">Bodega Providencia (Gral. Holley)</option>
                    <option value="en_cuadrilla">En Cuadrilla</option>
                    <option value="instalado">Instalado en Jardín</option>
                    <option value="reserva_24h">Stock Reserva 24h</option>
                    <option value="garantia">En Garantía / Recambio</option>
                  </select>
                </div>
                <div>
                  <label className="is-label">Cuadrilla Responsable</label>
                  <input
                    value={siliaForm.cuadrilla}
                    onChange={(e) => setSiliaForm({ ...siliaForm, cuadrilla: e.target.value })}
                    placeholder="Ej. Tomás / Andrés / Silia"
                    className="is-input"
                  />
                </div>
                <div>
                  <label className="is-label">Asignar a Jardín</label>
                  <select
                    value={siliaForm.jardinId}
                    onChange={(e) => setSiliaForm({ ...siliaForm, jardinId: e.target.value })}
                    className="is-select"
                  >
                    <option value="">— Sin asignar (en bodega) —</option>
                    {gardens.map((g) => (
                      <option key={g.id} value={g.id}>
                        #{g.numero} {g.nombre} ({g.comuna})
                      </option>
                    ))}
                  </select>
                </div>
                <div style={{ display: 'flex', alignItems: 'flex-end' }}>
                  <button type="submit" className="is-btn is-btn-blue" style={{ width: '100%' }}>
                    <Plus size={18} />
                    {editingSiliaId ? 'Actualizar Registro' : 'Agregar a Planilla Silia'}
                  </button>
                </div>
              </div>
            </form>

            <div className="is-panel">
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: '12px', marginBottom: '16px', alignItems: 'center' }}>
                <input
                  value={siliaSearch}
                  onChange={(e) => setSiliaSearch(e.target.value)}
                  placeholder="Buscar por serial, SKU, lote o jardín..."
                  className="is-input"
                  style={{ maxWidth: '340px' }}
                />
                <select
                  value={siliaStatusFilter}
                  onChange={(e) => setSiliaStatusFilter(e.target.value as 'TODOS' | SiliaItemStatus)}
                  className="is-select"
                  style={{ maxWidth: '240px' }}
                >
                  <option value="TODOS">Todos los estados</option>
                  <option value="bodega_providencia">Bodega Providencia</option>
                  <option value="en_cuadrilla">En Cuadrilla</option>
                  <option value="instalado">Instalado</option>
                  <option value="reserva_24h">Reserva 24h</option>
                  <option value="garantia">Garantía</option>
                </select>
                <span style={{ fontSize: '14px', color: '#475569', fontWeight: 600 }}>
                  Mostrando {filteredSilia.length} de {siliaItems.length} equipos
                </span>
              </div>

              <div style={{ overflowX: 'auto' }}>
                <table className="is-table">
                  <thead>
                    <tr>
                      <th>Lote</th>
                      <th>SKU</th>
                      <th>Serial (SN)</th>
                      <th>Modalidad</th>
                      <th>Estado</th>
                      <th>Jardín / Cuadrilla</th>
                      <th style={{ textAlign: 'right' }}>Acciones</th>
                    </tr>
                  </thead>
                  <tbody>
                    {filteredSilia.length === 0 ? (
                      <tr>
                        <td colSpan={7} style={{ textAlign: 'center', padding: '28px', color: '#64748b' }}>
                          Aún no hay equipos cargados en la Planilla Silia. Agrégalos arriba o firma un Acta Digital para vincular automáticamente el Panel SN.
                        </td>
                      </tr>
                    ) : (
                      filteredSilia.map((item) => (
                        <tr key={item.id}>
                          <td style={{ fontWeight: 700 }}>{item.lote}</td>
                          <td style={{ fontFamily: 'monospace', fontWeight: 700, color: '#1d4ed8' }}>{item.sku}</td>
                          <td style={{ fontFamily: 'monospace', fontWeight: 800 }}>{item.serial}</td>
                          <td>{item.modalidad}</td>
                          <td>
                            <span className="is-badge is-badge-instalado">
                              {item.estado.replace('_', ' ')}
                            </span>
                          </td>
                          <td>{item.jardinNombre || item.cuadrilla || '—'}</td>
                          <td style={{ textAlign: 'right' }}>
                            <button
                              onClick={() => handleEditSilia(item)}
                              className="is-btn is-btn-light"
                              style={{ marginRight: '6px' }}
                            >
                              <Edit3 size={15} />
                            </button>
                            <button
                              onClick={() => handleDeleteSilia(item.id)}
                              className="is-btn is-btn-light"
                              style={{ color: '#be123c' }}
                            >
                              <Trash2 size={15} />
                            </button>
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        )}

        {/* TAB 3: ADMIN REPORT, DOCUMENTS & OBSERVATIONS */}
        {activeTab === 'reporte' && isAdmin && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(340px, 1fr))', gap: '20px' }}>
              <div className="is-panel">
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '10px', flexWrap: 'wrap', marginBottom: '12px' }}>
                  <h2 style={{ fontSize: '18px', fontWeight: 800, color: '#0b2545' }}>
                    Informes por Día (Modificables · Solo Admin)
                  </h2>
                  <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap', alignItems: 'center' }}>
                    <input
                      type="date"
                      value={reportDate}
                      onChange={(e) => setReportDate(e.target.value)}
                      className="is-input"
                      style={{ width: 'auto', minHeight: '40px', padding: '6px 10px' }}
                    />
                    <button
                      type="button"
                      onClick={() => {
                        const fresh = buildAutoReportForDate(reportDate)
                        setReportsByDate((prev) => ({ ...prev, [reportDate]: fresh }))
                        showToast(`Informe del ${reportDate} regenerado desde actas del día.`)
                      }}
                      className="is-btn is-btn-light"
                      style={{ minHeight: '40px', padding: '6px 12px', fontSize: '13px' }}
                    >
                      Regenerar día
                    </button>
                  </div>
                </div>

                {Object.keys(reportsByDate).length > 0 && (
                  <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px', marginBottom: '10px', alignItems: 'center' }}>
                    <span style={{ fontSize: '12px', fontWeight: 700, color: '#475569' }}>Días guardados:</span>
                    {Object.keys(reportsByDate)
                      .sort()
                      .reverse()
                      .map((dt) => (
                        <button
                          key={dt}
                          type="button"
                          onClick={() => setReportDate(dt)}
                          style={{
                            padding: '4px 10px',
                            borderRadius: '999px',
                            border: '1px solid #cbd5e1',
                            background: dt === reportDate ? '#1d4ed8' : '#f1f5f9',
                            color: dt === reportDate ? '#ffffff' : '#0f172a',
                            fontSize: '12px',
                            fontWeight: 700,
                            cursor: 'pointer',
                          }}
                        >
                          {dt}
                        </button>
                      ))}
                  </div>
                )}

                {(() => {
                  const installedAll = gardens.filter((g) => g.estado === 'instalado')
                  const byCrew = new Map<string, IntegraGarden[]>()
                  for (const g of installedAll) {
                    const crew = (g.instaladoPorCuadrilla || g.acta?.tecnicos || 'Sin cuadrilla especificada').trim()
                    const arr = byCrew.get(crew) || []
                    arr.push(g)
                    byCrew.set(crew, arr)
                  }
                  if (installedAll.length === 0) return null
                  return (
                    <div
                      style={{
                        marginBottom: '14px',
                        padding: '12px 14px',
                        borderRadius: '12px',
                        background: '#f8fafc',
                        border: '1px solid #cbd5e1',
                      }}
                    >
                      <div style={{ fontSize: '13.5px', fontWeight: 800, color: '#0b2545', marginBottom: '8px' }}>
                        Resumen Automático de Jardines Instalados por Cuadrilla ({installedAll.length} total)
                      </div>
                      <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
                        {Array.from(byCrew.entries()).map(([crew, list]) => (
                          <div
                            key={crew}
                            style={{
                              padding: '8px 10px',
                              borderRadius: '8px',
                              background: '#ffffff',
                              border: '1px solid #e2e8f0',
                              fontSize: '12.5px',
                            }}
                          >
                            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                              <strong style={{ color: '#0b2545' }}>{crew}</strong>
                              <span className="is-badge is-badge-instalado">{list.length} jardín(es)</span>
                            </div>
                            <div style={{ color: '#475569', marginTop: '4px' }}>
                              {list.map((g) => `#${g.numero} ${g.nombre} (${g.acta?.fechaInstalacion || 's/f'})`).join(' · ')}
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>
                  )
                })()}

                <textarea
                  rows={15}
                  value={currentReportText}
                  onChange={(e) =>
                    setReportsByDate((prev) => ({ ...prev, [reportDate]: e.target.value }))
                  }
                  className="is-textarea"
                  style={{ fontFamily: 'monospace', fontSize: '13px' }}
                />

                <div style={{ display: 'flex', flexWrap: 'wrap', gap: '10px', marginTop: '12px' }}>
                  <button
                    type="button"
                    onClick={() => {
                      setReportsByDate((prev) => ({ ...prev, [reportDate]: currentReportText }))
                      showToast(`Informe del ${reportDate} guardado.`)
                    }}
                    className="is-btn is-btn-blue"
                  >
                    <CheckCircle2 size={16} />
                    Guardar Informe ({reportDate})
                  </button>
                  <button
                    onClick={() => {
                      navigator.clipboard.writeText(currentReportText)
                      setCopiedReport(true)
                      setTimeout(() => setCopiedReport(false), 2000)
                    }}
                    className="is-btn is-btn-green"
                  >
                    <Copy size={16} />
                    {copiedReport ? '¡Copiado!' : 'Copiar Reporte'}
                  </button>
                  <a
                    href={`mailto:ntoledo@integra.cl?cc=acfernandez@integra.cl,cleyton@integra.cl,malvarezs@integra.cl,contacto@gamasecurity.cl&subject=${encodeURIComponent(`Informe Diario de Instalaciones, Actas y Observaciones — ${reportDate} (ID 707429-39-LP26)`)}&body=${encodeURIComponent(currentReportText)}`}
                    className="is-btn is-btn-light"
                  >
                    <ExternalLink size={16} />
                    Abrir en Correo
                  </a>
                  <button onClick={() => exportGardensToExcel(gardens)} className="is-btn is-btn-green">
                    <FileSpreadsheet size={17} />
                    Excel Consolidado
                  </button>
                  <button onClick={handleExportJson} className="is-btn is-btn-light">
                    <Download size={17} />
                    Respaldo JSON
                  </button>
                  <label className="is-btn is-btn-light" style={{ cursor: 'pointer' }}>
                    <Upload size={17} />
                    Importar JSON
                    <input type="file" accept="application/json" onChange={handleImportJson} style={{ display: 'none' }} />
                  </label>
                </div>
              </div>

              <div className="is-panel" style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                  <h2 style={{ fontSize: '18px', fontWeight: 800, color: '#0b2545' }}>
                    Actas PDF y Observaciones ({reportScopeAll ? 'Todos' : reportDate})
                  </h2>
                  <button
                    type="button"
                    onClick={() => setReportScopeAll((v) => !v)}
                    className="is-btn is-btn-light"
                    style={{ minHeight: '36px', padding: '6px 12px', fontSize: '12px' }}
                  >
                    {reportScopeAll ? `Ver solo ${reportDate}` : 'Ver todos los instalados'}
                  </button>
                </div>
                <p style={{ fontSize: '14px', color: '#475569' }}>
                  Descarga las Actas de Recepción Final PDF y revisa las observaciones / elementos adicionales registrados para adjuntarlos al informe del día.
                </p>
                {(() => {
                  const reportable = gardens.filter((g) => {
                    const hasReportData =
                      g.estado === 'instalado' ||
                      g.acta?.requiereAdicionales ||
                      (g.acta?.detalleAdicionales || '').trim().length > 0
                    if (!hasReportData) return false
                    if (reportScopeAll) return true
                    return g.acta?.fechaInstalacion === reportDate
                  })
                  if (reportable.length === 0) {
                    return (
                      <div style={{ padding: '20px', textAlign: 'center', background: '#f8fafc', borderRadius: '12px', color: '#64748b', fontSize: '14px' }}>
                        Sin jardines cerrados para el {reportDate}. Cambia la fecha o pulsa &quot;Ver todos los instalados&quot;.
                      </div>
                    )
                  }
                  return (
                    <div style={{ display: 'flex', flexDirection: 'column', gap: '10px', maxHeight: '460px', overflowY: 'auto' }}>
                      {reportable.map((g) => (
                        <div
                          key={g.id}
                          style={{
                            border: '1px solid #cbd5e1',
                            borderRadius: '12px',
                            padding: '12px',
                            background: g.acta?.requiereAdicionales ? '#fffbeb' : '#f8fafc',
                          }}
                        >
                          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                            <div>
                              <strong style={{ color: '#0b2545' }}>
                                #{g.numero} {g.nombre}
                              </strong>{' '}
                              <span style={{ fontSize: '12px', color: '#475569' }}>
                                ({g.comuna}{g.acta?.fechaInstalacion ? ` · ${g.acta.fechaInstalacion}` : ''})
                              </span>
                            </div>
                            <button
                              type="button"
                              onClick={() => generateIntegraActaPdf(g)}
                              className="is-btn is-btn-blue"
                              style={{ minHeight: '36px', padding: '6px 12px', fontSize: '13px' }}
                            >
                              <Download size={14} /> PDF Acta
                            </button>
                          </div>
                          {g.acta?.observaciones && (
                            <div style={{ fontSize: '13px', color: '#334155', marginTop: '6px' }}>
                              <strong>Obs:</strong> {g.acta.observaciones}
                            </div>
                          )}
                          {(g.acta?.requiereAdicionales || g.acta?.detalleAdicionales) && (
                            <div style={{ fontSize: '13px', color: '#92400e', marginTop: '4px', fontWeight: 700 }}>
                              <strong>Elementos adicionales:</strong> {g.acta?.detalleAdicionales || 'Registrado en Acta'}
                            </div>
                          )}
                        </div>
                      ))}
                    </div>
                  )
                })()}
              </div>
            </div>
          </div>
        )}

        {/* TAB 4: ADMIN SHOPPING LIST & EXPENSES */}
        {activeTab === 'compras' && isAdmin && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '18px' }}>
            <div className="is-kpi-grid" style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(170px, 1fr))' }}>
              <div className="is-kpi amber">
                <div className="is-kpi-label">Pendientes</div>
                <div className="is-kpi-val" style={{ color: '#b45309' }}>
                  {shoppingItems.filter((i) => !i.comprado).length}
                </div>
              </div>
              <div className="is-kpi green">
                <div className="is-kpi-label">Comprados / Pagados</div>
                <div className="is-kpi-val" style={{ color: '#047857' }}>
                  {shoppingItems.filter((i) => i.comprado).length}
                </div>
              </div>
              <div className="is-kpi">
                <div className="is-kpi-label">Total Gastos CLP</div>
                <div className="is-kpi-val" style={{ fontSize: '22px', color: '#0b2545' }}>
                  ${shoppingItems
                    .filter((i) => i.moneda === 'CLP')
                    .reduce((acc, i) => acc + (Number(i.monto) || 0), 0)
                    .toLocaleString('es-CL')}
                </div>
              </div>
              <div className="is-kpi sky">
                <div className="is-kpi-label">Total Gastos USD</div>
                <div className="is-kpi-val" style={{ fontSize: '22px', color: '#0369a1' }}>
                  US$ {shoppingItems
                    .filter((i) => i.moneda === 'USD')
                    .reduce((acc, i) => acc + (Number(i.monto) || 0), 0)
                    .toLocaleString('en-US')}
                </div>
              </div>
            </div>

            <form onSubmit={handleAddShoppingItem} className="is-panel" style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
              <h2 style={{ fontSize: '17px', fontWeight: 800, color: '#0b2545' }}>
                Agregar Elemento a Lista de Compras o Gastos
              </h2>
              <div className="is-form-grid-3">
                <div>
                  <label className="is-label">Elemento / Concepto *</label>
                  <input
                    value={newShopForm.nombre}
                    onChange={(e) => setNewShopForm({ ...newShopForm, nombre: e.target.value })}
                    placeholder="Ej. Brocas 6mm, Pilas CR2032, Bencina..."
                    className="is-input"
                  />
                </div>
                <div>
                  <label className="is-label">Categoría</label>
                  <select
                    value={newShopForm.categoria}
                    onChange={(e) =>
                      setNewShopForm({ ...newShopForm, categoria: e.target.value as ExpenseCategory })
                    }
                    className="is-select"
                  >
                    <option value="Herramientas / Ferretería">Herramientas / Ferretería</option>
                    <option value="Pilas / Insumos">Pilas / Insumos</option>
                    <option value="Alimentación">Alimentación</option>
                    <option value="Útiles de Aseo">Útiles de Aseo</option>
                    <option value="Servicios / Software">Servicios / Software</option>
                    <option value="Otros">Otros</option>
                  </select>
                </div>
                <div>
                  <label className="is-label">Tipo</label>
                  <select
                    value={newShopForm.tipo}
                    onChange={(e) =>
                      setNewShopForm({ ...newShopForm, tipo: e.target.value as 'compra' | 'gasto' })
                    }
                    className="is-select"
                  >
                    <option value="compra">Lista de Compras</option>
                    <option value="gasto">Gasto Operacional / Servicio</option>
                  </select>
                </div>
                <div>
                  <label className="is-label">Cantidad / Detalle</label>
                  <input
                    value={newShopForm.cantidad}
                    onChange={(e) => setNewShopForm({ ...newShopForm, cantidad: e.target.value })}
                    placeholder="Ej. 2 cajas, Diario, 1 anual"
                    className="is-input"
                  />
                </div>
                <div>
                  <label className="is-label">Monto (opcional)</label>
                  <div style={{ display: 'flex', gap: '8px' }}>
                    <select
                      value={newShopForm.moneda}
                      onChange={(e) =>
                        setNewShopForm({ ...newShopForm, moneda: e.target.value as 'CLP' | 'USD' })
                      }
                      className="is-select"
                      style={{ width: '92px' }}
                    >
                      <option value="CLP">CLP $</option>
                      <option value="USD">USD</option>
                    </select>
                    <input
                      type="number"
                      min="0"
                      value={newShopForm.monto}
                      onChange={(e) => setNewShopForm({ ...newShopForm, monto: e.target.value })}
                      placeholder="0"
                      className="is-input"
                    />
                  </div>
                </div>
                <div>
                  <label className="is-label">Notas / Frecuencia</label>
                  <input
                    value={newShopForm.notas}
                    onChange={(e) => setNewShopForm({ ...newShopForm, notas: e.target.value })}
                    placeholder="Ej. Pago único anual, comprar en Meiggs..."
                    className="is-input"
                  />
                </div>
              </div>
              <div>
                <button type="submit" className="is-btn is-btn-green">
                  <Plus size={18} /> Agregar al Checklist
                </button>
              </div>
            </form>

            <div className="is-panel" style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
                <h2 style={{ fontSize: '18px', fontWeight: 800, color: '#0b2545' }}>
                  Checklist de Compras y Gastos ({shoppingItems.length})
                </h2>
                <div style={{ display: 'flex', gap: '6px' }}>
                  {(['todos', 'pendientes', 'comprados'] as const).map((f) => (
                    <button
                      key={f}
                      type="button"
                      onClick={() => setShoppingFilter(f)}
                      className={`is-btn ${shoppingFilter === f ? 'is-btn-blue' : 'is-btn-light'}`}
                      style={{ minHeight: '36px', padding: '6px 12px', fontSize: '13px', textTransform: 'capitalize' }}
                    >
                      {f}
                    </button>
                  ))}
                </div>
              </div>

              <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
                {shoppingItems
                  .filter((item) =>
                    shoppingFilter === 'pendientes'
                      ? !item.comprado
                      : shoppingFilter === 'comprados'
                      ? item.comprado
                      : true
                  )
                  .map((item) => (
                    <div
                      key={item.id}
                      style={{
                        display: 'flex',
                        justifyContent: 'space-between',
                        alignItems: 'center',
                        gap: '12px',
                        flexWrap: 'wrap',
                        padding: '12px 14px',
                        borderRadius: '12px',
                        border: item.comprado ? '1.5px solid #86efac' : '1.5px solid #cbd5e1',
                        background: item.comprado ? '#f0fdf4' : item.tipo === 'gasto' ? '#eff6ff' : '#ffffff',
                      }}
                    >
                      <label style={{ display: 'flex', alignItems: 'flex-start', gap: '12px', flex: 1, cursor: 'pointer', minWidth: '220px' }}>
                        <input
                          type="checkbox"
                          checked={item.comprado}
                          onChange={() =>
                            updateShoppingAndSync(
                              shoppingItems.map((x) =>
                                x.id === item.id ? { ...x, comprado: !x.comprado } : x
                              )
                            )
                          }
                          style={{ width: '22px', height: '22px', marginTop: '2px', flexShrink: 0 }}
                        />
                        <div>
                          <div
                            style={{
                              fontSize: '15px',
                              fontWeight: 800,
                              color: item.comprado ? '#047857' : '#0b2545',
                              textDecoration: item.comprado ? 'line-through' : 'none',
                            }}
                          >
                            {item.nombre}
                          </div>
                          <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px', marginTop: '4px', fontSize: '12px', color: '#475569' }}>
                            <span className="is-badge is-badge-comuna">{item.categoria}</span>
                            <span className="is-badge" style={{ background: item.tipo === 'gasto' ? '#dbeafe' : '#fef3c7', color: item.tipo === 'gasto' ? '#1e40af' : '#92400e' }}>
                              {item.tipo === 'gasto' ? 'Gasto' : 'Compra'} · {item.frecuencia}
                            </span>
                            {item.cantidad && <span>· {item.cantidad}</span>}
                          </div>
                          {item.notas && (
                            <div style={{ fontSize: '13px', color: '#334155', marginTop: '4px' }}>
                              {item.notas}
                            </div>
                          )}
                        </div>
                      </label>

                      <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                        <div style={{ textAlign: 'right' }}>
                          <div style={{ fontSize: '15px', fontWeight: 800, color: item.moneda === 'USD' ? '#0369a1' : '#0b2545' }}>
                            {item.monto > 0
                              ? item.moneda === 'USD'
                                ? `US$ ${item.monto.toLocaleString('en-US')}`
                                : `$${item.monto.toLocaleString('es-CL')}`
                              : 'Sin monto'}
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() => {
                            updateShoppingAndSync(shoppingItems.filter((x) => x.id !== item.id))
                            showToast('Elemento eliminado.')
                          }}
                          className="is-btn is-btn-light"
                          style={{ color: '#be123c', minHeight: '38px', padding: '6px 10px' }}
                          title="Eliminar"
                        >
                          <Trash2 size={16} />
                        </button>
                      </div>
                    </div>
                  ))}
              </div>
            </div>
          </div>
        )}

        {/* TAB 5: ADMIN AI ASSISTANT & SHARED LIVE MEMORY */}
        {activeTab === 'ia' && isAdmin && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
            <div className="is-panel" style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                  <div style={{ width: '38px', height: '38px', borderRadius: '10px', background: '#0b2545', color: '#6ee7b7', display: 'inline-flex', alignItems: 'center', justifyContent: 'center' }}>
                    <Sparkles size={20} />
                  </div>
                  <div>
                    <h2 style={{ fontSize: '18px', fontWeight: 800, color: '#0b2545', margin: 0 }}>
                      Socio IA · Ayuda de Memoria en Vivo
                    </h2>
                    <div style={{ fontSize: '12px', color: '#475569' }}>
                      Conoce todo el proyecto + estado real de Supabase. Dime &quot;anota que...&quot; para retroalimentar la memoria compartida.
                    </div>
                  </div>
                </div>
              </div>

              <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px' }}>
                {[
                  '¿Qué prioridades tengo hoy y mañana?',
                  'Dame resumen de Zona Roja y App Click pendientes',
                  'Checklist rápido para reunión con Mariano (Silia) y Sebastián',
                  'Resumen de mi lista de compras y gastos pendientes',
                ].map((q) => (
                  <button
                    key={q}
                    type="button"
                    disabled={aiLoading}
                    onClick={() => void handleAskAssistant(q)}
                    style={{
                      padding: '7px 12px',
                      borderRadius: '999px',
                      border: '1px solid #bfdbfe',
                      background: '#eff6ff',
                      color: '#1e40af',
                      fontSize: '13px',
                      fontWeight: 700,
                      cursor: 'pointer',
                    }}
                  >
                    {q}
                  </button>
                ))}
              </div>

              <div
                style={{
                  display: 'flex',
                  flexDirection: 'column',
                  gap: '10px',
                  maxHeight: '380px',
                  overflowY: 'auto',
                  background: '#f8fafc',
                  border: '1px solid #cbd5e1',
                  borderRadius: '12px',
                  padding: '14px',
                }}
              >
                {aiMessages.map((m, idx) => (
                  <div
                    key={idx}
                    style={{
                      alignSelf: m.role === 'user' ? 'flex-end' : 'flex-start',
                      maxWidth: '88%',
                      padding: '10px 14px',
                      borderRadius: '14px',
                      background: m.role === 'user' ? '#1d4ed8' : '#ffffff',
                      color: m.role === 'user' ? '#ffffff' : '#0f172a',
                      border: m.role === 'user' ? 'none' : '1px solid #cbd5e1',
                      fontSize: '14px',
                      lineHeight: 1.45,
                      whiteSpace: 'pre-wrap',
                    }}
                  >
                    {m.content}
                  </div>
                ))}
                {aiLoading && (
                  <div style={{ alignSelf: 'flex-start', fontSize: '13px', color: '#475569', fontWeight: 700 }}>
                    Pensando y leyendo estado en vivo...
                  </div>
                )}
              </div>

              <form
                onSubmit={(e) => {
                  e.preventDefault()
                  void handleAskAssistant()
                }}
                style={{ display: 'flex', gap: '8px' }}
              >
                <input
                  value={aiInput}
                  onChange={(e) => setAiInput(e.target.value)}
                  placeholder='Pregunta algo o escribe "Anota que..." para guardar en memoria...'
                  className="is-input"
                  style={{ flex: 1 }}
                />
                <button
                  type="submit"
                  disabled={aiLoading || !aiInput.trim()}
                  className="is-btn is-btn-green"
                >
                  <Send size={17} />
                  Enviar
                </button>
              </form>
            </div>

            <div className="is-panel" style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
              <h3 style={{ fontSize: '16px', fontWeight: 800, color: '#0b2545' }}>
                Memoria Viva Compartida en Supabase ({aiMemory.length} notas)
              </h3>
              <p style={{ fontSize: '13px', color: '#475569' }}>
                Todo lo que guardes aquí (o le digas al Socio IA) queda sincronizado en la nube para tu celular, Myrna y también para cuando vuelvas al notebook.
              </p>
              <form
                onSubmit={(e) => {
                  e.preventDefault()
                  if (!manualMemoryInput.trim()) return
                  const note: AiMemoryNote = {
                    id: `MEM-${Date.now()}`,
                    text: manualMemoryInput.trim(),
                    createdAt: new Date().toISOString().slice(0, 16).replace('T', ' '),
                  }
                  updateAiMemoryAndSync([note, ...aiMemory])
                  setManualMemoryInput('')
                  showToast('Nota agregada a la memoria compartida.')
                }}
                style={{ display: 'flex', gap: '8px' }}
              >
                <input
                  value={manualMemoryInput}
                  onChange={(e) => setManualMemoryInput(e.target.value)}
                  placeholder="Agregar nota rápida manual a la memoria..."
                  className="is-input"
                  style={{ flex: 1 }}
                />
                <button type="submit" className="is-btn is-btn-blue">
                  <Plus size={16} /> Guardar
                </button>
              </form>
              {aiMemory.length === 0 ? (
                <div style={{ fontSize: '13px', color: '#64748b', padding: '10px', background: '#f8fafc', borderRadius: '10px' }}>
                  Sin notas adicionales todavía. Prueba decirle al Socio IA: &quot;Anota que Mariano entrega el primer lote el lunes&quot;.
                </div>
              ) : (
                <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                  {aiMemory.map((note) => (
                    <div
                      key={note.id}
                      style={{
                        display: 'flex',
                        justifyContent: 'space-between',
                        alignItems: 'center',
                        gap: '10px',
                        padding: '10px 12px',
                        background: '#f8fafc',
                        border: '1px solid #cbd5e1',
                        borderRadius: '10px',
                      }}
                    >
                      <div>
                        <div style={{ fontSize: '14px', fontWeight: 600, color: '#0f172a' }}>{note.text}</div>
                        <div style={{ fontSize: '11px', color: '#64748b' }}>{note.createdAt}</div>
                      </div>
                      <button
                        type="button"
                        onClick={() => updateAiMemoryAndSync(aiMemory.filter((x) => x.id !== note.id))}
                        className="is-btn is-btn-light"
                        style={{ color: '#be123c', minHeight: '34px', padding: '4px 8px' }}
                      >
                        <Trash2 size={14} />
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}
        {/* TAB 6: CENTRAL / TAMARA ZAMORA — EXPEDIENTES SCORPION MONITORING SOFTWARE */}
        {activeTab === 'central' && (isAdmin || isCentral) && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
            <div className="is-panel" style={{ background: '#eef2ff', borderColor: '#a5b4fc' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '12px', flexWrap: 'wrap' }}>
                <div>
                  <h2 style={{ fontSize: '19px', fontWeight: 800, color: '#312e81', margin: 0 }}>
                    Expedientes para SCORPION MONITORING SOFTWARE — Encargada: Tamara Zamora
                  </h2>
                  <p style={{ fontSize: '13.5px', color: '#3730a3', marginTop: '4px' }}>
                    Formato obligatorio de nombre en Scorpion: <strong>INTEGRA SANTIAGO (NOMBRE DE JARDÍN)</strong>. Revisa los datos que van alimentando las cuadrillas en vivo y marca <strong>Ingresado en Scorpion</strong> al cargar cada expediente.
                  </p>
                </div>
                <div style={{ display: 'flex', gap: '10px', flexWrap: 'wrap' }}>
                  <span className="is-badge is-badge-instalado" style={{ fontSize: '13px', padding: '6px 12px' }}>
                    Ingresados Scorpion: {gardens.filter((g) => g.ingresadoScorpion).length} / 102
                  </span>
                  <span className="is-badge is-badge-instalado" style={{ fontSize: '13px', padding: '6px 12px', background: '#dbeafe', color: '#1e40af' }}>
                    Señales OK Monitoreo: {gardens.filter((g) => g.senalesMonitoreoConfirmadas).length} / 102
                  </span>
                  <span className="is-badge is-badge-proceso" style={{ fontSize: '13px', padding: '6px 12px' }}>
                    Instalados Terreno: {stats.instalados} / 102
                  </span>
                </div>
              </div>
            </div>

            <div className="is-filters-bar">
              <div style={{ display: 'flex', gap: '10px', flexWrap: 'wrap', alignItems: 'center' }}>
                <input
                  value={centralSearch}
                  onChange={(e) => setCentralSearch(e.target.value)}
                  placeholder="Buscar jardín, comuna, N° Abonado, MAC o Centro Gestor..."
                  className="is-input"
                  style={{ flex: 1, minWidth: '220px' }}
                />
                <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap' }}>
                  {(
                    [
                      ['pendientes', 'Pendientes Scorpion'],
                      ['ingresados', 'Ingresados OK'],
                      ['todos', 'Todos (102)'],
                    ] as const
                  ).map(([key, label]) => (
                    <button
                      key={key}
                      type="button"
                      onClick={() => setCentralFilter(key)}
                      className={`is-btn ${centralFilter === key ? 'is-btn-blue' : 'is-btn-light'}`}
                      style={{ minHeight: '40px', padding: '6px 12px', fontSize: '13px' }}
                    >
                      {label}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            {(() => {
              const q = centralSearch.trim().toLowerCase()
              const list = gardens
                .filter((g) => {
                  if (centralFilter === 'pendientes' && g.ingresadoScorpion) return false
                  if (centralFilter === 'ingresados' && !g.ingresadoScorpion) return false
                  if (!q) return true
                  return (
                    g.nombre.toLowerCase().includes(q) ||
                    g.comuna.toLowerCase().includes(q) ||
                    (g.numeroAbonado || '').toLowerCase().includes(q) ||
                    (g.centroGestor || '').toLowerCase().includes(q) ||
                    (g.acta?.panelSerial || '').toLowerCase().includes(q)
                  )
                })
                .sort((a, b) => {
                  // Prioritize gardens with field data (installed or with MAC/Abonado/Click email) at top
                  const score = (x: IntegraGarden) =>
                    (x.estado === 'instalado' ? 4 : x.estado === 'en_proceso' ? 2 : 0) +
                    (x.acta?.panelSerial ? 2 : 0) +
                    (x.correosAppClick ? 1 : 0) +
                    (x.prioridad === 'zona_roja' ? 1 : 0)
                  return score(b) - score(a) || a.numero - b.numero
                })

              return (
                <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
                  {list.map((g) => {
                    const scorpionName = `INTEGRA SANTIAGO (${g.nombre.toUpperCase()})`
                    const expedienteText = [
                      `NOMBRE ABONADO SCORPION: ${scorpionName}`,
                      `N° ABONADO: ${g.numeroAbonado || 'POR ASIGNAR'}`,
                      `MAC PANEL VETTI: ${g.acta?.panelSerial || 'Pendiente instalación'}`,
                      `CENTRO GESTOR: ${g.centroGestor || '-'}`,
                      `DIRECCIÓN: ${g.direccion}, ${g.comuna}`,
                      `ENTRE CALLES: ${g.entreCalles || 'Pendiente'}`,
                      `DESCRIPCIÓN INMUEBLE: ${g.descripcionInmueble || 'Pendiente'}`,
                      `FOTO FACHADA EXTERIOR: ${g.fotoFachadaDataUrl ? 'CARGADA EN PLATAFORMA' : 'Pendiente'}`,
                      `GOOGLE MAPS: ${g.googleMapsUrl}`,
                      `SIM 4G: ${
                        g.simTipo === 'multicarrier_silia_230'
                          ? 'Multicarrier Silia'
                          : g.simTipo === 'otra_manual'
                          ? 'Otra / Manual'
                          : 'SIM Gama'
                      } · N° de Chip: ${g.simIccid || '-'}`,
                      `SEÑALES EN MONITOREO: ${g.senalesMonitoreoConfirmadas ? 'CONFIRMADAS OK' : 'Pendiente verificación'}`,
                      `PAZ CIUDADANA: ${g.seguridadCiudadanaNombre} (${g.seguridadCiudadanaFono})`,
                      `CARABINEROS: ${g.comisariaJurisdiccional} · Cuadrante: ${g.planCuadrante || '-'} ${g.planCuadranteFono || ''}`,
                      `PALABRA VERIFICACIÓN (opcional): ${g.palabraVerificacion || 'No requerida'}`,
                      `CONTACTOS JARDÍN:`,
                      ...g.contactos
                        .filter((c) => c.nombre || c.telefono)
                        .map((c) => `  - ${c.cargo || 'Encargado'}: ${c.nombre || '-'} · ${c.telefono || '-'}`),
                      `CORREOS APP CLICK: ${g.correosAppClick || 'Pendiente'}`,
                      `ZONAS:`,
                      ...g.zonas.map((z) => `  - Zona ${z.zona}: ${z.tipo} — ${z.ubicacion}`),
                      ...(g.acta?.observaciones ? [`OBSERVACIONES: ${g.acta.observaciones}`] : []),
                    ].join('\n')

                    return (
                      <div
                        key={g.id}
                        className="is-panel"
                        style={{
                          borderLeft: g.ingresadoScorpion
                            ? '5px solid #059669'
                            : g.estado === 'instalado'
                            ? '5px solid #4f46e5'
                            : '5px solid #cbd5e1',
                          padding: '14px 16px',
                        }}
                      >
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: '12px', flexWrap: 'wrap' }}>
                          <div>
                            <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px', alignItems: 'center', marginBottom: '4px' }}>
                              <span style={{ fontSize: '12px', fontWeight: 800, color: '#4f46e5' }}>
                                #{g.numero} · {g.id}
                              </span>
                              <span className="is-badge is-badge-comuna">{g.comuna}</span>
                              {g.prioridad === 'zona_roja' && <span className="is-badge is-badge-roja">ZONA ROJA</span>}
                              <span
                                className={`is-badge ${
                                  g.estado === 'instalado'
                                    ? 'is-badge-instalado'
                                    : g.estado === 'en_proceso'
                                    ? 'is-badge-proceso'
                                    : 'is-badge-pendiente'
                                }`}
                              >
                                Terreno: {g.estado.replace('_', ' ')}
                              </span>
                            </div>
                            <div style={{ fontSize: '17px', fontWeight: 800, color: '#0b2545', fontFamily: 'monospace' }}>
                              {scorpionName}
                            </div>
                            <div style={{ fontSize: '13px', color: '#475569', marginTop: '2px' }}>
                              {g.direccion} {g.centroGestor ? `· CG ${g.centroGestor}` : ''} · {g.cuadrillaAsignada}
                            </div>
                          </div>

                          <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap', alignItems: 'center' }}>
                            <button
                              type="button"
                              onClick={() => {
                                navigator.clipboard.writeText(scorpionName)
                                showToast(`Copiado: ${scorpionName}`)
                              }}
                              className="is-btn is-btn-light"
                              style={{ minHeight: '36px', padding: '6px 10px', fontSize: '12px' }}
                            >
                              <Copy size={14} /> Copiar Nombre
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                navigator.clipboard.writeText(expedienteText)
                                showToast(`Expediente completo de ${g.nombre} copiado.`)
                              }}
                              className="is-btn is-btn-blue"
                              style={{ minHeight: '36px', padding: '6px 10px', fontSize: '12px' }}
                            >
                              <Copy size={14} /> Copiar Expediente
                            </button>
                            <button
                              type="button"
                              onClick={() => openGarden(g, 'ficha')}
                              className="is-btn is-btn-light"
                              style={{ minHeight: '36px', padding: '6px 10px', fontSize: '12px' }}
                            >
                              <Edit3 size={14} /> Editar Ficha
                            </button>
                          </div>
                        </div>

                        <div
                          style={{
                            display: 'grid',
                            gridTemplateColumns: 'repeat(auto-fit, minmax(210px, 1fr))',
                            gap: '10px',
                            marginTop: '12px',
                            padding: '10px 12px',
                            background: '#f8fafc',
                            borderRadius: '10px',
                            border: '1px solid #e2e8f0',
                            fontSize: '13px',
                          }}
                        >
                          <div>
                            <div style={{ fontWeight: 800, color: '#0b2545', marginBottom: '3px' }}>Datos Técnicos Scorpion</div>
                            <div><strong>N° Abonado:</strong> {g.numeroAbonado || <span style={{ color: '#b45309' }}>Por asignar</span>}</div>
                            <div><strong>MAC Panel:</strong> {g.acta?.panelSerial || <span style={{ color: '#64748b' }}>Pendiente</span>}</div>
                            <div><strong>Número de Chip:</strong> {g.simIccid || '-'}</div>
                          </div>
                          <div>
                            <div style={{ fontWeight: 800, color: '#0b2545', marginBottom: '3px' }}>Despacho Jurisdiccional</div>
                            <div><strong>Paz Ciudadana:</strong> {g.seguridadCiudadanaNombre} ({g.seguridadCiudadanaFono})</div>
                            <div><strong>Comisaría:</strong> {g.comisariaJurisdiccional}</div>
                            <div><strong>Cuadrante:</strong> {g.planCuadrante || '-'} {g.planCuadranteFono || ''}</div>
                          </div>
                          <div>
                            <div style={{ fontWeight: 800, color: '#0b2545', marginBottom: '3px' }}>Contactos y App Click</div>
                            {g.contactos.filter((c) => c.nombre || c.telefono).length > 0 ? (
                              g.contactos
                                .filter((c) => c.nombre || c.telefono)
                                .map((c, ci) => (
                                  <div key={ci}>
                                    <strong>{c.cargo || 'Contacto'}:</strong> {c.nombre} {c.telefono}
                                  </div>
                                ))
                            ) : (
                              <div style={{ color: '#64748b' }}>Sin teléfonos cargados aún</div>
                            )}
                            <div><strong>Click:</strong> {g.correosAppClick || <span style={{ color: '#64748b' }}>Sin correo aún</span>}</div>
                          </div>
                          <div>
                            <div style={{ fontWeight: 800, color: '#0b2545', marginBottom: '3px' }}>Zonas ({g.zonas.length})</div>
                            {g.zonas.map((z) => (
                              <div key={z.zona}>
                                <strong>Z{z.zona}:</strong> {z.tipo} — {z.ubicacion}
                              </div>
                            ))}
                          </div>
                          <div>
                            <div style={{ fontWeight: 800, color: '#312e81', marginBottom: '3px' }}>Inmueble y Fachada (Solo Central)</div>
                            <div><strong>Entre calles:</strong> {g.entreCalles || <span style={{ color: '#b45309' }}>Pendiente</span>}</div>
                            <div><strong>Descripción:</strong> {g.descripcionInmueble || <span style={{ color: '#b45309' }}>Pendiente</span>}</div>
                            {g.fotoFachadaDataUrl ? (
                              <div style={{ marginTop: '6px', display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                                <img
                                  src={g.fotoFachadaDataUrl}
                                  alt={`Fachada ${g.nombre}`}
                                  style={{
                                    width: '84px',
                                    height: '62px',
                                    objectFit: 'cover',
                                    borderRadius: '8px',
                                    border: '1.5px solid #4f46e5',
                                  }}
                                />
                                <a
                                  href={g.fotoFachadaDataUrl}
                                  download={`FACHADA_${g.numeroAbonado || g.id}_${g.nombre.replace(/\s+/g, '_')}.jpg`}
                                  className="is-btn is-btn-light"
                                  style={{ minHeight: '30px', padding: '4px 8px', fontSize: '11.5px', textDecoration: 'none' }}
                                >
                                  <Download size={13} /> Descargar Foto
                                </a>
                              </div>
                            ) : (
                              <div style={{ color: '#b45309', marginTop: '3px' }}><strong>Fachada:</strong> Sin foto aún</div>
                            )}
                          </div>
                        </div>

                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '12px', flexWrap: 'wrap', marginTop: '10px' }}>
                          <div style={{ display: 'flex', gap: '10px', flexWrap: 'wrap', alignItems: 'center' }}>
                            <label
                              style={{
                                display: 'inline-flex',
                                alignItems: 'center',
                                gap: '7px',
                                padding: '6px 12px',
                                borderRadius: '999px',
                                border: '1.5px solid #4f46e5',
                                background: g.ingresadoScorpion ? '#eef2ff' : '#ffffff',
                                color: '#312e81',
                                fontSize: '13px',
                                fontWeight: 800,
                                cursor: 'pointer',
                              }}
                            >
                              <input
                                type="checkbox"
                                checked={Boolean(g.ingresadoScorpion)}
                                onChange={(e) =>
                                  quickUpdateGarden(
                                    g.id,
                                    { ingresadoScorpion: e.target.checked },
                                    e.target.checked
                                      ? `${scorpionName} marcado INGRESADO en Scorpion.`
                                      : `${scorpionName} marcado pendiente en Scorpion.`
                                  )
                                }
                                style={{ width: '17px', height: '17px' }}
                              />
                              Ingresado en SCORPION
                            </label>

                            <label
                              style={{
                                display: 'inline-flex',
                                alignItems: 'center',
                                gap: '7px',
                                padding: '6px 12px',
                                borderRadius: '999px',
                                border: '1.5px solid #0284c7',
                                background: g.senalesMonitoreoConfirmadas ? '#e0f2fe' : '#ffffff',
                                color: '#075985',
                                fontSize: '13px',
                                fontWeight: 800,
                                cursor: 'pointer',
                              }}
                            >
                              <input
                                type="checkbox"
                                checked={Boolean(g.senalesMonitoreoConfirmadas)}
                                onChange={(e) =>
                                  quickUpdateGarden(
                                    g.id,
                                    {
                                      senalesMonitoreoConfirmadas: e.target.checked,
                                      senalesVerificadasAt: e.target.checked ? new Date().toISOString() : undefined,
                                    },
                                    e.target.checked
                                      ? `Señales confirmadas en Monitoreo para ${g.nombre}.`
                                      : `Señales marcadas pendientes para ${g.nombre}.`
                                  )
                                }
                                style={{ width: '17px', height: '17px' }}
                              />
                              <Signal size={15} /> Señales Confirmadas en Monitoreo
                            </label>

                            <label
                              style={{
                                display: 'inline-flex',
                                alignItems: 'center',
                                gap: '7px',
                                padding: '6px 12px',
                                borderRadius: '999px',
                                border: '1.5px solid #059669',
                                background: g.appClickHabilitada ? '#f0fdf4' : '#ffffff',
                                color: '#065f46',
                                fontSize: '13px',
                                fontWeight: 800,
                                cursor: 'pointer',
                              }}
                            >
                              <input
                                type="checkbox"
                                checked={Boolean(g.appClickHabilitada)}
                                onChange={(e) =>
                                  quickUpdateGarden(
                                    g.id,
                                    { appClickHabilitada: e.target.checked },
                                    e.target.checked
                                      ? `App Click activada para ${g.nombre}.`
                                      : `App Click marcada pendiente para ${g.nombre}.`
                                  )
                                }
                                style={{ width: '17px', height: '17px' }}
                              />
                              App Click Activada
                            </label>
                          </div>

                          <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                            <span style={{ fontSize: '12px', fontWeight: 700, color: '#475569' }}>Asignar N° Abonado:</span>
                            <input
                              defaultValue={g.numeroAbonado}
                              onBlur={(e) => {
                                const val = e.target.value.trim().toUpperCase()
                                if (val !== g.numeroAbonado) {
                                  const matchedKit = preconfiguredKits.find(
                                    (k) => k.abonado.trim().toUpperCase() === val
                                  )
                                  if (matchedKit) {
                                    quickUpdateGarden(
                                      g.id,
                                      {
                                        numeroAbonado: val,
                                        simTipo: matchedKit.simTipo,
                                        simIccid: matchedKit.simIccid,
                                        ...(matchedKit.panelMac
                                          ? {
                                              acta: {
                                                fechaInstalacion: g.acta?.fechaInstalacion || new Date().toISOString().slice(0, 10),
                                                tecnicos: g.acta?.tecnicos || '',
                                                panelSerial: g.acta?.panelSerial || matchedKit.panelMac,
                                                camara1Serial: g.acta?.camara1Serial || '',
                                                camara2Serial: g.acta?.camara2Serial || '',
                                                sd1Info: g.acta?.sd1Info || '',
                                                sd2Info: g.acta?.sd2Info || '',
                                                receptorNombre: g.acta?.receptorNombre || '',
                                                receptorCargo: g.acta?.receptorCargo || 'Directora Jardín Infantil',
                                                receptorRut: g.acta?.receptorRut || '',
                                                observaciones: g.acta?.observaciones || '',
                                                requiereAdicionales: Boolean(g.acta?.requiereAdicionales),
                                                detalleAdicionales: g.acta?.detalleAdicionales || '',
                                                firmaDataUrl: g.acta?.firmaDataUrl || '',
                                                fotos: g.acta?.fotos || [],
                                              },
                                            }
                                          : {}),
                                      },
                                      `Kit ${val} vinculado automáticamente a ${g.nombre} (Chip + MAC).`
                                    )
                                  } else {
                                    quickUpdateGarden(g.id, { numeroAbonado: val }, `Abonado ${val} asignado a ${g.nombre}.`)
                                  }
                                }
                              }}
                              placeholder="Ej. C780"
                              className="is-input"
                              style={{ width: '115px', minHeight: '36px', padding: '5px 10px', fontSize: '14px' }}
                            />
                          </div>
                        </div>
                      </div>
                    )
                  })}
                </div>
              )
            })()}
          </div>
        )}

        {/* TAB KITS PRE-CONFIGURADOS (TALLER: ABONADO -> CHIP + MAC) */}
        {activeTab === 'kits' && isAdmin && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
            <div className="is-panel" style={{ background: '#ecfdf5', borderColor: '#6ee7b7', padding: '16px' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '12px', flexWrap: 'wrap' }}>
                <div>
                  <h2 style={{ fontSize: '19px', fontWeight: 800, color: '#065f46', margin: 0 }}>
                    Kits Pre-configurados en Taller (Abonado → Número de Chip + MAC)
                  </h2>
                  <p style={{ fontSize: '13.5px', color: '#047857', marginTop: '4px', marginBottom: 0 }}>
                    Carga aquí cada equipo que dejan armado con chip pre-instalado y abonado listo. En terreno, cuando cualquier cuadrilla ingrese ese <strong>N° de Abonado</strong> en un jardín, se rellenará automáticamente el <strong>Número de Chip</strong> y la <strong>MAC del Panel</strong>.
                  </p>
                </div>
                <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
                  <span className="is-badge is-badge-instalado" style={{ fontSize: '13px', padding: '6px 12px' }}>
                    Disponibles: {preconfiguredKits.filter((k) => !gardens.some((g) => (g.numeroAbonado || '').trim().toUpperCase() === k.abonado.trim().toUpperCase())).length}
                  </span>
                  <span className="is-badge is-badge-proceso" style={{ fontSize: '13px', padding: '6px 12px' }}>
                    Vinculados a Jardín: {preconfiguredKits.filter((k) => gardens.some((g) => (g.numeroAbonado || '').trim().toUpperCase() === k.abonado.trim().toUpperCase())).length}
                  </span>
                </div>
              </div>
            </div>

            <div className="is-panel" style={{ padding: '16px' }}>
              <h3 style={{ fontSize: '15px', fontWeight: 800, color: '#0b2545', marginTop: 0, marginBottom: '12px' }}>
                + Registrar Nuevo Kit Pre-configurado
              </h3>
              <div className="is-form-grid-2">
                <div>
                  <label className="is-label">N° de Abonado (Scorpion) *</label>
                  <input
                    value={newKitForm.abonado}
                    onChange={(e) => setNewKitForm({ ...newKitForm, abonado: e.target.value.toUpperCase() })}
                    placeholder="Ej. C701"
                    className="is-input"
                  />
                </div>
                <div>
                  <label className="is-label">Tipo SIM 4G</label>
                  <select
                    value={newKitForm.simTipo}
                    onChange={(e) => setNewKitForm({ ...newKitForm, simTipo: e.target.value as SimType })}
                    className="is-select"
                  >
                    <option value="propia_1100">SIM Gama Alai ($1.100+IVA · Stock 160)</option>
                    <option value="multicarrier_silia_230">Multicarrier Silia (Manual)</option>
                    <option value="otra_manual">Otra / Ingreso manual</option>
                  </select>
                </div>
                <div>
                  <label className="is-label">
                    {newKitForm.simTipo === 'propia_1100'
                      ? 'Número de Chip * (últimos dígitos o teléfono Alai)'
                      : 'Número de Chip * (ingreso manual)'}
                  </label>
                  <input
                    value={newKitForm.simIccid}
                    onChange={(e) => setNewKitForm({ ...newKitForm, simIccid: e.target.value })}
                    placeholder={
                      newKitForm.simTipo === 'propia_1100'
                        ? 'Ej. 15008 o 926714536 (cruza automático)'
                        : 'Ingresa manualmente N° de chip o teléfono'
                    }
                    className="is-input"
                  />
                  {(() => {
                    if (newKitForm.simTipo !== 'propia_1100') return null
                    const matched = lookupSimEntry(newKitForm.simIccid)
                    const alreadyFormatted = matched && newKitForm.simIccid === formatSimValue(matched)
                    const suggestions = !alreadyFormatted ? searchSimCatalog(newKitForm.simIccid, 5) : []
                    const findUsedKit = (chip: string, num: string) =>
                      preconfiguredKits.find(
                        (k) => normalizeDigits(k.simIccid).includes(chip) || normalizeDigits(k.simIccid).includes(num)
                      )
                    return (
                      <>
                        {matched && (
                          <div style={{ marginTop: '6px', padding: '6px 10px', borderRadius: '8px', background: '#ecfdf5', border: '1px solid #a7f3d0', fontSize: '12px', color: '#065f46', display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                            <span>
                              <strong>✅ Alai:</strong> +56 {matched.numero} · Chip ...{matched.chip.slice(-6)}
                            </span>
                            {!alreadyFormatted && (
                              <button
                                type="button"
                                onClick={() => setNewKitForm({ ...newKitForm, simIccid: formatSimValue(matched) })}
                                style={{ background: '#059669', color: '#fff', border: 'none', borderRadius: '6px', padding: '3px 9px', fontSize: '11.5px', fontWeight: 700, cursor: 'pointer' }}
                              >
                                Aplicar ambos
                              </button>
                            )}
                          </div>
                        )}
                        {suggestions.length > 0 && (
                          <div style={{ marginTop: '5px', border: '1px solid #cbd5e1', borderRadius: '8px', background: '#fff', overflow: 'hidden' }}>
                            {suggestions.map((s) => {
                              const usedInKit = findUsedKit(s.chip, s.numero)
                              return (
                                <button
                                  key={s.chip}
                                  type="button"
                                  onClick={() => setNewKitForm({ ...newKitForm, simIccid: formatSimValue(s) })}
                                  style={{ width: '100%', textAlign: 'left', padding: '7px 10px', border: 'none', borderTop: '1px solid #e2e8f0', background: usedInKit ? '#fffbeb' : '#fff', cursor: 'pointer', display: 'flex', justifyContent: 'space-between', fontSize: '12px' }}
                                >
                                  <span><strong>+56 {s.numero}</strong> · Chip ...{s.chip.slice(-6)}</span>
                                  {usedInKit && <span style={{ color: '#92400e', fontWeight: 700 }}>Ya en {usedInKit.abonado}</span>}
                                </button>
                              )
                            })}
                          </div>
                        )}
                      </>
                    )
                  })()}
                </div>
                <div>
                  <label className="is-label">MAC Panel Vetti (opcional en taller)</label>
                  <input
                    value={newKitForm.panelMac}
                    onChange={(e) => setNewKitForm({ ...newKitForm, panelMac: e.target.value.toUpperCase() })}
                    placeholder="Ej. AA:BB:CC:11:22:33"
                    className="is-input"
                  />
                </div>
              </div>
              <div style={{ marginTop: '12px', display: 'flex', gap: '10px', flexWrap: 'wrap', alignItems: 'center' }}>
                <button
                  type="button"
                  onClick={() => {
                    const ab = newKitForm.abonado.trim().toUpperCase()
                    let chipVal = newKitForm.simIccid.trim()
                    if (!ab || !chipVal) {
                      showToast('Ingresa al menos N° de Abonado y Número de Chip.')
                      return
                    }
                    if (newKitForm.simTipo === 'propia_1100') {
                      const m = lookupSimEntry(chipVal)
                      if (m) chipVal = formatSimValue(m)
                    }
                    const nowIso = new Date().toISOString()
                    const existingIdx = preconfiguredKits.findIndex((k) => k.abonado.trim().toUpperCase() === ab)
                    const entry: PreconfiguredKit = {
                      id: existingIdx >= 0 ? preconfiguredKits[existingIdx].id : `kit-${Date.now()}`,
                      abonado: ab,
                      simTipo: newKitForm.simTipo,
                      simIccid: chipVal,
                      panelMac: newKitForm.panelMac.trim().toUpperCase(),
                      notas: newKitForm.notas.trim(),
                      createdAt: existingIdx >= 0 && preconfiguredKits[existingIdx].createdAt ? preconfiguredKits[existingIdx].createdAt : nowIso,
                      ...(existingIdx >= 0 ? { updatedAt: nowIso } : {}),
                    }
                    const next = [
                      entry,
                      ...preconfiguredKits.filter((_, i) => i !== existingIdx),
                    ]
                    setPreconfiguredKits(next)
                    setKitsPage(1)
                    void saveCloudPreconfiguredKits(next)
                    setNewKitForm({ abonado: '', simTipo: newKitForm.simTipo, simIccid: '', panelMac: '', notas: '' })
                    showToast(`Kit ${ab} guardado en la nube y listo para auto-vincular en terreno.`)
                  }}
                  className="is-btn is-btn-green"
                >
                  <Plus size={18} /> Guardar Kit Listo
                </button>
              </div>
            </div>

            <div className="is-panel" style={{ padding: '16px' }}>
              {(() => {
                const KITS_PER_PAGE = 30
                const getLinkedGarden = (ab: string) =>
                  gardens.find((g) => (g.numeroAbonado || '').trim().toUpperCase() === ab.trim().toUpperCase())

                const getKitChileDate = (iso?: string): string => {
                  if (!iso) return 'Sin fecha'
                  const d = new Date(iso)
                  if (Number.isNaN(d.getTime())) return 'Sin fecha'
                  return new Intl.DateTimeFormat('en-CA', {
                    timeZone: 'America/Santiago',
                    year: 'numeric',
                    month: '2-digit',
                    day: '2-digit',
                  }).format(d)
                }

                const formatKitChileDateTime = (iso?: string): string => {
                  if (!iso) return 'Sin fecha registrada'
                  const d = new Date(iso)
                  if (Number.isNaN(d.getTime())) return 'Sin fecha registrada'
                  const fecha = new Intl.DateTimeFormat('es-CL', {
                    timeZone: 'America/Santiago',
                    day: '2-digit',
                    month: '2-digit',
                    year: 'numeric',
                  }).format(d)
                  const hora = new Intl.DateTimeFormat('es-CL', {
                    timeZone: 'America/Santiago',
                    hour: '2-digit',
                    minute: '2-digit',
                    hour12: false,
                  }).format(d)
                  return `${fecha} · ${hora} hrs`
                }

                const countsByDateMap = new Map<string, number>()
                for (const k of preconfiguredKits) {
                  const dayKey = getKitChileDate(k.createdAt)
                  countsByDateMap.set(dayKey, (countsByDateMap.get(dayKey) || 0) + 1)
                }
                const availableDates = Array.from(countsByDateMap.entries()).sort((a, b) => b[0].localeCompare(a[0]))

                const exportWorkshopLogCSV = () => {
                  const headers = [
                    'Fecha_Ingreso_Chile',
                    'Hora_Ingreso_Chile',
                    'Abonado',
                    'Chip_Telefono_Alai',
                    'MAC_Panel_Vetti',
                    'Estado_Actual',
                    'Jardin_Vinculado',
                    'Ultima_Modificacion',
                  ]
                  const rows = preconfiguredKits.map((k) => {
                    const linked = getLinkedGarden(k.abonado)
                    const dt = formatKitChileDateTime(k.createdAt)
                    const [fPart, hPart] = dt.includes('·') ? dt.split('·').map((s) => s.trim()) : [dt, '']
                    return [
                      fPart,
                      hPart,
                      k.abonado,
                      k.simIccid || '',
                      k.panelMac || '',
                      linked ? 'Instalado en Jardín' : 'Disponible en Taller',
                      linked ? `#${linked.numero} ${linked.nombre} (${linked.comuna})` : '',
                      k.updatedAt ? formatKitChileDateTime(k.updatedAt) : '',
                    ]
                  })
                  const esc = (v: unknown) => `"${String(v ?? '').replace(/"/g, '""')}"`
                  const csv = '\uFEFF' + [headers.map(esc).join(';'), ...rows.map((r) => r.map(esc).join(';'))].join('\n')
                  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' })
                  const a = document.createElement('a')
                  a.href = URL.createObjectURL(blob)
                  a.download = `Registro_Ingreso_Taller_Integra_${new Date().toISOString().slice(0, 10)}.csv`
                  a.click()
                  URL.revokeObjectURL(a.href)
                }

                const totalCount = preconfiguredKits.length
                const dispCount = preconfiguredKits.filter((k) => !getLinkedGarden(k.abonado)).length
                const vincCount = totalCount - dispCount
                const incCount = preconfiguredKits.filter((k) => !k.simIccid?.trim() || !k.panelMac?.trim()).length

                // Detectar posibles saltos numéricos en la serie C8xx cargada en taller
                const cNums = preconfiguredKits
                  .map((k) => {
                    const m = /^C(\d{3,4})$/i.exec(k.abonado.trim())
                    return m ? parseInt(m[1], 10) : null
                  })
                  .filter((n): n is number => n !== null && n >= 800 && n <= 999)
                const missingCodes: string[] = []
                if (cNums.length >= 2) {
                  const minN = Math.min(...cNums)
                  const maxN = Math.max(...cNums)
                  const setN = new Set(cNums)
                  for (let n = minN; n <= maxN; n++) {
                    if (!setN.has(n)) missingCodes.push(`C${n}`)
                  }
                }

                const q = kitsSearch.trim().toLowerCase()
                const filteredKits = preconfiguredKits
                  .filter((k) => {
                    const linked = getLinkedGarden(k.abonado)
                    if (kitsDateFilter && getKitChileDate(k.createdAt) !== kitsDateFilter) return false
                    if (kitsStatusFilter === 'disponibles' && linked) return false
                    if (kitsStatusFilter === 'vinculados' && !linked) return false
                    if (kitsStatusFilter === 'incompletos' && k.simIccid?.trim() && k.panelMac?.trim()) return false
                    if (!q) return true
                    return (
                      k.abonado.toLowerCase().includes(q) ||
                      (k.simIccid || '').toLowerCase().includes(q) ||
                      (k.panelMac || '').toLowerCase().includes(q) ||
                      (linked?.nombre || '').toLowerCase().includes(q) ||
                      (linked?.comuna || '').toLowerCase().includes(q)
                    )
                  })
                  .sort((a, b) => {
                    if (kitsSort === 'recientes') {
                      if (a.createdAt && b.createdAt && a.createdAt !== b.createdAt) {
                        return b.createdAt.localeCompare(a.createdAt)
                      }
                      return 0
                    }
                    const cmp = a.abonado.trim().localeCompare(b.abonado.trim(), undefined, { numeric: true, sensitivity: 'base' })
                    return kitsSort === 'asc' ? cmp : -cmp
                  })

                const totalPages = Math.max(1, Math.ceil(filteredKits.length / KITS_PER_PAGE))
                const safePage = Math.min(Math.max(1, kitsPage), totalPages)
                const startIdx = (safePage - 1) * KITS_PER_PAGE
                const pageItems = filteredKits.slice(startIdx, startIdx + KITS_PER_PAGE)

                const renderPaginationBar = () => {
                  if (filteredKits.length <= KITS_PER_PAGE) return null
                  return (
                    <div
                      style={{
                        display: 'flex',
                        justifyContent: 'space-between',
                        alignItems: 'center',
                        gap: '10px',
                        flexWrap: 'wrap',
                        padding: '10px 12px',
                        borderRadius: '10px',
                        background: '#f8fafc',
                        border: '1px solid #cbd5e1',
                      }}
                    >
                      <span style={{ fontSize: '13px', fontWeight: 700, color: '#334155' }}>
                        Mostrando <strong>{startIdx + 1}–{Math.min(startIdx + KITS_PER_PAGE, filteredKits.length)}</strong> de{' '}
                        <strong>{filteredKits.length}</strong> abonados · Página <strong>{safePage}</strong> de <strong>{totalPages}</strong>
                      </span>
                      <div style={{ display: 'flex', gap: '6px', alignItems: 'center', flexWrap: 'wrap' }}>
                        <button
                          type="button"
                          disabled={safePage <= 1}
                          onClick={() => setKitsPage(Math.max(1, safePage - 1))}
                          className="is-btn is-btn-light"
                          style={{ minHeight: '34px', padding: '5px 11px', fontSize: '12.5px', opacity: safePage <= 1 ? 0.45 : 1 }}
                        >
                          ← Anterior
                        </button>
                        {Array.from({ length: totalPages }, (_, idx) => idx + 1).map((p) => (
                          <button
                            key={p}
                            type="button"
                            onClick={() => setKitsPage(p)}
                            className={`is-btn ${p === safePage ? 'is-btn-blue' : 'is-btn-light'}`}
                            style={{ minHeight: '34px', minWidth: '36px', padding: '5px 10px', fontSize: '12.5px' }}
                          >
                            {p}
                          </button>
                        ))}
                        <button
                          type="button"
                          disabled={safePage >= totalPages}
                          onClick={() => setKitsPage(Math.min(totalPages, safePage + 1))}
                          className="is-btn is-btn-light"
                          style={{ minHeight: '34px', padding: '5px 11px', fontSize: '12.5px', opacity: safePage >= totalPages ? 0.45 : 1 }}
                        >
                          Siguiente →
                        </button>
                      </div>
                    </div>
                  )
                }

                return (
                  <>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '10px', flexWrap: 'wrap', marginBottom: '10px' }}>
                      <h3 style={{ fontSize: '15px', fontWeight: 800, color: '#0b2545', margin: 0 }}>
                        Pool de Kits Pre-configurados ({totalCount} total · 30 por página)
                      </h3>
                      <div style={{ display: 'flex', gap: '8px', alignItems: 'center', flexWrap: 'wrap' }}>
                        <input
                          value={kitsSearch}
                          onChange={(e) => {
                            setKitsSearch(e.target.value)
                            setKitsPage(1)
                          }}
                          placeholder="Buscar Abonado (ej. C840), Chip, MAC o Jardín..."
                          className="is-input"
                          style={{ minWidth: '250px', maxWidth: '320px' }}
                        />
                        <select
                          value={kitsSort}
                          onChange={(e) => {
                            setKitsSort(e.target.value as 'asc' | 'desc' | 'recientes')
                            setKitsPage(1)
                          }}
                          className="is-select"
                          style={{ width: 'auto', minWidth: '185px' }}
                        >
                          <option value="recientes">Orden: Últimos ingresados primero</option>
                          <option value="asc">Orden: Abonado C800 → C902</option>
                          <option value="desc">Orden: Abonado C902 → C800</option>
                        </select>
                        <button
                          type="button"
                          onClick={exportWorkshopLogCSV}
                          className="is-btn is-btn-green"
                          style={{ minHeight: '38px', padding: '6px 12px', fontSize: '12.5px' }}
                          title="Descargar planilla Excel/CSV con fechas y horas de ingreso al taller"
                        >
                          <FileSpreadsheet size={15} /> Excel Registro Fechas
                        </button>
                      </div>
                    </div>

                    {/* REGISTRO DE INGRESOS AL TALLER POR FECHA */}
                    <div
                      style={{
                        marginBottom: '12px',
                        padding: '10px 12px',
                        borderRadius: '10px',
                        background: '#f8fafc',
                        border: '1px solid #cbd5e1',
                      }}
                    >
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '8px', flexWrap: 'wrap', marginBottom: '8px' }}>
                        <span style={{ fontSize: '12.5px', fontWeight: 800, color: '#0b2545', textTransform: 'uppercase' }}>
                          📅 Registro de Ingreso al Taller por Fecha (Hora Chile)
                        </span>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                          <span style={{ fontSize: '12px', color: '#475569', fontWeight: 600 }}>Filtrar día exacto:</span>
                          <input
                            type="date"
                            value={kitsDateFilter}
                            onChange={(e) => {
                              setKitsDateFilter(e.target.value)
                              setKitsPage(1)
                            }}
                            className="is-input"
                            style={{ width: 'auto', minHeight: '32px', padding: '3px 8px', fontSize: '12px' }}
                          />
                          {kitsDateFilter && (
                            <button
                              type="button"
                              onClick={() => {
                                setKitsDateFilter('')
                                setKitsPage(1)
                              }}
                              className="is-btn is-btn-light"
                              style={{ minHeight: '32px', padding: '3px 9px', fontSize: '12px' }}
                            >
                              Ver todas
                            </button>
                          )}
                        </div>
                      </div>
                      <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap' }}>
                        <button
                          type="button"
                          onClick={() => {
                            setKitsDateFilter('')
                            setKitsPage(1)
                          }}
                          className={`is-btn ${kitsDateFilter === '' ? 'is-btn-blue' : 'is-btn-light'}`}
                          style={{ minHeight: '32px', padding: '4px 10px', fontSize: '12px' }}
                        >
                          Todas las fechas ({totalCount})
                        </button>
                        {availableDates.map(([dayKey, count]) => {
                          const displayDay = dayKey.includes('-') ? dayKey.split('-').reverse().join('-') : dayKey
                          return (
                            <button
                              key={dayKey}
                              type="button"
                              onClick={() => {
                                setKitsDateFilter(dayKey === kitsDateFilter ? '' : dayKey)
                                setKitsPage(1)
                              }}
                              className={`is-btn ${kitsDateFilter === dayKey ? 'is-btn-blue' : 'is-btn-light'}`}
                              style={{ minHeight: '32px', padding: '4px 10px', fontSize: '12px' }}
                            >
                              📅 {displayDay}: <strong style={{ marginLeft: '3px' }}>{count} kit{count === 1 ? '' : 's'}</strong>
                            </button>
                          )
                        })}
                      </div>
                    </div>

                    <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap', marginBottom: '12px' }}>
                      {(
                        [
                          ['todos', `Todos (${totalCount})`],
                          ['disponibles', `Disponibles Taller (${dispCount})`],
                          ['vinculados', `Instalados en Jardín (${vincCount})`],
                          ['incompletos', `Sin Chip o Sin MAC (${incCount})`],
                        ] as const
                      ).map(([key, label]) => (
                        <button
                          key={key}
                          type="button"
                          onClick={() => {
                            setKitsStatusFilter(key)
                            setKitsPage(1)
                          }}
                          className={`is-btn ${kitsStatusFilter === key ? 'is-btn-blue' : 'is-btn-light'}`}
                          style={{ minHeight: '34px', padding: '5px 12px', fontSize: '12.5px' }}
                        >
                          {label}
                        </button>
                      ))}
                    </div>

                    {missingCodes.length > 0 && missingCodes.length <= 15 && (
                      <div
                        style={{
                          marginBottom: '12px',
                          padding: '8px 12px',
                          borderRadius: '8px',
                          background: '#fffbeb',
                          border: '1px solid #fde68a',
                          color: '#92400e',
                          fontSize: '12.5px',
                        }}
                      >
                        <strong>🔎 Correlativo en Taller:</strong> Dentro del rango cargado faltan por registrar:{' '}
                        <strong>{missingCodes.join(', ')}</strong>.
                      </div>
                    )}

                    {totalCount === 0 ? (
                      <div style={{ padding: '20px', textAlign: 'center', color: '#64748b', fontSize: '14px' }}>
                        Aún no hay kits pre-configurados cargados. Registra el primero arriba (ej. <strong>C800</strong> + últimos dígitos del chip Alai).
                      </div>
                    ) : filteredKits.length === 0 ? (
                      <div style={{ padding: '20px', textAlign: 'center', color: '#64748b', fontSize: '14px' }}>
                        No hay kits que coincidan con el filtro actual.
                      </div>
                    ) : (
                      <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
                        {renderPaginationBar()}
                        <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                          {pageItems.map((k) => {
                            const linkedGarden = getLinkedGarden(k.abonado)
                            return (
                              <div
                                key={k.id}
                                style={{
                                  display: 'flex',
                                  justifyContent: 'space-between',
                                  alignItems: 'center',
                                  gap: '10px',
                                  flexWrap: 'wrap',
                                  padding: '10px 12px',
                                  borderRadius: '10px',
                                  border: linkedGarden ? '1px solid #c7d2fe' : '1px solid #a7f3d0',
                                  background: linkedGarden ? '#eef2ff' : '#f0fdf4',
                                }}
                              >
                                <div style={{ display: 'flex', gap: '10px', alignItems: 'center', flexWrap: 'wrap' }}>
                                  <span style={{ fontFamily: 'monospace', fontWeight: 900, fontSize: '15px', color: '#0b2545', background: '#fff', padding: '4px 10px', borderRadius: '8px', border: '1px solid #cbd5e1' }}>
                                    {k.abonado}
                                  </span>
                                  <div style={{ fontSize: '13px', color: '#1e293b' }}>
                                    <div>
                                      <strong>Chip:</strong>{' '}
                                      {k.simIccid ? (
                                        k.simIccid
                                      ) : (
                                        <span style={{ color: '#b45309', fontWeight: 700 }}>Sin chip asignado (toca Editar Chip)</span>
                                      )}
                                    </div>
                                    {k.panelMac ? (
                                      <div><strong>MAC Panel:</strong> <span style={{ fontFamily: 'monospace' }}>{k.panelMac}</span></div>
                                    ) : (
                                      <div style={{ fontSize: '12px', color: '#64748b' }}>MAC Panel: pendiente de anotar</div>
                                    )}
                                    <div style={{ fontSize: '12px', color: '#0369a1', fontWeight: 700, marginTop: '2px' }}>
                                      📅 Ingreso Taller: {formatKitChileDateTime(k.createdAt)}
                                      {k.updatedAt ? ` · Editado: ${formatKitChileDateTime(k.updatedAt)}` : ''}
                                    </div>
                                  </div>
                                </div>
                                <div style={{ display: 'flex', gap: '8px', alignItems: 'center', flexWrap: 'wrap' }}>
                                  {linkedGarden ? (
                                    <span className="is-badge is-badge-proceso" style={{ fontSize: '12px' }}>
                                      Instalado en #{linkedGarden.numero} {linkedGarden.nombre}
                                    </span>
                                  ) : (
                                    <span className="is-badge is-badge-instalado" style={{ fontSize: '12px' }}>
                                      Disponible en Taller
                                    </span>
                                  )}
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setNewKitForm({
                                        abonado: k.abonado,
                                        simTipo: k.simTipo || 'propia_1100',
                                        simIccid: k.simIccid || '',
                                        panelMac: k.panelMac || '',
                                        notas: k.notas || '',
                                      })
                                      window.scrollTo({ top: 0, behavior: 'smooth' })
                                      showToast(`Editando ${k.abonado} — escribe los últimos dígitos del Chip Alai arriba y guarda.`)
                                    }}
                                    className="is-btn is-btn-light"
                                    style={{ minHeight: '34px', padding: '5px 10px', fontSize: '12px' }}
                                    title="Editar Chip / MAC"
                                  >
                                    <Edit3 size={14} /> {k.simIccid ? 'Editar' : 'Agregar Chip'}
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => {
                                      const next = preconfiguredKits.filter((x) => x.id !== k.id)
                                      setPreconfiguredKits(next)
                                      void saveCloudPreconfiguredKits(next)
                                      showToast(`Kit ${k.abonado} eliminado del pool.`)
                                    }}
                                    className="is-btn is-btn-light"
                                    style={{ minHeight: '34px', padding: '5px 8px', color: '#be123c' }}
                                    title="Eliminar kit"
                                  >
                                    <Trash2 size={15} />
                                  </button>
                                </div>
                              </div>
                            )
                          })}
                        </div>
                        {renderPaginationBar()}
                      </div>
                    )}
                  </>
                )
              })()}
            </div>
          </div>
        )}
          </div>
        </div>
      </main>

      {/* GARDEN FICHA + DIGITAL ACTA MODAL */}
      {selectedId && draftGarden && (
        <div className="is-modal-backdrop">
          <div className="is-modal">
            <div className="is-modal-header">
              <div>
                <div style={{ fontSize: '13px', fontWeight: 700, color: '#93c5fd' }}>
                  JARDÍN #{draftGarden.numero} ({draftGarden.id}) · {draftGarden.comuna}
                </div>
                <h2 style={{ fontSize: '21px', fontWeight: 800, color: '#ffffff' }}>{draftGarden.nombre}</h2>
              </div>
              <button
                onClick={() => {
                  setSelectedId(null)
                  setDraftGarden(null)
                }}
                className="is-btn is-btn-outline-white"
              >
                <X size={20} />
              </button>
            </div>

            <div className="is-modal-subtabs">
              <button
                onClick={() => setDrawerTab('ficha')}
                className={`is-btn ${drawerTab === 'ficha' ? 'is-btn-blue' : 'is-btn-light'}`}
              >
                1. Ficha y Zonas
              </button>
              <button
                onClick={() => setDrawerTab('acta')}
                className={`is-btn ${drawerTab === 'acta' ? 'is-btn-green' : 'is-btn-light'}`}
              >
                2. Acta + Firma Draw
              </button>
            </div>

            <div className="is-modal-body">
              {drawerTab === 'ficha' ? (
                <>
                  <div className="is-form-grid-2">
                    <div>
                      <label className="is-label">N° Abonado (Manual · Scorpion)</label>
                      <input
                        value={draftGarden.numeroAbonado}
                        onChange={(e) => {
                          const rawAb = e.target.value.toUpperCase()
                          const cleanAb = rawAb.trim()
                          const matchedKit = preconfiguredKits.find(
                            (k) => k.abonado.trim().toUpperCase() === cleanAb
                          )
                          if (matchedKit) {
                            const currentActa = draftGarden.acta || EMPTY_ACTA
                            setDraftGarden({
                              ...draftGarden,
                              numeroAbonado: rawAb,
                              simTipo: matchedKit.simTipo,
                              simIccid: matchedKit.simIccid,
                              acta:
                                matchedKit.panelMac && !currentActa.panelSerial
                                  ? { ...currentActa, panelSerial: matchedKit.panelMac }
                                  : currentActa,
                            })
                          } else {
                            setDraftGarden({ ...draftGarden, numeroAbonado: rawAb })
                          }
                        }}
                        placeholder="Ej. C701 (auto-asocia Chip y MAC del Taller)"
                        className="is-input"
                      />
                      {(() => {
                        const ab = (draftGarden.numeroAbonado || '').trim().toUpperCase()
                        const matchedKit = ab
                          ? preconfiguredKits.find((k) => k.abonado.trim().toUpperCase() === ab)
                          : undefined
                        const dupAbGarden = ab
                          ? gardens.find(
                              (other) =>
                                other.id !== draftGarden.id &&
                                (other.numeroAbonado || '').trim().toUpperCase() === ab
                            )
                          : undefined
                        const kitSuggestions =
                          !matchedKit && ab.length >= 1
                            ? preconfiguredKits
                                .filter((k) => k.abonado.trim().toUpperCase().includes(ab))
                                .sort((a, b) => a.abonado.localeCompare(b.abonado, undefined, { numeric: true }))
                            : []

                        return (
                          <>
                            {matchedKit && (
                              <div
                                style={{
                                  marginTop: '5px',
                                  padding: '6px 9px',
                                  borderRadius: '8px',
                                  background: dupAbGarden ? '#fef2f2' : '#ecfdf5',
                                  border: dupAbGarden ? '1px solid #fecaca' : '1px solid #a7f3d0',
                                  fontSize: '12px',
                                  color: dupAbGarden ? '#991b1b' : '#065f46',
                                }}
                              >
                                <strong>
                                  {dupAbGarden
                                    ? `⚠️ Abonado ${matchedKit.abonado} ya asignado a #${dupAbGarden.numero} ${dupAbGarden.nombre}`
                                    : `✅ Kit ${matchedKit.abonado} vinculado desde Taller`}
                                </strong>
                                <div>
                                  Chip: <strong>{matchedKit.simIccid}</strong>
                                  {matchedKit.panelMac ? ` · MAC: ${matchedKit.panelMac}` : ''}
                                </div>
                              </div>
                            )}
                            {!matchedKit && dupAbGarden && (
                              <div
                                style={{
                                  marginTop: '5px',
                                  padding: '6px 9px',
                                  borderRadius: '8px',
                                  background: '#fef2f2',
                                  border: '1px solid #fecaca',
                                  fontSize: '12px',
                                  color: '#991b1b',
                                  fontWeight: 700,
                                }}
                              >
                                ⚠️ El abonado {ab} ya está asignado a #{dupAbGarden.numero} {dupAbGarden.nombre}
                              </div>
                            )}
                            {kitSuggestions.length > 0 && (
                              <div
                                style={{
                                  marginTop: '5px',
                                  border: '1px solid #cbd5e1',
                                  borderRadius: '8px',
                                  background: '#fff',
                                  overflow: 'hidden',
                                }}
                              >
                                <div style={{ padding: '4px 9px', background: '#f1f5f9', fontSize: '11px', fontWeight: 700, color: '#475569' }}>
                                  Kits Listos en Taller ({kitSuggestions.length} coincidencias — toca para vincular automático):
                                </div>
                                <div style={{ maxHeight: '220px', overflowY: 'auto' }}>
                                {kitSuggestions.map((k) => {
                                  const usedIn = gardens.find(
                                    (other) =>
                                      other.id !== draftGarden.id &&
                                      (other.numeroAbonado || '').trim().toUpperCase() === k.abonado.trim().toUpperCase()
                                  )
                                  return (
                                    <button
                                      key={k.id}
                                      type="button"
                                      onClick={() => {
                                        const currentActa = draftGarden.acta || EMPTY_ACTA
                                        setDraftGarden({
                                          ...draftGarden,
                                          numeroAbonado: k.abonado,
                                          simTipo: k.simTipo,
                                          simIccid: k.simIccid,
                                          acta: k.panelMac
                                            ? { ...currentActa, panelSerial: k.panelMac }
                                            : currentActa,
                                        })
                                      }}
                                      style={{
                                        width: '100%',
                                        textAlign: 'left',
                                        padding: '7px 9px',
                                        border: 'none',
                                        borderTop: '1px solid #e2e8f0',
                                        background: usedIn ? '#fffbeb' : '#fff',
                                        cursor: 'pointer',
                                        display: 'flex',
                                        justifyContent: 'space-between',
                                        alignItems: 'center',
                                        gap: '8px',
                                        fontSize: '12px',
                                      }}
                                    >
                                      <span>
                                        <strong style={{ fontFamily: 'monospace' }}>{k.abonado}</strong> · {k.simIccid}
                                      </span>
                                      {usedIn ? (
                                        <span style={{ color: '#92400e', fontWeight: 700 }}>Ya en #{usedIn.numero}</span>
                                      ) : (
                                        <span style={{ color: '#047857', fontWeight: 700 }}>Disponible</span>
                                      )}
                                    </button>
                                  )
                                })}
                                </div>
                              </div>
                            )}
                          </>
                        )
                      })()}
                    </div>
                    <div>
                      <label className="is-label">Centro Gestor Integra</label>
                      <input
                        value={draftGarden.centroGestor || ''}
                        onChange={(e) => setDraftGarden({ ...draftGarden, centroGestor: e.target.value })}
                        placeholder="Ej. E143003000"
                        className="is-input"
                      />
                    </div>
                    <div>
                      <label className="is-label">Prioridad</label>
                      <select
                        value={draftGarden.prioridad}
                        onChange={(e) =>
                          setDraftGarden({ ...draftGarden, prioridad: e.target.value as GardenPriority })
                        }
                        className="is-select"
                      >
                        <option value="estandar">Estándar</option>
                        <option value="zona_roja">Zona Roja (Prioridad Máxima)</option>
                        <option value="vacaciones_post13">Vacaciones Post-13 (Cuadrilla Integra)</option>
                      </select>
                    </div>
                    <div>
                      <label className="is-label">Estado (Automático según avance)</label>
                      <div
                        style={{
                          padding: '10px 14px',
                          borderRadius: '10px',
                          fontWeight: 800,
                          fontSize: '13.5px',
                          background: draftGarden.estado === 'instalado' ? '#dcfce7' : '#fef3c7',
                          color: draftGarden.estado === 'instalado' ? '#166534' : '#92400e',
                          border: `1px solid ${draftGarden.estado === 'instalado' ? '#86efac' : '#fcd34d'}`,
                        }}
                      >
                        {draftGarden.estado === 'instalado'
                          ? '✅ INSTALADO'
                          : '⏳ PENDIENTE DE INSTALACIÓN (se marca INSTALADO al cerrar orden)'}
                      </div>
                    </div>
                  </div>

                  <div className="is-section-box">
                    <div className="is-form-grid-2">
                      <div>
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                          <label className="is-label">Enlace Google Maps (Verídico)</label>
                          <label style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', fontSize: '13px', fontWeight: 700, color: '#047857' }}>
                            <input
                              type="checkbox"
                              checked={draftGarden.mapsConfirmado}
                              onChange={(e) =>
                                setDraftGarden({ ...draftGarden, mapsConfirmado: e.target.checked })
                              }
                            />
                            Confirmado
                          </label>
                        </div>
                        <input
                          value={draftGarden.googleMapsUrl}
                          onChange={(e) => setDraftGarden({ ...draftGarden, googleMapsUrl: e.target.value })}
                          className="is-input"
                        />
                      </div>
                      <div className="is-form-grid-2">
                        <div>
                          <label className="is-label">Tipo SIM 4G</label>
                          <select
                            value={draftGarden.simTipo}
                            onChange={(e) =>
                              setDraftGarden({ ...draftGarden, simTipo: e.target.value as SimType })
                            }
                            className="is-select"
                          >
                            <option value="propia_1100">{isAdmin ? 'SIM Gama Alai ($1.100+IVA · Stock 160)' : 'SIM Gama 4G (Stock Alai)'}</option>
                            <option value="multicarrier_silia_230">{isAdmin ? 'Multicarrier Silia (US$ 2,30 · Manual)' : 'SIM Multicarrier Silia (Manual)'}</option>
                            <option value="otra_manual">Otra / Ingreso manual</option>
                            <option value="sin_asignar">Sin asignar</option>
                          </select>
                        </div>
                        <div>
                          <label className="is-label">
                            {draftGarden.simTipo === 'multicarrier_silia_230' || draftGarden.simTipo === 'otra_manual'
                              ? 'Número de Chip (ingreso manual)'
                              : 'Número de Chip (últimos dígitos o teléfono)'}
                          </label>
                          <input
                            value={draftGarden.simIccid}
                            onChange={(e) => setDraftGarden({ ...draftGarden, simIccid: e.target.value })}
                            placeholder={
                              draftGarden.simTipo === 'multicarrier_silia_230' || draftGarden.simTipo === 'otra_manual'
                                ? 'Ingresa manualmente N° de chip o teléfono'
                                : 'Ej. 15008 o 926714536 (cruza automático con Alai)'
                            }
                            className="is-input"
                          />
                          {(() => {
                            const isManualSim =
                              draftGarden.simTipo === 'multicarrier_silia_230' || draftGarden.simTipo === 'otra_manual'
                            const rawVal = draftGarden.simIccid || ''
                            const matched = !isManualSim ? lookupSimEntry(rawVal) : undefined
                            const alreadyFormatted = matched && rawVal === formatSimValue(matched)
                            const suggestions = !isManualSim && !alreadyFormatted ? searchSimCatalog(rawVal, 6) : []

                            const findUsedInGarden = (chip: string, numero: string) =>
                              gardens.find(
                                (other) =>
                                  other.id !== draftGarden.id &&
                                  other.simIccid &&
                                  (normalizeDigits(other.simIccid).includes(chip) ||
                                    normalizeDigits(other.simIccid).includes(numero))
                              )

                            const dupGarden = matched ? findUsedInGarden(matched.chip, matched.numero) : undefined

                            return (
                              <>
                                {matched && (
                                  <div
                                    style={{
                                      marginTop: '6px',
                                      padding: '7px 10px',
                                      borderRadius: '8px',
                                      background: dupGarden ? '#fef2f2' : '#ecfdf5',
                                      border: dupGarden ? '1px solid #fecaca' : '1px solid #a7f3d0',
                                      fontSize: '12px',
                                      color: dupGarden ? '#991b1b' : '#065f46',
                                      display: 'flex',
                                      alignItems: 'center',
                                      justifyContent: 'space-between',
                                      gap: '8px',
                                      flexWrap: 'wrap',
                                    }}
                                  >
                                    <div>
                                      <strong>{dupGarden ? '⚠️ Chip duplicado:' : '✅ Chip Alai verificado:'}</strong>{' '}
                                      Fono <strong>+56 {matched.numero}</strong> · Chip{' '}
                                      <span style={{ fontFamily: 'monospace' }}>{matched.chip}</span>{' '}
                                      <span style={{ opacity: 0.8 }}>({matched.lote})</span>
                                      {dupGarden && (
                                        <div style={{ fontWeight: 800, marginTop: '2px' }}>
                                          Ya asignado en #{dupGarden.numero} {dupGarden.nombre}
                                        </div>
                                      )}
                                    </div>
                                    {!alreadyFormatted && (
                                      <button
                                        type="button"
                                        onClick={() =>
                                          setDraftGarden({
                                            ...draftGarden,
                                            simIccid: formatSimValue(matched),
                                            simTipo: draftGarden.simTipo === 'sin_asignar' ? 'propia_1100' : draftGarden.simTipo,
                                          })
                                        }
                                        style={{
                                          background: '#059669',
                                          color: '#fff',
                                          border: 'none',
                                          borderRadius: '6px',
                                          padding: '4px 10px',
                                          fontSize: '12px',
                                          fontWeight: 700,
                                          cursor: 'pointer',
                                        }}
                                      >
                                        Aplicar ambos
                                      </button>
                                    )}
                                  </div>
                                )}

                                {suggestions.length > 0 && (
                                  <div
                                    style={{
                                      marginTop: '6px',
                                      border: '1px solid #cbd5e1',
                                      borderRadius: '8px',
                                      background: '#fff',
                                      overflow: 'hidden',
                                      boxShadow: '0 4px 12px rgba(15,23,42,0.08)',
                                    }}
                                  >
                                    <div
                                      style={{
                                        padding: '5px 10px',
                                        background: '#f1f5f9',
                                        fontSize: '11px',
                                        fontWeight: 700,
                                        color: '#475569',
                                      }}
                                    >
                                      Coincidencias en Stock Alai (160 SIMs · Toca para seleccionar):
                                    </div>
                                    {suggestions.map((s) => {
                                      const used = findUsedInGarden(s.chip, s.numero)
                                      return (
                                        <button
                                          key={s.chip}
                                          type="button"
                                          onClick={() =>
                                            setDraftGarden({
                                              ...draftGarden,
                                              simIccid: formatSimValue(s),
                                              simTipo: draftGarden.simTipo === 'sin_asignar' ? 'propia_1100' : draftGarden.simTipo,
                                            })
                                          }
                                          style={{
                                            width: '100%',
                                            textAlign: 'left',
                                            padding: '8px 10px',
                                            border: 'none',
                                            borderTop: '1px solid #e2e8f0',
                                            background: used ? '#fffbeb' : '#fff',
                                            cursor: 'pointer',
                                            display: 'flex',
                                            justifyContent: 'space-between',
                                            alignItems: 'center',
                                            gap: '8px',
                                            flexWrap: 'wrap',
                                            fontSize: '12.5px',
                                          }}
                                        >
                                          <span>
                                            <strong style={{ color: '#0b2545' }}>+56 {s.numero}</strong>{' '}
                                            <span style={{ color: '#475569', fontFamily: 'monospace', fontSize: '11.5px' }}>
                                              · Chip ...{s.chip.slice(-6)}
                                            </span>
                                          </span>
                                          <span style={{ display: 'flex', gap: '6px', alignItems: 'center' }}>
                                            <span
                                              style={{
                                                fontSize: '11px',
                                                padding: '2px 6px',
                                                borderRadius: '999px',
                                                background: '#e0e7ff',
                                                color: '#3730a3',
                                                fontWeight: 700,
                                              }}
                                            >
                                              {s.lote.includes('04-12') ? 'Lote 04-12' : 'Lote 12-08'}
                                            </span>
                                            {used && (
                                              <span
                                                style={{
                                                  fontSize: '11px',
                                                  padding: '2px 6px',
                                                  borderRadius: '999px',
                                                  background: '#fef3c7',
                                                  color: '#92400e',
                                                  fontWeight: 700,
                                                }}
                                              >
                                                Ya en #{used.numero} {used.nombre}
                                              </span>
                                            )}
                                          </span>
                                        </button>
                                      )
                                    })}
                                  </div>
                                )}
                              </>
                            )
                          })()}
                        </div>
                      </div>
                    </div>
                  </div>

                  <div className="is-section-box">
                    <h3 style={{ fontSize: '15px', fontWeight: 800, color: '#0b2545' }}>
                      Paz Ciudadana, Plan Cuadrante ({draftGarden.comuna}) y Teléfonos del Jardín
                    </h3>
                    <div className="is-form-grid-2">
                      <div>
                        <label className="is-label">Paz Ciudadana / Seguridad Municipal</label>
                        <input
                          value={draftGarden.seguridadCiudadanaNombre}
                          onChange={(e) =>
                            setDraftGarden({ ...draftGarden, seguridadCiudadanaNombre: e.target.value })
                          }
                          className="is-input"
                        />
                      </div>
                      <div>
                        <label className="is-label">Fono Paz Ciudadana</label>
                        <div style={{ display: 'flex', gap: '8px' }}>
                          <input
                            value={draftGarden.seguridadCiudadanaFono}
                            onChange={(e) =>
                              setDraftGarden({ ...draftGarden, seguridadCiudadanaFono: e.target.value })
                            }
                            inputMode="tel"
                            className="is-input"
                          />
                          {draftGarden.seguridadCiudadanaFono && (
                            <a
                              href={`tel:${draftGarden.seguridadCiudadanaFono.replace(/\s+/g, '')}`}
                              className="is-btn is-btn-green"
                              title="Llamar Paz Ciudadana"
                            >
                              <Phone size={17} />
                            </a>
                          )}
                        </div>
                      </div>
                      <div>
                        <label className="is-label">Comisaría / Tenencia / Retén</label>
                        <input
                          value={draftGarden.comisariaJurisdiccional}
                          onChange={(e) =>
                            setDraftGarden({ ...draftGarden, comisariaJurisdiccional: e.target.value })
                          }
                          className="is-input"
                        />
                      </div>
                      <div>
                        <label className="is-label">N° de Cuadrante (Plan Cuadrante)</label>
                        <input
                          value={draftGarden.planCuadrante}
                          onChange={(e) => setDraftGarden({ ...draftGarden, planCuadrante: e.target.value })}
                          placeholder="Ej. Cuadrante 42"
                          className="is-input"
                        />
                      </div>
                      <div>
                        <label className="is-label">Fono Directo Cuadrante</label>
                        <div style={{ display: 'flex', gap: '8px' }}>
                          <input
                            value={draftGarden.planCuadranteFono || ''}
                            onChange={(e) =>
                              setDraftGarden({ ...draftGarden, planCuadranteFono: e.target.value })
                            }
                            placeholder="+56 9 ..."
                            inputMode="tel"
                            className="is-input"
                          />
                          {draftGarden.planCuadranteFono && (
                            <a
                              href={`tel:${draftGarden.planCuadranteFono.replace(/\s+/g, '')}`}
                              className="is-btn is-btn-blue"
                              title="Llamar Cuadrante"
                            >
                              <Phone size={17} />
                            </a>
                          )}
                        </div>
                      </div>
                      <div>
                        <label className="is-label">
                          Palabra Verificación <span style={{ color: '#059669' }}>(No excluyente)</span>
                        </label>
                        <input
                          value={draftGarden.palabraVerificacion}
                          onChange={(e) =>
                            setDraftGarden({ ...draftGarden, palabraVerificacion: e.target.value })
                          }
                          placeholder="Opcional"
                          className="is-input"
                        />
                      </div>
                    </div>

                    <div style={{ display: 'flex', flexDirection: 'column', gap: '10px', marginTop: '10px' }}>
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                        <label className="is-label" style={{ marginBottom: 0 }}>
                          Teléfonos con Cargo del Jardín (Protocolo de Llamados)
                        </label>
                        <button
                          type="button"
                          onClick={() =>
                            setDraftGarden({
                              ...draftGarden,
                              contactos: [
                                ...draftGarden.contactos,
                                { nombre: '', cargo: '', telefono: '' },
                              ],
                            })
                          }
                          className="is-btn is-btn-blue"
                        >
                          <Plus size={16} /> Agregar Contacto
                        </button>
                      </div>
                      {draftGarden.contactos.map((c, idx) => (
                        <div key={idx} className="is-contact-card">
                          <div className="is-contact-row">
                            <input
                              value={c.nombre}
                              onChange={(e) => {
                                const next = [...draftGarden.contactos]
                                next[idx] = { ...next[idx], nombre: e.target.value }
                                setDraftGarden({ ...draftGarden, contactos: next })
                              }}
                              placeholder="Nombre completo"
                              className="is-input"
                            />
                            <input
                              value={c.cargo}
                              onChange={(e) => {
                                const next = [...draftGarden.contactos]
                                next[idx] = { ...next[idx], cargo: e.target.value }
                                setDraftGarden({ ...draftGarden, contactos: next })
                              }}
                              placeholder="Cargo (ej. Directora, Subrogante)"
                              className="is-input"
                            />
                            <div style={{ display: 'flex', gap: '8px' }}>
                              <input
                                value={c.telefono}
                                onChange={(e) => {
                                  const next = [...draftGarden.contactos]
                                  next[idx] = { ...next[idx], telefono: e.target.value }
                                  setDraftGarden({ ...draftGarden, contactos: next })
                                }}
                                placeholder="+56 9 ..."
                                inputMode="tel"
                                className="is-input"
                              />
                              {c.telefono && (
                                <a
                                  href={`tel:${c.telefono.replace(/\s+/g, '')}`}
                                  className="is-btn is-btn-green"
                                  title="Llamar"
                                >
                                  <Phone size={17} />
                                </a>
                              )}
                              {draftGarden.contactos.length > 1 && (
                                <button
                                  type="button"
                                  onClick={() =>
                                    setDraftGarden({
                                      ...draftGarden,
                                      contactos: draftGarden.contactos.filter((_, i) => i !== idx),
                                    })
                                  }
                                  className="is-btn is-btn-light"
                                  style={{ color: '#be123c' }}
                                  title="Eliminar contacto"
                                >
                                  <Trash2 size={16} />
                                </button>
                              )}
                            </div>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>

                  <div className="is-section-box" style={{ background: '#f0fdf4', borderColor: '#86efac' }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img
                          src="/images/click-logo.png"
                          alt="Logo App Click"
                          style={{
                            height: '38px',
                            width: 'auto',
                            borderRadius: '8px',
                            background: '#ffffff',
                            padding: '3px 6px',
                            border: '1px solid #cbd5e1',
                          }}
                        />
                        <div>
                          <h3 style={{ fontSize: '15px', fontWeight: 800, color: '#166534', margin: 0 }}>
                            App Móvil Click (Armar / Desarmar)
                          </h3>
                          <div style={{ fontSize: '12px', color: '#334155', fontWeight: 500 }}>
                            Instalar &quot;Click&quot; → Ingresar con Google → anotar correo abajo
                          </div>
                        </div>
                      </div>
                      <label
                        style={{
                          display: 'inline-flex',
                          alignItems: 'center',
                          gap: '8px',
                          fontSize: '14px',
                          fontWeight: 800,
                          color: draftGarden.appClickHabilitada ? '#047857' : '#b45309',
                          background: '#ffffff',
                          padding: '6px 12px',
                          borderRadius: '999px',
                          border: '1px solid #cbd5e1',
                          cursor: 'pointer',
                        }}
                      >
                        <input
                          type="checkbox"
                          checked={!!draftGarden.appClickHabilitada}
                          onChange={(e) =>
                            setDraftGarden({ ...draftGarden, appClickHabilitada: e.target.checked })
                          }
                          style={{ width: '18px', height: '18px' }}
                        />
                        {draftGarden.appClickHabilitada ? 'Click Habilitada y Probada' : 'Pendiente activar en Netio'}
                      </label>
                    </div>
                    <div>
                      <label className="is-label">
                        Correos registrados en App Click (Directora / Subrogante — para activar en consola Netio)
                      </label>
                      <input
                        value={draftGarden.correosAppClick || ''}
                        onChange={(e) =>
                          setDraftGarden({ ...draftGarden, correosAppClick: e.target.value })
                        }
                        placeholder="Ej. directora@integra.cl, subrogante@gmail.com"
                        className="is-input"
                      />
                    </div>
                  </div>

                  <div
                    className="is-section-box"
                    style={{
                      background: draftGarden.senalesMonitoreoConfirmadas ? '#e0f2fe' : '#f8fafc',
                      borderColor: draftGarden.senalesMonitoreoConfirmadas ? '#38bdf8' : '#cbd5e1',
                    }}
                  >
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
                      <div>
                        <h3 style={{ fontSize: '15px', fontWeight: 800, color: '#075985', margin: 0, display: 'flex', alignItems: 'center', gap: '6px' }}>
                          <Signal size={17} /> Prueba de Señales a Central de Monitoreo (Scorpion)
                        </h3>
                        <p style={{ fontSize: '12.5px', color: '#334155', margin: '3px 0 0' }}>
                          Visualiza en vivo las señales reales que llegan a Monitoreo Online para este abonado (actualización automática cada 5s) sin tener que llamar a Central.
                        </p>
                      </div>
                      <label
                        style={{
                          display: 'inline-flex',
                          alignItems: 'center',
                          gap: '8px',
                          fontSize: '13.5px',
                          fontWeight: 800,
                          color: draftGarden.senalesMonitoreoConfirmadas ? '#0369a1' : '#b45309',
                          background: '#ffffff',
                          padding: '8px 14px',
                          borderRadius: '999px',
                          border: draftGarden.senalesMonitoreoConfirmadas ? '1.5px solid #0284c7' : '1.5px solid #cbd5e1',
                          cursor: 'pointer',
                        }}
                      >
                        <input
                          type="checkbox"
                          checked={!!draftGarden.senalesMonitoreoConfirmadas}
                          onChange={(e) =>
                            setDraftGarden({
                              ...draftGarden,
                              senalesMonitoreoConfirmadas: e.target.checked,
                              senalesVerificadasAt: e.target.checked ? new Date().toISOString() : undefined,
                            })
                          }
                          style={{ width: '18px', height: '18px' }}
                        />
                        {draftGarden.senalesMonitoreoConfirmadas
                          ? 'Señales Confirmadas OK en Monitoreo'
                          : 'Pendiente confirmar señales en Central'}
                      </label>
                    </div>
                    <LiveSignalsMonitor
                      cuenta={draftGarden.numeroAbonado}
                      confirmed={!!draftGarden.senalesMonitoreoConfirmadas}
                      onConfirm={(ok) =>
                        setDraftGarden({
                          ...draftGarden,
                          senalesMonitoreoConfirmadas: ok,
                          senalesVerificadasAt: ok ? new Date().toISOString() : undefined,
                        })
                      }
                    />
                  </div>

                  <div className="is-section-box">
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
                      <h3 style={{ fontSize: '15px', fontWeight: 800, color: '#047857' }}>
                        Registro de Zonas del Jardín (Solo Zonas · sin SN)
                      </h3>
                      <button
                        type="button"
                        onClick={() => {
                          const nextNum =
                            draftGarden.zonas.reduce((max, z) => Math.max(max, z.zona), 0) + 1
                          setDraftGarden({
                            ...draftGarden,
                            zonas: [
                              ...draftGarden.zonas,
                              {
                                zona: nextNum,
                                tipo: 'Presencia',
                                ubicacion: '',
                              },
                            ],
                          })
                        }}
                        className="is-btn is-btn-green"
                      >
                        <Plus size={16} /> Agregar Zona
                      </button>
                    </div>
                    {draftGarden.zonas.map((z, idx) => (
                      <div key={idx} className="is-zone-row">
                        <div style={{ fontWeight: 800, color: '#1d4ed8', whiteSpace: 'nowrap' }}>
                          Zona {z.zona}
                        </div>
                        <select
                          value={z.tipo}
                          onChange={(e) => {
                            const next = [...draftGarden.zonas]
                            next[idx] = { ...next[idx], tipo: e.target.value as ZoneEntry['tipo'] }
                            setDraftGarden({ ...draftGarden, zonas: next })
                          }}
                          className="is-select"
                        >
                          <option value="Control Remoto">Control Remoto (Armar/Desarmar)</option>
                          <option value="Apertura">Apertura (Magnético)</option>
                          <option value="Presencia">Presencia (PIR)</option>
                          <option value="Panico">Pánico</option>
                          <option value="Repetidor">Repetidor</option>
                          <option value="Otro">Otro</option>
                        </select>
                        <input
                          value={z.ubicacion}
                          onChange={(e) => {
                            const next = [...draftGarden.zonas]
                            next[idx] = { ...next[idx], ubicacion: e.target.value }
                            setDraftGarden({ ...draftGarden, zonas: next })
                          }}
                          placeholder="Ubicación / detalle (ej. Armar/Desarmar, Acceso Principal)"
                          className="is-input is-zone-ubic"
                        />
                        <button
                          type="button"
                          onClick={() =>
                            setDraftGarden({
                              ...draftGarden,
                              zonas: draftGarden.zonas.filter((_, i) => i !== idx),
                            })
                          }
                          className="is-btn is-btn-light"
                          style={{ color: '#be123c' }}
                          title="Eliminar zona"
                        >
                          <Trash2 size={16} />
                        </button>
                      </div>
                    ))}
                    <button
                      type="button"
                      onClick={() => {
                        const nextNum =
                          draftGarden.zonas.reduce((max, z) => Math.max(max, z.zona), 0) + 1
                        setDraftGarden({
                          ...draftGarden,
                          zonas: [
                            ...draftGarden.zonas,
                            {
                              zona: nextNum,
                              tipo: 'Presencia',
                              ubicacion: '',
                            },
                          ],
                        })
                      }}
                      className="is-btn is-btn-green"
                      style={{ width: '100%' }}
                    >
                      <Plus size={18} /> Agregar Otra Zona (Zona {draftGarden.zonas.reduce((max, z) => Math.max(max, z.zona), 0) + 1})
                    </button>
                  </div>

                  <div className="is-section-box" style={{ background: '#fffbeb', borderColor: '#f59e0b' }}>
                    <h3 style={{ fontSize: '15px', fontWeight: 800, color: '#92400e' }}>
                      Observaciones Generales y Elementos Adicionales (antes de cerrar orden)
                    </h3>
                    <div>
                      <label className="is-label">Observaciones generales del jardín / instalación</label>
                      <textarea
                        rows={3}
                        value={draftGarden.acta?.observaciones || ''}
                        onChange={(e) =>
                          setDraftGarden({
                            ...draftGarden,
                            acta: { ...(draftGarden.acta || EMPTY_ACTA), observaciones: e.target.value },
                          })
                        }
                        placeholder="Anota observaciones generales, acceso, señal 4G, comentarios de la Directora..."
                        className="is-textarea"
                      />
                    </div>
                    <div>
                      <label style={{ display: 'flex', alignItems: 'center', gap: '8px', fontSize: '14px', fontWeight: 700, color: '#92400e', marginBottom: '6px' }}>
                        <input
                          type="checkbox"
                          checked={Boolean(draftGarden.acta?.requiereAdicionales)}
                          onChange={(e) =>
                            setDraftGarden({
                              ...draftGarden,
                              acta: {
                                ...(draftGarden.acta || EMPTY_ACTA),
                                requiereAdicionales: e.target.checked,
                              },
                            })
                          }
                          style={{ width: '18px', height: '18px' }}
                        />
                        Cliente solicita elementos adicionales (se incluirá en el Informe de Recepción Final)
                      </label>
                      <textarea
                        rows={2}
                        value={draftGarden.acta?.detalleAdicionales || ''}
                        onChange={(e) => {
                          const val = e.target.value
                          setDraftGarden({
                            ...draftGarden,
                            acta: {
                              ...(draftGarden.acta || EMPTY_ACTA),
                              detalleAdicionales: val,
                              requiereAdicionales: val.trim().length > 0 ? true : Boolean(draftGarden.acta?.requiereAdicionales),
                            },
                          })
                        }}
                        placeholder="Ej. Solicita 2 PIR adicionales en sala cuna, 1 magnético bodega, 1 control remoto extra..."
                        className="is-textarea"
                      />
                    </div>
                  </div>
                </>
              ) : (
                <>
                  <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: '14px' }}>
                    <div>
                      <label className="is-label">Fecha Instalación</label>
                      <input
                        type="date"
                        value={draftGarden.acta?.fechaInstalacion || ''}
                        onChange={(e) =>
                          setDraftGarden({
                            ...draftGarden,
                            acta: { ...(draftGarden.acta || EMPTY_ACTA), fechaInstalacion: e.target.value },
                          })
                        }
                        className="is-input"
                      />
                    </div>
                    <div>
                      <label className="is-label">Técnicos / Cuadrilla</label>
                      <input
                        value={draftGarden.acta?.tecnicos || ''}
                        onChange={(e) =>
                          setDraftGarden({
                            ...draftGarden,
                            acta: { ...(draftGarden.acta || EMPTY_ACTA), tecnicos: e.target.value },
                          })
                        }
                        placeholder="Ej. Tomás Toro / Andrés"
                        className="is-input"
                      />
                    </div>
                    <div>
                      <label className="is-label" style={{ color: '#047857' }}>
                        MAC Panel Vetti *
                      </label>
                      <input
                        value={draftGarden.acta?.panelSerial || ''}
                        onChange={(e) =>
                          setDraftGarden({
                            ...draftGarden,
                            acta: { ...(draftGarden.acta || EMPTY_ACTA), panelSerial: e.target.value },
                          })
                        }
                        placeholder="Ej. AA:BB:CC:DD:EE:FF (vincula a Silia)"
                        className="is-input"
                      />
                    </div>
                    <div
                      style={{
                        gridColumn: '1 / -1',
                        background: '#eff6ff',
                        border: '1px solid #bfdbfe',
                        borderRadius: '10px',
                        padding: '10px 12px',
                        fontSize: '13px',
                        color: '#1e40af',
                        fontWeight: 600,
                      }}
                    >
                      Fase 1 en ejecución: Sistema de Alarma Vetti 4G + 1 Control Remoto + App Click. Las 2 Cámaras IP Exteriores quedan programadas para Fase 2 (vuelta de vacaciones).
                    </div>
                    <div>
                      <label className="is-label">Fotos de Respaldo (Solo Equipos)</label>
                      <label className="is-btn is-btn-light" style={{ width: '100%', cursor: 'pointer' }}>
                        <Camera size={16} color="#1d4ed8" />
                        Tomar / Subir fotos ({draftGarden.acta?.fotos?.length || 0}/4)
                        <input
                          type="file"
                          accept="image/*"
                          capture="environment"
                          multiple
                          onChange={handlePhotoUpload}
                          style={{ display: 'none' }}
                        />
                      </label>
                    </div>
                  </div>

                  {draftGarden.acta?.fotos && draftGarden.acta.fotos.length > 0 && (
                    <div style={{ display: 'flex', flexWrap: 'wrap', gap: '10px' }}>
                      {draftGarden.acta.fotos.map((src, i) => (
                        <div key={i} style={{ position: 'relative' }}>
                          {/* eslint-disable-next-line @next/next/no-img-element */}
                          <img
                            src={src}
                            alt={`Foto ${i + 1}`}
                            style={{ height: '84px', width: '120px', objectFit: 'cover', borderRadius: '10px', border: '1px solid #cbd5e1' }}
                          />
                          <button
                            type="button"
                            onClick={() =>
                              setDraftGarden({
                                ...draftGarden,
                                acta: {
                                  ...(draftGarden.acta || EMPTY_ACTA),
                                  fotos: (draftGarden.acta?.fotos || []).filter((_, idx) => idx !== i),
                                },
                              })
                            }
                            style={{
                              position: 'absolute',
                              top: '-6px',
                              right: '-6px',
                              background: '#e11d48',
                              color: '#fff',
                              border: 'none',
                              borderRadius: '999px',
                              padding: '3px',
                              cursor: 'pointer',
                            }}
                          >
                            <X size={13} />
                          </button>
                        </div>
                      ))}
                    </div>
                  )}

                  {/* DATOS DEL INMUEBLE PARA CENTRAL / TAMARA (EXCLUYENTE AL CERRAR; NO SALE EN ACTA PDF INTEGRA) */}
                  <div
                    style={{
                      background: '#eef2ff',
                      border: '1.5px solid #6366f1',
                      borderRadius: '12px',
                      padding: '14px',
                      display: 'flex',
                      flexDirection: 'column',
                      gap: '12px',
                    }}
                  >
                    <div>
                      <div style={{ fontSize: '14px', fontWeight: 900, color: '#312e81', display: 'flex', alignItems: 'center', gap: '7px', flexWrap: 'wrap' }}>
                        <Building2 size={16} />
                        Datos del Inmueble para Central / Tamara * (Excluyente para cerrar orden)
                      </div>
                      <div style={{ fontSize: '12px', color: '#4338ca', marginTop: '2px' }}>
                        Uso exclusivo de Central de Monitoreo / Scorpion (NO aparece en el Acta PDF entregada a Integra).
                      </div>
                    </div>

                    <div>
                      <label className="is-label" style={{ color: '#312e81' }}>
                        Foto del Inmueble por Fuera / Fachada (Opcional · No excluyente)
                      </label>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '12px', flexWrap: 'wrap' }}>
                        <label
                          className="is-btn is-btn-blue"
                          style={{ cursor: 'pointer', display: 'inline-flex', alignItems: 'center', gap: '6px' }}
                        >
                          <Camera size={16} />
                          {draftGarden.fotoFachadaDataUrl ? 'Cambiar Foto Fachada' : 'Tomar / Subir Foto Fachada (Opcional)'}
                          <input
                            type="file"
                            accept="image/*"
                            capture="environment"
                            onChange={handleFacadePhotoUpload}
                            style={{ display: 'none' }}
                          />
                        </label>
                        {draftGarden.fotoFachadaDataUrl ? (
                          <div style={{ position: 'relative', display: 'inline-block' }}>
                            <img
                              src={draftGarden.fotoFachadaDataUrl}
                              alt="Fachada del inmueble"
                              style={{
                                width: '110px',
                                height: '80px',
                                objectFit: 'cover',
                                borderRadius: '10px',
                                border: '2px solid #059669',
                              }}
                            />
                            <button
                              type="button"
                              onClick={() => setDraftGarden({ ...draftGarden, fotoFachadaDataUrl: '' })}
                              style={{
                                position: 'absolute',
                                top: '-6px',
                                right: '-6px',
                                background: '#e11d48',
                                color: '#fff',
                                border: 'none',
                                borderRadius: '999px',
                                padding: '3px',
                                cursor: 'pointer',
                              }}
                            >
                              <X size={13} />
                            </button>
                          </div>
                        ) : (
                          <span style={{ fontSize: '12px', fontWeight: 600, color: '#64748b' }}>
                            Sin foto exterior aún (opcional)
                          </span>
                        )}
                      </div>
                    </div>

                    {/* Fotos Etiqueta / Código QR Cámaras Uniview (Opcional · NO excluyente) */}
                    <div
                      style={{
                        marginTop: '10px',
                        padding: '12px',
                        borderRadius: '12px',
                        border: '1px solid #bae6fd',
                        background: '#f0f9ff',
                      }}
                    >
                      <div style={{ fontSize: '12px', fontWeight: 800, color: '#0369a1', marginBottom: '4px' }}>
                        📷 Fotos Etiqueta / Código QR Cámaras Uniview (Opcional · No Excluyente)
                      </div>
                      <div style={{ fontSize: '11px', color: '#334155', marginBottom: '10px' }}>
                        Toma foto nítida al código QR de cada cámara para asociarla remotamente en EZCloud / EZStation desde la oficina.
                      </div>
                      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: '10px' }}>
                        {([1, 2] as const).map((slot) => {
                          const qrSrc = slot === 1 ? draftGarden.cam1QrPhotoDataUrl : draftGarden.cam2QrPhotoDataUrl
                          return (
                            <div
                              key={slot}
                              style={{
                                background: '#ffffff',
                                border: '1px solid #cbd5e1',
                                borderRadius: '10px',
                                padding: '10px',
                                display: 'flex',
                                flexDirection: 'column',
                                gap: '8px',
                              }}
                            >
                              <div style={{ fontSize: '12px', fontWeight: 700, color: '#0f172a' }}>
                                Cámara {slot} ({slot === 1 ? 'Acceso Principal' : 'Interior / Patio'})
                              </div>
                              <label
                                className="is-btn"
                                style={{
                                  cursor: 'pointer',
                                  display: 'inline-flex',
                                  alignItems: 'center',
                                  justifyContent: 'center',
                                  gap: '6px',
                                  background: '#0284c7',
                                  color: '#fff',
                                  fontSize: '12px',
                                }}
                              >
                                <Camera size={15} />
                                {qrSrc ? `Cambiar Foto QR Cám. ${slot}` : `Subir Foto QR Cám. ${slot}`}
                                <input
                                  type="file"
                                  accept="image/*"
                                  capture="environment"
                                  onChange={(e) => handleCameraQrUpload(slot, e)}
                                  style={{ display: 'none' }}
                                />
                              </label>
                              {qrSrc ? (
                                <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                                  <img
                                    src={qrSrc}
                                    alt={`QR Cámara ${slot}`}
                                    onClick={() =>
                                      setQrLightbox({
                                        label: `${draftGarden.numeroAbonado || draftGarden.id} · ${draftGarden.nombre} — QR Cámara ${slot}`,
                                        src: qrSrc,
                                      })
                                    }
                                    style={{
                                      width: '74px',
                                      height: '74px',
                                      objectFit: 'cover',
                                      borderRadius: '8px',
                                      border: '2px solid #0284c7',
                                      cursor: 'zoom-in',
                                    }}
                                  />
                                  <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
                                    <button
                                      type="button"
                                      onClick={() =>
                                        setQrLightbox({
                                          label: `${draftGarden.numeroAbonado || draftGarden.id} · ${draftGarden.nombre} — QR Cámara ${slot}`,
                                          src: qrSrc,
                                        })
                                      }
                                      style={{
                                        background: '#0f172a',
                                        color: '#fff',
                                        border: 'none',
                                        borderRadius: '8px',
                                        padding: '5px 10px',
                                        fontSize: '11px',
                                        fontWeight: 700,
                                        cursor: 'pointer',
                                      }}
                                    >
                                      🔍 Ampliar QR
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() =>
                                        setDraftGarden({
                                          ...draftGarden,
                                          ...(slot === 1 ? { cam1QrPhotoDataUrl: '' } : { cam2QrPhotoDataUrl: '' }),
                                        })
                                      }
                                      style={{
                                        background: '#fee2e2',
                                        color: '#b91c1c',
                                        border: 'none',
                                        borderRadius: '8px',
                                        padding: '4px 10px',
                                        fontSize: '11px',
                                        fontWeight: 700,
                                        cursor: 'pointer',
                                      }}
                                    >
                                      Quitar
                                    </button>
                                  </div>
                                </div>
                              ) : (
                                <span style={{ fontSize: '11px', color: '#64748b' }}>Sin foto QR aún (opcional)</span>
                              )}
                            </div>
                          )
                        })}
                      </div>
                    </div>

                    {/* Asociación Directa de Cámaras MikroTik + Servidor 24/7 (DigitalOcean) */}
                    <div
                      style={{
                        marginTop: '10px',
                        padding: '12px',
                        borderRadius: '12px',
                        border: '1.5px solid #0f766e',
                        background: '#f0fdfa',
                        display: 'flex',
                        flexDirection: 'column',
                        gap: '10px',
                      }}
                    >
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '8px' }}>
                        <div>
                          <div style={{ fontSize: '12.5px', fontWeight: 800, color: '#115e59' }}>
                            📹 Asociación de Cámaras 24/7 (MikroTik + Servidor DigitalOcean) · Opcional
                          </div>
                          <div style={{ fontSize: '11px', color: '#334155', marginTop: '2px' }}>
                            Subred asignada Jardín #{draftGarden.numero}: <strong>10.10.{draftGarden.numero}.11</strong> (Cám 1) y <strong>10.10.{draftGarden.numero}.12</strong> (Cám 2) · VPN <strong>10.100.{draftGarden.numero}.1</strong>
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() => {
                            const abClean = (draftGarden.numeroAbonado || `jardin${draftGarden.numero}`)
                              .trim()
                              .toLowerCase()
                              .replace(/[^a-z0-9_-]/g, '')
                            setDraftGarden({
                              ...draftGarden,
                              cam1StreamUrl: `${DEFAULT_GAMA_VIDEO_SERVER}/stream.html?src=${abClean}_cam1`,
                              cam2StreamUrl: `${DEFAULT_GAMA_VIDEO_SERVER}/stream.html?src=${abClean}_cam2`,
                            })
                            showToast(`URLs 24/7 generadas para ${draftGarden.numeroAbonado || draftGarden.nombre}.`)
                          }}
                          style={{
                            background: '#0f766e',
                            color: '#fff',
                            border: 'none',
                            borderRadius: '8px',
                            padding: '6px 10px',
                            fontSize: '11.5px',
                            fontWeight: 700,
                            cursor: 'pointer',
                          }}
                        >
                          ⚡ Auto-generar URLs 24/7
                        </button>
                      </div>

                      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(210px, 1fr))', gap: '8px' }}>
                        <div>
                          <label className="is-label" style={{ fontSize: '11px' }}>MAC MikroTik hAP lite (opcional)</label>
                          <input
                            value={draftGarden.mikrotikMac || ''}
                            onChange={(e) => setDraftGarden({ ...draftGarden, mikrotikMac: e.target.value.toUpperCase() })}
                            placeholder="Ej. 04:F4:1C:91:DA:38"
                            className="is-input"
                          />
                        </div>
                        <div>
                          <label className="is-label" style={{ fontSize: '11px' }}>Llave Pública WireGuard (opcional)</label>
                          <input
                            value={draftGarden.mikrotikWgPubKey || ''}
                            onChange={(e) => setDraftGarden({ ...draftGarden, mikrotikWgPubKey: e.target.value.trim() })}
                            placeholder="Pegar public-key del MikroTik"
                            className="is-input"
                          />
                        </div>
                        <div>
                          <label className="is-label" style={{ fontSize: '11px' }}>URL Stream Cámara 1 (Acceso Principal)</label>
                          <input
                            value={draftGarden.cam1StreamUrl || ''}
                            onChange={(e) => setDraftGarden({ ...draftGarden, cam1StreamUrl: e.target.value.trim() })}
                            placeholder={`${DEFAULT_GAMA_VIDEO_SERVER}/stream.html?src=..._cam1`}
                            className="is-input"
                          />
                        </div>
                        <div>
                          <label className="is-label" style={{ fontSize: '11px' }}>URL Stream Cámara 2 (Interior / Patio)</label>
                          <input
                            value={draftGarden.cam2StreamUrl || ''}
                            onChange={(e) => setDraftGarden({ ...draftGarden, cam2StreamUrl: e.target.value.trim() })}
                            placeholder={`${DEFAULT_GAMA_VIDEO_SERVER}/stream.html?src=..._cam2`}
                            className="is-input"
                          />
                        </div>
                      </div>

                      <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px', alignItems: 'center' }}>
                        <button
                          type="button"
                          onClick={async () => {
                            const ab = (draftGarden.numeroAbonado || '').trim().toUpperCase()
                            if (!ab) {
                              showToast('Primero ingresa el N° de Abonado (ej. C871) en la pestaña Ficha.')
                              return
                            }
                            const abClean = ab.toLowerCase().replace(/[^a-z0-9_-]/g, '')
                            const url1 = (draftGarden.cam1StreamUrl || '').trim() || `${DEFAULT_GAMA_VIDEO_SERVER}/stream.html?src=${abClean}_cam1`
                            const url2 = (draftGarden.cam2StreamUrl || '').trim() || `${DEFAULT_GAMA_VIDEO_SERVER}/stream.html?src=${abClean}_cam2`
                            const updated: IntegraGarden = {
                              ...draftGarden,
                              cam1StreamUrl: url1,
                              cam2StreamUrl: url2,
                              camarasAsociadas: true,
                              updatedAt: new Date().toISOString(),
                            }
                            setDraftGarden(updated)
                            setGardens((prev) => prev.map((g) => (g.id === updated.id ? updated : g)))
                            const [okG, okV] = await Promise.all([
                              saveCloudGarden(updated),
                              upsertGardenCamerasInVideoCloud({
                                id: updated.id,
                                abonado: ab,
                                numero: updated.numero,
                                nombre: updated.nombre,
                                comuna: updated.comuna,
                                direccion: updated.direccion,
                                cam1Url: url1,
                                cam2Url: url2,
                                mikrotikMac: updated.mikrotikMac,
                                mikrotikWgPubKey: updated.mikrotikWgPubKey,
                              }),
                            ])
                            setCloudOnline(okG && okV)
                            showToast(
                              okG && okV
                                ? `✅ Cámaras de ${ab} (${updated.nombre}) asociadas y sincronizadas con Video-Verificación.`
                                : '⚠️ Guardado local; revisa conexión a Supabase.'
                            )
                          }}
                          className="is-btn is-btn-green"
                          style={{ fontSize: '12.5px', padding: '8px 12px' }}
                        >
                          <CheckCircle2 size={15} />
                          Asociar y Sincronizar con Video-Verificación
                        </button>
                        <a
                          href={`/video-verificacion?abonado=${encodeURIComponent(draftGarden.numeroAbonado || '')}&id=${encodeURIComponent(draftGarden.id)}`}
                          target="_blank"
                          rel="noreferrer"
                          className="is-btn is-btn-blue"
                          style={{ fontSize: '12.5px', padding: '8px 12px', textDecoration: 'none' }}
                        >
                          <Camera size={15} />
                          Abrir Cámaras en Vivo
                        </a>
                      </div>

                      {/* Generador automático de scripts de configuración (MikroTik + DigitalOcean) */}
                      <details
                        style={{
                          marginTop: '4px',
                          background: '#ffffff',
                          border: '1px solid #99f6e4',
                          borderRadius: '10px',
                          padding: '10px 12px',
                        }}
                      >
                        <summary
                          style={{
                            cursor: 'pointer',
                            fontSize: '12px',
                            fontWeight: 800,
                            color: '#0f766e',
                            userSelect: 'none',
                          }}
                        >
                          ⚙️ Scripts de Configuración Automática (MikroTik + Servidor DigitalOcean) — Jardín #{draftGarden.numero}
                        </summary>
                        {(() => {
                          const n = draftGarden.numero
                          const abClean = (draftGarden.numeroAbonado || `jardin${n}`)
                            .trim()
                            .toLowerCase()
                            .replace(/[^a-z0-9_-]/g, '')
                          const wgPub = (draftGarden.mikrotikWgPubKey || '').trim() || '<PEGAR_PUBLIC_KEY_DEL_MIKROTIK>'
                          const mikrotikScript = [
                            `/system identity set name="JARDIN-${n}-${(draftGarden.numeroAbonado || 'SN').trim().toUpperCase()}"`,
                            `/interface wireless disable [find]`,
                            `/interface wireguard add name=wg-gama listen-port=51820`,
                            `/ip address add address=10.100.${n}.1/16 interface=wg-gama`,
                            `/interface wireguard peers add interface=wg-gama public-key="YKaaDFfITCrDr9RGnr/AqHQszb93l8OHcwF8XNO1qRI=" endpoint-address=137.184.214.22 endpoint-port=51820 allowed-address=10.100.0.0/16 persistent-keepalive=25s`,
                            `/interface list member add list=LAN interface=wg-gama`,
                            `/ip address set [find interface=bridge] address=10.10.${n}.1/24 network=10.10.${n}.0`,
                            `/ip pool set default-dhcp ranges=10.10.${n}.11-10.10.${n}.12`,
                            `/ip dhcp-server network set [find] address=10.10.${n}.0/24 gateway=10.10.${n}.1 dns-server=8.8.8.8,1.1.1.1`,
                            `/interface wireguard print`,
                          ].join('\n')

                          const serverScript = [
                            `# Agregar Jardín #${n} (${draftGarden.nombre} · ${abClean.toUpperCase()}) en DigitalOcean 137.184.214.22`,
                            `cat << 'EOF' >> /etc/wireguard/wg0.conf`,
                            ``,
                            `# Jardin ${n} - ${draftGarden.nombre} (${abClean.toUpperCase()})`,
                            `[Peer]`,
                            `PublicKey = ${wgPub}`,
                            `AllowedIPs = 10.100.${n}.1/32, 10.10.${n}.0/24`,
                            `EOF`,
                            ``,
                            `cat << 'EOF' >> /opt/go2rtc/go2rtc.yaml`,
                            `  ${abClean}_cam1:`,
                            `    - "rtsp://admin:123456@10.10.${n}.11:554/media/video2"`,
                            `  ${abClean}_cam2:`,
                            `    - "rtsp://admin:123456@10.10.${n}.12:554/media/video2"`,
                            `EOF`,
                            ``,
                            `systemctl restart wg-quick@wg0 go2rtc`,
                          ].join('\n')

                          return (
                            <div style={{ marginTop: '10px', display: 'flex', flexDirection: 'column', gap: '10px' }}>
                              <div>
                                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '4px' }}>
                                  <span style={{ fontSize: '11.5px', fontWeight: 700, color: '#0f172a' }}>
                                    1) Pegar en Terminal del MikroTik (http://192.168.88.1):
                                  </span>
                                  <button
                                    type="button"
                                    onClick={() => {
                                      navigator.clipboard?.writeText(mikrotikScript)
                                      showToast(`Script MikroTik copiado para Jardín #${n}.`)
                                    }}
                                    style={{
                                      background: '#0f172a',
                                      color: '#fff',
                                      border: 'none',
                                      borderRadius: '6px',
                                      padding: '4px 9px',
                                      fontSize: '11px',
                                      fontWeight: 700,
                                      cursor: 'pointer',
                                    }}
                                  >
                                    📋 Copiar MikroTik
                                  </button>
                                </div>
                                <pre
                                  style={{
                                    background: '#0f172a',
                                    color: '#e2e8f0',
                                    padding: '8px 10px',
                                    borderRadius: '8px',
                                    fontSize: '11px',
                                    overflowX: 'auto',
                                    margin: 0,
                                  }}
                                >
                                  {mikrotikScript}
                                </pre>
                              </div>

                              <div>
                                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '4px' }}>
                                  <span style={{ fontSize: '11.5px', fontWeight: 700, color: '#0f172a' }}>
                                    2) Pegar por SSH en DigitalOcean (137.184.214.22):
                                  </span>
                                  <button
                                    type="button"
                                    onClick={() => {
                                      navigator.clipboard?.writeText(serverScript)
                                      showToast(`Comando Servidor copiado para Jardín #${n}.`)
                                    }}
                                    style={{
                                      background: '#1d4ed8',
                                      color: '#fff',
                                      border: 'none',
                                      borderRadius: '6px',
                                      padding: '4px 9px',
                                      fontSize: '11px',
                                      fontWeight: 700,
                                      cursor: 'pointer',
                                    }}
                                  >
                                    📋 Copiar Servidor
                                  </button>
                                </div>
                                <pre
                                  style={{
                                    background: '#1e293b',
                                    color: '#bae6fd',
                                    padding: '8px 10px',
                                    borderRadius: '8px',
                                    fontSize: '11px',
                                    overflowX: 'auto',
                                    margin: 0,
                                  }}
                                >
                                  {serverScript}
                                </pre>
                              </div>
                            </div>
                          )
                        })()}
                      </details>
                    </div>

                    {qrLightbox && (
                      <div
                        onClick={() => setQrLightbox(null)}
                        style={{
                          position: 'fixed',
                          inset: 0,
                          zIndex: 9999,
                          background: 'rgba(2, 6, 23, 0.85)',
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'center',
                          padding: '16px',
                        }}
                      >
                        <div
                          onClick={(e) => e.stopPropagation()}
                          style={{
                            background: '#ffffff',
                            borderRadius: '16px',
                            padding: '18px',
                            maxWidth: '540px',
                            width: '100%',
                            textAlign: 'center',
                            boxShadow: '0 25px 50px rgba(0,0,0,0.45)',
                          }}
                        >
                          <div style={{ fontSize: '14px', fontWeight: 800, color: '#0f172a', marginBottom: '10px' }}>
                            {qrLightbox.label}
                          </div>
                          <img
                            src={qrLightbox.src}
                            alt={qrLightbox.label}
                            style={{
                              maxWidth: '100%',
                              maxHeight: '68vh',
                              borderRadius: '10px',
                              border: '2px solid #e2e8f0',
                              objectFit: 'contain',
                            }}
                          />
                          <div style={{ marginTop: '12px', display: 'flex', justifyContent: 'center', gap: '10px' }}>
                            <a
                              href={qrLightbox.src}
                              download={`QR_${qrLightbox.label.replace(/[^a-zA-Z0-9_-]/g, '_')}.jpg`}
                              style={{
                                background: '#0284c7',
                                color: '#fff',
                                padding: '8px 14px',
                                borderRadius: '10px',
                                fontSize: '12px',
                                fontWeight: 700,
                                textDecoration: 'none',
                              }}
                            >
                              📥 Descargar Foto QR
                            </a>
                            <button
                              type="button"
                              onClick={() => setQrLightbox(null)}
                              style={{
                                background: '#0f172a',
                                color: '#fff',
                                border: 'none',
                                padding: '8px 16px',
                                borderRadius: '10px',
                                fontSize: '12px',
                                fontWeight: 700,
                                cursor: 'pointer',
                              }}
                            >
                              Cerrar
                            </button>
                          </div>
                        </div>
                      </div>
                    )}

                    <div>
                      <label className="is-label" style={{ color: '#312e81' }}>
                        ¿Entre qué calles se encuentra? * (Excluyente)
                      </label>
                      <input
                        value={draftGarden.entreCalles || ''}
                        onChange={(e) =>
                          setDraftGarden({
                            ...draftGarden,
                            entreCalles: e.target.value,
                          })
                        }
                        placeholder="Ej. Entre Av. Pajaritos y Calle Las Torres"
                        className="is-input"
                      />
                    </div>

                    <div>
                      <label className="is-label" style={{ color: '#312e81' }}>
                        Descripción del Inmueble (color, reja, portón, referencia) * (Excluyente)
                      </label>
                      <textarea
                        rows={2}
                        value={draftGarden.descripcionInmueble || ''}
                        onChange={(e) =>
                          setDraftGarden({
                            ...draftGarden,
                            descripcionInmueble: e.target.value,
                          })
                        }
                        placeholder="Ej. Casa 1 piso muro amarillo, reja negra alta, portón vehicular verde a la izquierda, letrero Fundación Integra visible..."
                        className="is-textarea"
                      />
                    </div>
                  </div>

                  <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: '14px' }}>
                    <div>
                      <label className="is-label">Nombre Completo quien recibe * (Excluyente)</label>
                      <input
                        value={draftGarden.acta?.receptorNombre || ''}
                        onChange={(e) =>
                          setDraftGarden({
                            ...draftGarden,
                            acta: { ...(draftGarden.acta || EMPTY_ACTA), receptorNombre: e.target.value },
                          })
                        }
                        placeholder="Ej. María González Pérez"
                        className="is-input"
                      />
                    </div>
                    <div>
                      <label className="is-label">Cargo / Encargada * (Excluyente)</label>
                      <input
                        value={draftGarden.acta?.receptorCargo || ''}
                        onChange={(e) =>
                          setDraftGarden({
                            ...draftGarden,
                            acta: { ...(draftGarden.acta || EMPTY_ACTA), receptorCargo: e.target.value },
                          })
                        }
                        placeholder="Ej. Directora / Encargada de Jardín"
                        className="is-input"
                      />
                    </div>
                    <div>
                      <label className="is-label">RUT (Opcional)</label>
                      <input
                        value={draftGarden.acta?.receptorRut || ''}
                        onChange={(e) =>
                          setDraftGarden({
                            ...draftGarden,
                            acta: { ...(draftGarden.acta || EMPTY_ACTA), receptorRut: e.target.value },
                          })
                        }
                        className="is-input"
                      />
                    </div>
                  </div>

                  <div className="is-section-box">
                    <label className="is-label" style={{ fontSize: '14px', color: '#0b2545' }}>
                      Observaciones Generales (antes de cerrar la orden)
                    </label>
                    <textarea
                      rows={4}
                      value={draftGarden.acta?.observaciones || ''}
                      onChange={(e) =>
                        setDraftGarden({
                          ...draftGarden,
                          acta: { ...(draftGarden.acta || EMPTY_ACTA), observaciones: e.target.value },
                        })
                      }
                      placeholder="Observaciones generales de la instalación, pruebas de señal, entrega de control remoto, comentarios del cliente..."
                      className="is-textarea"
                    />
                  </div>

                  <div
                    style={{
                      background: '#fffbeb',
                      border: '1.5px solid #f59e0b',
                      borderRadius: '12px',
                      padding: '14px',
                      display: 'flex',
                      flexDirection: 'column',
                      gap: '10px',
                    }}
                  >
                    <label style={{ display: 'flex', alignItems: 'center', gap: '8px', fontSize: '14px', fontWeight: 800, color: '#92400e', cursor: 'pointer' }}>
                      <input
                        type="checkbox"
                        checked={Boolean(draftGarden.acta?.requiereAdicionales)}
                        onChange={(e) =>
                          setDraftGarden({
                            ...draftGarden,
                            acta: {
                              ...(draftGarden.acta || EMPTY_ACTA),
                              requiereAdicionales: e.target.checked,
                            },
                          })
                        }
                        style={{ width: '18px', height: '18px' }}
                      />
                      Cliente requiere elementos adicionales (se incluirá en el Informe de Recepción Final)
                    </label>
                    <textarea
                      rows={3}
                      value={draftGarden.acta?.detalleAdicionales || ''}
                      onChange={(e) => {
                        const val = e.target.value
                        setDraftGarden({
                          ...draftGarden,
                          acta: {
                            ...(draftGarden.acta || EMPTY_ACTA),
                            detalleAdicionales: val,
                            requiereAdicionales: val.trim().length > 0 ? true : Boolean(draftGarden.acta?.requiereAdicionales),
                          },
                        })
                      }}
                      placeholder="Detalla aquí si el cliente requiere elementos adicionales (PIR, magnéticos, controles, cámaras) para que quede registrado en el Informe de Recepción Final..."
                      className="is-textarea"
                    />
                  </div>

                  <SignaturePad
                    value={draftGarden.acta?.firmaDataUrl || ''}
                    signerName={draftGarden.acta?.receptorNombre || ''}
                    signerRole={draftGarden.acta?.receptorCargo || ''}
                    locked={
                      (draftGarden.acta?.receptorNombre || '').trim().length < 3 ||
                      (draftGarden.acta?.receptorCargo || '').trim().length < 2
                    }
                    onChange={(dataUrl) =>
                      setDraftGarden({
                        ...draftGarden,
                        acta: { ...(draftGarden.acta || EMPTY_ACTA), firmaDataUrl: dataUrl },
                      })
                    }
                  />
                </>
              )}
            </div>

            <div className="is-modal-footer">
              <div className="is-modal-footer-group" style={{ display: 'flex', gap: '10px', flexWrap: 'wrap' }}>
                <button
                  type="button"
                  onClick={() => {
                    if (!isAdmin && draftGarden.estado !== 'instalado') {
                      showToast('OBLIGATORIO: Primero presiona "Cerrar Orden y Marcar INSTALADO" para que aparezca en Administración, y luego descarga el PDF.')
                      return
                    }
                    generateIntegraActaPdf(draftGarden)
                  }}
                  className="is-btn is-btn-blue"
                >
                  <Download size={17} />
                  PDF Acta
                </button>
                {(isAdmin || drawerTab !== 'acta') && (
                  <button
                    type="button"
                    onClick={() => saveDraftGarden(false)}
                    className="is-btn is-btn-light"
                  >
                    Guardar Borrador
                  </button>
                )}
              </div>
              <button
                type="button"
                onClick={() => saveDraftGarden(true)}
                className="is-btn is-btn-green"
              >
                <CheckCircle2 size={17} />
                Cerrar Orden y Marcar INSTALADO
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Sticky Mobile Bottom App Navigation */}
      {isAdmin && (
        <nav className="is-bottom-nav" aria-label="Navegación móvil">
          <button
            onClick={() => setActiveTab('jardines')}
            className={`is-bottom-btn ${activeTab === 'jardines' ? 'active' : ''}`}
          >
            <Building2 size={19} />
            Jardines
          </button>
          <button
            onClick={() => setActiveTab('kits')}
            className={`is-bottom-btn ${activeTab === 'kits' ? 'active' : ''}`}
          >
            <Package size={19} />
            Kits
          </button>
          <button
            onClick={() => setActiveTab('compras')}
            className={`is-bottom-btn ${activeTab === 'compras' ? 'active' : ''}`}
          >
            <ShoppingCart size={19} />
            Compras
          </button>
          <button
            onClick={() => setActiveTab('reporte')}
            className={`is-bottom-btn ${activeTab === 'reporte' ? 'active' : ''}`}
          >
            <ClipboardCheck size={19} />
            Informes
          </button>
          <button
            onClick={() => setActiveTab('silia')}
            className={`is-bottom-btn ${activeTab === 'silia' ? 'active' : ''}`}
          >
            <Package size={19} />
            Silia
          </button>
          <button
            onClick={() => setActiveTab('ia')}
            className={`is-bottom-btn ${activeTab === 'ia' ? 'active' : ''}`}
          >
            <Sparkles size={19} />
            Socio IA
          </button>
        </nav>
      )}
    </div>
  )
}
