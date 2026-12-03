import { useMutation } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';

// ============ INPUT TYPES ============
export interface RecommendFilters {
  exposure?: string[];
  water?: 'low' | 'medium' | 'high';
  humidity?: 'low' | 'medium' | 'high';
  climate_zones?: string[];
  min_temp_c?: number;
  plant_type?: string[];
  difficulty?: 'easy' | 'intermediate' | 'advanced';
  growth_rate?: 'slow' | 'medium' | 'fast';
  plant_use?: string[];
  rarity?: 'low' | 'medium' | 'high';
  price_max?: number;
}

export interface CatalogPlant {
  id: string;
  name: string;
  scientific_name?: string | null;
  plant_type?: string | null;
  exposure?: string[] | null;
  growth_rate?: string | null;
  climate_zones?: string[] | null;
  min_temp_c?: number | null;
  water?: string | null;
  humidity?: string | null;
  plant_use?: string[] | null;
  rarity?: string | null;
  difficulty?: string | null;
  price?: number;
  images?: string[] | null;
}

export interface RecommendInput {
  user_prompt?: string;
  filters?: RecommendFilters;
  catalog_subset?: CatalogPlant[];
}

// ============ VIABILITY TYPES ============
export interface ViabilityFactors {
  globalViability: number;
  coldResistance: number;
  humidityTolerance: number;
  clayAdaptation: number;
  sunExposure: number;
  pestResistance: number;
}

export interface ViabilityResult {
  totalScore: number;
  factors: ViabilityFactors;
  recommendation: string;
}

// ============ OUTPUT TYPES ============
export interface PlantRecommendation {
  plant_id: string;
  fit_score: number;
  reasoning: string;
  tradeoffs: string;
  viability: ViabilityResult;
}

export interface RecommendOutput {
  recommendations: PlantRecommendation[];
  confidence: 'low' | 'medium' | 'high';
  no_good_match: boolean;
}

/**
 * Error del recomendador que CONSERVA el codigo que devuelve la funcion.
 *
 * `supabase.functions.invoke` tira el cuerpo de cualquier respuesta no-2xx:
 * `FunctionsHttpError.message` es siempre la cadena fija "Edge Function
 * returned a non-2xx status code". El cuerpo sigue ahi, pero solo en
 * `error.context`, que es la `Response` cruda.
 *
 * Importa porque la funcion devuelve a proposito un 503 con
 * `AI_NOT_CONFIGURED` para que el front pueda esconder el recomendador en vez
 * de ensenar un error (ver `supabase/functions/_shared/ai.ts`). Ese contrato
 * estaba escrito solo en el lado del servidor: el codigo no aparecia en una
 * sola linea de `src/`, asi que el comprador veia la caja roja con el mensaje
 * generico de supabase-js.
 */
export class RecommendError extends Error {
  readonly code?: string;
  readonly status?: number;

  constructor(message: string, code?: string, status?: number) {
    super(message);
    this.name = 'RecommendError';
    this.code = code;
    this.status = status;
  }
}

export const useRecommendPlants = () => {
  return useMutation<RecommendOutput, RecommendError, RecommendInput>({
    mutationFn: async (input: RecommendInput): Promise<RecommendOutput> => {
      const { data, error } = await supabase.functions.invoke('recommend-plants', {
        body: input,
      });

      if (error) {
        const respuesta = (error as { context?: Response }).context;
        let codigo: string | undefined;
        let mensaje = error.message || 'Failed to get recommendations';

        if (respuesta && typeof respuesta.json === 'function') {
          try {
            const cuerpo = await respuesta.json();
            if (typeof cuerpo?.error === 'string') codigo = cuerpo.error;
            if (typeof cuerpo?.message === 'string') mensaje = cuerpo.message;
          } catch {
            // Cuerpo ilegible: nos quedamos con el mensaje generico.
          }
        }

        throw new RecommendError(mensaje, codigo, respuesta?.status);
      }

      return data as RecommendOutput;
    },
  });
};