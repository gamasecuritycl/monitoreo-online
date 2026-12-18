export type VettiEventCategory = 'alarma' | 'falla' | 'armado' | 'restauracion' | 'sistema'

export interface VettiContactIdEntry {
  code: string
  tipo: 'Evento' | 'Restauración'
  descripcion: string
  categoria: VettiEventCategory
}

export const VETTI_CONTACT_ID_TABLE: VettiContactIdEntry[] = [
  // Eventos (1xxx)
  { code: '1120', tipo: 'Evento', descripcion: 'Pánico con activación de la sirena', categoria: 'alarma' },
  { code: '1121', tipo: 'Evento', descripcion: 'Coacción', categoria: 'alarma' },
  { code: '1122', tipo: 'Evento', descripcion: 'Pánico silencioso', categoria: 'alarma' },
  { code: '1130', tipo: 'Evento', descripcion: 'Disparo de zona', categoria: 'alarma' },
  { code: '1133', tipo: 'Evento', descripcion: 'Disparo de zona 24 horas', categoria: 'alarma' },
  { code: '1137', tipo: 'Evento', descripcion: 'Tamper del panel abierto', categoria: 'alarma' },
  { code: '1141', tipo: 'Evento', descripcion: 'Enlace abierto (sensor apertura abierto)', categoria: 'alarma' },
  { code: '1144', tipo: 'Evento', descripcion: 'Tamper sensor abierto', categoria: 'alarma' },
  { code: '1146', tipo: 'Evento', descripcion: 'Disparo de zona silenciosa', categoria: 'alarma' },
  { code: '1147', tipo: 'Evento', descripcion: 'Falla de comunicación con el sensor (RF)', categoria: 'falla' },
  { code: '1301', tipo: 'Evento', descripcion: 'Falla de energía AC (corte de luz)', categoria: 'falla' },
  { code: '1302', tipo: 'Evento', descripcion: 'Batería principal baja (< 10,5V)', categoria: 'falla' },
  { code: '1305', tipo: 'Evento', descripcion: 'Reset / reinicio de la central', categoria: 'falla' },
  { code: '1308', tipo: 'Evento', descripcion: 'Apagado de la central (System shutdown < 10,0V)', categoria: 'falla' },
  { code: '1309', tipo: 'Evento', descripcion: 'Falla en la prueba de batería principal', categoria: 'falla' },
  { code: '1311', tipo: 'Evento', descripcion: 'Batería principal ausente / desconectada', categoria: 'falla' },
  { code: '1313', tipo: 'Evento', descripcion: 'Reset de fábrica', categoria: 'sistema' },
  { code: '1321', tipo: 'Evento', descripcion: 'Sirena cableada ausente', categoria: 'falla' },
  { code: '1384', tipo: 'Evento', descripcion: 'Batería baja del sensor inalámbrico', categoria: 'falla' },
  { code: '1401', tipo: 'Evento', descripcion: 'Desarmado (apertura)', categoria: 'armado' },
  { code: '1403', tipo: 'Evento', descripcion: 'Desarmado automático', categoria: 'armado' },
  { code: '1407', tipo: 'Evento', descripcion: 'Desarmado remoto', categoria: 'armado' },
  { code: '1454', tipo: 'Evento', descripcion: 'Falla de armado', categoria: 'falla' },
  { code: '1530', tipo: 'Evento', descripcion: 'Sensor / Zona inhibida', categoria: 'sistema' },
  { code: '1531', tipo: 'Evento', descripcion: 'Dispositivo agregado', categoria: 'sistema' },
  { code: '1532', tipo: 'Evento', descripcion: 'Dispositivo eliminado', categoria: 'sistema' },
  { code: '1570', tipo: 'Evento', descripcion: 'Sensor / Zona aislada', categoria: 'sistema' },
  { code: '1602', tipo: 'Evento', descripcion: 'Prueba periódica (Autotest)', categoria: 'restauracion' },
  { code: '1627', tipo: 'Evento', descripcion: 'Entrada modo programación panel', categoria: 'sistema' },
  { code: '1628', tipo: 'Evento', descripcion: 'Salida modo programación panel', categoria: 'sistema' },
  { code: '1708', tipo: 'Evento', descripcion: 'PGM accionado', categoria: 'sistema' },
  { code: '1840', tipo: 'Evento', descripcion: 'Disparo de zona apertura Shox (vibración)', categoria: 'alarma' },
  { code: '1850', tipo: 'Evento', descripcion: 'Disparo de zona Portón', categoria: 'alarma' },
  { code: '1860', tipo: 'Evento', descripcion: 'PGM encendido', categoria: 'sistema' },
  { code: '1861', tipo: 'Evento', descripcion: 'PGM pulso', categoria: 'sistema' },
  { code: '1870', tipo: 'Evento', descripcion: 'Teclado - Tamper violado', categoria: 'alarma' },
  { code: '1871', tipo: 'Evento', descripcion: 'Teclado - Exceso de intentos de contraseña inválida', categoria: 'alarma' },
  { code: '1872', tipo: 'Evento', descripcion: 'Teclado - Batería baja 30%', categoria: 'falla' },
  { code: '1873', tipo: 'Evento', descripcion: 'Teclado - Fuente ausente', categoria: 'falla' },
  { code: '1874', tipo: 'Evento', descripcion: 'Teclado - Pérdida de comunicación', categoria: 'falla' },
  { code: '1903', tipo: 'Evento', descripcion: 'Firmware - Descarga iniciada / terminada', categoria: 'sistema' },
  { code: '1904', tipo: 'Evento', descripcion: 'Firmware - Falla en la actualización', categoria: 'falla' },
  { code: '1905', tipo: 'Evento', descripcion: 'Firmware - Actualización concluida con éxito', categoria: 'restauracion' },

  // Restauraciones y Armados (3xxx)
  { code: '3130', tipo: 'Restauración', descripcion: 'Rest. de disparo de zona', categoria: 'restauracion' },
  { code: '3133', tipo: 'Restauración', descripcion: 'Rest. de disparo de zona 24 horas', categoria: 'restauracion' },
  { code: '3137', tipo: 'Restauración', descripcion: 'Rest. de Tamper del panel', categoria: 'restauracion' },
  { code: '3141', tipo: 'Restauración', descripcion: 'Rest. de Enlace Abierto (sensor cerrado)', categoria: 'restauracion' },
  { code: '3144', tipo: 'Restauración', descripcion: 'Rest. de Tamper sensor', categoria: 'restauracion' },
  { code: '3146', tipo: 'Restauración', descripcion: 'Rest. de disparo de zona silenciosa', categoria: 'restauracion' },
  { code: '3147', tipo: 'Restauración', descripcion: 'Rest. de falla de comunicación con el sensor', categoria: 'restauracion' },
  { code: '3301', tipo: 'Restauración', descripcion: 'Rest. de falla de energía AC', categoria: 'restauracion' },
  { code: '3302', tipo: 'Restauración', descripcion: 'Rest. de batería principal baja (> 10,5V)', categoria: 'restauracion' },
  { code: '3308', tipo: 'Restauración', descripcion: 'Rest. de apagado de la central (System shutdown)', categoria: 'restauracion' },
  { code: '3309', tipo: 'Restauración', descripcion: 'Prueba de batería principal OK', categoria: 'restauracion' },
  { code: '3311', tipo: 'Restauración', descripcion: 'Rest. de batería principal ausente', categoria: 'restauracion' },
  { code: '3321', tipo: 'Restauración', descripcion: 'Rest. sirena cableada ausente', categoria: 'restauracion' },
  { code: '3384', tipo: 'Restauración', descripcion: 'Rest. de batería baja del sensor inalámbrico', categoria: 'restauracion' },
  { code: '3401', tipo: 'Restauración', descripcion: 'Armado (cierre)', categoria: 'armado' },
  { code: '3403', tipo: 'Restauración', descripcion: 'Armado automático', categoria: 'armado' },
  { code: '3407', tipo: 'Restauración', descripcion: 'Armado remoto', categoria: 'armado' },
  { code: '3441', tipo: 'Restauración', descripcion: 'Armado Stay (parcial)', categoria: 'armado' },
  { code: '3530', tipo: 'Restauración', descripcion: 'Rest. de Sensor / Zona inhibida', categoria: 'restauracion' },
  { code: '3570', tipo: 'Restauración', descripcion: 'Rest. de Sensor / Zona aislada', categoria: 'restauracion' },
  { code: '3840', tipo: 'Restauración', descripcion: 'Rest. de disparo de zona apertura Shox', categoria: 'restauracion' },
  { code: '3850', tipo: 'Restauración', descripcion: 'Rest. de disparo de zona Portón', categoria: 'restauracion' },
  { code: '3860', tipo: 'Restauración', descripcion: 'PGM apagado', categoria: 'restauracion' },
  { code: '3870', tipo: 'Restauración', descripcion: 'Rest. Teclado - Tamper violado', categoria: 'restauracion' },
  { code: '3871', tipo: 'Restauración', descripcion: 'Rest. Teclado - Exceso intentos contraseña inválida', categoria: 'restauracion' },
  { code: '3872', tipo: 'Restauración', descripcion: 'Rest. Teclado - Batería baja', categoria: 'restauracion' },
  { code: '3873', tipo: 'Restauración', descripcion: 'Rest. Teclado - Fuente ausente', categoria: 'restauracion' },
  { code: '3874', tipo: 'Restauración', descripcion: 'Rest. Teclado - Pérdida de comunicación', categoria: 'restauracion' },
  { code: '3903', tipo: 'Restauración', descripcion: 'Firmware - Descarga terminada', categoria: 'restauracion' },
]

