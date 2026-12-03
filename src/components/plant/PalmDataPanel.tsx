import { useMemo } from "react";
import { useTranslation } from "react-i18next";
import { TreePalm } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { cn } from "@/lib/utils";
import { useSpeciesInSitu } from "@/hooks/catalog/useSpeciesInSitu";
import type { Plant } from "@/data/plants";
import type { PlantDetailData } from "@/data/plantDetailData";

/**
 * Columna de datos de la especie, en el margen derecho de la ficha de palmera.
 *
 * Qué es y qué NO es. Esto habla de la ESPECIE: cómo es la planta y de dónde
 * viene. No habla de la unidad que se vende (eso es la galería y el bloque de
 * compra) ni de si sobrevive en el jardín del comprador (eso es
 * `ClimateFitWidget`). Son tres preguntas distintas y la ficha tiene que poder
 * responderlas sin contradecirse.
 *
 * Reglas que no se rompen:
 *
 * 1. **Una fila sin dato no se pinta.** Un hueco en una tabla de datos se lee
 *    como algo roto, no como algo que falta. Si una sección entera se queda
 *    sin filas, desaparece; si se quedan las dos, el panel devuelve null.
 *    `geonoma-undata` es exactamente ese caso: es la única fila del catálogo
 *    sin `min_temp_c`, `origin_country`, `mature_height` ni `plant_use`.
 *
 * 2. **El panel entra por `plant_type === "palm"`, no por `plantGroup`.**
 *    `plantGroup` es la etiqueta en castellano y sirve para pintar; condicionar
 *    comportamiento a la cadena "Palmeras" ata la lógica a una decisión de
 *    presentación. Es la misma clase de error que el slug contra el UUID, que
 *    ya ha mordido dos veces a este repositorio.
 *
 * 3. **Nada sale de Palmpedia.** Su página dice expresamente que su artículo no
 *    se copia ni se reescribe con IA. De ahí viene la forma de la columna y
 *    nada más: los datos salen de la base de la tienda y, el estado de
 *    conservación, de iNaturalist, que ya se descargaba y no se pintaba.
 *
 * 4. **El estado de conservación va en caja neutra.** Un semáforo de color por
 *    categoría reproduce el código de la UICN y, junto a un precio, se lee como
 *    un juicio comercial sobre la planta. Solo las categorías de extinción
 *    llevan tratamiento distinto, porque ahí la neutralidad sí desinforma.
 */

/** Categorías UICN en las que el matiz importa más que la neutralidad. */
const CATEGORIAS_GRAVES = new Set([
  "critically endangered",
  "extinct in the wild",
  "extinct",
]);

/**
 * `conservation_status.status_name` de iNaturalist llega en minúsculas y en
 * inglés. Se normaliza contra esta lista para poder traducirlo; lo que no
 * encaje se pinta tal cual en vez de desaparecer.
 */
const CLAVES_IUCN: Record<string, string> = {
  "least concern": "leastConcern",
  "near threatened": "nearThreatened",
  vulnerable: "vulnerable",
  endangered: "endangered",
  "critically endangered": "criticallyEndangered",
  "extinct in the wild": "extinctInTheWild",
  extinct: "extinct",
  "data deficient": "dataDeficient",
  "not evaluated": "notEvaluated",
};

/**
 * `plants.origin_country` guarda un codigo ISO de dos letras y
 * `plants.origin_region` texto libre SIEMPRE en castellano. Unirlos a pelo
 * daba "NZ, Nueva Zelanda" --un codigo y un nombre, y en castellano aunque la
 * tienda este en ingles--. `Intl.DisplayNames` lo resuelve sin tabla propia:
 * el catalogo de paises del navegador ya esta traducido.
 */
function nombrePais(codigo: string | undefined, idioma: string): string | null {
  if (!codigo || !/^[A-Za-z]{2}$/.test(codigo.trim())) return codigo?.trim() || null;
  try {
    return new Intl.DisplayNames([idioma], { type: "region" }).of(codigo.trim().toUpperCase()) ?? null;
  } catch {
    return codigo.trim();
  }
}

