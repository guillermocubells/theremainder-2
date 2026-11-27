/**
 * Cliente de la API de iNaturalist.
 *
 * Para que el visitante vea la especie EN SU SITIO: dónde crece de verdad, en
 * qué época se observa, y fotos tomadas en campo por gente que estuvo allí.
 *
 * Sin clave y sin coste: `api.inaturalist.org/v1` es pública para lectura.
 *
 * ─── LA REGLA DURA: LICENCIAS ───────────────────────────────────────
 *
 * The Remainder es una tienda, así que una foto «para uso no comercial» NO se
 * puede usar aquí, por mucho que la API la devuelva. Medido sobre las 45
 * especies del catálogo: de las 39 que resuelven a un taxón, solo 9 tienen la
 * foto principal (`default_photo`) con licencia comercial — 17 son cc-by-nc y
 * 13 no tienen licencia. Coger `default_photo` sin mirar, que es lo natural,
 * habría puesto fotos no licenciadas en fichas de producto.
 *
 * Por eso aquí no se pide «fotos»: se piden fotos CON licencia comercial, el
 * filtro va en la consulta, y además se vuelve a comprobar sobre la respuesta.
 * Dos veces a propósito: el filtro de la API es de ellos y puede cambiar; la
 * comprobación es nuestra y es la que responde ante un fotógrafo.
 *
 * Filtrando así, 27 de las 45 especies tienen material utilizable.
 */

const API = "https://api.inaturalist.org/v1";

/**
 * Licencias que permiten uso comercial. cc-by y cc-by-sa EXIGEN citar autor y
 * licencia; por eso `attribution` viaja siempre pegado a la foto y la interfaz
 * no puede pintar una sin la otra.
 *
 * Quedan fuera, a propósito: cc-by-nc, cc-by-nc-sa, cc-by-nc-nd (no comercial)
 * y las fotos sin licencia (todos los derechos reservados).
 */
export const LICENCIAS_COMERCIALES = ["cc0", "cc-by", "cc-by-sa"] as const;
export type LicenciaComercial = (typeof LICENCIAS_COMERCIALES)[number];

export function esLicenciaUsable(code: string | null | undefined): code is LicenciaComercial {
  return !!code && (LICENCIAS_COMERCIALES as readonly string[]).includes(code);
}

/** Etiqueta legible de la licencia, para mostrarla junto a la foto. */
export const ETIQUETA_LICENCIA: Record<LicenciaComercial, string> = {
  cc0: "CC0 (dominio público)",
  "cc-by": "CC BY",
  "cc-by-sa": "CC BY-SA",
};

// ── Tipos ────────────────────────────────────────────────────────────

export interface TaxonResumen {
  id: number;
  /** Nombre científico aceptado por iNaturalist (puede corregir el nuestro) */
  nombreCientifico: string;
  nombreComun: string | null;
  rango: string;
  observaciones: number;
  wikipediaUrl: string | null;
}

export interface FotoLicenciada {
  id: number;
  url: string;
  /** Texto de atribución tal cual lo da iNaturalist. Obligatorio mostrarlo. */
  atribucion: string;
  licencia: LicenciaComercial;
  autor: string | null;
  /** Enlace a la observación de la que sale, para poder comprobarla */
  observacionUrl: string | null;
  lugar: string | null;
  fecha: string | null;
}

export interface LugarNativo {
  nombre: string;
  /** "native", "endemic", "introduced"… Solo se muestran los dos primeros. */
  establecimiento: string | null;
}

export interface DetalleTaxon {
  resumenWikipedia: string | null;
  lugaresNativos: LugarNativo[];
  estadoConservacion: string | null;
}

export interface ObservacionCampo {
  id: number;
  lugar: string | null;
  fecha: string | null;
  lat: number | null;
  lon: number | null;
  observador: string | null;
  url: string;
}

// ── Utilidades ───────────────────────────────────────────────────────

/**
 * iNaturalist sirve cada foto en varios tamaños cambiando el sufijo del
 * fichero. La API devuelve siempre `square` (75px), que en una ficha de
 * producto se ve como un sello borroso.
 */
export function tamanoFoto(url: string, tamano: "small" | "medium" | "large" = "medium"): string {
  return url.replace(/\/(square|small|medium|large|original)\.(jpe?g|png|gif)/i, `/${tamano}.$2`);
}

async function pedir<T>(ruta: string, signal?: AbortSignal): Promise<T | null> {
  try {
    const res = await fetch(`${API}${ruta}`, { signal, headers: { Accept: "application/json" } });
    if (!res.ok) {
      console.warn(`[inaturalist] ${ruta} respondió ${res.status}`);
      return null;
    }
    return (await res.json()) as T;
  } catch (err) {
    if ((err as Error)?.name !== "AbortError") {
      console.warn(`[inaturalist] no se pudo consultar ${ruta}`, err);
    }
    return null;
  }
}

// ── Consultas ────────────────────────────────────────────────────────

interface RespuestaTaxa {
  results: Array<{
    id: number;
    name: string;
    rank: string;
    preferred_common_name?: string | null;
    observations_count?: number;
    wikipedia_url?: string | null;
  }>;
}

