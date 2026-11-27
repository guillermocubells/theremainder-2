import {
  Thermometer,
  Droplets,
  Sun,
  ShieldCheck,
  ShieldAlert,
  ShieldQuestion,
  AlertTriangle,
  Info,
  TrendingUp,
  MapPin,
  Snowflake,
  Home,
  Trees,
} from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Progress } from "@/components/ui/progress";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/utils";
import { useClimateFit } from "@/hooks/catalog";
import { useLocationPreference } from "@/hooks/shared";
import LocationEmptyState from "@/components/location/LocationEmptyState";
import LocationSelector from "@/components/search/LocationSelector";
import {
  FACTOR_LABELS,
  VERDICT_LABELS,
  type ClimateFitFactor,
  type ClimateFitResult,
  type ClimateFitWarning,
  type FactorKey,
  type FitVerdict,
} from "@/utils/climateFitEngine";

/**
 * Tarjeta de adaptacion climatica de la ficha de producto.
 *
 * Antes pintaba 0,0 sobre 10 y "Adaptacion dificil, no recomendado" para todas
 * las plantas, porque el hook devolvia `score: 0` cuando no encontraba datos
 * (y nunca encontraba: se le pasaba el slug a una columna UUID y las tablas que
 * leia estaban vacias). Un cero se lee como un veredicto malo, no como un hueco.
 *
 * Regla de esta tarjeta: si no hay veredicto, no hay numero. El estado de "no
 * podemos valorarlo" es un estado de primera clase, con su propio texto.
 */

// ── Anillo de puntuacion ─────────────────────────────────────────────

function ScoreRing({ score, size = 72 }: { score: number; size?: number }) {
  const pct = Math.min(Math.max(score, 0), 10);
  const radius = (size - 8) / 2;
  const circumference = 2 * Math.PI * radius;
  const offset = circumference - (pct / 10) * circumference;

  const color =
    pct >= 8 ? "hsl(var(--success))"
    : pct >= 6 ? "hsl(var(--warning))"
    : pct >= 4 ? "hsl(var(--caution))"
    : "hsl(var(--destructive))";

  return (
    <div
      className="relative flex items-center justify-center"
      style={{ width: size, height: size }}
      role="img"
      aria-label={`Puntuación de adaptación climática: ${pct.toFixed(1)} de 10`}
    >
      <svg width={size} height={size} className="-rotate-90">
        <circle cx={size / 2} cy={size / 2} r={radius} fill="none" stroke="hsl(var(--muted))" strokeWidth={5} />
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="none"
          stroke={color}
          strokeWidth={5}
          strokeLinecap="round"
          strokeDasharray={circumference}
          strokeDashoffset={offset}
          className="transition-all duration-700 ease-out"
        />
      </svg>
      <span className="absolute text-lg font-bold text-foreground" aria-hidden="true">
        {pct.toFixed(1)}
      </span>
    </div>
  );
}

// ── Veredicto ────────────────────────────────────────────────────────

const VERDICT_CONFIG: Record<
  FitVerdict,
  { icon: typeof ShieldCheck; className: string; help: string }
> = {
  outdoor_year_round: {
    icon: Trees,
    className: "bg-success-muted text-success-muted-foreground border-success/20",
    help: "Las mínimas de tu zona quedan por encima de lo que tolera la especie: puede quedarse plantada fuera todo el año.",
  },
  outdoor_with_protection: {
    icon: ShieldAlert,
    className: "bg-warning-muted text-warning-muted-foreground border-warning/20",
    help: "Tu zona roza su límite de frío. Aguanta fuera, pero conviene proteger corona y base en las heladas.",
  },
  container_only: {
    icon: Home,
    className: "bg-caution-muted text-caution-muted-foreground border-caution/20",
    help: "Tu zona baja por debajo de lo que tolera. Cultívala en maceta para poder resguardarla en invierno.",
  },
  unsuitable_outdoors: {
    icon: ShieldAlert,
    className: "bg-danger-muted text-danger-muted-foreground border-danger/20",
    help: "El invierno de tu zona está muy por debajo de su límite: solo interior luminoso o invernadero.",
  },
};

