import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useLocationPreference } from "@/hooks/shared";
import {
  computeClimateFit,
  type ClimateFitResult,
  type LocationClimate,
  type PlantClimateInput,
} from "@/utils/climateFitEngine";

/**
 * Adaptacion climatica de una planta a la ubicacion del visitante.
 *
 * QUE HACIA ANTES, Y POR QUE NO FUNCIONABA
 * ----------------------------------------
 * Este hook no calculaba nada: leia una puntuacion ya hecha de tres tablas
 * (`species_climate_thresholds`, `fit_score_cache`, `fit_score_agg`), vacias las
 * tres en produccion, y remataba con `score = fitRow?.score ?? agg?.avg_score ?? 0`.
 * Resultado: la ficha de CUALQUIER planta mostraba 0,0 sobre 10 y el texto
 * "Adaptacion dificil, no recomendado sin proteccion".
 *
 * Encima se le pasaba `plant.id`, que en `usePlant` es el SLUG (`id: row.slug`,
 * `uuid: row.id`), a consultas que filtran por una columna UUID. PostgREST
 * respondia `400 22P02 invalid input syntax for type uuid: "butia-yatay"`, pero
 * el codigo solo desestructuraba `data` y nunca miraba `error`: un fallo de
 * tipos quedaba indistinguible de "no hay datos".
 *
 * QUE HACE AHORA
 * --------------
 * Lee las variables climaticas que la planta YA tiene en `plants` -- min_temp_c,
 * hardiness_zones, climate_zones, exposure, water, humidity, rellenas en 41-44
 * de las 45 plantas activas -- y las cruza con el clima del codigo postal del
 * visitante en `computeClimateFit`, que es deterministico y no necesita red ni
 * credenciales.
 *
 * `species_climate_thresholds` se sigue consultando, pero solo como AFINADO: si
 * un dia un administrador rellena umbrales revisados para una especie, mandan
 * sobre lo derivado. Que este vacia ya no impide contestar.
 *
 * `fit_score_cache` y `fit_score_agg` se han dejado de consultar: son el agregado
 * de puntuaciones de otros usuarios y no hay nada en el sistema que las escriba,
 * asi que eran dos viajes de ida y vuelta para recibir siempre null -- y, peor,
 * la "confianza" que se mostraba al visitante salia de su `sample_count`, es
 * decir, era siempre "baja" por un recuento de cero. La confianza ahora se mide
 * por cobertura de datos reales de la planta, que es algo que si existe.
 */

// ── Estado ───────────────────────────────────────────────────────────

export type ClimateFitStatus =
  /** El visitante no ha dado ubicacion: no hay nada que comparar */
  | "no_location"
  /** Hay ubicacion, pero la especie no tiene datos suficientes para un veredicto */
  | "insufficient_data"
  /**
   * El visitante SI ha dado ubicacion, pero su codigo postal cae fuera de los
   * paises que la tabla sabe situar. Es distinto de "no hay ubicacion" y muy
   * distinto de "esta especie no tiene datos": el hueco es nuestro, no suyo ni
   * de la planta, y el mensaje tiene que decirlo.
   */
  | "unknown_location"
  /** La consulta a la base fallo: NO es lo mismo que "no hay datos" */
  | "error"
  | "ready";

export interface ClimateFitState {
  status: ClimateFitStatus;
  result: ClimateFitResult | null;
  /** Etiqueta de la zona del visitante, para que vea sobre que se le contesta */
  regionLabel: string | null;
  /** De donde salio la ubicacion: condiciona cuanto fiarse */
  locationSource: string | null;
  /** Umbrales revisados a mano que han prevalecido, si habia */
  curatedThresholds: boolean;
  /**
   * Quien hizo el calculo. Es el mismo motor en los dos lados (copia con prueba
   * de paridad), asi que el resultado no cambia; se expone para poder
   * diagnosticar sin abrir la pestana de red.
   */
  computedBy: "server" | "local";
}

/** Version del contrato que publica la funcion edge. */
const ENGINE_VERSION = "climate-fit/2";

/** Si la funcion tarda mas que esto, se calcula en local y no se espera mas. */
const EDGE_TIMEOUT_MS = 4000;

interface EdgeFitResponse {
  engine?: string;
  result?: ClimateFitResult | null;
  reason?: string | null;
  curated_thresholds?: boolean;
  location?: { label?: string | null } | null;
}

/**
 * Llama a `api-climate/fit`. Devuelve null ante CUALQUIER problema -- red,
 * tiempo agotado, error del servidor, o una version del contrato distinta de la
 * esperada -- para que quien llama caiga al calculo local.
 *
 * Lo de la version no es ceremonia: la version desplegada hoy devuelve un 63
 * constante bajo otra forma. Si el cliente aceptara cualquier respuesta,
 * conectar la funcion seria volver al numero inventado.
 */
