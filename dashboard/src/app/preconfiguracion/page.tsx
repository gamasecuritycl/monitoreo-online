import type { Metadata, Viewport } from 'next'
import PreconfiguracionHub from '@/components/preconfiguracion/PreconfiguracionHub'

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  maximumScale: 1,
  themeColor: '#020617',
}

export const metadata: Metadata = {
  title: 'Gestor de Preconfiguración MikroTik & Cámaras | Gama Seguridad',
  description:
    'Panel de taller para preconfigurar en masa los 102 kits MikroTik hAP lite + Cámaras Uniview Plug & Play con scripts automáticos, llaves WireGuard y etiquetas imprimibles.',
}

export default function PreconfiguracionPage() {
  return <PreconfiguracionHub />
}
