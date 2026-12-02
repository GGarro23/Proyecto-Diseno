ALTER TABLE recomendacion ADD COLUMN IF NOT EXISTS origen VARCHAR(6) NOT NULL DEFAULT 'REGLAS';
ALTER TABLE recomendacion ADD COLUMN IF NOT EXISTS prioridad VARCHAR(5);
ALTER TABLE recomendacion ADD COLUMN IF NOT EXISTS cantidad_sugerida INTEGER;
ALTER TABLE recomendacion ADD COLUMN IF NOT EXISTS consultas_agente TEXT;

UPDATE recomendacion
SET prioridad = CASE
  WHEN tipo = 'REABASTECIMIENTO' AND motivo ILIKE '%agotado%' THEN 'ALTA'
  ELSE 'MEDIA'
END
WHERE prioridad IS NULL;

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'ck_recomendacion_origen') THEN
    ALTER TABLE recomendacion ADD CONSTRAINT ck_recomendacion_origen CHECK (origen IN ('IA', 'REGLAS'));
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'ck_recomendacion_prioridad') THEN
    ALTER TABLE recomendacion ADD CONSTRAINT ck_recomendacion_prioridad
      CHECK (prioridad IS NULL OR prioridad IN ('ALTA', 'MEDIA', 'BAJA'));
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'ck_recomendacion_cantidad') THEN
    ALTER TABLE recomendacion ADD CONSTRAINT ck_recomendacion_cantidad CHECK (
      cantidad_sugerida IS NULL OR (tipo = 'REABASTECIMIENTO' AND cantidad_sugerida BETWEEN 1 AND 500)
    );
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'ck_recomendacion_motivo_largo') THEN
    IF EXISTS (SELECT 1 FROM recomendacion WHERE char_length(motivo) > 400) THEN
      RAISE NOTICE 'No se creó ck_recomendacion_motivo_largo: hay motivos de más de 400 caracteres.';
    ELSE
      ALTER TABLE recomendacion ADD CONSTRAINT ck_recomendacion_motivo_largo CHECK (char_length(motivo) <= 400);
    END IF;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'ck_recomendacion_consultas') THEN
    ALTER TABLE recomendacion ADD CONSTRAINT ck_recomendacion_consultas
      CHECK (consultas_agente IS NULL OR char_length(consultas_agente) <= 300);
  END IF;
END;
$$;

CREATE INDEX IF NOT EXISTS idx_detalle_pedido_producto ON detalle_pedido (id_producto);
