# scripts/imagenes

Comprueba qué fotos del catálogo se ven de verdad y genera la migración que
quita las que no. Se ejecutan a mano, en este orden, y ninguno escribe en la
base: el segundo produce un `.sql` que se aplica aparte.

## Por qué mirar el cuerpo y no el código de estado

Un `404` sería fácil. Lo que pasa aquí es peor: la web es una SPA con un
*rewrite* en `vercel.json` que manda a `index.html` todo lo que no reconoce.
Una foto que no existe bajo `/plantas/` **no devuelve 404: devuelve 200 con el
HTML de la aplicación**, unos 2 KB. El navegador recibe un `<img>` con un
documento dentro, no puede pintarlo, y deja el hueco.

Así que `comprobar.mjs` no mira `res.status`, mira qué llegó: `content-type`
que no empiece por `image/`, cuerpo que empiece por `<!DOCTYPE`, o un tamaño
imposible para una imagen.

Por lo mismo usa `GET` y no `HEAD`: un `HEAD` puede contestar bien y el `GET`
devolver el HTML. Lo que se publica es el `GET`.

## 1. `comprobar.mjs`

```bash
node scripts/imagenes/comprobar.mjs imgs.json comprobadas.json [--base https://theremainder.pl]
```

`imgs.json` es la salida de:

```sql
select slug, name, is_active, primary_image, images from public.plants;
```

Comprueba cada URL **una vez** aunque esté en varias plantas, con 6 en paralelo
y 20 s de tope. Devuelve además la vista por planta: qué pierde, con qué se
queda, si se cae la portada y si acaba sin ninguna foto.

**`primary_image` e `images` se tratan por separado, y no es un detalle.** La
portada suele estar también dentro de `images`; juntarlas en una lista para
contar y luego escribir esa lista de vuelta duplica la portada — y en las
plantas donde no estaba, la mete. Es el fallo que tuvo la primera versión de
este script y que la salida generada delató: `sabal-causiarum-1.jpg` aparecía
dos veces.

## 2. `generar-sql.mjs`

```bash
node scripts/imagenes/generar-sql.mjs comprobadas.json migracion.sql
```

Un `UPDATE` por planta con la lista exacta que se queda, y encima el detalle de
lo que pierde con su motivo medido. Entran también las plantas que solo tienen
**entradas repetidas**: una miniatura duplicada es una foto que el visitante
cuenta y no existe, igual que un hueco.

Termina con un bloque de control que **falla la migración** si quedan más
plantas sin ninguna foto de las previstas, y avisa si queda alguna URL
apuntando a un sitio ajeno.

## La corrida del 1-dic-2026

`comprobadas-01dic2026.json` guarda la comprobación entera, así que la
migración `20261201120000_quitar_imagenes_rotas.sql` se puede regenerar sin
volver a pedir 193 URLs. Lo que salió:

| | |
|---:|---|
| 193 | URLs distintas en 45 plantas |
| 160 | se ven |
| 33 | rotas — **las 33 son enlaces a sitios ajenos** |
| 0 | fotos autoalojadas rotas |
| 29 | HTTP 403 (palmtalk.org, palmpedia.net, guiaverde.com) |
| 4 | HTTP 404/400 (wikimedia, bananalicious, plantdelights, un CDN) |
| 5 | entradas repetidas, todas en `geonoma-undata` |
| 0 | portadas rotas |
| 5 | plantas sin ninguna foto — **ya estaban vacías antes** |

Que las 33 rotas sean exactamente las 33 externas no es casualidad y es la
conclusión que importa: una URL a un foro ajeno no es una foto, es un préstamo
que el otro servidor puede cancelar cualquier día sin avisar. Por eso
`PlantImageGallery` descuelga en caliente la que no cargue: esta limpieza
arregla hoy, el guardarraíl arregla mañana.

## Reversibilidad

No hay tabla de respaldo a propósito. La migración queda en git con cada URL
retirada escrita una por una, y el array completo de antes está en el JSON de
la comprobación, aquí al lado. Restaurar es leer y pegar. Una tabla `_backup_`
que nadie vuelve a mirar, no.
