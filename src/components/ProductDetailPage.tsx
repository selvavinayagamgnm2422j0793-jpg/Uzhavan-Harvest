import React, { Suspense, lazy, useEffect, useMemo, useState } from 'react';
import { doc, getDoc } from 'firebase/firestore';
import {
  AlertCircle,
  ArrowLeft,
  Box,
  ChevronRight,
  Heart,
  Image as ImageIcon,
  MapPin,
  Minus,
  Plus,
  RefreshCw,
  ShoppingCart,
  Star,
  Store,
  Tag,
  Truck,
  Zap,
} from 'lucide-react';
import type { Coupon, MarketPriceRecord, PlatformSettings, Product, Review } from '../types';
import { calculateDistanceKm, formatPublicLocation, isValidPinCode } from '../data/indiaLocations';
import {
  computePriceComparison,
  formatMarketDate,
  resolveMarketPriceForItem,
} from '../utils/marketPricing';
import { calculateOrderDelivery, getEffectiveDeliveryRates } from '../utils/deliveryPricing';
import { normalizeFirestoreProduct } from '../utils/productNormalizer';
import { db } from '../firebase';
import { SmartImage } from './SmartImage';
import { ProductImageGallery } from './ProductImageGallery';
import { fetchProductReviews, submitProductReview } from '../services/firestoreService';
import { isApprovedActiveInStockProduct } from './MarketplaceProductCard';

const ProductShowcase3D = lazy(() => import('./three/ProductShowcase3D'));

interface ProductDetailPageProps {
  productId: string;
  initialProduct?: Product | null;
  allProducts: Product[];
  categoryNameBySlug?: Map<string, string>;
  marketPrices?: MarketPriceRecord[];
  settings?: PlatformSettings;
  activeCoupon?: Coupon | null;
  onBack: () => void;
  onSelectCategory?: (categorySlug: string) => void;
  onSelectProduct: (product: Product) => void;
  onAddToCart: (product: Product, qty: number) => void;
  onBuyNow: (product: Product, qty: number) => void;
  isWishlisted: boolean;
  onToggleWishlist: (productId: string) => void;
  currentUserId?: string;
  currentUserName?: string;
  customerCoords?: { lat: number; lng: number } | null;
  onRequireSignIn: () => void;
}

