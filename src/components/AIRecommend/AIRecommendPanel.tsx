import { useState, useMemo } from "react";
import { useTranslation } from "react-i18next";
import { Sparkles, Send, Loader2, X, AlertCircle, CheckCircle2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { useRecommendPlants, CatalogPlant } from "@/hooks/catalog";
import RecommendationCard from "./RecommendationCard";

/** Tope de caracteres del prompt. El mismo que aplica la edge function. */
const MAX_PROMPT = 500;

interface AIRecommendPanelProps {
  isOpen: boolean;
  onClose: () => void;
  /**
   * Catalogo YA filtrado por el buscador. El panel no vuelve a filtrar: antes
   * recibia el catalogo entero y un `activeFilters` que nadie le pasaba, asi
   * que el filtrado interno era codigo muerto y el pie mentia con el recuento.
   */
  catalog: CatalogPlant[];
  /** Resumen de los filtros activos. Solo para pintar los chips. */
  filterSummary?: Record<string, string>;
}

const AIRecommendPanel = ({
  isOpen,
  onClose,
  catalog,
  filterSummary,
}: AIRecommendPanelProps) => {
  const { t } = useTranslation();
  const [prompt, setPrompt] = useState("");
  const { mutate: recommend, isPending, data: result, reset, error: mutationError } = useRecommendPlants();

  /**
   * La funcion esta apagada (falta la clave del proveedor). No es un error que
   * el comprador deba ver como caja roja: es una funcion que no esta.
   */
  const apagado = mutationError?.code === "AI_NOT_CONFIGURED";

  const handleRecommend = () => {
    if (!prompt.trim()) return;

    recommend({
      user_prompt: prompt.trim(),
      catalog_subset: catalog,
    });
  };

  const handleClear = () => {
    setPrompt("");
    reset();
  };

  // Los chips salen del resumen que ya calcula PlantFilters. El bloque que
  // habia aqui leia `activeFilters`, que nunca llegaba: no se pinto uno solo.
  const activeFilterChips = useMemo(
    () => Object.entries(filterSummary || {}).map(([etiqueta, valor]) => etiqueta + ": " + valor),
    [filterSummary],
  );

  // Find plant data by ID
  const getPlantById = (plantId: string): CatalogPlant | undefined => {
    return catalog.find(p => p.id === plantId);
  };

  if (!isOpen) return null;

  return (
    <Card className="bg-gradient-to-br from-card via-card to-moss/5 border-moss/20 shadow-lg">
      <CardHeader className="pb-3 px-4">
        <div className="flex items-center justify-between gap-2">
          <CardTitle className="text-base font-semibold flex items-center gap-2">
            <div className="p-1.5 bg-moss/10 rounded-lg shrink-0">
              <Sparkles className="h-4 w-4 text-moss" />
            </div>
            <span>Recomendador IA</span>
          </CardTitle>
          <Button variant="ghost" size="icon" onClick={onClose} className="h-8 w-8 shrink-0">
            <X className="h-4 w-4" />
          </Button>
        </div>
        
        {/* Active filters as chips */}
        {activeFilterChips.length > 0 && (
          <div className="flex flex-wrap gap-1.5 mt-2">
            <span className="text-xs text-muted-foreground">Filtros activos:</span>
            {activeFilterChips.map((chip, i) => (
              <Badge 
                key={i} 
                variant="secondary" 
                className="text-[10px] bg-moss/10 text-moss border-moss/20"
              >
                {chip}
              </Badge>
            ))}
          </div>
        )}
        
        <p className="text-xs text-muted-foreground mt-1">
          De {catalog.length} {catalog.length === 1 ? "planta disponible" : "plantas disponibles"}
        </p>
      </CardHeader>
      
      <CardContent className="space-y-3 px-4 pt-0">
        {/* Prompt Input */}
        <div className="space-y-2">
          <Textarea
            value={prompt}
            onChange={(e) => setPrompt(e.target.value)}
            placeholder="Describe lo que buscas... Ej: 'Busco una palmera resistente al frío para mi jardín en Madrid'"
            maxLength={MAX_PROMPT}
            className="min-h-[80px] text-sm resize-none border-border/50 focus:border-moss focus:ring-moss/20"
          />
          
          <div className="flex gap-2">
            <Button
              onClick={handleRecommend}
              disabled={isPending || !prompt.trim() || apagado}
              className="flex-1 h-10 text-sm bg-moss hover:bg-moss/90 text-moss-foreground gap-2"
            >
              {isPending ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  <span>Analizando...</span>
                </>
              ) : (
                <>
                  <Send className="h-4 w-4" />
                  <span>Recomendar</span>
                </>
              )}
            </Button>
            
            {(prompt || result) && (
              <Button 
                variant="outline" 
                onClick={handleClear} 
                className="h-10 px-4 text-sm border-border shrink-0"
              >
                Limpiar
              </Button>
            )}
          </div>
        </div>

        {/* Error display */}
        {mutationError && !result && (
          apagado ? (
            <div className="text-center py-4 bg-muted/40 rounded-lg border border-border">
              <AlertCircle className="h-6 w-6 text-muted-foreground mx-auto mb-2" />
              <p className="text-sm text-foreground font-medium">
                El recomendador no está disponible ahora mismo
              </p>
              <p className="text-xs text-muted-foreground mt-1">
                Puedes seguir con los filtros del catálogo, o escribirnos y te ayudamos a elegir.
              </p>
            </div>
          ) : (
            <div className="text-center py-4 bg-destructive/10 rounded-lg border border-destructive/20">
              <AlertCircle className="h-6 w-6 text-destructive mx-auto mb-2" />
              <p className="text-sm text-destructive font-medium">Error al obtener recomendaciones</p>
              <p className="text-xs text-muted-foreground mt-1">
                Inténtalo de nuevo más tarde
              </p>
            </div>
          )
        )}

        {/* Results */}
        {result && (
          <div className="space-y-3">
            {/* Confidence indicator */}
            <div className="flex items-center gap-2">
              {result.no_good_match ? (
                <Badge variant="outline" className="bg-warning-muted text-warning-muted-foreground border-warning/20">
                  <AlertCircle className="h-3 w-3 mr-1" />
                  Sin coincidencias óptimas
                </Badge>
              ) : (
                <Badge 
                  variant="outline" 
                  className={`
                    ${result.confidence === 'high' ? 'bg-moss/10 text-moss border-moss/30' : ''}
                    ${result.confidence === 'medium' ? 'bg-info-muted text-info-muted-foreground border-info/20' : ''}
                    ${result.confidence === 'low' ? 'bg-warning-muted text-warning-muted-foreground border-warning/20' : ''}
                  `}
                >
                  <CheckCircle2 className="h-3 w-3 mr-1" />
                  Confianza: {result.confidence}
                </Badge>
              )}
            </div>

            {/* Recommendation Cards */}
            {result.recommendations.length > 0 ? (
              <div className="space-y-3">
                {result.recommendations.map((rec, index) => (
                  <RecommendationCard
                    key={rec.plant_id}
                    recommendation={rec}
                    plant={getPlantById(rec.plant_id)}
                    rank={index + 1}
                  />
                ))}
              </div>
            ) : (
              <div className="text-center py-6 bg-muted/30 rounded-lg">
                <AlertCircle className="h-8 w-8 text-muted-foreground mx-auto mb-2" />
                <p className="text-sm text-muted-foreground">
                  No encontramos plantas que coincidan perfectamente con tus criterios.
                </p>
                <p className="text-xs text-muted-foreground mt-1">
                  Intenta ajustar los filtros o ser más flexible en tu búsqueda.
                </p>
              </div>
            )}
          </div>
        )}
      </CardContent>
    </Card>
  );
};

export default AIRecommendPanel;
