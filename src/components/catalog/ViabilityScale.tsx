import { useState } from "react";
import { ChevronDown, ChevronUp } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible";
import { Button } from "@/components/ui/button";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { cn } from "@/lib/utils";
import { VERDICT_LABELS, type ClimateFitResult } from "@/utils/climateFitEngine";

/**
 * Ficha de adaptacion de una planta dentro de los resultados de busqueda.
 *
 * Antes mostraba los seis factores de `calculateViability`, que no miraba ni un
 * dato climatico de la planta: los deducia de su nombre. Los rotulos eran
 * especificos ("Adaptacion al suelo arcilloso humedo") para numeros que no
 * sabian nada de suelo.
 *
 * Ahora recibe el resultado del motor de adaptacion -- el mismo de la ficha de
 * producto -- y, cuando no hay veredicto, lo dice en vez de pintar un numero.
 */

interface ViabilityScaleProps {
  fit: ClimateFitResult | null;
  plantName: string;
}

const ViabilityScale = ({ fit, plantName }: ViabilityScaleProps) => {
  const [isOpen, setIsOpen] = useState(false);

  const scoreColor = (score: number) =>
    score >= 8 ? "text-success-muted-foreground"
    : score >= 6 ? "text-warning-muted-foreground"
    : score >= 4 ? "text-caution-muted-foreground"
    : "text-danger-muted-foreground";

  const scoreBackground = (score: number) =>
    score >= 8 ? "bg-success-muted"
    : score >= 6 ? "bg-warning-muted"
    : score >= 4 ? "bg-caution-muted"
    : "bg-danger-muted";

  if (!fit) {
    return (
      <Card className="mb-4 bg-card/90 backdrop-blur-sm">
        <CardHeader className="pb-3">
          <CardTitle className="text-lg flex items-center justify-between gap-3">
            <span>{plantName}</span>
            <span className="px-3 py-1 rounded-full text-xs bg-muted text-muted-foreground whitespace-nowrap">
              Sin datos
            </span>
          </CardTitle>
          <p className="text-sm text-muted-foreground mt-1">
            No hay datos climáticos suficientes de esta especie para decir cómo le iría en tu zona.
          </p>
        </CardHeader>
      </Card>
    );
  }

  return (
    <Card className="mb-4 bg-card/90 backdrop-blur-sm">
      <Collapsible open={isOpen} onOpenChange={setIsOpen}>
        <CardHeader className="pb-3">
          <div className="flex items-center justify-between">
            <div className="flex-1">
              <CardTitle className="text-lg flex items-center justify-between gap-3">
                <span>{plantName}</span>
                <div
                  className={cn(
                    "px-3 py-1 rounded-full text-sm whitespace-nowrap",
                    scoreBackground(fit.score),
                    scoreColor(fit.score)
                  )}
                >
                  {fit.score.toFixed(1)}/10
                </div>
              </CardTitle>
              <p className="text-sm text-muted-foreground mt-1">
                {VERDICT_LABELS[fit.verdict]}
                {fit.plantMinTempC !== null && fit.locationMinTempC !== null && (
                  <span className="text-xs">
                    {" "}· tolera {fit.plantMinTempC}°C, tu zona baja a {fit.locationMinTempC}°C
                  </span>
                )}
              </p>
            </div>
            <CollapsibleTrigger asChild>
              <Button variant="ghost" size="sm" className="ml-2">
                {isOpen ? <ChevronUp className="h-4 w-4" /> : <ChevronDown className="h-4 w-4" />}
                <span className="sr-only">{isOpen ? "Ocultar detalles" : "Ver detalles"}</span>
              </Button>
            </CollapsibleTrigger>
          </div>
        </CardHeader>

        <CollapsibleContent>
          <CardContent>
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead className="text-left">Factor</TableHead>
                  <TableHead className="text-center w-20">Valor</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {fit.factors.map((factor) => (
                  <TableRow key={factor.key} className={cn(!factor.counted && "opacity-50")}>
                    <TableCell className="font-medium">
                      <Tooltip>
                        <TooltipTrigger asChild>
                          <span className="cursor-help">
                            {factor.label}
                            {!factor.counted && (
                              <span className="text-[10px] italic ml-1">(no cuenta)</span>
                            )}
                          </span>
                        </TooltipTrigger>
                        <TooltipContent className="max-w-[260px]">
                          <p className="text-xs">{factor.detail}</p>
                        </TooltipContent>
                      </Tooltip>
                    </TableCell>
                    <TableCell className="text-center">
                      <span className={scoreColor(factor.score)}>{factor.score.toFixed(1)}</span>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>

            {fit.coverage < 100 && (
              <p className="text-xs text-muted-foreground mt-3">
                Valoración parcial: se ha podido evaluar el {fit.coverage}% del cálculo con los
                datos de esta especie.
              </p>
            )}
          </CardContent>
        </CollapsibleContent>
      </Collapsible>
    </Card>
  );
};

export default ViabilityScale;
