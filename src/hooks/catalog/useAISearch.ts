import { useState, useMemo, useCallback, useRef } from "react";
import { Plant } from "@/data/plants";
import { analyzePostalCodeClimate } from "@/data/climateData";
import { computeClimateFit } from "@/utils/climateFitEngine";
import type { ClimateFitResult, LocationClimate } from "@/utils/climateFitEngine";
import { useLocationPreference } from "@/hooks/shared";
import { fuzzySearch, normalize, SearchableItem } from "@/utils/fuzzySearch";

/**
 * Puntuacion minima para que una planta siga apareciendo cuando hay ubicacion.
 *
 * Estaba en 4 sobre 10 y ESCONDIA catalogo: con un motor que de verdad mira el
 * clima, media tienda desaparece para quien vive en el interior, incluidas
 * plantas que esa persona puede cultivar perfectamente en maceta. El veredicto
 * distingue "al exterior todo el año" de "en maceta" y de "solo interior"; esa
 * informacion ayuda a comprar, no justifica ocultar el producto. Por eso ahora
 * se ORDENA y se avisa, pero no se filtra.
 */
const HIDE_UNSUITABLE = false;

// Query patterns for semantic search
const QUERY_PATTERNS = {
  location: /(clima|localización|madrid|barcelona|valencia|sevilla|santander|cantabria|asturias|galicia|bilbao|canarias|baleares|london|paris|miami|florida|california)/,
  care: /(agua|riego|cobertura|sombra|cuidado|necesita)/,
  type: /(palmera|helecho|magnolia|tropical|árbol|planta)/
};

// Location to climate conditions mapping
const LOCATION_MAPPING: Record<string, string[]> = {
  'madrid': ['cantabria', 'continental', 'seco', 'frío'],
  'barcelona': ['cantabria', 'mediterráneo', 'moderado'],
  'valencia': ['baleares', 'mediterráneo', 'cálido'],
  'sevilla': ['baleares', 'cálido', 'seco', 'intenso'],
  'santander': ['cantabria', 'atlántico', 'húmedo', 'fresco'],
  'cantabria': ['cantabria', 'frío', 'húmedo', 'resistente'],
  'asturias': ['cantabria', 'atlántico', 'húmedo'],
  'galicia': ['cantabria', 'atlántico', 'húmedo', 'fresco'],
  'canarias': ['baleares', 'subtropical', 'cálido'],
  'baleares': ['baleares', 'mediterráneo', 'insular']
};

// Care terms mapping
const CARE_MAPPING: Record<string, string[]> = {
  'agua': ['riego', 'húmedo', 'humedad'],
  'riego': ['agua', 'húmedo', 'sequía'],
  'sombra': ['sombreada', 'semisombra', 'filtrada', 'protección'],
  'sol': ['soleada', 'directo', 'pleno']
};

// Synonyms for search expansion
const SYNONYMS: Record<string, string[]> = {
  'sol': ['soleada', 'luz', 'directo', 'pleno'],
  'sombra': ['sombreada', 'semisombra', 'filtrada'],
  'palmera': ['palm', 'arecaceae', 'rhopalostylis', 'brahea', 'sabal'],
  'helecho': ['fern', 'cyathea', 'dicksonia', 'arborescente'],
  'tropical': ['baleares', 'cálido', 'exótico'],
  'frío': ['cantabria', 'resistente', 'heladas']
};

export type ClimateInfo = ReturnType<typeof analyzePostalCodeClimate>;

interface UseAISearchResult {
  filteredPlants: Plant[];
  detectedPostalCode: string;
  climateInfo: ClimateInfo | null;
  /** `fit` es null cuando la planta o la ubicacion no dan para un veredicto. */
  sortedByViability: Array<{ plant: Plant; fit: ClimateFitResult | null }>;
}

