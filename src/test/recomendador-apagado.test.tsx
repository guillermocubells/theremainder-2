/**
 * El recomendador apagado tiene que decir que está apagado.
 *
 * `recommend-plants` devuelve a propósito un 503 con `AI_NOT_CONFIGURED`
 * cuando no hay proveedor de IA configurado, y el comentario de
 * `supabase/functions/_shared/ai.ts` dice para qué: «para que el front pueda
 * esconder el recomendador en vez de enseñar un error».
 *
 * Esa mitad nunca se escribió. `supabase.functions.invoke` descarta el cuerpo
 * de cualquier respuesta no-2xx: `FunctionsHttpError.message` es siempre la
 * cadena fija «Edge Function returned a non-2xx status code», y el cuerpo solo
 * queda en `error.context`. El comprador veía una caja roja con ese texto en
 * inglés. El código `AI_NOT_CONFIGURED` no aparecía en una sola línea de
 * `src/`, que es la forma barata de detectar un contrato a medio implementar:
 * buscar el literal y contar los lados.
 */
import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, fireEvent, waitFor, renderHook, act } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import type { ReactNode } from "react";

const invoke = vi.fn();

vi.mock("@/integrations/supabase/client", () => ({
  supabase: {
    functions: { invoke: (...args: unknown[]) => invoke(...args) },
  },
}));

vi.mock("react-i18next", () => ({
  useTranslation: () => ({ t: (_k: string, d?: string) => d ?? _k, i18n: { language: "es" } }),
}));

import { useRecommendPlants, RecommendError, type CatalogPlant } from "@/hooks/catalog/useRecommendPlants";
import AIRecommendPanel from "@/components/AIRecommend/AIRecommendPanel";

const CATALOGO: CatalogPlant[] = [
  { id: "trachycarpus-fortunei", name: "Trachycarpus fortunei", scientific_name: "Trachycarpus fortunei" },
  { id: "butia-capitata", name: "Butia capitata", scientific_name: "Butia capitata" },
];

/** Lo que devuelve supabase-js ante un no-2xx: mensaje fijo y cuerpo en `context`. */
function errorDeFuncion(status: number, cuerpo: unknown) {
  return {
    data: null,
    error: Object.assign(new Error("Edge Function returned a non-2xx status code"), {
      name: "FunctionsHttpError",
      context: new Response(JSON.stringify(cuerpo), { status }),
    }),
  };
}

function envoltorio() {
  const client = new QueryClient({ defaultOptions: { mutations: { retry: false } } });
  return ({ children }: { children: ReactNode }) => (
    <QueryClientProvider client={client}>{children}</QueryClientProvider>
  );
}

function pintarPanel(catalog: CatalogPlant[] = CATALOGO, filterSummary?: Record<string, string>) {
  const client = new QueryClient({ defaultOptions: { mutations: { retry: false } } });
  return render(
    <QueryClientProvider client={client}>
      <AIRecommendPanel isOpen onClose={() => {}} catalog={catalog} filterSummary={filterSummary} />
    </QueryClientProvider>,
  );
}

beforeEach(() => {
  invoke.mockReset();
});

describe("el hook conserva el código que manda la función", () => {
  it("saca AI_NOT_CONFIGURED del cuerpo del 503, que supabase-js tira", async () => {
    invoke.mockResolvedValue(
      errorDeFuncion(503, {
        error: "AI_NOT_CONFIGURED",
        message: "El asistente de IA no está disponible: falta configurar AI_API_KEY.",
      }),
    );

    const { result } = renderHook(() => useRecommendPlants(), { wrapper: envoltorio() });
    act(() => result.current.mutate({ user_prompt: "una palmera para Madrid" }));

    await waitFor(() => expect(result.current.isError).toBe(true));
    const error = result.current.error as RecommendError;
    expect(error).toBeInstanceOf(RecommendError);
    expect(error.code).toBe("AI_NOT_CONFIGURED");
    expect(error.status).toBe(503);
    // Y no el mensaje fijo de supabase-js.
    expect(error.message).not.toContain("non-2xx");
  });

  it("un fallo del servidor NO se confunde con la función apagada", async () => {
    invoke.mockResolvedValue(errorDeFuncion(500, { error: "RECOMMEND_FAILED", message: "boom" }));

    const { result } = renderHook(() => useRecommendPlants(), { wrapper: envoltorio() });
    act(() => result.current.mutate({ user_prompt: "x" }));

    await waitFor(() => expect(result.current.isError).toBe(true));
    expect((result.current.error as RecommendError).code).toBe("RECOMMEND_FAILED");
  });

  it("si el cuerpo no es legible, se queda con el mensaje genérico y sin código", async () => {
    const { error } = errorDeFuncion(500, {});
    (error as { context: Response }).context = new Response("<html>502</html>", { status: 502 });
    invoke.mockResolvedValue({ data: null, error });

    const { result } = renderHook(() => useRecommendPlants(), { wrapper: envoltorio() });
    act(() => result.current.mutate({ user_prompt: "x" }));

    await waitFor(() => expect(result.current.isError).toBe(true));
    expect((result.current.error as RecommendError).code).toBeUndefined();
  });
});

