/**
 * Motor de adaptacion climatica.
 *
 * Cruza las variables que la propia planta trae en la base (`plants`) con el
 * clima de la ubicacion del visitante (`ClimateInfo`, derivado de su codigo
 * postal). Es deterministico y puro: ni IA, ni tablas auxiliares, ni red.
 *
 * POR QUE EXISTE
 * --------------
 * Habia tres caminos para contestar "como le iria esta planta en mi zona" y
 * ninguno leia los datos de la planta:
 *
 *   1. `useClimateFit` consultaba `species_climate_thresholds`, `fit_score_cache`
 *      y `fit_score_agg` -- las tres vacias en produccion -- y, al no encontrar
 *      nada, devolvia `score: 0`. La ficha pintaba 0,0/10 y "Adaptacion dificil,
 *      no recomendado" para TODAS las plantas. Ademas se le pasaba el slug donde
 *      la columna es UUID (`22P02 invalid input syntax for type uuid`), asi que
 *      la consulta ni llegaba a ejecutarse y el error se descartaba en silencio.
 *   2. La funcion edge `api-climate/fit` si calcula, pero con respaldos por
 *      defecto: devolvia 63/C para cualquier planta en cualquier coordenada
 *      (16 combinaciones comprobadas, incluida una palmera tropical en Oymyakon).
 *      Nadie la llamaba desde el frontend.
 *   3. `calculateViability` puntuaba por el NOMBRE de la planta (`includes('Brahea')`)
 *      y por el array estatico del prototipo, con base 5 para todo lo demas.
 *
 * Mientras tanto las variables reales estaban rellenas: `min_temp_c` en 41 de 45
 * plantas activas, `hardiness_zones` en 44, `climate_zones` en 44, `exposure` en
 * 44, `water` y `humidity` en 44.
 *
 * REGLA DE HONESTIDAD
 * -------------------
 * Un numero plausible sacado de la nada es peor que no contestar: pasa por bueno.
 * Por eso aqui cada factor declara si se ha podido evaluar, el peso se reparte
 * SOLO entre los evaluables, y si la cobertura no llega al minimo la funcion
 * devuelve `null` -- "no se puede valorar" -- en vez de un cero disfrazado de
 * veredicto.
 */

/**
 * ESTE FICHERO NO IMPORTA NADA, Y ES A PROPOSITO.
 *
 * Existe una copia literal en `supabase/functions/_shared/climate-fit-engine.ts`
 * para que la funcion edge `api-climate` conteste con el MISMO motor que la
 * ficha de producto. Deno no resuelve los alias de Vite (`@/...`), asi que
 * cualquier import aqui rompe esa copia; y dos motores distintos contestando la
 * misma pregunta es el defecto que todo esto viene a cerrar.
 *
 * La copia se comprueba en `src/test/climate-engine-parity.test.ts`: si los dos
 * ficheros dejan de ser identicos, falla.
 */

/**
 * Perfil climatico de la ubicacion. Se declara aqui en vez de importarse de
 * `@/data/climateData` por lo anterior; es estructuralmente identico a
 * `ClimateProfile` y TypeScript los acepta indistintamente (lo comprueba
 * `climate-fit-engine.test.ts`).
 */
export interface LocationClimate {
  zone: string;
  hardiness: string;
  humidity: string;
  sunIntensity: string;
  coldTolerance: number;
  /**
   * 1..10. Un valor NEGATIVO significa "esta ubicacion no trae este dato", y el
   * factor correspondiente se declara ausente en vez de puntuarse.
   *
   * Hace falta porque hay dos origenes de ubicacion con detalle distinto: el
   * codigo postal trae el perfil completo, mientras que una zona climatica
   * curada en base de datos da rusticidad pero no humedad ni insolacion.
   * Rellenar esos huecos con un valor neutro los convertiria en datos, que es
   * exactamente como se fabrica un veredicto falso.
   */
  humidityLevel: number;
  /** 1..10; negativo = dato ausente. Ver `humidityLevel`. */
  sunLevel: number;
  region: string;
}

/** Un nivel de 1..10 solo cuenta si la ubicacion lo trae de verdad. */
function hasLevel(level: number): boolean {
  return Number.isFinite(level) && level >= 0;
}

// ── Entrada ──────────────────────────────────────────────────────────