function VerdictChip({ verdict }: { verdict: FitVerdict }) {
  const config = VERDICT_CONFIG[verdict];
  const Icon = config.icon;

  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <div
          className={cn(
            "inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-medium",
            config.className
          )}
          role="status"
        >
          <Icon className="h-3.5 w-3.5" aria-hidden="true" />
          {VERDICT_LABELS[verdict]}
        </div>
      </TooltipTrigger>
      <TooltipContent side="top" className="max-w-[260px]">
        <p className="text-xs">{config.help}</p>
      </TooltipContent>
    </Tooltip>
  );
}

// ── Confianza por cobertura de datos ─────────────────────────────────

/**
 * La confianza anterior salia del `sample_count` de una tabla vacia, asi que era
 * siempre "baja" por un recuento de cero. Aqui mide cuanto del peso del calculo
 * se ha podido evaluar con datos reales de la especie, que es comprobable.
 */
function CoverageIndicator({ coverage, missing }: { coverage: number; missing: FactorKey[] }) {
  const dots = coverage >= 90 ? 3 : coverage >= 60 ? 2 : 1;
  const label = coverage >= 90 ? "Completa" : coverage >= 60 ? "Parcial" : "Mínima";

  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <div className="flex items-center gap-1" role="status" aria-label={`Cobertura de datos: ${label}`}>
          {[1, 2, 3].map((i) => (
            <div
              key={i}
              className={cn("h-1.5 w-1.5 rounded-full transition-colors", i <= dots ? "bg-primary" : "bg-muted")}
              aria-hidden="true"
            />
          ))}
          <span className="text-[10px] text-muted-foreground ml-0.5">{label}</span>
        </div>
      </TooltipTrigger>
      <TooltipContent side="top" className="max-w-[240px]">
        <p className="text-xs">
          Se ha podido evaluar el {coverage}% del cálculo con los datos de esta especie.
          {missing.length > 0 && " Faltan: " + missing.map((m) => FACTOR_LABELS[m]).join(", ") + "."}
        </p>
      </TooltipContent>
    </Tooltip>
  );
}

// ── Factores ─────────────────────────────────────────────────────────

const FACTOR_ICONS: Record<FactorKey, typeof Thermometer> = {
  cold: Snowflake,
  hardiness: ShieldCheck,
  climate_type: Trees,
  humidity: Droplets,
  exposure: Sun,
  water: Droplets,
};

function FactorBar({ factor }: { factor: ClimateFitFactor }) {
  const Icon = FACTOR_ICONS[factor.key] || TrendingUp;
  const pctValue = Math.round((factor.score / 10) * 100);

  return (
    <Tooltip>
      <TooltipTrigger asChild>
        {/* Un factor descartado se ve, pero atenuado y rotulado: ocultarlo
            escondería que la especie se contradice; contarlo falsearía la media. */}
        <div className={cn("space-y-0.5 cursor-help", !factor.counted && "opacity-50")}>
          <div className="flex items-center justify-between text-xs">
            <span className="flex items-center gap-1 text-muted-foreground">
              <Icon className="h-3 w-3" aria-hidden="true" />
              {factor.label}
              {!factor.counted && <span className="text-[10px] italic">(no cuenta)</span>}
            </span>
            <span className="font-medium text-foreground">{factor.score.toFixed(1)}</span>
          </div>
          <Progress value={pctValue} className="h-1.5" aria-label={`${factor.label}: ${factor.score.toFixed(1)} de 10`} />
        </div>
      </TooltipTrigger>
      <TooltipContent side="right" className="max-w-[260px]">
        <p className="text-xs">{factor.detail}</p>
        <p className="text-[10px] text-muted-foreground mt-1">
          {factor.counted ? `Peso en el cálculo: ${factor.weight}%` : "Excluido del cálculo"}
        </p>
      </TooltipContent>
    </Tooltip>
  );
}

// ── Avisos ───────────────────────────────────────────────────────────

