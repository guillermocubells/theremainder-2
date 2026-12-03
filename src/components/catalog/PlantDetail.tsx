import { useParams, Link, useNavigate } from "react-router-dom";
import { useEffect, useLayoutEffect, useState, type CSSProperties } from "react";
import { ArrowLeft, TreePalm, User, ChevronUp, Loader2, ExternalLink, Heart, ChevronDown, Thermometer } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useAuth } from "@/contexts/AuthContext";
import { useTranslation } from 'react-i18next';
import { TooltipProvider } from "@/components/ui/tooltip";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible";
import { useScrollDirection } from "@/hooks/shared";
import { useRecentlyViewed } from "@/hooks/catalog";
import { useCatalogFavorite } from "@/hooks/wishlist";
import { useCurrency } from "@/contexts/CurrencyContext";
import { usePlant } from "@/hooks/catalog";
import { getZoneTemperatureRange } from "@/utils/hardinessZones";
import { ResponsiveTooltip } from "@/components/ui/responsive-tooltip";
import { cn } from "@/lib/utils";
import PlantImageGallery from "./PlantImageGallery";
import PlantCareBadges from "./PlantCareBadges";
import CareInstructions from "./CareInstructions";
import PlantCharacteristics from "./PlantCharacteristics";
import PlantCuriousFacts from "./PlantCuriousFacts";
import PlantReviews from "./PlantReviews";
import { ProductStructuredData, BreadcrumbStructuredData } from "@/components/seo";
import CartDrawer from "@/components/shared/CartDrawer";
import LanguageSwitcher from "@/components/shared/LanguageSwitcher";
import RelatedPlants from "./RelatedPlants";
import RecentlyViewed from "./RecentlyViewed";
import CompleteYourOrder from "./CompleteYourOrder";
import Footer from "@/components/shared/Footer";
import StickyMobileCTA from "./StickyMobileCTA";
import AddToCartButton from "./AddToCartButton";
import StockNotificationButton from "./StockNotificationButton";
import SocialShareButtons from "@/components/shared/SocialShareButtons";
import TrustBadges from "@/components/shared/TrustBadges";
import ScarcityIndicator from "./ScarcityIndicator";
import ClimateFitWidget from "@/components/plant/ClimateFitWidget";
import WhatsAppContactLink from "@/components/shared/WhatsAppContactLink";
import RegionCareNotes from "@/components/plant/RegionCareNotes";
import SpeciesInSitu from "@/components/plant/SpeciesInSitu";
import PalmDataPanel, { hayDatosDeEspecie } from "@/components/plant/PalmDataPanel";

