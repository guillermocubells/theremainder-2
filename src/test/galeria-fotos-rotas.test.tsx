/**
 * La galería solo puede enseñar fotos que se ven.
 *
 * Lo que había antes: `OptimizedImage` sustituye por `/placeholder.svg` la foto
 * que no carga. En casi toda la web eso es lo correcto, pero en la galería de
 * producto miente de tres maneras a la vez, porque la galería enseña SOLO 4:
 *
 *   1. el hueco se ve igual, solo que con un icono,
 *   2. la foto muerta OCUPA una de las cuatro plazas y deja fuera a una buena,
 *   3. el contador del visor dice "2 / 4" cuando hay tres fotos.
 *
 * Y no se arregla del todo limpiando la base: 33 de las 193 URL del catálogo
 * apuntaban a foros y viveros ajenos. Esas se mueren cuando quiere el otro
 * servidor, sin que nadie toque nada aquí.
 */
import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import PlantImageGallery from "@/components/catalog/PlantImageGallery";

vi.mock("react-i18next", () => ({
  useTranslation: () => ({ t: (_k: string, d?: string) => d ?? _k, i18n: { language: "es" } }),
}));

/**
 * Las miniaturas van con `loading="lazy"` y `OptimizedImage` no les pone `src`
 * hasta que un IntersectionObserver dice que están a la vista. En jsdom ese
 * observador no se dispara nunca, así que las miniaturas se quedarían sin
 * `src` y no se podría provocar su error — que es justo lo que se quiere
 * probar. Este doble las declara visibles al instante, como un navegador con
 * la galería en pantalla.
 */
beforeEach(() => {
  vi.stubGlobal(
    "IntersectionObserver",
    class {
      constructor(private cb: IntersectionObserverCallback) {}
      observe(el: Element) {
        this.cb([{ isIntersecting: true, target: el } as IntersectionObserverEntry], this as never);
      }
      unobserve() {}
      disconnect() {}
      takeRecords() {
        return [];
      }
      root = null;
      rootMargin = "";
      thresholds = [];
    }
  );
});

const BUENA_1 = "/plantas/buena-1.jpg";
const BUENA_2 = "/plantas/buena-2.jpg";
const BUENA_3 = "/plantas/buena-3.jpg";
const BUENA_4 = "/plantas/buena-4.jpg";
const BUENA_5 = "/plantas/buena-5.jpg";
const ROTA = "https://www.palmtalk.org/forum/uploads/muerta.jpg";

function pintar(images: string[]) {
  return render(<PlantImageGallery images={images} plantName="Planta" primaryImage={images[0]} />);
}

/** Dispara el `error` del <img> igual que haría el navegador con un 403. */
function romper(url: string) {
  const imgs = [...document.querySelectorAll("img")].filter((i) => i.getAttribute("src") === url);
  expect(imgs.length, `no hay ningun <img> con src ${url}`).toBeGreaterThan(0);
  imgs.forEach((i) => fireEvent.error(i));
}

const srcs = () =>
  [...document.querySelectorAll("img")].map((i) => i.getAttribute("src")).filter(Boolean) as string[];

describe("galería con fotos que no cargan", () => {
  it("saca de la galería la foto que falla, en vez de dejar el placeholder", async () => {
    pintar([ROTA, BUENA_1, BUENA_2]);
    expect(srcs()).toContain(ROTA);

    romper(ROTA);

    await waitFor(() => expect(srcs()).not.toContain(ROTA));
    expect(srcs()).toContain(BUENA_1);
    expect(srcs()).not.toContain("/placeholder.svg");
  });

  it("la quinta foto entra cuando se cae una de las cuatro", async () => {
    // El fallo que esto protege: la galería recorta a 4 ANTES de descartar las
    // rotas, así que una muerta se come la plaza de una buena y la quinta no
    // llega a verse nunca.
    pintar([BUENA_1, ROTA, BUENA_2, BUENA_3, BUENA_4, BUENA_5]);
    expect(srcs()).not.toContain(BUENA_5);

    romper(ROTA);

    await waitFor(() => expect(srcs()).toContain(BUENA_4));
    expect(srcs()).not.toContain(ROTA);
  });

  it("el contador del visor cuenta las que se ven, no las que hay", async () => {
    pintar([BUENA_1, BUENA_2, ROTA]);
    fireEvent.click(screen.getAllByRole("button")[0]);
    await screen.findByText("1 / 3");

    romper(ROTA);

    await waitFor(() => expect(screen.getByText("1 / 2")).toBeTruthy());
  });

  it("si se cae la que estaba seleccionada, el visor no se queda en blanco", async () => {
    pintar([BUENA_1, BUENA_2]);
    // Seleccionar la segunda miniatura
    const miniaturas = screen.getAllByAltText(/miniatura/);
    fireEvent.click(miniaturas[1].closest("button")!);
    await waitFor(() => expect(screen.getByAltText("Planta - imagen 2")).toBeTruthy());

    romper(BUENA_2);

    // Queda una sola foto y el índice tiene que recolocarse en ella
    await waitFor(() => expect(screen.getByAltText("Planta - imagen 1")).toBeTruthy());
    expect(srcs()).toContain(BUENA_1);
  });

  it("si fallan todas, enseña el estado vacío y no cuatro placeholders", async () => {
    const otraRota = "https://www.palmpedia.net/otra.jpg";
    pintar([ROTA, otraRota]);

    romper(ROTA);
    romper(otraRota);

    await screen.findByText("Sin imágenes");
    expect(srcs()).toHaveLength(0);
  });
});