function WarningItem({ warning }: { warning: ClimateFitWarning }) {
  const severityClass =
    warning.severity === "danger"
      ? "bg-danger-muted text-danger-muted-foreground border-danger/20"
      : warning.severity === "warning"
      ? "bg-warning-muted text-warning-muted-foreground border-warning/20"
      : "bg-info-muted text-info-muted-foreground border-info/20";

  const Icon = warning.severity === "info" ? Info : AlertTriangle;

  return (
    <div className={cn("flex items-start gap-2 rounded-md border p-2 text-xs", severityClass)} role="alert">
      <Icon className="h-3.5 w-3.5 mt-0.5 shrink-0" aria-hidden="true" />
      <p>{warning.message}</p>
    </div>
  );
}

// ── Estados sin veredicto ────────────────────────────────────────────

function ClimateFitSkeleton() {
  return (
    <Card>
      <CardHeader className="pb-2">
        <Skeleton className="h-5 w-44" />
      </CardHeader>
      <CardContent className="space-y-4">
        <div className="flex items-center gap-4">
          <Skeleton className="h-[72px] w-[72px] rounded-full" />
          <div className="space-y-2 flex-1">
            <Skeleton className="h-4 w-24" />
            <Skeleton className="h-3 w-32" />
          </div>
        </div>
        <div className="space-y-2">
          <Skeleton className="h-2 w-full" />
          <Skeleton className="h-2 w-full" />
          <Skeleton className="h-2 w-3/4" />
        </div>
      </CardContent>
    </Card>
  );
}

/**
 * Estado honesto. Deliberadamente SIN numero ni anillo: cualquier cifra aqui se
 * leeria como un veredicto, que es el error que esta tarjeta tenia.
 */
function NoVerdictCard({
  title,
  body,
  className,
  children,
}: {
  title: string;
  body: string;
  className?: string;
  children?: React.ReactNode;
}) {
  return (
    <Card className={cn("overflow-hidden", className)} role="region" aria-label="Adaptación climática">
      <CardHeader className="pb-2">
        <CardTitle className="text-base flex items-center gap-2">
          <ShieldQuestion className="h-4 w-4 text-muted-foreground" aria-hidden="true" />
          {title}
        </CardTitle>
      </CardHeader>
      <CardContent className="space-y-3">
        <p className="text-xs text-muted-foreground">{body}</p>
        {children}
      </CardContent>
    </Card>
  );
}

// ── Tarjeta ──────────────────────────────────────────────────────────

interface ClimateFitWidgetProps {
  /**
   * `plants.id` (UUID). NO el slug — en `usePlant`, `plant.id` es el slug y
   * `plant.uuid` el UUID. El nombre de la prop es explicito porque pasar el slug
   * es el fallo que tenia la ficha: la consulta respondia 400 y se mostraba 0,0.
   */
  plantUuid: string | undefined;
  className?: string;
}