/**
 * La region solo aporta si dice algo que el pais no diga ya. Se compara contra
 * el nombre del pais en los dos idiomas porque la region esta en castellano y
 * la ficha puede estar en ingles.
 */
function regionUtil(region: string | undefined, codigo: string | undefined): string | null {
  const limpia = region?.trim();
  if (!limpia) return null;
  const nombres = ["es", "en"]
    .map((l) => nombrePais(codigo, l))
    .filter(Boolean)
    .map((n) => n!.toLowerCase());
  return nombres.includes(limpia.toLowerCase()) ? null : limpia;
}

/**
 * Si el panel no va a pintar nada, la ficha no debe reservarle la columna: una
 * rejilla de 8/12 con la pista de la derecha vacia deja un hueco que se lee
 * como un fallo de carga. Por eso la decision de maquetar a dos pistas la toma
 * la ficha ANTES de montar el panel, y con esto.
 *
 * Mira solo los datos SINCRONOS. El estado de conservacion llega por red mas
 * tarde; si entrase en la cuenta, la ficha pasaria de una columna a dos a
 * mitad de carga.
 */
export function hayDatosDeEspecie(plant: Plant, detail?: PlantDetailData): boolean {
  const familia = detail?.family;
  return Boolean(
    plant.scientificName ||
      (familia && familia.toLowerCase() !== "palm") ||
      (plant.commonName && plant.commonName !== plant.name) ||
      plant.variety ||
      plant.growthRate ||
      detail?.height ||
      detail?.width ||
      detail?.habitat ||
      detail?.origin ||
      detail?.originCountry ||
      detail?.originRegion,
  );
}

interface Fila {
  etiqueta: string;
  valor: string;
  /** Para cifras: evita que las columnas bailen al cambiar de ficha. */
  cifra?: boolean;
}

interface PalmDataPanelProps {
  plant: Plant;
  detail?: PlantDetailData;
  className?: string;
}

function Rotulo({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex items-center gap-3 mb-3">
      <span className="text-[10px] font-semibold uppercase tracking-[0.18em] text-etiqueta">
        {children}
      </span>
      <span className="h-px flex-1 bg-border" />
    </div>
  );
}

function Filas({ filas }: { filas: Fila[] }) {
  return (
    <dl className="space-y-2.5">
      {filas.map((f) => (
        <div key={f.etiqueta} className="grid grid-cols-[6.5rem_1fr] gap-x-3 gap-y-0.5">
          <dt className="text-[10px] font-semibold uppercase tracking-[0.14em] text-etiqueta pt-0.5">
            {f.etiqueta}
          </dt>
          <dd className={cn("text-sm text-foreground leading-snug", f.cifra && "tabular-nums")}>
            {f.valor}
          </dd>
        </div>
      ))}
    </dl>
  );
}

