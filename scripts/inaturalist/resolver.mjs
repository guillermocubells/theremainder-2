#!/usr/bin/env node
/**
 * Resuelve el taxón de iNaturalist de cada planta del catálogo y mide qué
 * material licenciado tiene cada una.
 *
 * POR QUÉ ESTO NO SE HACE EN EL NAVEGADOR
 * ---------------------------------------
 * `GET /taxa?q=<nombre>&per_page=1` es una búsqueda difusa y SIEMPRE devuelve
 * algo si hay cualquier parecido. Con el catálogo real eso falla de tres formas
 * distintas, y las tres acaban igual: fotos de OTRA planta junto a un botón de
 * comprar.
 *
 *   1. `Quercus sp.` → devuelve el GÉNERO Quercus. Las fotos serían de
 *      cualquier roble del mundo.
 *   2. `Burretiokentia condapanna` no existe (la especie real es *Bentinckia
 *      condapanna*): la búsqueda cae al género Burretiokentia, que es otra
 *      planta de otro continente.
 *   3. Un sinónimo (`Livistona decipiens` → *Livistona decora*) sí resuelve
 *      bien, pero no hay forma de distinguirlo de los casos 1 y 2 sin mirar
 *      el rango y el nombre devuelto.
 *
 * Por eso la resolución se hace UNA VEZ aquí, se revisa, y se guarda en
 * `plants.inaturalist_taxon_id`. El navegador solo lee el id guardado.
 *
 * Uso:
 *   node scripts/inaturalist/resolver.mjs <plantas.json> [salida.json]
 *
 * El JSON de entrada es la salida de:
 *   select slug, name, scientific_name, family from public.plants where is_active;
 */

import { readFileSync, writeFileSync } from "node:fs";

const API = "https://api.inaturalist.org/v1";
const LICENCIAS = ["cc0", "cc-by", "cc-by-sa"];
/** iNaturalist pide ~1 petición/segundo y limita a 60/minuto sin clave. */
const PAUSA_MS = 1100;
const UA = "the-remainder/1.0 (catalogo de plantas; contacto via theremainder.pl)";

const dormir = (ms) => new Promise((r) => setTimeout(r, ms));

async function pedir(ruta) {
  for (let intento = 1; intento <= 3; intento++) {
    try {
      const res = await fetch(`${API}${ruta}`, {
        headers: { Accept: "application/json", "User-Agent": UA },
      });
      if (res.status === 429 || res.status >= 500) {
        await dormir(PAUSA_MS * intento * 3);
        continue;
      }
      if (!res.ok) return { _error: `HTTP ${res.status}` };
      return await res.json();
    } catch (err) {
      if (intento === 3) return { _error: String(err?.message ?? err) };
      await dormir(PAUSA_MS * intento * 3);
    }
  }
  return { _error: "agotados los reintentos" };
}

/** Normaliza para comparar nombres: minúsculas, sin acentos, sin «var./subsp./sp.» */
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

/** Un nombre tipo «Quercus sp.» o «Trachycarpus» no designa una especie. */
function esSoloGenero(nombre) {
  const n = (nombre ?? "").trim();
  if (/\bsp\.?$/i.test(n)) return true;
  return normalizar(n).split(" ").filter(Boolean).length < 2;
}

async function candidatos(nombreCientifico) {
  const q = encodeURIComponent(nombreCientifico.trim());

  // Lo que elegiría HOY el navegador, para poder comparar.
  const difusa = await pedir(`/taxa?q=${q}&per_page=1`);
  await dormir(PAUSA_MS);

  // Autocomplete devuelve varios y marca `matched_term`, que delata sinónimos.
  const auto = await pedir(`/taxa/autocomplete?q=${q}&per_page=8&is_active=true`);
  await dormir(PAUSA_MS);

  return {
    eleccionDifusa: difusa?.results?.[0]
      ? {
          id: difusa.results[0].id,
          name: difusa.results[0].name,
          rank: difusa.results[0].rank,
        }
      : null,
    candidatos: (auto?.results ?? []).map((t) => ({
      id: t.id,
      name: t.name,
      rank: t.rank,
      matched_term: t.matched_term ?? null,
      common: t.preferred_common_name ?? null,
      obs: t.observations_count ?? 0,
      ancestros: (t.ancestors ?? []).map((a) => a.name),
      extinto: !!t.extinct,
    })),
    error: difusa?._error ?? auto?._error ?? null,
  };
}