const ClimateFitWidget = ({ plantUuid, className }: ClimateFitWidgetProps) => {
  const { location } = useLocationPreference();
  const { data: state, isLoading } = useClimateFit(plantUuid);

  if (!location) return <LocationEmptyState variant="card" contextLabel={undefined} className={className} />;
  if (isLoading) return <ClimateFitSkeleton />;
  if (!state) return null;

  if (state.status === "error") {
    return (
      <NoVerdictCard
        className={className}
        title="No hemos podido calcularlo"
        body="Ha fallado la consulta de los datos de esta especie. No es que falten: no hemos podido leerlos. Vuelve a cargar la página."
      />
    );
  }

  if (state.status === "unknown_location") {
    return (
      <NoVerdictCard
        className={className}
        title="No sabemos situar tu zona"
        body="Tu código postal queda fuera de las zonas climáticas que tenemos cargadas (España, Portugal, Francia, Italia, Alemania y Reino Unido). Preferimos decírtelo a darte un veredicto de otra zona. Escríbenos y lo miramos a mano."
      >
        <div className="flex items-center justify-between pt-1 border-t border-border">
          <span className="text-[10px] text-muted-foreground">Cambiar ubicación</span>
          <LocationSelector compact />
        </div>
      </NoVerdictCard>
    );
  }

  if (state.status !== "ready" || !state.result) {
    return (
      <NoVerdictCard
        className={className}
        title="Sin datos para valorarla"
        body="Esta especie todavía no tiene suficientes datos climáticos (temperatura mínima, zona de rusticidad o tipo de clima) para decirte honestamente cómo le iría en tu zona. Preferimos no darte un número inventado."
      >
        <div className="flex items-center justify-between pt-1 border-t border-border">
          <span className="text-[10px] text-muted-foreground">Escríbenos y te lo decimos a mano</span>
          <LocationSelector compact />
        </div>
      </NoVerdictCard>
    );
  }

  const fit: ClimateFitResult = state.result;

  return (
    <Card className={cn("overflow-hidden", className)} role="region" aria-label="Adaptación climática">
      <CardHeader className="pb-2">
        <div className="flex items-center justify-between gap-2">
          <CardTitle className="text-base flex items-center gap-2">
            <TrendingUp className="h-4 w-4 text-primary" aria-hidden="true" />
            Adaptación climática
          </CardTitle>
          <CoverageIndicator coverage={fit.coverage} missing={fit.missing} />
        </div>
        {state.regionLabel && (
          <p className="text-xs text-muted-foreground flex items-center gap-1 mt-0.5">
            <MapPin className="h-3 w-3" aria-hidden="true" />
            {state.regionLabel}
            {fit.locationZoneLabel && ` · zona ${fit.locationZoneLabel}`}
          </p>
        )}
      </CardHeader>

      <CardContent className="space-y-4">
        {/* Puntuacion y veredicto */}
        <div className="flex items-center gap-4">
          <ScoreRing score={fit.score} />
          <div className="flex-1 space-y-2">
            <div className="flex flex-wrap gap-1.5">
              <VerdictChip verdict={fit.verdict} />
              {fit.plantZoneLabel && (
                <Badge variant="outline" className="text-[10px] h-5 px-1.5">
                  Especie {fit.plantZoneLabel}
                </Badge>
              )}
            </div>
            {/* El texto sale del veredicto, no de tramos del numero: asi no pueden
                contradecirse (un 7 con veredicto "solo interior" era posible antes). */}
            <p className="text-xs text-muted-foreground">{VERDICT_CONFIG[fit.verdict].help}</p>
          </div>
        </div>

        {/* Factores */}
        {fit.factors.length > 0 && (
          <div className="space-y-2" aria-label="Factores de adaptación">
            {fit.factors.map((factor) => (
              <FactorBar key={factor.key} factor={factor} />
            ))}
          </div>
        )}

        {/* Las dos temperaturas que deciden el veredicto, a la vista */}
        {(fit.plantMinTempC !== null || fit.locationMinTempC !== null) && (
          <div className="grid grid-cols-2 gap-2 rounded-md bg-muted/50 p-2.5 text-[11px] text-muted-foreground">
            {fit.plantMinTempC !== null && (
              <div className="flex items-center gap-1">
                <Thermometer className="h-3 w-3" aria-hidden="true" />
                <span>Tolera hasta {fit.plantMinTempC}°C</span>
              </div>
            )}
            {fit.locationMinTempC !== null && (
              <div className="flex items-center gap-1">
                <Snowflake className="h-3 w-3" aria-hidden="true" />
                <span>Tu zona baja a {fit.locationMinTempC}°C</span>
              </div>
            )}
          </div>
        )}

        {/* Avisos */}
        {fit.warnings.length > 0 && (
          <div className="space-y-1.5" role="region" aria-label="Avisos climáticos">
            {fit.warnings.map((w, i) => (
              <WarningItem key={`${w.type}-${i}`} warning={w} />
            ))}
          </div>
        )}

        <div className="flex items-center justify-between pt-1 border-t border-border">
          <span className="text-[10px] text-muted-foreground">
            {location?.source === "ip" ? "Ubicación aproximada" : "Tu ubicación"}
            {state.curatedThresholds && " · umbrales revisados"}
          </span>
          <LocationSelector compact />
        </div>
      </CardContent>
    </Card>
  );
};

export default ClimateFitWidget;
