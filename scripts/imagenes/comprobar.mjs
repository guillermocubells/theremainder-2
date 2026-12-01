#!/usr/bin/env node
/**
 * Comprueba, una por una, si las imágenes del catálogo se ven de verdad.
 *
 * LA TRAMPA QUE OBLIGA A ESCRIBIR ESTO
 * ------------------------------------
 * Un `404` sería fácil de detectar. Lo que pasa aquí es peor: la web es una SPA
 * con un *rewrite* que manda a `index.html` todo lo que no reconoce. Una foto
 * que no existe en `/plantas/` NO devuelve 404: devuelve **200 con el HTML de
 * la aplicación**, unos 2 KB. El navegador recibe un `<img>` con un documento
 * HTML dentro, no puede pintarlo y deja el hueco roto.
 *
 * Por eso aquí no se mira el código de estado, se mira QUÉ llegó:
 *
 *   - `content-type` que no empiece por `image/` -> rota, aunque dé 200.
 *   - cuerpo que empieza por `<!DOCTYPE` o `<html` -> rota (es el index.html).
 *   - cuerpo demasiado pequeño para ser una imagen -> sospechosa.
 *
 * Y una segunda clase de rotura, de otra naturaleza: las URL que apuntan a
 * sitios ajenos (foros, viveros). Esas no dependen de nosotros — el día que el
 * otro servidor cambie, ponga un 403 o borre el fichero, el hueco aparece en
 * nuestra ficha sin que nadie toque nada.
 *
 * Uso:
 *   node scripts/imagenes/comprobar.mjs <imgs.json> [salida.json] [--base https://theremainder.pl]
 *
 * `imgs.json` es la salida de:
 *   select slug, name, is_active, primary_image, images from public.plants;
 */

import { readFileSync, writeFileSync } from "node:fs";

const args = process.argv.slice(2);
const entrada = args[0];
const salida = args[1]?.startsWith("--") ? "imagenes-comprobadas.json" : (args[1] ?? "imagenes-comprobadas.json");
const baseIdx = args.indexOf("--base");
const BASE = baseIdx >= 0 ? args[baseIdx + 1] : "https://theremainder.pl";
const CONCURRENCIA = 6;
const TIMEOUT_MS = 20000;
/** Un JPEG/PNG de verdad no baja de esto ni comprimido al máximo. */
const BYTES_MINIMOS = 600;

if (!entrada) {
  console.error("uso: node scripts/imagenes/comprobar.mjs <imgs.json> [salida.json] [--base URL]");
  process.exit(1);
}

const UA =
  "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36";

