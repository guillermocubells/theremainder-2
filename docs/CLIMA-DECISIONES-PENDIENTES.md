# Clima del catálogo: lo que queda y necesita una decisión

Medido contra producción el 27-nov-2026. Todo lo que hay aquí está comprobado
con datos reales, no deducido del código.

---

## 1. Veintidós especies se contradicen a sí mismas

`min_temp_c` y `hardiness_zones` describen las dos la resistencia al frío, y en
22 de las 43 plantas que tienen ambos datos no cuadran. El patrón es casi
siempre el mismo: una mínima POSITIVA declarada junto a la zona 10a, que implica
−1,1 °C.

Parecen dos cosas distintas con el mismo nombre:

- `min_temp_c` se comporta como «temperatura por debajo de la cual la planta
  sufre o se para», que es un dato de cultivo.
- `hardiness_zones` se comporta como «zonas USDA en las que la especie se
  cultiva», que es un dato de catálogo botánico.

**Qué hace el motor hoy, mientras esto no se decida:** detecta el desajuste
cuando pasa de 3 °C, manda la mínima declarada por ser la más conservadora,
marca la rusticidad como «(no cuenta)» en la ficha y reparte su peso entre los
demás factores. No promedia las dos, porque promediar dos señales que se
contradicen produce un número intermedio que no describe ninguna de las dos.

| planta | declara | zona más fría (implica) | desajuste | zona que saldría de la mínima |
|---|---|---|---|---|
| euphorbia-francoisii | 8 C | 10a (-1,1 C) | 9,1 C | 12a |
| ixora-margaretae | 7 C | 10a (-1,1 C) | 8,1 C | 11b |
| chamaedorea-tepejilote | 6 C | 10a (-1,1 C) | 7,1 C | 11b |
| heptapleurum-calyptratum | 6 C | 10a (-1,1 C) | 7,1 C | 11b |
| caryota-mitis | 5 C | 10a (-1,1 C) | 6,1 C | 11b |
| chamaedorea-elegans-negrita | 5 C | 10a (-1,1 C) | 6,1 C | 11b |
| ptychosperma-elegans | 5 C | 10a (-1,1 C) | 6,1 C | 11b |
| bentinckia-condapanna | 5 C | 10a (-1,1 C) | 6,1 C | 11b |
| zamia-sp-jamaican-giant | 5 C | 10a (-1,1 C) | 6,1 C | 11b |
| loxococcus-rupicola | 4 C | 10a (-1,1 C) | 5,1 C | 11a |
| burretiokentia-hapala | 4 C | 10a (-1,1 C) | 5,1 C | 11a |
| pritchardia-hillebrandii | 4 C | 10a (-1,1 C) | 5,1 C | 11a |
| magnolia-laevifolia | -5 C | 8b (-9,4 C) | 4,4 C | 9b |
| phormium-cookianum | -8 C | 8a (-12,2 C) | 4,2 C | 9a |
| cyphophoenix-nucele | 3 C | 10a (-1,1 C) | 4,1 C | 11a |
| dracaena-draco-madeira | -3 C | 9a (-6,6 C) | 3,6 C | 10a |
| sabal-palmetto-lisa | -10 C | 9a (-6,6 C) | -3,4 C | 8b |
| chamaedorea-microspadix | -6 C | 8b (-9,4 C) | 3,4 C | 9b |
| chamaedorea-radicalis | -9 C | 8a (-12,2 C) | 3,2 C | 9a |
| dictyocaryum-lamarckianum | 2 C | 10a (-1,1 C) | 3,1 C | 11a |
| ceratozamia-hildae | 2 C | 10a (-1,1 C) | 3,1 C | 11a |
| wallichia-disticha | 2 C | 10a (-1,1 C) | 3,1 C | 11a |

### Las dos salidas, y lo que cuesta cada una

**A. Mandar `min_temp_c` y derivar las zonas de ahí.**
Es mecánico y se aplica en una sentencia. Consecuencia: las zonas pasan a
describir «dónde sobrevive al invierno a la intemperie», no «dónde se cultiva».
Para una tienda que vende a Europa eso es más útil, pero reescribe una columna
botánica con una regla aritmética, y en especies donde la lista de zonas venía
de una fuente buena, se pierde información.

**B. Revisar `min_temp_c` especie a especie.**
Son 22 plantas. Si la mínima positiva es en realidad «temperatura ideal mínima»
y no «letal», lo que hay que corregir es la mínima, no las zonas. Requiere
criterio botánico, que es tuyo.

**No lo aplico yo.** Cualquiera de las dos reescribe datos del catálogo, y
elegir mal deja la tienda diciendo a un cliente que una planta aguanta un frío
que no aguanta. Dime cuál y lo ejecuto.

---

## 2. El aviso de los pedidos no sale

`RESEND_API_KEY` **no existe** entre los secretos del proyecto de Supabase
(comprobado: solo están los 7 que pone Supabase). La cadena real hoy:

