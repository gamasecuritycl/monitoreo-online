import type { Metadata, Viewport } from 'next'
import CdsProvidenciaHub from '@/components/cds-providencia/CdsProvidenciaHub'

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  maximumScale: 1,
  themeColor: '#0f172a',
}

export const metadata: Metadata = {
  title: 'CDS Providencia (25 Establecimientos) — Enlace RISCO 4G, Tabla B UF y Actas | Gama Seguridad',
  description:
    'Plataforma operacional Licitación ID 552975-84-LE26 Corporación de Desarrollo Social de Providencia: 25 establecimientos, zonas preexistentes RISCO, enlace 4G, expedientes Scorpion y cotizador Tabla B en UF.',
}

export default function CdsProvidenciaPage() {
  return <CdsProvidenciaHub />
}
