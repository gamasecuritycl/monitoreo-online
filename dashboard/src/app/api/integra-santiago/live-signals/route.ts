import { NextRequest, NextResponse } from 'next/server'

export const dynamic = 'force-dynamic'

const FORBIDDEN_ACCOUNTS = new Set([
  'CLIENTES',
  'CODIGOS',
  'ZONAS',
  'ORDENES_TRABAJO',
  'ORDEN_EDITOR_REMOTO',
  'AUDITORIA_EDITOR_REMOTO',
])

export async function GET(req: NextRequest) {
  const rawCuenta = (req.nextUrl.searchParams.get('cuenta') || '').trim().toUpperCase()
  if (!rawCuenta || !/^[A-Z0-9_-]{2,12}$/.test(rawCuenta)) {
    return NextResponse.json({ ok: false, error: 'N° de abonado inválido' }, { status: 400 })
  }
  if (rawCuenta.startsWith('__') || rawCuenta.startsWith('CONFIG') || FORBIDDEN_ACCOUNTS.has(rawCuenta)) {
    return NextResponse.json({ ok: false, error: 'Cuenta reservada' }, { status: 403 })
  }

  const supabaseUrl =
    process.env.NEXT_PUBLIC_SUPABASE_URL ||
    process.env.SUPABASE_URL ||
    'https://onxwyrwmpjxtwlmjrosr.supabase.co'
  const supabaseKey =
    process.env.SUPABASE_SERVICE_ROLE_KEY ||
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ||
    'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6Im9ueHd5cndtcGp4dHdsbWpyb3NyIiwicm9sZSI6InNlcnZpY2Vfcm9sZSIsImlhdCI6MTc4Mjg1NTE0NCwiZXhwIjoyMDk4NDMxMTQ0fQ.mCg5_fItAU1LxAfvN2ZhETB6NfxO1U_ODZ1QwUICA1Q'

  const headers = {
    apikey: supabaseKey,
    Authorization: `Bearer ${supabaseKey}`,
  }

  try {
    const [evRes, hbRes] = await Promise.all([
      fetch(
        `${supabaseUrl}/rest/v1/eventos_monitoreo?select=id,fecha_hora,cuenta,evento,nombre_abonado,zona,usuario&cuenta=ilike.${encodeURIComponent(
          rawCuenta
        )}&order=fecha_hora.desc,id.desc&limit=25`,
        { headers, cache: 'no-store' }
      ),
      fetch(
        `${supabaseUrl}/rest/v1/eventos_monitoreo?select=fecha_hora,nombre_abonado&cuenta=eq.__SINCRONIZADOR__&order=fecha_hora.desc&limit=1`,
        { headers, cache: 'no-store' }
      ),
    ])

    const events = evRes.ok ? await evRes.json() : []
    const hbRows = hbRes.ok ? await hbRes.json() : []
    const lastHeartbeat: string | null = hbRows?.[0]?.fecha_hora || null

    let centralOnline = false
    if (lastHeartbeat) {
      const diffMs = Date.now() - new Date(lastHeartbeat).getTime()
      centralOnline = diffMs >= -60000 && diffMs < 6 * 60 * 1000
    }

    return NextResponse.json(
      {
        ok: true,
        cuenta: rawCuenta,
        centralOnline,
        lastHeartbeat,
        events: Array.isArray(events) ? events : [],
      },
      { headers: { 'Cache-Control': 'no-store' } }
    )
  } catch (err) {
    return NextResponse.json(
      { ok: false, error: err instanceof Error ? err.message : 'Error consultando señales' },
      { status: 500 }
    )
  }
}

