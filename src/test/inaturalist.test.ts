/**
 * iNaturalist: lo que se comprueba aquí es la licencia.
 *
 * El resto de la integración puede fallar y lo único que pasa es que una
 * sección no se pinta. Que se cuele una foto «solo uso no comercial» en una
 * ficha de producto es otra cosa: es usar el trabajo de alguien fuera de lo que
 * autorizó, en una tienda, con su nombre al lado.
 *
 * Y no es un riesgo teórico. Medido sobre el catálogo real: de las 39 especies
 * que resuelven a un taxón, solo 9 tienen la foto principal con licencia
 * comercial. 17 son cc-by-nc y 13 no tienen licencia. Coger `default_photo`,
 * que es lo que invita a hacer la API, habría publicado fotos no licenciadas en
 * la mayoría de las fichas.
 */
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import {
  esLicenciaUsable,
  tamanoFoto,
  fotosLicenciadas,
  observacionesDeCampo,
  taxonCompleto,
  idiomaApi,
  LICENCIAS_COMERCIALES,
} from "@/lib/inaturalist";

const fetchMock = vi.fn();

beforeEach(() => {
  fetchMock.mockReset();
  vi.stubGlobal("fetch", fetchMock);
  vi.spyOn(console, "warn").mockImplementation(() => {});
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

function responde(body: unknown, ok = true, status = 200) {
  fetchMock.mockResolvedValueOnce({ ok, status, json: async () => body });
}

// ── Licencias ────────────────────────────────────────────────────────

describe("licencias", () => {
  it("acepta solo las tres que permiten uso comercial", () => {
    expect(LICENCIAS_COMERCIALES).toEqual(["cc0", "cc-by", "cc-by-sa"]);
    expect(esLicenciaUsable("cc0")).toBe(true);
    expect(esLicenciaUsable("cc-by")).toBe(true);
    expect(esLicenciaUsable("cc-by-sa")).toBe(true);
  });

  it("rechaza las no comerciales y la ausencia de licencia", () => {
    for (const mala of ["cc-by-nc", "cc-by-nc-sa", "cc-by-nc-nd", "cc-by-nd", null, undefined, "", "CC-BY"]) {
      expect(esLicenciaUsable(mala as string | null), `${mala} no deberia pasar`).toBe(false);
    }
  });
});

describe("fotosLicenciadas", () => {
  it("descarta una foto no comercial aunque la API la devuelva", async () => {
    // La API puede devolver de mas: el filtro de la consulta es suyo, la regla
    // es nuestra. Esta prueba existe para que la regla propia no se quite.
    responde({
      total_results: 1,
      results: [
        {
          id: 1,
          place_guess: "Tenerife",
          observed_on: "2025-01-01",
          user: { login: "alguien", name: "Alguien" },
          photos: [
            { id: 10, url: "https://x/photos/10/square.jpg", license_code: "cc-by-nc", attribution: "(c) Alguien" },
            { id: 11, url: "https://x/photos/11/square.jpg", license_code: "cc-by", attribution: "(c) Otro, CC BY" },
          ],
        },
      ],
    });

    const fotos = await fotosLicenciadas(1);
    expect(fotos).toHaveLength(1);
    expect(fotos[0].id).toBe(11);
    expect(fotos[0].licencia).toBe("cc-by");
  });

  it("descarta una foto sin atribucion, aunque la licencia valga", () => {
    // cc-by obliga a citar autor. Sin el texto de atribucion no se puede publicar.
    responde({
      total_results: 1,
      results: [
        {
          id: 2,
          photos: [{ id: 20, url: "https://x/photos/20/square.jpg", license_code: "cc-by", attribution: "" }],
        },
      ],
    });

    return expect(fotosLicenciadas(2)).resolves.toEqual([]);
  });

  it("pide explicitamente las licencias comerciales en la consulta", async () => {
    responde({ total_results: 0, results: [] });
    await fotosLicenciadas(3);

    const url = String(fetchMock.mock.calls[0][0]);
    expect(url).toContain("photo_license=cc0%2Ccc-by%2Ccc-by-sa");
    // Solo identificaciones verificadas por la comunidad
    expect(url).toContain("quality_grade=research");
  });

  it("respeta el limite pedido", async () => {
    const fotosDe = (n: number) =>
      Array.from({ length: n }, (_, i) => ({
        id: i,
        url: `https://x/photos/${i}/square.jpg`,
        license_code: "cc0",
        attribution: "dominio publico",
      }));
    responde({ total_results: 1, results: [{ id: 9, photos: fotosDe(20) }] });

    const fotos = await fotosLicenciadas(9, 4);
    expect(fotos).toHaveLength(4);
  });

  it("devuelve lista vacia si la API falla, sin lanzar", async () => {
    responde({}, false, 503);
    await expect(fotosLicenciadas(4)).resolves.toEqual([]);

    fetchMock.mockRejectedValueOnce(new Error("sin red"));
    await expect(fotosLicenciadas(5)).resolves.toEqual([]);
  });
});

// ── Tamaño de foto ───────────────────────────────────────────────────

describe("tamanoFoto", () => {
  it("cambia el sufijo que sirve la API", () => {
    // La API devuelve siempre `square` (75px), que en una ficha se ve como un sello
    expect(tamanoFoto("https://x/photos/1/square.jpg")).toBe("https://x/photos/1/medium.jpg");
    expect(tamanoFoto("https://x/photos/1/square.jpeg", "large")).toBe("https://x/photos/1/large.jpeg");
  });

  it("deja intacta una url que no reconoce", () => {
    expect(tamanoFoto("https://x/otra-cosa.webp")).toBe("https://x/otra-cosa.webp");
  });
});

// ── Taxón por id guardado ────────────────────────────────────────────

/**
 * La búsqueda difusa por nombre YA NO EXISTE en el módulo, y estas pruebas
 * guardan la puerta que la sustituye. Lo que se protege no es un detalle de
 * implementación: `/taxa?q=` devolvía el GÉNERO cuando la especie no estaba
 * («Quercus sp.» → Quercus), y el género son fotos de cualquier roble al lado
 * de un botón de comprar.
 */
describe("taxonCompleto", () => {
  const taxonValido = {
    id: 85274,
    name: "Rhopalostylis sapida",
    rank: "species",
    is_active: true,
    preferred_common_name: "Nīkau palm",
    observations_count: 7246,
    wikipedia_url: "http://en.wikipedia.org/wiki/Nikau",
    wikipedia_summary: "<p>La <b>nikau</b> es una palmera.</p>",
    listed_taxa: [
      { establishment_means: "native", place: { display_name: "New Zealand" } },
      { establishment_means: "endemic", place: { display_name: "Auckland, NZ" } },
      { establishment_means: "introduced", place: { display_name: "California" } },
      { establishment_means: "native", place: { display_name: "" } },
    ],
  };

  it("trae resumen y detalle en UNA sola peticion, y en castellano", async () => {
    responde({ results: [taxonValido] });

    const r = await taxonCompleto(85274);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(String(fetchMock.mock.calls[0][0])).toContain("/taxa/85274");
    // Sin `locale` la API contesta en ingles SIEMPRE, y la seccion quedaba con
    // un parrafo de la Wikipedia inglesa en medio de una ficha en castellano.
    expect(String(fetchMock.mock.calls[0][0])).toContain("locale=es");
    expect(r!.taxon).toMatchObject({
      id: 85274,
      nombreCientifico: "Rhopalostylis sapida",
      nombreComun: "Nīkau palm",
      observaciones: 7246,
    });
    expect(r!.detalle.resumenWikipedia).toBe("La nikau es una palmera.");
    expect(r!.detalle.lugaresNativos.map((l) => l.nombre)).toEqual(["New Zealand", "Auckland, NZ"]);
  });

  it("no consulta nada con un id que no designa un taxon", async () => {
    // 0 es el valor que significa «comprobado y sin taxon en iNaturalist».
    for (const malo of [0, -1, 1.5, NaN]) {
      await expect(taxonCompleto(malo)).resolves.toBeNull();
    }
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("pide el idioma de la tienda, no el del servidor", async () => {
    responde({ results: [taxonValido] });
    await taxonCompleto(85274, "en");
    expect(String(fetchMock.mock.calls[0][0])).toContain("locale=en");
  });

  it("rechaza un rango que no es una planta concreta", async () => {
    // El caso real: un id de GENERO guardado por error. Sus fotos serian de
    // cualquier especie del genero.
    responde({ results: [{ ...taxonValido, rank: "genus", name: "Quercus" }] });
    await expect(taxonCompleto(47851)).resolves.toBeNull();
  });

  it("rechaza un taxon jubilado", async () => {
    // iNaturalist fusiona taxones: un id guardado hace meses puede haber
    // dejado de ser valido, y seguir pintandolo publica una identificacion
    // que ellos ya retiraron.
    responde({ results: [{ ...taxonValido, is_active: false }] });
    await expect(taxonCompleto(85274)).resolves.toBeNull();
  });

  it("devuelve null si la API falla, sin lanzar", async () => {
    responde({}, false, 404);
    await expect(taxonCompleto(85274)).resolves.toBeNull();

    fetchMock.mockRejectedValueOnce(new Error("sin red"));
    await expect(taxonCompleto(85274)).resolves.toBeNull();
  });
});

describe("idiomaApi", () => {
  it("solo distingue los dos idiomas que sirve la tienda", () => {
    // i18next entrega "es-ES", "en-GB", "en-US"... y la API solo quiere el base
    expect(idiomaApi("en")).toBe("en");
    expect(idiomaApi("en-GB")).toBe("en");
    expect(idiomaApi("EN-US")).toBe("en");
    for (const otro of ["es", "es-ES", "fr", "pl", "", undefined]) {
      expect(idiomaApi(otro)).toBe("es");
    }
  });
});

describe("observacionesDeCampo", () => {
  it("lee las coordenadas en el orden correcto", async () => {
    // geojson es [lon, lat]. Invertirlo situa una palmera de Nueva Zelanda en
    // mitad del oceano, y el error pasa desapercibido porque sale un numero.
    responde({
      total_results: 1,
      results: [
        {
          id: 7,
          place_guess: "Westland, NZ",
          observed_on: "2025-12-02",
          geojson: { coordinates: [170.17, -43.35] },
          user: { login: "archie", name: "Archie" },
        },
      ],
    });

    const obs = await observacionesDeCampo(85274);
    expect(obs[0].lon).toBe(170.17);
    expect(obs[0].lat).toBe(-43.35);
    expect(obs[0].url).toBe("https://www.inaturalist.org/observations/7");
  });
});
