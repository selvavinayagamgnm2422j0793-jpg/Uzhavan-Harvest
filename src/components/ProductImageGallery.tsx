import React, { useEffect, useMemo, useState } from 'react';
import { ChevronLeft, ChevronRight, Expand, X, ZoomIn, ZoomOut } from 'lucide-react';
import { SmartImage } from './SmartImage';

interface ProductImageGalleryProps {
  productId: string;
  productName: string;
  primaryImage?: string;
  images?: string[];
  category?: string;
  subcategory?: string;
}

export const ProductImageGallery: React.FC<ProductImageGalleryProps> = ({
  productId,
  productName,
  primaryImage,
  images,
  category,
  subcategory,
}) => {
  const gallery = useMemo(() => {
    const raw = [primaryImage, ...(images || [])]
      .filter((u): u is string => typeof u === 'string' && u.trim().length > 0)
      .map((u) => u.trim());
    return Array.from(new Set(raw));
  }, [primaryImage, images]);

  const [activeIdx, setActiveIdx] = useState(0);
  const [zoomOrigin, setZoomOrigin] = useState<{ x: number; y: number } | null>(null);
  const [lightboxOpen, setLightboxOpen] = useState(false);
  const [lightboxZoomed, setLightboxZoomed] = useState(false);

  // Always reset gallery when switching to a different productId
  useEffect(() => {
    setActiveIdx(0);
    setZoomOrigin(null);
    setLightboxOpen(false);
    setLightboxZoomed(false);
  }, [productId]);

  useEffect(() => {
    if (activeIdx >= gallery.length && gallery.length > 0) {
      setActiveIdx(0);
    }
  }, [activeIdx, gallery.length]);

  useEffect(() => {
    if (!lightboxOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setLightboxOpen(false);
        setLightboxZoomed(false);
      } else if (e.key === 'ArrowRight' && gallery.length > 1) {
        setActiveIdx((i) => (i + 1) % gallery.length);
        setLightboxZoomed(false);
      } else if (e.key === 'ArrowLeft' && gallery.length > 1) {
        setActiveIdx((i) => (i - 1 + gallery.length) % gallery.length);
        setLightboxZoomed(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [lightboxOpen, gallery.length]);

  const currentImg = gallery[activeIdx] || '';

  return (
    <div className="space-y-3">
      {/* Main Product Image */}
      <div
        onMouseMove={(e) => {
          if (!currentImg) return;
          const rect = e.currentTarget.getBoundingClientRect();
          const x = ((e.clientX - rect.left) / rect.width) * 100;
          const y = ((e.clientY - rect.top) / rect.height) * 100;
          setZoomOrigin({ x, y });
        }}
        onMouseLeave={() => setZoomOrigin(null)}
        onClick={() => {
          if (currentImg) setLightboxOpen(true);
        }}
        role="button"
        tabIndex={0}
        onKeyDown={(e) => {
          if ((e.key === 'Enter' || e.key === ' ') && currentImg) {
            e.preventDefault();
            setLightboxOpen(true);
          }
        }}
        aria-label={currentImg ? `Preview ${productName} full screen` : productName}
        className="group relative aspect-[4/3] w-full rounded-xl overflow-hidden bg-[#F4F6F2] border border-[#E3E6DF] cursor-zoom-in"
      >
        <div
          key={`${productId}-${activeIdx}-${currentImg}`}
          className="w-full h-full transition-transform duration-200 ease-out"
          style={
            zoomOrigin && currentImg
              ? {
                  transform: 'scale(1.8)',
                  transformOrigin: `${zoomOrigin.x}% ${zoomOrigin.y}%`,
                }
              : undefined
          }
        >
          <SmartImage
            src={currentImg}
            alt={`${productName} photo ${activeIdx + 1}`}
            fallbackLabel={productName}
            productTitle={productName}
            category={category}
            subcategory={subcategory}
            strictOriginalOnly
            fit="contain"
            priority
          />
        </div>

        {currentImg && (
          <div className="pointer-events-none absolute bottom-2.5 right-2.5 flex items-center gap-1.5">
            <span className="inline-flex items-center gap-1 px-2 py-1 rounded-md bg-black/60 text-white text-[11px] font-medium">
              <Expand className="w-3 h-3" /> Zoom / Full screen
            </span>
          </div>
        )}

        {gallery.length > 1 && (
          <>
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                setActiveIdx((i) => (i - 1 + gallery.length) % gallery.length);
              }}
              aria-label="Previous image"
              className="absolute left-2 top-1/2 -translate-y-1/2 w-8 h-8 rounded-full bg-white/90 hover:bg-white border border-[#E3E6DF] text-[#18221B] flex items-center justify-center shadow-sm cursor-pointer"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                setActiveIdx((i) => (i + 1) % gallery.length);
              }}
              aria-label="Next image"
              className="absolute right-2 top-1/2 -translate-y-1/2 w-8 h-8 rounded-full bg-white/90 hover:bg-white border border-[#E3E6DF] text-[#18221B] flex items-center justify-center shadow-sm cursor-pointer"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
          </>
        )}
      </div>

      {/* Thumbnail Strip */}
      {gallery.length > 1 && (
        <div className="flex gap-2 overflow-x-auto pb-1">
          {gallery.map((url, idx) => (
            <button
              key={`${productId}-thumb-${idx}-${url}`}
              type="button"
              onClick={() => setActiveIdx(idx)}
              aria-label={`View image ${idx + 1} of ${gallery.length}`}
              className={`w-16 h-16 rounded-lg overflow-hidden shrink-0 border-2 bg-[#F4F6F2] transition-all cursor-pointer ${
                idx === activeIdx
                  ? 'border-[#1E5631] ring-2 ring-[#1E5631]/20 opacity-100'
                  : 'border-[#E3E6DF] opacity-75 hover:opacity-100 hover:border-[#1E5631]/50'
              }`}
            >
              <SmartImage
                src={url}
                alt={`${productName} thumbnail ${idx + 1}`}
                productTitle={productName}
                category={category}
                subcategory={subcategory}
                strictOriginalOnly
                fit="cover"
              />
            </button>
          ))}
        </div>
      )}

      {/* Full-Screen Lightbox Image Preview */}
      {lightboxOpen && currentImg && (
        <div
          className="fixed inset-0 z-[80] bg-black/92 flex flex-col items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-label={`${productName} image preview`}
          onClick={() => {
            setLightboxOpen(false);
            setLightboxZoomed(false);
          }}
        >
          <div
            className="w-full max-w-5xl flex items-center justify-between gap-4 pb-3 text-white"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="min-w-0">
              <p className="text-sm font-semibold truncate">{productName}</p>
              <p className="text-xs text-white/70 tabular-nums">
                Image {activeIdx + 1} of {gallery.length}
              </p>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => setLightboxZoomed((z) => !z)}
                aria-label={lightboxZoomed ? 'Zoom out' : 'Zoom in'}
                className="p-2 rounded-lg bg-white/10 hover:bg-white/20 text-white cursor-pointer"
              >
                {lightboxZoomed ? <ZoomOut className="w-4 h-4" /> : <ZoomIn className="w-4 h-4" />}
              </button>
              <button
                type="button"
                onClick={() => {
                  setLightboxOpen(false);
                  setLightboxZoomed(false);
                }}
                aria-label="Close full-screen preview"
                className="p-2 rounded-lg bg-white/10 hover:bg-white/20 text-white cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
          </div>

          <div
            className="relative w-full max-w-5xl h-[70vh] flex items-center justify-center overflow-auto"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="max-h-full max-w-full w-full h-full flex items-center justify-center rounded-lg overflow-hidden">
              <div
                onClick={() => setLightboxZoomed((z) => !z)}
                className={`max-h-full max-w-full h-full w-full flex items-center justify-center transition-transform duration-200 cursor-zoom-in ${
                  lightboxZoomed ? 'scale-150 cursor-zoom-out' : 'scale-100'
                }`}
              >
                <SmartImage
                  src={currentImg}
                  alt={`${productName} full preview ${activeIdx + 1}`}
                  fallbackLabel={productName}
                  productTitle={productName}
                  category={category}
                  subcategory={subcategory}
                  strictOriginalOnly
                  fit="contain"
                  priority
                  className="bg-transparent"
                />
              </div>
            </div>

            {gallery.length > 1 && (
              <>
                <button
                  type="button"
                  onClick={() => {
                    setActiveIdx((i) => (i - 1 + gallery.length) % gallery.length);
                    setLightboxZoomed(false);
                  }}
                  aria-label="Previous preview image"
                  className="fixed left-4 top-1/2 -translate-y-1/2 w-10 h-10 rounded-full bg-white/15 hover:bg-white/30 text-white flex items-center justify-center cursor-pointer"
                >
                  <ChevronLeft className="w-6 h-6" />
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setActiveIdx((i) => (i + 1) % gallery.length);
                    setLightboxZoomed(false);
                  }}
                  aria-label="Next preview image"
                  className="fixed right-4 top-1/2 -translate-y-1/2 w-10 h-10 rounded-full bg-white/15 hover:bg-white/30 text-white flex items-center justify-center cursor-pointer"
                >
                  <ChevronRight className="w-6 h-6" />
                </button>
              </>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
