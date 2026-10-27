/**
 * Resuelve dónde está el catálogo maestro (`Frondaprima - Stock List.xlsx`).
 *
 * El XLSX NO vive en este repo a propósito: `theremainder-2` es PÚBLICO y la
 * hoja lleva precios de compra. La fuente de verdad está en el repo privado
 * `workspace`, en `work/the-remainder-fuentes/`.
 *
 * Hasta el 27-oct-2026 los dos scripts que lo leen tenían la ruta absoluta a
 * `C:/Users/Techalth Labs/Downloads/` escrita dentro. Eso tenía tres problemas
 * a la vez: no corría en ninguna otra máquina, llevaba el nombre de usuario en
 * un repo público, y dejaba la única fuente desde la que se puede regenerar la
 * semilla del catálogo viviendo en la carpeta de Descargas.
 *
 * Para apuntar a otra copia: `REMAINDER_STOCK_XLSX=<ruta> node <script>`.
 */
import { existsSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';

export const RUTA_POR_DEFECTO = join(
  homedir(), 'workspace', 'work', 'the-remainder-fuentes',
  'Frondaprima  - Stock List.xlsx', // ojo: dos espacios, es el nombre real del fichero
);

/** Devuelve la ruta del XLSX, o aborta con un mensaje que dice qué hacer. */
export function rutaCatalogoMaestro() {
  const ruta = process.env.REMAINDER_STOCK_XLSX ?? RUTA_POR_DEFECTO;
  if (!existsSync(ruta)) {
    console.error(
      `No encuentro el catálogo maestro en:\n  ${ruta}\n\n` +
      `Vive en el repo privado \`workspace\` (work/the-remainder-fuentes/).\n` +
      `Si tu copia está en otro sitio:\n` +
      `  REMAINDER_STOCK_XLSX="<ruta al .xlsx>" node ${process.argv[1]}\n`,
    );
    process.exit(1);
  }
  return ruta;
}
