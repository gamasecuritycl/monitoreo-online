import { supabase } from '@/lib/supabase'

const SILIA_TABLE = 'integra_santiago_silia'
const VIDEO_CLOUD_ID = '__VIDEO_VERIFICACION_CAMERAS__'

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
