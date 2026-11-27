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
   * APAGADO a propósito.
   *
   * El código puede viajar a producción sin que la sección esté viva: con esto
   * en `false` el hook ni siquiera sale a la red. Para encenderlo basta
   * cambiarlo a `true` y desplegar.
   *
   * Antes de encenderlo conviene saber qué se va a ver, que está medido sobre
   * las 45 especies activas (27-nov-2026):
   *   - 39 resuelven a un taxón por nombre científico; 6 no.
   *   - 27 tienen al menos una foto de grado investigación con licencia
   *     comercial; 12 no tienen ninguna y para esas la sección no aparece.
   */
  enabled: false,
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
