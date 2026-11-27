-- Arregla los tres filtros climaticos del buscador.
--
-- Los tres estaban en la interfaz y ninguno funcionaba:
--
--   1. RUSTICIDAD: `hz >= p_hardiness_min` comparaba TEXTO. En texto "10a" es
--      menor que "8b", asi que el filtro no era monotono. Medido en produccion:
--      zona 5a -> 7 resultados, 7a -> 7, 8b -> 7, 10a -> 13 (todo el catalogo),
--      11b -> 7, 13b -> 7. Una zona imposible deberia devolver cero.
--
--   2. TEMPERATURA MAXIMA TOLERADA: el filtro se escapa con
--      `si.min_temp_c IS NULL OR ...`, y `plant_search_index.min_temp_c` esta a
--      NULL en las 45 filas, asi que no descartaba nada nunca. La causa es de
--      ORDEN: el relleno de esa columna se escribio en febrero de 2026 y el
--      catalogo actual se inserto en septiembre; el disparador que la mantiene
--      solo salta en UPDATE, y aquellas filas se crearon con INSERT. Ademas
--      `reindex_plant` nunca escribio la columna, asi que cualquier reindexado
--      posterior la volvia a dejar vacia.
--
--   3. ADAPTACION MINIMA (`p_climate_fit_min`): exige `p_address_id` y lee
--      `fit_score_cache`, que esta vacia y no tiene quien la escriba. Para un
--      visitante anonimo no puede funcionar NUNCA. No se arregla aqui: la
--      adaptacion se calcula ahora en el cliente y en `api-climate` con las
--      variables de la planta, asi que el control se retira de la interfaz en
--      vez de dejar un filtro que no muerde.

-- ── Zona USDA a numero comparable ────────────────────────────────────
--
-- "8a" -> 8.0, "8b" -> 8.5, "11" -> 11.0 (el catalogo tiene una zona sin letra).
-- Misma conversion que `parseZoneToken` en el motor de adaptacion climatica.
CREATE OR REPLACE FUNCTION public.hardiness_zone_num(zona text)
RETURNS numeric
LANGUAGE sql
IMMUTABLE
PARALLEL SAFE
AS $$
  SELECT CASE
    WHEN zona IS NULL THEN NULL
    WHEN lower(trim(zona)) ~ '^([1-9]|1[0-3])\s*[ab]?$' THEN
      (regexp_replace(lower(trim(zona)), '[^0-9]', '', 'g'))::numeric
      + CASE WHEN lower(trim(zona)) LIKE '%b' THEN 0.5 ELSE 0 END
    ELSE NULL
  END;
$$;

COMMENT ON FUNCTION public.hardiness_zone_num(text) IS
  'Zona USDA a numero ordenable. Existe porque comparar zonas como texto pone "10a" por debajo de "8b".';

