/**
 * El motor de clima vive en dos sitios y tiene que ser el MISMO.
 *
 * La ficha de producto lo ejecuta en el navegador (`src/utils/climateFitEngine.ts`)
 * y la funcion edge `api-climate` lo ejecuta en el servidor
 * (`supabase/functions/_shared/climate-fit-engine.ts`). Son copias literales
 * porque Deno no resuelve los alias de Vite y el empaquetado de las funciones no
 * sale de `supabase/functions`.
 *
 * Dos copias es una solucion incomoda, pero la alternativa que habia era peor y
 * es justo la que se vino a cerrar: TRES implementaciones distintas contestando
 * "como le iria esta planta en mi zona", cada una con su resultado. Lo que hace
 * que dos copias sean aceptables es que su divergencia no pueda pasar
 * desapercibida, y eso es esta prueba: si alguien toca una y no la otra, falla
 * aqui y no en produccion.
 */
import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";

const PAREJAS: { canonico: string; copia: string }[] = [
  {
    canonico: "src/utils/climateFitEngine.ts",
    copia: "supabase/functions/_shared/climate-fit-engine.ts",
  },
  {
    canonico: "src/data/climateData.ts",
    copia: "supabase/functions/_shared/climate-data.ts",
  },
];

/** Normaliza solo los finales de linea: en Windows una copia puede cambiarlos. */
function leer(ruta: string): string {
  return readFileSync(resolve(process.cwd(), ruta), "utf8").replace(/\r\n/g, "\n");
}

describe("paridad entre el motor del navegador y el del servidor", () => {
  for (const { canonico, copia } of PAREJAS) {
    it(`${copia} es copia literal de ${canonico}`, () => {
      const a = leer(canonico);
      const b = leer(copia);

      if (a !== b) {
        const lineasA = a.split("\n");
        const lineasB = b.split("\n");
        const primera = lineasA.findIndex((l, i) => l !== lineasB[i]);
        throw new Error(
          `Las dos copias han divergido en la linea ${primera + 1}.\n` +
            `  ${canonico}: ${JSON.stringify(lineasA[primera] ?? "(fin de fichero)")}\n` +
            `  ${copia}: ${JSON.stringify(lineasB[primera] ?? "(fin de fichero)")}\n\n` +
            `Copia el canonico sobre la copia:\n  cp ${canonico} ${copia}`
        );
      }

      expect(a).toBe(b);
    });
  }

  it("las copias no importan nada, que es lo que las hace copiables", () => {
    // Un import con alias (@/...) romperia la funcion edge en tiempo de
    // despliegue, no aqui: por eso se comprueba antes.
    for (const { canonico, copia } of PAREJAS) {
      for (const ruta of [canonico, copia]) {
        const imports = leer(ruta)
          .split("\n")
          .filter((l) => /^\s*import\s/.test(l));
        expect(imports, `${ruta} no debe importar nada`).toEqual([]);
      }
    }
  });
});