/** Variables climaticas tal y como viven en la tabla `plants`, sin mapear. */
export interface PlantClimateInput {
  /** `plants.min_temp_c` — temperatura minima que tolera, en grados Celsius */
  minTempC: number | null;
  /** `plants.hardiness_zones` — p.ej. ["8b","9a","9b","10a","10b"] */
  hardinessZones: string[];
  /** `plants.climate_zones` — p.ej. ["mediterraneo","templado","subtropical"] */
  climateZones: string[];
  /** `plants.exposure` — p.ej. ["sol"], ["semisol"], ["semisombra"], ["sombra"] */
  exposure: string[];
  /** `plants.water` — "low" | "medium" | "high" */
  water: string | null;
  /** `plants.humidity` — "low" | "medium" | "high" */
  humidity: string | null;
}

// ── Salida ───────────────────────────────────────────────────────────

export type FactorKey =
  | "cold"
  | "hardiness"
  | "climate_type"
  | "humidity"
  | "exposure"
  | "water";

export interface ClimateFitFactor {
  key: FactorKey;
  label: string;
  /** Peso nominal sobre 100 */
  weight: number;
  /** 0..10 */
  score: number;
  /** Por que ese valor, en lenguaje llano */
  detail: string;
  /**
   * Si entra en la media. Un factor puede evaluarse y aun asi no contar: pasa
   * cuando contradice a otro mas fiable (ver `detectConflict`). Promediar dos
   * senales que se contradicen produce justo el numero de en medio sin
   * significado que este motor existe para evitar.
   */
  counted: boolean;
}

/**
 * Veredicto de cultivo. Se decide por la diferencia de temperatura, NO por la
 * puntuacion ponderada: es lo unico que puede impedir que la planta sobreviva,
 * y mezclarlo con humedad o exposicion lo diluiria.
 */
export type FitVerdict =
  | "outdoor_year_round"
  | "outdoor_with_protection"
  | "container_only"
  | "unsuitable_outdoors";

export interface ClimateFitWarning {
  type:
    | "frost"
    | "heat"
    | "hardiness_mismatch"
    | "drainage"
    | "partial_data"
    | "data_conflict";
  severity: "info" | "warning" | "danger";
  message: string;
}

export interface ClimateFitResult {
  /** 0..10, ponderado solo entre los factores evaluables */
  score: number;
  verdict: FitVerdict;
  factors: ClimateFitFactor[];
  /** Factores que no se han podido evaluar por falta de datos de la planta */
  missing: FactorKey[];
  /** Porcentaje del peso total que si se ha podido evaluar (0..100) */
  coverage: number;
  warnings: ClimateFitWarning[];
  /** Minima esperable en la ubicacion, derivada de su zona de rusticidad */
  locationMinTempC: number | null;
  plantMinTempC: number | null;
  /** Rango de rusticidad de la ubicacion, ya normalizado (p.ej. "8b-9a") */
  locationZoneLabel: string | null;
  /** Rango de rusticidad de la planta (p.ej. "8a-10b") */
  plantZoneLabel: string | null;
  /**
   * Factores evaluados que se han dejado FUERA de la media por contradecir a
   * otro mas fiable. No es lo mismo que `missing`: aqui el dato existe, pero no
   * es de fiar.
   */
  discarded: FactorKey[];
}

/**
 * Desajuste tolerable, en grados, entre la minima declarada por la especie y la
 * que implica la zona de rusticidad mas fria que declara.
 *
 * No es un umbral de laboratorio: en el catalogo real, 22 de las 43 plantas que
 * tienen ambos datos se contradicen, y casi siempre igual -- declaran una minima
 * positiva (+3 a +8 C) junto a la zona 10a, que implica -1,1 C. Son dos cosas
 * distintas medidas con el mismo nombre: `min_temp_c` suele ser la temperatura
 * por debajo de la cual la planta SUFRE, y `hardiness_zones` la lista de zonas
 * donde la especie se cultiva. Cuando discrepan mandamos la minima declarada,
 * que es la mas conservadora y la mas especifica de esa planta.
 */
const CONFLICT_TOLERANCE_C = 3;

// ── Pesos ────────────────────────────────────────────────────────────

const WEIGHTS: Record<FactorKey, number> = {
  cold: 35,
  hardiness: 25,
  climate_type: 20,
  humidity: 10,
  exposure: 5,
  water: 5,
};

/**
 * Cobertura minima para dar un veredicto. 50 significa que hace falta, como
 * poco, el frio (35) mas otro factor: sin temperatura no hay nada que decir.
 */
