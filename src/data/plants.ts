export interface Plant {
  /** Slug. Es lo que va en la URL y lo que usa el carrito. */
  id: string;
  /**
   * UUID de `plants.id`. Hace falta para las tablas que referencian la planta
   * por clave ajena —`stock_notifications.plant_id` es UUID, no texto—, donde
   * mandar el slug devuelve `22P02 invalid input syntax for type uuid`.
   */
  uuid?: string;
  name: string;
  variety: string;
  quantity: number;
  commonName: string;
  /**
   * `plants.scientific_name`. No llegaba a la interfaz: el mapeador solo
   * trasladaba `common_name`, asi que el nombre botanico -- el unico con el que
   * se puede identificar la especie en cualquier base externa -- se perdia.
   */
  scientificName?: string;
  /**
   * `plants.inaturalist_taxon_id`. Resuelto una vez y revisado a mano con
   * `scripts/inaturalist/resolver.mjs`, nunca buscado desde la ficha.
   *
   * `null`/`undefined` = sin resolver. `0` = comprobado y sin taxon en
   * iNaturalist, para no reintentar eternamente las que no estan.
   */
  inaturalistTaxonId?: number | null;
  description: string;
  link: string;
  location: string;
  light: string;
  growthRate: string;
  notes: string;
  price?: number;
  images?: string[];
  productImages?: string[];
  primaryImage?: string | null;
  hardinessZones?: string[]; // USDA hardiness zones with sub-zones (e.g., ["8a", "8b", "9a"])
  climateZones?: string[]; // Climate type zones (e.g., ["tropical", "mediterraneo", "atlantico"])
  ornamentalValue?: 'Convencional' | 'Bonito' | 'Hermoso' | 'Impresionante' | 'Único';
  waterNeeds?: 'Baja' | 'Moderada' | 'Alta';
  /**
   * `plants.plant_type` EN CRUDO ("palm", "fern", "cycad"...).
   *
   * `plantGroup` es su etiqueta en castellano y sirve para pintar, no para
   * decidir: condicionar logica a "Palmeras" ata el comportamiento a una
   * cadena de presentacion. El recomendador compara contra "palm", asi que
   * necesita el valor de la tabla.
   */
  plantType?: string;
  plantGroup?: 'Palmeras' | 'Helechos arbóreos' | 'Cícadas' | 'Árboles ornamentales' | 'Arbustos ornamentales' | 'Bambús' | 'Hierbas' | 'Bromeliáceas' | 'Heliconias' | 'Estrelicias' | 'Jengibres' | 'Plátanos' | 'Agaves y yucas' | 'Aráceas' | 'Suculentas' | 'Cactus' | 'Coníferas' | 'Perennes';
  containerSize?: string;
  germinationDate?: string;
  weightGrams?: number;
  /**
   * Variables climaticas TAL CUAL estan en la tabla `plants`, sin mapear a
   * etiquetas de interfaz.
   *
   * `light` y `waterNeeds` ya traen esta informacion, pero traducida al
   * castellano y reducida ("Soleada", "Baja"), y el motor de adaptacion
   * climatica necesita los valores crudos. Mientras no existio este campo, la
   * unica forma de puntuar una planta en el buscador era adivinar por su
   * NOMBRE, que es lo que hacia `calculateViability`.
   */
  climate?: {
    minTempC: number | null;
    hardinessZones: string[];
    climateZones: string[];
    exposure: string[];
    water: string | null;
    humidity: string | null;
  };
}

/**
 * Catalogo de prueba del prototipo. VACIO a proposito.
 *
 * Contenia 6 fichas inventadas que se consultaban ANTES que la base de datos en
 * `usePlant`, el buscador guiado, las plantas relacionadas, los avisos de stock
 * y las sugerencias del carrito. Resultado en produccion: `magnolia-laevifolia`
 * se vendia a 90 EUR cuando en la base valia 22 y tenia stock 0, y cinco slugs
 * inexistentes pintaban una ficha de producto con boton de compra.
 *
 * Un respaldo que se consulta antes de la fuente real no es un respaldo: es la
 * fuente. Precio y stock salen SIEMPRE de `plants` en Supabase. Si vuelve a
 * hacer falta un catalogo local, que sea para tests, nunca importado por la
 * aplicacion.
 */
export const plants: Plant[] = [];
