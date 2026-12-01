-- Quita del catalogo las imagenes que no se ven.
--
-- GENERADO por scripts/imagenes/generar-sql.mjs sobre una comprobacion real
-- contra https://theremainder.pl. No editar a mano: volver a comprobar y regenerar.
--
-- QUE SE QUITA Y POR QUE
-- ----------------------
-- Se pidio cada URL del catalogo y se miro QUE LLEGO, no el codigo de estado.
-- Hace falta mirar el cuerpo porque la web es una SPA con un rewrite que manda
-- a index.html todo lo que no reconoce: una foto que no existe no da 404, da
-- 200 con el HTML de la aplicacion, y el navegador deja el hueco roto.
--
-- Resultado sobre 193 URLs distintas:
--    29  HTTP 403
--     3  HTTP 404
--     1  HTTP 400
--
-- LAS ROTAS SON TODAS ENLACES A SITIOS AJENOS. Ninguna de las fotos
-- autoalojadas (/plantas/, /lovable-uploads/) falla. Es coherente: esas URL
-- apuntan a foros y viveros que no controlamos, y se mueren cuando quiere el
-- otro servidor sin que nadie toque nada aqui. Por eso ademas la galeria
-- descuelga en caliente la foto que no carga, que esto solo arregla hoy.
--
-- NINGUNA PLANTA SE QUEDA SIN FOTOS POR ESTO. Las 5 que acaban sin ninguna
-- ya estaban vacias antes. Tampoco se cae ninguna portada: las
-- 0 `primary_image` rotas que habria que recolocar son cero.

-- araucaria-angustifolia: 4 fotos -> 3 visibles. Se quitan 1:
--   HTTP 400 | https://upload.wikimedia.org/wikipedia/commons/thumb/8/84/Itaimbezinho_-_Parque_Nacional_Aparados_da_Serra_33.JPG/2560px-Itaimbezinho_-_Parque_Nacional_Aparados_da_Serra_33.JPG
UPDATE public.plants SET images = ARRAY[
    '/plantas/araucaria-angustifolia-1.jpg',
    '/plantas/araucaria-angustifolia-2.jpg',
    '/plantas/araucaria-angustifolia-4.jpg'
  ] WHERE slug = 'araucaria-angustifolia';

-- bentinckia-condapanna: 4 fotos -> 3 visibles. Se quitan 1:
--   HTTP 403 | https://www.palmtalk.org/forum/uploads/monthly_2016_09/P1030440.jpg.4aebd10403fc1c9ac0e3599fb3567c1c.jpg
UPDATE public.plants SET images = ARRAY[
    '/plantas/bentinckia-condapanna-1.jpg',
    '/plantas/bentinckia-condapanna-3.jpg',
    '/plantas/bentinckia-condapanna-4.jpg'
  ] WHERE slug = 'bentinckia-condapanna';

-- burretiokentia-hapala: 4 fotos -> 3 visibles. Se quitan 1:
--   HTTP 403 | https://www.palmtalk.org/forum/uploads/monthly_2019_01/65DD3B39-C231-46BA-AA56-90492CE4C2F2.jpeg.652a0cbf61114f5728e070d707eeaf91.jpeg
UPDATE public.plants SET images = ARRAY[
    '/plantas/burretiokentia-hapala-2.jpg',
    '/plantas/burretiokentia-hapala-3.jpg',
    '/plantas/burretiokentia-hapala-4.jpg'
  ] WHERE slug = 'burretiokentia-hapala';

-- butia-yatay: 4 fotos -> 3 visibles. Se quitan 1:
--   HTTP 404 | https://bananalicious.pl/environment/cache/images/0_0_productGfx_2158/ButiaYatay01.jpg
UPDATE public.plants SET images = ARRAY[
    '/plantas/butia-yatay-1.jpg',
    '/plantas/butia-yatay-3.jpg',
    '/plantas/butia-yatay-4.jpg'
  ] WHERE slug = 'butia-yatay';

-- chamaedorea-elegans-negrita: 8 fotos -> 6 visibles. Se quitan 2:
--   HTTP 403 | https://www.palmtalk.org/forum/uploads/monthly_2026_01/IMG_8313.thumb.jpeg.4629688e7cdf16edacb55b28fb3a81fd.jpeg
--   HTTP 403 | https://www.palmtalk.org/forum/uploads/monthly_2017_07/5967efec4cd88_Chamaedoreaelegansfront01.jpg.c36ef348a2315a9579168fc6c7f0fe36.jpg
UPDATE public.plants SET images = ARRAY[
    '/lovable-uploads/be0531d2-cf9b-4f2c-8ec7-e758b8dbfd69.png',
    '/lovable-uploads/b04dba5e-73cf-4818-8829-a26db8d884c2.png',
    '/lovable-uploads/7276866f-a573-4959-99df-ecc5c91546f9.png',
    '/lovable-uploads/3576febc-43a5-46d0-a625-0c5e00fa5a62.png',
    '/plantas/chamaedorea-elegans-negrita-1.jpg',
    '/plantas/chamaedorea-elegans-negrita-2.jpg'
  ] WHERE slug = 'chamaedorea-elegans-negrita';

