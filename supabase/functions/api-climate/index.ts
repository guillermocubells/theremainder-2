/**
 * api-climate – Climate Fit, Care Profiles & Warnings API
 *
 * Routes:
 *   GET  /fit?speciesId=<uuid>&lat=<num>&lon=<num>      → fit score for species at location
 *   GET  /care/:speciesId                                → care profile + approved notes
 *   GET  /warnings/:speciesId?lat=&lon=&addressId=       → evaluated hazard warnings with seasonality
 */

import { createClient } from "https://esm.sh/@supabase/supabase-js@2.49.1";
import { createLogger, withCorrelationId } from "../_shared/logger.ts";
import { AppError, handleError, errorResponse } from "../_shared/errors.ts";
import { validate, schemas, z } from "../_shared/validation.ts";
import type { ClimateThresholds } from "../_shared/fit-score-engine.ts";
import { evaluateWarnings } from "../_shared/warnings-engine.ts";
import type { LocationContext } from "../_shared/warnings-engine.ts";
import { computeClimateFit } from "../_shared/climate-fit-engine.ts";
import type { LocationClimate, PlantClimateInput } from "../_shared/climate-fit-engine.ts";
import { analyzePostalCodeClimate, COVERED_COUNTRIES } from "../_shared/climate-data.ts";

const corsHeaders: Record<string, string> = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type, x-request-id",
};

// ── Validation schemas ──

const fitQuerySchema = z.object({
  speciesId: schemas.uuid,
  /**
   * Via principal. El navegador tiene codigo postal, no coordenadas: la
   * ubicacion se guarda como CP y de ahi sale el perfil climatico.
   */
  postalCode: z.string().min(2).max(12).optional(),
  lat: z.coerce.number().min(-90).max(90).optional(),
  lon: z.coerce.number().min(-180).max(180).optional(),
  addressId: schemas.uuid.optional(),
});

/** Version del contrato. El cliente solo usa la respuesta si coincide. */
const ENGINE_VERSION = "climate-fit/2";

const warningsQuerySchema = z.object({
  lat: z.coerce.number().min(-90).max(90).optional(),
  lon: z.coerce.number().min(-180).max(180).optional(),
  addressId: schemas.uuid.optional(),
});

// ── Helpers ──

function json(data: unknown, status: number, headers: Record<string, string>): Response {
  return new Response(JSON.stringify(data), {
    status,
    headers: { ...headers, "Content-Type": "application/json" },
  });
}

function parseRoute(url: URL): { path: string; segments: string[] } {
  const raw = url.pathname.replace(/^\/api-climate\/?/, "").replace(/\/$/, "");
  return { path: raw, segments: raw.split("/").filter(Boolean) };
}


