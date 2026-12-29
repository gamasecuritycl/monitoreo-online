import { supabase } from '@/lib/supabase'

const SILIA_TABLE = 'integra_santiago_silia'
const VIDEO_CLOUD_ID = '__VIDEO_VERIFICACION_CAMERAS__'
const PRECONFIG_CLOUD_ID = '__MIKROTIK_PRECONFIG_MANAGER__'
export const DEFAULT_GAMA_VIDEO_SERVER = 'https://137-184-214-22.sslip.io'
export const GAMA_DO_SERVER_IP = '137.184.214.22'
export const GAMA_DO_WG_PUBKEY = 'YKaaDFfITCrDr9RGnr/AqHQszb93l8OHcwF8XNO1qRI='

export type PreconfigStage = 'pendiente' | 'router_programado' | 'despachado' | 'en_linea'

export interface GardenPreconfigEntry {
  gardenId: string
  numero: number
  abonado: string
  stage: PreconfigStage
  mikrotikMac: string
  mikrotikSerial: string
  mikrotikWgPubKey: string
  cam1Serial: string
  cam2Serial: string
  responsable: string
  notasTaller: string
  updatedAt: string
}

export interface PreconfigCloudData {
  entries: Record<string, GardenPreconfigEntry>
}

export function normalizeAbonadoSlug(abonado: string, numero: number): string {
  const clean = (abonado || '')
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9_-]/g, '')
  return clean || `jardin${numero}`
}

export function buildMikrotikRouterScript(params: {
  numero: number
  abonado: string
}): string {
  const n = params.numero
  const abUpper = (params.abonado || 'SN').trim().toUpperCase().replace(/[^A-Z0-9_-]/g, '') || 'SN'
  return [
    `/system identity set name="JARDIN-${n}-${abUpper}"`,
    `/interface wireless disable [find]`,
    `/interface wireguard add name=wg-gama listen-port=51820`,
    `/ip address add address=10.100.${n}.1/16 interface=wg-gama`,
    `/interface wireguard peers add interface=wg-gama public-key="${GAMA_DO_WG_PUBKEY}" endpoint-address=${GAMA_DO_SERVER_IP} endpoint-port=51820 allowed-address=10.100.0.0/16 persistent-keepalive=25s`,
    `/interface list member add list=LAN interface=wg-gama`,
    `/ip address set [find interface=bridge] address=10.10.${n}.1/24 network=10.10.${n}.0`,
    `/ip pool set default-dhcp ranges=10.10.${n}.11-10.10.${n}.12`,
    `/ip dhcp-server network set [find] address=10.10.${n}.0/24 gateway=10.10.${n}.1 dns-server=8.8.8.8,1.1.1.1`,
    `/interface wireguard print`,
  ].join('\n')
}

export function buildDigitalOceanServerScript(params: {
  numero: number
  nombre: string
  abonado: string
  wgPubKey: string
}): string {
  const n = params.numero
  const abClean = normalizeAbonadoSlug(params.abonado, n)
  const wgPub = (params.wgPubKey || '').trim() || '<PEGAR_PUBLIC_KEY_DEL_MIKROTIK>'
  const safeName = (params.nombre || `Jardin ${n}`).replace(/['"]/g, '')
  return [
    `# Agregar Jardín #${n} (${safeName} · ${abClean.toUpperCase()}) en DigitalOcean ${GAMA_DO_SERVER_IP}`,
    `cat << 'EOF' >> /etc/wireguard/wg0.conf`,
    ``,
    `# Jardin ${n} - ${safeName} (${abClean.toUpperCase()})`,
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
}

export async function loadPreconfigManagerCloud(): Promise<{
  online: boolean
  entries: Record<string, GardenPreconfigEntry>
  error?: string
}> {
  try {
    const { data, error } = await supabase
      .from(SILIA_TABLE)
      .select('id, data')
      .eq('id', PRECONFIG_CLOUD_ID)
      .maybeSingle()

    if (error) {
      return { online: false, entries: {}, error: error.message }
    }
    const payload = (data?.data || {}) as Partial<PreconfigCloudData>
    return {
      online: true,
      entries: payload.entries && typeof payload.entries === 'object' ? payload.entries : {},
    }
  } catch (err) {
    return {
      online: false,
      entries: {},
      error: err instanceof Error ? err.message : 'Error de red',
    }
  }
}

export async function savePreconfigManagerCloud(
  entries: Record<string, GardenPreconfigEntry>
): Promise<boolean> {
  try {
    const { error } = await supabase.from(SILIA_TABLE).upsert(
      {
        id: PRECONFIG_CLOUD_ID,
        data: { entries },
        updated_at: new Date().toISOString(),
      },
      { onConflict: 'id' }
    )
    return !error
  } catch {
    return false
  }
}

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
        rtspUrl: `rtsp://admin:123456@10.10.${params.numero}.11:554/media/video2`,
        usuario: 'admin',
        clave: existing?.cam1?.clave || '123456',
        tipo: 'auto',
      },
      cam2: {
        ...(existing?.cam2 || createEmptySlot('Cámara 2 — Interior / Patio')),
        label: existing?.cam2?.label || 'Cámara 2 — Interior / Patio',
        url: url2,
        rtspUrl: `rtsp://admin:123456@10.10.${params.numero}.12:554/media/video2`,
        usuario: 'admin',
        clave: existing?.cam2?.clave || '123456',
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