/**
 * Resuelve un nombre científico a un taxón.
 *
 * Devuelve null cuando no hay coincidencia: 6 de las 45 especies del catálogo
 * no resuelven, y para esas la sección sencillamente no se muestra. Inventar
 * un taxón aproximado pondría la foto de otra planta en una ficha de venta.
 */
export async function resolverTaxon(
  nombreCientifico: string,
  signal?: AbortSignal
): Promise<TaxonResumen | null> {
  const q = encodeURIComponent(nombreCientifico.trim());
  if (!q) return null;

  const data = await pedir<RespuestaTaxa>(`/taxa?q=${q}&per_page=1`, signal);
  const t = data?.results?.[0];
  if (!t) return null;

  return {
    id: t.id,
    nombreCientifico: t.name,
    nombreComun: t.preferred_common_name ?? null,
    rango: t.rank,
    observaciones: t.observations_count ?? 0,
    wikipediaUrl: t.wikipedia_url ?? null,
  };
}

interface RespuestaDetalle {
  results: Array<{
    wikipedia_summary?: string | null;
    conservation_status?: { status_name?: string | null } | null;
    listed_taxa?: Array<{
      establishment_means?: string | null;
      place?: { display_name?: string | null } | null;
    }>;
  }>;
}

export async function detalleTaxon(
  taxonId: number,
  signal?: AbortSignal
): Promise<DetalleTaxon | null> {
  const data = await pedir<RespuestaDetalle>(`/taxa/${taxonId}`, signal);
  const t = data?.results?.[0];
  if (!t) return null;

  const nativos = (t.listed_taxa ?? [])
    .filter((l) => l.establishment_means === "native" || l.establishment_means === "endemic")
    .map((l) => ({
      nombre: l.place?.display_name ?? "",
      establecimiento: l.establishment_means ?? null,
    }))
    .filter((l) => l.nombre);

  return {
    // El resumen viene con etiquetas HTML de la Wikipedia
    resumenWikipedia: t.wikipedia_summary
      ? t.wikipedia_summary.replace(/<[^>]+>/g, "").trim()
      : null,
    lugaresNativos: nativos,
    estadoConservacion: t.conservation_status?.status_name || null,
  };
}

interface RespuestaObservaciones {
  total_results: number;
  results: Array<{
    id: number;
    place_guess?: string | null;
    observed_on?: string | null;
    geojson?: { coordinates?: [number, number] } | null;
    user?: { login?: string; name?: string | null } | null;
    photos?: Array<{
      id: number;
      url: string;
      license_code?: string | null;
      attribution?: string | null;
    }>;
  }>;
}

const FILTRO_LICENCIA = encodeURIComponent(LICENCIAS_COMERCIALES.join(","));

/**
 * Fotos de campo con licencia comercial, de las observaciones mejor valoradas.
 *
 * `quality_grade=research` deja fuera lo no verificado por la comunidad: en una
 * ficha de producto la identificación importa tanto como la foto.
 */
export async function fotosLicenciadas(
  taxonId: number,
  limite = 6,
  signal?: AbortSignal
): Promise<FotoLicenciada[]> {
  const data = await pedir<RespuestaObservaciones>(
    `/observations?taxon_id=${taxonId}&photo_license=${FILTRO_LICENCIA}` +
      `&photos=true&quality_grade=research&order_by=votes&per_page=${Math.min(limite * 2, 30)}`,
    signal
  );
  if (!data?.results?.length) return [];

  const fotos: FotoLicenciada[] = [];
  for (const obs of data.results) {
    for (const foto of obs.photos ?? []) {
      // Segunda comprobación, sobre la respuesta y no sobre la consulta: el
      // filtro `photo_license` es de ellos, esta regla es nuestra.
      if (!esLicenciaUsable(foto.license_code)) continue;
      if (!foto.attribution) continue; // sin atribución no se puede publicar

      fotos.push({
        id: foto.id,
        url: tamanoFoto(foto.url, "medium"),
        atribucion: foto.attribution,
        licencia: foto.license_code,
        autor: obs.user?.name || obs.user?.login || null,
        observacionUrl: `https://www.inaturalist.org/observations/${obs.id}`,
        lugar: obs.place_guess ?? null,
        fecha: obs.observed_on ?? null,
      });
      if (fotos.length >= limite) return fotos;
    }
  }
  return fotos;
}

/** Observaciones de campo recientes, para situar la especie en el mundo real. */
export async function observacionesDeCampo(
  taxonId: number,
  limite = 5,
  signal?: AbortSignal
): Promise<ObservacionCampo[]> {
  const data = await pedir<RespuestaObservaciones>(
    `/observations?taxon_id=${taxonId}&quality_grade=research&geo=true` +
      `&order_by=observed_on&per_page=${limite}`,
    signal
  );
  if (!data?.results?.length) return [];

  return data.results.map((o) => ({
    id: o.id,
    lugar: o.place_guess ?? null,
    fecha: o.observed_on ?? null,
    // geojson viene como [lon, lat], en ese orden
    lon: o.geojson?.coordinates?.[0] ?? null,
    lat: o.geojson?.coordinates?.[1] ?? null,
    observador: o.user?.name || o.user?.login || null,
    url: `https://www.inaturalist.org/observations/${o.id}`,
  }));
}