const MIN_COVERAGE = 50;

// ── Utilidades ───────────────────────────────────────────────────────

/**
 * El catalogo tiene el mismo valor escrito con y sin tilde ("mediterraneo" x7 y
 * "mediterráneo" x3, "oceanico" x6 y "oceánico" x1, "arido" y "árido"). Sin
 * normalizar, la mitad de las coincidencias se pierden en silencio.
 */
export function normalizeTerm(value: string): string {
  return value
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .trim();
}

/**
 * Zona USDA a numero comparable: "8a" -> 8.0, "8b" -> 8.5, "11" -> 11.0.
 * El catalogo trae una zona sin sufijo ("11"), asi que la letra es opcional.
 */
export function parseZoneToken(token: string): number | null {
  const match = normalizeTerm(token).match(/^(\d{1,2})\s*([ab])?$/);
  if (!match) return null;
  const n = parseInt(match[1], 10);
  if (isNaN(n) || n < 1 || n > 13) return null;
  return n + (match[2] === "b" ? 0.5 : 0);
}

/**
 * Minima media anual del rango de una zona USDA, en Celsius.
 * Cada media zona son 2,78 C (5 F); la 1a arranca en -51,1 C.
 * Comprobado: 8a -> -12,2 | 8b -> -9,4 | 10a -> -1,1.
 */
export function zoneMinTempC(zone: number): number {
  return Math.round((-51.1 + (zone - 1) * 5.56) * 10) / 10;
}

export interface ZoneRange {
  min: number;
  max: number;
  label: string;
}

/**
 * Lee un rango de rusticidad de un texto libre.
 *
 * La ubicacion lo entrega como "Zona 8b-9a" y la version anterior lo parseaba
 * con `parseInt(z.replace(/[^0-9]/g, ""))`, que sobre "Zona 8b-9a" devuelve 89:
 * un numero de zona imposible que convertia cualquier comparacion en "fuera de
 * rango". Aqui se extraen todos los tokens y se toman los extremos.
 */
export function parseZoneRange(raw: string | null | undefined): ZoneRange | null {
  if (!raw) return null;
  const tokens = normalizeTerm(raw).match(/\d{1,2}\s*[ab]?/g);
  if (!tokens?.length) return null;

  const zones = tokens
    .map((t) => parseZoneToken(t))
    .filter((z): z is number => z !== null);
  if (!zones.length) return null;

  const min = Math.min(...zones);
  const max = Math.max(...zones);
  return { min, max, label: formatZoneRange(min, max) };
}

/** Rango de rusticidad de una lista de zonas sueltas (lo que trae la planta). */
export function zoneRangeFromList(zones: string[]): ZoneRange | null {
  const parsed = zones
    .map((z) => parseZoneToken(z))
    .filter((z): z is number => z !== null);
  if (!parsed.length) return null;
  const min = Math.min(...parsed);
  const max = Math.max(...parsed);
  return { min, max, label: formatZoneRange(min, max) };
}

export function formatZone(zone: number): string {
  const base = Math.floor(zone);
  return `${base}${zone - base >= 0.5 ? "b" : "a"}`;
}

function formatZoneRange(min: number, max: number): string {
  return min === max ? formatZone(min) : `${formatZone(min)}-${formatZone(max)}`;
}

// ── Factor: frio ─────────────────────────────────────────────────────

/**
 * Compara la minima que tolera la planta con la minima esperable en la zona.
 * Es el unico factor que puede matarla, de ahi el peso mayor y que decida el
 * veredicto.
 */
function scoreCold(
  plantMinTempC: number,
  locationMinTempC: number
): { score: number; detail: string; margin: number } {
  // Positivo = la ubicacion no baja tanto como la planta aguanta (margen a favor)
  const margin = Math.round((locationMinTempC - plantMinTempC) * 10) / 10;

  if (margin >= 3) {
    return {
      score: 10,
      margin,
      detail: `Tu zona no baja de ${locationMinTempC}°C y la planta aguanta hasta ${plantMinTempC}°C: ${margin}°C de margen`,
    };
  }
  if (margin >= 0) {
    return {
      score: 8,
      margin,
      detail: `Justo dentro de lo que tolera (${margin}°C de margen sobre ${plantMinTempC}°C)`,
    };
  }
  if (margin >= -2) {
    return {
      score: 6,
      margin,
      detail: `Tu zona puede bajar ${Math.abs(margin)}°C por debajo de su límite (${plantMinTempC}°C): necesita protección en invierno`,
    };
  }
  if (margin >= -5) {
    return {
      score: 3,
      margin,
      detail: `Tu zona baja hasta ${Math.abs(margin)}°C por debajo de su límite: al exterior permanente no sobrevive un invierno normal`,
    };
  }
  return {
    score: 1,
    margin,
    detail: `Tu zona baja ${Math.abs(margin)}°C por debajo de su límite (${plantMinTempC}°C): no es cultivable al exterior`,
  };
}

