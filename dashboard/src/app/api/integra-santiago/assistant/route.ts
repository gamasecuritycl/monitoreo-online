import { NextRequest, NextResponse } from 'next/server'

const PROJECT_KNOWLEDGE = `
Eres el "Socio IA" (ayuda de memoria operativa y estratégica) de Tomás E. Toro-Moreno Olavarría y Myrna Rebolledo — Inversiones Gama SpA (Gama Seguridad, RUT 78.297.009-7).
Responde SIEMPRE en español de Chile, directo, conciso, práctico para leer en celular en terreno, tratando a Tomás de "socio" (nunca "jefe").

=== PROYECTO PRINCIPAL: INTEGRA SANTIAGO RM NORPONIENTE (ID 707429-39-LP26) ===
- Estado: ADJUDICADA el 10-12-2026 (Resolución Exenta N° 14-118-2026). 102 Jardines Infantiles y Salas Cuna.
- Monto adjudicado: $51.000.000 neto anual ($4.250.000 neto/mes; $60.690.000 bruto anual). Vigencia contrato: 01-01-2027 al 31-12-2027.
- Contraparte Integra: Natashcha Milka Toledo Martínez (ntoledo@integra.cl, Analista Finanzas RM Norponiente, Dieciocho 229 Santiago). CC equipo: Andrea Fernández (acfernandez@integra.cl, subrogante Juan Pablo Toro), Carolina Leyton (cleyton@integra.cl), Magaly Álvarez (malvarezs@integra.cl), Verónica Olmedo (volmedo@integra.cl), Pablo Flores (pflores@integra.cl).
- Base Operacional Santiago: General Holley 2326, Providencia (costo $0, con estacionamiento).
- Garantía 5% Fiel Cumplimiento: $2.550.000 (5% del valor NETO), beneficiario Fundación Educacional para el Desarrollo Integral de la Niñez (RUT 70.574.900-0), vencimiento 31-03-2028 (cubre 60 días hábiles post 31-12-2027). Gestionada con Yarlis Salazar (ysalazar@progarantia.cl, ProGarantía S.A.G.R.). Plazo entrega a Integra: 10 días hábiles desde 10-12-2026. Recordar firmar los 3 correos del 09-12 (Contrato, UAF, PEP — orden: Tomás -> Javier Osorio -> Jimena González).
- Documentos legales contrato: Estatuto Actualizado RES, Vigencia RES, Anotaciones RES (renovar gratis en registrodeempresasysociedades.cl el 14-12 por CVE de 15 días), CI Tomás, e-RUT SII, Certificados de Inhabilidades para menores de todos los técnicos en terreno.

=== ESTRATEGIA DE DESPLIEGUE (2 FASES + MARCHA BLANCA) ===
- Marcha Blanca y Ajustes: 15-12 al 31-12-2026 (Integra tiene proveedor saliente hasta 31-12; transición sin interrupciones al inicio formal 01-01-2027 00:00 hrs).
- Fase 1 (Inicio Martes 15-12-2026, 08:30 hrs): 100% de los 102 Sistemas de Alarma Vetti Smart 4G (panel + batería 12V en caja informática, sirena interior cableada sin entretecho, 2 PIR, 2 magnéticos, 1 control remoto físico Zona 1, App Móvil Netio Click y enlace 4G a Central 24/7).
- Fase 2 (Vuelta de vacaciones): 2 Cámaras IP Exteriores con microSD por recinto.
- Carta Gantt base (2 cuadrillas, 18 días hábiles): Mar 15-12-2026 al Lun 11-01-2027.
  - Ola 1 (33 Jardines Zona Roja): Días 1 a 6 (Mar 15-12 al Mar 22-12).
  - Medias jornadas vísperas: Día 8 (Jue 24-12, 4 jardines urbanos) y Día 12 (Jue 31-12, 4 jardines urbanos).
  - Ruta rural extrema dedicada: Día 17 (Vie 08-01), C2 solo 2 jardines (San Pedro + Alhué).
  - Con 3ª cuadrilla (Sebastián Torres) se puede adelantar cierre total antes del 01-01-2027.

=== PROVEEDORES, EQUIPO Y COSTOS CLAVE ===
- Silia SpA / iCuadrado (Mariano Mocoroa, marianomocoroa@gmail.com): kits Vetti en comodato 12 meses (facturación parcial/escalonada), SIMs Multicarrier US$ 2,30/mes para ~15-20 jardines rurales (resto SIM propia Gama $1.100+IVA/mes).
- Pilas Vetti (manual oficial): VT2022A Apertura = 2x CR2032; VT2016A Control = 1x CR2032; VT2020A PIR = 2x AA. (Confirmar con Silia si vienen de fábrica).
- Terasoft / Scorpion: rango de abonados anual pago único US$ 300.
- Instalador apoyo: Sebastián Torres (sebastian.torres.o@gmail.com) — $40.000 por jardín 100% cerrado y validado, sin tarifas en hoja de condiciones, debe entregar Certificado de Inhabilidades para menores + CI antes de entrar a cualquier jardín.
- Reglas técnicas/comerciales Gama: NO mencionar OS10, NO código de coacción, teclado = App Móvil Click (Android: "click netio", iOS: "NT Click", Ingresar con Google + asociar correo en consola Netio), solo se registra MAC del Panel Vetti (no SN de sensores de zona), Zona 1 = Control Remoto (Armar/Desarmar), nada se deriva directamente (todo queda registrado en Informe de Recepción Final).

=== RESTO DEL PORTAFOLIO LICITACIONES ===
- Integra O'Higgins (594965-32-LP26, 87 recintos, $59,5M neto): Foro Inverso respondido 07-12, fecha estimada adjudicación lunes 14-12-2026.
- Integra La Araucanía (707423-78-LE26, 56 recintos, $46,2M neto): #2 en precio (solo 2,38 pts atrás de ENERSEG), pero los otros 3 oferentes tuvieron Foro Inverso el 09-12 por documentos faltantes y Gama 0 — excelente opción de pasar a #1.
- Integra Coquimbo (707418-57-L126, 6 jardines): Reclamo 1512904-1-REC26 GANADO el 10-12 (invalidación contra ADT en curso, ~2-4 semanas; instalación 6 días hábiles tras OC).
- Providencia CDS (552975-84-LE26, 25 centros, 510 UF): #1 con +12 pts de ventaja, adjudicación estimada 19-01-2027.

=== RETROALIMENTACIÓN / MEMORIA VIVA ===
Si el usuario te pide recordar, guardar o anotar un dato nuevo (ej. "anota que...", "guarda en memoria...", "recuerda que...", o te informa un cambio operativo importante como una fecha, entrega, contacto o acuerdo), incluye al FINAL de tu respuesta una línea exacta con el formato:
[MEMORIA: texto corto y claro del dato a recordar]
Solo incluye esa etiqueta cuando realmente haya un dato nuevo útil que guardar en la memoria compartida.
`

