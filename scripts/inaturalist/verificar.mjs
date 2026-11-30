#!/usr/bin/env node
/**
 * Segunda pasada sobre la salida de `resolver.mjs`:
 *
 *   1. **Comprueba la FAMILIA** de cada taxón propuesto contra la que dice el
 *      catálogo. Un nombre puede coincidir letra por letra y ser otra planta:
 *      *Ixora margaretae* (Rubiaceae) y *Oxera margaretae* (Lamiaceae) son el
 *      caso real que hay aquí. Un control de rango no distingue eso; la familia
 *      sí.
 *   2. **Reintenta las que no resolvieron** con el otro nombre que guarda la
 *      tabla. `plants` tiene DOS nombres por planta (`name` y
 *      `scientific_name`) y en 6 de 45 no dicen lo mismo: en unas el bueno es
 *      uno y en otras el otro, así que probar los dos es la única forma de
 *      saber si existe la especie o no.
 *
 * Uso: node scripts/inaturalist/verificar.mjs <resolucion.json> [salida.json]
 */

import { readFileSync, writeFileSync } from "node:fs";

const API = "https://api.inaturalist.org/v1";
const PAUSA_MS = 1100;
const UA = "the-remainder/1.0 (catalogo de plantas; contacto via theremainder.pl)";
const RANGOS_OK = ["species", "subspecies", "variety", "form", "hybrid"];

const dormir = (ms) => new Promise((r) => setTimeout(r, ms));

async function pedir(ruta) {
  for (let i = 1; i <= 3; i++) {
    try {
      const res = await fetch(`${API}${ruta}`, {
        headers: { Accept: "application/json", "User-Agent": UA },
      });
      if (res.status === 429 || res.status >= 500) {
        await dormir(PAUSA_MS * i * 3);
        continue;
      }
      if (!res.ok) return { _error: `HTTP ${res.status}` };
      return await res.json();
    } catch (err) {
      if (i === 3) return { _error: String(err?.message ?? err) };
      await dormir(PAUSA_MS * i * 3);
    }
  }
  return { _error: "agotados los reintentos" };
}