// ── Factor: rusticidad por zonas ─────────────────────────────────────

/**
 * Senal independiente de la temperatura: el rango de zonas declarado por la
 * especie frente al de la ubicacion. Sirve de contraste -- si frio y rusticidad
 * discrepan mucho, es que los datos de la planta no son coherentes entre si.
 */
function scoreHardiness(
  plantRange: ZoneRange,
  locationRange: ZoneRange
): { score: number; detail: string; badge: "ok" | "borderline" | "risky" } {
  // La ubicacion se juzga por su extremo mas frio: es el que decide si pasa el invierno
  const locationColdest = locationRange.min;

  if (locationColdest >= plantRange.min && locationColdest <= plantRange.max) {
    return {
      score: 10,
      badge: "ok",
      detail: `Tu zona ${locationRange.label} cae dentro del rango de la especie (${plantRange.label})`,
    };
  }

  const gap =
    locationColdest < plantRange.min
      ? plantRange.min - locationColdest
      : locationColdest - plantRange.max;

  if (gap <= 0.5) {
    return {
      score: 6,
      badge: "borderline",
      detail: `Tu zona ${locationRange.label} queda al borde del rango tolerado (${plantRange.label})`,
    };
  }
  if (gap <= 1.5) {
    return {
      score: 3,
      badge: "risky",
      detail: `Tu zona ${locationRange.label} queda ${gap} zonas fuera del rango (${plantRange.label})`,
    };
  }
  return {
    score: 1,
    badge: "risky",
    detail: `Tu zona ${locationRange.label} queda muy por debajo del rango de la especie (${plantRange.label})`,
  };
}

// ── Factor: tipo de clima ────────────────────────────────────────────

/**
 * Escalera termica de familias de clima. La distancia entre la familia de la
 * planta y la de la ubicacion da la puntuacion: no es lo mismo pedir tropical
 * y estar en mediterraneo que pedir tropical y estar en continental.
 */
const CLIMATE_LADDER: Record<string, number> = {
  tropical: 5,
  subtropical: 4,
  mediterraneo: 3,
  seco: 3,
  arido: 3,
  oceanico: 2,
  atlantico: 2,
  templado: 2,
  continental: 1,
  interior: 1,
  montano: 0,
};

/** Sinonimos del catalogo que describen el mismo clima con otra palabra. */
const CLIMATE_SYNONYMS: Record<string, string[]> = {
  atlantico: ["oceanico"],
  oceanico: ["atlantico"],
  arido: ["seco"],
  seco: ["arido"],
  continental: ["interior"],
  interior: ["continental"],
};

/**
 * Familias de clima de la ubicacion. `ClimateInfo.region` viene compuesta con
 * guiones bajos ("continental_seco", "atlantico_humedo", "mediterraneo_calido"),
 * asi que los tokens ya son el vocabulario que usa el catalogo; solo hay que
 * descartar los que describen matices de humedad o temperatura.
 */
const REGION_MODIFIERS = new Set([
  "humedo",
  "muy",
  "calido",
  "frio",
  "insular",
]);

export function locationClimateFamilies(climate: LocationClimate): string[] {
  const tokens = normalizeTerm(climate.region)
    .split("_")
    .filter((t) => t && !REGION_MODIFIERS.has(t));

  const families = new Set<string>();
  for (const token of tokens) {
    if (CLIMATE_LADDER[token] !== undefined) families.add(token);
    for (const syn of CLIMATE_SYNONYMS[token] ?? []) families.add(syn);
  }
  return [...families];
}

