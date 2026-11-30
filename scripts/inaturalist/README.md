# scripts/inaturalist

Tres scripts que resuelven, verifican y fijan el taxón de iNaturalist de cada
planta del catálogo. Se ejecutan a mano y en este orden. Ninguno escribe en la
base de datos: el tercero produce un `.sql` que se aplica aparte.

Por qué esto no vive en la web: `GET /taxa?q=<nombre>` es una búsqueda difusa y
devuelve algo siempre que haya cualquier parecido. Con el catálogo real devolvía
*Quercus obtusata* para `Quercus sp.` y *Zamia spartea* para `Zamia sp.` — rango
especie, nombre verosímil, otra planta. El razonamiento completo está en
[`../../docs/INATURALIST.md`](../../docs/INATURALIST.md).

## 1. `resolver.mjs`

```bash
node scripts/inaturalist/resolver.mjs plantas.json resolucion.json
```

`plantas.json` es la salida de:

```sql
select slug, name, scientific_name, family from public.plants where is_active;
```

Para cada planta pide tres cosas a la API y las guarda **todas**, incluida la
que elegiría la búsqueda difusa, para poder comparar: `eleccionDifusa` es lo que
habría hecho la web antes, y `difusaSeriaOtraCosa` marca dónde eso difiere de la
propuesta buena. Clasifica en `exacto`, `sinonimo`, `revisar`, `genero-no-vale` y
`sin-nombre`.

Tarda ~5 s por planta: la API se consulta a 1 petición/segundo a propósito
(iNaturalist limita a ~60/minuto sin clave).

## 2. `verificar.mjs`

```bash
node scripts/inaturalist/verificar.mjs resolucion.json verificado.json
```

Dos cosas que la primera pasada no puede hacer:

- **Comprueba la familia** del taxón propuesto contra la columna `family`. Un
  nombre puede coincidir letra por letra y ser otra planta: *Ixora margaretae*
  (Rubiaceae) y *Oxera margaretae* (Lamiaceae) es el caso real que había aquí.
- **Reintenta con el otro nombre.** `plants` guarda dos nombres por planta,
  `name` y `scientific_name`, y en 6 de 45 no coinciden. En unas el bueno es uno
  y en otras el otro, así que probar los dos es la única forma de distinguir
  «no existe la especie» de «este campo está mal escrito».

También marca `TAXON-JUBILADO` (iNaturalist fusiona taxones y los retira) y
`FAMILIA-DISTINTA`, que son rechazos, no avisos.

`fotosUsables: null` significa **no medido**, distinto de `0` = medido y no hay
ninguna. Un cero que significa «no medido» se lee como medido, y así es como la
medición del 27-nov dio por vacías cuatro especies que tenían entre 7 y 27
fotos.

## 3. `generar-sql.mjs`

```bash
node scripts/inaturalist/generar-sql.mjs verificado.json overrides.json migracion.sql
```

La corrida del 30-nov-2026 está guardada en `verificado-30nov2026.json`, así que
la migración `20261130220000_inaturalist_taxones.sql` se puede **regenerar byte
a byte** sin volver a consultar la API:

```bash
node scripts/inaturalist/generar-sql.mjs \
  scripts/inaturalist/verificado-30nov2026.json \
  scripts/inaturalist/overrides.json \
  /tmp/regen.sql
diff supabase/migrations/20261130220000_inaturalist_taxones.sql /tmp/regen.sql
```

Sin ese fichero la migración sería un resultado que nadie puede rehacer ni
auditar: los 45 `UPDATE` llevan el motivo pegado, pero no las alternativas que
se descartaron ni la familia con la que se comprobó cada una.

Escribe un `UPDATE` por planta con el motivo pegado encima, y un control final
que avisa si queda alguna planta activa sin comprobar.

`overrides.json` manda sobre el automático y es donde entran las decisiones
humanas:

```json
{
  "prestoea-acuminata-var-acuminata": {
    "taxon": 0,
    "motivo": "la variedad tiene 4 fotos y las 4 son de Puerto Rico, fuera de su area"
  }
}
```

## El paso que no es un script

Mirar el resultado. Todo lo que no salga `exacto` necesita criterio botánico, y
la familia no lo sustituye. Las decisiones de esta ronda se verificaron contra
POWO, World Flora Online e IPNI — **no contra iNaturalist**, que es justo la
fuente que se está auditando — y una de las diez cambió por eso.