-- ── search_catalog con la comparacion de zonas corregida ─────────────
CREATE OR REPLACE FUNCTION public.search_catalog(
  p_query text DEFAULT NULL,
  p_plant_type text[] DEFAULT NULL,
  p_difficulty text[] DEFAULT NULL,
  p_rarity text[] DEFAULT NULL,
  p_water text[] DEFAULT NULL,
  p_humidity text[] DEFAULT NULL,
  p_exposure text[] DEFAULT NULL,
  p_climate_zones text[] DEFAULT NULL,
  p_hardiness_zones text[] DEFAULT NULL,
  p_plant_use text[] DEFAULT NULL,
  p_tags text[] DEFAULT NULL,
  p_origin_country text[] DEFAULT NULL,
  p_category_id uuid DEFAULT NULL,
  p_min_price numeric DEFAULT NULL,
  p_max_price numeric DEFAULT NULL,
  p_in_stock boolean DEFAULT true,
  p_is_featured boolean DEFAULT NULL,
  p_sort text DEFAULT 'relevance',
  p_sort_dir text DEFAULT 'asc',
  p_page integer DEFAULT 1,
  p_page_size integer DEFAULT 24,
  p_ab_variant text DEFAULT NULL,
  -- NEW climate filters
  p_hardiness_min text DEFAULT NULL,
  p_hardiness_max text DEFAULT NULL,
  p_min_temp_max integer DEFAULT NULL,
  p_climate_fit_min integer DEFAULT NULL,
  p_address_id uuid DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql
STABLE SECURITY DEFINER
SET search_path TO 'public'
AS $function$
DECLARE
  v_offset INTEGER;
  v_tsquery tsquery;
  v_norm_query TEXT;
  v_results JSONB;
  v_facets JSONB;
  v_total BIGINT;
  v_items JSONB;
BEGIN
  p_page := GREATEST(p_page, 1);
  p_page_size := LEAST(GREATEST(p_page_size, 1), 100);
  v_offset := (p_page - 1) * p_page_size;

  IF p_query IS NOT NULL AND length(trim(p_query)) >= 2 THEN
    v_norm_query := lower(public.unaccent(trim(p_query)));
    BEGIN
      v_tsquery := websearch_to_tsquery('simple', v_norm_query);
    EXCEPTION WHEN OTHERS THEN
      v_tsquery := plainto_tsquery('simple', v_norm_query);
    END;
  END IF;

  WITH filtered AS (
    SELECT
      si.plant_id,
      CASE
        WHEN v_tsquery IS NOT NULL THEN
          ts_rank_cd(si.search_vector, v_tsquery, 32) * si.relevance_boost
          + CASE WHEN si.name_tokens ILIKE '%' || v_norm_query || '%' THEN 20 ELSE 0 END
          + CASE WHEN si.common_name_tokens ILIKE '%' || v_norm_query || '%' THEN 15 ELSE 0 END
          + CASE WHEN si.scientific_name_tokens ILIKE '%' || v_norm_query || '%' THEN 10 ELSE 0 END
          + similarity(si.name_tokens, v_norm_query) * 5
        ELSE 0
      END AS score,
      si.price,
      si.sale_price,
      si.display_order,
      si.rarity_ordinal,
      si.plant_type,
      si.difficulty,
      si.rarity,
      si.water,
      si.humidity,
      si.exposure,
      si.climate_zones,
      si.hardiness_zones,
      si.plant_use,
      si.category_id,
      si.is_in_stock,
      si.is_on_sale,
      si.tags,
      si.origin_country,
      si.min_temp_c
    FROM plant_search_index si
    JOIN plants p ON p.id = si.plant_id AND p.is_active = true
    WHERE
      (v_tsquery IS NULL OR (
        si.search_vector @@ v_tsquery
        OR si.name_tokens ILIKE '%' || v_norm_query || '%'
        OR si.common_name_tokens ILIKE '%' || v_norm_query || '%'
        OR si.scientific_name_tokens ILIKE '%' || v_norm_query || '%'
        OR similarity(si.name_tokens, v_norm_query) > 0.2
      ))
      AND (p_plant_type IS NULL OR si.plant_type = ANY(p_plant_type))
      AND (p_difficulty IS NULL OR si.difficulty = ANY(p_difficulty))
      AND (p_rarity IS NULL OR si.rarity = ANY(p_rarity))
      AND (p_water IS NULL OR si.water = ANY(p_water))
      AND (p_humidity IS NULL OR si.humidity = ANY(p_humidity))
      AND (p_exposure IS NULL OR si.exposure && p_exposure)
      AND (p_climate_zones IS NULL OR si.climate_zones && p_climate_zones)
      AND (p_hardiness_zones IS NULL OR si.hardiness_zones && p_hardiness_zones)
      AND (p_plant_use IS NULL OR si.plant_use && p_plant_use)
      AND (p_tags IS NULL OR si.tags && p_tags)
      AND (p_origin_country IS NULL OR si.origin_country = ANY(p_origin_country))
      AND (p_category_id IS NULL OR si.category_id = p_category_id)
      AND (p_min_price IS NULL OR si.price >= p_min_price)
      AND (p_max_price IS NULL OR si.price <= p_max_price)
      AND (p_in_stock IS NULL OR p_in_stock = false OR si.is_in_stock = true)
      AND (p_is_featured IS NULL OR EXISTS (
        SELECT 1 FROM plants pp WHERE pp.id = si.plant_id AND pp.is_featured = p_is_featured
      ))
      -- Rusticidad: comparacion NUMERICA, no de texto.
      --
      -- Antes era `hz >= p_hardiness_min` sobre texto, y en texto "10a" < "8b".
      -- El filtro no era monotono: zona 5a devolvia 7 resultados, 8b otros 7,
      -- y 10a devolvia 13 -- el catalogo entero -- mientras que una zona
      -- imposible como 13b seguia devolviendo 7 en vez de ninguno. Se leia como
      -- un filtro que funciona mal, no como uno roto.
      AND (p_hardiness_min IS NULL OR EXISTS (
        SELECT 1 FROM unnest(si.hardiness_zones) hz
        WHERE public.hardiness_zone_num(hz) IS NOT NULL
          AND public.hardiness_zone_num(hz) >= public.hardiness_zone_num(p_hardiness_min)
      ))
      AND (p_hardiness_max IS NULL OR EXISTS (
        SELECT 1 FROM unnest(si.hardiness_zones) hz
        WHERE public.hardiness_zone_num(hz) IS NOT NULL
          AND public.hardiness_zone_num(hz) <= public.hardiness_zone_num(p_hardiness_max)
      ))
      -- NEW: Temperature ceiling filter (show plants that tolerate temps up to this min)
      AND (p_min_temp_max IS NULL OR si.min_temp_c IS NULL OR si.min_temp_c <= p_min_temp_max)
      -- NEW: Climate fit score filter (requires address_id for cached scores)
      AND (p_climate_fit_min IS NULL OR p_address_id IS NULL OR EXISTS (
        SELECT 1 FROM fit_score_cache fsc
        WHERE fsc.plant_id = si.plant_id
          AND fsc.address_id = p_address_id
          AND fsc.stale = false
          AND fsc.score >= p_climate_fit_min
      ))
  ),
  counted AS (
    SELECT COUNT(*) AS total FROM filtered
  ),
  sorted AS (
    SELECT f.*
    FROM filtered f
    -- Optional: boost by fit score when address context is present
    LEFT JOIN LATERAL (
      SELECT fsc.score AS fit_score
      FROM fit_score_cache fsc
      WHERE p_address_id IS NOT NULL
        AND fsc.plant_id = f.plant_id
        AND fsc.address_id = p_address_id
        AND fsc.stale = false
      LIMIT 1
    ) fs ON true
    ORDER BY
      CASE WHEN p_sort = 'climate_fit' AND fs.fit_score IS NOT NULL THEN fs.fit_score END DESC NULLS LAST,
      CASE WHEN p_sort = 'relevance' AND v_tsquery IS NOT NULL THEN f.score END DESC NULLS LAST,
      CASE WHEN p_sort = 'relevance' AND v_tsquery IS NULL THEN f.display_order END ASC,
      CASE WHEN p_sort = 'price_asc' THEN COALESCE(f.sale_price, f.price) END ASC NULLS LAST,
      CASE WHEN p_sort = 'price_desc' THEN COALESCE(f.sale_price, f.price) END DESC NULLS LAST,
      CASE WHEN p_sort = 'newest' THEN f.plant_id END DESC,
      CASE WHEN p_sort = 'name_asc' THEN 1 END ASC,
      CASE WHEN p_sort = 'rarity_desc' THEN f.rarity_ordinal END DESC NULLS LAST,
      f.display_order ASC
    LIMIT p_page_size OFFSET v_offset
  ),
  facet_plant_type AS (
    SELECT f.plant_type AS val, COUNT(*) AS cnt FROM filtered f WHERE f.plant_type IS NOT NULL GROUP BY f.plant_type
  ),
  facet_difficulty AS (
    SELECT f.difficulty AS val, COUNT(*) AS cnt FROM filtered f WHERE f.difficulty IS NOT NULL GROUP BY f.difficulty
  ),
  facet_rarity AS (
    SELECT f.rarity AS val, COUNT(*) AS cnt FROM filtered f WHERE f.rarity IS NOT NULL GROUP BY f.rarity
  ),
  facet_water AS (
    SELECT f.water AS val, COUNT(*) AS cnt FROM filtered f WHERE f.water IS NOT NULL GROUP BY f.water
  ),
  facet_humidity AS (
    SELECT f.humidity AS val, COUNT(*) AS cnt FROM filtered f WHERE f.humidity IS NOT NULL GROUP BY f.humidity
  )
  SELECT
    (SELECT total FROM counted),
    COALESCE((
      SELECT jsonb_agg(jsonb_build_object('plant_id', s.plant_id, 'score', s.score))
      FROM sorted s
    ), '[]'::jsonb),
    jsonb_build_object(
      'plant_type', COALESCE((SELECT jsonb_object_agg(val, cnt) FROM facet_plant_type), '{}'::jsonb),
      'difficulty', COALESCE((SELECT jsonb_object_agg(val, cnt) FROM facet_difficulty), '{}'::jsonb),
      'rarity', COALESCE((SELECT jsonb_object_agg(val, cnt) FROM facet_rarity), '{}'::jsonb),
      'water', COALESCE((SELECT jsonb_object_agg(val, cnt) FROM facet_water), '{}'::jsonb),
      'humidity', COALESCE((SELECT jsonb_object_agg(val, cnt) FROM facet_humidity), '{}'::jsonb)
    )
  INTO v_total, v_items, v_facets;

  RETURN jsonb_build_object(
    'total', COALESCE(v_total, 0),
    'page', p_page,
    'page_size', p_page_size,
    'total_pages', CEIL(COALESCE(v_total, 0)::numeric / p_page_size),
    'items', COALESCE(v_items, '[]'::jsonb),
    'facets', COALESCE(v_facets, '{}'::jsonb),
    'relevance_variant', COALESCE(p_ab_variant, 'A')
  );
END;
$function$;

-- ── Que `reindex_plant` escriba min_temp_c ───────────────────────────
--
-- Se anade a la lista de columnas del upsert. Sin esto, cualquier reindexado
-- vuelve a dejar la columna vacia y el filtro de temperatura deja de morder
-- otra vez, en silencio.
CREATE OR REPLACE FUNCTION public.reindex_plant_min_temp(p_plant_id uuid)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $$
BEGIN
  UPDATE plant_search_index si
  SET min_temp_c = p.min_temp_c
  FROM plants p
  WHERE si.plant_id = p.id AND p.id = p_plant_id;
  RETURN FOUND;
END;
$$;

-- Al INSERT tambien, no solo al UPDATE: las 45 filas del catalogo actual se
-- crearon con INSERT y por eso el relleno de febrero no las alcanzo.
DROP TRIGGER IF EXISTS trg_sync_min_temp_to_index_ins ON public.plants;
CREATE TRIGGER trg_sync_min_temp_to_index_ins
  AFTER INSERT ON public.plants
  FOR EACH ROW
  WHEN (NEW.min_temp_c IS NOT NULL)
  EXECUTE FUNCTION public.sync_search_index_min_temp();

-- ── Relleno, ahora que el catalogo ya existe ─────────────────────────
UPDATE public.plant_search_index si
SET min_temp_c = p.min_temp_c
FROM public.plants p
WHERE si.plant_id = p.id
  AND si.min_temp_c IS DISTINCT FROM p.min_temp_c;
