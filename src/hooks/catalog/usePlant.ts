import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { Plant } from "@/data/plants";
import { mapPlantGroup } from "./useCatalogPlants";
import { PlantDetailData } from "@/data/plantDetailData";

const mapWater = (w: string | null): Plant["waterNeeds"] => {
  if (!w) return undefined;
  if (w === "low") return "Baja" as const;
  if (w === "high") return "Alta" as const;
  return "Moderada" as const;
};

const mapLight = (exp: string[] | null): string => {
  if (!exp?.length) return "Semisol";
  const f = exp[0];
  if (f === "full_sun" || f === "sol") return "Soleada";
  if (f === "shade" || f === "full_shade" || f === "sombra") return "Sombreada";
  return "Semisol";
};

const mapGrowth = (g: string | null): string => {
  if (!g) return "Medio";
  if (g.toLowerCase() === "slow") return "Lento";
  if (g.toLowerCase() === "fast") return "Rápido";
  return "Medio";
};

interface PlantWithDetail {
  plant: Plant;
  detail: PlantDetailData | undefined;
}

async function fetchPlantFromDb(plantId: string): Promise<PlantWithDetail | null> {
  // Try slug first
  let { data } = await supabase
    .from("plants")
    .select("*")
    .eq("slug", plantId)
    .eq("is_active", true)
    .maybeSingle();

  // Fallback: try by UUID id
  if (!data && plantId.match(/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i)) {
    const res = await supabase
      .from("plants")
      .select("*")
      .eq("id", plantId)
      .maybeSingle();
    data = res.data;
  }

  if (!data) return null;

  const row = data as Record<string, unknown>;
  const images = (row.images as string[] | null) || [];
  // `thumbnail_url` NO existe en `plants` (la columna real es `primary_image`).
  // Como la consulta usa `select("*")`, leerla no fallaba: devolvia undefined,
  // asi que la portada nunca se anteponia y nadie se enteraba.
  const primary = row.primary_image as string | null;
  const allImages = primary && !images.includes(primary)
    ? [primary, ...images]
    : images;

  const mapped: Plant = {
    id: row.slug as string,
    uuid: row.id as string,
    name: row.name as string,
    variety: (row.variety as string) || "",
    quantity: (row.stock_qty as number) ?? 0,
    commonName: (row.common_name as string) || (row.name as string),
    scientificName: (row.scientific_name as string) || undefined,
    // Ojo: `?? null` y no `|| null`. Con `||` el 0 ("comprobado y sin taxon")
    // se convertiria en null ("sin resolver"), que es justo la distincion que
    // evita reconsultar cada ficha de las que no estan en iNaturalist.
    inaturalistTaxonId: (row.inaturalist_taxon_id as number | null) ?? null,
    description: (row.short_description as string) || (row.description as string) || "",
    link: (row.reference_url as string) || "",
    location: (row.origin_country as string) || "",
    light: mapLight(row.exposure as string[] | null),
    growthRate: mapGrowth(row.growth_rate as string | null),
    notes: (row.notes as string) || "",
    price: row.sale_price ? (row.sale_price as number) : (row.price as number) ?? 0,
    images: allImages,
    hardinessZones: (row.hardiness_zones as string[] | null) || [],
    climateZones: (row.climate_zones as string[] | null) || [],
    waterNeeds: mapWater(row.water as string | null),
    plantType: (row.plant_type as string | null) || undefined,
    // Faltaba. Sin esto el nivel de categoria del breadcrumb JSON-LD no
    // salia nunca (`PlantDetail` lo gatea con `plant.plantGroup`) y el bonus
    // de +40 de `relatedPlants` no podia dispararse desde la ficha, porque
    // el grupo de la planta de referencia era siempre undefined.
    plantGroup: mapPlantGroup(row.plant_type as string | null),
    containerSize: (row.container_size as string) || undefined,
    germinationDate: (row.germination_date as string) || undefined,
    climate: {
      minTempC: (row.min_temp_c as number | null) ?? null,
      hardinessZones: (row.hardiness_zones as string[] | null) || [],
      climateZones: (row.climate_zones as string[] | null) || [],
      exposure: (row.exposure as string[] | null) || [],
      water: (row.water as string | null) ?? null,
      humidity: (row.humidity as string | null) ?? null,
    },
  };

  const care = row.care_instructions as Record<string, string> | null;
  const facts = row.curious_facts as string[] | null;
  const specs = row.specifications as Record<string, string> | null;

  const detail: PlantDetailData = {
    // `family` SI existe en la tabla y dice "Arecaceae"; se pintaba
    // `plant_type` ("palm") porque nadie la leia.
    family: specs?.family || (row.family as string) || (row.plant_type as string) || undefined,
    origin: [row.origin_country, row.origin_region].filter(Boolean).join(", ") || undefined,
    originCountry: (row.origin_country as string) || undefined,
    originRegion: (row.origin_region as string) || undefined,
    height: (row.mature_height as string) || undefined,
    width: (row.mature_width as string) || undefined,
    habitat: (row.native_habitat as string) || undefined,
    // `temperature_range` tampoco existe: el dato de temperatura es `min_temp_c`.
    // Por eso este bloque salia siempre vacio en la ficha.
    climate:
      row.min_temp_c != null
        ? `Tolera hasta ${row.min_temp_c} °C`
        : undefined,
    careInstructions: care ? Object.values(care) : undefined,
    characteristics: [
      row.native_habitat && `Hábitat: ${row.native_habitat}`,
      row.mature_height && `Altura: ${row.mature_height}`,
      row.mature_width && `Ancho: ${row.mature_width}`,
    ].filter(Boolean) as string[],
    curiousFacts: facts || undefined,
  };

  return { plant: mapped, detail };
}

export function usePlant(plantId: string | undefined) {
  // La ficha SIEMPRE sale de la base de datos. Antes se miraba primero el array
  // de prueba de `data/plants.ts` y, si habia coincidencia, la consulta ni se
  // lanzaba (`enabled: ... && !staticPlant`). Seis fichas del prototipo tapaban
  // asi el catalogo real: `magnolia-laevifolia` se vendia a 90 EUR cuando en la
  // base valia 22 y tenia stock 0, y otras cinco slugs inexistentes pintaban una
  // pagina de producto con boton de compra en vez de un "no encontrada". Un
  // respaldo que se consulta ANTES de la fuente real no es un respaldo: es la
  // fuente. El precio y el stock no pueden salir de un fichero del repositorio.
  const { data: dbResult, isLoading, error } = useQuery({
    queryKey: ["plant", plantId],
    queryFn: () => fetchPlantFromDb(plantId!),
    enabled: !!plantId,
    staleTime: 5 * 60 * 1000,
  });

  return {
    plant: dbResult?.plant ?? null,
    detail: dbResult?.detail,
    loading: isLoading,
    error: error as Error | null,
  };
}
