import React, { useEffect, useMemo, useState } from 'react';
import { ImageOff, Sprout } from 'lucide-react';
import {
  isUsableImageUrl,
  resolveProductImageChain,
} from '../utils/productImageFallbacks';

interface SmartImageProps {
  src?: string | null;
  alt: string;
  className?: string;
  fallbackLabel?: string;
  fallbackSrc?: string;
  category?: string;
  subcategory?: string;
  productTitle?: string;
  fit?: 'cover' | 'contain';
  priority?: boolean;
  /**
   * When true, never substitute an unrelated category/stock photo if the
   * product's own stored image URL is missing or fails to load. Shows a clean
   * neutral placeholder bearing the product's own label instead.
   */
  strictOriginalOnly?: boolean;
}

export const SmartImage: React.FC<SmartImageProps> = ({
  src,
  alt,
  className = '',
  fallbackLabel,
  fallbackSrc,
  category,
  subcategory,
  productTitle,
  fit = 'cover',
  priority = false,
  strictOriginalOnly = false,
}) => {
  const candidates = useMemo(() => {
    if (strictOriginalOnly) {
      const list: string[] = [];
      if (isUsableImageUrl(src)) list.push(src!.trim());
      if (isUsableImageUrl(fallbackSrc)) list.push(fallbackSrc!.trim());
      return Array.from(new Set(list));
    }
    return resolveProductImageChain({
      src,
      fallbackSrc,
      category,
      subcategory,
      title: productTitle || fallbackLabel || alt,
    });
  }, [src, fallbackSrc, category, subcategory, productTitle, fallbackLabel, alt, strictOriginalOnly]);

  const candidatesKey = candidates.join('|');
  const [attemptIdx, setAttemptIdx] = useState(0);
  const [loaded, setLoaded] = useState(false);

  useEffect(() => {
    setAttemptIdx(0);
    setLoaded(false);
  }, [candidatesKey]);

  const activeSrc = candidates[attemptIdx];
  const exhausted = attemptIdx >= candidates.length || !activeSrc;

  if (exhausted) {
    return (
      <div
        className={`w-full h-full flex flex-col items-center justify-center bg-[#F1F4EE] text-[#56635A] px-3 text-center ${className}`}
        role="img"
        aria-label={alt}
      >
        {strictOriginalOnly ? (
          <ImageOff className="w-6 h-6 text-[#86928A] mb-1.5 shrink-0" strokeWidth={1.6} />
        ) : (
          <Sprout className="w-7 h-7 text-[#1E5631]/45 mb-1.5 shrink-0" strokeWidth={1.5} />
        )}
        <span className="text-[11px] font-medium line-clamp-2 max-w-full text-[#3D4B41]">
          {fallbackLabel || productTitle || alt}
        </span>
        {strictOriginalOnly && (
          <span className="text-[10px] text-[#86928A] mt-0.5">
            Photo unavailable
          </span>
        )}
      </div>
    );
  }

  return (
    <div className="relative w-full h-full overflow-hidden bg-[#F4F6F2]">
      {!loaded && (
        <div
          aria-hidden="true"
          className="absolute inset-0 bg-[#EAECE6] animate-pulse"
        />
      )}
      <img
        src={activeSrc}
        alt={alt}
        loading={priority ? 'eager' : 'lazy'}
        decoding="async"
        referrerPolicy="no-referrer"
        data-smart-image="true"
        data-category={category || ''}
        data-subcategory={subcategory || ''}
        data-fallback-title={productTitle || fallbackLabel || alt}
        onLoad={() => setLoaded(true)}
        onError={() => {
          setLoaded(false);
          setAttemptIdx((prev) => prev + 1);
        }}
        className={`w-full h-full transition-opacity duration-300 ${
          fit === 'contain' ? 'object-contain' : 'object-cover'
        } ${loaded ? 'opacity-100' : 'opacity-0'} ${className}`}
      />
    </div>
  );
};
