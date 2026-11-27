/**
 * La ubicacion tiene que ser UNA para toda la tienda.
 *
 * Antes cada `useLocationPreference()` era un `useState` propio y hay nueve
 * instancias vivas. El sintoma no era un error, era una desaparicion: el
 * visitante pulsaba "Usar mi ubicacion" en `LocationEmptyState`, ese componente
 * actualizaba SU copia y se ocultaba, y el padre -- que seguia con `null` --
 * volvia a pintar al hijo, que ya no devolvia nada. La tarjeta de adaptacion
 * climatica se esfumaba y solo volvia recargando la pagina.
 *
 * Estas pruebas montan dos consumidores HERMANOS, cada uno con su propia
 * instancia del hook, y comprueban que lo que escribe uno lo lee el otro en el
 * mismo render. Es la prueba que habria impedido el fallo.
 */
import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, fireEvent, act } from "@testing-library/react";

// El respaldo por IP sale a la red: aqui no debe intentarlo nadie.
vi.mock("@/hooks/shared/useGeolocation", () => ({
  useGeolocation: () => ({
    permission: "prompt" as const,
    loading: false,
    error: null,
    requestLocation: vi.fn().mockResolvedValue(null),
  }),
  ipFallbackLocation: vi.fn().mockResolvedValue(null),
}));

import { useLocationPreference } from "@/hooks/shared/useLocationPreference";

/** Consumidor que solo escribe. Equivale a LocationEmptyState o LocationSelector. */
function Escritor() {
  const { setManualPostalCode, clearLocation } = useLocationPreference();
  return (
    <div>
      <button onClick={() => setManualPostalCode("28001")}>madrid</button>
      <button onClick={() => setManualPostalCode("35001")}>canarias</button>
      <button onClick={() => clearLocation()}>borrar</button>
    </div>
  );
}

/** Consumidor que solo lee. Equivale a ClimateFitWidget o useClimateFit. */
function Lector({ testId }: { testId: string }) {
  const { location } = useLocationPreference();
  return (
    <div data-testid={testId}>
      {location ? `${location.postalCode}|${location.climate?.hardiness ?? "sin-clima"}` : "sin-ubicacion"}
    </div>
  );
}

describe("la ubicacion es compartida entre instancias", () => {
  beforeEach(() => {
    localStorage.clear();
    // El almacen vive a nivel de modulo: hay que dejarlo limpio entre pruebas
    const { unmount } = render(<Escritor />);
    act(() => {
      fireEvent.click(screen.getByText("borrar"));
    });
    unmount();
  });

  it("lo que escribe un componente lo ve otro hermano sin recargar", () => {
    render(
      <>
        <Escritor />
        <Lector testId="lector-a" />
        <Lector testId="lector-b" />
      </>
    );

    expect(screen.getByTestId("lector-a")).toHaveTextContent("sin-ubicacion");
    expect(screen.getByTestId("lector-b")).toHaveTextContent("sin-ubicacion");

    act(() => {
      fireEvent.click(screen.getByText("madrid"));
    });

    // Sin desmontar, sin recargar: los dos lectores ya la tienen
    expect(screen.getByTestId("lector-a")).toHaveTextContent("28001");
    expect(screen.getByTestId("lector-b")).toHaveTextContent("28001");
  });

  it("propaga tambien el perfil climatico, que es lo que consume el motor", () => {
    render(
      <>
        <Escritor />
        <Lector testId="lector" />
      </>
    );

    act(() => {
      fireEvent.click(screen.getByText("madrid"));
    });
    expect(screen.getByTestId("lector")).toHaveTextContent("Zona 8b-9a");

    // Y un cambio posterior sustituye al anterior en todas las instancias
    act(() => {
      fireEvent.click(screen.getByText("canarias"));
    });
    expect(screen.getByTestId("lector")).toHaveTextContent("35001");
    expect(screen.getByTestId("lector")).toHaveTextContent("Zona 10b-11");
  });

  it("borrar la ubicacion tambien llega a todos", () => {
    render(
      <>
        <Escritor />
        <Lector testId="lector" />
      </>
    );

    act(() => {
      fireEvent.click(screen.getByText("madrid"));
    });
    expect(screen.getByTestId("lector")).toHaveTextContent("28001");

    act(() => {
      fireEvent.click(screen.getByText("borrar"));
    });
    expect(screen.getByTestId("lector")).toHaveTextContent("sin-ubicacion");
  });

  it("un consumidor que se monta DESPUES arranca ya con la ubicacion puesta", () => {
    const { rerender } = render(
      <>
        <Escritor />
        <Lector testId="lector" />
      </>
    );

    act(() => {
      fireEvent.click(screen.getByText("madrid"));
    });

    rerender(
      <>
        <Escritor />
        <Lector testId="lector" />
        <Lector testId="tardio" />
      </>
    );

    expect(screen.getByTestId("tardio")).toHaveTextContent("28001");
  });

  it("sobrevive al desmontaje del componente que la escribio", () => {
    // Es justo lo que hace LocationEmptyState: escribe y se quita de en medio
    const { unmount } = render(<Escritor />);
    act(() => {
      fireEvent.click(screen.getByText("madrid"));
    });
    unmount();

    render(<Lector testId="superviviente" />);
    expect(screen.getByTestId("superviviente")).toHaveTextContent("28001");
  });
});
