export type GardenStatus = 'pendiente' | 'en_proceso' | 'instalado'
export type GardenPriority = 'zona_roja' | 'estandar' | 'vacaciones_post13'
export type SimType = 'propia_1100' | 'multicarrier_silia_230' | 'otra_manual' | 'sin_asignar'

export interface ZoneEntry {
  zona: number
  tipo: 'Control Remoto' | 'Apertura' | 'Presencia' | 'Panico' | 'Tamper' | 'Repetidor' | 'Otro'
  ubicacion: string
  serial?: string
}

export interface ContactEntry {
  nombre: string
  cargo: string
  telefono: string
}

export interface ActaRecord {
  fechaInstalacion: string
  tecnicos: string
  panelSerial: string
  camara1Serial: string
  camara2Serial: string
  sd1Info: string
  sd2Info: string
  receptorNombre: string
  receptorCargo: string
  receptorRut: string
  observaciones: string
  requiereAdicionales: boolean
  detalleAdicionales: string
  firmaDataUrl: string // Base64 PNG from Draw canvas
  fotos: string[] // Base64 compressed thumbnails
}

export interface IntegraGarden {
  id: string // e.g. 'IS-001'
  numero: number // 1..102
  nombre: string
  comuna: string
  direccion: string
  // Sin m² (decisión operacional interna)
  googleMapsUrl: string
  mapsConfirmado: boolean
  numeroAbonado: string // Rango Scorpion (asignación manual)
  centroGestor: string // Código Centro Gestor Integra (ej. E143003000)
  prioridad: GardenPriority
  estado: GardenStatus
  cuadrillaAsignada: string
  instaladoPorCuadrilla?: string
  // SIM / Conectividad & App Click
  simTipo: SimType
  simIccid: string
  correosAppClick?: string
  appClickHabilitada?: boolean
  ingresadoScorpion?: boolean
  senalesMonitoreoConfirmadas?: boolean
  senalesVerificadasAt?: string
  // Zonas del jardín
  zonas: ZoneEntry[]
  // Protocolo de llamados y seguridad jurisdiccional
  contactos: ContactEntry[]
  palabraVerificacion: string // Opcional / NO excluyente
  seguridadCiudadanaNombre: string
  seguridadCiudadanaFono: string
  comisariaJurisdiccional: string
  comisariaFono: string
  planCuadrante: string
  planCuadranteFono?: string
  // Datos del Inmueble para Central / Tamara (Excluyentes al cerrar orden; NO salen en Acta PDF de Integra)
  fotoFachadaDataUrl?: string
  descripcionInmueble?: string
  entreCalles?: string
  // Fotos de Etiqueta / Código QR de Cámaras Uniview (Opcional · NO excluyente, para asociación remota EZCloud)
  cam1QrPhotoDataUrl?: string
  cam2QrPhotoDataUrl?: string
  // Asociación de Cámaras MikroTik + DigitalOcean 24/7 (Opcional · NO excluyente)
  mikrotikMac?: string
  mikrotikWgPubKey?: string
  cam1StreamUrl?: string
  cam2StreamUrl?: string
  camarasAsociadas?: boolean
  // Acta Digital firmada
  acta?: ActaRecord
  updatedAt?: string
}

export type SiliaItemStatus =
  | 'bodega_providencia'
  | 'en_cuadrilla'
  | 'instalado'
  | 'reserva_24h'
  | 'garantia'

export type SiliaModalidad = 'comodato_12m' | 'consignacion' | 'compra_directa'

export interface SiliaInventoryItem {
  id: string
  lote: string
  sku: string
  descripcion: string
  serial: string
  modalidad: SiliaModalidad
  estado: SiliaItemStatus
  cuadrilla: string
  jardinId: string // '' if not installed
  jardinNombre: string
  fechaEntrega: string
  observaciones: string
}

export type ExpenseCategory =
  | 'Herramientas / Ferretería'
  | 'Pilas / Insumos'
  | 'Alimentación'
  | 'Útiles de Aseo'
  | 'Servicios / Software'
  | 'Otros'

export interface ShoppingExpenseItem {
  id: string
  nombre: string
  categoria: ExpenseCategory
  cantidad: string
  monto: number
  moneda: 'CLP' | 'USD'
  tipo: 'compra' | 'gasto'
  frecuencia: string
  comprado: boolean
  notas: string
  createdAt: string
}

export interface PreconfiguredKit {
  id: string
  abonado: string // Ej. C701 (normalizado mayúsculas)
  simTipo: SimType
  simIccid: string // Ej. +56 926714536 (Chip 8956253011600015008)
  panelMac: string // MAC Panel Vetti (opcional en taller)
  notas?: string
  createdAt: string
  updatedAt?: string
}

