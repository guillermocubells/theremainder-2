/**
 * La columna de datos de la ficha de palmera.
 *
 * Dos reglas se prueban aquí porque son las que se rompen solas con el tiempo:
 * que una fila sin dato no se pinta —un hueco en una tabla de datos se lee
 * como algo roto, no como algo que falta—, y que el estado de conservación va
 * en caja neutra salvo en las categorías de extinción, porque un semáforo de
 * color junto a un precio se lee como un juicio comercial sobre la planta.
 */
import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen } from "@testing-library/react";
import es from "@/i18n/locales/es.json";
import type { Plant } from "@/data/plants";
import type { PlantDetailData } from "@/data/plantDetailData";

/** Resuelve la clave contra el es.json real: si una clave falta, el test cae. */
function traducir(clave: string): string {
  const valor = clave.split(".").reduce<unknown>(
    (nodo, parte) => (nodo && typeof nodo === "object" ? (nodo as Record<string, unknown>)[parte] : undefined),
    es as unknown,
  );
  if (typeof valor !== "string") throw new Error(`clave i18n ausente: ${clave}`);
  return valor;
}

vi.mock("react-i18next", () => ({
  useTranslation: () => ({ t: (k: string) => traducir(k), i18n: { language: "es" } }),
}));

const enSuSitio = vi.fn();
vi.mock("@/hooks/catalog/useSpeciesInSitu", () => ({
  useSpeciesInSitu: (...args: unknown[]) => enSuSitio(...args),
}));

import PalmDataPanel, { hayDatosDeEspecie } from "@/components/plant/PalmDataPanel";

const PALMERA: Plant = {
  id: "trachycarpus-fortunei",
  name: "Trachycarpus fortunei",
  scientificName: "Trachycarpus fortunei",
  commonName: "Palmito elevado",
  variety: "",
  quantity: 3,
  description: "",
  link: "",
  location: "China",
  light: "Soleada",
  growthRate: "Medio",
  notes: "",
  plantType: "palm",
  inaturalistTaxonId: 128476,
};

const DETALLE: PlantDetailData = {
  family: "Arecaceae",
  origin: "China, Himalaya oriental",
  height: "10-12 m",
  width: "2-3 m",
  habitat: "Bosque montano subtropical",
};

function conEstado(estado: string | null) {
  enSuSitio.mockReturnValue({
    data: estado === null ? null : { detalle: { estadoConservacion: estado } },
  });
}

beforeEach(() => {
  enSuSitio.mockReset();
  conEstado(null);
});

describe("qué se pinta", () => {
  it("encabeza con el nombre científico y lista los datos clave", () => {
    render(<PalmDataPanel plant={PALMERA} detail={DETALLE} />);

    expect(screen.getByText("Trachycarpus fortunei")).toBeInTheDocument();
    expect(screen.getByText("Arecaceae")).toBeInTheDocument();
    expect(screen.getByText("10-12 m")).toBeInTheDocument();
    expect(screen.getByText("2-3 m")).toBeInTheDocument();
    expect(screen.getByText("Bosque montano subtropical")).toBeInTheDocument();
    expect(screen.getByText("China, Himalaya oriental")).toBeInTheDocument();
  });

  it("omite la fila que no tiene dato en vez de dejar el hueco", () => {
    render(<PalmDataPanel plant={PALMERA} detail={{ family: "Arecaceae", height: "10-12 m" }} />);

    expect(screen.getByText(traducir("palmPanel.labels.height"))).toBeInTheDocument();
    expect(screen.queryByText(traducir("palmPanel.labels.width"))).not.toBeInTheDocument();
    expect(screen.queryByText(traducir("palmPanel.labels.habitat"))).not.toBeInTheDocument();
    expect(screen.queryByText(traducir("palmPanel.labels.origin"))).not.toBeInTheDocument();
  });

  it("sin un solo dato no hay panel, ni siquiera su título", () => {
    // El caso geonoma-undata: la única fila del catálogo sin altura, sin
    // origen, sin hábitat y sin nombre común propio.
    const vacia: Plant = { ...PALMERA, scientificName: undefined, commonName: PALMERA.name, growthRate: "" };
    const { container } = render(<PalmDataPanel plant={vacia} detail={{}} />);

    expect(container).toBeEmptyDOMElement();
    expect(screen.queryByText(traducir("palmPanel.title"))).not.toBeInTheDocument();
  });

  it("no pinta `palm` como familia botánica", () => {
    // `usePlant` cae a `plant_type` cuando `family` está vacía, y ahí sí
    // importa la diferencia: "palm" no es una familia.
    render(<PalmDataPanel plant={PALMERA} detail={{ family: "palm", height: "10-12 m" }} />);

    expect(screen.queryByText("palm")).not.toBeInTheDocument();
    expect(screen.queryByText(traducir("palmPanel.labels.family"))).not.toBeInTheDocument();
  });

  it("no repite el nombre común cuando es igual al nombre de la ficha", () => {
    render(<PalmDataPanel plant={{ ...PALMERA, commonName: PALMERA.name }} detail={DETALLE} />);
    expect(screen.queryByText(traducir("palmPanel.labels.commonName"))).not.toBeInTheDocument();
  });
});

