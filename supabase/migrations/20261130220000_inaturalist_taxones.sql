-- Fija el taxon de iNaturalist de cada planta del catalogo.
--
-- GENERADO por scripts/inaturalist/generar-sql.mjs. No editar a mano: volver a
-- generarlo cambiando scripts/inaturalist/overrides.json.
--
-- POR QUE ESTA COLUMNA EXISTE Y LA WEB NO BUSCA POR NOMBRE
-- -------------------------------------------------------
-- Hasta aqui la ficha resolvia el taxon buscando el nombre cientifico en cada
-- visita, con GET /taxa?q=<nombre>&per_page=1. Medido contra la API real sobre
-- las 45 especies activas, eso no fallaba devolviendo "no encontrado": fallaba
-- devolviendo OTRA ESPECIE, con rango especie y nombre verosimil.
--
--   "Quercus sp."  -> Quercus obtusata  (un roble mexicano concreto)
--   "Zamia sp."    -> Zamia spartea
--
-- Un control de rango no detecta ninguno de los dos, porque los dos son
-- rango especie. Lo que se publicaba era una foto de campo de otra planta
-- junto a un boton de comprar, y de paso una afirmacion sobre que especie
-- vende la tienda.
--
-- Por eso la resolucion se hace una vez, fuera de la web, con revision
-- botanica (scripts/inaturalist/resolver.mjs y verificar.mjs), y aqui queda
-- fijada. El navegador solo lee este numero.
--
-- 0 significa "comprobado y sin taxon utilizable", no "pendiente". Sin esa
-- distincion las plantas que nunca van a resolver se reconsultarian en cada
-- repaso.

