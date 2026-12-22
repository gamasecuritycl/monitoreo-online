import { supabase } from '@/lib/supabase'
import type { PreconfiguredKit } from '@/lib/integra-santiago/types'
import { INITIAL_PROVIDENCIA_CENTERS, type ProvidenciaCenter } from './providenciaData'

const CLOUD_TABLE = 'integra_santiago_silia'
const CDSP_CENTERS_ID = '__CDSP_PROVIDENCIA_CENTERS__'
const SHARED_KITS_ID = '__ADMIN_PRECONFIGURED_KITS__'

export interface ProvidenciaCloudResult {
  online: boolean
  centers: ProvidenciaCenter[]
  preconfiguredKits: PreconfiguredKit[]
  error?: string
}

export async function loadCloudProvidenciaState(): Promise<ProvidenciaCloudResult> {
  try {
    const { data, error } = await supabase
      .from(CLOUD_TABLE)
      .select('id, data, updated_at')
      .in('id', [CDSP_CENTERS_ID, SHARED_KITS_ID])

    if (error) {
      return {
        online: false,
        centers: INITIAL_PROVIDENCIA_CENTERS,
        preconfiguredKits: [],
        error: error.message,
      }
    }

    const rows = Array.isArray(data) ? data : []
    const centersRow = rows.find((r) => r.id === CDSP_CENTERS_ID)
    const kitsRow = rows.find((r) => r.id === SHARED_KITS_ID)

    const savedMap = new Map<string, ProvidenciaCenter>()
    const cloudList = (centersRow?.data as { centers?: ProvidenciaCenter[] } | undefined)?.centers
    if (Array.isArray(cloudList)) {
      for (const c of cloudList) {
        if (c?.id) savedMap.set(c.id, c)
      }
    }

    const centers: ProvidenciaCenter[] = INITIAL_PROVIDENCIA_CENTERS.map((base) => {
      const saved = savedMap.get(base.id)
      if (!saved) return base
      return {
        ...base,
        ...saved,
        zonas: Array.isArray(saved.zonas) && saved.zonas.length > 0 ? saved.zonas : base.zonas,
        acta: { ...base.acta, ...(saved.acta || {}) },
      }
    })

    const preconfiguredKits: PreconfiguredKit[] = Array.isArray(
      (kitsRow?.data as { kits?: PreconfiguredKit[] } | undefined)?.kits
    )
      ? ((kitsRow?.data as { kits: PreconfiguredKit[] }).kits)
      : []

    return { online: true, centers, preconfiguredKits }
  } catch (err) {
    return {
      online: false,
      centers: INITIAL_PROVIDENCIA_CENTERS,
      preconfiguredKits: [],
      error: err instanceof Error ? err.message : 'Error de red',
    }
  }
}

export async function saveCloudProvidenciaCenters(centers: ProvidenciaCenter[]): Promise<boolean> {
  try {
    const { error } = await supabase.from(CLOUD_TABLE).upsert(
      {
        id: CDSP_CENTERS_ID,
        data: { centers },
        updated_at: new Date().toISOString(),
      },
      { onConflict: 'id' }
    )
    return !error
  } catch {
    return false
  }
}
