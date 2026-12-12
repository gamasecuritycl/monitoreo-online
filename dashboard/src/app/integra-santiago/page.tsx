import type { Metadata, Viewport } from 'next'
import IntegraSantiagoHub from '@/components/integra-santiago/IntegraSantiagoHub'

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  maximumScale: 1,
  themeColor: '#0f172a',
}

export const metadata: Metadata = {
  title: 'Integra Santiago (102 Jardines) — Actas Digitales, CRUD Silia y Despacho | Gama Seguridad',
  description:
    'Plataforma operacional de despliegue, Actas Digitales con firma en pantalla, inventario CRUD Silia y despacho jurisdiccional para 102 jardines Fundación Integra RM Norponiente.',
}

export default function IntegraSantiagoPage() {
  return <IntegraSantiagoHub />
}