describe("el panel distingue apagado de roto", () => {
  async function enviar() {
    fireEvent.change(screen.getByRole("textbox"), { target: { value: "palmera para Madrid" } });
    fireEvent.click(screen.getByRole("button", { name: /Recomendar/i }));
  }

  it("con AI_NOT_CONFIGURED no enseña la caja de error", async () => {
    invoke.mockResolvedValue(errorDeFuncion(503, { error: "AI_NOT_CONFIGURED", message: "apagado" }));
    pintarPanel();
    await enviar();

    await waitFor(() =>
      expect(screen.getByText(/no está disponible ahora mismo/i)).toBeInTheDocument(),
    );
    expect(screen.queryByText(/Error al obtener recomendaciones/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/non-2xx/i)).not.toBeInTheDocument();
  });

  it("con la función apagada el botón deja de reenviar", async () => {
    invoke.mockResolvedValue(errorDeFuncion(503, { error: "AI_NOT_CONFIGURED", message: "apagado" }));
    pintarPanel();
    await enviar();

    await waitFor(() =>
      expect(screen.getByText(/no está disponible ahora mismo/i)).toBeInTheDocument(),
    );
    expect(screen.getByRole("button", { name: /Recomendar/i })).toBeDisabled();
    expect(invoke).toHaveBeenCalledTimes(1);
  });

  it("ante un fallo real sí enseña la caja de error, sin el texto crudo", async () => {
    invoke.mockResolvedValue(
      errorDeFuncion(500, { error: "RECOMMEND_FAILED", message: "Failed to fetch catalog" }),
    );
    pintarPanel();
    await enviar();

    await waitFor(() =>
      expect(screen.getByText(/Error al obtener recomendaciones/i)).toBeInTheDocument(),
    );
    expect(screen.queryByText(/Failed to fetch catalog/i)).not.toBeInTheDocument();
  });
});

describe("el panel trabaja con el catálogo que recibe", () => {
  it("cuenta las plantas que le pasan, no un total inventado", () => {
    pintarPanel();
    expect(screen.getByText(/De 2 plantas disponibles/i)).toBeInTheDocument();
  });

  it("concuerda singular y plural", () => {
    pintarPanel([CATALOGO[0]]);
    expect(screen.getByText(/De 1 planta disponible/i)).toBeInTheDocument();
  });

  it("manda ese mismo catálogo a la función", async () => {
    invoke.mockResolvedValue({ data: { recommendations: [], confidence: "low", no_good_match: true }, error: null });
    pintarPanel();
    fireEvent.change(screen.getByRole("textbox"), { target: { value: "algo" } });
    fireEvent.click(screen.getByRole("button", { name: /Recomendar/i }));

    await waitFor(() => expect(invoke).toHaveBeenCalled());
    const [nombre, opciones] = invoke.mock.calls[0] as [string, { body: { catalog_subset: CatalogPlant[] } }];
    expect(nombre).toBe("recommend-plants");
    expect(opciones.body.catalog_subset).toHaveLength(2);
  });

  it("pinta los chips del resumen de filtros que llega de verdad", () => {
    pintarPanel(CATALOGO, { Tipo: "Palmeras", Luz: "Sol" });
    expect(screen.getByText("Tipo: Palmeras")).toBeInTheDocument();
    expect(screen.getByText("Luz: Sol")).toBeInTheDocument();
  });
});