function scoreClimateType(
  plantZones: string[],
  climate: LocationClimate
): { score: number; detail: string } | null {
  const plantFamilies = plantZones
    .map(normalizeTerm)
    .filter((z) => CLIMATE_LADDER[z] !== undefined);
  const locationFamilies = locationClimateFamilies(climate);

  if (!plantFamilies.length || !locationFamilies.length) return null;

  const match = plantFamilies.find((p) => locationFamilies.includes(p));
  if (match) {
    return {
      score: 10,
      detail: `La especie admite clima ${match} y tu zona lo es (${climate.zone})`,
    };
  }

  // Sin coincidencia directa: distancia minima en la escalera termica
  const distance = Math.min(
    ...plantFamilies.map((p) =>
      Math.min(
        ...locationFamilies.map((l) =>
          Math.abs(CLIMATE_LADDER[p] - CLIMATE_LADDER[l])
        )
      )
    )
  );

  const score = distance <= 1 ? 7 : distance === 2 ? 4 : 2;
  return {
    score,
    detail: `La especie pide clima ${plantFamilies.join("/")} y tu zona es ${locationFamilies.join("/")}`,
  };
}

// ── Factor: humedad ──────────────────────────────────────────────────

/** low/medium/high a la banda de `humidityLevel` (1..10) que le conviene. */
const HUMIDITY_BANDS: Record<string, [number, number]> = {
  low: [1, 4],
  medium: [4, 7],
  high: [7, 10],
};

function scoreBand(
  level: number,
  band: [number, number]
): { score: number; distance: number } {
  if (level >= band[0] && level <= band[1]) return { score: 10, distance: 0 };
  const distance = level < band[0] ? band[0] - level : level - band[1];
  if (distance <= 1) return { score: 8, distance };
  if (distance <= 2) return { score: 6, distance };
  if (distance <= 4) return { score: 4, distance };
  return { score: 2, distance };
}

function scoreHumidity(
  plantHumidity: string,
  climate: LocationClimate
): { score: number; detail: string } | null {
  const band = HUMIDITY_BANDS[normalizeTerm(plantHumidity)];
  if (!band || !hasLevel(climate.humidityLevel)) return null;

  const { score } = scoreBand(climate.humidityLevel, band);
  const labels: Record<string, string> = {
    low: "humedad baja",
    medium: "humedad media",
    high: "humedad alta",
  };
  return {
    score,
    detail: `Pide ${labels[normalizeTerm(plantHumidity)]} y tu zona tiene ${climate.humidity.toLowerCase()}`,
  };
}

// ── Factor: exposicion ───────────────────────────────────────────────

/**
 * Peso bajo a proposito: la exposicion la decide quien planta (una malla de
 * sombra la cambia), asi que informa pero no debe hundir ni salvar un veredicto.
 */
const EXPOSURE_BANDS: Record<string, [number, number]> = {
  sol: [7, 10],
  semisol: [5, 9],
  semisombra: [3, 7],
  sombra: [1, 5],
};

function scoreExposure(
  plantExposure: string[],
  climate: LocationClimate
): { score: number; detail: string } | null {
  const bands = plantExposure
    .map((e) => EXPOSURE_BANDS[normalizeTerm(e)])
    .filter(Boolean) as [number, number][];
  if (!bands.length || !hasLevel(climate.sunLevel)) return null;

  // Varias exposiciones admitidas: vale la mejor
  const best = Math.max(...bands.map((b) => scoreBand(climate.sunLevel, b).score));
  return {
    score: best,
    detail: `Exposición ${plantExposure.join("/")} frente a la insolación de tu zona (${climate.sunIntensity.toLowerCase()})`,
  };
}

// ── Factor: riego / drenaje ──────────────────────────────────────────

/** El catalogo guarda low/medium/high en ingles; al visitante se le habla en castellano. */
const WATER_LABELS: Record<string, string> = {
  low: "escaso",
  medium: "moderado",
  high: "abundante",
};

function scoreWater(
  plantWater: string,
  climate: LocationClimate
): { score: number; detail: string; drainageRisk: boolean } | null {
  const normalized = normalizeTerm(plantWater);
  const band = HUMIDITY_BANDS[normalized];
  if (!band || !hasLevel(climate.humidityLevel)) return null;

  const { score } = scoreBand(climate.humidityLevel, band);
  // Planta de poco riego en zona muy humeda: el problema es el encharcamiento
  const drainageRisk = normalized === "low" && climate.humidityLevel >= 8;

  return {
    score: drainageRisk ? Math.min(score, 5) : score,
    drainageRisk,
    detail: drainageRisk
      ? `Necesita poco riego y tu zona es muy húmeda: drenaje obligatorio`
      : `Riego ${WATER_LABELS[normalized] ?? normalized} frente a la humedad ambiental de tu zona`,
  };
}

