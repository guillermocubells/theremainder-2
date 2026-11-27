/**
 * Motor de adaptacion climatica — pruebas.
 *
 * Las fixtures son filas REALES del catalogo en produccion (26-nov-2026),
 * elegidas por sus extremos: la mas rustica, una intermedia, una tropical sin
 * temperatura minima declarada, y la que no tiene ni un dato climatico.
 *
 * La prueba que importa es `varia con la entrada`. El defecto que estas pruebas
 * existen para impedir no era un error, era una CONSTANTE: la funcion edge
 * `api-climate/fit` devolvia 63/C para cualquier planta en cualquier coordenada,
 * y una sola llamada no lo delata porque la respuesta parece sana. Solo lo
 * delata cruzar varias plantas con varias ubicaciones y comprobar que la salida
 * se mueve.
 */
import { describe, it, expect } from "vitest";
import {
  computeClimateFit,
  parseZoneToken,
  parseZoneRange,
  zoneMinTempC,
  zoneRangeFromList,
  normalizeTerm,
  locationClimateFamilies,
  type PlantClimateInput,
  type LocationClimate,
} from "@/utils/climateFitEngine";
import { EUROPEAN_CLIMATE_MAP } from "@/data/climateData";
import { analyzePostalCodeClimate } from "@/utils/viabilityCalculator";

// ── Fixtures reales ──────────────────────────────────────────────────

/** min -15 C, zonas 7a-9a. Lo mas rustico del catalogo. */
const QUERCUS: PlantClimateInput = {
  minTempC: -15,
  hardinessZones: ["7a", "7b", "8a", "8b", "9a"],
  climateZones: ["atlantico", "continental"],
  exposure: ["sol"],
  water: "medium",
  humidity: "medium",
};

/** min -4 C, zonas 9a-10a. Palmera atlantica de Nueva Zelanda. */
const RHOPALOSTYLIS: PlantClimateInput = {
  minTempC: -4,
  hardinessZones: ["9a", "9b", "10a"],
  climateZones: ["atlantico", "oceanico"],
  exposure: ["semisol"],
  water: "medium",
  humidity: "medium",
};

/** Tropical de montana: SIN min_temp_c, pero con zonas y clima. Datos parciales. */
const GEONOMA: PlantClimateInput = {
  minTempC: null,
  hardinessZones: ["10a", "10b", "11a"],
  climateZones: ["tropical", "subtropical", "oceanico"],
  exposure: ["semisol"],
  water: "high",
  humidity: "high",
};

/**
 * La planta sin ningun dato climatico. Es la prueba de honestidad: el servidor
 * le daba 63/C y grado "C" con cinco factores detallados.
 */
const SIN_DATOS: PlantClimateInput = {
  minTempC: null,
  hardinessZones: [],
  climateZones: [],
  exposure: [],
  water: null,
  humidity: null,
};

const MADRID = EUROPEAN_CLIMATE_MAP.spain.madrid as LocationClimate;
const CANARIAS = EUROPEAN_CLIMATE_MAP.spain.canarias as LocationClimate;
const ASTURIAS = EUROPEAN_CLIMATE_MAP.spain.asturias as LocationClimate;
const HELSINKI = EUROPEAN_CLIMATE_MAP.finland.helsinki as LocationClimate;
const MURCIA = EUROPEAN_CLIMATE_MAP.spain.murcia as LocationClimate;

// ── Lectura de zonas ─────────────────────────────────────────────────

describe("parseZoneToken", () => {
  it("lee zona y subzona", () => {
    expect(parseZoneToken("8a")).toBe(8);
    expect(parseZoneToken("8b")).toBe(8.5);
    expect(parseZoneToken("10a")).toBe(10);
    expect(parseZoneToken("11b")).toBe(11.5);
  });

  it("acepta la zona sin letra que trae el catalogo", () => {
    // Una fila real tiene "11" a secas en hardiness_zones
    expect(parseZoneToken("11")).toBe(11);
  });

  it("rechaza lo que no es una zona", () => {
    expect(parseZoneToken("")).toBeNull();
    expect(parseZoneToken("tropical")).toBeNull();
    expect(parseZoneToken("99")).toBeNull();
    expect(parseZoneToken("0")).toBeNull();
  });
});