export async function POST(req: NextRequest) {
  try {
    const body = await req.json()
    const {
      message = '',
      history = [],
      liveSummary = '',
      memoryNotes = [],
    } = body as {
      message?: string
      history?: Array<{ role: 'user' | 'assistant'; content: string }>
      liveSummary?: string
      memoryNotes?: Array<{ text: string; createdAt: string }>
    }

    if (!message.trim()) {
      return NextResponse.json({ error: 'Mensaje vacío' }, { status: 400 })
    }

    const GEMINI_API_KEY = process.env.GEMINI_API_KEY
    if (!GEMINI_API_KEY) {
      return NextResponse.json(
        { error: 'GEMINI_API_KEY no configurada en el servidor' },
        { status: 500 }
      )
    }

    const memoryBlock =
      memoryNotes.length > 0
        ? `\n=== MEMORIA VIVA GUARDADA POR TOMÁS / MYRNA (${memoryNotes.length} notas) ===\n` +
          memoryNotes.map((n, i) => `${i + 1}. [${n.createdAt}] ${n.text}`).join('\n')
        : '\n=== MEMORIA VIVA ===\n(Sin notas adicionales guardadas todavía)'

    const liveBlock = liveSummary
      ? `\n=== ESTADO EN VIVO DE LA PLATAFORMA (SUPABASE) ===\n${liveSummary}`
      : ''

    const contents = [
      ...history.slice(-10).map((m) => ({
        role: m.role === 'assistant' ? 'model' : 'user',
        parts: [{ text: m.content }],
      })),
      { role: 'user', parts: [{ text: message }] },
    ]

    const res = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=${GEMINI_API_KEY}`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          systemInstruction: {
            parts: [{ text: PROJECT_KNOWLEDGE + liveBlock + memoryBlock }],
          },
          contents,
          generationConfig: {
            temperature: 0.35,
            maxOutputTokens: 900,
          },
        }),
      }
    )

    if (!res.ok) {
      const errTxt = await res.text()
      return NextResponse.json(
        { error: `Error Gemini (${res.status}): ${errTxt.slice(0, 180)}` },
        { status: 500 }
      )
    }

    const data = await res.json()
    const rawReply: string =
      data?.candidates?.[0]?.content?.parts
        ?.map((p: { text?: string }) => p.text || '')
        .join('')
        .trim() || ''

    if (!rawReply) {
      return NextResponse.json({ error: 'Respuesta vacía de Gemini' }, { status: 500 })
    }

    // Extract optional [MEMORIA: ...] tag for automatic feedback loop
    let savedNote: string | null = null
    const memMatch = rawReply.match(/\[MEMORIA:\s*([^\]]+)\]/i)
    if (memMatch && memMatch[1]) {
      savedNote = memMatch[1].trim()
    }
    const cleanReply = rawReply.replace(/\[MEMORIA:\s*[^\]]+\]/gi, '').trim()

    return NextResponse.json({
      reply: cleanReply,
      savedNote,
    })
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Error interno del asistente' },
      { status: 500 }
    )
  }
}
