import type { SimType } from '@/lib/integra-santiago/types'

export type ProvidenciaCategory = 'Salud' | 'Educación' | 'Administración y Farmacias'
export type ProvidenciaStatus = 'pendiente' | 'en_levantamiento' | 'enlazado_ok' | 'bloqueado_falla'
export type RiscoLockState = 'por_verificar' | 'liberado_ok' | 'bloqueado_overcom' | 'requiere_reemplazo'
export type Enlace4GMode = 'netio_4g_tipring' | 'comunicador_ip_4g' | 'central_nueva_tabla_b'
export type ZoneHealth = 'operativa' | 'falla' | 'faltante'

export interface ProvidenciaZone {
  zona: string
  descripcion: string
  sector?: string
  estado: ZoneHealth
  nota?: string
}

export interface ProvidenciaUserKey {
  slot: string
  nombre: string
  cargo: string
  telefono: string
}

export interface TablaBDeviceCatalogItem {
  item: number
  nombre: string
  ufNeto: number
  ufIvaIncl: number
}

export interface TablaBQuoteLine {
  item: number
  cantidad: number
  motivo: string
}

export interface ProvidenciaActa {
  fechaVisita: string
  tecnicos: string
  observacionesTecnicas: string
  receptorNombre: string
  receptorCargo: string
  receptorRut: string
  firmaReceptorDataUrl: string
  firmaTecnicoDataUrl: string
}

export interface ProvidenciaCenter {
  id: string
  numero: number
  nombre: string
  categoria: ProvidenciaCategory
  direccion: string
  googleMapsUrl: string
  estado: ProvidenciaStatus
  cuadrillaAsignada: string
  numeroAbonado: string
  simTipo: SimType
  simIccid: string
  comunicadorMacSerial: string
  // Diagnóstico RISCO & Enlace
  riscoModelo: string
  riscoEstadoBloqueo: RiscoLockState
  riscoCodigoInstalador: string
  modoEnlace4G: Enlace4GMode
  armadoRemotoHabilitado: boolean
  tieneSolicitudRemota: boolean
  // Datos exclusivos Central / Tamara
  entreCalles: string
  descripcionInmueble: string
  fotoFachadaDataUrl: string
  ingresadoScorpion: boolean
  senalesMonitoreoConfirmadas: boolean
  // Contactos & Usuarios apertura/cierre (mín. 3 por recinto Art. 3° N°1)
  contactosEmergencia: Array<{ cargo: string; nombre: string; telefono: string }>
  usuariosAperturaCierre: ProvidenciaUserKey[]
  // Zonas reales según Bases Técnicas (págs. 2-9)
  zonas: ProvidenciaZone[]
  // Informe Técnico Art. 3° N°5 (Tabla B Anexo N°2 en UF)
  cotizacionTablaB: TablaBQuoteLine[]
  acta: ProvidenciaActa
}

// Valores unitarios oficiales adjudicados en Anexo N°2 Tabla B (ID 552975-84-LE26)
export const TABLA_B_UF_CATALOG: TablaBDeviceCatalogItem[] = [
  { item: 1, nombre: 'Central de alarma (incluye comunicador 4G)', ufNeto: 6.50, ufIvaIncl: 7.74 },
  { item: 2, nombre: 'Teclado de comando', ufNeto: 3.10, ufIvaIncl: 3.69 },
  { item: 3, nombre: 'Receptor inalámbrico de señales', ufNeto: 6.80, ufIvaIncl: 8.09 },
  { item: 4, nombre: 'Rayo (Sensor de movimiento PIR)', ufNeto: 0.58, ufIvaIncl: 0.69 },
  { item: 5, nombre: 'Sensores Magnéticos (Contacto magnético)', ufNeto: 0.29, ufIvaIncl: 0.35 },
  { item: 6, nombre: 'Detector de humo', ufNeto: 1.40, ufIvaIncl: 1.67 },
  { item: 7, nombre: 'Sirena interior', ufNeto: 1.10, ufIvaIncl: 1.31 },
  { item: 8, nombre: 'Sirena exterior', ufNeto: 1.80, ufIvaIncl: 2.14 },
  { item: 9, nombre: 'Botón de pánico (alámbrico e inalámbrico)', ufNeto: 1.50, ufIvaIncl: 1.79 },
  { item: 10, nombre: 'Sensor de perímetro', ufNeto: 2.60, ufIvaIncl: 3.09 },
  { item: 11, nombre: 'Tamper', ufNeto: 0.60, ufIvaIncl: 0.71 },
]

function zList(pairs: Array<[string, string, string?]>): ProvidenciaZone[] {
  return pairs.map(([zona, descripcion, sector]) => ({
    zona,
    descripcion,
    ...(sector ? { sector } : {}),
    estado: 'operativa',
  }))
}