// Helper to detect postal codes in query
const detectPostalCode = (query: string): string => {
  const patterns = [
    /\b([0-4][0-9]{4}|5[0-2][0-9]{3})\b/, // Spanish
    /\b([0-9]{5})\b/, // US ZIP
    /\b([A-Z][0-9][A-Z] ?[0-9][A-Z][0-9])\b/i, // Canadian
    /\b([A-Z]{1,2}[0-9]{1,2}[A-Z]? ?[0-9][A-Z]{2})\b/i // UK
  ];
  
  for (const regex of patterns) {
    const match = query.match(regex);
    if (match) return match[1];
  }
  return "";
};

// Helper to get plant types from name
const getPlantTypes = (name: string): string[] => {
  const n = name.toLowerCase();
  const types: string[] = [];
  
  if (/(rhopalostylis|ptychosperma|brahea|sabal|chamaedorea|basselinia|caryota)/.test(n)) {
    types.push('palmera', 'palma', 'tropical');
  }
  if (/(cyathea|dicksonia)/.test(n)) {
    types.push('helecho', 'prehistórico', 'arborescente');
  }
  if (/magnolia/.test(n)) types.push('magnolia', 'árbol', 'flor');
  if (/zamia/.test(n)) types.push('cícada', 'fósil', 'prehistórico');
  
  return types;
};

// Main AI search function
const performAISearch = (
  query: string, 
  plants: Plant[], 
  postalCode: string,
  climate: ClimateInfo | null
): Plant[] => {
  if (!query.trim()) return plants;

  const lowerQuery = query.toLowerCase();
  
  // Antes, con un codigo postal en la consulta se filtraba el catalogo por
  // viabilidad y se devolvia AQUI, saltandose la busqueda por texto: escribir
  // "palmera 28001" ignoraba la palabra "palmera". Ahora la ubicacion ordena,
  // no filtra, asi que la busqueda sigue su curso normal.
  if (HIDE_UNSUITABLE && postalCode && climate) {
    return plants.filter((plant) => {
      const fit = plant.climate ? computeClimateFit(plant.climate, climate) : null;
      return !fit || fit.score >= 4;
    });
  }


  const isLocationQuery = QUERY_PATTERNS.location.test(lowerQuery);
  const isCareQuery = QUERY_PATTERNS.care.test(lowerQuery);
  const isTypeQuery = QUERY_PATTERNS.type.test(lowerQuery);

  return plants.filter(plant => {
    const searchableText = [
      plant.name, plant.commonName, plant.variety,
      plant.description, plant.location, plant.light,
      plant.growthRate, plant.notes
    ].join(' ').toLowerCase();

    const plantTypes = getPlantTypes(plant.name);

    // Type-based matching
    if (isTypeQuery) {
      const typeMatches = [
        lowerQuery.includes('palmera') && plantTypes.includes('palmera'),
        lowerQuery.includes('helecho') && plantTypes.includes('helecho'),
        lowerQuery.includes('magnolia') && plantTypes.includes('magnolia'),
        lowerQuery.includes('tropical') && plantTypes.includes('tropical'),
        lowerQuery.includes('árbol') && (plantTypes.includes('árbol') || plantTypes.includes('arborescente'))
      ];
      if (typeMatches.some(Boolean)) return true;
    }

    // Location-based matching
    if (isLocationQuery) {
      for (const [location, conditions] of Object.entries(LOCATION_MAPPING)) {
        if (lowerQuery.includes(location)) {
          return conditions.some(c => searchableText.includes(c));
        }
      }
    }

    // Care-based matching
    if (isCareQuery) {
      for (const [care, terms] of Object.entries(CARE_MAPPING)) {
        if (lowerQuery.includes(care)) {
          return terms.some(term => searchableText.includes(term));
        }
      }
    }

    // Synonym-based matching
    return lowerQuery.split(' ').some(term => {
      if (searchableText.includes(term)) return true;
      for (const [key, values] of Object.entries(SYNONYMS)) {
        if (term.includes(key) && values.some(s => searchableText.includes(s))) return true;
      }
      return false;
    });
  });
};