// ── Veredicto ────────────────────────────────────────────────────────

/**
 * El veredicto sale del margen termico, no de la media ponderada. Una planta
 * que no pasa el invierno no es "6,8 sobre 10": es "solo en maceta".
 */
function deriveVerdict(
  coldMargin: number | null,
  hardinessBadge: "ok" | "borderline" | "risky" | null
): FitVerdict {
  if (coldMargin === null) {
    // Sin temperatura, la rusticidad es lo unico que queda
    if (hardinessBadge === "ok") return "outdoor_year_round";
    if (hardinessBadge === "borderline") return "outdoor_with_protection";
    return "container_only";
  }
  if (coldMargin >= 2) return "outdoor_year_round";
  if (coldMargin >= -2) return "outdoor_with_protection";
  if (coldMargin >= -8) return "container_only";
  return "unsuitable_outdoors";
}

/**
 * Techo de puntuacion por veredicto. Sin esto, una planta con humedad,
 * exposicion y riego perfectos saldria con un 7 largo pese a no sobrevivir al
 * invierno: el numero contradiria al texto, y el visitante hace caso al numero.
 */
const SCORE_CAP: Record<FitVerdict, number> = {
  outdoor_year_round: 10,
  outdoor_with_protection: 7.5,
  container_only: 5.5,
  unsuitable_outdoors: 3,
};

export const VERDICT_LABELS: Record<FitVerdict, string> = {
  outdoor_year_round: "Al exterior todo el año",
  outdoor_with_protection: "Al exterior con protección invernal",
  container_only: "En maceta, a resguardo en invierno",
  unsuitable_outdoors: "Solo interior o invernadero",
};

// ── Motor ────────────────────────────────────────────────────────────

/**
 * Devuelve `null` cuando los datos de la planta no alcanzan para sostener un
 * veredicto. Quien lo llame debe mostrar "sin datos", nunca un cero.
 */
