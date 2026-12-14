import { jsPDF } from 'jspdf'
import type { IntegraGarden } from './types'

export function generateIntegraActaPdf(garden: IntegraGarden): void {
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'letter' })
  const pageW = doc.internal.pageSize.getWidth()
  const margin = 14
  let y = 14

  // Header Banner
  doc.setFillColor(22, 58, 107)
  doc.rect(0, 0, pageW, 24, 'F')
  doc.setTextColor(255, 255, 255)
  doc.setFont('helvetica', 'bold')
  doc.setFontSize(13)
  doc.text('INVERSIONES GAMA SpA — GAMA SEGURIDAD', margin, 10)
  doc.setFont('helvetica', 'normal')
  doc.setFontSize(8.5)
  doc.text('RUT: 78.297.009-7 | Central de Monitoreo 24/7 | contacto@gamasecurity.cl | +56 32 327 6011', margin, 16)
  doc.setFont('helvetica', 'bold')
  doc.setFontSize(9)
  doc.text('ACTA DIGITAL DE INSTALACIÓN', pageW - margin, 10, { align: 'right' })
  doc.setFont('helvetica', 'normal')
  doc.setFontSize(8)
  doc.text('Integra RM Norponiente · ID 707429-39-LP26', pageW - margin, 16, { align: 'right' })

  y = 32
  doc.setTextColor(22, 58, 107)
  doc.setFont('helvetica', 'bold')
  doc.setFontSize(11)
  doc.text(`ACTA DE RECEPCIÓN CONFORME (FASE 1: ALARMA 24/7) — JARDÍN #${garden.numero}`, margin, y)
  y += 6

  // Box 1: Garden info
  doc.setDrawColor(200, 212, 228)
  doc.setFillColor(244, 247, 252)
  doc.rect(margin, y, pageW - margin * 2, 26, 'FD')
  doc.setTextColor(27, 37, 56)
  doc.setFontSize(8.5)

  const acta = garden.acta
  const simLabel =
    garden.simTipo === 'multicarrier_silia_230'
      ? 'SIM Multicarrier Silia (US$ 2,30)'
      : garden.simTipo === 'propia_1100'
        ? 'SIM 4G Gama ($1.100+IVA)'
        : garden.simTipo === 'otra_manual'
          ? 'SIM Otra / Manual'
          : 'Sin asignar'

  doc.setFont('helvetica', 'bold')
  doc.text('Establecimiento:', margin + 3, y + 6)
  doc.setFont('helvetica', 'normal')
  doc.text(`${garden.nombre} (${garden.id})`, margin + 34, y + 6)

  doc.setFont('helvetica', 'bold')
  doc.text('Comuna:', pageW / 2 + 4, y + 6)
  doc.setFont('helvetica', 'normal')
  doc.text(garden.comuna, pageW / 2 + 22, y + 6)

  doc.setFont('helvetica', 'bold')
  doc.text('Dirección:', margin + 3, y + 12)
  doc.setFont('helvetica', 'normal')
  doc.text(garden.direccion.slice(0, 75), margin + 34, y + 12)

  doc.setFont('helvetica', 'bold')
  doc.text('Fecha Instalación:', margin + 3, y + 18)
  doc.setFont('helvetica', 'normal')
  doc.text(acta?.fechaInstalacion || new Date().toISOString().slice(0, 10), margin + 34, y + 18)

  doc.setFont('helvetica', 'bold')
  doc.text('N° Abonado:', pageW / 2 + 4, y + 18)
  doc.setFont('helvetica', 'normal')
  doc.text(garden.numeroAbonado || 'Pendiente rango Scorpion', pageW / 2 + 28, y + 18)

  doc.setFont('helvetica', 'bold')
  doc.text('Enlace 4G / SIM:', margin + 3, y + 23.5)
  doc.setFont('helvetica', 'normal')
  doc.text(
    `${simLabel}${garden.simIccid ? ' · N° de Chip: ' + garden.simIccid : ''} · Señales Central: ${garden.senalesMonitoreoConfirmadas ? 'OK' : 'Pendiente'}`,
    margin + 34,
    y + 23.5
  )

  y += 32

  // Box 2: Main Equipment Serials
  doc.setTextColor(22, 58, 107)
  doc.setFont('helvetica', 'bold')
  doc.setFontSize(9.5)
  doc.text('1. Equipamiento Principal Instalado (100% Nuevo — Comodato Operativo)', margin, y)
  y += 4

  doc.setFillColor(248, 250, 253)
  doc.rect(margin, y, pageW - margin * 2, 20, 'FD')
  doc.setTextColor(27, 37, 56)
  doc.setFontSize(8.2)
  doc.text(`• Panel Central Vetti Smart 4G/Wi-Fi (MAC): ${acta?.panelSerial || 'Registrado en bodega'}`, margin + 3, y + 5.5)
  doc.text(`• Teclado / Operación: Aplicación Móvil Netio Click + 1 Control Remoto + Sirena Interior + Batería 12V`, margin + 3, y + 10.5)
  const hasCams = Boolean((acta?.camara1Serial || '').trim() || (acta?.camara2Serial || '').trim())
  doc.text(
    hasCams
      ? `• Cámaras IP Exteriores: Cam 1 SN: ${acta?.camara1Serial || '-'} (${acta?.sd1Info || 'MicroSD >=30d'})  |  Cam 2 SN: ${acta?.camara2Serial || '-'} (${acta?.sd2Info || 'MicroSD >=30d'})`
      : `• Cámaras IP Exteriores (2 unid. con microSD): Programadas para Fase 2 (vuelta de vacaciones).`,
    margin + 3,
    y + 15.5
  )
  y += 26

  // Section 3: Zones Table
  doc.setTextColor(22, 58, 107)
  doc.setFont('helvetica', 'bold')
  doc.setFontSize(9.5)
  doc.text('2. Mapa de Zonas Programadas (Central de Monitoreo 24/7)', margin, y)
  y += 3.5

  // Table header
  doc.setFillColor(22, 58, 107)
  doc.rect(margin, y, pageW - margin * 2, 6.5, 'F')
  doc.setTextColor(255, 255, 255)
  doc.setFontSize(8)
  doc.text('Zona', margin + 3, y + 4.5)
  doc.text('Tipo Dispositivo', margin + 20, y + 4.5)
  doc.text('Ubicación Exacta en el Recinto', margin + 62, y + 4.5)
  y += 6.5

  doc.setTextColor(27, 37, 56)
  doc.setFont('helvetica', 'normal')
  const zonas = garden.zonas.length > 0 ? garden.zonas : []
  zonas.forEach((z, idx) => {
    if (idx % 2 === 1) {
      doc.setFillColor(246, 248, 252)
      doc.rect(margin, y, pageW - margin * 2, 6, 'F')
    }
    doc.setDrawColor(215, 223, 234)
    doc.rect(margin, y, pageW - margin * 2, 6, 'S')
    doc.text(`Z${z.zona}`, margin + 3, y + 4.2)
    doc.text(z.tipo, margin + 20, y + 4.2)
    doc.text((z.ubicacion || '-').slice(0, 72), margin + 62, y + 4.2)
    y += 6
  })

  y += 5

  // Section 4: Dispatch & Protocol Summary
  doc.setTextColor(22, 58, 107)
  doc.setFont('helvetica', 'bold')
  doc.setFontSize(9.5)
  doc.text('3. Protocolo de Seguridad Jurisdiccional y Contactos', margin, y)
  y += 4
  doc.setFillColor(244, 247, 252)
  doc.rect(margin, y, pageW - margin * 2, 18, 'FD')
  doc.setTextColor(27, 37, 56)
  doc.setFont('helvetica', 'normal')
  doc.setFontSize(8)
  doc.text(`• Seguridad Ciudadana: ${garden.seguridadCiudadanaNombre} — Fono: ${garden.seguridadCiudadanaFono}`, margin + 3, y + 5.5)
  doc.text(`• Carabineros Jurisdiccional: ${garden.comisariaJurisdiccional} (${garden.comisariaFono})${garden.planCuadrante ? ' · Cuadrante: ' + garden.planCuadrante : ''}`, margin + 3, y + 10.5)
  const mainContact = garden.contactos.find((c) => c.nombre || c.telefono)
  doc.text(
    `• Contacto Recinto: ${mainContact ? `${mainContact.nombre} (${mainContact.cargo}) ${mainContact.telefono}` : 'Registrado en Central'} | Palabra verificación (opcional): ${garden.palabraVerificacion || 'No requerida'}`,
    margin + 3,
    y + 15.5
  )
  y += 23

  // Section 5: Observations & Governance
  doc.setTextColor(22, 58, 107)
  doc.setFont('helvetica', 'bold')
  doc.setFontSize(9.5)
  doc.text('4. Observaciones y Validación de Cobertura', margin, y)
  y += 4
  doc.setTextColor(27, 37, 56)
  doc.setFont('helvetica', 'normal')
  doc.setFontSize(8)
  const obsLines = doc.splitTextToSize(
    acta?.observaciones || 'Sistema instalado, probado en línea con Central de Monitoreo 24/7 y recibido conforme.',
    pageW - margin * 2 - 4
  )
  doc.text(obsLines, margin + 2, y + 3)
  y += Math.max(10, obsLines.length * 4 + 4)

  if (acta?.requiereAdicionales && acta?.detalleAdicionales) {
    doc.setFillColor(253, 248, 238)
    doc.setDrawColor(217, 155, 38)
    doc.rect(margin, y, pageW - margin * 2, 12, 'FD')
    doc.setFont('helvetica', 'bold')
    doc.text('Elementos adicionales solicitados (registrados en Informe de Recepción Final):', margin + 3, y + 4.5)
    doc.setFont('helvetica', 'normal')
    doc.text(acta.detalleAdicionales.slice(0, 110), margin + 3, y + 9.5)
    y += 16
  }

  // Photos preview (if any, compact row)
  if (acta?.fotos && acta.fotos.length > 0) {
    if (y > 195) {
      doc.addPage()
      y = 18
    }
    doc.setTextColor(22, 58, 107)
    doc.setFont('helvetica', 'bold')
    doc.setFontSize(9)
    doc.text('5. Registro Fotográfico de Respaldo', margin, y)
    y += 3
    const maxPhotos = Math.min(acta.fotos.length, 3)
    const imgW = 54
    const imgH = 36
    for (let i = 0; i < maxPhotos; i++) {
      try {
        doc.addImage(acta.fotos[i], 'JPEG', margin + i * (imgW + 5), y, imgW, imgH)
      } catch {
        // Skip invalid image formats safely
      }
    }
    y += imgH + 6
  }

  // Signature Block
  if (y > 225) {
    doc.addPage()
    y = 24
  }
  const sigY = Math.max(y + 4, 215)
  doc.setDrawColor(180, 192, 210)
  doc.line(margin, sigY, pageW - margin, sigY)

  // Left: Gama Technicians
  doc.setTextColor(27, 37, 56)
  doc.setFont('helvetica', 'bold')
  doc.setFontSize(8.5)
  doc.text('INSTALADO POR — INVERSIONES GAMA SpA', margin, sigY + 7)
  doc.setFont('helvetica', 'normal')
  doc.setFontSize(8)
  doc.text(`Cuadrilla / Técnicos: ${acta?.tecnicos || garden.cuadrillaAsignada || 'Equipo Técnico Gama Seguridad'}`, margin, sigY + 13)
  doc.text('Central de Monitoreo 24/7: Enlace Contact-ID Verificado', margin, sigY + 18)

  // Right: Receiver Signature Draw
  const rightX = pageW / 2 + 8
  doc.setFont('helvetica', 'bold')
  doc.setFontSize(8.5)
  doc.text('RECEPCIÓN CONFORME — FUNDACIÓN INTEGRA', rightX, sigY + 7)

  if (acta?.firmaDataUrl) {
    try {
      doc.addImage(acta.firmaDataUrl, 'PNG', rightX, sigY + 9, 68, 24)
    } catch {
      // Ignore if malformed
    }
  }
  doc.setDrawColor(60, 75, 95)
  doc.line(rightX, sigY + 35, rightX + 75, sigY + 35)
  doc.setFont('helvetica', 'bold')
  doc.setFontSize(8)
  doc.text(acta?.receptorNombre || 'Nombre Receptor', rightX, sigY + 39.5)
  doc.setFont('helvetica', 'normal')
  doc.text(`${acta?.receptorCargo || 'Directora / Encargada'}${acta?.receptorRut ? ' · RUT ' + acta.receptorRut : ''}`, rightX, sigY + 44)

  const safeName = garden.nombre.replace(/[^a-zA-Z0-9_-]/g, '_')
  doc.save(`ACTA_${garden.id}_${safeName}.pdf`)
}