-- chamaedorea-microspadix: 5 fotos -> 4 visibles. Se quitan 1:
--   HTTP 403 | https://www.palmtalk.org/forum/uploads/monthly_2022_05/20220505_150340.jpg.8ac258d6af15c66ca6da44ecd87f5738.jpg
UPDATE public.plants SET images = ARRAY[
    '/plantas/chamaedorea-microspadix-1.jpg',
    '/plantas/chamaedorea-microspadix-2.jpg',
    '/plantas/chamaedorea-microspadix-4.jpg',
    '/plantas/chamaedorea-microspadix-5.jpg'
  ] WHERE slug = 'chamaedorea-microspadix';

-- chambeyronia-lepidota-mid-elevation: 4 fotos -> 3 visibles. Se quitan 1:
--   HTTP 403 | https://www.palmpedia.net/wiki/images/thumb/b/b8/P1010800.JPG/337px-P1010800.JPG
UPDATE public.plants SET images = ARRAY[
    '/plantas/chambeyronia-lepidota-mid-elevation-1.jpg',
    '/plantas/chambeyronia-lepidota-mid-elevation-2.jpg',
    '/plantas/chambeyronia-lepidota-mid-elevation-3.jpg'
  ] WHERE slug = 'chambeyronia-lepidota-mid-elevation';

-- cyphophoenix-nucele: 5 fotos -> 3 visibles. Se quitan 2:
--   HTTP 403 | https://www.palmtalk.org/forum/uploads/monthly_2017_03/IMG_0304.thumb.JPG.8fba78bdfced50293eabb73daf5f72b9.JPG
--   HTTP 403 | https://www.palmpedia.net/palmsforcal/images/thumb/7/78/Cyphophoenix_nucele_crownshaft_Ha.JPG/337px-Cyphophoenix_nucele_crownshaft_Ha.JPG
UPDATE public.plants SET images = ARRAY[
    '/plantas/cyphophoenix-nucele-1.jpg',
    '/plantas/cyphophoenix-nucele-4.jpg',
    '/plantas/cyphophoenix-nucele-5.jpg'
  ] WHERE slug = 'cyphophoenix-nucele';

-- dictyocaryum-lamarckianum: 4 fotos -> 3 visibles. Se quitan 1:
--   HTTP 403 | https://www.palmtalk.org/forum/uploads/monthly_2016_10/IMG_3182.jpg.c71071a76833d0213753f66251c5c003.jpg
UPDATE public.plants SET images = ARRAY[
    '/plantas/dictyocaryum-lamarckianum-1.jpg',
    '/plantas/dictyocaryum-lamarckianum-2.jpg',
    '/plantas/dictyocaryum-lamarckianum-4.jpg'
  ] WHERE slug = 'dictyocaryum-lamarckianum';

-- geonoma-undata: 18 fotos -> 13 visibles. Se quitan 0 y 5 repetidas:
UPDATE public.plants SET images = ARRAY[
    '/plantas/geonoma-undata-1.jpg',
    '/plantas/geonoma-undata-2.jpg',
    '/plantas/geonoma-undata-3.jpg',
    '/plantas/geonoma-undata-4.jpg',
    '/plantas/geonoma-undata-5.jpg',
    '/plantas/geonoma-undata-6.jpg',
    '/plantas/geonoma-undata-7.jpg',
    '/plantas/geonoma-undata-8.jpg',
    '/plantas/geonoma-undata-9.jpg',
    '/plantas/geonoma-undata-10.jpg',
    '/plantas/geonoma-undata-11.jpg',
    '/plantas/geonoma-undata-12.jpg',
    '/plantas/geonoma-undata-13.jpg'
  ] WHERE slug = 'geonoma-undata';

-- livistona-decora: 4 fotos -> 3 visibles. Se quitan 1:
--   HTTP 404 | https://cdn-ikpmiob.nitrocdn.com/RvvBoOylnRxQzWxXRKmvmlmchysxbOTV/assets/images/optimized/rev-7114f0c/palmseedlings.com/wp-content/uploads/2024/04/Livistona-Decora-4.webp
UPDATE public.plants SET images = ARRAY[
    '/plantas/livistona-decora-1.jpg',
    '/plantas/livistona-decora-2.jpg',
    '/plantas/livistona-decora-4.jpg'
  ] WHERE slug = 'livistona-decora';