describe("parseZoneRange", () => {
  it("lee el rango que entrega la ubicacion", () => {
    expect(parseZoneRange("Zona 8b-9a")).toEqual({ min: 8.5, max: 9, label: "8b-9a" });
    expect(parseZoneRange("Zona 10b-11")).toEqual({ min: 10.5, max: 11, label: "10b-11a" });
    expect(parseZoneRange("Zona 5b-6a")).toEqual({ min: 5.5, max: 6, label: "5b-6a" });
  });

  it("REGRESION: el parser anterior leia 'Zona 8b-9a' como la zona 89", () => {
    // `parseInt("Zona 8b-9a".replace(/[^0-9]/g, ""))` devolvia 89, un numero de
    // zona imposible que dejaba toda comparacion en "fuera de rango".
    const range = parseZoneRange("Zona 8b-9a");
    expect(range).not.toBeNull();
    expect(range!.min).toBeLessThan(14);
    expect(range!.max).toBeLessThan(14);
  });

  it("devuelve null sin entrada", () => {
    expect(parseZoneRange(null)).toBeNull();
    expect(parseZoneRange("")).toBeNull();
    expect(parseZoneRange("sin zona")).toBeNull();
  });
});

describe("zoneMinTempC", () => {
  it("coincide con la tabla USDA", () => {
    expect(zoneMinTempC(8)).toBeCloseTo(-12.2, 1);
    expect(zoneMinTempC(8.5)).toBeCloseTo(-9.4, 1);
    expect(zoneMinTempC(10)).toBeCloseTo(-1.1, 1);
    expect(zoneMinTempC(11)).toBeCloseTo(4.5, 1);
    expect(zoneMinTempC(6)).toBeCloseTo(-23.3, 1);
  });
});

describe("zoneRangeFromList", () => {
  it("resume la lista de la planta en un rango", () => {
    expect(zoneRangeFromList(["7a", "7b", "8a", "8b", "9a"])).toEqual({
      min: 7,
      max: 9,
      label: "7a-9a",
    });
  });

  it("ignora los valores que no son zonas", () => {
    expect(zoneRangeFromList(["tropical", "9b"])).toEqual({ min: 9.5, max: 9.5, label: "9b" });
  });

  it("devuelve null con lista vacia", () => {
    expect(zoneRangeFromList([])).toBeNull();
  });
});

describe("normalizeTerm", () => {
  it("iguala las variantes con y sin tilde que conviven en el catalogo", () => {
    // "mediterraneo" x7 y "mediterráneo" x3 son el mismo clima
    expect(normalizeTerm("mediterráneo")).toBe(normalizeTerm("mediterraneo"));
    expect(normalizeTerm("oceánico")).toBe("oceanico");
    expect(normalizeTerm("  ÁRIDO ")).toBe("arido");
  });
});

describe("locationClimateFamilies", () => {
  it("saca las familias de la region compuesta y descarta los matices", () => {
    // "continental_seco" -> continental (+ interior por sinonimo) y seco (+ arido)
    const madrid = locationClimateFamilies(MADRID);
    expect(madrid).toContain("continental");
    expect(madrid).toContain("seco");
    expect(madrid).not.toContain("humedo");
  });

  it("aplica los sinonimos atlantico/oceanico", () => {
    const asturias = locationClimateFamilies(ASTURIAS);
    expect(asturias).toContain("atlantico");
    expect(asturias).toContain("oceanico");
  });
});

// ── Honestidad ───────────────────────────────────────────────────────

