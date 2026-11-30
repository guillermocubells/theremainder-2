# iNaturalist en las fichas de producto

Encendido en producción el 30-nov-2026. Esta nota explica qué hace, qué NO hace,
y las dos trampas que costaron el rato: la de las licencias y la de la búsqueda
por nombre.

## Qué se ve

En cada ficha, debajo de las características, una sección «Así crece en su
sitio» con cuatro cosas traídas de iNaturalist:

- el resumen de Wikipedia de la especie,
- el área donde es nativa o endémica,
- fotos **tomadas en campo**, con autor y licencia a la vista,
- observaciones recientes con lugar y fecha, enlazadas a la observación.

Es información que suma, nunca información de la que dependa una compra: si
falla cualquier cosa, la sección no se pinta y la ficha sigue igual.

## La primera trampa: las licencias

The Remainder es una tienda. Una foto «solo uso no comercial» no se puede usar
aquí, por mucho que la API la devuelva.

Medido sobre el catálogo: de las especies que resuelven a un taxón, **solo 9
tienen la foto principal (`default_photo`) con licencia comercial**. 17 son
cc-by-nc y 13 no tienen licencia. Coger `default_photo`, que es lo que invita a
hacer la API, habría publicado fotos no licenciadas en la mayoría de las fichas.

Por eso:

- se piden fotos filtrando por `photo_license=cc0,cc-by,cc-by-sa` en el endpoint
  de **observaciones**, no el taxón;
- se vuelve a comprobar la licencia sobre la respuesta. Dos veces a propósito:
  el filtro de la consulta es de ellos y puede cambiar, la comprobación es
  nuestra y es la que responde ante un fotógrafo;
- una foto sin texto de atribución se descarta, aunque la licencia valga: cc-by
  y cc-by-sa obligan a citar autor;
- el pie de foto no es decoración, es la condición de uso. La interfaz no puede
  pintar una foto sin su atribución.

`quality_grade=research` deja fuera lo no verificado por la comunidad. En una
ficha de producto la identificación importa tanto como la foto.

## La segunda trampa: buscar por nombre devuelve OTRA especie

La primera versión resolvía el taxón en cada visita con
`GET /taxa?q=<nombre_cientifico>&per_page=1`. Eso parece inocuo porque «si no
encuentra, devuelve vacío». No es lo que pasa. Medido contra la API real:

| scientific_name en la tabla | lo que devolvía la búsqueda |
|---|---|
| `Quercus sp.` | **Quercus obtusata** — un roble mexicano concreto |
| `Zamia sp.` | **Zamia spartea** |
| `Burretiokentia condapanna` | nada (el nombre no existe) |
| `Dictyosperma lamarckianum` | nada (el nombre no existe) |
| `Oxera margaretae` | nada (el nombre no existe) |

Los dos primeros son el caso grave: **rango especie y nombre verosímil**. Un
control de rango no los detecta. Lo que se publicaba era una foto de campo de
otra planta junto a un botón de comprar, y de paso una afirmación sobre qué
especie vende la tienda.

De ahí el diseño actual:

1. La resolución se hace **una vez, fuera de la web**, con
   `scripts/inaturalist/resolver.mjs` y `scripts/inaturalist/verificar.mjs`.
2. El resultado se revisa a mano y se guarda en `plants.inaturalist_taxon_id`.
3. `src/lib/inaturalist.ts` **no expone ninguna búsqueda por nombre**. No es un
   comentario pidiendo que no se use: la función no existe, así que no se puede
   llamar desde una ficha.
4. El navegador solo lee el id guardado, y además comprueba sobre la respuesta
   que el taxón sigue activo y que su rango designa una planta concreta.

### Los tres valores de la columna

| valor | significa |
|---|---|
| `<id>` | taxón fijado y revisado |
| `0` | **comprobado y sin nada utilizable que enseñar.** Es una respuesta, no una tarea pendiente |
| `NULL` | sin comprobar todavía — lo que tiene una planta recién dada de alta |

El `0` existe para que las plantas que nunca van a resolver no se reconsulten en
cada repaso. Son 6:

- `Quercus sp.`, `Trachycarpus sp.` y `Zamia sp.` — un género no designa una
  especie.
- `Vitis cognitae` — el nombre no existe en ninguna nomenclatura.
- `prestoea-acuminata-var-acuminata` y `sabal-miamiensis` — el taxón existe,
  pero lo que enseñaría es de otra variedad o de una identidad en disputa. El
  detalle está en `scripts/inaturalist/overrides.json`, donde se decidió.

Los dos últimos son el motivo por el que el `0` dice «sin nada utilizable que
enseñar» y no «sin taxón»: la decisión de no mostrar puede venir del material,
no solo de la nomenclatura.

## Estado del catálogo (30-nov-2026)

Sobre las 45 especies activas:

- **39** con taxón fijado, **6** a `0`.
- **29** con al menos una foto de grado investigación y licencia comercial.
- **10** con taxón pero sin ninguna foto reutilizable: `burretiokentia-hapala`,
  `ceratozamia-hildae`, `chambeyronia-lepidota-mid-elevation`,
  `cyphophoenix-nucele`, `euphorbia-francoisii`, `heptapleurum-calyptratum`,
  `loxococcus-rupicola`, `pritchardia-hillebrandii`, `trachycarpus-nanus`,
  `trachycarpus-princeps-stone-gate`. Para esas la sección sale con área nativa
  y observaciones. Son justo las más raras, lo que es coherente: pocas
  observaciones y casi todas cc-by-nc.