export function computeClimateFit(
  plant: PlantClimateInput,
  climate: LocationClimate | null | undefined
): ClimateFitResult | null {
  if (!climate) return null;

  const factors: ClimateFitFactor[] = [];
  const missing: FactorKey[] = [];
  const warnings: ClimateFitWarning[] = [];

  const locationRange = parseZoneRange(climate.hardiness);
  const locationMinTempC = locationRange ? zoneMinTempC(locationRange.min) : null;
  const plantRange = zoneRangeFromList(plant.hardinessZones ?? []);

  // ── frio
  let coldMargin: number | null = null;
  if (plant.minTempC !== null && locationMinTempC !== null) {
    const cold = scoreCold(plant.minTempC, locationMinTempC);
    coldMargin = cold.margin;
    factors.push({
      key: "cold",
      label: "Resistencia al frío",
      weight: WEIGHTS.cold,
      score: cold.score,
      detail: cold.detail,
      counted: true,
    });
    if (cold.margin < 0) {
      warnings.push({
        type: "frost",
        severity: cold.margin >= -2 ? "warning" : "danger",
        message:
          cold.margin >= -2
            ? `Puede helarse: tu zona baja hasta ${Math.abs(cold.margin)}°C por debajo de su límite de ${plant.minTempC}°C. Protege la base y la corona en invierno.`
            : `Tu zona baja ${Math.abs(cold.margin)}°C por debajo de su límite de ${plant.minTempC}°C. Al exterior permanente no pasa el invierno.`,
      });
    }
  } else {
    missing.push("cold");
  }

  // ── rusticidad
  let hardinessBadge: "ok" | "borderline" | "risky" | null = null;
  if (plantRange && locationRange) {
    const hardiness = scoreHardiness(plantRange, locationRange);
    hardinessBadge = hardiness.badge;
    factors.push({
      key: "hardiness",
      label: "Zona de rusticidad",
      weight: WEIGHTS.hardiness,
      score: hardiness.score,
      detail: hardiness.detail,
      counted: true,
    });
    if (hardiness.badge !== "ok") {
      warnings.push({
        type: "hardiness_mismatch",
        severity: hardiness.badge === "borderline" ? "warning" : "danger",
        message: hardiness.detail,
      });
    }
  } else {
    missing.push("hardiness");
  }

  // ── tipo de clima
  const climateType = scoreClimateType(plant.climateZones ?? [], climate);
  if (climateType) {
    factors.push({
      key: "climate_type",
      label: "Tipo de clima",
      weight: WEIGHTS.climate_type,
      score: climateType.score,
      detail: climateType.detail,
      counted: true,
    });
  } else {
    missing.push("climate_type");
  }

  // ── humedad
  const humidity = plant.humidity ? scoreHumidity(plant.humidity, climate) : null;
  if (humidity) {
    factors.push({
      key: "humidity",
      label: "Humedad",
      weight: WEIGHTS.humidity,
      score: humidity.score,
      detail: humidity.detail,
      counted: true,
    });
  } else {
    missing.push("humidity");
  }

  // ── exposicion
  const exposure = scoreExposure(plant.exposure ?? [], climate);
  if (exposure) {
    factors.push({
      key: "exposure",
      label: "Exposición",
      weight: WEIGHTS.exposure,
      score: exposure.score,
      detail: exposure.detail,
      counted: true,
    });
  } else {
    missing.push("exposure");
  }

  // ── riego
  const water = plant.water ? scoreWater(plant.water, climate) : null;
  if (water) {
    factors.push({
      key: "water",
      label: "Riego",
      weight: WEIGHTS.water,
      score: water.score,
      detail: water.detail,
      counted: true,
    });
    if (water.drainageRisk) {
      warnings.push({
        type: "drainage",
        severity: "warning",
        message:
          "Especie de poco riego en una zona muy húmeda: planta en sustrato muy drenante y evita el encharcamiento.",
      });
    }
  } else {
    missing.push("water");
  }

  // ── conflicto entre los dos datos de frio de la propia planta
  //
  // Si `min_temp_c` y la zona de rusticidad mas fria no cuadran, no se promedian:
  // manda la minima declarada y la rusticidad deja de contar. Promediarlas daria
  // un numero intermedio que no describe ninguna de las dos realidades.
  const discarded: FactorKey[] = [];
  if (plant.minTempC !== null && plantRange) {
    const impliedByZone = zoneMinTempC(plantRange.min);
    const mismatch = Math.round((plant.minTempC - impliedByZone) * 10) / 10;

    if (Math.abs(mismatch) > CONFLICT_TOLERANCE_C) {
      const hardinessFactor = factors.find((f) => f.key === "hardiness");
      if (hardinessFactor) {
        hardinessFactor.counted = false;
        hardinessFactor.detail = `${hardinessFactor.detail} · no se cuenta: la especie declara ${plant.minTempC}°C y su zona ${formatZone(plantRange.min)} implicaría ${impliedByZone}°C`;
        discarded.push("hardiness");
      }
      // Si la rusticidad no cuenta, tampoco puede decidir el veredicto
      hardinessBadge = null;
      warnings.push({
        type: "data_conflict",
        severity: "info",
        message: `Para esta especie mandamos su temperatura mínima declarada (${plant.minTempC}°C), que es más exigente que su zona de rusticidad.`,
      });
    }
  }

  // ── cobertura: sin datos suficientes no se contesta
  const counted = factors.filter((f) => f.counted);
  const availableWeight = counted.reduce((sum, f) => sum + f.weight, 0);
  const coverage = Math.round(availableWeight);
  if (coverage < MIN_COVERAGE) return null;

  const verdict = deriveVerdict(coldMargin, hardinessBadge);

  const weighted =
    counted.reduce((sum, f) => sum + f.score * f.weight, 0) / availableWeight;
  const score = Math.round(Math.min(weighted, SCORE_CAP[verdict]) * 10) / 10;

  if (missing.length > 0) {
    warnings.push({
      type: "partial_data",
      severity: "info",
      message: `Valoración parcial: faltan datos de ${missing
        .map((m) => FACTOR_LABELS[m])
        .join(", ")} en esta especie.`,
    });
  }

  return {
    score,
    verdict,
    factors,
    missing,
    discarded,
    coverage,
    warnings,
    locationMinTempC,
    plantMinTempC: plant.minTempC,
    locationZoneLabel: locationRange?.label ?? null,
    plantZoneLabel: plantRange?.label ?? null,
  };
}

export const FACTOR_LABELS: Record<FactorKey, string> = {
  cold: "resistencia al frío",
  hardiness: "zona de rusticidad",
  climate_type: "tipo de clima",
  humidity: "humedad",
  exposure: "exposición",
  water: "riego",
};
