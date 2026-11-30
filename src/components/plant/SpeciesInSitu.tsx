import { useState } from "react";
import { MapPin, CalendarDays, ExternalLink, Globe2, Camera } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/utils";
import { useSpeciesInSitu } from "@/hooks/catalog/useSpeciesInSitu";
import { ETIQUETA_LICENCIA, type FotoLicenciada } from "@/lib/inaturalist";

/**
 * «Así crece en su sitio»: la especie fotografiada en campo, dónde es nativa y
 * dónde se ha observado, con datos de iNaturalist.
 *
 * Para una tienda de plantas raras esto hace un trabajo que una foto de vivero
 * no puede hacer: enseña la planta adulta, en su hábitat, fotografiada por
 * alguien que estuvo allí. Y de paso resuelve un problema propio: 108 de las
 * 129 fotos autoalojadas del catálogo vienen de viveros, foros y blogs sin
 * licencia conocida.
 *
 * REGLA QUE NO SE PUEDE ROMPER: toda foto va con su atribución y su licencia a
 * la vista. cc-by y cc-by-sa lo exigen, y sin eso usar la foto en una tienda
 * no es legal. Por eso el pie no es decoración: es la condición de uso.
 */

interface SpeciesInSituProps {
  /**
   * `plants.inaturalist_taxon_id`, resuelto y revisado fuera de la web.
   * Sin él no se consulta nada: ver la cabecera de `@/lib/inaturalist`.
   */
  taxonId: number | null | undefined;
  className?: string;
}

function PieDeFoto({ foto }: { foto: FotoLicenciada }) {
  return (
    <figcaption className="mt-1 text-[10px] leading-tight text-muted-foreground">
      {/* Dos lineas, no una. Con `truncate` la atribucion de una cc-by se
          cortaba a media frase ("(c) Archer Jones, some rights rese…") y el
          credito es la condicion de uso de la foto, no un pie decorativo. */}
      <span className="block line-clamp-2" title={foto.atribucion}>
        {foto.atribucion}
      </span>
      <span className="text-[9px] opacity-80">{ETIQUETA_LICENCIA[foto.licencia]}</span>
    </figcaption>
  );
}

function Foto({ foto }: { foto: FotoLicenciada }) {
  const [cargada, setCargada] = useState(false);

  return (
    <figure className="min-w-0">
      <a
        href={foto.observacionUrl ?? "#"}
        target="_blank"
        rel="noopener noreferrer"
        className="block overflow-hidden rounded-md border border-border bg-muted"
        title={[foto.lugar, foto.fecha].filter(Boolean).join(" · ") || "Ver observación"}
      >
        {!cargada && <Skeleton className="aspect-square w-full" />}
        <img
          src={foto.url}
          alt={`${foto.lugar ? `Observada en ${foto.lugar}` : "Observación de campo"}`}
          loading="lazy"
          onLoad={() => setCargada(true)}
          className={cn(
            "aspect-square w-full object-cover transition-opacity duration-300",
            cargada ? "opacity-100" : "opacity-0"
          )}
        />
      </a>
      <PieDeFoto foto={foto} />
    </figure>
  );
}

const SpeciesInSitu = ({ taxonId, className }: SpeciesInSituProps) => {
  const { data, isLoading } = useSpeciesInSitu(taxonId);

  if (isLoading) {
    return (
      <Card className={className}>
        <CardHeader className="pb-2">
          <Skeleton className="h-5 w-56" />
        </CardHeader>
        <CardContent className="space-y-3">
          <Skeleton className="h-3 w-full" />
          <div className="grid grid-cols-3 gap-2 sm:grid-cols-6">
            {Array.from({ length: 6 }).map((_, i) => (
              <Skeleton key={i} className="aspect-square w-full rounded-md" />
            ))}
          </div>
        </CardContent>
      </Card>
    );
  }

  // Sin datos no se pinta nada: es informacion que suma, no de la que dependa
  // la compra. Caen aqui las que no tienen taxon guardado y las que lo tienen
  // pero sin nada reutilizable -- las mas raras del catalogo.
  if (!data) return null;

  const { taxon, detalle, fotos, observaciones } = data;
  const nativos = detalle?.lugaresNativos.slice(0, 6) ?? [];

  return (
    <Card className={className} role="region" aria-label="La especie en su hábitat">
      <CardHeader className="pb-2">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <CardTitle className="text-base flex items-center gap-2">
            <Globe2 className="h-4 w-4 text-primary" aria-hidden="true" />
            Así crece en su sitio
          </CardTitle>
          {taxon.observaciones > 0 && (
            <span className="text-[11px] text-muted-foreground">
              {taxon.observaciones.toLocaleString("es-ES")} observaciones registradas
            </span>
          )}
        </div>
        {taxon.nombreComun && (
          <p className="text-xs text-muted-foreground mt-0.5">
            También conocida como <em>{taxon.nombreComun}</em>
          </p>
        )}
      </CardHeader>

      <CardContent className="space-y-4">
        {detalle?.resumenWikipedia && (
          <p className="text-sm leading-relaxed text-muted-foreground">
            {detalle.resumenWikipedia.length > 320
              ? `${detalle.resumenWikipedia.slice(0, 320).trim()}…`
              : detalle.resumenWikipedia}
          </p>
        )}

        {nativos.length > 0 && (
          <div>
            <p className="mb-1.5 text-xs font-medium text-foreground flex items-center gap-1.5">
              <MapPin className="h-3.5 w-3.5 text-primary" aria-hidden="true" />
              Nativa de
            </p>
            <div className="flex flex-wrap gap-1.5">
              {nativos.map((l) => (
                <Badge key={l.nombre} variant="outline" className="text-[10px]">
                  {l.nombre}
                  {l.establecimiento === "endemic" && " (endémica)"}
                </Badge>
              ))}
            </div>
          </div>
        )}

        {fotos.length > 0 && (
          <div>
            <p className="mb-2 text-xs font-medium text-foreground flex items-center gap-1.5">
              <Camera className="h-3.5 w-3.5 text-primary" aria-hidden="true" />
              Fotografiada en campo
            </p>
            <div className="grid grid-cols-3 gap-2 sm:grid-cols-6">
              {fotos.map((f) => (
                <Foto key={f.id} foto={f} />
              ))}
            </div>
          </div>
        )}

        {observaciones.length > 0 && (
          <div>
            <p className="mb-1.5 text-xs font-medium text-foreground flex items-center gap-1.5">
              <CalendarDays className="h-3.5 w-3.5 text-primary" aria-hidden="true" />
              Observaciones recientes
            </p>
            <ul className="space-y-1">
              {observaciones.map((o) => (
                <li key={o.id} className="text-xs text-muted-foreground">
                  <a
                    href={o.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="hover:text-foreground transition-colors"
                  >
                    {o.lugar || "Ubicación sin precisar"}
                    {o.fecha && ` · ${o.fecha}`}
                    {o.observador && ` · ${o.observador}`}
                  </a>
                </li>
              ))}
            </ul>
          </div>
        )}

        <p className="flex items-center gap-1.5 border-t border-border pt-2 text-[10px] text-muted-foreground">
          <ExternalLink className="h-3 w-3" aria-hidden="true" />
          Datos y fotografías de{" "}
          <a
            href={`https://www.inaturalist.org/taxa/${taxon.id}`}
            target="_blank"
            rel="noopener noreferrer"
            className="underline hover:text-foreground"
          >
            iNaturalist
          </a>
          . Solo se muestran imágenes con licencia que permite uso comercial.
        </p>
      </CardContent>
    </Card>
  );
};

export default SpeciesInSitu;