function makeCenter(
  numero: number,
  nombre: string,
  categoria: ProvidenciaCategory,
  direccion: string,
  cuadrillaAsignada: string,
  zonas: ProvidenciaZone[]
): ProvidenciaCenter {
  const numStr = String(numero).padStart(2, '0')
  const q = encodeURIComponent(`${direccion}, Providencia, Región Metropolitana, Chile`)
  return {
    id: `CDSP-${numStr}`,
    numero,
    nombre,
    categoria,
    direccion,
    googleMapsUrl: `https://www.google.com/maps/search/?api=1&query=${q}`,
    estado: 'pendiente',
    cuadrillaAsignada,
    numeroAbonado: '',
    simTipo: 'propia_1100',
    simIccid: '',
    comunicadorMacSerial: '',
    riscoModelo: 'RISCO + Módulo GPRS',
    riscoEstadoBloqueo: 'por_verificar',
    riscoCodigoInstalador: '',
    modoEnlace4G: 'netio_4g_tipring',
    armadoRemotoHabilitado: false,
    tieneSolicitudRemota: true,
    entreCalles: '',
    descripcionInmueble: '',
    fotoFachadaDataUrl: '',
    ingresadoScorpion: false,
    senalesMonitoreoConfirmadas: false,
    contactosEmergencia: [
      { cargo: 'Encargado / Dirección Recinto', nombre: '', telefono: '' },
      { cargo: 'Subrogante / Emergencia 2', nombre: '', telefono: '' },
      { cargo: 'Seguridad Comunal Providencia (1414)', nombre: 'Central 1414 Providencia', telefono: '1414' },
    ],
    usuariosAperturaCierre: [
      { slot: '01', nombre: '', cargo: 'Usuario Apertura/Cierre 1', telefono: '' },
      { slot: '02', nombre: '', cargo: 'Usuario Apertura/Cierre 2', telefono: '' },
      { slot: '03', nombre: '', cargo: 'Usuario Apertura/Cierre 3', telefono: '' },
    ],
    zonas,
    cotizacionTablaB: [],
    acta: {
      fechaVisita: new Date().toISOString().slice(0, 10),
      tecnicos: '',
      observacionesTecnicas: '',
      receptorNombre: '',
      receptorCargo: '',
      receptorRut: '',
      firmaReceptorDataUrl: '',
      firmaTecnicoDataUrl: '',
    },
  }
}

