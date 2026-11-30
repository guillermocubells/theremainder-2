/**
 * Centralized store configuration.
 * Single source of truth for brand, contact, SEO, and business settings.
 */

// ─── Brand ───
export const STORE_BRAND = {
  name: "The Remainder",
  tagline: "Plantas de altura. Germinadas y compartidas una vez",
  legalName: "The Remainder",
  url: "https://theremainder.pl",
} as const;

// ─── Contact ───
export const STORE_CONTACT = {
  whatsappNumber: "34655699978",
  whatsappDisplay: "+34 655 699 978",
  email: "", // pulled from store_settings when available
} as const;

// ─── iNaturalist: la especie en su sitio ───
export const INATURALIST = {
  /**
   * ENCENDIDO el 30-nov-2026.
   *
   * La sección entra por `plants.inaturalist_taxon_id`, un taxón fijado una vez
   * y revisado, no por una búsqueda de nombre en cada visita. Apagar esto deja
   * de salir a la red por completo, sin tocar nada más.
   *
   * Lo que se ve, medido contra la API real sobre las 45 especies activas
   * (30-nov-2026):
   *   - 41 tienen taxón fijado; 4 están a `0` = comprobado y sin taxón
   *     (`Quercus sp.`, `Trachycarpus sp.`, `Zamia sp.` y `Vitis cognitae`).
   *   - 30 tienen al menos una foto de grado investigación con licencia
   *     comercial.
   *   - 11 tienen taxón pero ninguna foto reutilizable: para esas la sección
   *     sale con área nativa y observaciones, sin fotos. Son las más raras del
   *     catálogo, donde casi todo el material es cc-by-nc.
   *
   * La medición anterior (27-nov) decía 39 y 27. Estaba inflada: contaba como
   * resueltas especies que la búsqueda difusa había emparejado mal — `Quercus
   * sp.` daba *Quercus obtusata* y `Zamia sp.` daba *Zamia spartea*.
   */
  enabled: true,
  /** Fotos por ficha. Todas con atribución visible, que la licencia lo exige. */
  maxPhotos: 6,
  /** Observaciones de campo recientes que se listan. */
  maxObservations: 4,
} as const;

// ─── SEO defaults ───
export const STORE_SEO = {
  defaultOgImage: "https://theremainder.pl/pwa-512x512.png",
  locale: "es_ES",
} as const;

// ─── Promotion ───
export const PROMO_CONFIG = {
  /** Minimum subtotal (€) to unlock discount */
  thresholdAmount: 20,
  /** Discount percentage when unlocked */
  discountPercent: 10,
  /** Prefer filler products ≤ this price */
  fillerMaxPrice: 5,
  /** Prioritize sale / cheaper items */
  preferSaleItems: true,
  /** Max recommended filler products */
  maxRecommendations: 6,
} as const;

// ─── Currency ───
export const STORE_CURRENCY = {
  code: "EUR",
  locale: "es-ES",
  symbol: "€",
} as const;

// ─── Local storage keys ───
export const STORAGE_KEYS = {
  recentlyViewed: "frondaprima_recently_viewed",
  pendingReferral: "frondaprima_pending_referral",
  cookieConsent: "frondaprima_cookie_consent",
  cookiePreferences: "frondaprima_cookie_preferences",
} as const;

// ─── Pagos ───
/**
 * Interruptor temporal. Con Stripe sin configurar (faltan STRIPE_SECRET_KEY y
 * STRIPE_WEBHOOK_SECRET en los secretos de las edge functions), el checkout no
 * puede cobrar. En false, el ultimo paso recoge el pedido como solicitud y el
 * dueno responde a mano con el presupuesto. Ponlo en true cuando la pasarela
 * este lista: es lo unico que hay que tocar.
 */
export const PAGOS_ACTIVOS = false;
