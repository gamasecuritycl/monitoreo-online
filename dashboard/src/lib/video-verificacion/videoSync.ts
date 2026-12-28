import { supabase } from '@/lib/supabase'

const SILIA_TABLE = 'integra_santiago_silia'
const VIDEO_CLOUD_ID = '__VIDEO_VERIFICACION_CAMERAS__'
export const DEFAULT_GAMA_VIDEO_SERVER = 'https://137-184-214-22.sslip.io'

export type CameraStreamType = 'auto' | 'iframe' | 'hls' | 'mjpeg' | 'snapshot' | 'rtsp'

export interface CameraSlotConfig {
  label: string
  url: string
  rtspUrl: string
  cloudId: string
  usuario: string
  clave: string
  tipo: CameraStreamType
  refreshSec: number
}

export interface SubscriberCameraRecord {
  id: string
  abonado: string
  nombre: string
  comuna: string
  direccion: string
  proyecto: 'Integra Santiago' | 'CDS Providencia' | 'Otro Cliente'
  modelo: string
  cam1: CameraSlotConfig
  cam2: CameraSlotConfig
  notas: string
  updatedAt: string
}

export interface VideoCloudSettings {
  go2rtcBaseUrl: string
  records: SubscriberCameraRecord[]
}

export function createEmptySlot(defaultLabel: string): CameraSlotConfig {
  return {
    label: defaultLabel,
    url: '',
    rtspUrl: '',
    cloudId: '',
    usuario: 'admin',
    clave: '',
    tipo: 'auto',
    refreshSec: 2,
  }
}

export function detectStreamType(url: string, explicit: CameraStreamType): Exclude<CameraStreamType, 'auto'> {
  if (explicit && explicit !== 'auto') return explicit
  const u = (url || '').trim().toLowerCase()
  if (!u) return 'iframe'
  if (u.startsWith('rtsp://')) return 'rtsp'
  if (u.includes('.m3u8')) return 'hls'
  if (u.includes('snapshot') || u.endsWith('.jpg') || u.endsWith('.jpeg') || u.endsWith('.png')) return 'snapshot'
  if (u.includes('mjpeg') || u.includes('mjpg') || u.includes('nphmotionjpeg')) return 'mjpeg'
  return 'iframe'
}

export function buildUniviewRtsp(ip: string, user: string, pass: string, subStream = true): string {
  const cleanIp = ip.trim().replace(/^https?:\/\//i, '').replace(/\/.*$/, '')
  if (!cleanIp) return ''
  const u = encodeURIComponent(user.trim() || 'admin')
  const p = encodeURIComponent(pass.trim())
  const auth = p ? `${u}:${p}@` : `${u}@`
  return `rtsp://${auth}${cleanIp}:554/media/${subStream ? 'video2' : 'video1'}`
}

export async function loadVideoVerificacionCloud(): Promise<{ online: boolean; settings: VideoCloudSettings; error?: string }> {
  try {
    const { data, error } = await supabase
      .from(SILIA_TABLE)
      .select('id, data')
      .eq('id', VIDEO_CLOUD_ID)
      .maybeSingle()

    if (error) {
      return { online: false, settings: { go2rtcBaseUrl: '', records: [] }, error: error.message }
    }

    const payload = (data?.data || {}) as Partial<VideoCloudSettings>
    return {
      online: true,
      settings: {
        go2rtcBaseUrl: typeof payload.go2rtcBaseUrl === 'string' ? payload.go2rtcBaseUrl : '',
        records: Array.isArray(payload.records) ? payload.records : [],
      },
    }
  } catch (err) {
    return {
      online: false,
      settings: { go2rtcBaseUrl: '', records: [] },
      error: err instanceof Error ? err.message : 'Error de red',
    }
  }
}

export async function saveVideoVerificacionCloud(settings: VideoCloudSettings): Promise<boolean> {
  try {
    const { error } = await supabase.from(SILIA_TABLE).upsert(
      {
        id: VIDEO_CLOUD_ID,
        data: settings,
        updated_at: new Date().toISOString(),
      },
      { onConflict: 'id' }
    )
    return !error
  } catch {
    return false
  }
}

export async function upsertGardenCamerasInVideoCloud(params: {
  id: string
  abonado: string
  numero: number
  nombre: string
  comuna: string
  direccion: string
  cam1Url: string
  cam2Url: string
  mikrotikMac?: string
  mikrotikWgPubKey?: string
}): Promise<boolean> {
  try {
    const loaded = await loadVideoVerificacionCloud()
    const base = (loaded.settings.go2rtcBaseUrl || DEFAULT_GAMA_VIDEO_SERVER).replace(/\/+$/, '')
    const ab = params.abonado.trim().toUpperCase()
    const cleanAb = ab.toLowerCase().replace(/[^a-z0-9_-]/g, '') || `jardin${params.numero}`
    const url1 = (params.cam1Url || '').trim() || `${base}/stream.html?src=${cleanAb}_cam1`
    const url2 = (params.cam2Url || '').trim() || `${base}/stream.html?src=${cleanAb}_cam2`
    const existing = loaded.settings.records.find(
      (r) => r.id === params.id || (ab && r.abonado.trim().toUpperCase() === ab)
    )
    const now = new Date().toISOString()
    const nextRec: SubscriberCameraRecord = {
      id: existing?.id || params.id,
      abonado: ab || existing?.abonado || `IS-${params.numero}`,
      nombre: params.nombre,
      comuna: params.comuna,
      direccion: params.direccion,
      proyecto: 'Integra Santiago',
      modelo: 'Uniview IPC2122SR3-PF40-B (MikroTik WireGuard 24/7)',
      cam1: {
        ...(existing?.cam1 || createEmptySlot('Cámara 1 — Acceso Principal')),
        label: existing?.cam1?.label || 'Cámara 1 — Acceso Principal',
        url: url1,
        rtspUrl: `rtsp://admin:GamaAdmin2027!@10.10.${params.numero}.11:554/media/video2`,
        usuario: 'admin',
        tipo: 'auto',
      },
      cam2: {
        ...(existing?.cam2 || createEmptySlot('Cámara 2 — Interior / Patio')),
        label: existing?.cam2?.label || 'Cámara 2 — Interior / Patio',
        url: url2,
        rtspUrl: `rtsp://admin:GamaAdmin2027!@10.10.${params.numero}.12:554/media/video2`,
        usuario: 'admin',
        tipo: 'auto',
      },
      notas: [
        `Subred MikroTik: 10.10.${params.numero}.0/24 (VPN 10.100.${params.numero}.1)`,
        params.mikrotikMac ? `MAC MikroTik: ${params.mikrotikMac}` : '',
        params.mikrotikWgPubKey ? `WG PubKey: ${params.mikrotikWgPubKey}` : '',
      ]
        .filter(Boolean)
        .join(' · '),
      updatedAt: now,
    }

    const filtered = loaded.settings.records.filter(
      (r) => r.id !== nextRec.id && (!ab || r.abonado.trim().toUpperCase() !== ab)
    )
    return await saveVideoVerificacionCloud({
      go2rtcBaseUrl: base,
      records: [nextRec, ...filtered],
    })
  } catch {
    return false
  }
}