1. El cliente envía la solicitud → se guarda en `quote_requests`. Esto funciona.
2. Se invoca `send-quote-request` → responde `{enviado:false, motivo:
   "RESEND_API_KEY sin configurar"}`. **No sale ningún correo.**
3. Nadie se entera salvo que alguien mire la tabla a mano.

La pantalla de «solicitud enviada» prometía un correo que no se podía mandar.
Ahora ofrece además un botón de WhatsApp con la referencia y el resumen del
pedido ya escritos, que es el único aviso que llega de verdad mientras tanto.

Para cerrarlo del todo hace falta una clave de Resend (gratis hasta 100
correos/día) y configurarla como secreto. Eso lo tienes que hacer tú: no creo
cuentas ni manejo credenciales.

---

## 3. iNaturalist: HECHO el 30-nov-2026 — ver `docs/INATURALIST.md`

**Esta sección se queda como estaba escrita, pero sus números eran falsos y el
plan que proponía era peligroso.** Lo que vino después está en
[`INATURALIST.md`](INATURALIST.md); el resumen de lo que cambió:

- Decía «39 de 45 resuelven a un taxón». Eran 41, y lo importante no es el
  número: 2 de las que contaba como resueltas estaban emparejadas con **otra
  especie**. `Quercus sp.` daba *Quercus obtusata* y `Zamia sp.` daba *Zamia
  spartea*, las dos con rango especie y nombre verosímil. Medir con la misma
  búsqueda difusa que luego usa la web hace que el error no aparezca en la
  medición.
- Decía «27 con foto usable». Son 30, contando bien.
- La búsqueda por nombre ya no existe en el código de la web. El taxón se fija
  una vez en `plants.inaturalist_taxon_id` y se revisa a mano.
- De paso quedó al descubierto que tres filas de `plants` guardan en
  `scientific_name` un nombre que no existe en ninguna nomenclatura. Eso sigue
  sin corregir y necesita tu decisión: está al final de `INATURALIST.md`.

Texto original, para no perder el razonamiento:

### 3 bis. iNaturalist: medido, y sale a cuenta para una parte

Consultada la API real (`api.inaturalist.org/v1`, sin clave, sin coste) con las
45 especies activas:

- **39 de 45** resuelven a un taxón.
- **27 de 45** tienen al menos una foto de grado investigación con licencia
  **usable comercialmente** (cc0, cc-by, cc-by-sa). Algunas con mucho material:
  *Rhopalostylis sapida* 1.755, *Sabal palmetto* 1.687, *Magnolia grandiflora*
  1.658, *Phoenix canariensis* 724.
- **12 especies con taxón no tienen ninguna** foto reutilizable: Cyphophoenix
  nucele, Chambeyronia lepidota, Loxococcus rupicola, Trachycarpus nanus,
  Trachycarpus princeps, Pritchardia hillebrandii, Burretiokentia hapala,
  Ceratozamia hildae, Sabal miamiensis, Zamia spartea, Euphorbia francoisii,
  Heptapleurum calyptratum. Son justo las raras, que es coherente: pocas
  observaciones y casi todas no-comerciales.
- **6 especies** no resuelven a ningún taxón.

**La trampa que hay que mirar:** la foto por defecto de un taxón casi nunca
sirve. De las 39, solo 9 tienen la principal con licencia comercial; 17 son
cc-by-nc y 13 no tienen licencia. Hay que filtrar por `photo_license` en el
endpoint de observaciones, no coger `default_photo`. Y toda cc-by obliga a
citar autor y licencia junto a la foto.

Esto importa porque 108 de las 129 fotos autoalojadas vienen de viveros, foros
y blogs sin licencia conocida (`docs/PROCEDENCIA-IMAGENES.md`). iNaturalist no
resuelve el catálogo entero, pero cubre más de la mitad con procedencia clara.

Lo que sí resuelve del todo es la parte de «verla in situ»: observaciones con
coordenadas, fechas y rango nativo, que es información de la especie y no tiene
el problema de licencia de las fotos.

---

## 4. La web no se despliega desde esta máquina — PERO sí desde git

El CLI de Vercel sigue autenticado en `gcubells-9701` y el proyecto que sirve
`theremainder.pl` vive en la cuenta personal (`team_ZJGNqmfligGrBUkkN4nEOytk`),
así que `vercel build` y `vercel deploy` siguen fallando con «Could not retrieve
Project Settings». Eso no cambió.

Lo que sí cambió, y esta nota no lo sabía: **el 21-nov el proyecto
`the-remainder` de la cuenta personal se conectó a GitHub**
(`guillermocubells/theremainder-2`, rama `main`, preset Vite). Desde entonces
un `git push` a esa rama despliega solo. Comprobado el 30-nov: producción
servía un bundle posterior al último despliegue manual conocido.

Así que el camino de despliegue de hoy es empujar a `theremainder-2`, no el CLI.
La forma de verificar que un despliegue llegó de verdad es comparar el nombre
del bundle que sirve producción con el del `dist` construido en local: un 200
acredita que algo contesta, no que contesta lo que desplegaste.