describe("honestidad: sin datos no hay veredicto", () => {
  it("devuelve null para la planta sin ninguna variable climatica", () => {
    // El servidor le daba 63/100 y grado C con cinco factores explicados
    expect(computeClimateFit(SIN_DATOS, MADRID)).toBeNull();
  });

  it("devuelve null sin ubicacion", () => {
    expect(computeClimateFit(QUERCUS, null)).toBeNull();
    expect(computeClimateFit(QUERCUS, undefined)).toBeNull();
  });

  it("nunca devuelve 0 como puntuacion: o hay veredicto o es null", () => {
    const todas = [QUERCUS, RHOPALOSTYLIS, GEONOMA, SIN_DATOS];
    const ubicaciones = [MADRID, CANARIAS, ASTURIAS, HELSINKI, MURCIA];
    for (const p of todas) {
      for (const u of ubicaciones) {
        const r = computeClimateFit(p, u);
        if (r !== null) expect(r.score).toBeGreaterThan(0);
      }
    }
  });

  it("avisa cuando la valoracion es parcial y dice que falta", () => {
    const r = computeClimateFit(GEONOMA, CANARIAS);
    expect(r).not.toBeNull();
    expect(r!.missing).toContain("cold"); // no tiene min_temp_c
    expect(r!.coverage).toBeLessThan(100);
    expect(r!.warnings.some((w) => w.type === "partial_data")).toBe(true);
  });
});

// ── La prueba central: variacion ─────────────────────────────────────

describe("varia con la entrada", () => {
  it("la misma planta puntua distinto en zonas distintas", () => {
    const madrid = computeClimateFit(RHOPALOSTYLIS, MADRID)!;
    const asturias = computeClimateFit(RHOPALOSTYLIS, ASTURIAS)!;
    const canarias = computeClimateFit(RHOPALOSTYLIS, CANARIAS)!;

    const scores = new Set([madrid.score, asturias.score, canarias.score]);
    expect(scores.size).toBeGreaterThan(1);
  });

  it("plantas distintas puntuan distinto en la misma zona", () => {
    const quercus = computeClimateFit(QUERCUS, MADRID)!;
    const palmera = computeClimateFit(RHOPALOSTYLIS, MADRID)!;
    expect(quercus.score).not.toBe(palmera.score);
    // El roble aguanta -15 y Madrid baja a -9,4: sobra margen
    expect(quercus.score).toBeGreaterThan(palmera.score);
  });

  it("el caso absurdo: una tropical en Helsinki no puede salir bien", () => {
    const helsinki = computeClimateFit(GEONOMA, HELSINKI)!;
    const canarias = computeClimateFit(GEONOMA, CANARIAS)!;
    expect(helsinki.score).toBeLessThan(canarias.score);
    expect(helsinki.verdict).not.toBe("outdoor_year_round");
    expect(canarias.verdict).toBe("outdoor_year_round");
  });

  it("ninguna combinacion comparte puntuacion con todas las demas", () => {
    // Replica de la matriz que delato la constante del servidor
    const plantas = { QUERCUS, RHOPALOSTYLIS, GEONOMA };
    const ubicaciones = { MADRID, CANARIAS, ASTURIAS, HELSINKI, MURCIA };
    const scores: number[] = [];
    for (const p of Object.values(plantas)) {
      for (const u of Object.values(ubicaciones)) {
        const r = computeClimateFit(p, u);
        if (r) scores.push(r.score);
      }
    }
    expect(scores.length).toBeGreaterThan(10);
    expect(new Set(scores).size).toBeGreaterThan(3);
  });
});

// ── Veredictos ───────────────────────────────────────────────────────

