# Scripts de verificación

Utilidades de un solo uso para comprobar el catálogo y la semilla. No forman
parte del build ni de los tests: se ejecutan a mano cuando hace falta.

## Dos cosas que hay que saber antes de ejecutarlos

**1. `xlsx` no está declarado como dependencia.** `generar-seed.mjs` y
`listar-catalogo.mjs` lo importan, pero no aparece en `package.json`, así que
desde un clon limpio fallan con `ERR_MODULE_NOT_FOUND`. No se ha añadido a
propósito: SheetJS dejó de publicar `xlsx` en el registro de npm y la versión
que queda allí arrastra avisos de seguridad. Instálalo puntualmente cuando lo
necesites (`npm i --no-save xlsx`) en vez de fijarlo en el árbol del proyecto.

**2. El catálogo maestro no está en este repo.** `Frondaprima - Stock List.xlsx`
es la fuente desde la que se regenera `seed-plants.sql`, y lleva precios de
compra; este repo es **público**. Vive en el repo privado `workspace`, en
`work/the-remainder-fuentes/`, que es lo que `catalogo-maestro.mjs` busca por
defecto. Para apuntar a otra copia:

```bash
REMAINDER_STOCK_XLSX="/ruta/a/Stock List.xlsx" node scripts/verificacion/listar-catalogo.mjs
```

Hasta el 27-oct-2026 ambos scripts tenían la ruta absoluta a la carpeta de
Descargas de una máquina concreta escrita dentro. Eso dejaba la única fuente
regenerable del catálogo viviendo en `Downloads\` y además publicaba un nombre
de usuario en un repo abierto.

## Qué hace cada uno

| script | qué hace |
|---|---|
| `catalogo-maestro.mjs` | resuelve dónde está el XLSX; lo usan los dos de abajo |
| `listar-catalogo.mjs` | imprime el catálogo agrupado, con valor total y unidades |
| `generar-seed.mjs` | regenera `scripts/seed-plants.sql` y `catalogo-recuperado.json` |
| `verificar-seed.mjs` | contrasta la semilla contra lo que hay en la base |
| `verificar-roles.mjs` | comprueba las políticas RLS y los roles de usuario |
| `recuperar-imagenes.mjs` | recupera URLs de imágenes del catálogo viejo |