const PlantDetail = () => {
  const { plantId } = useParams();
  const navigate = useNavigate();
  const isHeaderVisible = useScrollDirection();
  const { t } = useTranslation();
  const { user } = useAuth();
  const { addToRecentlyViewed } = useRecentlyViewed();
  const { formatPrice } = useCurrency();
  const [showScrollTop, setShowScrollTop] = useState(false);
  const [selectedQuantity, setSelectedQuantity] = useState(1);

  const { plant, detail, loading } = usePlant(plantId);

  const { isFavorite, isToggling, toggleFavorite } = useCatalogFavorite(plant?.id || "");

  const handleFavoriteClick = () => {
    if (!user) { navigate('/auth'); return; }
    if (!plant) return;
    toggleFavorite({
      name: plant.name,
      scientificName: plant.scientificName,
      imageUrl: plant.images?.[0],
      price: plant.price,
    });
  };

  // Track scroll position to show/hide the scroll-to-top button
  useEffect(() => {
    const handleScroll = () => {
      setShowScrollTop(window.scrollY > 400);
    };
    window.addEventListener('scroll', handleScroll, { passive: true });
    return () => window.removeEventListener('scroll', handleScroll);
  }, []);

  const scrollToTop = () => {
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  // Scroll to top when component mounts or plantId changes (mobile-friendly)
  useLayoutEffect(() => {
    const prevRestoration = window.history.scrollRestoration;

    // Prevent the browser from restoring previous scroll position on navigation
    if (typeof prevRestoration === "string") {
      window.history.scrollRestoration = "manual";
    }

    const scrollTop = () => {
      window.scrollTo({ top: 0, left: 0 });
      // iOS/Safari sometimes needs these as well
      document.documentElement.scrollTop = 0;
      document.body.scrollTop = 0;
    };

    // Run immediately, then again after layout/paint to avoid "jump to middle"
    scrollTop();
    const raf1 = window.requestAnimationFrame(() => {
      scrollTop();
      window.requestAnimationFrame(scrollTop);
    });

    return () => {
      window.cancelAnimationFrame(raf1);
      if (typeof prevRestoration === "string") {
        window.history.scrollRestoration = prevRestoration;
      }
    };
  }, [plantId]);

  // Track plant view in recently viewed
  useEffect(() => {
    if (plantId) {
      addToRecentlyViewed(plantId);
    }
  }, [plantId, addToRecentlyViewed]);

  const handleAccountClick = () => {
    navigate(user ? '/account' : '/auth');
  };

  const totalPrice = plant?.price !== undefined ? plant.price * selectedQuantity : undefined;

  if (loading) {
    return (
      <div className="min-h-screen bg-background flex items-center justify-center px-4">
        <Loader2 className="h-8 w-8 animate-spin text-primary" />
      </div>
    );
  }

  if (!plant) {
    return (
      <div className="min-h-screen bg-background flex items-center justify-center px-4">
        <div className="text-center animate-fade-in">
          <h1 className="text-xl sm:text-2xl font-bold text-foreground mb-4">{t('plant.notFound')}</h1>
          <Link to="/" className="text-primary hover:text-primary/80 text-sm sm:text-base transition-colors">
            ← {t('navigation.backToCatalog')}
          </Link>
        </div>
      </div>
    );
  }

  // El panel entra por `plant_type`, que es el valor de la tabla, y no por
  // `plantGroup`, que es su etiqueta en castellano y sirve para pintar.
  //
  // Y entra tambien por tener algo que contar: una palmera sin un solo dato de
  // especie no estrena rejilla de dos pistas para dejar la derecha vacia.
  const esPalmera = plant.plantType === "palm" && hayDatosDeEspecie(plant, detail);

  return (
    <TooltipProvider>
      {/* SEO: Structured Data + Meta Tags */}
      <ProductStructuredData plant={plant} />
      <BreadcrumbStructuredData 
        items={[
          { name: "Inicio", url: "/" },
          { name: "Catálogo", url: "/#catalogo" },
          ...(plant.plantGroup ? [{ name: plant.plantGroup, url: `/#catalogo` }] : []),
          { name: plant.name, url: `/plant/${plant.id}` },
        ]} 
      />
      
      {/* `--altura-cabecera` la escribe la cabecera al esconderse, y el panel
          lateral la usa para su `top` pegajoso. Con un `top` fijo queda un
          hueco visible mientras bajas: la cabecera es `sticky top-0` y se
          oculta con `-translate-y-full` sin dejar de ser sticky. */}
      <div
        className="min-h-screen bg-background"
        style={{ "--altura-cabecera": isHeaderVisible ? "85px" : "0px" } as CSSProperties}
      >
        {/* Header - matching main header styling */}
        <header className={`bg-card/80 backdrop-blur-sm border-b border-border sticky top-0 z-50 transition-transform duration-300 ease-in-out ${isHeaderVisible ? 'translate-y-0' : '-translate-y-full'}`}>
          <div className="container mx-auto px-4 py-3 sm:py-4">
            <div className="flex items-center justify-between">
              {/* Left side - Logo and back link */}
              <div className="flex items-center space-x-2 sm:space-x-3 flex-1 min-w-0">
                <Link to="/" className="flex items-center space-x-2 sm:space-x-3 group">
                  <div className="bg-primary p-1.5 sm:p-2 rounded-full flex-shrink-0 transition-transform duration-200 group-hover:scale-105">
                    <TreePalm className="h-5 w-5 sm:h-6 sm:w-6 text-primary-foreground" />
                  </div>
                  <div className="min-w-0 flex-1">
                    <h1 className="text-lg sm:text-2xl font-bold text-foreground truncate">{t('header.title')}</h1>
                    <p className="text-xs sm:text-sm text-primary hidden sm:block">{t('header.subtitle')}</p>
                  </div>
                </Link>
              </div>
              
              {/* Right side - Navigation */}
              <div className="flex items-center space-x-1 sm:space-x-2 text-primary flex-shrink-0">
                {/* Language switcher */}
                <LanguageSwitcher />

                {/* Account button */}
                <Button 
                  onClick={handleAccountClick}
                  variant="ghost" 
                  size="sm"
                  className="hover:bg-secondary text-primary"
                >
                  <User className="h-5 w-5" />
                </Button>

                {/* Cart drawer */}
                <CartDrawer />
              </div>
            </div>
          </div>
        </header>

        <div className="container mx-auto px-4 py-6 sm:py-8">
          <div className={cn("mx-auto", esPalmera ? "max-w-7xl" : "max-w-6xl")}>
            {/* Back link */}
            <Link 
              to="/" 
              className="inline-flex items-center space-x-2 text-primary hover:text-primary/80 transition-colors duration-200 text-sm mb-4 group"
            >
              <ArrowLeft className="h-4 w-4 transition-transform duration-200 group-hover:-translate-x-1" />
              <span>{t('navigation.backToCatalog')}</span>
            </Link>

            {/* ====== HERO: Gallery (left) + Product Info (right) ====== */}
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 lg:gap-10 mb-8 sm:mb-12">
              {/* LEFT — Image Gallery (prominent) */}
              <div className="animate-fade-in">
                <PlantImageGallery
                  images={plant.images}
                  productImages={plant.productImages}
                  primaryImage={plant.primaryImage}
                  plantName={plant.name}
                />
              </div>

              {/* RIGHT — Product Info */}
              <div className="animate-fade-in flex flex-col gap-4" style={{ animationDelay: '50ms' }}>
                {/* Title + favorite */}
                <div className="flex items-start justify-between gap-3">
                  <div className="flex-1 min-w-0">
                    <h1 className="text-2xl sm:text-3xl lg:text-4xl font-bold text-foreground leading-tight">
                      {plant.name}
                    </h1>
                    {plant.variety && (
                      <p className="text-base sm:text-lg font-medium text-primary mt-1">{plant.variety}</p>
                    )}
                    <p className="text-base sm:text-lg text-muted-foreground mt-0.5">{plant.commonName}</p>
                  </div>
                  <div className="flex items-center gap-1.5 flex-shrink-0 pt-1">
                    <Tooltip delayDuration={0}>
                      <TooltipTrigger asChild>
                        <Button
                          variant="ghost"
                          size="icon"
                          onClick={handleFavoriteClick}
                          disabled={isToggling}
                          className={cn(
                            "h-10 w-10 rounded-full transition-colors",
                            isFavorite ? "text-destructive hover:text-destructive/80" : "text-muted-foreground hover:text-destructive"
                          )}
                        >
                          <Heart className={cn("h-5 w-5 sm:h-6 sm:w-6", isFavorite && "fill-current")} />
                        </Button>
                      </TooltipTrigger>
                      <TooltipContent side="bottom">
                        {isFavorite ? 'Quitar de favoritos' : 'Añadir a favoritos'}
                      </TooltipContent>
                    </Tooltip>
                    {plant.link && (
                      <Button asChild variant="ghost" size="icon" className="h-10 w-10 text-muted-foreground hover:text-primary hidden sm:flex">
                        <a href={plant.link} target="_blank" rel="noopener noreferrer">
                          <ExternalLink className="h-5 w-5" />
                        </a>
                      </Button>
                    )}
                  </div>
                </div>

                {/* Care badges */}
                <PlantCareBadges
                  light={plant.light}
                  waterNeeds={plant.waterNeeds}
                  growthRate={plant.growthRate}
                  climateZones={plant.climateZones}
                />

                {/* USDA Hardiness zone badge */}
                {plant.hardinessZones && plant.hardinessZones.length > 0 && (() => {
                  const sorted = [...plant.hardinessZones].sort((a, b) => {
                    const numA = parseInt(a); const numB = parseInt(b);
                    if (numA !== numB) return numA - numB;
                    return a.localeCompare(b);
                  });
                  return (
                    <ResponsiveTooltip
                      contentClassName="text-left max-w-sm w-auto p-3"
                      content={
                        <div className="space-y-2">
                          <p className="font-semibold text-sm">Zona de rusticidad (USDA)</p>
                          <div className="space-y-1 pt-1">
                            {sorted.map((zoneCode) => {
                              const range = getZoneTemperatureRange(zoneCode);
                              return (
                                <p key={zoneCode} className="text-xs font-medium">
                                  <span className="font-bold">{zoneCode.toUpperCase()}</span>
                                  <span className="text-muted-foreground font-normal">
                                    {range ? `: ${range.fromTemp !== null ? `${range.fromTemp}°C` : '< −53.9°C'} a ${range.toTemp !== null ? `${range.toTemp}°C` : '> 18.3°C'}` : ''}
                                  </span>
                                </p>
                              );
                            })}
                          </div>
                        </div>
                      }
                    >
                      <div className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-medium border bg-accent text-accent-foreground border-border cursor-default w-fit">
                        <Thermometer className="h-3.5 w-3.5" />
                        <span>USDA {sorted.map(z => z.toUpperCase()).join(' · ')}</span>
                      </div>
                    </ResponsiveTooltip>
                  );
                })()}

                {/* Description */}
                <p className="text-sm sm:text-base text-muted-foreground leading-relaxed">{plant.description}</p>

                {/* Product details (container, germination) */}
                {(plant.containerSize || plant.germinationDate) && (
                  <div className="flex flex-wrap gap-3 text-sm">
                    {plant.containerSize && (
                      <div className="flex items-center gap-2">
                        <span className="text-xs font-medium text-muted-foreground uppercase tracking-wide">{t('specifications.container')}</span>
                        <span className="px-2.5 py-1 text-xs font-medium text-foreground border border-primary/40 rounded-md bg-primary/5">
                          {plant.containerSize}
                        </span>
                      </div>
                    )}
                    {plant.germinationDate && (
                      <div className="flex items-center gap-2">
                        <span className="text-xs font-medium text-muted-foreground uppercase tracking-wide">{t('plant.germinationDate')}</span>
                        <span className="px-2.5 py-1 text-xs font-medium text-foreground border border-border rounded-md bg-muted">
                          {plant.germinationDate}
                        </span>
                      </div>
                    )}
                  </div>
                )}

                {/* Scarcity */}
                {plant.quantity > 0 && plant.quantity <= 3 && (
                  <ScarcityIndicator quantity={Number(plant.quantity)} />
                )}

                {/* Notes collapsible */}
                {plant.notes && (
                  <Collapsible className="bg-secondary/50 border border-border rounded-lg overflow-hidden">
                    <CollapsibleTrigger className="flex items-center justify-between w-full p-3 hover:bg-muted/50 transition-colors">
                      <h3 className="font-semibold text-foreground text-sm">{t('plant.notes')}</h3>
                      <ChevronDown className="h-4 w-4 text-muted-foreground" />
                    </CollapsibleTrigger>
                    <CollapsibleContent className="px-3 pb-3">
                      <p className="text-muted-foreground leading-relaxed text-xs sm:text-sm">{plant.notes}</p>
                    </CollapsibleContent>
                  </Collapsible>
                )}

                {/* Divider */}
                <div className="border-t border-border" />

                {/* Price + Add to Cart */}
                {plant.quantity > 0 ? (
                  <div className="flex flex-col gap-3">
                    <div className="flex items-center gap-6 flex-wrap">
                      {totalPrice !== undefined && (
                        <div className="flex items-baseline gap-2">
                          <span className="text-2xl sm:text-3xl font-bold text-primary">{formatPrice(totalPrice)}</span>
                          <span className="text-xs text-muted-foreground">IVA incl.</span>
                        </div>
                      )}
                    </div>
                    <AddToCartButton
                      plantId={plant.id}
                      plantName={plant.name}
                      maxQuantity={Number(plant.quantity)}
                      price={plant.price || 0}
                      image={plant.images?.[0]}
                      containerSize={plant.containerSize}
                      onQuantityChange={setSelectedQuantity}
                    />
                    {/* La compra no pasa por pasarela: el pedido es una solicitud
                        de disponibilidad. Un canal directo aqui evita que la
                        consulta dependa de un correo que hoy no sale. */}
                    <WhatsAppContactLink
                      message={`Hola, me interesa ${plant.name}${plant.variety ? ` (${plant.variety})` : ""} de The Remainder. ¿Tenéis disponibilidad?`}
                      label="Preguntar disponibilidad por WhatsApp"
                      size="sm"
                    />
                  </div>
                ) : (
                  <div className="flex flex-col gap-3">
                    <p className="text-base text-muted-foreground font-medium">{t('stockNotification.outOfStock')}</p>
                    {/* El UUID, no el slug: `stock_notifications.plant_id` es
                        una clave ajena a `plants.id`. */}
                    <StockNotificationButton plantId={plant.uuid} />
                    <WhatsAppContactLink
                      message={`Hola, ${plant.name} aparece sin stock en The Remainder. ¿Sabéis si volverá a estar disponible?`}
                      label="Preguntar por WhatsApp"
                      size="sm"
                    />
                  </div>
                )}

                {/* Social share */}
                <SocialShareButtons
                  plantName={plant.name}
                  plantId={plant.id}
                  price={plant.price}
                  variety={plant.variety}
                  containerSize={plant.containerSize}
                  quantity={plant.quantity !== undefined ? Number(plant.quantity) : undefined}
                  description={plant.description}
                  imageUrl={plant.images?.[0]}
                />

                {/* Trust badges */}
                <TrustBadges />
              </div>
            </div>

            {/* ====== CUERPO: contenido a la izquierda, datos de la especie a la
                derecha ======
                Solo en palmeras. El hero no se toca: galeria, precio y boton de
                comprar se quedan arriba y a ancho completo, y los carruseles de
                abajo siguen fuera de la rejilla porque necesitan el ancho. */}
            <div className={cn(esPalmera && "grid grid-cols-1 lg:grid-cols-12 gap-6 lg:gap-8")}>
              <div className={cn(esPalmera && "lg:col-span-8 min-w-0")}>
              {/* ====== CLIMATE FIT ====== */}
              <div className="mb-6 sm:mb-8 animate-fade-in" style={{ animationDelay: '80ms' }}>
                {/* `plant.uuid`, NO `plant.id`: en usePlant, `id` es el slug y
                    `uuid` el UUID. Pasar el slug dejaba la consulta en 400
                    (22P02) y la tarjeta mostraba 0,0 para todas las plantas. */}
                <ClimateFitWidget plantUuid={plant.uuid} />
              </div>

              {/* ====== DETAILS SECTION ====== */}
              {/* Cada bloque se monta solo si tiene contenido. Antes bastaba con que
                  existiera `detail` para pintar el titulo, asi que una planta sin
                  instrucciones de cuidado mostraba "Care Instructions" con un hueco
                  debajo -- que se lee como algo roto, no como algo que falta. */}
              {/* `xl` y no `lg`: dentro de una pista de 8/12 estas dos tarjetas
                  quedarian a ~360 px cada una en lg. */}
              {Boolean(detail?.careInstructions?.length || (!esPalmera && detail?.characteristics?.length)) && (
                <div className="grid grid-cols-1 xl:grid-cols-2 gap-6 sm:gap-8 mb-6 sm:mb-8">
                  {detail?.careInstructions?.length ? (
                    <div className="animate-fade-in" style={{ animationDelay: '100ms' }}>
                      <CareInstructions instructions={detail.careInstructions} />
                    </div>
                  ) : null}
                  {!esPalmera && detail?.characteristics?.length ? (
                    <div className="animate-fade-in" style={{ animationDelay: '150ms' }}>
                      <PlantCharacteristics characteristics={detail.characteristics} />
                    </div>
                  ) : null}
                </div>
              )}

              {/* ====== LA ESPECIE EN SU SITIO (iNaturalist) ======
                  Entra por el taxon GUARDADO, no por el nombre cientifico. Una
                  busqueda por nombre devolvia el genero cuando la especie no
                  existia en iNaturalist, y eso pone fotos de otra planta junto al
                  boton de comprar. Detras de INATURALIST.enabled. */}
              <div className="mb-6 sm:mb-8 animate-fade-in" style={{ animationDelay: '140ms' }}>
                <SpeciesInSitu taxonId={plant.inaturalistTaxonId} />
              </div>

              {/* ====== REGION CARE NOTES ====== */}
              <div className="mb-6 sm:mb-8 animate-fade-in" style={{ animationDelay: '180ms' }}>
                {/* UUID, no slug: mismo fallo que tenia la tarjeta de clima */}
                <RegionCareNotes plantUuid={plant.uuid} />
              </div>

              {/* Curious Facts */}
              {detail?.curiousFacts?.length ? (
                <div className="mb-6 sm:mb-8 animate-fade-in" style={{ animationDelay: '200ms' }}>
                  <PlantCuriousFacts curiousFacts={detail.curiousFacts} />
                </div>
              ) : null}
              </div>

              {esPalmera && (
                /* `self-start` no es opcional: un hijo de rejilla se estira a la
                   altura de la fila y sin el `position: sticky` no tiene recorrido.
                   El tope de altura con scroll propio evita que el panel defina la
                   altura de la fila y deje un hueco al lado. z-auto: por debajo del
                   CTA fijo de movil y del boton de volver arriba, que son z-40. */
                <aside
                  className="lg:col-span-4 lg:sticky lg:self-start lg:max-h-[calc(100vh-var(--altura-cabecera,0px)-3rem)] lg:overflow-y-auto overscroll-contain transition-[top] duration-300 motion-reduce:transition-none animate-fade-in mb-6 sm:mb-8"
                  style={{ top: "calc(var(--altura-cabecera, 0px) + 1rem)" }}
                >
                  <PalmDataPanel plant={plant} detail={detail} />
                </aside>
              )}
            </div>

            {/* Complete Your Order */}
            <div className="mb-6 sm:mb-8 animate-fade-in" style={{ animationDelay: '250ms' }}>
              <CompleteYourOrder />
            </div>

            {/* Related Plants */}
            <div className="mb-6 sm:mb-8 animate-fade-in" style={{ animationDelay: '300ms' }}>
              <RelatedPlants currentPlant={plant} />
            </div>

            {/* Reviews */}
            <div className="animate-fade-in" style={{ animationDelay: '350ms' }}>
              <PlantReviews plantId={plant.id} plantName={plant.name} />
            </div>

            {/* Recently Viewed */}
            <div className="animate-fade-in" style={{ animationDelay: '400ms' }}>
              <RecentlyViewed excludePlantId={plant.id} />
            </div>

            {/* La seccion "Compras recientes" se ha retirado: los datos que
                mostraba estaban inventados por `useRecentPurchases`, que
                generaba compras, ciudades y horas con un generador
                pseudoaleatorio. Presentar transacciones ficticias como reales
                es publicidad enganosa, y la tienda no tiene todavia ni un
                pedido real del que tirar. Si se recupera, tiene que leer de
                `orders`. */}
          </div>
          <div className="h-20 sm:hidden" />
        </div>

        {/* Sticky mobile CTA */}
        {plant.quantity > 0 && (
          <StickyMobileCTA
            plantId={plant.id}
            plantName={plant.name}
            price={plant.price || 0}
            maxQuantity={Number(plant.quantity)}
            image={plant.images?.[0]}
            containerSize={plant.containerSize}
          />
        )}

        <Footer />

        {showScrollTop && (
          <button
            onClick={scrollToTop}
            aria-label={t('navigation.backToTop', 'Volver arriba')}
            className="fixed bottom-20 right-4 sm:bottom-6 sm:right-6 z-40 bg-primary text-primary-foreground p-3 rounded-full shadow-lg hover:bg-primary/90 transition-all duration-300 animate-fade-in"
          >
            <ChevronUp className="h-5 w-5" />
          </button>
        )}
      </div>
    </TooltipProvider>
  );
};

export default PlantDetail;