function absoluta(u) {
  if (/^https?:\/\//i.test(u)) return u;
  return BASE.replace(/\/$/, "") + (u.startsWith("/") ? u : "/" + u);
}

async function comprobar(u) {
  const url = absoluta(u);
  const externa = /^https?:\/\//i.test(u) && !url.startsWith(BASE);
  const ctrl = new AbortController();
  const t = setTimeout(() => ctrl.abort(), TIMEOUT_MS);

  try {
    // GET y no HEAD: un HEAD puede contestar bien y el GET devolver el HTML del
    // rewrite. Lo que se publica es el GET, así que es el GET lo que se mide.
    const res = await fetch(url, {
      signal: ctrl.signal,
      redirect: "follow",
      headers: { "User-Agent": UA, Accept: "image/avif,image/webp,image/*,*/*;q=0.8" },
    });
    const ct = (res.headers.get("content-type") || "").toLowerCase();
    const buf = Buffer.from(await res.arrayBuffer());
    const cabecera = buf.subarray(0, 64).toString("latin1").trim().toLowerCase();

    let veredicto = "ok";
    let motivo = null;

    if (!res.ok) {
      veredicto = "rota";
      motivo = `HTTP ${res.status}`;
    } else if (cabecera.startsWith("<!doctype") || cabecera.startsWith("<html") || cabecera.startsWith("<?xml")) {
      veredicto = "rota";
      motivo = `200 pero devuelve HTML (${buf.length} b) — el rewrite de la SPA`;
    } else if (!ct.startsWith("image/")) {
      veredicto = "rota";
      motivo = `content-type "${ct || "(vacio)"}"`;
    } else if (buf.length < BYTES_MINIMOS) {
      veredicto = "sospechosa";
      motivo = `solo ${buf.length} bytes`;
    }

    return { url: u, resuelta: url, externa, veredicto, motivo, status: res.status, contentType: ct, bytes: buf.length };
  } catch (err) {
    const e = err?.name === "AbortError" ? `sin respuesta en ${TIMEOUT_MS / 1000} s` : String(err?.message ?? err);
    return { url: u, resuelta: url, externa, veredicto: "rota", motivo: e, status: null, contentType: null, bytes: 0 };
  } finally {
    clearTimeout(t);
  }
}

async function enTandas(items, n, fn) {
  const out = new Array(items.length);
  let i = 0;
  await Promise.all(
    Array.from({ length: Math.min(n, items.length) }, async () => {
      while (i < items.length) {
        const k = i++;
        out[k] = await fn(items[k], k);
      }
    })
  );
  return out;
}

const crudo = JSON.parse(readFileSync(entrada, "utf8"));
const plantas = Array.isArray(crudo) ? crudo : (crudo.rows ?? []);

// Una URL puede estar en varias plantas: se comprueba UNA vez.
const unicas = [...new Set(plantas.flatMap((p) => [p.primary_image, ...(p.images ?? [])].filter(Boolean)))];
console.error(`${unicas.length} URLs distintas en ${plantas.length} plantas. Base: ${BASE}`);

let hechas = 0;
const resultados = await enTandas(unicas, CONCURRENCIA, async (u) => {
  const r = await comprobar(u);
  hechas++;
  if (r.veredicto !== "ok" || hechas % 25 === 0) {
    console.error(`[${hechas}/${unicas.length}] ${r.veredicto.toUpperCase()} ${u}${r.motivo ? " — " + r.motivo : ""}`);
  }
  return r;
});

const porUrl = Object.fromEntries(resultados.map((r) => [r.url, r]));

// Vista por planta: qué se cae y con qué se queda.
//
// `primary_image` y `images` son DOS columnas y se tratan por separado. Juntarlas
// en una lista para contar parece inocuo y no lo es: la portada suele estar
// también dentro de `images`, así que al escribir la lista filtrada de vuelta en
// `images` se duplicaría la portada — y en las plantas donde no estaba, se
// colaría. Aquí se cuentan juntas solo para saber si la planta se queda sin
// nada; lo que se escribe sale de `imagesBuenas`, que viene solo de `images`.
const porPlanta = plantas.map((p) => {
  const deImages = (p.images ?? []).filter(Boolean);
  const porVeredicto = (v) => deImages.filter((u) => porUrl[u]?.veredicto === v);

  const imagesBuenas = porVeredicto("ok");
  const rotas = porVeredicto("rota");
  const sospechosas = porVeredicto("sospechosa");

  const primary = p.primary_image || null;
  const primaryOk = !!primary && porUrl[primary]?.veredicto === "ok";
  const primaryRota = !!primary && porUrl[primary]?.veredicto === "rota";

  // Lo que el visitante acaba viendo, sin repetir la portada si ya está dentro
  const visibles = [...new Set([...(primaryOk ? [primary] : []), ...imagesBuenas])];

  return {
    slug: p.slug,
    activa: p.is_active,
    primary,
    primaryRota,
    totalImages: deImages.length,
    total: deImages.length + (primary && !deImages.includes(primary) ? 1 : 0),
    rotas,
    sospechosas,
    imagesBuenas,
    buenas: visibles,
    // Si se cae la portada, la primera buena pasa a serlo. Si no queda ninguna,
    // la planta se queda SIN foto y eso hay que verlo, no deducirlo.
    nuevaPortada: primaryOk ? primary : (imagesBuenas[0] ?? null),
    // Duplicados dentro de `images`: la ficha los pintaría dos veces
    duplicadas: imagesBuenas.length - new Set(imagesBuenas).size,
    quedaSinFoto: visibles.length === 0,
  };
});

writeFileSync(salida, JSON.stringify({ base: BASE, urls: resultados, plantas: porPlanta }, null, 2));

const cuenta = (v) => resultados.filter((r) => r.veredicto === v).length;
console.error(`\nescrito ${salida}`);
console.error(`ok=${cuenta("ok")} rotas=${cuenta("rota")} sospechosas=${cuenta("sospechosa")}`);
console.error(`externas rotas: ${resultados.filter((r) => r.externa && r.veredicto === "rota").length} de ${resultados.filter((r) => r.externa).length}`);
console.error(`plantas que perderian la portada: ${porPlanta.filter((p) => p.primaryRota).length}`);
console.error(`plantas que se quedarian SIN NINGUNA foto: ${porPlanta.filter((p) => p.quedaSinFoto).length}`);