export const VETTI_RESET_1305_AUX = [
  { aux: '0', desc: 'Autoprotección (bloqueo de rutina interna del firmware)' },
  { aux: '2', desc: 'Autoprotección (corte de energía demasiado rápido)' },
  { aux: '4', desc: 'Mediante software (VettiConfig o Monitoreo)' },
  { aux: '12', desc: 'Después de restauración del System Shutdown' },
  { aux: '67', desc: 'Autoprotección (GPRS/celular con señal muy débil)' },
  { aux: '3 o 83', desc: 'Apagado manual (fuente de alimentación o batería interna)' },
]

export const VETTI_SPECIAL_ARM_AUX = [
  { cmd: 'ARMADO / DESARMADO VETTICONFIG', evento: '401', aux: 'FFF (4095)' },
  { cmd: 'ARMADO AUTOMÁTICO - INACTIVIDAD', evento: '403', aux: 'FF1 (4081)' },
  { cmd: 'ARMADO / DESARMADO SMS', evento: '401', aux: 'FF2 (4082)' },
  { cmd: 'ARMADO / DESARMADO DTMF', evento: '401', aux: 'FF3 (4083)' },
  { cmd: 'ARMADO / DESARMADO PROGRAMADO', evento: '403', aux: 'FF4 (4084)' },
]

const VETTI_BY_CODE = new Map<string, VettiContactIdEntry>(
  VETTI_CONTACT_ID_TABLE.map((entry) => [entry.code, entry])
)

/**
 * Busca un código Contact-ID de Vetti dentro del texto del evento de Scorpion.
 * Soporta formatos: "1130", "3401", "E130", "R401", "E-130", "R-301", etc.
 */
export function decodeVettiContactId(rawEvento: string): VettiContactIdEntry | null {
  const txt = (rawEvento || '').toUpperCase()
  const direct = txt.match(/\b([13]\d{3})\b/)
  if (direct && VETTI_BY_CODE.has(direct[1])) {
    return VETTI_BY_CODE.get(direct[1]) || null
  }
  const erMatch = txt.match(/\b([ER])[- ]?(\d{3})\b/)
  if (erMatch) {
    const prefix = erMatch[1] === 'E' ? '1' : '3'
    const code = `${prefix}${erMatch[2]}`
    if (VETTI_BY_CODE.has(code)) {
      return VETTI_BY_CODE.get(code) || null
    }
  }
  return null
}

