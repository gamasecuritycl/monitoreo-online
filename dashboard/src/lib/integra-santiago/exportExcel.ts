import * as XLSX from 'xlsx'
import type { IntegraGarden, SiliaInventoryItem } from './types'

export function exportGardensToExcel(gardens: IntegraGarden[]): void {
  const rows = gardens.map((g) => ({
    ID: g.id,
    Numero: g.numero,
    Nombre_Scorpion: `INTEGRA SANTIAGO (${g.nombre.toUpperCase()})`,
    Ingresado_Scorpion: g.ingresadoScorpion ? 'SI' : 'PENDIENTE',
    Senales_Monitoreo_OK: g.senalesMonitoreoConfirmadas ? 'CONFIRMADA' : 'PENDIENTE',
    Centro_Gestor: g.centroGestor || '',
    Abonado_Scorpion: g.numeroAbonado,
    Establecimiento: g.nombre,
    Comuna: g.comuna,
    Direccion: g.direccion,
    Entre_Calles: g.entreCalles || '',
    Descripcion_Inmueble: g.descripcionInmueble || '',
    Foto_Fachada_Cargada: g.fotoFachadaDataUrl ? 'SI' : 'NO',
    Prioridad: g.prioridad,
    Estado: g.estado,
    Cuadrilla_Programada: g.cuadrillaAsignada,
    Instalado_Por_Cuadrilla: g.instaladoPorCuadrilla || g.acta?.tecnicos || '',
    Tipo_SIM: g.simTipo,
    Numero_de_Chip: g.simIccid,
    Correos_App_Click: g.correosAppClick || '',
    App_Click_Habilitada: g.appClickHabilitada ? 'SI' : 'PENDIENTE',
    Google_Maps: g.googleMapsUrl,
    Maps_Confirmado: g.mapsConfirmado ? 'SI' : 'NO',
    Contactos_Jardin: g.contactos
      .filter((c) => c.nombre || c.telefono)
      .map((c) => `${c.cargo}: ${c.nombre} (${c.telefono})`)
      .join(' | '),
    Paz_Ciudadana: `${g.seguridadCiudadanaNombre} (${g.seguridadCiudadanaFono})`,
    Carabineros_Jurisdiccional: `${g.comisariaJurisdiccional} (${g.comisariaFono})`,
    Plan_Cuadrante: g.planCuadrante,
    Fono_Cuadrante: g.planCuadranteFono || '',
    Palabra_Verificacion_Opcional: g.palabraVerificacion,
    Panel_Vetti_MAC: g.acta?.panelSerial || '',
    Cam1_SN: g.acta?.camara1Serial || '',
    Cam2_SN: g.acta?.camara2Serial || '',
    Fecha_Instalacion: g.acta?.fechaInstalacion || '',
    Receptor_Acta: g.acta?.receptorNombre || '',
    Observaciones_Entrega: g.acta?.observaciones || '',
    Solicita_Adicionales: g.acta?.requiereAdicionales ? 'SI' : 'NO',
    Detalle_Adicionales: g.acta?.detalleAdicionales || '',
    Zonas_Resumen: g.zonas.map((z) => `Z${z.zona}:${z.tipo}-${z.ubicacion}`).join(' | '),
  }))

  const ws = XLSX.utils.json_to_sheet(rows)
  const wb = XLSX.utils.book_new()
  XLSX.utils.book_append_sheet(wb, ws, '102_Jardines_Integra')
  XLSX.writeFile(wb, `INTEGRA_SANTIAGO_102_JARDINES_${new Date().toISOString().slice(0, 10)}.xlsx`)
}

export function exportSiliaInventoryToExcel(items: SiliaInventoryItem[]): void {
  const rows = items.map((i) => ({
    ID: i.id,
    Lote: i.lote,
    SKU: i.sku,
    Descripcion: i.descripcion,
    MAC_o_Serial: i.serial,
    Modalidad: i.modalidad,
    Estado: i.estado,
    Cuadrilla: i.cuadrilla,
    Jardin_ID: i.jardinId,
    Jardin_Nombre: i.jardinNombre,
    Fecha_Entrega: i.fechaEntrega,
    Observaciones: i.observaciones,
  }))

  const ws = XLSX.utils.json_to_sheet(rows)
  const wb = XLSX.utils.book_new()
  XLSX.utils.book_append_sheet(wb, ws, 'Planilla_Silia_CRUD')
  XLSX.writeFile(wb, `PLANILLA_SILIA_INVENTARIO_${new Date().toISOString().slice(0, 10)}.xlsx`)
}