describe("veredicto por margen termico", () => {
  it("el roble pasa el invierno en Madrid al exterior", () => {
    const r = computeClimateFit(QUERCUS, MADRID)!;
    // Madrid 8b -> -9,4 C; el roble aguanta -15 C
    expect(r.verdict).toBe("outdoor_year_round");
    expect(r.locationMinTempC).toBeCloseTo(-9.4, 1);
  });

  it("la palmera atlantica no pasa el invierno de Madrid al exterior", () => {
    const r = computeClimateFit(RHOPALOSTYLIS, MADRID)!;
    // Aguanta -4 C y Madrid baja a -9,4: 5,4 C por debajo
    expect(["container_only", "unsuitable_outdoors"]).toContain(r.verdict);
    expect(r.warnings.some((w) => w.type === "frost")).toBe(true);
  });

  it("la misma palmera si va al exterior en Canarias", () => {
    const r = computeClimateFit(RHOPALOSTYLIS, CANARIAS)!;
    expect(r.verdict).toBe("outdoor_year_round");
  });

  it("el techo por veredicto impide que el numero contradiga al texto", () => {
    const r = computeClimateFit(RHOPALOSTYLIS, HELSINKI)!;
    // Helsinki 5b-6a -> -26,1 C, muy por debajo de -4
    expect(r.verdict).toBe("unsuitable_outdoors");
    expect(r.score).toBeLessThanOrEqual(3);
  });
});

// ── Enganche con la ubicacion real ───────────────────────────────────

describe("integracion con el codigo postal", () => {
  it("un codigo postal de Madrid da un veredicto coherente", () => {
    const climate = analyzePostalCodeClimate("28001") as LocationClimate;
    const r = computeClimateFit(QUERCUS, climate)!;
    expect(r).not.toBeNull();
    expect(r.locationZoneLabel).toBe("8b-9a");
  });

  it("codigos postales de climas opuestos dan veredictos opuestos", () => {
    const asturias = analyzePostalCodeClimate("33001") as LocationClimate;
    const canarias = analyzePostalCodeClimate("35001") as LocationClimate;
    const enAsturias = computeClimateFit(GEONOMA, asturias)!;
    const enCanarias = computeClimateFit(GEONOMA, canarias)!;
    expect(enCanarias.score).toBeGreaterThan(enAsturias.score);
  });
});

// ── Ubicacion con datos parciales ────────────────────────────────────

describe("ubicacion que no trae todos los datos", () => {
  /**
   * Es el caso de una zona climatica curada en base de datos, que la funcion
   * edge puede resolver por coordenadas: da rusticidad, pero no humedad ni
   * insolacion. Esos huecos se marcan con un nivel negativo.
   */
  const SOLO_RUSTICIDAD: LocationClimate = {
    zone: "Zona curada",
    hardiness: "9a",
    humidity: "",
    sunIntensity: "",
    coldTolerance: 0,
    humidityLevel: -1,
    sunLevel: -1,
    region: "",
  };

  it("no puntua los factores que la ubicacion no trae", () => {
    const r = computeClimateFit(QUERCUS, SOLO_RUSTICIDAD)!;
    expect(r.missing).toContain("humidity");
    expect(r.missing).toContain("exposure");
    expect(r.missing).toContain("water");
    expect(r.missing).toContain("climate_type");
    expect(r.factors.map((f) => f.key).sort()).toEqual(["cold", "hardiness"]);
  });

  it("un hueco no se convierte en una puntuacion mala", () => {
    // Con el nivel a -1, la banda de humedad daria 2 sobre 10 si se puntuara
    const r = computeClimateFit(QUERCUS, SOLO_RUSTICIDAD)!;
    expect(r.factors.find((f) => f.key === "humidity")).toBeUndefined();
    expect(r.coverage).toBe(60); // 35 de frio + 25 de rusticidad
  });

  it("sigue dando veredicto si el frio alcanza, porque es lo que decide", () => {
    const r = computeClimateFit(QUERCUS, SOLO_RUSTICIDAD)!;
    expect(r.verdict).toBe("outdoor_year_round");
  });
});

// ── Datos de la planta que se contradicen entre si ───────────────────

