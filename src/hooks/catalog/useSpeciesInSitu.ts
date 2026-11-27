import { useQuery } from "@tanstack/react-query";
import {
  resolverTaxon,
  detalleTaxon,
  fotosLicenciadas,
  observacionesDeCampo,
  type DetalleTaxon,
  type FotoLicenciada,
  type ObservacionCampo,
  type TaxonResumen,
} from "@/lib/inaturalist";
import { INATURALIST } from "@/config/store";

/**
 * Datos de campo de una especie, traídos de iNaturalist.
 *
 * Tres decisiones que conviene conocer antes de tocar esto:
 *
 * 1. **Va detrás de un interruptor** (`INATURALIST.enabled`). Mientras esté
 *    apagado el hook no sale a la red siquiera, así que el código puede viajar
 *    a producción sin que la funcionalidad esté viva.
 *
 * 2. **Caché larga a propósito.** iNaturalist limita a unas 60 peticiones por
 *    minuto y no pide clave; una tienda que consulte en cada render acabaría
 *    estrangulada. Un día de `staleTime` es razonable: una especie no cambia de
 *    sitio.
 *
 * 3. **Nunca bloquea la ficha.** Cualquier fallo devuelve null y la sección no
 *    se pinta. Es información que añade, no información de la que dependa una
 *    compra.
 */

export interface SpeciesInSitu {
  taxon: TaxonResumen;
  detalle: DetalleTaxon | null;
  fotos: FotoLicenciada[];
  observaciones: ObservacionCampo[];
}

/**
 * @param scientificName nombre científico de la planta (`plants.scientific_name`)
 * @param taxonId si ya se conoce el taxón, se ahorra la búsqueda por nombre.
 *   La búsqueda por nombre falla en 6 de las 45 especies del catálogo, así que
 *   guardar el id resuelto es lo que acabará haciendo esto fiable.
 */
export function useSpeciesInSitu(
  scientificName: string | undefined,
  taxonId?: number | null
) {
  return useQuery<SpeciesInSitu | null>({
    queryKey: ["inaturalist", scientificName, taxonId],
    enabled: INATURALIST.enabled && (!!scientificName || !!taxonId),
    staleTime: 24 * 60 * 60 * 1000,
    gcTime: 24 * 60 * 60 * 1000,
    retry: false,
    queryFn: async ({ signal }) => {
      const taxon = taxonId
        ? { id: taxonId, nombreCientifico: scientificName ?? "", nombreComun: null, rango: "species", observaciones: 0, wikipediaUrl: null }
        : await resolverTaxon(scientificName!, signal);

      if (!taxon) return null;

      // En paralelo: ninguna depende de las otras y así la sección aparece de una vez
      const [detalle, fotos, observaciones] = await Promise.all([
        detalleTaxon(taxon.id, signal),
        fotosLicenciadas(taxon.id, INATURALIST.maxPhotos, signal),
        observacionesDeCampo(taxon.id, INATURALIST.maxObservations, signal),
      ]);

      // Sin fotos utilizables ni lugares no hay nada que enseñar. Pasa en 12 de
      // las 45 especies, las más raras: pocas observaciones y casi todas con
      // licencia no comercial.
      if (!fotos.length && !detalle?.lugaresNativos.length && !observaciones.length) {
        return null;
      }

      return { taxon, detalle, fotos, observaciones };
    },
  });
}
