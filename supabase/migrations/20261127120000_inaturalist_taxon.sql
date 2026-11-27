-- Guarda el taxon de iNaturalist resuelto para cada especie.
--
-- NO APLICADA TODAVIA: la seccion de iNaturalist viaja apagada
-- (`INATURALIST.enabled = false`). Esta migracion se aplica cuando se encienda.
--
-- POR QUE HACE FALTA
-- ------------------
-- Sin esto, cada ficha resuelve el taxon buscando por nombre cientifico en cada
-- visita. Medido sobre las 45 especies activas: 39 resuelven y 6 no. Buscar por
-- texto tiene tres problemas que un identificador guardado no tiene:
--
--   1. Es una peticion de mas por ficha, y iNaturalist limita a ~60 por minuto
--      sin clave.
--   2. Una busqueda por nombre puede devolver OTRA especie si la nuestra no
--      existe en su base. En una ficha de producto eso es poner la foto de otra
--      planta junto a un boton de comprar.
--   3. Las 6 que no resuelven hoy pueden resolverse a mano una vez y quedar
--      fijadas, en vez de fallar siempre.
--
-- `NULL` significa "sin resolver"; `0` significa "comprobado y no existe en
-- iNaturalist", para no reintentar eternamente las que no estan.
ALTER TABLE public.plants
  ADD COLUMN IF NOT EXISTS inaturalist_taxon_id integer;

COMMENT ON COLUMN public.plants.inaturalist_taxon_id IS
  'Taxon de iNaturalist (api.inaturalist.org/v1/taxa/<id>). NULL = sin resolver; 0 = comprobado y sin taxon.';

CREATE INDEX IF NOT EXISTS idx_plants_inaturalist_taxon
  ON public.plants (inaturalist_taxon_id)
  WHERE inaturalist_taxon_id IS NOT NULL;