-- prestoea-acuminata-var-acuminata: 3 fotos -> 2 visibles. Se quitan 1:
--   HTTP 403 | https://www.palmpedia.net/palmsforcal/images/thumb/6/64/Prestoea_acuminata_var_acuminata.JPG/337px-Prestoea_acuminata_var_acuminata.JPG
UPDATE public.plants SET images = ARRAY[
    '/plantas/prestoea-acuminata-var-acuminata-1.jpg',
    '/plantas/prestoea-acuminata-var-acuminata-3.jpg'
  ] WHERE slug = 'prestoea-acuminata-var-acuminata';

-- pritchardia-hillebrandii: 5 fotos -> 4 visibles. Se quitan 1:
--   HTTP 403 | https://www.palmtalk.org/forum/uploads/monthly_2019_05/221367473_PritchardiahillebrandiiIPS1.jpg.d75db1d948d758ab191927e8d362dff4.jpg
UPDATE public.plants SET images = ARRAY[
    '/plantas/pritchardia-hillebrandii-1.jpg',
    '/plantas/pritchardia-hillebrandii-3.jpg',
    '/plantas/pritchardia-hillebrandii-4.jpg',
    '/plantas/pritchardia-hillebrandii-5.jpg'
  ] WHERE slug = 'pritchardia-hillebrandii';

-- sabal-causiarum: 4 fotos -> 1 visibles. Se quitan 3:
--   HTTP 403 | https://www.palmtalk.org/forum/uploads/monthly_2018_11/SCausiarum2018oct.jpg.bc6ca45cfdb0f0cac92d4808353ace90.jpg
--   HTTP 404 | https://www.plantdelights.com/cdn/shop/files/Sabal-palmarum-Just-Cause.i-16952.s-67775.r-1_008bdf0e-0afb-4761-85ef-b0e26e644630_600x.jpg?v=1765556599
--   HTTP 403 | https://www.palmtalk.org/forum/uploads/monthly_2023_10/IMG_9543.JPG.c48bfc59318457564b2b88f809254508.JPG
UPDATE public.plants SET images = ARRAY[
    '/plantas/sabal-causiarum-1.jpg'
  ] WHERE slug = 'sabal-causiarum';

-- sabal-miamiensis: 8 fotos -> 4 visibles. Se quitan 4:
--   HTTP 403 | https://www.palmtalk.org/forum/uploads/monthly_2015_10/Sabal_miamiensis_01_7-10-15.JPG.1f3351ac398262368f3d0a183cdc9dc5.JPG
--   HTTP 403 | https://www.palmtalk.org/forum/uploads/monthly_2015_12/5664c4f83c733_Sabalmiamiensis026-16-15.JPG.42b11b12f0561b8527ccd08c070f2122.JPG
--   HTTP 403 | https://www.palmtalk.org/forum/uploads/monthly_2015_10/IMG_0167.JPG.a2203519c8c7c9c8594681b12e3ae507.JPG
--   HTTP 403 | https://www.palmtalk.org/forum/uploads/monthly_2019_10/1256291832_Sabalmiamiensis0110-28-19.JPG.4bf0212d720bf86b39300381c20f91da.JPG
UPDATE public.plants SET images = ARRAY[
    '/lovable-uploads/83cb91af-99bc-45b2-813b-ff789c073d75.png',
    '/lovable-uploads/1e90a912-b532-4f36-b161-098738e1c354.png',
    '/lovable-uploads/ec0403a1-5f5f-43e3-8846-bf343401cf48.png',
    '/lovable-uploads/5cce3c2f-5660-474e-89d8-0442d95afd2b.png'
  ] WHERE slug = 'sabal-miamiensis';

-- sabal-palmetto-lisa: 5 fotos -> 3 visibles. Se quitan 2:
--   HTTP 403 | https://palmpedia.net/wiki/images/thumb/c/c1/56660fb815adc_SabalLisa0212-7-15.JPG.5f16cd602203ac4eaca8774e9a042839.JPG/407px-56660fb815adc_SabalLisa0212-7-15.JPG.5f16cd602203ac4eaca8774e9a042839.JPG
--   HTTP 403 | https://www.palmtalk.org/forum/uploads/monthly_2020_12/1870204520_SabalpalmettoLisa0104-30-19.JPG.d7a67d40b821f67701a232f55efff923.JPG
UPDATE public.plants SET images = ARRAY[
    '/plantas/sabal-palmetto-lisa-3.jpg',
    '/plantas/sabal-palmetto-lisa-4.jpg',
    '/plantas/sabal-palmetto-lisa-5.jpg'
  ] WHERE slug = 'sabal-palmetto-lisa';