export const INITIAL_PROVIDENCIA_CENTERS: ProvidenciaCenter[] = [
  makeCenter(1, 'CORPORACION CENTRAL', 'Administración y Farmacias', 'Eliodoro Yáñez N°1947', 'Cuadrilla 1 · Eje Norte/Manuel Montt', zList([
    ['01', 'RAYO ACCESO'], ['02', 'RAYO TESORERIA'], ['03', 'RAYO SALA REUNIONES'],
    ['05', 'RAYO PASILLO POSTERIOR - OF DIRECTORA DAF'], ['06', 'RAYO SECRETARIA GENERAL'], ['07', 'RAYO OFICINA OF RRHH'],
    ['08', 'RAYOS 2° PISO'], ['09', 'RAYOS 3° PISO'], ['10', 'SENSOR DE PERIMETRO COMPUTACION 3° PISO'],
    ['12', 'RAYO CONTRALORIA'], ['13', 'RAYO OF SALUD 2° PISO'], ['15', 'PANICO RECEPCION'],
    ['17', 'DETECTOR HUMO 1° PISO'], ['18', 'DETECTOR HUMO 2° PISO'], ['19', 'DETECTOR HUMO 3° PISO'],
    ['20', 'DETECTOR HUMO SUBTERRANEO'], ['21', 'PALANCA 1° PISO'], ['22', 'PALANCA 2° PISO'], ['23', 'PALANCA 3° PISO'],
    ['29', 'SENSORES MAGNETICOS OFICINA ADQUISICIONES'], ['30', 'SENSORES MAGNETICOS OFICINA ADQUISICIONES'],
    ['31', 'SENSORES MAGNETICOS OFICINA ADQUISICIONES'], ['36', 'RAYO COCINA 2° PISO'],
    ['37', 'SENSORES MAGNETICO SALA JEFE RECURSOS HUMANOS'], ['38', 'SENSORES MAGNETICO SALA JEFE RECURSOS HUMANOS'],
  ])),
  makeCenter(2, 'TALLER DE MANTENCIÓN', 'Administración y Farmacias', 'Román Díaz N°1410', 'Cuadrilla 1 · Eje Norte/Manuel Montt', zList([
    ['01', 'SENSORES MAGNETICOS PUERTA ACCESO'], ['02', 'RAYO ACCESO'], ['03', 'RAYO OFICINA NORTE'],
    ['04', 'RAYO FRONTIS'], ['05', 'RAYO OF. FRONTIS'], ['06', 'SENSORES MAGNETICOS PUERTA SINDICATO'],
    ['07', 'RAYO COMEDOR TRASERO'], ['08', 'BOTON DE PANICO'],
  ])),
  makeCenter(3, 'ANEXO / VACUNATORIO EL AGUILUCHO', 'Salud', 'El Aguilucho N°3515', 'Cuadrilla 2 · Eje Aguilucho/Los Leones', zList([
    ['01', 'SENSORES MAGNETICOS PUERTA ACCESO'], ['02', 'RAYO SECRETARIA'], ['03', 'RAYO OFICINA DIRECTORA'],
    ['04', 'RAYO MEDIO MENOR'], ['05', 'RAYO SALA DE PROFESORES Y BODEGA'], ['06', 'RAYO COMEDOR COCINA'],
    ['07', 'RAYO MEDIO MAYOR Y TRANSICION'], ['08', 'SENSORES MAGNETICOS PUERTAS'],
  ])),
  makeCenter(4, 'CESFAM DR ALFONSO LENG', 'Salud', 'Manuel Montt N°303', 'Cuadrilla 1 · Eje Norte/Manuel Montt', zList([
    ['01', 'RAYO ACCESO'], ['02', 'RAYO PASILLO FONDO 1° PISO Y ACCESO TRASERO'], ['03', 'RAYO ESCALA 2° PISO'],
    ['04', 'RAYO PASILLO Y ESCALA 1° PISO'], ['05', 'RAYO ORIENTE 2° PISO'], ['06', 'RAYO PONIENTE 2° PISO'],
  ])),
  makeCenter(5, 'CESFAM DR HERNAN ALESSANDRI', 'Salud', 'Los Jesuitas N°857', 'Cuadrilla 1 · Eje Sur/Bustamante', zList([
    ['01', 'SENSORES MAGNETICOS PUERTA PRINCIPAL'], ['02', 'CIRCUITOS BAÑOS SUR PONIENTE Y SUR ORIENTE'],
    ['03', 'SENSORES MAGNETICOS PUERTA BODEGA LECHE'], ['04', 'RAYO SALA NOR PONIENTE'], ['05', 'RAYO SALA NOR ORIENTE'],
    ['06', 'RAYO SALA SUR PONIENTE'], ['07', 'RAYO SALA SUR ORIENTE'], ['08', 'RAYO PASILLO SUR ORIENTE'],
    ['09', 'RAYO DIRECCION'], ['10', 'RAYO PASILLO ORIENTE'], ['11', 'BOTON DE PANICO'],
    ['12', 'RAYO CLINICA DENTAL Y BODEGA LECHE'], ['13', 'RAYO CLINICA DENTAL NORTE'], ['14', 'RAYO ACCESO PRINCIPAL'],
    ['15', 'RAYO PASILLO LADO NORTE'], ['16', 'RAYO COMEDOR'],
  ])),
  makeCenter(6, 'CESFAM EL AGUILUCHO', 'Salud', 'El Aguilucho N°3292', 'Cuadrilla 2 · Eje Aguilucho/Los Leones', zList([
    ['01', 'SENSORES MAGNETICOS PUERTA PRINCIPAL'], ['02', 'RAYO HALL SOME'], ['03', 'SENSORES MAGNETICOS PUERTAS INTERIOR'],
    ['04', 'RAYOS HALL ESPERA'], ['05', 'DETECTOR DE HUMO BOX CENTRAL'], ['06', 'DETECTOR DE HUMO SALA DE ESPERA'],
    ['07', 'DETECTOR DE HUMO LADO SUR'], ['08', 'DETECTOR DE HUMO 2° PISO'], ['09', 'RAYO 1° PISO LADO SUR'],
    ['10', 'RAYO SALA ERA'], ['11', 'RAYO BOX MATRONA'], ['12', 'SENSORES DE PERIMETRO LADO SUR'],
    ['13', 'SENSORES DE PERIMETRO LADO CORDILLERA'], ['15', 'BOTON DE PANICO 2° PISO Y PANICO LADO SUR'],
    ['16', 'RAYOS 2° PISO'], ['17', 'SENSOR DE PERIMETRO 2° PISO'], ['18', 'RAYOS NOR PONIENTE'],
    ['19', 'SENSOR DE PERIMETRO LADO NORTE'], ['20', 'BOTON DE PANICO LADO NORTE'], ['25', 'SENSOR MAGNETICOS SALA DE ESPERA'],
  ])),
  makeCenter(7, 'FARMACIA COMUNITARIA', 'Administración y Farmacias', 'Salvador N°1029', 'Cuadrilla 1 · Eje Norte/Manuel Montt', zList([
    ['01', 'SENSOR MAGNETICO PUERTA ACCESO'], ['02', 'RAYO ACCESO'], ['03', 'RAYO SALA DE VENTA'],
    ['04', 'RAYO OFICINA FARMACIA Y PASILLO 1° PISO'], ['05', 'RAYO COCINA, BODEGA FARMACIA'],
    ['06', 'RAYO OF BODEGA 2° PISO Y BODEGA 2° PISO'], ['07', 'RAYO BODEGA FROFAR Y PASILLO 2° PISO'],
  ])),
  makeCenter(8, 'CENTRO DE ESPECIALIDADES ODONTOLOGICAS', 'Salud', 'Eliodoro Yáñez N°1261', 'Cuadrilla 1 · Eje Norte/Manuel Montt', zList([
    ['01', 'SENSOR MAGNETICO PUERTA ACCESO 1° PISO'], ['02', 'RAYO ACCESO PRINCIPAL 1° PISO'], ['03', 'RAYO NORTE 1° PISO'],
    ['04', 'RAYO SUR ORIENTE 1° PISO'], ['05', 'RAYO LADO PONIENTE 1° PISO'], ['06', 'SENSOR MAGNETICOS PTA. Y CORTINAS'],
    ['07', 'SENSOR MAGNETICO BODEGA PTA. Y CORTINAS'], ['08', 'RAYO SUBIDA ESCALA'], ['09', 'RAYO SUR ORIENTE 2° PISO'],
    ['10', 'RAYO NOR ORIENTE 2° PISO'], ['11', 'RAYO SUR ORIENTE 2° PISO'], ['12', 'RAYO NOR PONIENTE 2° PISO'],
    ['13', 'RAYO PONIENTE 2° PISO'], ['14', 'TAMPER'], ['15', 'BOTON PANICO RECEPCION'],
  ])),
  makeCenter(9, 'CENTRO DE SALUD PROVISAM', 'Salud', 'Manuel Montt N°2051', 'Cuadrilla 1 · Eje Norte/Manuel Montt', zList([
    ['01', 'SENSOR MAGNETICO PUERTA PRINCIPAL'], ['02', 'RAYO ACCESO'], ['03', 'SENSOR MAGNETICO PUERTAS PATIOS'],
    ['04', 'RAYO RECEPCION'], ['05', 'RAYOS SALAS EL ARRAYAN'], ['06', 'RAYO SALA EL CANELO Y PASILLO SUR'],
    ['07', 'RAYO TERRAZA'], ['09', 'RAYO CONTAINER 1 Y 2, OFICINAS'], ['10', 'RAYO CONTAINER 3'],
    ['11', 'RAYO CONTAINER 4'], ['12', 'RAYO CONTAINER 5'], ['13', 'RAYO CONTAINER 6'],
  ])),
  makeCenter(10, 'CECOSF MARIN', 'Salud', 'Marín N°520', 'Cuadrilla 1 · Eje Sur/Bustamante', zList([
    ['01', 'SENSOR MAGNETICO PUERTA PRINCIPAL'], ['02', 'RAYO HALL RECEPCION'],
    ['03', 'RAYO SALA MULTIUSO PONIENTE - ENTREGA DE ALIMENTOS'], ['04', 'RAYO SALA MULTIUSO ORIENTE'],
    ['05', 'RAYO SALA TRIAGE Y ENFERMERA'], ['06', 'RAYO FARMACIA Y SALA MEDICO'], ['07', 'RAYO COCINA'],
    ['08', 'RAYO PASILLO 1° PISO'], ['09', 'RAYO RECEPCION 2° PISO'], ['10', 'RAYO MATRONA - ENFERMERA 2° PISO'],
    ['11', 'RAYO DENTAL 2° PISO'], ['12', 'RAYO SERVICIO SOCIAL 2° PISO'], ['13', 'RAYO MEDICO 2° PISO'],
    ['14', 'RAYO SUBTERRANEO'], ['15', 'RAYO SALUD MENTAL Y NUTRICION'],
    ['16', 'TAMPER SIRENA, VENTANA SUBTERRANEO Y PUERTA COSTADO CENTRAL'],
  ])),
  makeCenter(11, 'SAPU EL AGUILUCHO', 'Salud', 'El Aguilucho N°3235', 'Cuadrilla 2 · Eje Aguilucho/Los Leones', zList([
    ['01', 'CORTINA ACCESO'], ['02', 'RAYO ACCESO'], ['03', 'SENSOR DE PERIMETRO SECTOR HOLANDA'],
    ['04', 'RAYO PUERTA ESCAPE HOLANDA'], ['05', 'RAYO BOX 3'], ['06', 'RAYO RECEPCION'],
    ['07', 'RAYO REANIMACION Y ADMINISTRACION'], ['08', 'BOTON PANICO'], ['09', 'RAYO GENERADOR'],
    ['10', 'RAYO COCINA'], ['11', 'SENSOR MAGNETICO PUERTA ESCAPE (ZONA SILENCIOSA)'],
    ['12', 'DETECTOR DE HUMO PONIENTE'], ['13', 'DETECTOR DE HUMO ORIENTE'], ['14', 'DETECTOR DE HUMO HALL, ADMIN 4 REANIMACION'],
  ])),
  makeCenter(12, 'CECOSF ANDACOLLO', 'Salud', 'Andacollo N°1661', 'Cuadrilla 2 · Eje Aguilucho/Los Leones', zList([
    ['01', 'SENSOR MAGNETICO PUERTA ACCESO'], ['02', 'RAYO ACCESO'], ['03', 'RAYO FARMACIA'],
    ['04', 'RAYO ENTREGA LECHE'], ['05', 'RAYO SALA PROCEDIMIENTO Y BOX 1'], ['06', 'RAYO PUERTA ESCAPE Y SALA MULTIUSO'],
    ['07', 'SENSOR MAGNETICO PUERTA ESCAPE'], ['08', 'SENSOR MAGNETICO PUERTA BODEGA ASEO'], ['09', 'RAYO PASILLO 2° PISO'],
    ['10', 'RAYO SALA DE PROCEDIMIENTO GINECO-OBSTETRA'], ['11', 'RAYO BOX 4 2° PISO'], ['12', 'RAYO VESTIDOR 2° PISO'],
  ])),
  makeCenter(13, 'COLEGIO EL VERGEL', 'Educación', 'Los Leones N°1758', 'Cuadrilla 2 · Eje Aguilucho/Los Leones', zList([
    ['01', 'SENSOR MAGNETICO PUERTA ACCESO'], ['02', 'RAYO RECEPCION 1° PISO'], ['03', 'RAYO HALL 2° PISO'],
    ['04', 'RAYO ORIENTACION'], ['05', 'RAYO OFICINA DIRECCION'], ['06', 'RAYO SALA PROFESOR'],
    ['09', 'RAYO TALLER Y COCINA'], ['10', 'RAYO SALA COMPUTACION Y ENFERMERIA'], ['11', 'RAYO SALA 3 Y 4, 1° PISO'],
    ['12', 'RAYO SALA 5 Y BIBLIOTECA'], ['13', 'RAYO SALA PIE'], ['14', 'RAYO PASILLO 1° PISO'],
    ['15', 'RAYO PASILLO 2° PISO'], ['16', 'RAYO 3° PISO'],
  ])),
  makeCenter(14, 'ESCUELA BASICA PROVIDENCIA - LOCAL MATRIZ', 'Educación', 'Manuel Montt N°485', 'Cuadrilla 1 · Eje Norte/Manuel Montt', zList([
    ['01', 'SENSOR MAGNETICO PUERTAS ACCESO RECEPCION'], ['02', 'RAYO RECEPCION'], ['03', 'RAYO SECRETARIA RECEPCION'],
    ['04', 'RAYO PASILLO DIRECCION'], ['05', 'RAYO SALA DE PROFESORES'], ['06', 'RAYO OFICINA ADMINISTRACION 2° PISO'],
    ['07', 'RAYO SALA DE COMPUTACION 3° PISO'], ['08', 'RAYO SALA DE INGLES 3° PISO'],
  ])),
  makeCenter(15, 'ESCUELA BASICA PROVIDENCIA - SEDE', 'Educación', 'Caupolicán N°1161', 'Cuadrilla 1 · Eje Sur/Bustamante', zList([
    ['01', 'SENSOR MAGNETICO PUERTA ACCESO'], ['02', 'RAYO ACCESO'], ['03', 'RAYO MEDIO MAYOR'],
    ['04', 'RAYO PASILLO 1° PISO'], ['05', 'RAYO COCINA'], ['06', 'RAYOS OF. 2° PISO'],
    ['07', 'SENSOR MAGNETICO PUERTAS PASILLO Y BODEGA'], ['08', 'SENSOR MAGNETICO PUERTAS OF. 2° PISO'],
    ['30', 'RAYO PATIO GRANDE'], ['31', 'RAYO PATIO CENTRAL'], ['32', 'RAYO PATIO CHICO'],
  ])),
  makeCenter(16, 'LICEO JUAN PABLO DUARTE', 'Educación', 'Santa Isabel N°0735', 'Cuadrilla 1 · Eje Sur/Bustamante', zList([
    ['01', 'SENSOR MAGNETICO PUERTA HALL'], ['02', 'RAYO HALL'], ['03', 'RAYO OF. DIRECTORA'],
    ['04', 'RAYO OF. SECRETARIA'], ['05', 'RAYO OF. UTP'], ['06', 'RAYO OF. INSPECTORIA'],
    ['07', 'RAYO SALA RACK Y FOTOCOPIADORA'], ['08', 'RAYO SALA PROFESORES'], ['09', 'RAYO BIBLIOTECA 2° PISO'],
    ['10', 'RAYO SALA COMPUTACION'],
  ])),
  makeCenter(17, 'COLEGIO MERCEDES MARIN DEL SOLAR', 'Educación', 'Los Leones N°262', 'Cuadrilla 2 · Eje Aguilucho/Los Leones', zList([
    ['01', 'SENSOR MAGNETICO PUERTA ACCESO'], ['02', 'RAYO ACCESO Y UTP'], ['03', 'RAYO DIRECCION'],
    ['04', 'RAYO PUERTAS PIE'], ['05', 'RAYO PIE'], ['06', 'RAYO COMPUTACION 2° PISO'],
    ['07', 'RAYOS LABORATORIO DE CIENCIAS 3° PISO'], ['08', 'SENSOR MAGNETICO PUERTA TRASERA DIRECCION'], ['09', 'RAYO CAE -1'],
  ])),
  makeCenter(18, 'LICEO ARTURO ALESSANDRI PALMA', 'Educación', 'General Bustamante N°443', 'Cuadrilla 1 · Eje Sur/Bustamante', zList([
    ['01', 'SENSOR MAGNETICO PUERTA ACCESO INSPECTORIA'], ['02', 'RAYO ACCESO INSPECTORIA'], ['03', 'RAYO INSPECTORIA GENERAL'],
    ['04', 'RAYO OFICINA COORDINADOR'], ['05', 'RAYO OFICINA JEFE UNIDAD TECNICA'], ['06', 'RAYO OFICINA SUB-DIRECTOR'],
    ['07', 'RAYO OFICINA HABILITACION'], ['08', 'RAYO OFICINA SEP'], ['09', 'RAYO OFICINA UNIDAD TECNICA'],
    ['10', 'RAYO OFICINA FOTOCOPIADO'], ['11', 'RAYO OFICINA DIRECCION'], ['12', 'RAYO SALA PROFESORES'],
    ['13', 'RAYO ACCESO ESTUDIANTES, COCINA 1° Y 2° PISO'], ['14', 'RAYO COCINA'], ['15', 'RAYO COMEDOR COCINA'],
    ['16', 'RAYO BIBLIOTECA'], ['17', 'RAYO SALA MUSICA 2° PISO'], ['18', 'RAYO COMPUTACION 3° PISO'],
  ])),
  makeCenter(19, 'LICEO TAJAMAR', 'Educación', 'Los Leones N°238', 'Cuadrilla 2 · Eje Aguilucho/Los Leones', zList([
    ['01', 'RAYO ACCESO'], ['02', 'RAYO OFICINA DIRECTOR'], ['03', 'RAYO EVALUACION'],
    ['04', 'RAYO UTP'], ['05', 'RAYO ORIENTACION'], ['06', 'RAYO SALA PROFESORES'],
    ['07', 'RAYO COMPUTACION 2° PISO'], ['08', 'RAYO BIBLIOTECA 3° PISO'],
  ])),
  makeCenter(20, 'LICEO 7 DE PROVIDENCIA LUISA SAAVEDRA', 'Educación', 'Monseñor Sótero Sanz N°60', 'Cuadrilla 2 · Eje Aguilucho/Los Leones', zList([
    ['02', 'RAYO RECEPCION'], ['03', 'RAYO TRAS RECEPCION'], ['04', 'RAYO PASILLO GENERAL'],
    ['05', 'RAYO OFICINA INSPECTORIA GENERAL Y ORIENTACION NORTE'], ['06', 'RAYO OFICINA ORIENTACION SUR Y UTP'],
    ['07', 'RAYO COMEDOR'], ['08', 'RAYO BIBLIOTECA'], ['09', 'RAYO DIRECCION'],
    ['10', 'SALA PROF. Y SALA DE MAQUINA'], ['11', 'RAYO OF. CONSULTA DENTAL'], ['12', 'RAYO OF. FINANZAS'],
    ['13', 'RAYO OF. LAB. BIOLOGIA Y OF. LABORATORIO'], ['14', 'RAYO OF. LABORATORIO QUIMICA'],
    ['15', 'RAYO SALA COMPUTACION'], ['16', 'RAYO SALA MUSICA'],
  ])),
  makeCenter(21, 'LICEO CARMELA CARVAJAL DE PRAT (+ CASA BELÉN)', 'Educación', 'Italia N°980', 'Cuadrilla 1 · Eje Sur/Bustamante', zList([
    ['01', 'SENSOR MAGNETICO PUERTA ACCESO', 'PRINCIPAL'], ['02', 'RAYO HALL', 'PRINCIPAL'],
    ['03', 'RAYO SALA PROFESORES', 'PRINCIPAL'], ['04', 'RAYO OFICINA DIRECTORA VERDE', 'PRINCIPAL'],
    ['05', 'RAYO COORDINACION ACADEMICO', 'PRINCIPAL'], ['06', 'RAYO ORIENTACION Y SECRETARIA CAFE', 'PRINCIPAL'],
    ['07', 'RAYO ENFERMERIA VERDE', 'PRINCIPAL'], ['08', 'SENSOR MAGNETICO PUERTA FONDO HALL AZUL', 'PRINCIPAL'],
    ['09', 'RAYO SALA COMPUTACION 1° PISO', 'PRINCIPAL'], ['10', 'RAYO SALA COMPUTACION SUBT', 'PRINCIPAL'],
    ['11', 'RAYO SALA BIBLIOTECA 3° PISO', 'PRINCIPAL'], ['12', 'RAYO SALA MUSICA SUBT.', 'PRINCIPAL'],
    ['13', 'RAYO SUBTERRANEO', 'PRINCIPAL'],
    ['CB-01', 'SENSOR MAGNETICO PUERTA ACCESO', 'CASA BELÉN'], ['CB-02', 'RAYO ACCESO', 'CASA BELÉN'],
    ['CB-03', 'RAYO SALA REUNIONES', 'CASA BELÉN'], ['CB-04', 'RAYO ACCESO CALLE', 'CASA BELÉN'],
    ['CB-05', 'PUERTA ACCESO CALLE', 'CASA BELÉN'], ['CB-06', 'RAYO COCINA', 'CASA BELÉN'],
    ['CB-07', 'SENSOR MAGNETICO PUERTA CALLE', 'CASA BELÉN'], ['CB-08', 'SENSOR MAGNETICO PUERTA COCINA COLEGIO', 'CASA BELÉN'],
    ['CB-09', 'RAYO ESCALA', 'CASA BELÉN'], ['CB-10', 'RAYO OF 1', 'CASA BELÉN'],
    ['CB-11', 'RAYO SALA ESPERA 2DO PISO', 'CASA BELÉN'], ['CB-12', 'RAYO OFICINA 3', 'CASA BELÉN'],
  ])),
  makeCenter(22, 'LICEO JOSE VICTORINO LASTARRIA (MEDIA + BÁSICA)', 'Educación', 'Miguel Claro N°32', 'Cuadrilla 1 · Eje Norte/Manuel Montt', zList([
    ['M-01', 'SENSOR MAGNETICO PUERTA ACCESO MIGUEL CLARO', 'MEDIA'], ['M-02', 'RAYO HALL MIGUEL CLARO', 'MEDIA'],
    ['M-03', 'RAYO OFICINA CENTRO DE PADRES', 'MEDIA'], ['M-04', 'RAYO SALA PROFESORES', 'MEDIA'],
    ['M-05', 'RAYO SECRETARIA DIRECCION', 'MEDIA'], ['M-06', 'RAYO OFICINA DIRECTORA', 'MEDIA'],
    ['M-07', 'RAYO OFICINA CONTABILIDAD', 'MEDIA'], ['M-08', 'RAYO OFICINA SUB DIRECTOR', 'MEDIA'],
    ['M-09', 'RAYO INSPECTORIA GENERAL Y OFICINA', 'MEDIA'], ['M-10', 'RAYO OFICINA 3° JORNADA', 'MEDIA'],
    ['M-11', 'RAYO HALL Y 2° PISO BIBLIOTECA', 'MEDIA'], ['M-12', 'RAYO PASILLO LITERATURA CHILENA Y ESPAÑOLA', 'MEDIA'],
    ['M-13', 'RAYO PASILLO LITERATURA UNIVERSAL Y ACCESO FONDO', 'MEDIA'], ['M-14', 'RAYO SALA A-45 2° PISO', 'MEDIA'],
    ['M-15', 'RAYO OFICINA UTP 2° PISO', 'MEDIA'], ['M-16', 'RAYO SALA ENLACE 2° PISO', 'MEDIA'],
    ['M-17', 'RAYO OFICINA ADMINISTRACION 2° PISO', 'MEDIA'], ['M-18', 'RAYO COMEDOR PROFESORES 2° PISO', 'MEDIA'],
    ['M-19', 'RAYO LABORATORIO QUIMICA 2° PISO', 'MEDIA'], ['M-20', 'RAYO LABORATORIO FISICA 2° PISO', 'MEDIA'],
    ['B-01', 'RAYO SECRETARIA INSPECTORIA', 'BÁSICA'], ['B-02', 'RAYO INSPECTORIA GENERAL', 'BÁSICA'],
    ['B-03', 'RAYO SALA PROFESORES', 'BÁSICA'], ['B-04', 'RAYO SALA UTP', 'BÁSICA'],
    ['B-05', 'RAYO SALA ORIENTACION', 'BÁSICA'], ['B-06', 'RAYO KINDER', 'BÁSICA'],
    ['B-07', 'RAYO PUERTA ESCAPE', 'BÁSICA'], ['B-08', 'RAYO BIBLIOTECA', 'BÁSICA'],
    ['B-09', 'RAYO SALA ARCHIVO 2° PISO', 'BÁSICA'], ['B-10', 'RAYO SALA MUSICA 3° PISO', 'BÁSICA'],
  ])),
  makeCenter(23, 'ESCUELA ABELARDO ITURRIAGA', 'Educación', 'Valenzuela Castillo N°1793', 'Cuadrilla 2 · Eje Aguilucho/Los Leones', zList([
    ['01', 'SENSOR MAGNETICO PUERTA ACCESO'], ['02', 'RAYO HALL'], ['03', 'RAYO SALA DE REUNIONES'],
    ['04', 'RAYO SALA COMPUTADORES'], ['05', 'RAYO SALAS 1 Y 2'], ['06', 'RAYO SALAS 3 Y 4'],
    ['07', 'RAYO BIBLIOTECA'], ['08', 'RAYO HALL 2° PISO'], ['09', 'RAYO PASILLO Y RECEPCION 2° PISO'],
    ['10', 'RAYO TERRAZA'], ['11', 'RAYO OF. PROGRAMA 2° PISO'], ['12', 'RAYO COCINA 2° PISO'],
    ['13', 'RAYO OF. SALA PROF. 2° PISO'], ['14', 'RAYO BOX ATENCION N°3'], ['15', 'RAYO BOX ATENCION N°2'],
  ])),
  makeCenter(24, 'JARDÍN INFANTIL EL AGUILUCHO', 'Educación', 'Holanda N°2027', 'Cuadrilla 2 · Eje Aguilucho/Los Leones', zList([
    ['01', 'SENSOR MAGNETICO ACCESO PRINCIPAL'], ['02', 'RAYO CHIMENEA'], ['03', 'RAYO COCINA'],
    ['04', 'RAYO BODEGA COCINA'], ['05', 'RAYO PASILLO SEGUNDO PISO Y OFICINA'], ['06', 'RAYO OFICINA 2° PISO'],
    ['07', 'RAYO CENTRAL'], ['08', 'BOTON PANICO'], ['09', 'RAYO SALA 1'],
    ['10', 'RAYO SALA 2'], ['11', 'RAYO SALA 3'], ['12', 'RAYO SALA 4'],
    ['13', 'RAYO EXTERIOR COSTADO'], ['14', 'RAYO EXTERIOR PATIO DELANTERO'], ['15', 'RAYO EXTERIOR PATIO TRASERO'],
  ])),
  makeCenter(25, 'FARMACIA LOS LEONES', 'Administración y Farmacias', 'Los Leones N°1770', 'Cuadrilla 2 · Eje Aguilucho/Los Leones', zList([
    ['08', 'BOTON PANICO INALAMBRICO'], ['09', 'RAYO ACCESO'], ['10', 'RAYO OFICINA ADMINISTRATIVA'],
    ['11', 'RAYO SALA DE VENTAS'], ['12', 'RAYO BODEGA 1'], ['13', 'RAYO SALA FRACCIONAMIENTO'],
    ['14', 'RAYO COMEDOR'], ['15', 'RAYO BODEGA 2'], ['16', 'RAYO ESTACIONAMIENTO'],
    ['17', 'RAYO OFICINA 1, 2° PISO'], ['18', 'RAYO OFICINA 2, 2° PISO'], ['19', 'RAYO OFICINA 3, 2° PISO'],
    ['20', 'RAYO OFICINA 4, 2° PISO'], ['21', 'RAYO OFICINA 5, 2° PISO'], ['22', 'RAYO ACCESO 2° PISO'],
    ['23', 'SENSOR MAGNETICO PUERTA ACCESO 1° PISO'], ['24', 'SENSOR MAGNETICO PUERTA ACCESO 1° PISO'],
  ])),
]
