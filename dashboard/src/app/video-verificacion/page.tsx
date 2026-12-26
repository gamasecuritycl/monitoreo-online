import type { Metadata, Viewport } from 'next'
import VideoVerificacionHub from '@/components/video-verificacion/VideoVerificacionHub'

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  maximumScale: 1,
  themeColor: '#020617',
}

export const metadata: Metadata = {
  title: 'Video Verificación 24/7 por Abonado | Gama Seguridad',
  description:
    'Consola rápida de Video Verificación 24/7 para Central de Monitoreo Gama Seguridad: busca por número de abonado y visualiza las 2 cámaras en vivo.',
}

export default function VideoVerificacionPage() {
  return <VideoVerificacionHub />
}