// ── Main handler ──

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") {
    return new Response(null, { headers: corsHeaders });
  }

  const { log, requestId } = createLogger("api-climate", req);
  const h = withCorrelationId(corsHeaders, requestId);

  try {
    const url = new URL(req.url);
    const { segments } = parseRoute(url);
    const method = req.method;
    const params = url.searchParams;

    const supabaseUrl = Deno.env.get("SUPABASE_URL")!;
    const anonKey = Deno.env.get("SUPABASE_ANON_KEY")!;
    const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
    const serviceClient = createClient(supabaseUrl, serviceKey);

    // ────────────────────────────────────────
    // GET /fit?speciesId=&lat=&lon=
    // ────────────────────────────────────────
    if (method === "GET" && segments[0] === "fit") {
      const v = validate(fitQuerySchema, {
        speciesId: params.get("speciesId"),
        postalCode: params.get("postalCode") ?? undefined,
        lat: params.get("lat") ?? undefined,
        lon: params.get("lon") ?? undefined,
        addressId: params.get("addressId") ?? undefined,
      }, h);
      if (v.error) return v.error;
      const { speciesId, postalCode, lat, lon, addressId } = v.data;

      log.info("Fit score request", { speciesId, postalCode, lat, lon, addressId });

      /**
       * QUE HACIA ANTES ESTA RUTA, Y POR QUE DEVOLVIA SIEMPRE LO MISMO
       * -------------------------------------------------------------
       * Resolvia la region cruzando lat/lon contra `region_overrides`, y de ahi
       * sacaba la zona climatica, los umbrales de la especie, el perfil de
       * cuidados y los de riego. Las cinco tablas estan VACIAS en produccion, y
       * ademas `climate-ingest` nunca escribe las columnas lat_min/lat_max por
       * las que se busca, asi que sembrarlas tampoco habria bastado. Con todas
       * las entradas a null, `computeFitScore` emitia sus valores neutros:
       * **63 sobre 100 y grado C para cualquier planta en cualquier
       * coordenada** -- comprobado en 16 combinaciones, incluida una palmera
       * tropical en el lugar habitado mas frio del planeta.
       *
       * Un numero plausible salido de la nada es peor que no contestar, porque
       * pasa por bueno.
       *
       * QUE HACE AHORA
       * --------------
       * Lee las variables climaticas que la planta YA tiene en `plants`
       * (min_temp_c, hardiness_zones, climate_zones, exposure, water, humidity;
       * rellenas en 43-44 de las 45 plantas activas) y las cruza con el clima de
       * la ubicacion usando EL MISMO motor que la ficha de producto
       * (`_shared/climate-fit-engine.ts`, copia literal de
       * `src/utils/climateFitEngine.ts`, con prueba de paridad).
       *
       * Si no hay ubicacion utilizable o la especie no tiene datos suficientes,
       * contesta `result: null` con el motivo. Nunca una constante.
       */

      // 1. Variables climaticas de la planta: la fuente que esta rellena
      const { data: plantRow, error: plantErr } = await serviceClient
        .from("plants")
        .select("id, slug, min_temp_c, hardiness_zones, climate_zones, exposure, water, humidity")
        .eq("id", speciesId)
        .maybeSingle();

      if (plantErr) throw plantErr;
      if (!plantRow) {
        return json({
          engine: ENGINE_VERSION,
          species_id: speciesId,
          location: null,
          result: null,
          reason: "species_not_found",
          curated_thresholds: false,
          climate_thresholds: null,
        }, 404, h);
      }

      // 2. Clima de la ubicacion. El codigo postal es la via principal porque es
      //    lo que tiene el navegador; lat/lon se conserva por compatibilidad.
      let climate: LocationClimate | null = null;
      let locationLabel: string | null = null;

      if (postalCode) {
        // Puede ser null: la tabla solo cubre Espana, Francia, Italia, Alemania,
        // Portugal y Reino Unido. Antes devolvia un clima mediterraneo generico
        // para cualquier otro codigo, asi que a un visitante de Helsinki se le
        // contestaba con el invierno de Valencia.
        climate = analyzePostalCodeClimate(postalCode);
        locationLabel = climate?.zone ?? null;

        if (!climate) {
          return json({
            engine: ENGINE_VERSION,
            species_id: speciesId,
            location: { postal_code: postalCode, lat: null, lon: null, label: null, hardiness: null },
            result: null,
            reason: "unknown_postal_code",
            covered_countries: COVERED_COUNTRIES,
            curated_thresholds: false,
            climate_thresholds: null,
          }, 200, h);
        }
      } else if (lat !== undefined && lon !== undefined) {
        const { data: regions } = await serviceClient
          .from("region_overrides")
          .select("id, climate_zone_id, country_code, local_label")
          .lte("lat_min", lat)
          .gte("lat_max", lat)
          .lte("lon_min", lon)
          .gte("lon_max", lon)
          .eq("is_active", true)
          .limit(1);

        const region = regions?.[0] ?? null;
        if (region?.climate_zone_id) {
          const { data: zone } = await serviceClient
            .from("climate_zones")
            .select("system, code, label, min_temp_c, max_temp_c")
            .eq("id", region.climate_zone_id)
            .maybeSingle();

          // Una zona curada da rusticidad, pero NO humedad ni insolacion. Antes
          // se rellenaban con valores neutros y entraban en la media como si
          // fueran datos; aqui se deja que el motor marque esos factores como
          // ausentes, que es lo que son.
          if (zone?.code) {
            climate = {
              zone: zone.label ?? zone.code,
              hardiness: zone.code,
              humidity: "",
              sunIntensity: "",
              coldTolerance: 0,
              humidityLevel: -1,
              sunLevel: -1,
              region: region.country_code ?? "",
            };
            locationLabel = region.local_label ?? zone.label ?? zone.code;
          }
        }
      }

      // 3. Umbrales revisados a mano: afinado opcional, no requisito
      const { data: thresholdsRow } = await serviceClient
        .from("species_climate_thresholds")
        .select("*")
        .eq("plant_id", speciesId)
        .maybeSingle();
      const thresholds = thresholdsRow as ClimateThresholds | null;

      const plantInput: PlantClimateInput = {
        minTempC: plantRow.min_temp_c ?? null,
        hardinessZones: plantRow.hardiness_zones ?? [],
        climateZones: plantRow.climate_zones ?? [],
        exposure: plantRow.exposure ?? [],
        water: plantRow.water ?? null,
        humidity: plantRow.humidity ?? null,
      };

      let curated = false;
      if (thresholds) {
        curated = true;
        if (thresholds.min_temp_c != null) plantInput.minTempC = thresholds.min_temp_c;
        const curatedZones = [thresholds.hardiness_zone_min, thresholds.hardiness_zone_max]
          .filter((z): z is string => !!z);
        if (curatedZones.length) plantInput.hardinessZones = curatedZones;
      }

      if (!climate) {
        return json({
          engine: ENGINE_VERSION,
          species_id: speciesId,
          location: null,
          result: null,
          reason: "no_location",
          curated_thresholds: curated,
          climate_thresholds: thresholds,
        }, 200, h);
      }

      // 4. Un unico motor, el mismo que corre en el navegador
      const result = computeClimateFit(plantInput, climate);

      return json({
        engine: ENGINE_VERSION,
        species_id: speciesId,
        location: {
          postal_code: postalCode ?? null,
          lat: lat ?? null,
          lon: lon ?? null,
          label: locationLabel,
          hardiness: climate.hardiness,
        },
        address_id: addressId ?? null,
        result,
        reason: result ? null : "insufficient_data",
        curated_thresholds: curated,
        climate_thresholds: thresholds,
      }, 200, h);
    }

    // ────────────────────────────────────────
    // GET /care/:speciesId
    // ────────────────────────────────────────
    if (method === "GET" && segments[0] === "care" && segments[1]) {
      const speciesId = segments[1];
      const uuidResult = schemas.uuid.safeParse(speciesId);
      if (!uuidResult.success) {
        throw new AppError("Invalid speciesId", 400, "INVALID_SPECIES_ID");
      }

      log.info("Care profile request", { speciesId });

      const { data: profile, error: profileErr } = await serviceClient
        .from("species_care_profiles")
        .select("*")
        .eq("plant_id", speciesId)
        .eq("moderation_status", "approved")
        .maybeSingle();

      let notes: unknown[] = [];
      if (profile) {
        const { data } = await serviceClient
          .from("care_notes")
          .select("id, locale, category, title, body, region_verified, country_code, climate_zone_code, hardiness_zone, season, source_url, source_title, source_type, upvote_count, downvote_count, created_at")
          .eq("care_profile_id", profile.id)
          .eq("moderation_status", "approved")
          .order("upvote_count", { ascending: false })
          .limit(50);
        notes = data ?? [];
      }

      return json({ profile, notes }, 200, h);
    }

    // ────────────────────────────────────────
    // GET /warnings/:speciesId?lat=&lon=&addressId=
    // ────────────────────────────────────────
    if (method === "GET" && segments[0] === "warnings" && segments[1]) {
      const speciesId = segments[1];
      const uuidResult = schemas.uuid.safeParse(speciesId);
      if (!uuidResult.success) {
        throw new AppError("Invalid speciesId", 400, "INVALID_SPECIES_ID");
      }

      const wv = validate(warningsQuerySchema, {
        lat: params.get("lat") ?? undefined,
        lon: params.get("lon") ?? undefined,
        addressId: params.get("addressId") ?? undefined,
      }, h);
      if (wv.error) return wv.error;

      log.info("Warnings request", { speciesId, ...wv.data });

      // Parallel fetch: species data + optional address
      const [toxicityRes, climateRes, wateringRes, addressRes] = await Promise.all([
        serviceClient
          .from("toxicity_warnings")
          .select("*")
          .eq("plant_id", speciesId)
          .maybeSingle(),
        serviceClient
          .from("species_climate_thresholds")
          .select("*")
          .eq("plant_id", speciesId)
          .maybeSingle(),
        serviceClient
          .from("watering_stress_thresholds")
          .select("*")
          .eq("plant_id", speciesId),
        wv.data.addressId
          ? serviceClient
              .from("addresses")
              .select("climate_zone, sun_exposure, soil_type, drainage, humidity_level, min_winter_temp_c, avg_annual_rainfall_mm, wind_exposure, altitude_m, frost_frequency, soil_ph, country")
              .eq("id", wv.data.addressId)
              .maybeSingle()
          : Promise.resolve({ data: null }),
      ]);

      // Region context if lat/lon provided
      let regionContext = null;
      let zoneData = null;
      if (wv.data.lat !== undefined && wv.data.lon !== undefined) {
        const { data: regions } = await serviceClient
          .from("region_overrides")
          .select("id, climate_zone_id, country_code, local_label")
          .lte("lat_min", wv.data.lat)
          .gte("lat_max", wv.data.lat)
          .lte("lon_min", wv.data.lon)
          .gte("lon_max", wv.data.lon)
          .eq("is_active", true)
          .limit(1);

        if (regions?.[0]?.climate_zone_id) {
          const { data: zone } = await serviceClient
            .from("climate_zones")
            .select("system, code, label, min_temp_c, max_temp_c")
            .eq("id", regions[0].climate_zone_id)
            .maybeSingle();
          zoneData = zone;
          regionContext = {
            country_code: regions[0].country_code,
            local_label: regions[0].local_label,
            climate_zone: zone,
          };
        }
      }

      // Build location context for the engine
      const addr = addressRes.data as Record<string, unknown> | null;
      const locationCtx: LocationContext = {
        min_winter_temp_c: (addr?.min_winter_temp_c as number) ?? null,
        humidity_level: (addr?.humidity_level as string) ?? null,
        wind_exposure: (addr?.wind_exposure as string) ?? null,
        altitude_m: (addr?.altitude_m as number) ?? null,
        frost_frequency: (addr?.frost_frequency as string) ?? null,
        drainage: (addr?.drainage as string) ?? null,
        avg_annual_rainfall_mm: (addr?.avg_annual_rainfall_mm as number) ?? null,
        climate_zone_min_temp_c: zoneData?.min_temp_c ?? null,
        climate_zone_max_temp_c: zoneData?.max_temp_c ?? null,
        country_code: regionContext?.country_code ?? (addr?.country as string) ?? null,
      };

      // Evaluate warnings through the engine
      const evaluated = evaluateWarnings(
        climateRes.data,
        toxicityRes.data,
        wateringRes.data ?? [],
        locationCtx,
      );

      return json({
        species_id: speciesId,
        address_id: wv.data.addressId ?? null,
        warnings: evaluated,
        warning_count: evaluated.length,
        severity_summary: {
          critical: evaluated.filter(w => w.severity === "critical").length,
          warning: evaluated.filter(w => w.severity === "warning").length,
          caution: evaluated.filter(w => w.severity === "caution").length,
          info: evaluated.filter(w => w.severity === "info").length,
        },
        raw: {
          toxicity: toxicityRes.data,
          climate_thresholds: climateRes.data,
          watering_thresholds: wateringRes.data ?? [],
        },
        region: regionContext,
      }, 200, h);
    }

    // ────────────────────────────────────────
    // Fallback (admin CRUD moved to api-admin-climate)
    // ────────────────────────────────────────
    return errorResponse("Not found", 404, h, requestId, "NOT_FOUND");

  } catch (err) {
    return handleError(err, h, requestId, log);
  }
});