describe("conflicto entre min_temp_c y hardiness_zones", () => {
  /**
   * Caso real y mayoritario: 22 de las 43 plantas con ambos datos declaran una
   * minima positiva junto a la zona 10a, que implica -1,1 C.
   */
  const CONTRADICTORIA: PlantClimateInput = {
    minTempC: 5,
    hardinessZones: ["10a", "10b", "11a"],
    climateZones: ["tropical", "subtropical"],
    exposure: ["semisol"],
    water: "medium",
    humidity: "medium",
  };

  it("descarta la rusticidad y manda la minima declarada", () => {
    const r = computeClimateFit(CONTRADICTORIA, CANARIAS)!;
    expect(r.discarded).toContain("hardiness");
    const hardiness = r.factors.find((f) => f.key === "hardiness")!;
    expect(hardiness.counted).toBe(false);
    expect(r.warnings.some((w) => w.type === "data_conflict")).toBe(true);
  });

  it("el factor descartado no entra en la media", () => {
    const r = computeClimateFit(CONTRADICTORIA, CANARIAS)!;
    const counted = r.factors.filter((f) => f.counted);
    const manual =
      counted.reduce((s, f) => s + f.score * f.weight, 0) /
      counted.reduce((s, f) => s + f.weight, 0);

    expect(r.coverage).toBe(75); // 100 menos los 25 de rusticidad
    // La media de los factores que cuentan sale 6,7, pero el veredicto la limita:
    // Canarias (zona 10b) baja a 1,7 C y la especie declara 5 C, asi que es
    // "en maceta" y el techo de ese veredicto es 5,5. El numero nunca puede
    // quedar por encima de lo que dice el texto.
    expect(manual).toBeGreaterThan(r.score);
    expect(r.score).toBe(5.5);
    expect(r.verdict).toBe("container_only");
  });

  it("no descarta nada cuando los dos datos cuadran", () => {
    // Quercus: -15 C y zona 7a (-17,8 C) -> 2,8 C de desajuste, dentro de tolerancia
    const r = computeClimateFit(QUERCUS, MADRID)!;
    expect(r.discarded).toHaveLength(0);
    expect(r.factors.every((f) => f.counted)).toBe(true);
  });

  it("la contradiccion no puede salvar un veredicto malo", () => {
    // En Madrid, 5 C declarados contra -9,4 C de minima: no hay discusion
    const r = computeClimateFit(CONTRADICTORIA, MADRID)!;
    expect(["container_only", "unsuitable_outdoors"]).toContain(r.verdict);
  });
});

// ── Factores ─────────────────────────────────────────────────────────

describe("factores", () => {
  it("cada factor evaluado trae peso, puntuacion y explicacion", () => {
    const r = computeClimateFit(QUERCUS, MADRID)!;
    expect(r.factors.length).toBeGreaterThanOrEqual(4);
    for (const f of r.factors) {
      expect(f.weight).toBeGreaterThan(0);
      expect(f.score).toBeGreaterThanOrEqual(0);
      expect(f.score).toBeLessThanOrEqual(10);
      expect(f.detail.length).toBeGreaterThan(10);
    }
  });

  it("el peso solo se reparte entre los factores evaluables", () => {
    const completa = computeClimateFit(QUERCUS, MADRID)!;
    const parcial = computeClimateFit(GEONOMA, CANARIAS)!;
    expect(completa.coverage).toBe(100);
    expect(parcial.coverage).toBeLessThan(100);
    expect(parcial.coverage).toBeGreaterThanOrEqual(50);
  });

  it("avisa del drenaje cuando una planta de poco riego cae en zona muy humeda", () => {
    const seca: PlantClimateInput = { ...QUERCUS, water: "low", humidity: "low" };
    const r = computeClimateFit(seca, ASTURIAS)!;
    expect(r.warnings.some((w) => w.type === "drainage")).toBe(true);
  });
});
