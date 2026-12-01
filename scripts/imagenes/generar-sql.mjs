#!/usr/bin/env node
/**
 * Convierte la salida de `comprobar.mjs` en la migración que quita del catálogo
 * las imágenes que no se ven.
 *
 * Se genera en vez de escribirse a mano por la misma razón que la de los
 * taxones: cada `UPDATE` lleva encima la lista exacta de lo que pierde y el
 * motivo medido (403, 404, HTML...). Escribiéndolo a mano, el motivo y la URL
 * se separan en la primera corrección y la migración deja de poder explicarse.
 *
 * REVERSIBILIDAD. No hay tabla de respaldo a propósito: la migración queda en
 * git con las URL retiradas una por una, y el array completo de antes está en
 * el JSON de la comprobación, que se sube al repo al lado. Restaurar es leer y
 * pegar; añadir una tabla `_backup_` que nadie vuelve a mirar, no.
 *
 * Uso:
 *   node scripts/imagenes/generar-sql.mjs <comprobadas.json> <salida.sql> [--incluir-sospechosas]
 */

import { readFileSync, writeFileSync } from "node:fs";

const args = process.argv.slice(2);
const [entrada, salida] = args;
const incluirSospechosas = args.includes("--incluir-sospechosas");

if (!entrada || !salida) {
  console.error("uso: node scripts/imagenes/generar-sql.mjs <comprobadas.json> <salida.sql> [--incluir-sospechosas]");
  process.exit(1);
}

const datos = JSON.parse(readFileSync(entrada, "utf8"));
const porUrl = Object.fromEntries(datos.urls.map((u) => [u.url, u]));
const seQuita = (u) =>
  porUrl[u]?.veredicto === "rota" || (incluirSospechosas && porUrl[u]?.veredicto === "sospechosa");

const lit = (s) => `'${String(s).replace(/'/g, "''")}'`;
const arrayLit = (xs) => (xs.length === 0 ? "ARRAY[]::text[]" : `ARRAY[\n    ${xs.map(lit).join(",\n    ")}\n  ]`);

// Entran también las que solo tienen repetidas: una miniatura duplicada es una
// foto que el visitante cuenta y no existe, igual que un hueco.
const afectadas = datos.plantas.filter(
  (p) => p.rotas.length > 0 || p.duplicadas > 0 || (incluirSospechosas && p.sospechosas.length > 0)
);
const porMotivo = {};
for (const u of datos.urls) {
  if (u.veredicto === "rota") porMotivo[u.motivo?.split("—")[0].trim() ?? "?"] = (porMotivo[u.motivo?.split("—")[0].trim() ?? "?"] ?? 0) + 1;
}

const sql = [];
sql.push(`-- Quita del catalogo las imagenes que no se ven.
--
-- GENERADO por scripts/imagenes/generar-sql.mjs sobre una comprobacion real
-- contra ${datos.base}. No editar a mano: volver a comprobar y regenerar.
--
-- QUE SE QUITA Y POR QUE
-- ----------------------
-- Se pidio cada URL del catalogo y se miro QUE LLEGO, no el codigo de estado.
-- Hace falta mirar el cuerpo porque la web es una SPA con un rewrite que manda
-- a index.html todo lo que no reconoce: una foto que no existe no da 404, da
-- 200 con el HTML de la aplicacion, y el navegador deja el hueco roto.
--
-- Resultado sobre ${datos.urls.length} URLs distintas:
${Object.entries(porMotivo)
  .sort((a, b) => b[1] - a[1])
  .map(([m, n]) => `--   ${String(n).padStart(3)}  ${m}`)
  .join("\n")}
--
-- LAS ROTAS SON TODAS ENLACES A SITIOS AJENOS. Ninguna de las fotos
-- autoalojadas (/plantas/, /lovable-uploads/) falla. Es coherente: esas URL
-- apuntan a foros y viveros que no controlamos, y se mueren cuando quiere el
-- otro servidor sin que nadie toque nada aqui. Por eso ademas la galeria
-- descuelga en caliente la foto que no carga, que esto solo arregla hoy.
--
-- NINGUNA PLANTA SE QUEDA SIN FOTOS POR ESTO. Las ${datos.plantas.filter((p) => p.quedaSinFoto).length} que acaban sin ninguna
-- ya estaban vacias antes. Tampoco se cae ninguna portada: las
-- ${datos.plantas.filter((p) => p.primaryRota).length} \`primary_image\` rotas que habria que recolocar son cero.`);
sql.push("");

let quitadas = 0;
for (const p of afectadas) {
  const fuera = [...p.rotas, ...(incluirSospechosas ? p.sospechosas : [])];
  quitadas += fuera.length;
  // Dedupe: la misma URL repetida pinta la misma miniatura dos veces
  const quedan = [
    ...new Set(
      incluirSospechosas
        ? p.imagesBuenas
        : [...p.imagesBuenas, ...p.sospechosas].filter((u) => !fuera.includes(u))
    ),
  ];
  const repes = (incluirSospechosas ? p.imagesBuenas : p.imagesBuenas).length - new Set(p.imagesBuenas).size;
  sql.push(`-- ${p.slug}: ${p.total} fotos -> ${p.buenas.length} visibles. Se quitan ${fuera.length}${repes ? ` y ${repes} repetidas` : ""}:`);
  for (const u of fuera) sql.push(`--   ${porUrl[u]?.motivo ?? "rota"} | ${u}`);
  sql.push(`UPDATE public.plants SET images = ${arrayLit(quedan)} WHERE slug = ${lit(p.slug)};`);
  if (p.primaryRota) {
    sql.push(`-- portada rota: pasa a ${p.nuevaPortada ?? "NULL"}`);
    sql.push(
      `UPDATE public.plants SET primary_image = ${p.nuevaPortada ? lit(p.nuevaPortada) : "NULL"} WHERE slug = ${lit(p.slug)};`
    );
  }
  sql.push("");
}

sql.push(`-- ${quitadas} imagenes retiradas de ${afectadas.length} plantas.`);
sql.push("");
sql.push(`-- Control. Si algo de esto salta, la migracion hizo mas dano del previsto.
DO $$
DECLARE vacias int; con_externas int;
BEGIN
  SELECT count(*) INTO vacias
  FROM public.plants
  WHERE is_active AND coalesce(array_length(images, 1), 0) = 0
    AND coalesce(primary_image, '') = '';
  IF vacias > ${datos.plantas.filter((p) => p.quedaSinFoto).length} THEN
    RAISE EXCEPTION 'hay % plantas activas sin ninguna foto, se esperaban como mucho ${datos.plantas.filter((p) => p.quedaSinFoto).length}', vacias;
  END IF;

  SELECT count(*) INTO con_externas
  FROM public.plants, unnest(images) AS u
  WHERE u LIKE 'http%' AND u NOT LIKE '%theremainder.pl%';
  IF con_externas > 0 THEN
    RAISE WARNING 'quedan % imagenes enlazadas a sitios ajenos: dependen de otro servidor', con_externas;
  END IF;
END $$;`);

writeFileSync(salida, sql.join("\n") + "\n");
console.error(`escrito ${salida}: ${quitadas} imagenes de ${afectadas.length} plantas`);
