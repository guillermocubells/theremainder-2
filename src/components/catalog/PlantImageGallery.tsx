import { useState, useRef, useCallback } from "react";
import { useTranslation } from "react-i18next";
import { Search, X, ChevronLeft, ChevronRight } from "lucide-react";
import { Dialog, DialogContent, DialogTitle } from "@/components/ui/dialog";
import { OptimizedImage } from "@/components/ui/optimized-image";
import { VisuallyHidden } from "@radix-ui/react-visually-hidden";
import { cn } from "@/lib/utils";
import { getDisplayImages, getMainImage } from "@/utils/plantImageUtils";

interface PlantImageGalleryProps {
  images?: string[];
  productImages?: string[];
  primaryImage?: string | null;
  plantName: string;
}

const PlantImageGallery = ({ images, productImages, primaryImage, plantName }: PlantImageGalleryProps) => {
  const { t } = useTranslation();
  // Sin dedupe la misma foto sale dos veces en las miniaturas (geonoma-undata
  // tenia 5 entradas repetidas), y ademas la clave por URL de mas abajo se
  // repetiria, que en React es un error de verdad y no un aviso cosmetico.
  const todas = [...new Set(getDisplayImages(images, productImages))];
  const mainImg = getMainImage(images, productImages, primaryImage);

  /**
   * Fotos que el navegador no ha podido pintar.
   *
   * La galería enseña solo 4, así que una foto muerta no deja un hueco: deja un
   * hueco Y TAPA una foto buena que habría entrado en su sitio. El placeholder
   * de `OptimizedImage` empeora el engaño, porque el visitante cuenta una
   * miniatura más y el contador del visor dice "2 / 4" cuando hay 3.
   *
   * Esto es el guardarraíl, no la solución: las URL rotas se quitan de la base
   * (ver `scripts/imagenes/`). Pero las que apuntan a sitios ajenos se mueren
   * cuando les da la gana al otro servidor, sin que nadie toque nada aquí, así
   * que la ficha tiene que aguantarlo sola.
   */
  const [rotas, setRotas] = useState<Set<string>>(new Set());
  const marcarRota = useCallback((src: string) => {
    setRotas((previas) => (previas.has(src) ? previas : new Set(previas).add(src)));
  }, []);

  const galleryImages = todas.filter((u) => !rotas.has(u));
  const initialIndex = mainImg ? Math.max(0, galleryImages.indexOf(mainImg)) : 0;
  const [selectedIndex, setSelectedIndex] = useState(initialIndex);
  const [lightboxOpen, setLightboxOpen] = useState(false);

  // Touch/swipe handling for lightbox
  const touchStartX = useRef<number | null>(null);
  const touchStartY = useRef<number | null>(null);

  // Se recorta DESPUES de descartar las rotas: así la siguiente foto buena
  // ocupa el sitio que dejó la muerta en vez de quedarse fuera de las 4.
  const displayImages = galleryImages.slice(0, 4);

  // Si la seleccionada era la que se ha caído, el índice apunta fuera de la
  // lista y el visor se queda en blanco. Se recoloca al vuelo.
  const indiceSeguro = Math.min(selectedIndex, Math.max(0, displayImages.length - 1));

  const navigateLightbox = useCallback((direction: 'prev' | 'next') => {
    if (displayImages.length === 0) return;
    if (direction === 'prev') {
      setSelectedIndex((prev) => (prev === 0 ? displayImages.length - 1 : prev - 1));
    } else {
      setSelectedIndex((prev) => (prev === displayImages.length - 1 ? 0 : prev + 1));
    }
  }, [displayImages.length]);

  const handleTouchStart = useCallback((e: React.TouchEvent) => {
    touchStartX.current = e.touches[0].clientX;
    touchStartY.current = e.touches[0].clientY;
  }, []);

  const handleTouchEnd = useCallback((e: React.TouchEvent) => {
    if (touchStartX.current === null || displayImages.length <= 1) {
      touchStartX.current = null;
      touchStartY.current = null;
      return;
    }

    const touchEndX = e.changedTouches[0].clientX;
    const touchEndY = e.changedTouches[0].clientY;
    const diffX = touchStartX.current - touchEndX;
    const diffY = Math.abs((touchStartY.current || 0) - touchEndY);
    const swipeThreshold = 50;

    if (Math.abs(diffX) > swipeThreshold && Math.abs(diffX) > diffY) {
      if (diffX > 0) {
        navigateLightbox('next');
      } else {
        navigateLightbox('prev');
      }
    }

    touchStartX.current = null;
    touchStartY.current = null;
  }, [displayImages.length, navigateLightbox]);

  if (galleryImages.length === 0) {
    return (
      <div className="h-full flex items-center justify-center min-h-[300px]">
        <div className="text-center text-muted-foreground">
          <div className="w-16 h-16 mx-auto mb-2 bg-muted rounded-lg flex items-center justify-center">
            <Search className="w-8 h-8" />
          </div>
          <p className="text-sm">{t('lightbox.noImages', 'Sin imágenes')}</p>
        </div>
      </div>
    );
  }

  const openLightbox = () => {
    setLightboxOpen(true);
  };

  return (
    <>
      <div className="h-full flex flex-col w-full">
        {/* Main Image - fixed aspect ratio to prevent layout shifts */}
        <div className="relative mb-3">
          <div 
            className="relative w-full overflow-hidden rounded-xl cursor-pointer group shadow-lg bg-muted aspect-square"
            onClick={openLightbox}
          >
            {/* `key` por URL y no por posicion: al caerse una foto la lista
                se desplaza, y sin esto React reutiliza el componente anterior
                con su `hasError` ya puesto, asi que la foto NUEVA aparece un
                instante como placeholder aunque este perfectamente bien. */}
            <OptimizedImage
              key={displayImages[indiceSeguro]}
              src={displayImages[indiceSeguro]}
              alt={`${plantName} - imagen ${indiceSeguro + 1}`}
              className="absolute inset-0 w-full h-full object-cover transition-transform duration-500 group-hover:scale-105"
              wrapperClassName="absolute inset-0 w-full h-full"
              loading="eager"
              onLoadError={marcarRota}
            />
            {/* Zoom button */}
            <button 
              className="absolute bottom-3 right-3 bg-primary hover:bg-primary/90 text-primary-foreground p-2.5 rounded-full shadow-lg transition-all duration-200 hover:scale-110"
              onClick={(e) => {
                e.stopPropagation();
                openLightbox();
              }}
            >
              <Search className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Thumbnails - fixed height at the bottom */}
        {displayImages.length > 1 && (
          <div className="flex-shrink-0 flex gap-2 sm:gap-3 overflow-x-auto pb-1 scrollbar-hide">
            {displayImages.map((image, index) => (
              <button
                key={image}
                onClick={() => setSelectedIndex(index)}
                className={cn(
                  "flex-shrink-0 w-16 h-16 sm:w-20 sm:h-20 rounded-lg overflow-hidden border-2 transition-all duration-200",
                  indiceSeguro === index
                    ? "border-primary ring-2 ring-primary/30"
                    : "border-border hover:border-primary/50"
                )}
              >
              <OptimizedImage
                  key={image}
                  src={image}
                  alt={`${plantName} - miniatura ${index + 1}`}
                  className="w-full h-full object-cover"
                  loading="lazy"
                  responsiveHint="thumb"
                  onLoadError={marcarRota}
                />
              </button>
            ))}
          </div>
        )}
      </div>

      {/* Lightbox Modal - Same structure as PlantPhotoCarousel */}
      <Dialog open={lightboxOpen} onOpenChange={setLightboxOpen}>
        <DialogContent 
          className="max-w-4xl w-[95vw] p-0 bg-black/95 border-none gap-0"
        >
          <VisuallyHidden>
            <DialogTitle>{plantName} - {t('lightbox.enlargedImage', 'Imagen ampliada')}</DialogTitle>
          </VisuallyHidden>
          
          <div className="relative">
            {/* Close button */}
            <button
              onClick={() => setLightboxOpen(false)}
              className="absolute top-2 right-2 z-50 flex items-center gap-2 bg-white/90 hover:bg-white text-foreground px-3 py-1.5 rounded-full shadow-lg transition-all duration-200 hover:scale-105"
            >
              <X className="h-4 w-4" />
              <span className="text-sm font-medium">{t('common.close', 'Cerrar')}</span>
            </button>

            {/* Image container with swipe support */}
            <div 
              className="p-2 relative"
              onTouchStart={handleTouchStart}
              onTouchEnd={handleTouchEnd}
            >
              {/* Navigation arrows - hidden on mobile, visible on desktop */}
              {displayImages.length > 1 && (
                <>
                  <button
                    onClick={() => navigateLightbox('prev')}
                    className="hidden sm:flex absolute left-3 top-1/2 -translate-y-1/2 z-10 p-2 rounded-full bg-white/20 hover:bg-white/40 transition-all duration-200 hover:scale-110"
                  >
                    <ChevronLeft className="h-6 w-6 text-white" />
                  </button>
                  <button
                    onClick={() => navigateLightbox('next')}
                    className="hidden sm:flex absolute right-3 top-1/2 -translate-y-1/2 z-10 p-2 rounded-full bg-white/20 hover:bg-white/40 transition-all duration-200 hover:scale-110"
                  >
                    <ChevronRight className="h-6 w-6 text-white" />
                  </button>
                </>
              )}

              <OptimizedImage
                key={displayImages[indiceSeguro]}
                src={displayImages[indiceSeguro]}
                alt={`${plantName} - imagen ${indiceSeguro + 1}`}
                className="w-full h-auto max-h-[80vh] object-contain rounded-lg select-none"
                draggable={false}
                placeholder={false}
                loading="eager"
                onLoadError={marcarRota}
              />
              
              {/* Image counter */}
              {displayImages.length > 1 && (
                <div className="absolute bottom-4 left-1/2 -translate-x-1/2 px-4 py-1.5 rounded-full bg-black/60 text-white text-sm font-medium">
                  {indiceSeguro + 1} / {displayImages.length}
                </div>
              )}
            </div>

            {/* Hint text for mobile */}
            <p className="text-center text-white/60 text-xs pb-3 sm:hidden">
              {t('lightbox.swipeHint', 'Desliza para navegar')}
            </p>
          </div>
        </DialogContent>
      </Dialog>
    </>
  );
};

export default PlantImageGallery;
