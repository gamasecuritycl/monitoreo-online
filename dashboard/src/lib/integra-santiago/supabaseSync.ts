import { supabase } from '@/lib/supabase'
import { INITIAL_INTEGRA_GARDENS } from './gardensData'
import type { IntegraGarden, PreconfiguredKit, ShoppingExpenseItem, SiliaInventoryItem } from './types'

const GARDENS_TABLE = 'integra_santiago_gardens'
const SILIA_TABLE = 'integra_santiago_silia'
const SHOPPING_CLOUD_ID = '__ADMIN_COMPRAS_GASTOS__'
const AI_MEMORY_CLOUD_ID = '__ADMIN_IA_MEMORIA__'
const KITS_CLOUD_ID = '__ADMIN_PRECONFIGURED_KITS__'

export interface AiMemoryNote {
  id: string
  text: string
  createdAt: string
}

export interface CloudSyncResult {
  online: boolean
  gardens: IntegraGarden[]
  siliaItems: SiliaInventoryItem[]
  shoppingItems?: ShoppingExpenseItem[]
  aiMemory?: AiMemoryNote[]
  preconfiguredKits?: PreconfiguredKit[]
  error?: string
}

export async function loadCloudIntegraState(): Promise<CloudSyncResult> {
  try {
    const [gardensRes, siliaRes] = await Promise.all([
      supabase.from(GARDENS_TABLE).select('id, numero, data, updated_at').order('numero', { ascending: true }),
      supabase.from(SILIA_TABLE).select('id, data, updated_at').order('updated_at', { ascending: false }),
    ])

    if (gardensRes.error) {
      return {
        online: false,
        gardens: INITIAL_INTEGRA_GARDENS,
        siliaItems: [],
        error: gardensRes.error.message,
      }
    }

    let gardens: IntegraGarden[] = []
    if (!gardensRes.data || gardensRes.data.length === 0) {
      // Seed initial 102 gardens on first cloud run
      const seedRows = INITIAL_INTEGRA_GARDENS.map((g) => ({
        id: g.id,
        numero: g.numero,
        data: g,
        updated_at: new Date().toISOString(),
      }))
      const { error: seedErr } = await supabase.from(GARDENS_TABLE).upsert(seedRows, { onConflict: 'id' })
      if (seedErr) {
        return {
          online: false,
          gardens: INITIAL_INTEGRA_GARDENS,
          siliaItems: [],
          error: seedErr.message,
        }
      }
      gardens = INITIAL_INTEGRA_GARDENS
    } else {
      const byId = new Map<string, IntegraGarden>()
      for (const row of gardensRes.data) {
        if (row?.data) byId.set(row.id, row.data as IntegraGarden)
      }
      // Merge with INITIAL_INTEGRA_GARDENS to ensure all 102 exist and have latest schema fields
      gardens = INITIAL_INTEGRA_GARDENS.map((base) => {
        const cloud = byId.get(base.id)
        if (!cloud) return base
        const isPending = cloud.estado === 'pendiente'
        return {
          ...base,
          ...cloud,
          // Keep pending gardens synced with official updated schedule (Juan Pablo Toro 23-12)
          prioridad: isPending ? base.prioridad : cloud.prioridad,
          cuadrillaAsignada: isPending ? base.cuadrillaAsignada : cloud.cuadrillaAsignada,
          centroGestor: cloud.centroGestor || base.centroGestor || '',
          planCuadranteFono: cloud.planCuadranteFono || '',
        }
      })
    }

    const rawSiliaRows = !siliaRes.error && Array.isArray(siliaRes.data) ? siliaRes.data : []
    const shoppingRow = rawSiliaRows.find((r) => r.id === SHOPPING_CLOUD_ID)
    const shoppingItems: ShoppingExpenseItem[] | undefined =
      shoppingRow?.data && Array.isArray((shoppingRow.data as { items?: ShoppingExpenseItem[] }).items)
        ? (shoppingRow.data as { items: ShoppingExpenseItem[] }).items
        : undefined
    const aiMemoryRow = rawSiliaRows.find((r) => r.id === AI_MEMORY_CLOUD_ID)
    const aiMemory: AiMemoryNote[] | undefined =
      aiMemoryRow?.data && Array.isArray((aiMemoryRow.data as { notes?: AiMemoryNote[] }).notes)
        ? (aiMemoryRow.data as { notes: AiMemoryNote[] }).notes
        : undefined
    const kitsRow = rawSiliaRows.find((r) => r.id === KITS_CLOUD_ID)
    const preconfiguredKits: PreconfiguredKit[] | undefined =
      kitsRow?.data && Array.isArray((kitsRow.data as { kits?: PreconfiguredKit[] }).kits)
        ? (kitsRow.data as { kits: PreconfiguredKit[] }).kits
        : undefined
    const siliaItems: SiliaInventoryItem[] = rawSiliaRows
      .filter(
        (r) =>
          !String(r.id || '').startsWith('__') &&
          r.id !== SHOPPING_CLOUD_ID &&
          r.id !== AI_MEMORY_CLOUD_ID &&
          r.id !== KITS_CLOUD_ID
      )
      .map((r) => r.data as SiliaInventoryItem)
      .filter(Boolean)

    return { online: true, gardens, siliaItems, shoppingItems, aiMemory, preconfiguredKits }
  } catch (err) {
    return {
      online: false,
      gardens: INITIAL_INTEGRA_GARDENS,
      siliaItems: [],
      error: err instanceof Error ? err.message : 'Error de red',
    }
  }
}

export async function saveCloudGarden(garden: IntegraGarden): Promise<boolean> {
  try {
    const { error } = await supabase.from(GARDENS_TABLE).upsert(
      {
        id: garden.id,
        numero: garden.numero,
        data: garden,
        updated_at: new Date().toISOString(),
      },
      { onConflict: 'id' }
    )
    return !error
  } catch {
    return false
  }
}

export async function saveCloudSiliaItem(item: SiliaInventoryItem): Promise<boolean> {
  try {
    const { error } = await supabase.from(SILIA_TABLE).upsert(
      {
        id: item.id,
        data: item,
        updated_at: new Date().toISOString(),
      },
      { onConflict: 'id' }
    )
    return !error
  } catch {
    return false
  }
}

export async function deleteCloudSiliaItem(id: string): Promise<boolean> {
  try {
    const { error } = await supabase.from(SILIA_TABLE).delete().eq('id', id)
    return !error
  } catch {
    return false
  }
}

export async function saveCloudShoppingList(items: ShoppingExpenseItem[]): Promise<boolean> {
  try {
    const { error } = await supabase.from(SILIA_TABLE).upsert(
      {
        id: SHOPPING_CLOUD_ID,
        data: { items },
        updated_at: new Date().toISOString(),
      },
      { onConflict: 'id' }
    )
    return !error
  } catch {
    return false
  }
}

export async function saveCloudAiMemory(notes: AiMemoryNote[]): Promise<boolean> {
  try {
    const { error } = await supabase.from(SILIA_TABLE).upsert(
      {
        id: AI_MEMORY_CLOUD_ID,
        data: { notes },
        updated_at: new Date().toISOString(),
      },
      { onConflict: 'id' }
    )
    return !error
  } catch {
    return false
  }
}

export async function saveCloudPreconfiguredKits(kits: PreconfiguredKit[]): Promise<boolean> {
  try {
    const { error } = await supabase.from(SILIA_TABLE).upsert(
      {
        id: KITS_CLOUD_ID,
        data: { kits },
        updated_at: new Date().toISOString(),
      },
      { onConflict: 'id' }
    )
    return !error
  } catch {
    return false
  }
}