-- trachycarpus-nanus: 5 fotos -> 3 visibles. Se quitan 2:
--   HTTP 403 | https://www.palmtalk.org/forum/uploads/monthly_2024_09/IMG_5744.jpeg.273fa75234920fff9cb6a0e06834cb35.jpeg
--   HTTP 403 | https://www.palmtalk.org/forum/uploads/monthly_2017_08/20170830_181116.jpg.45f88efda4f3e1bab5ff571b7b5bd89d.jpg
UPDATE public.plants SET images = ARRAY[
    '/plantas/trachycarpus-nanus-1.jpg',
    '/plantas/trachycarpus-nanus-3.jpg',
    '/plantas/trachycarpus-nanus-5.jpg'
  ] WHERE slug = 'trachycarpus-nanus';

-- trachycarpus-sp-himgarda: 4 fotos -> 2 visibles. Se quitan 2:
--   HTTP 403 | https://www.palmtalk.org/forum/uploads/monthly_2025_02/mmexport1738899208685.jpeg.2060616cba49616e5580fb0b12a75e78.jpeg
--   HTTP 403 | https://www.palmtalk.org/forum/uploads/monthly_2025_02/mmexport1738899214056.jpeg.ec9f0e4a4ec05d646391ea0b64d44c03.jpeg
UPDATE public.plants SET images = ARRAY[
    '/plantas/trachycarpus-sp-himgarda-2.jpg',
    '/plantas/trachycarpus-sp-himgarda-4.jpg'
  ] WHERE slug = 'trachycarpus-sp-himgarda';

-- vitis-cognitae: 4 fotos -> 3 visibles. Se quitan 1:
--   HTTP 403 | https://www.guiaverde.com/files/plant/14161057.jpg
UPDATE public.plants SET images = ARRAY[
    '/plantas/vitis-cognitae-1.jpg',
    '/plantas/vitis-cognitae-2.jpg',
    '/plantas/vitis-cognitae-4.jpg'
  ] WHERE slug = 'vitis-cognitae';

-- wallichia-disticha: 4 fotos -> 2 visibles. Se quitan 2:
--   HTTP 403 | https://www.palmtalk.org/forum/uploads/monthly_2015_12/5664cae09e91b_Walichiadisticha008.JPG.c7dfa28998cdf45bb460bb932a1c8a72.JPG
--   HTTP 403 | https://www.palmtalk.org/forum/uploads/monthly_2015_12/image.jpeg.e7a8778966cbd826650a8aacce7c725e.jpeg
UPDATE public.plants SET images = ARRAY[
    '/plantas/wallichia-disticha-1.jpg',
    '/plantas/wallichia-disticha-2.jpg'
  ] WHERE slug = 'wallichia-disticha';

-- zamia-sp-jamaican-giant: 4 fotos -> 1 visibles. Se quitan 3:
--   HTTP 403 | https://www.palmtalk.org/forum/uploads/monthly_2016_02/IMG_0059.JPG.db6f8444f1c59c69c6bdbb6067e6c202.JPG
--   HTTP 403 | https://www.palmtalk.org/forum/uploads/monthly_2016_02/IMG_0060.JPG.50e5892437c5e5335a706eb7c5af15ae.JPG
--   HTTP 403 | https://www.palmtalk.org/forum/uploads/monthly_2017_01/IMG_0565.JPG.68acf31df16a77edc1d5918f2c6b881b.JPG
UPDATE public.plants SET images = ARRAY[
    '/plantas/zamia-sp-jamaican-giant-2.jpg'
  ] WHERE slug = 'zamia-sp-jamaican-giant';

-- 33 imagenes retiradas de 21 plantas.

-- Control. Si algo de esto salta, la migracion hizo mas dano del previsto.
DO $$
DECLARE vacias int; con_externas int;
BEGIN
  SELECT count(*) INTO vacias
  FROM public.plants
  WHERE is_active AND coalesce(array_length(images, 1), 0) = 0
    AND coalesce(primary_image, '') = '';
  IF vacias > 5 THEN
    RAISE EXCEPTION 'hay % plantas activas sin ninguna foto, se esperaban como mucho 5', vacias;
  END IF;

  SELECT count(*) INTO con_externas
  FROM public.plants, unnest(images) AS u
  WHERE u LIKE 'http%' AND u NOT LIKE '%theremainder.pl%';
  IF con_externas > 0 THEN
    RAISE WARNING 'quedan % imagenes enlazadas a sitios ajenos: dependen de otro servidor', con_externas;
  END IF;
END $$;