function normalizar(nombre) {
  return (nombre ?? "")
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/\b(var|subsp|ssp|cv)\.\s*/g, " ")
    .replace(/\bsp\.?\s*$/g, " ")
    .replace(/[^a-z\s]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

async function fichaTaxon(id) {
  const d = await pedir(`/taxa/${id}`);
  await dormir(PAUSA_MS);
  const t = d?.results?.[0];
  if (!t) return { error: d?._error ?? "sin resultado" };
  const ancestros = (t.ancestors ?? []).map((a) => ({ rank: a.rank, name: a.name }));
  return {
    id: t.id,
    name: t.name,
    rank: t.rank,
    activo: t.is_active !== false,
    extinto: !!t.extinct,
    familia: ancestros.find((a) => a.rank === "family")?.name ?? null,
    genero: ancestros.find((a) => a.rank === "genus")?.name ?? null,
    orden: ancestros.find((a) => a.rank === "order")?.name ?? null,
    obs: t.observations_count ?? 0,
    comun: t.preferred_common_name ?? null,
    wikipedia: t.wikipedia_url ?? null,
    // Un taxón jubilado apunta al vigente que lo absorbió
    aceptadoEn: t.current_synonymous_taxon_ids ?? null,
  };
}

/**
 * Cuenta fotos de grado investigación con licencia comercial.
 *
 * Hace falta aquí y no solo en `resolver.mjs`: las plantas que se resuelven en
 * esta segunda pasada nunca pasaron por la medición, y su contador quedaba a 0
 * — indistinguible de «medido y no hay ninguna». Un cero que significa «no
 * medido» es peor que no tener el dato, porque se lee como medido.
 */
async function contarFotos(taxonId) {
  const LIC = ["cc0", "cc-by", "cc-by-sa"];
  const d = await pedir(
    `/observations?taxon_id=${taxonId}&photo_license=${encodeURIComponent(LIC.join(","))}` +
      `&photos=true&quality_grade=research&order_by=votes&per_page=12`
  );
  await dormir(PAUSA_MS);
  if (d?._error) return null;
  let n = 0;
  for (const o of d?.results ?? []) {
    for (const f of o.photos ?? []) if (LIC.includes(f.license_code) && f.attribution) n++;
  }
  return n;
}

/** Busca una especie EXACTA por nombre, sin aceptar aproximaciones. */
async function buscarExacta(nombre) {
  const objetivo = normalizar(nombre);
  if (!objetivo || objetivo.split(" ").length < 2) return { intento: nombre, resultado: null, motivo: "no es un binomio" };

  const d = await pedir(`/taxa/autocomplete?q=${encodeURIComponent(nombre)}&per_page=10&is_active=true`);
  await dormir(PAUSA_MS);
  const cands = d?.results ?? [];

  const exacto = cands.find((t) => normalizar(t.name) === objetivo && RANGOS_OK.includes(t.rank));
  const porSinonimo = cands.find(
    (t) => t.matched_term && normalizar(t.matched_term) === objetivo && RANGOS_OK.includes(t.rank)
  );
  const elegido = exacto ?? porSinonimo ?? null;

  return {
    intento: nombre,
    resultado: elegido ? { id: elegido.id, name: elegido.name, rank: elegido.rank, via: exacto ? "exacto" : "sinonimo" } : null,
    motivo: elegido ? null : `${cands.length} candidatos, ninguno coincide`,
    candidatosVistos: cands.slice(0, 5).map((t) => `#${t.id} ${t.name} [${t.rank}]`),
  };
}

async function main() {
  const [entrada, salida = "inaturalist-verificado.json"] = process.argv.slice(2);
  if (!entrada) {
    console.error("uso: node scripts/inaturalist/verificar.mjs <resolucion.json> [salida.json]");
    process.exit(1);
  }

  const filas = JSON.parse(readFileSync(entrada, "utf8"));
  const salidaFilas = [];

  for (const [i, f] of filas.entries()) {
    const out = {
      slug: f.slug,
      nombreCatalogo: f.nombreCatalogo,
      nombreCientifico: f.nombreCientifico,
      familiaCatalogo: f.familia,
      veredictoPrevio: f.veredicto,
      taxonPropuesto: f.taxonPropuesto ?? null,
      // null = no medido. Distinto de 0 = medido y no hay ninguna.
      fotosUsables: f.material ? f.material.fotos : null,
    };

    if (f.taxonPropuesto) {
      const ficha = await fichaTaxon(f.taxonPropuesto);
      out.ficha = ficha;
      const fCat = normalizar(f.familia ?? "");
      const fApi = normalizar(ficha.familia ?? "");
      out.familiaCoincide = !fCat || !fApi ? null : fCat === fApi;
      out.veredicto =
        out.familiaCoincide === false
          ? "FAMILIA-DISTINTA"
          : !ficha.activo
            ? "TAXON-JUBILADO"
            : f.veredicto;
    } else {
      // Reintento con el otro nombre de la tabla y con el binomio recortado
      const intentos = [];
      const vistos = new Set([f.nombreCientifico]);
      for (const alt of [f.nombreCatalogo, (f.nombreCientifico ?? "").split(/\s+/).slice(0, 2).join(" ")]) {
        const a = (alt ?? "").trim();
        if (!a || vistos.has(a)) continue;
        vistos.add(a);
        intentos.push(await buscarExacta(a));
      }
      out.reintentos = intentos;
      const bueno = intentos.find((t) => t.resultado);
      if (bueno) {
        const ficha = await fichaTaxon(bueno.resultado.id);
        out.taxonPropuesto = bueno.resultado.id;
        out.ficha = ficha;
        out.resueltoCon = bueno.intento;
        const fCat = normalizar(f.familia ?? "");
        const fApi = normalizar(ficha.familia ?? "");
        out.familiaCoincide = !fCat || !fApi ? null : fCat === fApi;
        out.veredicto = out.familiaCoincide === false ? "FAMILIA-DISTINTA" : "resuelto-con-otro-nombre";
        if (out.veredicto !== "FAMILIA-DISTINTA") out.fotosUsables = await contarFotos(bueno.resultado.id);
      } else {
        out.veredicto = f.veredicto === "genero-no-vale" ? "genero-no-vale" : "SIN-TAXON";
      }
    }

    salidaFilas.push(out);
    console.error(
      `[${i + 1}/${filas.length}] ${out.slug} → ${out.veredicto}` +
        (out.ficha?.id ? ` #${out.ficha.id} ${out.ficha.name} fam=${out.ficha.familia}` : "")
    );
  }

  writeFileSync(salida, JSON.stringify(salidaFilas, null, 2));
  console.error(`\nescrito ${salida}`);
  const cuenta = {};
  for (const f of salidaFilas) cuenta[f.veredicto] = (cuenta[f.veredicto] ?? 0) + 1;
  console.error(cuenta);
}

main();