async function fetchFromEdge(
  plantUuid: string,
  postalCode: string
): Promise<EdgeFitResponse | null> {
  const baseUrl = import.meta.env.VITE_SUPABASE_URL;
  const key = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY;
  if (!baseUrl || !key) return null;

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), EDGE_TIMEOUT_MS);

  try {
    const url =
      `${baseUrl}/functions/v1/api-climate/fit` +
      `?speciesId=${encodeURIComponent(plantUuid)}` +
      `&postalCode=${encodeURIComponent(postalCode)}`;

    const res = await fetch(url, {
      headers: { apikey: key, Authorization: `Bearer ${key}` },
      signal: controller.signal,
    });

    if (!res.ok) {
      console.warn(`[useClimateFit] api-climate respondio ${res.status}; se calcula en local`);
      return null;
    }

    const body = (await res.json()) as EdgeFitResponse;
    if (body.engine !== ENGINE_VERSION) {
      console.warn(
        `[useClimateFit] api-climate publica "${body.engine ?? "sin version"}" y se esperaba "${ENGINE_VERSION}". ` +
          `Probablemente la funcion no esta desplegada todavia: se calcula en local.`
      );
      return null;
    }

    return body;
  } catch (err) {
    if ((err as Error)?.name !== "AbortError") {
      console.warn("[useClimateFit] no se pudo llamar a api-climate; se calcula en local", err);
    }
    return null;
  } finally {
    clearTimeout(timer);
  }
}

/** Columnas climaticas de `plants`. Select explicito: la ficha no necesita el resto. */
const CLIMATE_COLUMNS =
  "id,min_temp_c,hardiness_zones,climate_zones,exposure,water,humidity";

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

interface PlantClimateRow {
  id: string;
  min_temp_c: number | null;
  hardiness_zones: string[] | null;
  climate_zones: string[] | null;
  exposure: string[] | null;
  water: string | null;
  humidity: string | null;
}

function toEngineInput(row: PlantClimateRow): PlantClimateInput {
  return {
    minTempC: row.min_temp_c,
    hardinessZones: row.hardiness_zones ?? [],
    climateZones: row.climate_zones ?? [],
    exposure: row.exposure ?? [],
    water: row.water,
    humidity: row.humidity,
  };
}

// ── Hook ─────────────────────────────────────────────────────────────

/**
 * @param plantUuid `plants.id` (UUID). NO el slug: el nombre del parametro es
 *   deliberado, porque pasar el slug es exactamente el fallo que tenia la ficha.
 */
export function useClimateFit(plantUuid: string | undefined) {
  const { location } = useLocationPreference();
  const climate = (location?.climate ?? null) as LocationClimate | null;

  return useQuery<ClimateFitState>({
    queryKey: ["climate-fit", plantUuid, location?.postalCode],
    enabled: !!plantUuid,
    staleTime: 5 * 60 * 1000,
    queryFn: async (): Promise<ClimateFitState> => {
      const base: ClimateFitState = {
        status: "no_location",
        result: null,
        regionLabel: location?.region || location?.city || null,
        locationSource: location?.source ?? null,
        curatedThresholds: false,
        computedBy: "local",
      };

      if (!plantUuid) return { ...base, status: "insufficient_data" };

      // Guarda explicita: el slug no puede llegar a una comparacion con UUID.
      // Antes esto se descubria como un 400 silencioso en tiempo de ejecucion.
      if (!UUID_RE.test(plantUuid)) {
        console.error(
          `[useClimateFit] se esperaba el UUID de la planta y se recibio "${plantUuid}". ` +
            `En usePlant, plant.id es el slug y plant.uuid es el UUID.`
        );
        return { ...base, status: "error" };
      }

      // `location` existe pero no se ha podido situar su codigo postal
      if (!climate) {
        return { ...base, status: location ? "unknown_location" : "no_location" };
      }

      // ── Via preferente: la funcion edge, que corre el mismo motor
      //
      // Se intenta primero y se cae al calculo local ante cualquier problema. No
      // es redundancia por gusto: el motor local es lo unico que hay mientras la
      // funcion no este desplegada, y una tienda no puede dejar de contestar
      // porque un servicio tarde.
      if (location?.postalCode) {
        const edge = await fetchFromEdge(plantUuid, location.postalCode);
        if (edge) {
          return {
            ...base,
            status: edge.result ? "ready" : "insufficient_data",
            result: edge.result ?? null,
            regionLabel: edge.location?.label || base.regionLabel,
            curatedThresholds: Boolean(edge.curated_thresholds),
            computedBy: "server",
          };
        }
      }

      const { data: row, error } = await supabase
        .from("plants")
        .select(CLIMATE_COLUMNS)
        .eq("id", plantUuid)
        .maybeSingle();

      if (error) {
        console.error("[useClimateFit] fallo al leer las variables de la planta", error);
        return { ...base, status: "error" };
      }
      if (!row) return { ...base, status: "insufficient_data" };

      const input = toEngineInput(row as PlantClimateRow);

      // Afinado opcional: umbrales revisados a mano mandan sobre lo derivado.
      // Si la tabla esta vacia (lo normal hoy), no cambia nada.
      let curated = false;
      const { data: thresholds, error: thresholdsError } = await supabase
        .from("species_climate_thresholds")
        .select("min_temp_c,hardiness_zone_min,hardiness_zone_max")
        .eq("plant_id", plantUuid)
        .maybeSingle();

      if (thresholdsError) {
        // No es motivo para no contestar: lo derivado de `plants` se sostiene solo.
        console.warn(
          "[useClimateFit] no se pudieron leer los umbrales revisados; se usan los de la planta",
          thresholdsError
        );
      } else if (thresholds) {
        curated = true;
        if (thresholds.min_temp_c != null) input.minTempC = thresholds.min_temp_c;
        const curatedZones = [
          thresholds.hardiness_zone_min,
          thresholds.hardiness_zone_max,
        ].filter((z): z is string => !!z);
        if (curatedZones.length) input.hardinessZones = curatedZones;
      }

      const result = computeClimateFit(input, climate);

      return {
        ...base,
        status: result ? "ready" : "insufficient_data",
        result,
        curatedThresholds: curated,
      };
    },
  });
}