describe("estado de conservación", () => {
  it("traduce la categoría que manda iNaturalist en inglés", () => {
    conEstado("least concern");
    render(<PalmDataPanel plant={PALMERA} detail={DETALLE} />);
    expect(screen.getByText(traducir("palmPanel.iucn.leastConcern"))).toBeInTheDocument();
  });

  it("una categoría corriente va en caja neutra, sin color de alarma", () => {
    conEstado("least concern");
    render(<PalmDataPanel plant={PALMERA} detail={DETALLE} />);
    const insignia = screen.getByText(traducir("palmPanel.iucn.leastConcern"));
    expect(insignia.className).not.toMatch(/destructive/);
  });

  it("solo las categorías de extinción cambian de tratamiento", () => {
    conEstado("critically endangered");
    render(<PalmDataPanel plant={PALMERA} detail={DETALLE} />);
    const insignia = screen.getByText(traducir("palmPanel.iucn.criticallyEndangered"));
    expect(insignia.className).toMatch(/destructive/);
  });

  it("una categoría que no conoce se pinta tal cual en vez de desaparecer", () => {
    conEstado("Vulnerable (Peru)");
    render(<PalmDataPanel plant={PALMERA} detail={DETALLE} />);
    expect(screen.getByText("Vulnerable (Peru)")).toBeInTheDocument();
  });

  it("sin taxón resuelto no hay insignia y el resto del panel sigue", () => {
    conEstado(null);
    render(<PalmDataPanel plant={{ ...PALMERA, inaturalistTaxonId: 0 }} detail={DETALLE} />);
    expect(screen.queryByText(traducir("palmPanel.iucn.leastConcern"))).not.toBeInTheDocument();
    expect(screen.getByText("Trachycarpus fortunei")).toBeInTheDocument();
  });

  it("pregunta a iNaturalist por el id guardado, nunca por el nombre", () => {
    render(<PalmDataPanel plant={PALMERA} detail={DETALLE} />);
    expect(enSuSitio).toHaveBeenCalledWith(128476);
  });
});

describe("el panel habla de la especie, no de la unidad en venta", () => {
  it("lleva el pie que lo separa de la tarjeta de adaptación climática", () => {
    render(<PalmDataPanel plant={PALMERA} detail={DETALLE} />);
    expect(screen.getByText(traducir("palmPanel.footnote"))).toBeInTheDocument();
  });

  it("no publica el precio ni el stock", () => {
    render(<PalmDataPanel plant={PALMERA} detail={DETALLE} />);
    expect(screen.queryByText(/\d+\s*€/)).not.toBeInTheDocument();
    expect(screen.queryByText(/stock/i)).not.toBeInTheDocument();
  });
});

describe("la ficha decide maquetar a dos pistas antes de montar el panel", () => {
  it("dice que no cuando no habria nada que pintar", () => {
    const vacia: Plant = { ...PALMERA, scientificName: undefined, commonName: PALMERA.name, growthRate: "" };
    expect(hayDatosDeEspecie(vacia, {})).toBe(false);
  });

  it("dice que sí con un solo dato", () => {
    const vacia: Plant = { ...PALMERA, scientificName: undefined, commonName: PALMERA.name, growthRate: "" };
    expect(hayDatosDeEspecie(vacia, { height: "10 m" })).toBe(true);
  });

  it("`palm` como familia no cuenta, porque el panel no lo pinta", () => {
    const vacia: Plant = { ...PALMERA, scientificName: undefined, commonName: PALMERA.name, growthRate: "" };
    expect(hayDatosDeEspecie(vacia, { family: "palm" })).toBe(false);
  });

  it("no mira el estado de conservación: llega por red y moveria la maqueta a mitad de carga", () => {
    const vacia: Plant = { ...PALMERA, scientificName: undefined, commonName: PALMERA.name, growthRate: "" };
    conEstado("least concern");
    expect(hayDatosDeEspecie(vacia, {})).toBe(false);
  });
});