-- araucaria-angustifolia: Araucaria angustifolia: nombre exacto y familia Araucariaceae coincide | 6+ fotos usables
UPDATE public.plants SET inaturalist_taxon_id = 83168 WHERE slug = 'araucaria-angustifolia';
-- archontophoenix-cunninghamiana: Archontophoenix cunninghamiana: nombre exacto y familia Arecaceae coincide | 6+ fotos usables
UPDATE public.plants SET inaturalist_taxon_id = 83634 WHERE slug = 'archontophoenix-cunninghamiana';
-- bentinckia-condapanna: scientific_name ("Burretiokentia condapanna") no existe; resuelto por name ("Bentinckia condapanna") | 23+ fotos usables
UPDATE public.plants SET inaturalist_taxon_id = 180222 WHERE slug = 'bentinckia-condapanna';
-- burretiokentia-hapala: Burretiokentia hapala: nombre exacto y familia Arecaceae coincide | sin fotos reutilizables: solo area nativa y observaciones
UPDATE public.plants SET inaturalist_taxon_id = 364453 WHERE slug = 'burretiokentia-hapala';
-- butia-yatay: Butia yatay: nombre exacto y familia Arecaceae coincide | 6+ fotos usables
UPDATE public.plants SET inaturalist_taxon_id = 364987 WHERE slug = 'butia-yatay';
-- caryota-mitis: Caryota mitis: nombre exacto y familia Arecaceae coincide | 6+ fotos usables
UPDATE public.plants SET inaturalist_taxon_id = 160169 WHERE slug = 'caryota-mitis';
-- ceratozamia-hildae: Ceratozamia hildae: nombre exacto y familia Zamiaceae coincide | sin fotos reutilizables: solo area nativa y observaciones
UPDATE public.plants SET inaturalist_taxon_id = 136164 WHERE slug = 'ceratozamia-hildae';
-- chamaedorea-elegans-negrita: Chamaedorea elegans: nombre exacto y familia Arecaceae coincide | 6+ fotos usables
UPDATE public.plants SET inaturalist_taxon_id = 283400 WHERE slug = 'chamaedorea-elegans-negrita';
-- chamaedorea-microspadix: Chamaedorea microspadix: nombre exacto y familia Arecaceae coincide | 6+ fotos usables
UPDATE public.plants SET inaturalist_taxon_id = 206171 WHERE slug = 'chamaedorea-microspadix';
-- chamaedorea-radicalis: Chamaedorea radicalis: nombre exacto y familia Arecaceae coincide | 6+ fotos usables
UPDATE public.plants SET inaturalist_taxon_id = 283404 WHERE slug = 'chamaedorea-radicalis';
-- chamaedorea-tepejilote: Chamaedorea tepejilote: nombre exacto y familia Arecaceae coincide | 6+ fotos usables
UPDATE public.plants SET inaturalist_taxon_id = 276546 WHERE slug = 'chamaedorea-tepejilote';
-- chambeyronia-lepidota-mid-elevation: Chambeyronia lepidota: nombre exacto y familia Arecaceae coincide | sin fotos reutilizables: solo area nativa y observaciones
UPDATE public.plants SET inaturalist_taxon_id = 180256 WHERE slug = 'chambeyronia-lepidota-mid-elevation';
-- cyphophoenix-nucele: Cyphophoenix nucele: nombre exacto y familia Arecaceae coincide | sin fotos reutilizables: solo area nativa y observaciones
UPDATE public.plants SET inaturalist_taxon_id = 365081 WHERE slug = 'cyphophoenix-nucele';
-- dictyocaryum-lamarckianum: scientific_name ("Dictyosperma lamarckianum") no existe; resuelto por name ("Dictyocaryum lamarckianum") | 27+ fotos usables
UPDATE public.plants SET inaturalist_taxon_id = 365207 WHERE slug = 'dictyocaryum-lamarckianum';
-- dracaena-draco-madeira: Dracaena draco: nombre exacto y familia Asparagaceae coincide | 6+ fotos usables
UPDATE public.plants SET inaturalist_taxon_id = 135388 WHERE slug = 'dracaena-draco-madeira';
-- euphorbia-francoisii: Euphorbia francoisii: nombre exacto y familia Euphorbiaceae coincide | sin fotos reutilizables: solo area nativa y observaciones
UPDATE public.plants SET inaturalist_taxon_id = 192232 WHERE slug = 'euphorbia-francoisii';
-- geonoma-undata: Geonoma undata: nombre exacto y familia Arecaceae coincide | 6+ fotos usables
UPDATE public.plants SET inaturalist_taxon_id = 132155 WHERE slug = 'geonoma-undata';
-- heptapleurum-calyptratum: Schefflera pueckleri es sinonimo de Heptapleurum calyptratum | sin fotos reutilizables: solo area nativa y observaciones
UPDATE public.plants SET inaturalist_taxon_id = 1238858 WHERE slug = 'heptapleurum-calyptratum';
-- ixora-margaretae: scientific_name ("Oxera margaretae") no existe; resuelto por name ("Ixora margaretae") | 7+ fotos usables
UPDATE public.plants SET inaturalist_taxon_id = 1633334 WHERE slug = 'ixora-margaretae';
-- livistona-decora: Livistona decipiens es sinonimo de Livistona decora | 6+ fotos usables
UPDATE public.plants SET inaturalist_taxon_id = 365638 WHERE slug = 'livistona-decora';
-- loxococcus-rupicola: Loxococcus rupicola: nombre exacto y familia Arecaceae coincide | sin fotos reutilizables: solo area nativa y observaciones
UPDATE public.plants SET inaturalist_taxon_id = 365653 WHERE slug = 'loxococcus-rupicola';
-- magnolia-campbellii: Magnolia campbellii: nombre exacto y familia Magnoliaceae coincide | 6+ fotos usables
UPDATE public.plants SET inaturalist_taxon_id = 439967 WHERE slug = 'magnolia-campbellii';
-- magnolia-grandiflora: Magnolia grandiflora: nombre exacto y familia Magnoliaceae coincide | 6+ fotos usables
UPDATE public.plants SET inaturalist_taxon_id = 83074 WHERE slug = 'magnolia-grandiflora';
-- magnolia-laevifolia: Magnolia laevifolia: nombre exacto y familia Magnoliaceae coincide | 1+ fotos usables
UPDATE public.plants SET inaturalist_taxon_id = 431250 WHERE slug = 'magnolia-laevifolia';
-- phoenix-canariensis: Phoenix canariensis: nombre exacto y familia Arecaceae coincide | 6+ fotos usables
UPDATE public.plants SET inaturalist_taxon_id = 78554 WHERE slug = 'phoenix-canariensis';
-- phoenix-dactylifera-medjool: Phoenix dactylifera: nombre exacto y familia Arecaceae coincide | 6+ fotos usables
UPDATE public.plants SET inaturalist_taxon_id = 78555 WHERE slug = 'phoenix-dactylifera-medjool';
-- phormium-cookianum: Phormium cookianum: nombre exacto y familia Asphodelaceae coincide | 6+ fotos usables
UPDATE public.plants SET inaturalist_taxon_id = 129178 WHERE slug = 'phormium-cookianum';
-- podocarpus-macrophyllus: Podocarpus macrophyllus: nombre exacto y familia Podocarpaceae coincide | 6+ fotos usables
UPDATE public.plants SET inaturalist_taxon_id = 135329 WHERE slug = 'podocarpus-macrophyllus';
-- prestoea-acuminata-var-acuminata: vendemos la variedad nominal y no hay material limpio para ella. El taxon de ESPECIE (#132635) tiene 22 fotos usables y las 22 estan identificadas como var. montana, la palma de sierra caribena: otra variedad, otra region y otra franja de altitud (500-1000 m frente a 1000-2650 m). Su area nativa declarada incluye Cuba, La Espanola y Puerto Rico, donde var. acuminata no crece. El taxon de la VARIEDAD (#132633) si existe, pero sus 4 fotos usables son las cuatro de Puerto Rico, fuera de su area, y no declara area nativa. Es la planta mas cara del catalogo (150 EUR) y de ella el repo dice que solo se conocen el nombre y el precio, asi que la tienda tampoco puede acreditar que su stock sea esta variedad y no la caribena [revision humana]
UPDATE public.plants SET inaturalist_taxon_id = 0 WHERE slug = 'prestoea-acuminata-var-acuminata';
-- pritchardia-hillebrandii: Pritchardia hillebrandii: nombre exacto y familia Arecaceae coincide | sin fotos reutilizables: solo area nativa y observaciones
UPDATE public.plants SET inaturalist_taxon_id = 167439 WHERE slug = 'pritchardia-hillebrandii';
-- ptychosperma-elegans: Ptychosperma elegans: nombre exacto y familia Arecaceae coincide | 6+ fotos usables
UPDATE public.plants SET inaturalist_taxon_id = 167570 WHERE slug = 'ptychosperma-elegans';
-- quercus-sp: nombre de genero ("sp."), no designa una especie
UPDATE public.plants SET inaturalist_taxon_id = 0 WHERE slug = 'quercus-sp';
-- rhopalostylis-baueri-var-cheesemanii: Rhopalostylis baueri: nombre exacto y familia Arecaceae coincide | 6+ fotos usables
UPDATE public.plants SET inaturalist_taxon_id = 366007 WHERE slug = 'rhopalostylis-baueri-var-cheesemanii';
-- rhopalostylis-sapida-var-oceana: Rhopalostylis sapida: nombre exacto y familia Arecaceae coincide | 6+ fotos usables
UPDATE public.plants SET inaturalist_taxon_id = 85274 WHERE slug = 'rhopalostylis-sapida-var-oceana';
-- sabal-causiarum: Sabal causiarum: nombre exacto y familia Arecaceae coincide | 6+ fotos usables
UPDATE public.plants SET inaturalist_taxon_id = 366014 WHERE slug = 'sabal-causiarum';
-- sabal-miamiensis: el nombre es valido y el taxon #1689872 es el correcto (POWO/WCVP, WFO y COL lo aceptan; ITIS y el backbone de GBIF lo hunden en S. etonia), pero no hay nada que ensenar sin riesgo: cero fotos con licencia comercial, 5 observaciones de grado investigacion, y en una de ellas la propia comunidad de iNaturalist discute si es S. etonia. Publicar una identidad en disputa junto a un boton de comprar, para no ensenar ninguna foto, no compensa [revision humana]
UPDATE public.plants SET inaturalist_taxon_id = 0 WHERE slug = 'sabal-miamiensis';
-- sabal-palmetto-lisa: Sabal palmetto: nombre exacto y familia Arecaceae coincide | 6+ fotos usables
UPDATE public.plants SET inaturalist_taxon_id = 123481 WHERE slug = 'sabal-palmetto-lisa';
-- syagrus-cearensis: Syagrus cearensis: nombre exacto y familia Arecaceae coincide | 6+ fotos usables
UPDATE public.plants SET inaturalist_taxon_id = 366055 WHERE slug = 'syagrus-cearensis';
-- syagrus-romanzoffiana: Syagrus romanzoffiana: nombre exacto y familia Arecaceae coincide | 6+ fotos usables
UPDATE public.plants SET inaturalist_taxon_id = 79291 WHERE slug = 'syagrus-romanzoffiana';
-- trachycarpus-nanus: Trachycarpus nanus: nombre exacto y familia Arecaceae coincide | sin fotos reutilizables: solo area nativa y observaciones
UPDATE public.plants SET inaturalist_taxon_id = 366105 WHERE slug = 'trachycarpus-nanus';
-- trachycarpus-princeps-stone-gate: Trachycarpus princeps: nombre exacto y familia Arecaceae coincide | sin fotos reutilizables: solo area nativa y observaciones
UPDATE public.plants SET inaturalist_taxon_id = 366103 WHERE slug = 'trachycarpus-princeps-stone-gate';
-- trachycarpus-sp-himgarda: nombre de genero ("sp."), no designa una especie
UPDATE public.plants SET inaturalist_taxon_id = 0 WHERE slug = 'trachycarpus-sp-himgarda';
-- vitis-cognitae: "Vitis cognitae" no es un nombre botanico: cero resultados en WFO (indice 2026-06), IPNI y POWO, con control positivo en los mismos endpoints. El candidato mas probable es Vitis coignetiae Pulliat ex Planch. (iNaturalist #559123), pero eso es una suposicion sobre que planta hay en la maceta y no se decide desde fuera del vivero [revision humana]
UPDATE public.plants SET inaturalist_taxon_id = 0 WHERE slug = 'vitis-cognitae';
-- wallichia-disticha: Wallichia disticha: nombre exacto y familia Arecaceae coincide | 6+ fotos usables
UPDATE public.plants SET inaturalist_taxon_id = 366128 WHERE slug = 'wallichia-disticha';
-- zamia-sp-jamaican-giant: nombre de genero ("sp."), no designa una especie
UPDATE public.plants SET inaturalist_taxon_id = 0 WHERE slug = 'zamia-sp-jamaican-giant';

-- 39 taxones fijados, 6 comprobados sin taxon utilizable, 0 sin decidir.

-- Control: ninguna planta activa debe quedar sin comprobar tras esto.
DO $$
DECLARE pendientes int;
BEGIN
  SELECT count(*) INTO pendientes
  FROM public.plants WHERE is_active AND inaturalist_taxon_id IS NULL;
  IF pendientes > 0 THEN
    RAISE WARNING 'quedan % plantas activas sin taxon comprobado', pendientes;
  END IF;
END $$;
