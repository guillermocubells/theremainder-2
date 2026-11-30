import { useQuery } from "@tanstack/react-query";
import { useTranslation } from "react-i18next";
import {
  taxonCompleto,
  fotosLicenciadas,
  observacionesDeCampo,
  idiomaApi,
  type DetalleTaxon,
  type FotoLicenciada,
  type ObservacionCampo,
  type TaxonResumen,
} from "@/lib/inaturalist";
import { INATURALIST } from "@/config/store";

/**
 * Datos de campo de una especie, traídos de iNaturalist.
 *
 * Cuatro decisiones que conviene conocer antes de tocar esto:
 *
 * 1. **Entra por id guardado, nunca por nombre.** El taxón se resuelve una vez
 *    fuera de la web, con revisión humana, y se guarda en
 *    `plants.inaturalist_taxon_id`. Si una planta no lo tiene, la sección no
 *    aparece. Buscar por nombre desde la ficha devolvía el género cuando la
 *    especie no existía en su base — fotos de otra planta junto al botón de
 *    comprar. Ver la cabecera de `@/lib/inaturalist`.
 *
 * 2. **Va detrás de un interruptor** (`INATURALIST.enabled`). Apagado, el hook
 *    no sale a la red siquiera.
 *
 * 3. **Caché larga a propósito.** iNaturalist limita a unas 60 peticiones por
 *    minuto y no pide clave; una tienda que consulte en cada render acabaría
 *    estrangulada. Un día de `staleTime` es razonable: una especie no cambia de
 *    sitio.
 *
 * 4. **Nunca bloquea la ficha.** Cualquier fallo devuelve null y la sección no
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
 * @param taxonId `plants.inaturalist_taxon_id`.
 *   `null`/`undefined` = sin resolver todavía; `0` = comprobado y sin taxón en
 *   iNaturalist. En los dos casos no se consulta nada y la sección no aparece.
 */
export function useSpeciesInSitu(taxonId: number | null | undefined) {
  const { i18n } = useTranslation();
  const idioma = idiomaApi(i18n.language);
  const idUtil = typeof taxonId === "number" && Number.isInteger(taxonId) && taxonId > 0;

  return useQuery<SpeciesInSitu | null>({
    // El idioma entra en la clave: si no, al cambiar de idioma se seguiría
    // sirviendo el texto cacheado del anterior durante 24 h.
    queryKey: ["inaturalist", taxonId, idioma],
    enabled: INATURALIST.enabled && idUtil,
    staleTime: 24 * 60 * 60 * 1000,
    gcTime: 24 * 60 * 60 * 1000,
    retry: false,
    queryFn: async ({ signal }) => {
      // En paralelo: ninguna depende de las otras y así la sección aparece de
      // una vez en lugar de por partes.
      const [completo, fotos, observaciones] = await Promise.all([
        taxonCompleto(taxonId!, idioma, signal),
        fotosLicenciadas(taxonId!, INATURALIST.maxPhotos, signal),
        observacionesDeCampo(taxonId!, INATURALIST.maxObservations, signal),
      ]);

      // Sin taxón no hay nada que encabezar la sección, aunque hubiese fotos.
      if (!completo) return null;

      // Sin fotos utilizables ni lugares ni observaciones no hay nada que
      // enseñar. Pasa en las especies más raras: pocas observaciones y casi
      // todas con licencia no comercial.
      if (!fotos.length && !completo.detalle.lugaresNativos.length && !observaciones.length) {
        return null;
      }

      return { taxon: completo.taxon, detalle: completo.detalle, fotos, observaciones };
    },
  });
}