export const ProductDetailPage: React.FC<ProductDetailPageProps> = ({
  productId,
  initialProduct = null,
  allProducts,
  categoryNameBySlug,
  marketPrices = [],
  settings,
  activeCoupon = null,
  onBack,
  onSelectCategory,
  onSelectProduct,
  onAddToCart,
  onBuyNow,
  isWishlisted,
  onToggleWishlist,
  currentUserId,
  currentUserName,
  customerCoords,
  onRequireSignIn,
}) => {
  const [product, setProduct] = useState<Product | null>(
    initialProduct && initialProduct.id === productId ? initialProduct : null
  );
  const [loading, setLoading] = useState(
    !(initialProduct && initialProduct.id === productId)
  );
  const [fetchError, setFetchError] = useState('');
  const [notFound, setNotFound] = useState(false);
  const [retryCount, setRetryCount] = useState(0);

  const [qty, setQty] = useState(1);
  const [reviews, setReviews] = useState<Review[]>([]);
  const [loadingReviews, setLoadingReviews] = useState(false);
  const [rating, setRating] = useState(5);
  const [comment, setComment] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [reviewError, setReviewError] = useState('');
  const [mediaMode, setMediaMode] = useState<'photo' | '3d'>('photo');
  const [checkPin, setCheckPin] = useState('');

  useEffect(() => {
    window.scrollTo({ top: 0, behavior: 'instant' as ScrollBehavior });
  }, [productId]);

  useEffect(() => {
    if (!productId) {
      setProduct(null);
      setLoading(false);
      setNotFound(true);
      return;
    }

    let cancelled = false;
    const matchedInitial =
      initialProduct && initialProduct.id === productId ? initialProduct : null;

    if (matchedInitial) {
      setProduct(matchedInitial);
      setQty(matchedInitial.minOrderQty || 1);
      setLoading(false);
    } else {
      setProduct(null);
      setLoading(true);
    }

    setFetchError('');
    setNotFound(false);
    setMediaMode('photo');
    setReviewError('');

    getDoc(doc(db, 'products', productId))
      .then((snap) => {
        if (cancelled) return;
        if (!snap.exists()) {
          setProduct(null);
          setNotFound(true);
          return;
        }
        const normalized = normalizeFirestoreProduct(
          snap.id,
          snap.data() as Record<string, unknown>
        );
        setProduct(normalized);
        setQty((prev) => {
          const min = normalized.minOrderQty || 1;
          const max = Math.max(min, normalized.stockQty || min);
          return matchedInitial ? Math.min(Math.max(prev, min), max) : min;
        });
      })
      .catch((err) => {
        if (cancelled) return;
        // Only show blocking error if we don't already have the product in memory
        if (!matchedInitial) {
          setFetchError(
            err instanceof Error
              ? err.message
              : 'Unable to load product details right now. Please check your connection and retry.'
          );
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    setLoadingReviews(true);
    fetchProductReviews(productId)
      .then((rows) => {
        if (!cancelled) setReviews(rows as Review[]);
      })
      .catch(() => {
        if (!cancelled) setReviews([]);
      })
      .finally(() => {
        if (!cancelled) setLoadingReviews(false);
      });

    return () => {
      cancelled = true;
    };
  }, [productId, retryCount]);

  const comparableOffers = useMemo(() => {
    if (!product) return [];
    const subKey = (product.subcategory || '').trim().toLowerCase();
    return allProducts
      .filter((candidate) => {
        if (candidate.id === product.id) return false;
        if (!isApprovedActiveInStockProduct(candidate)) return false;
        if (subKey && candidate.subcategory) {
          return candidate.subcategory.trim().toLowerCase() === subKey;
        }
        return (
          candidate.categorySlug === product.categorySlug &&
          candidate.title.trim().toLowerCase() === product.title.trim().toLowerCase()
        );
      })
      .sort((a, b) => a.pricePerUnit - b.pricePerUnit);
  }, [allProducts, product]);

  const relatedProducts = useMemo(() => {
    if (!product) return [];
    return allProducts
      .filter(
        (p) =>
          p.id !== product.id &&
          p.categorySlug === product.categorySlug &&
          isApprovedActiveInStockProduct(p)
      )
      .slice(0, 5);
  }, [allProducts, product]);

  if (loading) {
    return (
      <div className="max-w-[1280px] mx-auto px-4 sm:px-6 py-6 sm:py-8 space-y-6 animate-pulse">
        <div className="h-5 w-48 bg-[#EAECE6] rounded" />
        <div className="bg-white border border-[#E3E6DF] rounded-xl p-6 sm:p-8 grid grid-cols-1 lg:grid-cols-2 gap-8">
          <div className="aspect-[4/3] w-full bg-[#EAECE6] rounded-xl" />
          <div className="space-y-4">
            <div className="h-4 w-36 bg-[#EAECE6] rounded" />
            <div className="h-8 w-3/4 bg-[#EAECE6] rounded" />
            <div className="h-9 w-40 bg-[#EAECE6] rounded" />
            <div className="h-20 w-full bg-[#EAECE6] rounded-lg" />
            <div className="h-12 w-full bg-[#EAECE6] rounded-lg" />
            <div className="h-12 w-full bg-[#EAECE6] rounded-lg" />
          </div>
        </div>
      </div>
    );
  }

  if (fetchError) {
    return (
      <div className="max-w-[760px] mx-auto px-4 sm:px-6 py-16">
        <div className="bg-white border border-[#FECDCA] rounded-xl p-8 text-center space-y-4">
          <AlertCircle className="w-10 h-10 text-[#B42318] mx-auto" />
          <div className="space-y-1">
            <h1 className="font-display text-2xl font-semibold text-[#18221B]">
              Unable to load product details
            </h1>
            <p className="text-sm text-[#56635A]">{fetchError}</p>
          </div>
          <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
            <button
              type="button"
              onClick={() => setRetryCount((c) => c + 1)}
              className="inline-flex items-center gap-1.5 px-5 py-2.5 bg-[#1E5631] hover:bg-[#164225] text-white text-sm font-semibold rounded-lg cursor-pointer"
            >
              <RefreshCw className="w-4 h-4" /> Retry
            </button>
            <button
              type="button"
              onClick={onBack}
              className="inline-flex items-center gap-1.5 px-5 py-2.5 bg-white border border-[#E3E6DF] hover:border-[#1E5631] text-[#18221B] text-sm font-medium rounded-lg cursor-pointer"
            >
              <ArrowLeft className="w-4 h-4" /> Back to Marketplace
            </button>
          </div>
        </div>
      </div>
    );
  }

  if (notFound || !product) {
    return (
      <div className="max-w-[760px] mx-auto px-4 sm:px-6 py-16">
        <div className="bg-white border border-[#E3E6DF] rounded-xl p-8 text-center space-y-4">
          <h1 className="font-display text-2xl font-semibold text-[#18221B]">
            Product not found or unavailable
          </h1>
          <p className="text-sm text-[#56635A]">
            This listing may have been removed, suspended, or is still awaiting Admin approval.
          </p>
          <button
            type="button"
            onClick={onBack}
            className="inline-flex items-center gap-1.5 px-5 py-2.5 bg-[#1E5631] hover:bg-[#164225] text-white text-sm font-semibold rounded-lg cursor-pointer"
          >
            <ArrowLeft className="w-4 h-4" /> Browse All Approved Products
          </button>
        </div>
      </div>
    );
  }

  const categoryLabel =
    categoryNameBySlug?.get(product.categorySlug) ||
    product.categorySlug.replace(/[-_]/g, ' ');
  const isOutOfStock =
    product.stockQty <= 0 ||
    product.status === 'out_of_stock' ||
    product.isActive === false;
  const isLowStock =
    !isOutOfStock && product.stockQty <= product.lowStockThreshold;
  const lowestPriceAmongAll = Math.min(
    product.pricePerUnit,
    ...comparableOffers.map((o) => o.pricePerUnit)
  );

  const publicOrigin =
    formatPublicLocation({
      village: product.village,
      taluk: product.taluk,
      district: product.district,
      state: product.state,
    }) ||
    product.farmLocation ||
    product.location;

  const distanceKm =
    customerCoords &&
    typeof product.latitude === 'number' &&
    typeof product.longitude === 'number'
      ? calculateDistanceKm(
          customerCoords.lat,
          customerCoords.lng,
          product.latitude,
          product.longitude
        )
      : null;

  const resolvedMarket = resolveMarketPriceForItem({
    title: product.title,
    subcategory: product.subcategory,
    categorySlug: product.categorySlug,
    unit: product.unit,
    marketPrices,
    embeddedPrice: product.marketPrice,
    embeddedSource: product.marketPriceSource,
    embeddedUpdatedAt: product.marketPriceUpdatedAt,
  });
  const priceCompare = computePriceComparison(product.pricePerUnit, resolvedMarket);
  const marketDiscountPercent =
    priceCompare && priceCompare.status === 'saving' && priceCompare.marketPrice > 0
      ? Math.max(1, Math.round((priceCompare.diff / priceCompare.marketPrice) * 100))
      : 0;

  const cleanCheckPin = checkPin.trim();
  const pinChecked = isValidPinCode(cleanCheckPin) && cleanCheckPin.length === 6;
  const deliveryRates = settings ? getEffectiveDeliveryRates(settings) : null;
  const lineTotal = Math.round(product.pricePerUnit * qty * 100) / 100;
  const deliveryEstimate = settings
    ? calculateOrderDelivery({
        items: [{ product, quantity: qty }],
        pinCode: cleanCheckPin,
        customerCoords,
        settings,
      })
    : null;
  const pinDeliverable = deliveryEstimate
    ? deliveryEstimate.deliverable
    : (() => {
        if (!pinChecked) return null;
        if (product.deliveryAvailable === false) return false;
        if (!product.serviceablePinCodes || product.serviceablePinCodes.length === 0)
          return true;
        return (
          product.serviceablePinCodes.includes(cleanCheckPin) ||
          product.pinCode === cleanCheckPin
        );
      })();

  const baseDeliverySummary = (() => {
    if (product.deliveryAvailable === false) return 'Farm pickup only';
    if (!deliveryRates) return 'Calculated at checkout';
    if (
      deliveryRates.freeDeliveryThreshold > 0 &&
      lineTotal >= deliveryRates.freeDeliveryThreshold
    ) {
      return `FREE delivery on this order (above ₹${deliveryRates.freeDeliveryThreshold.toLocaleString('en-IN')})`;
    }
    const localBase = Math.round(deliveryRates.localFee || settings?.deliveryFee || 0);
    return localBase > 0
      ? `Starting from ₹${localBase} (Free above ₹${deliveryRates.freeDeliveryThreshold.toLocaleString('en-IN')})`
      : 'FREE delivery';
  })();

  const handleReviewSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!currentUserId) {
      onRequireSignIn();
      return;
    }
    if (comment.trim().length < 3) {
      setReviewError('Please write a brief review before submitting.');
      return;
    }
    setSubmitting(true);
    setReviewError('');
    try {
      await submitProductReview({
        product,
        customerId: currentUserId,
        customerName: currentUserName || 'Verified Buyer',
        rating,
        comment,
      });
      setReviews((prev) => [
        {
          id: `temp-${Date.now()}`,
          productId: product.id,
          customerId: currentUserId,
          customerName: currentUserName || 'Verified Buyer',
          rating,
          comment: comment.trim(),
        },
        ...prev,
      ]);
      setComment('');
      setRating(5);
    } catch (err) {
      setReviewError(err instanceof Error ? err.message : 'Unable to save review.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="max-w-[1280px] mx-auto px-4 sm:px-6 py-5 sm:py-8 space-y-6">
      {/* Top Breadcrumb & Back */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-1.5 text-xs text-[#56635A]">
          <button
            type="button"
            onClick={onBack}
            className="inline-flex items-center gap-1 font-medium text-[#1E5631] hover:underline cursor-pointer"
          >
            <ArrowLeft className="w-3.5 h-3.5" /> Back to Marketplace
          </button>
          <ChevronRight className="w-3.5 h-3.5 text-[#9AA59D]" />
          <button
            type="button"
            onClick={() => onSelectCategory?.(product.categorySlug)}
            className="capitalize hover:text-[#1E5631] cursor-pointer"
          >
            {categoryLabel}
          </button>
          <ChevronRight className="w-3.5 h-3.5 text-[#9AA59D]" />
          <span className="text-[#18221B] font-medium truncate max-w-[240px] sm:max-w-md">
            {product.title}
          </span>
        </div>
        <span className="font-mono text-[11px] text-[#6B776F]">
          ID: {product.id}
        </span>
      </div>

      {/* Main Product Panel */}
      <div className="bg-white border border-[#E3E6DF] rounded-2xl overflow-hidden shadow-xs">
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 sm:gap-10 p-4 sm:p-8 items-start">
          {/* Left: Media Gallery / 3D Showcase */}
          <div className="space-y-3">
            <div className="flex items-center justify-between gap-2">
              <div className="inline-flex p-1 bg-[#F1F3EE] rounded-lg text-xs font-medium gap-1">
                <button
                  type="button"
                  onClick={() => setMediaMode('photo')}
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md cursor-pointer transition-colors ${
                    mediaMode === 'photo'
                      ? 'bg-white text-[#18221B] shadow-sm'
                      : 'text-[#56635A] hover:text-[#18221B]'
                  }`}
                >
                  <ImageIcon className="w-3.5 h-3.5" /> Photos
                </button>
                <button
                  type="button"
                  onClick={() => setMediaMode('3d')}
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md cursor-pointer transition-colors ${
                    mediaMode === '3d'
                      ? 'bg-white text-[#18221B] shadow-sm'
                      : 'text-[#56635A] hover:text-[#18221B]'
                  }`}
                >
                  <Box className="w-3.5 h-3.5" /> 3D View
                </button>
              </div>
              {product.organic && (
                <span className="px-2.5 py-1 rounded-md bg-[#EAF2EC] text-[#1E5631] text-[11px] font-semibold">
                  Organic
                </span>
              )}
            </div>

            {mediaMode === '3d' ? (
              <div className="rounded-xl overflow-hidden bg-[#F1F3EE] h-[340px] md:h-[400px] border border-[#E3E6DF]">
                <Suspense
                  fallback={
                    <div className="w-full h-full flex items-center justify-center text-xs text-[#56635A]">
                      Loading 3D showcase...
                    </div>
                  }
                >
                  <ProductShowcase3D
                    categorySlug={product.categorySlug}
                    label={product.title}
                  />
                </Suspense>
              </div>
            ) : (
              <ProductImageGallery
                productId={product.id}
                productName={product.title}
                primaryImage={product.imageUrl}
                images={product.images}
                category={product.categorySlug}
                subcategory={product.subcategory}
              />
            )}
          </div>

          {/* Right: Core Info, Pricing, Delivery & Actions */}
          <div className="space-y-5">
            <div className="space-y-1.5">
              <div className="flex flex-wrap items-center gap-2 text-xs text-[#56635A]">
                <span className="capitalize font-medium text-[#1E5631]">{categoryLabel}</span>
                {product.subcategory && (
                  <>
                    <span aria-hidden="true">·</span>
                    <span>{product.subcategory}</span>
                  </>
                )}
              </div>
              <h1 className="font-display text-2xl sm:text-3xl font-bold text-[#18221B] leading-tight">
                {product.title}
              </h1>
              <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-[#56635A] pt-1">
                <span className="inline-flex items-center gap-1 font-medium text-[#18221B]">
                  <Store className="w-3.5 h-3.5 text-[#1E5631]" />
                  {product.farmName} ({product.farmerName})
                </span>
                <span aria-hidden="true">·</span>
                <span className="inline-flex items-center gap-1">
                  <Star className="w-3.5 h-3.5 fill-[#B4690E] text-[#B4690E]" />
                  <span className="font-mono font-semibold text-[#18221B] tabular-nums">
                    {product.rating.toFixed(1)}
                  </span>
                  <span>({product.reviewCount} reviews)</span>
                </span>
              </div>
            </div>

            {/* Pricing Block */}
            <div className="rounded-xl bg-[#F8F8F5] border border-[#E3E6DF] p-4 space-y-2.5">
              <div className="flex flex-wrap items-baseline gap-2.5">
                <span className="font-mono text-3xl font-bold text-[#18221B] tabular-nums">
                  ₹{product.pricePerUnit.toLocaleString('en-IN')}
                </span>
                <span className="text-sm text-[#56635A]">
                  per {product.unit} · Farmer Selling Price
                </span>
                {marketDiscountPercent > 0 && (
                  <span className="px-2 py-0.5 rounded bg-[#1E5631] text-white text-[11px] font-bold">
                    {marketDiscountPercent}% OFF
                  </span>
                )}
              </div>

              {priceCompare && (
                <div className="pt-2 border-t border-[#E3E6DF] text-xs space-y-1">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-[#56635A]">
                      Market Price:{' '}
                      <span
                        className={`font-mono font-medium text-[#18221B] ${
                          priceCompare.status === 'saving' ? 'line-through' : ''
                        }`}
                      >
                        ₹{priceCompare.marketPrice.toLocaleString('en-IN')}/{product.unit}
                      </span>
                    </span>
                    {priceCompare.status === 'saving' ? (
                      <span className="font-semibold text-[#1E5631] tabular-nums">
                        You Save ₹{priceCompare.diff.toLocaleString('en-IN')}/{product.unit}
                      </span>
                    ) : priceCompare.status === 'above' ? (
                      <span className="font-semibold text-[#B4690E] tabular-nums">
                        +₹{Math.abs(priceCompare.diff).toLocaleString('en-IN')}/{product.unit} vs market ref
                      </span>
                    ) : (
                      <span className="font-medium text-[#56635A]">At market reference</span>
                    )}
                  </div>
                  <p className="text-[11px] text-[#6B776F]">
                    Source: {priceCompare.source}
                    {priceCompare.marketName ? ` · ${priceCompare.marketName}` : ''}
                    {priceCompare.updatedDate
                      ? ` · Updated ${formatMarketDate(priceCompare.updatedDate)}`
                      : ''}
                  </p>
                </div>
              )}

              {activeCoupon && (
                <p className="inline-flex items-center gap-1.5 text-xs font-medium text-[#1E5631] bg-[#EAF2EC] border border-[#C6DBC9] px-2.5 py-1 rounded-md">
                  <Tag className="w-3.5 h-3.5 shrink-0" />
                  Use code <strong>{activeCoupon.code}</strong> for {activeCoupon.discountPercent}% off
                  {activeCoupon.minOrder > 0
                    ? ` (min order ₹${activeCoupon.minOrder.toLocaleString('en-IN')})`
                    : ''}
                </p>
              )}
            </div>

            {/* Availability & Freshness */}
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5 text-xs text-[#56635A]">
              <span
                className={
                  isOutOfStock
                    ? 'text-[#B42318] font-semibold'
                    : isLowStock
                    ? 'text-[#B4690E] font-semibold'
                    : 'text-[#1E5631] font-semibold'
                }
              >
                {isOutOfStock
                  ? 'Out of stock'
                  : isLowStock
                  ? `Low stock · ${product.stockQty} ${product.stockUnit || product.unit} left`
                  : `In stock · ${product.stockQty} ${product.stockUnit || product.unit} available`}
              </span>
              <span aria-hidden="true">·</span>
              <span>Min order: {product.minOrderQty} {product.unit}</span>
              {product.quality && (
                <>
                  <span aria-hidden="true">·</span>
                  <span>Quality: {product.quality}</span>
                </>
              )}
              {product.harvestDate && (
                <>
                  <span aria-hidden="true">·</span>
                  <span>Harvested: {product.harvestDate}</span>
                </>
              )}
              {product.expiryDate && (
                <>
                  <span aria-hidden="true">·</span>
                  <span>Best before: {product.expiryDate}</span>
                </>
              )}
            </div>

            {/* Description */}
            <div className="space-y-1">
              <h2 className="text-xs font-semibold uppercase tracking-wide text-[#56635A]">
                Description
              </h2>
              <p className="text-sm text-[#2D3830] leading-relaxed whitespace-pre-line">
                {product.description}
              </p>
            </div>

            {/* Origin & Delivery Charge Box */}
            <div className="rounded-xl bg-[#F8F8F5] border border-[#E3E6DF] p-4 space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[#18221B]">
                <span className="inline-flex items-center gap-1.5 font-medium">
                  <MapPin className="w-3.5 h-3.5 text-[#1E5631] shrink-0" />
                  <span>
                    {publicOrigin}
                    {product.pinCode ? ` · ${product.pinCode}` : ''}
                  </span>
                </span>
                {distanceKm !== null && (
                  <span className="font-mono text-[11px] font-semibold text-[#1E5631]">
                    {distanceKm} km away
                  </span>
                )}
              </div>

              <div className="flex items-start gap-2 text-xs text-[#18221B]">
                <Truck className="w-4 h-4 text-[#1E5631] shrink-0 mt-0.5" />
                <div className="space-y-0.5">
                  <p className="font-semibold">Delivery Charge: {baseDeliverySummary}</p>
                  <p className="text-[11px] text-[#56635A]">
                    Enter your 6-digit PIN code below for exact zone rate and estimated arrival date.
                  </p>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2 pt-1">
                <input
                  type="text"
                  inputMode="numeric"
                  maxLength={6}
                  value={checkPin}
                  onChange={(e) => setCheckPin(e.target.value.replace(/\D/g, '').slice(0, 6))}
                  placeholder="Enter delivery PIN code"
                  className="w-44 px-3 py-1.5 text-xs font-mono bg-white border border-[#E3E6DF] rounded-lg focus:outline-none focus:border-[#1E5631]"
                />
                {pinChecked && (
                  <span
                    className={`text-xs font-medium ${
                      pinDeliverable ? 'text-[#1E5631]' : 'text-[#B42318]'
                    }`}
                  >
                    {pinDeliverable
                      ? deliveryEstimate
                        ? `${deliveryEstimate.zoneLabel} · ${
                            deliveryEstimate.deliveryFee === 0
                              ? 'FREE delivery'
                              : `₹${deliveryEstimate.deliveryFee} delivery`
                          } · Est. ${deliveryEstimate.estimatedDeliveryDate}`
                        : `Serviceable to ${cleanCheckPin}`
                      : deliveryEstimate?.unavailableReason ||
                        (product.deliveryAvailable === false
                          ? 'Farm pickup only'
                          : `Not serviceable to ${cleanCheckPin}`)}
                  </span>
                )}
              </div>
            </div>

            {/* Quantity Selector & CTAs */}
            <div className="space-y-3 pt-2 border-t border-[#E3E6DF]">
              <div className="flex flex-wrap items-center gap-3">
                <div className="inline-flex items-center border border-[#E3E6DF] rounded-lg bg-white">
                  <button
                    type="button"
                    onClick={() => setQty((q) => Math.max(product.minOrderQty || 1, q - 1))}
                    disabled={qty <= (product.minOrderQty || 1) || isOutOfStock}
                    className="p-2.5 text-[#18221B] hover:bg-[#F1F3EE] disabled:opacity-40 cursor-pointer"
                    aria-label="Decrease quantity"
                  >
                    <Minus className="w-4 h-4" />
                  </button>
                  <span className="w-12 text-center font-mono text-sm font-semibold tabular-nums">
                    {qty}
                  </span>
                  <button
                    type="button"
                    onClick={() => setQty((q) => Math.min(product.stockQty, q + 1))}
                    disabled={qty >= product.stockQty || isOutOfStock}
                    className="p-2.5 text-[#18221B] hover:bg-[#F1F3EE] disabled:opacity-40 cursor-pointer"
                    aria-label="Increase quantity"
                  >
                    <Plus className="w-4 h-4" />
                  </button>
                </div>

                <button
                  type="button"
                  disabled={isOutOfStock}
                  onClick={() => onAddToCart(product, qty)}
                  className="flex-1 min-w-[180px] py-3 px-4 bg-[#E6B34B] hover:bg-[#D9A238] text-[#153B22] text-sm font-bold rounded-lg inline-flex items-center justify-center gap-1.5 transition-colors disabled:opacity-50 cursor-pointer"
                >
                  <ShoppingCart className="w-4 h-4 shrink-0" />
                  {isOutOfStock
                    ? 'Currently unavailable'
                    : `Add to Cart · ₹${lineTotal.toLocaleString('en-IN')}`}
                </button>

                <button
                  type="button"
                  onClick={() =>
                    currentUserId ? onToggleWishlist(product.id) : onRequireSignIn()
                  }
                  aria-label="Save to wishlist"
                  className={`p-3 border rounded-lg transition-colors cursor-pointer ${
                    isWishlisted
                      ? 'border-[#1E5631] bg-[#EAF2EC] text-[#1E5631]'
                      : 'border-[#E3E6DF] text-[#56635A] hover:text-[#18221B]'
                  }`}
                >
                  <Heart className={`w-4 h-4 ${isWishlisted ? 'fill-current' : ''}`} />
                </button>
              </div>

              {!isOutOfStock && (
                <button
                  type="button"
                  onClick={() => onBuyNow(product, qty)}
                  className="w-full py-3 px-5 bg-[#1E5631] hover:bg-[#164225] text-white text-sm font-semibold rounded-lg inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
                >
                  <Zap className="w-4 h-4" /> Buy Now · Express Checkout
                </button>
              )}
            </div>
          </div>
        </div>

        {/* Product Specifications */}
        <div className="border-t border-[#E3E6DF] px-4 sm:px-8 py-6 space-y-3 bg-white">
          <h2 className="font-display text-lg font-semibold text-[#18221B]">
            Product Specifications
          </h2>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
            {[
              { label: 'Category', value: categoryLabel },
              { label: 'Variety', value: product.subcategory || product.title },
              {
                label: 'Farming Type',
                value: product.farmingType || (product.organic ? 'Organic' : 'Conventional'),
              },
              { label: 'Quality Grade', value: product.quality || 'Standard Farm Grade' },
              { label: 'Harvest Date', value: product.harvestDate || 'Current season' },
              { label: 'Best Before', value: product.expiryDate || 'Fresh lot' },
              { label: 'Farmer / Farm', value: `${product.farmName} · ${product.farmerName}` },
              {
                label: 'Delivery',
                value: product.deliveryAvailable === false ? 'Farm pickup' : 'Home delivery',
              },
            ].map((spec) => (
              <div
                key={spec.label}
                className="bg-[#F8F8F5] border border-[#E3E6DF] rounded-lg p-3 space-y-0.5"
              >
                <p className="text-[11px] text-[#56635A]">{spec.label}</p>
                <p className="font-semibold text-[#18221B] capitalize truncate">
                  {spec.value}
                </p>
              </div>
            ))}
          </div>
        </div>

        {/* Compare Prices from Other Farmers */}
        {comparableOffers.length > 0 && (
          <div className="border-t border-[#E3E6DF] px-4 sm:px-8 py-6 space-y-3 bg-[#F8F8F5]">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="font-display text-lg font-semibold text-[#18221B]">
                  Compare Prices from Other Farmers
                </h2>
                <p className="text-xs text-[#56635A]">
                  Other verified farms offering {product.subcategory || product.title}.
                </p>
              </div>
              <span className="text-xs font-semibold text-[#1E5631]">
                Lowest: ₹{lowestPriceAmongAll.toLocaleString('en-IN')}
              </span>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {comparableOffers.map((offer) => (
                <button
                  key={offer.id}
                  type="button"
                  onClick={() => onSelectProduct(offer)}
                  className="text-left bg-white border border-[#E3E6DF] hover:border-[#1E5631] rounded-xl p-4 flex items-center justify-between gap-3 transition-colors cursor-pointer"
                >
                  <div className="min-w-0 space-y-0.5">
                    <p className="text-sm font-semibold text-[#18221B] truncate">
                      {offer.farmName}
                    </p>
                    <p className="text-xs text-[#56635A] truncate">
                      {offer.farmerName} ·{' '}
                      {formatPublicLocation({
                        village: offer.village,
                        district: offer.district,
                        state: offer.state,
                      }) || offer.location}
                    </p>
                    <p className="text-[11px] text-[#56635A]">
                      {offer.stockQty} {offer.stockUnit || offer.unit} available ·{' '}
                      {offer.organic ? 'Organic' : 'Conventional'}
                    </p>
                  </div>
                  <div className="text-right shrink-0">
                    <p className="font-mono text-base font-semibold text-[#18221B] tabular-nums">
                      ₹{offer.pricePerUnit.toLocaleString('en-IN')}
                    </p>
                    <p className="text-[11px] text-[#56635A]">per {offer.unit}</p>
                  </div>
                </button>
              ))}
            </div>
          </div>
        )}

        {/* Customer Reviews */}
        <div className="border-t border-[#E3E6DF] px-4 sm:px-8 py-6 space-y-5 bg-white">
          <h2 className="font-display text-lg font-semibold text-[#18221B]">
            Customer Reviews
          </h2>

          <form
            onSubmit={handleReviewSubmit}
            className="space-y-3 bg-[#F8F8F5] border border-[#E3E6DF] rounded-xl p-4"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs font-medium text-[#18221B]">
                Share your experience with this harvest
              </span>
              <div className="flex items-center gap-1">
                {[1, 2, 3, 4, 5].map((n) => (
                  <button
                    key={n}
                    type="button"
                    onClick={() => setRating(n)}
                    aria-label={`Rate ${n} stars`}
                    className="p-0.5 cursor-pointer"
                  >
                    <Star
                      className={`w-4 h-4 ${
                        n <= rating
                          ? 'fill-[#B4690E] text-[#B4690E]'
                          : 'text-[#C4C9BF]'
                      }`}
                    />
                  </button>
                ))}
              </div>
            </div>
            <div className="flex flex-col sm:flex-row gap-2">
              <input
                type="text"
                value={comment}
                onChange={(e) => setComment(e.target.value)}
                placeholder="Freshness, packaging, aroma, or cooking quality..."
                className="flex-1 px-3 py-2 text-sm bg-white border border-[#E3E6DF] rounded-lg text-[#18221B] placeholder:text-[#86928A]"
              />
              <button
                type="submit"
                disabled={submitting}
                className="px-4 py-2 text-sm font-medium bg-[#18221B] text-white rounded-lg hover:bg-[#2A382E] transition-colors disabled:opacity-50 whitespace-nowrap shrink-0 cursor-pointer"
              >
                {submitting ? 'Posting...' : 'Post review'}
              </button>
            </div>
            {reviewError && <p className="text-xs text-[#B42318]">{reviewError}</p>}
          </form>

          {loadingReviews ? (
            <p className="text-sm text-[#56635A]">Loading reviews...</p>
          ) : reviews.length === 0 ? (
            <p className="text-sm text-[#56635A]">
              No reviews yet. Be the first buyer to review this harvest.
            </p>
          ) : (
            <div className="divide-y divide-[#E3E6DF]">
              {reviews.map((rev) => (
                <div key={rev.id} className="py-3 space-y-1">
                  <div className="flex items-center gap-2 text-xs text-[#56635A]">
                    <span className="font-medium text-[#18221B]">
                      {rev.customerName}
                    </span>
                    <span aria-hidden="true">·</span>
                    <span className="font-mono tabular-nums">{rev.rating}/5</span>
                  </div>
                  <p className="text-sm text-[#56635A]">{rev.comment}</p>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Related Products */}
      {relatedProducts.length > 0 && (
        <section className="space-y-3">
          <h2 className="font-display text-lg sm:text-xl font-semibold text-[#18221B]">
            More in {categoryLabel}
          </h2>
          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-3 sm:gap-4">
            {relatedProducts.map((rel) => (
              <button
                key={rel.id}
                type="button"
                onClick={() => onSelectProduct(rel)}
                className="text-left bg-white border border-[#E3E6DF] hover:border-[#1E5631] rounded-xl overflow-hidden transition-all hover:shadow-sm cursor-pointer"
              >
                <div className="aspect-[4/3] bg-[#F1F3EE] overflow-hidden">
                  <SmartImage
                    src={rel.imageUrl || rel.images?.[0] || ''}
                    alt={rel.title}
                    fallbackLabel={rel.title}
                    productTitle={rel.title}
                    category={rel.categorySlug}
                    subcategory={rel.subcategory}
                    strictOriginalOnly
                    fit="cover"
                  />
                </div>
                <div className="p-3 space-y-0.5">
                  <p className="text-xs font-semibold text-[#18221B] line-clamp-1">
                    {rel.title}
                  </p>
                  <p className="text-[11px] text-[#56635A] truncate">
                    {rel.farmName}
                  </p>
                  <p className="font-mono text-xs font-bold text-[#1E5631] tabular-nums">
                    ₹{rel.pricePerUnit.toLocaleString('en-IN')}/{rel.unit}
                  </p>
                </div>
              </button>
            ))}
          </div>
        </section>
      )}
    </div>
  );
};