export const useAISearch = (
  query: string,
  plants: Plant[],
  isEnabled: boolean
): UseAISearchResult => {
  const cacheRef = useRef(new Map<string, Plant[]>());
  const MAX_CACHE = 50;

  /**
   * La ubicacion que el visitante ya ha activado alimenta el buscador.
   *
   * Antes no lo hacia: este hook ni siquiera importaba `useLocationPreference`,
   * y el clima salia EXCLUSIVAMENTE de un codigo postal TECLEADO dentro de la
   * caja de busqueda. Quien pulsaba "usar mi ubicacion" y luego buscaba no
   * notaba ninguna diferencia, que es justo lo que se esperaba que pasara.
   */
  const { location } = useLocationPreference();

  // Un codigo postal escrito en la consulta es un acto deliberado: manda sobre
  // la ubicacion guardada.
  const postalCode = useMemo(() => detectPostalCode(query), [query]);
  const climate = useMemo(() => {
    if (postalCode) return analyzePostalCodeClimate(postalCode);
    return (location?.climate as LocationClimate | null) ?? null;
  }, [postalCode, location]);

  const effectivePostalCode = postalCode || location?.postalCode || "";

  // Perform AI search with cache
  const filteredPlants = useMemo(() => {
    if (!query.trim()) return plants;

    const cacheKey = `${isEnabled ? 'ai' : 'basic'}:${query}:${plants.length}`;
    const cached = cacheRef.current.get(cacheKey);
    if (cached) return cached;
    
    let result: Plant[];
    if (isEnabled) {
      result = performAISearch(query, plants, postalCode, climate);
    } else {
      // Use fuzzy search for basic mode
      const searchable = plants.map(p => ({
        id: p.id,
        fields: [p.name, p.commonName, p.variety || "", p.description, p.plantGroup || "", p.location],
        _plant: p,
      }));
      const fuzzyResults = fuzzySearch(searchable, query, 200);
      result = fuzzyResults.map((r) => (r.item as SearchableItem & { _plant: Plant })._plant);
    }

    if (cacheRef.current.size >= MAX_CACHE) {
      const firstKey = cacheRef.current.keys().next().value;
      if (firstKey !== undefined) cacheRef.current.delete(firstKey);
    }
    cacheRef.current.set(cacheKey, result);
    return result;
  }, [query, plants, isEnabled, postalCode, climate]);

  /**
   * Orden por adaptacion real a la zona.
   *
   * Antes esto llamaba a `calculateViability`, que deducia la resistencia de
   * cada planta buscando trozos de su NOMBRE (`includes('Brahea')`) sobre cinco
   * grupos de palabras clave. De las 45 plantas del catalogo, 29 no casan con
   * ninguno y caian a un tipo por defecto sin reglas: todos sus factores
   * quedaban en 5 y el "orden por viabilidad" era practicamente arbitrario --
   * incluidas las palmeras mas resistentes al frio, que son las que buscaria
   * alguien del norte.
   *
   * Ahora usa el mismo motor que la ficha, con las variables reales de cada
   * planta. Las que no se pueden valorar (sin datos climaticos, o sin ubicacion)
   * no se inventan: se quedan al final conservando su orden de relevancia.
   */
  const sortedByViability = useMemo(() => {
    if (!isEnabled || !query.trim() || !filteredPlants.length) return [];

    return filteredPlants
      .map((plant, index) => ({
        plant,
        index,
        fit: plant.climate ? computeClimateFit(plant.climate, climate) : null,
      }))
      .sort((a, b) => {
        if (a.fit && b.fit) return b.fit.score - a.fit.score;
        if (a.fit) return -1;
        if (b.fit) return 1;
        return a.index - b.index;
      })
      .map(({ plant, fit }) => ({ plant, fit }));
  }, [filteredPlants, isEnabled, query, climate]);

  return {
    filteredPlants,
    detectedPostalCode: effectivePostalCode,
    climateInfo: climate,
    sortedByViability
  };
};

export const isCareQuery = (query: string): boolean => 
  QUERY_PATTERNS.care.test(query.toLowerCase());
