#!/usr/bin/env node
/**
 * Convierte la salida de `verificar.mjs` en la migración que fija
 * `plants.inaturalist_taxon_id`.
 *
 * La migración se genera, no se escribe a mano, porque son 45 filas y cada una
 * lleva pegado el motivo por el que tiene ese valor. Escribirlas a mano
 * garantiza que el motivo y el número se separen en la primera corrección.
 *
 * DOS VALORES, DOS SIGNIFICADOS DISTINTOS:
 *   <id>  el taxón quedó fijado y revisado
 *   0     comprobado y SIN taxón utilizable. No es "falta por hacer": es una
 *         respuesta. Sin el 0 habría que volver a mirar estas plantas en cada
 *         repaso, y son justo las que nunca van a resolver.
 *   NULL  sin comprobar todavía (lo que tienen las plantas nuevas)
 *
 * Uso: node scripts/inaturalist/generar-sql.mjs <verificado.json> <overrides.json> <salida.sql>
 *
 * `overrides.json` es `{ "<slug>": { "taxon": <id|0>, "motivo": "..." } }` y
 * manda sobre lo que diga el automático: ahí entran las decisiones humanas y
 * las de la verificación botánica.
 */

import { readFileSync, writeFileSync } from "node:fs";

const [entrada, overridesPath, salida] = process.argv.slice(2);
if (!entrada || !salida) {
  console.error("uso: node scripts/inaturalist/generar-sql.mjs <verificado.json> <overrides.json> <salida.sql>");
  process.exit(1);
}

const filas = JSON.parse(readFileSync(entrada, "utf8"));
const overrides = overridesPath && overridesPath !== "-" ? JSON.parse(readFileSync(overridesPath, "utf8")) : {};

const MOTIVOS = {
  exacto: (f) => `${f.ficha.name}: nombre exacto y familia ${f.ficha.familia} coincide`,
  sinonimo: (f) => `${f.nombreCientifico} es sinonimo de ${f.ficha.name}`,
  "resuelto-con-otro-nombre": (f) =>
    `scientific_name ("${f.nombreCientifico}") no existe; resuelto por name ("${f.resueltoCon}")`,
  "genero-no-vale": () => `nombre de genero ("sp."), no designa una especie`,
  "SIN-TAXON": (f) => `"${f.nombreCientifico}" no existe en iNaturalist`,
  "FAMILIA-DISTINTA": (f) => `RECHAZADO: familia ${f.ficha?.familia} != ${f.familiaCatalogo}`,
  "TAXON-JUBILADO": (f) => `RECHAZADO: taxon #${f.taxonPropuesto} jubilado en iNaturalist`,
};

const sql = [];
sql.push(`-- Fija el taxon de iNaturalist de cada planta del catalogo.
--
-- GENERADO por scripts/inaturalist/generar-sql.mjs. No editar a mano: volver a
-- generarlo cambiando scripts/inaturalist/overrides.json.
--
-- POR QUE ESTA COLUMNA EXISTE Y LA WEB NO BUSCA POR NOMBRE
-- -------------------------------------------------------
-- Hasta aqui la ficha resolvia el taxon buscando el nombre cientifico en cada
-- visita, con GET /taxa?q=<nombre>&per_page=1. Medido contra la API real sobre
-- las 45 especies activas, eso no fallaba devolviendo "no encontrado": fallaba
-- devolviendo OTRA ESPECIE, con rango especie y nombre verosimil.
--
--   "Quercus sp."  -> Quercus obtusata  (un roble mexicano concreto)
--   "Zamia sp."    -> Zamia spartea
--
-- Un control de rango no detecta ninguno de los dos, porque los dos son
-- rango especie. Lo que se publicaba era una foto de campo de otra planta
-- junto a un boton de comprar, y de paso una afirmacion sobre que especie
-- vende la tienda.
--
-- Por eso la resolucion se hace una vez, fuera de la web, con revision
-- botanica (scripts/inaturalist/resolver.mjs y verificar.mjs), y aqui queda
-- fijada. El navegador solo lee este numero.
--
-- 0 significa "comprobado y sin taxon utilizable", no "pendiente". Sin esa
-- distincion las plantas que nunca van a resolver se reconsultarian en cada
-- repaso.`);
sql.push("");

let pins = 0;
let ceros = 0;
let sinDecidir = 0;

for (const f of filas) {
  const ov = overrides[f.slug];
  let valor;
  let motivo;

  if (ov) {
    valor = ov.taxon;
    motivo = `${ov.motivo} [revision humana]`;
  } else if (["exacto", "sinonimo", "resuelto-con-otro-nombre"].includes(f.veredicto) && f.taxonPropuesto) {
    valor = f.taxonPropuesto;
    motivo = MOTIVOS[f.veredicto](f);
  } else if (["genero-no-vale", "SIN-TAXON"].includes(f.veredicto)) {
    valor = 0;
    motivo = MOTIVOS[f.veredicto](f);
  } else {
    sinDecidir++;
    sql.push(`-- SIN DECIDIR: ${f.slug} (${f.veredicto}) -- ${MOTIVOS[f.veredicto]?.(f) ?? ""}`);
    continue;
  }

  if (valor === 0) ceros++;
  else pins++;

  const fotos = f.fotosUsables ?? 0;
  sql.push(`-- ${f.slug}: ${motivo}${valor ? ` | ${fotos > 0 ? `${fotos}+ fotos usables` : "sin fotos reutilizables: solo area nativa y observaciones"}` : ""}`);
  sql.push(
    `UPDATE public.plants SET inaturalist_taxon_id = ${valor} WHERE slug = '${f.slug.replace(/'/g, "''")}';`
  );
}

sql.push("");
sql.push(`-- ${pins} taxones fijados, ${ceros} comprobados sin taxon utilizable, ${sinDecidir} sin decidir.`);
sql.push("");
sql.push(`-- Control: ninguna planta activa debe quedar sin comprobar tras esto.
DO $$
DECLARE pendientes int;
BEGIN
  SELECT count(*) INTO pendientes
  FROM public.plants WHERE is_active AND inaturalist_taxon_id IS NULL;
  IF pendientes > 0 THEN
    RAISE WARNING 'quedan % plantas activas sin taxon comprobado', pendientes;
  END IF;
END $$;`);

writeFileSync(salida, sql.join("\n") + "\n");
console.error(`escrito ${salida}: ${pins} fijados, ${ceros} a 0, ${sinDecidir} sin decidir`);
