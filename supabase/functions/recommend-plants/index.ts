import { serve } from "https://deno.land/std@0.190.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { leerConfiguracionIA, respuestaIANoDisponible, llamarChat } from "../_shared/ai.ts";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type, x-supabase-client-platform, x-supabase-client-platform-version, x-supabase-client-runtime, x-supabase-client-runtime-version",
};

interface CatalogPlant {
  id: string;
  name: string;
  scientific_name?: string | null;
  plant_type?: string | null;
  exposure?: string[] | null;
  growth_rate?: string | null;
  climate_zones?: string[] | null;
  min_temp_c?: number | null;
  water?: string | null;
  humidity?: string | null;
  plant_use?: string[] | null;
  rarity?: string | null;
  difficulty?: string | null;
  price?: number;
  images?: string[] | null;
  stock_qty?: number;
}

interface ViabilityFactors {
  globalViability: number;
  coldResistance: number;
  humidityTolerance: number;
  clayAdaptation: number;
  sunExposure: number;
  pestResistance: number;
}

function calculateViability(plant: CatalogPlant, userPrompt?: string): { totalScore: number; factors: ViabilityFactors; recommendation: string } {
  const lowerPrompt = (userPrompt || '').toLowerCase();
  
  let locationClimate = { coldTolerance: 7, humidity: 5, sunIntensity: 8, region: 'mediterraneo' };
  
  if (lowerPrompt.includes('cantabria') || lowerPrompt.includes('santander') || lowerPrompt.includes('asturias')) {
    locationClimate = { coldTolerance: 5, humidity: 9, sunIntensity: 5, region: 'atlantico_humedo' };
  } else if (lowerPrompt.includes('galicia') || lowerPrompt.includes('coruña')) {
    locationClimate = { coldTolerance: 5, humidity: 8, sunIntensity: 5, region: 'atlantico_humedo' };
  } else if (lowerPrompt.includes('madrid')) {
    locationClimate = { coldTolerance: 6, humidity: 4, sunIntensity: 8, region: 'continental_seco' };
  } else if (lowerPrompt.includes('barcelona') || lowerPrompt.includes('cataluña')) {
    locationClimate = { coldTolerance: 7, humidity: 6, sunIntensity: 8, region: 'mediterraneo' };
  } else if (lowerPrompt.includes('valencia') || lowerPrompt.includes('murcia') || lowerPrompt.includes('alicante')) {
    locationClimate = { coldTolerance: 8, humidity: 5, sunIntensity: 9, region: 'mediterraneo_calido' };
  } else if (lowerPrompt.includes('sevilla') || lowerPrompt.includes('andalucía') || lowerPrompt.includes('málaga')) {
    locationClimate = { coldTolerance: 8, humidity: 3, sunIntensity: 10, region: 'mediterraneo_calido' };
  } else if (lowerPrompt.includes('canarias') || lowerPrompt.includes('tenerife')) {
    locationClimate = { coldTolerance: 9, humidity: 7, sunIntensity: 8, region: 'subtropical' };
  } else if (lowerPrompt.includes('país vasco') || lowerPrompt.includes('bilbao')) {
    locationClimate = { coldTolerance: 5, humidity: 8, sunIntensity: 5, region: 'atlantico_humedo' };
  }
  
  let globalViability = 5, coldResistance = 5, humidityTolerance = 5, clayAdaptation = 5, sunExposure = 5, pestResistance = 6;
  
  const plantType = plant.plant_type?.toLowerCase() || '';
  const plantName = plant.name.toLowerCase();
  // El genero es el PRIMER token del binomio, no una subcadena del nombre.
  // Con `includes('phoenix')`, "Archontophoenix cunninghamiana" y
  // "Cyphophoenix nucele" --palmeras de sotobosque humedo-- heredaban los
  // parametros de Phoenix (sol 9, humedad 4), lo contrario de lo que piden.
  const genero = (plant.scientific_name || plant.name).trim().split(/\s+/)[0]?.toLowerCase() || '';
  
  if (plantType === 'palm' || plantName.includes('palm')) {
    pestResistance = 7;
    if (genero === 'rhopalostylis') { coldResistance = 8; humidityTolerance = 9; clayAdaptation = 8; }
    else if (genero === 'brahea') { coldResistance = 7; humidityTolerance = 3; sunExposure = 9; }
    else if (genero === 'chamaedorea') { coldResistance = 9; humidityTolerance = 7; sunExposure = 4; }
    else if (genero === 'phoenix') { coldResistance = 6; sunExposure = 9; humidityTolerance = 4; }
    else if (genero === 'trachycarpus') { coldResistance = 9; humidityTolerance = 6; clayAdaptation = 7; }
    else if (genero === 'washingtonia') { coldResistance = 7; sunExposure = 9; humidityTolerance = 4; }
    else if (genero === 'butia') { coldResistance = 8; sunExposure = 8; humidityTolerance = 5; }
  } else if (plantType === 'fern' || plantName.includes('helecho')) {
    humidityTolerance = 9; sunExposure = 3; coldResistance = 6; clayAdaptation = 7;
  } else if (plantType === 'cycad' || plantName.includes('cyca')) {
    coldResistance = 6; sunExposure = 8; pestResistance = 8; humidityTolerance = 5;
  } else if (plantType === 'tree') {
    coldResistance = 7; humidityTolerance = 6; clayAdaptation = 6;
  }
  
  if (plant.water === 'high') humidityTolerance = Math.max(humidityTolerance, 7);
  else if (plant.water === 'low') humidityTolerance = Math.min(humidityTolerance, 4);
  
  if (plant.min_temp_c !== null && plant.min_temp_c !== undefined) {
    if (plant.min_temp_c <= -10) coldResistance = 10;
    else if (plant.min_temp_c <= -5) coldResistance = Math.max(coldResistance, 8);
    else if (plant.min_temp_c <= 0) coldResistance = Math.max(coldResistance, 6);
    else if (plant.min_temp_c >= 5) coldResistance = Math.min(coldResistance, 4);
    else if (plant.min_temp_c >= 10) coldResistance = Math.min(coldResistance, 2);
  }
  
  if (plant.exposure) {
    const exposures = plant.exposure.map(e => e.toLowerCase());
    if (exposures.some(e => e.includes('sun') || e.includes('sol'))) sunExposure = Math.max(sunExposure, 8);
    else if (exposures.some(e => e.includes('shade') || e.includes('sombra'))) sunExposure = Math.min(sunExposure, 4);
  }
  
  const climateDiff = Math.abs(locationClimate.coldTolerance - coldResistance) + Math.abs(locationClimate.humidity - humidityTolerance);
  if (climateDiff <= 2) globalViability = 8;
  else if (climateDiff <= 4) globalViability = 6;
  else if (climateDiff >= 6) globalViability = 4;
  else globalViability = 5;
  
  if (locationClimate.region === 'subtropical' && plantType === 'palm') globalViability += 2;
  if (locationClimate.region === 'atlantico_humedo' && (plantType === 'fern' || humidityTolerance >= 7)) globalViability += 1;
  if (locationClimate.region === 'mediterraneo_calido' && sunExposure >= 8) globalViability += 1;
  
  const clamp = (v: number) => Math.max(1, Math.min(10, v));
  globalViability = clamp(globalViability);
  coldResistance = clamp(coldResistance);
  humidityTolerance = clamp(humidityTolerance);
  clayAdaptation = clamp(clayAdaptation);
  sunExposure = clamp(sunExposure);
  pestResistance = clamp(pestResistance);
  
  const totalScore = Math.round((globalViability + coldResistance + humidityTolerance + clayAdaptation + sunExposure + pestResistance) / 6);
  
  const regionText = { continental_seco: ' para clima continental', atlantico_humedo: ' para clima atlántico', mediterraneo: ' para clima mediterráneo', mediterraneo_calido: ' para clima mediterráneo cálido', subtropical: ' para clima subtropical' }[locationClimate.region] || '';
  
  let recommendation = '';
  if (totalScore >= 8) recommendation = `Excelente opción${regionText}`;
  else if (totalScore >= 7) recommendation = `Buena opción${regionText}`;
  else if (totalScore >= 6) recommendation = `Opción viable${regionText}`;
  else if (totalScore >= 5) recommendation = `Opción moderada${regionText}`;
  else recommendation = `Opción desafiante${regionText}`;
  
  return { totalScore, factors: { globalViability, coldResistance, humidityTolerance, clayAdaptation, sunExposure, pestResistance }, recommendation };
}

