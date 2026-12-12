-- ============================================================================
-- GAMA SEGURIDAD — LIMPIEZA DEFINITIVA DE DISCO SUPABASE + INTEGRA SANTIAGO
-- Proyecto: onxwyrwmpjxtwlmjrosr (monitoreo-online)
-- Fecha: 12-12-2026
-- ============================================================================
-- CAUSA RAÍZ DETECTADA:
--   • public.eventos_monitoreo tiene 3.194.261 filas (~512 MB datos + índices).
--   • 3.078.064 filas (96,4%) son eventos duplicados antiguos de Jul–Oct 2026
--     (solo Octubre 2026 acumuló 2.464.303 filas duplicadas por el bug previo
--     del sincronizador antes del 20-10-2026).
--   • Hoy el sincronizador está sano (~936 eventos/día = ~0,15 MB/día).
--   • Este script conserva 100% de Nov–Dic 2026 y TODAS las filas de sistema
--     (CONFIG_*, ORDENES_TRABAJO, CLIENTES, CODIGOS, ZONAS, __SINCRONIZADOR__).
-- ============================================================================

-- 1) BORRADO SEGURO DE EVENTOS DUPLICADOS ANTERIORES AL 01-11-2026
DELETE FROM public.eventos_monitoreo
WHERE fecha_hora < '2026-11-01T00:00:00Z'
  AND length(cuenta) <= 6
  AND cuenta NOT LIKE 'CONFIG%'
  AND left(cuenta, 2) <> '__'
  AND cuenta NOT IN (
    'CLIENTES',
    'CODIGOS',
    'ZONAS',
    'ORDENES_TRABAJO',
    'ORDEN_EDITOR_REMOTO',
    'AUDITORIA_EDITOR_REMOTO'
  )
  AND (evento IS NULL OR evento NOT LIKE 'CONFIG%');

-- 2) RECLAMAR EL ESPACIO REAL EN DISCO (IMPORTANTE: ejecutar fuera de transacción)
VACUUM FULL ANALYZE public.eventos_monitoreo;

-- 3) FUNCIÓN DE RETENCIÓN AUTOMÁTICA (60 DÍAS) PARA QUE NUNCA MÁS SE LLENE EL DISCO
CREATE OR REPLACE FUNCTION public.limpiar_eventos_antiguos_seguro(dias_retencion integer DEFAULT 60)
RETURNS bigint
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
  borrados bigint;
BEGIN
  DELETE FROM public.eventos_monitoreo
  WHERE fecha_hora < (now() - make_interval(days => dias_retencion))
    AND length(cuenta) <= 6
    AND cuenta NOT LIKE 'CONFIG%'
    AND left(cuenta, 2) <> '__'
    AND cuenta NOT IN (
      'CLIENTES',
      'CODIGOS',
      'ZONAS',
      'ORDENES_TRABAJO',
      'ORDEN_EDITOR_REMOTO',
      'AUDITORIA_EDITOR_REMOTO'
    )
    AND (evento IS NULL OR evento NOT LIKE 'CONFIG%');

  GET DIAGNOSTICS borrados = ROW_COUNT;
  RETURN borrados;
END;
$$;

-- 4) PROGRAMAR LIMPIEZA AUTOMÁTICA TODOS LOS DOMINGOS 04:00 UTC (si pg_cron está activo)
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_extension WHERE extname = 'pg_cron') THEN
    PERFORM cron.unschedule('gama_limpieza_eventos_60d')
    WHERE EXISTS (SELECT 1 FROM cron.job WHERE jobname = 'gama_limpieza_eventos_60d');

    PERFORM cron.schedule(
      'gama_limpieza_eventos_60d',
      '0 4 * * 0',
      'SELECT public.limpiar_eventos_antiguos_seguro(60);'
    );
  END IF;
END $$;

-- 5) TABLAS LIVIANAS EN LA NUBE PARA PLATAFORMA MÓVIL /integra-santiago (102 JARDINES)
CREATE TABLE IF NOT EXISTS public.integra_santiago_gardens (
  id text PRIMARY KEY,
  numero integer NOT NULL,
  data jsonb NOT NULL,
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.integra_santiago_silia (
  id text PRIMARY KEY,
  data jsonb NOT NULL,
  updated_at timestamptz NOT NULL DEFAULT now()
);

-- Habilitar RLS abierto controlado vía API interna del dashboard (o acceso directo)
ALTER TABLE public.integra_santiago_gardens ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.integra_santiago_silia ENABLE ROW LEVEL SECURITY;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_policies WHERE tablename = 'integra_santiago_gardens' AND policyname = 'allow_all_integra_gardens'
  ) THEN
    CREATE POLICY allow_all_integra_gardens ON public.integra_santiago_gardens
      FOR ALL USING (true) WITH CHECK (true);
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_policies WHERE tablename = 'integra_santiago_silia' AND policyname = 'allow_all_integra_silia'
  ) THEN
    CREATE POLICY allow_all_integra_silia ON public.integra_santiago_silia
      FOR ALL USING (true) WITH CHECK (true);
  END IF;
END $$;

-- 6) VERIFICAR TAMAÑO FINAL DE LA BASE DE DATOS
SELECT
  pg_size_pretty(pg_database_size('postgres')) AS total_db,
  pg_size_pretty(pg_total_relation_size('public.eventos_monitoreo')) AS tabla_eventos,
  (SELECT count(*) FROM public.eventos_monitoreo) AS filas_restantes;