/** Cuenta fotos de grado investigación con licencia comercial. */
async function materialLicenciado(taxonId) {
  const data = await pedir(
    `/observations?taxon_id=${taxonId}&photo_license=${encodeURIComponent(LICENCIAS.join(","))}` +
      `&photos=true&quality_grade=research&order_by=votes&per_page=12`
  );
  await dormir(PAUSA_MS);

  if (data?._error) return { error: data._error, fotos: 0, muestras: [] };

  const muestras = [];
  for (const obs of data?.results ?? []) {
    for (const f of obs.photos ?? []) {
      if (!LICENCIAS.includes(f.license_code) || !f.attribution) continue;
      muestras.push({
        photoId: f.id,
        licencia: f.license_code,
        atribucion: f.attribution,
        obsId: obs.id,
        lugar: obs.place_guess ?? null,
        // El taxón IDENTIFICADO en la observación: si no es el nuestro, la foto
        // es de una subespecie o de otra cosa que colgaba del mismo nodo.
        taxonObservado: obs.taxon?.name ?? null,
        taxonObservadoId: obs.taxon?.id ?? null,
      });
      if (muestras.length >= 6) break;
    }
    if (muestras.length >= 6) break;
  }
  return { error: null, fotos: muestras.length, totalObs: data?.total_results ?? 0, muestras };
}

async function main() {
  const [entrada, salida = "inaturalist-resolucion.json"] = process.argv.slice(2);
  if (!entrada) {
    console.error("uso: node scripts/inaturalist/resolver.mjs <plantas.json> [salida.json]");
    process.exit(1);
  }

  const crudo = JSON.parse(readFileSync(entrada, "utf8"));
  const plantas = Array.isArray(crudo) ? crudo : (crudo.rows ?? []);
  console.error(`${plantas.length} plantas a resolver (~${Math.ceil((plantas.length * 3 * PAUSA_MS) / 60000)} min)`);

  const resultado = [];
  for (const [i, p] of plantas.entries()) {
    const nombre = (p.scientific_name || p.name || "").trim();
    const fila = {
      slug: p.slug,
      nombreCatalogo: p.name ?? null,
      nombreCientifico: nombre,
      familia: p.family ?? null,
      soloGenero: esSoloGenero(nombre),
      // El slug es la identidad del producto (la URL). Cuando contradice a
      // scientific_name, uno de los dos está mal y no se puede elegir a ciegas.
      slugCoincideConNombre:
        normalizar(nombre).split(" ")[0] === normalizar((p.slug ?? "").replace(/-/g, " ")).split(" ")[0],
    };

    if (!nombre) {
      fila.veredicto = "sin-nombre";
      resultado.push(fila);
      continue;
    }

    const c = await candidatos(nombre);
    Object.assign(fila, c);

    // Mejor candidato: rango especie o inferior y nombre que normaliza igual
    const objetivo = normalizar(nombre);
    const exacto = (c.candidatos ?? []).find(
      (t) => normalizar(t.name) === objetivo && ["species", "subspecies", "variety", "form"].includes(t.rank)
    );
    const porSinonimo = (c.candidatos ?? []).find(
      (t) =>
        t.matched_term &&
        normalizar(t.matched_term) === objetivo &&
        ["species", "subspecies", "variety", "form"].includes(t.rank)
    );

    fila.coincidenciaExacta = exacto ?? null;
    fila.coincidenciaPorSinonimo = exacto ? null : (porSinonimo ?? null);

    const elegido = exacto ?? porSinonimo ?? null;
    fila.taxonPropuesto = elegido?.id ?? null;

    if (fila.soloGenero) fila.veredicto = "genero-no-vale";
    else if (exacto) fila.veredicto = "exacto";
    else if (porSinonimo) fila.veredicto = "sinonimo";
    else fila.veredicto = "revisar";

    // El riesgo que justifica todo esto: qué haría el navegador hoy
    fila.difusaSeriaOtraCosa =
      !!c.eleccionDifusa &&
      (c.eleccionDifusa.id !== fila.taxonPropuesto || !["species", "subspecies", "variety", "form"].includes(c.eleccionDifusa.rank));

    if (elegido) fila.material = await materialLicenciado(elegido.id);

    resultado.push(fila);
    console.error(
      `[${i + 1}/${plantas.length}] ${p.slug} → ${fila.veredicto}` +
        (elegido ? ` #${elegido.id} ${elegido.name} (${fila.material?.fotos ?? 0} fotos)` : "")
    );
  }

  writeFileSync(salida, JSON.stringify(resultado, null, 2));
  console.error(`\nescrito ${salida}`);

  const por = (v) => resultado.filter((r) => r.veredicto === v).length;
  console.error(
    `exacto=${por("exacto")} sinonimo=${por("sinonimo")} revisar=${por("revisar")} ` +
      `genero=${por("genero-no-vale")} sin-nombre=${por("sin-nombre")}`
  );
  console.error(`con fotos usables: ${resultado.filter((r) => (r.material?.fotos ?? 0) > 0).length}`);
  console.error(`donde la busqueda difusa habria elegido otra cosa: ${resultado.filter((r) => r.difusaSeriaOtraCosa).length}`);
}

main();