const SYSTEM_PROMPT = `You are an AI horticultural advisor for a plant e-commerce catalog.
RULES: Only recommend plants from the provided catalog. Never invent plant attributes.
RESPONSE FORMAT (STRICT JSON):
{"recommendations":[{"plant_id":"uuid","fit_score":0.85,"reasoning":"Why this plant matches","tradeoffs":"Limitations"}],"confidence":"low"|"medium"|"high","no_good_match":false}
Return max 3 recommendations ordered by fit_score. If all scores < 0.5, set no_good_match: true.`;

// Limitador en memoria.
//
// AVISO: el Map vive en el isolate, que es efimero y se replica por
// instancia y por region, asi que el tope es POR ISOLATE y un arranque en
// frio lo pone a cero. Frena el clic repetido de una persona; no frena el
// abuso. El freno real del coste son los topes de tamano de abajo
// (MAX_PROMPT y MAX_SUBSET), que acotan lo que se reenvia al proveedor.
const rateLimitMap = new Map<string, { count: number; resetAt: number }>();
const RATE_LIMIT_WINDOW_MS = 60 * 60 * 1000; // 1 hour
const RATE_LIMIT_MAX_ANON = 10; // 10 requests/hour for anonymous

function checkRateLimit(key: string, maxRequests: number): boolean {
  const now = Date.now();
  const entry = rateLimitMap.get(key);
  if (!entry || now > entry.resetAt) {
    rateLimitMap.set(key, { count: 1, resetAt: now + RATE_LIMIT_WINDOW_MS });
    return true;
  }
  if (entry.count >= maxRequests) return false;
  entry.count++;
  return true;
}

serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders });

  try {
    const supabaseUrl = Deno.env.get("SUPABASE_URL")!;
    const supabaseAnonKey = Deno.env.get("SUPABASE_ANON_KEY")!;
    const supabaseServiceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
    const configIA = leerConfiguracionIA();

    // Sin proveedor de IA esto no es un fallo del servidor, es una funcion
    // apagada: 503 con codigo, no 500, para que el front esconda el
    // recomendador en vez de ensenar un error.
    //
    // Va ANTES del limitador a proposito. Estaba despues, asi que al comprador
    // que insistia diez veces con la funcion apagada se le dejaba de contestar
    // 503 y se le empezaba a contestar "Rate limit exceeded", que es falso.
    if (!configIA) return respuestaIANoDisponible(corsHeaders);

    // Auth is optional — log user if available, but don't block recommendations
    const authHeader = req.headers.get("Authorization");
    let userId = "anonymous";
    if (authHeader?.startsWith("Bearer ")) {
      const supabaseAuth = createClient(supabaseUrl, supabaseAnonKey, { global: { headers: { Authorization: authHeader } } });
      const { data: userData } = await supabaseAuth.auth.getUser();
      if (userData?.user) {
        userId = userData.user.id;
      }
    }

    // Rate limit anonymous users to prevent AI API cost abuse
    const clientIp = req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "unknown";
    const rateLimitKey = userId !== "anonymous" ? `user:${userId}` : `ip:${clientIp}`;
    const maxRequests = userId !== "anonymous" ? 30 : RATE_LIMIT_MAX_ANON;

    if (!checkRateLimit(rateLimitKey, maxRequests)) {
      console.warn("[recommend-plants] Rate limit exceeded for:", rateLimitKey);
      return new Response(
        JSON.stringify({ error: "Rate limit exceeded. Please try again later." }),
        { headers: { ...corsHeaders, "Content-Type": "application/json" }, status: 429 }
      );
    }

    console.log("[recommend-plants] User:", userId);

    const supabase = createClient(supabaseUrl, supabaseServiceKey);
    const body = await req.json();
    const { filters, address_id, climate_fit_min } = body;

    // Topes de tamano. El cuerpo lo escribe el cliente y se reenvia al
    // proveedor, que cobra por token: sin tope, un POST con 10.000 plantas
    // inventadas (~3 MB) o un prompt de 300 KB pegados se pagan integros. El
    // limitador por IP no sirve de freno (ver la nota de arriba).
    const MAX_PROMPT = 500;
    const MAX_SUBSET = 200;
    const user_prompt = typeof body.user_prompt === "string"
      ? body.user_prompt.slice(0, MAX_PROMPT)
      : undefined;
    const catalog_subset = Array.isArray(body.catalog_subset)
      ? body.catalog_subset.slice(0, MAX_SUBSET)
      : null;

    console.log("[recommend-plants] Request:", { user_prompt, filters: !!filters, catalog: !!catalog_subset, address_id });

    let catalog: CatalogPlant[];
    
    // `catalog_subset?.length > 0` daba false con un array VACIO y caia a la
    // rama de BD, que devuelve UUIDs; el front identifica por slug, asi que
    // ninguna tarjeta resolvia y quedaba la insignia de confianza sin nada
    // debajo. Un subconjunto vacio es un subconjunto, no la ausencia de uno.
    if (catalog_subset && catalog_subset.length > 0) {
      catalog = catalog_subset;
    } else {
      let dbQuery = supabase.from("plants").select("id, name, scientific_name, plant_type, exposure, growth_rate, climate_zones, min_temp_c, water, humidity, plant_use, rarity, difficulty, price, images, stock_qty").eq("is_active", true);
      dbQuery = dbQuery.gt("stock_qty", 0);

      // Apply climate pre-filters
      //
      // Aqui habia un `gte("hardiness_zones", "{9}")`. `hardiness_zones` es
      // `text[]`: PostgREST lo traducia a una comparacion lexicografica valida
      // que no fallaba y filtraba al reves. Medido sobre los arrays del seed,
      // con minimo 10 pasaban TODAS las filas, porque '9a' > '10' caracter a
      // caracter. Retirado en vez de reescrito: `hardiness_min` no existe en
      // `RecommendFilters`, nadie lo manda nunca, y "zona minima N" sobre
      // etiquetas tipo '8a'/'10b' necesita una decision de semantica que no
      // esta tomada. Si vuelve, el operador es `&&` (solapamiento), como en
      // las RPC del repo, y con la lista de zonas expandida.
      if (filters?.min_temp_max !== undefined && filters?.min_temp_max !== null) {
        dbQuery = dbQuery.lte("min_temp_c", filters.min_temp_max);
      }

      const { data: plants, error: dbError } = await dbQuery;
      if (dbError) throw new Error("Failed to fetch catalog");
      catalog = (plants || []) as CatalogPlant[];
    }

    // If address_id provided, enrich with fit scores and optionally filter
    let fitScoreMap: Map<string, number> = new Map();

    // `fit_score_cache.plant_id` es UUID NOT NULL. En la rama de
    // `catalog_subset` los ids que manda el front son SLUGS, asi que el
    // `.in()` reventaba con un 22P02 cuyo error no se recogia: el mapa
    // quedaba vacio, el filtro de `climate_fit_min` dejaba pasar todo por el
    // `score === undefined ||` y la funcion decia haber filtrado sin filtrar.
    const ES_UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
    const idsUuid = catalog.map(p => p.id).filter(id => ES_UUID.test(id));
    if (address_id && catalog.length > 0 && idsUuid.length === 0) {
      console.warn("[recommend-plants] fit_score_cache omitido: los ids del catalogo no son UUID");
    }

    if (address_id && idsUuid.length > 0) {
      const { data: scores, error: scoresError } = await supabase
        .from("fit_score_cache")
        .select("plant_id, score")
        .eq("address_id", address_id)
        .eq("stale", false)
        .in("plant_id", idsUuid);

      if (scoresError) {
        console.error("[recommend-plants] fit_score_cache:", scoresError.message);
      }
      
      if (scores) {
        for (const s of scores) {
          fitScoreMap.set(s.plant_id, s.score);
        }
      }

      // Filter by minimum fit score if requested
      if (climate_fit_min && climate_fit_min > 0) {
        catalog = catalog.filter(p => {
          const score = fitScoreMap.get(p.id);
          return score === undefined || score >= climate_fit_min;
        });
      }
    }

    console.log("[recommend-plants] Catalog size:", catalog.length);

    if (catalog.length === 0) {
      return new Response(JSON.stringify({ recommendations: [], confidence: "low", no_good_match: true }), { headers: { ...corsHeaders, "Content-Type": "application/json" } });
    }

    const catalogData = catalog.map(p => ({ id: p.id, name: p.name, scientific_name: p.scientific_name, plant_type: p.plant_type, exposure: p.exposure, min_temp_c: p.min_temp_c, water: p.water, price: p.price }));
    
    const userMessage = `${user_prompt ? `USER: "${user_prompt}"` : ''}\nCATALOG (${catalog.length}): ${JSON.stringify(catalogData)}\nReturn STRICT JSON.`;

    const aiResponse = await llamarChat(configIA, {
      messages: [{ role: "system", content: SYSTEM_PROMPT }, { role: "user", content: userMessage }],
      response_format: { type: "json_object" },
      temperature: 0.3,
    });

    if (!aiResponse.ok) {
      const errorText = await aiResponse.text();
      console.error("[recommend-plants] AI error:", aiResponse.status, errorText);
      if (aiResponse.status === 429) return new Response(JSON.stringify({ error: "Rate limit exceeded" }), { headers: { ...corsHeaders, "Content-Type": "application/json" }, status: 429 });
      if (aiResponse.status === 402) return new Response(JSON.stringify({ error: "Payment required" }), { headers: { ...corsHeaders, "Content-Type": "application/json" }, status: 402 });
      throw new Error(`AI API error: ${aiResponse.status}`);
    }

    const aiData = await aiResponse.json();
    const aiContent = aiData.choices?.[0]?.message?.content;
    if (!aiContent) throw new Error("No AI response");

    let aiResult;
    try { aiResult = JSON.parse(aiContent); } catch { throw new Error("Invalid AI JSON"); }

    const validRecommendations = (aiResult.recommendations || [])
      .filter((rec: { plant_id: string }) => catalog.some(p => p.id === rec.plant_id))
      .slice(0, 3)
      .map((rec: { plant_id: string; fit_score: number; reasoning: string; tradeoffs: string }) => {
        const plant = catalog.find(p => p.id === rec.plant_id)!;
        const viability = calculateViability(plant, user_prompt);
        const cachedFit = fitScoreMap.get(rec.plant_id);
        return { 
          ...rec, 
          viability,
          climate_fit_score: cachedFit ?? null,
        };
      });

    console.log("[recommend-plants] Returning", validRecommendations.length, "recommendations");

    return new Response(JSON.stringify({
      recommendations: validRecommendations,
      confidence: aiResult.confidence || "medium",
      no_good_match: aiResult.no_good_match || validRecommendations.length === 0,
    }), { headers: { ...corsHeaders, "Content-Type": "application/json" } });

  } catch (error) {
    // No devolver `no_good_match: true` en un 500. Un fallo del servidor no
    // es "no hay coincidencias": vestia de respuesta valida el fallo de
    // lectura del catalogo, el JSON invalido del proveedor y el proveedor
    // caido. Y ademas no enganaba a nadie, porque supabase-js descarta el
    // cuerpo de cualquier no-2xx: el comprador veia el error de siempre.
    const esTiempoLimite = error instanceof DOMException && error.name === "TimeoutError";
    console.error("[recommend-plants] Error:", error);
    return new Response(
      JSON.stringify({
        error: esTiempoLimite ? "AI_TIMEOUT" : "RECOMMEND_FAILED",
        message: error instanceof Error ? error.message : "Unknown error",
      }),
      {
        headers: { ...corsHeaders, "Content-Type": "application/json" },
        status: esTiempoLimite ? 504 : 500,
      },
    );
  }
});