La medición del 27-nov decía 39 resueltas y 27 con fotos. Estaba inflada: contaba
como resueltas las que la búsqueda difusa había emparejado con otra especie.

## Lo que esto NO resuelve

**No sustituye las fotos de producto, y eso está decidido** (30-nov-2026): las
fichas siguen enseñando las imágenes que ya tenían, las 129 autoalojadas, y
ninguna se retira por esto. La galería sale de `plants.primary_image` y
`plants.images` y no se ha tocado una línea de ese camino.

108 de esas 129 vienen de viveros, foros y blogs sin licencia conocida
(`docs/PROCEDENCIA-IMAGENES.md`, que es un registro de procedencia para poder
atribuir, no una lista de borrado). Las de iNaturalist tienen procedencia clara,
pero son fotos de **otro ejemplar en el monte**, no del que se vende. Ponerlas
como portada de producto diría «esta es la planta que te llevas», que es falso.
Viven en su sección, etiquetadas como lo que son, debajo de la galería.

Sigue pendiente: 5 plantas sin ninguna foto propia, una de ellas
(`phoenix-canariensis`) **con stock**.

## Coste y límites

Sin clave y sin coste: `api.inaturalist.org/v1` es pública para lectura. Limita a
~60-100 peticiones por minuto **y por IP**, y las peticiones salen del navegador
del visitante, así que el límite se reparte solo.

Aun así se cachea en tres capas, porque una especie no cambia de sitio:

- React Query: `staleTime` de 24 h (en memoria, se pierde al recargar).
- Service worker, `StaleWhileRevalidate` sobre `api.inaturalist.org`, 24 h.
- Service worker, `CacheFirst` sobre las fotos (`static.inaturalist.org` y
  `inaturalist-open-data.s3.amazonaws.com`), tope de 60 entradas y 7 días. Las
  URL de foto son inmutables, así que no puede servir nada desfasado.

## Cómo añadir una planta nueva

```bash
# 1. volcar las plantas sin taxon comprobado
npx supabase db query --linked --read-only -f <<'EOF'
select slug, name, scientific_name, family from public.plants
where is_active and inaturalist_taxon_id is null;
EOF

# 2. resolver y verificar (tarda ~5 s por planta: la API se consulta despacio a proposito)
node scripts/inaturalist/resolver.mjs plantas.json resolucion.json
node scripts/inaturalist/verificar.mjs resolucion.json verificado.json

# 3. MIRAR el resultado. Todo lo que no sea "exacto" necesita criterio botanico.
# 4. generar la migracion y aplicarla
node scripts/inaturalist/generar-sql.mjs verificado.json scripts/inaturalist/overrides.json migracion.sql
```

El paso 3 no es opcional. `verificar.mjs` comprueba que la **familia** del taxón
coincide con la de la tabla, que es lo que distingue a *Ixora margaretae*
(Rubiaceae) de *Oxera margaretae* (Lamiaceae), pero no sustituye a mirar.

## Errores de dato que esto destapó

`plants` guarda dos nombres por planta, `name` y `scientific_name`, y en 6 de 45
no dicen lo mismo. En tres de esos seis **el valor de `scientific_name` no es un
nombre botánico real**:

| slug | `scientific_name` (en la tabla) | lo que debería decir |
|---|---|---|
| `bentinckia-condapanna` | `Burretiokentia condapanna` | `Bentinckia condapanna` |
| `dictyocaryum-lamarckianum` | `Dictyosperma lamarckianum` | `Dictyocaryum lamarckianum` |
| `ixora-margaretae` | `Oxera margaretae` | `Ixora margaretae` |

En los tres casos el género es de otra planta de otro continente, y `name`, el
slug y la columna `family` coinciden entre sí contra `scientific_name`. El taxón
se fijó según esos tres, no según `scientific_name`.

Comprobado contra IPNI, World Flora Online y el WCVP de Kew: los tres nombres
dan **cero resultados**, con control positivo en el mismo endpoint para
descartar que el cero fuera una consulta rota. No son grafías discutidas: no
existen.

**Y hay una causa, que importa más que las tres filas.** El propio repositorio
la documenta en `supabase/migrations/20260925004000_inventario_real.sql`:

> Los nombres llegaron dictados y deformados; el emparejamiento se resolvio por
> similitud contra el catalogo […] "Borreeotiquientia japala" -> Burretiokentia
> hapala (74% frente a 40%)

Es decir: una parte de `scientific_name` no es un dato declarado, es una
**conjetura por similitud de cadena con formato de dato**. En
`20260924001000_corregir_catalogo.sql` la fila de *Bentinckia* está pegada a la
de *Burretiokentia hapala*, y el género de la vecina acabó en su campo. Un
binomio que «parece bien escrito» no acredita nada en estas filas: conviene
auditarlas todas contra el slug, la familia y el país de origen, que se
escribieron por otra vía y por tanto votan aparte.

**No se ha corregido la columna**: el nombre científico es lo que la tienda
afirma que vende, y eso lo decide el dueño del catálogo, no un script. Mientras
no se corrija, la ficha muestra en la cabecera un nombre que no existe y debajo
la sección de la especie correcta.

Dos más, menos graves:

- `sabal-causiarum`: `name` dice `Sabal casuarium`, que es una errata; el
  correcto es `Sabal causiarum`, que es lo que guarda `scientific_name`. No
  existe ninguna especie publicada con la otra ortografía.
- `vitis-cognitae`: el nombre no existe en WFO, IPNI ni POWO. El candidato más
  probable es *Vitis coignetiae*, pero eso es una suposición sobre qué planta hay
  en la maceta y no se puede decidir desde fuera. Queda a `0`.