const PalmDataPanel = ({ plant, detail, className }: PalmDataPanelProps) => {
  const { t, i18n } = useTranslation();
  const idioma = i18n.language?.startsWith("en") ? "en" : "es";

  // Mismo `queryKey` que la sección «Así crece en su sitio», así que esto no
  // añade ni una petición: react-query sirve la entrada que ya está en caché.
  const { data: enSuSitio } = useSpeciesInSitu(plant.inaturalistTaxonId);
  const estado = enSuSitio?.detalle?.estadoConservacion ?? null;

  const conservacion = useMemo(() => {
    if (!estado) return null;
    const normalizado = estado.trim().toLowerCase();
    const clave = CLAVES_IUCN[normalizado];
    return {
      texto: clave ? t(`palmPanel.iucn.${clave}`) : estado,
      grave: CATEGORIAS_GRAVES.has(normalizado),
    };
  }, [estado, t]);

  const identificacion = useMemo<Fila[]>(() => {
    const filas: Fila[] = [];
    const familia = detail?.family;
    // `plant_type` ("palm") no es una familia botánica. `usePlant` cae a él
    // cuando `family` está vacía, y ahí sí importa la diferencia.
    if (familia && familia.toLowerCase() !== "palm") {
      filas.push({ etiqueta: t("palmPanel.labels.family"), valor: familia });
    }
    if (plant.commonName && plant.commonName !== plant.name) {
      filas.push({ etiqueta: t("palmPanel.labels.commonName"), valor: plant.commonName });
    }
    if (plant.variety) {
      filas.push({ etiqueta: t("palmPanel.labels.variety"), valor: plant.variety });
    }
    return filas;
  }, [detail?.family, plant.commonName, plant.name, plant.variety, t]);

  const datosClave = useMemo<Fila[]>(() => {
    const filas: Fila[] = [];
    if (detail?.height) {
      filas.push({ etiqueta: t("palmPanel.labels.height"), valor: detail.height, cifra: true });
    }
    if (detail?.width) {
      filas.push({ etiqueta: t("palmPanel.labels.width"), valor: detail.width, cifra: true });
    }
    if (plant.growthRate) {
      filas.push({ etiqueta: t("palmPanel.labels.growth"), valor: plant.growthRate });
    }
    if (detail?.habitat) {
      filas.push({ etiqueta: t("palmPanel.labels.habitat"), valor: detail.habitat });
    }
    const pais = nombrePais(detail?.originCountry, idioma);
    const region = regionUtil(detail?.originRegion, detail?.originCountry);
    const origen = [pais, region].filter(Boolean).join(" · ") || detail?.origin;
    if (origen) {
      filas.push({ etiqueta: t("palmPanel.labels.origin"), valor: origen });
    }
    return filas;
  }, [
    detail?.height,
    detail?.width,
    detail?.habitat,
    detail?.origin,
    detail?.originCountry,
    detail?.originRegion,
    idioma,
    plant.growthRate,
    t,
  ]);

  const tieneCientifico = Boolean(plant.scientificName);
  const hayIdentificacion = tieneCientifico || Boolean(conservacion) || identificacion.length > 0;

  // Sin una sola fila no hay panel. Una tarjeta vacía con su título puesto se
  // lee como un fallo de carga.
  if (!hayIdentificacion && datosClave.length === 0) return null;

  return (
    <Card className={cn("rounded-lg shadow-sm", className)}>
      <CardHeader className="pb-3">
        <CardTitle className="text-base flex items-center gap-2">
          <TreePalm className="h-4 w-4 text-primary shrink-0" />
          <span>{t("palmPanel.title")}</span>
        </CardTitle>
      </CardHeader>

      <CardContent className="space-y-5">
        {hayIdentificacion && (
          <section>
            <Rotulo>{t("palmPanel.sections.identification")}</Rotulo>

            {tieneCientifico && (
              <p className="text-base italic text-foreground leading-snug mb-2">
                {plant.scientificName}
              </p>
            )}

            {conservacion && (
              <p
                className={cn(
                  "inline-flex items-center rounded-md border px-2 py-0.5 text-[11px] mb-3",
                  conservacion.grave
                    ? "border-destructive/30 bg-destructive/10 text-destructive"
                    : "border-border bg-muted/40 text-foreground",
                )}
              >
                {conservacion.texto}
              </p>
            )}

            {identificacion.length > 0 && <Filas filas={identificacion} />}
          </section>
        )}

        {datosClave.length > 0 && (
          <section className={cn(hayIdentificacion && "border-t border-border pt-5")}>
            <Rotulo>{t("palmPanel.sections.keyFacts")}</Rotulo>
            <Filas filas={datosClave} />
          </section>
        )}

        <p className="border-t border-border pt-3 text-[10px] leading-tight text-muted-foreground">
          {t("palmPanel.footnote")}
        </p>
      </CardContent>
    </Card>
  );
};

export default PalmDataPanel;
