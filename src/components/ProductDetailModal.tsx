import React, { Suspense, lazy, useEffect, useRef, useState } from 'react';
import { doc, getDoc } from 'firebase/firestore';
import { Box, Heart, Image as ImageIcon, MapPin, Minus, Plus, Star, Tag, Truck, X, Zap } from 'lucide-react';
import type { Coupon, MarketPriceRecord, PlatformSettings, Product, Review } from '../types';
import { calculateDistanceKm, formatPublicLocation, isValidPinCode } from '../data/indiaLocations';
import {
  computePriceComparison,
  formatMarketDate,
  resolveMarketPriceForItem,
} from '../utils/marketPricing';
import { calculateOrderDelivery } from '../utils/deliveryPricing';
import { db } from '../firebase';
import { SmartImage } from './SmartImage';
import { ProductImageGallery } from './ProductImageGallery';
import { fetchProductReviews, submitProductReview } from '../services/firestoreService';

const ProductShowcase3D = lazy(() => import('./three/ProductShowcase3D'));

interface ProductDetailModalProps {
  product: Product | null;
  allProducts?: Product[];
  marketPrices?: MarketPriceRecord[];
  settings?: PlatformSettings;
  activeCoupon?: Coupon | null;
  onSelectProduct?: (product: Product) => void;
  onClose: () => void;
  onAddToCart: (product: Product, qty: number) => void;
  onBuyNow?: (product: Product, qty: number) => void;
  isWishlisted: boolean;
  onToggleWishlist: (productId: string) => void;
  currentUserId?: string;
  currentUserName?: string;
  customerCoords?: { lat: number; lng: number } | null;
  onRequireSignIn: () => void;
}

export const ProductDetailModal: React.FC<ProductDetailModalProps> = ({
  product,
  allProducts = [],
  marketPrices = [],
  settings,
  activeCoupon = null,
  onSelectProduct,
  onClose,
  onAddToCart,
  onBuyNow,
  isWishlisted,
  onToggleWishlist,
  currentUserId,
  currentUserName,
  customerCoords,
  onRequireSignIn,
}) => {
  const [qty, setQty] = useState(1);
  const [reviews, setReviews] = useState<Review[]>([]);
  const [loadingReviews, setLoadingReviews] = useState(false);
  const [rating, setRating] = useState(5);
  const [comment, setComment] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [reviewError, setReviewError] = useState('');
  const [mediaMode, setMediaMode] = useState<'photo' | '3d'>('photo');
  const [checkPin, setCheckPin] = useState('');
  const [freshProduct, setFreshProduct] = useState<Product | null>(null);
  const modalBodyRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!product) {
      setFreshProduct(null);
      return;
    }
    let cancelled = false;
    setFreshProduct(null);
    setQty(product.minOrderQty || 1);
    setMediaMode('photo');
    setReviewError('');
    modalBodyRef.current?.scrollTo({ top: 0, behavior: 'smooth' });
    setLoadingReviews(true);

    getDoc(doc(db, 'products', product.id))
      .then((snap) => {
        if (cancelled || !snap.exists()) return;
        const data = snap.data() as Partial<Product>;
        const imageList = Array.isArray(data.images)
          ? data.images.filter((u): u is string => typeof u === 'string' && u.trim().length > 0)
          : product.images;
        setFreshProduct({
          ...product,
          ...data,
          id: snap.id,
          imageUrl:
            (typeof data.imageUrl === 'string' && data.imageUrl.trim()) ||
            imageList?.[0] ||
            product.imageUrl ||
            '',
          images: imageList || [],
        });
      })
      .catch(() => {
        // Keep the passed product prop if network read fails
      });

    fetchProductReviews(product.id)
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
  }, [product?.id]);

  if (!product) return null;

  const activeProduct = freshProduct && freshProduct.id === product.id ? freshProduct : product;

  const isOutOfStock = activeProduct.stockQty <= 0 || activeProduct.status === 'out_of_stock';
  const isLowStock = !isOutOfStock && activeProduct.stockQty <= activeProduct.lowStockThreshold;
  const subKey = (activeProduct.subcategory || '').trim().toLowerCase();
  const comparableOffers = allProducts
    .filter((candidate) => {
      if (candidate.id === activeProduct.id) return false;
      if (subKey && candidate.subcategory) {
        return candidate.subcategory.trim().toLowerCase() === subKey;
      }
      return (
        candidate.categorySlug === activeProduct.categorySlug &&
        candidate.title.trim().toLowerCase() === activeProduct.title.trim().toLowerCase()
      );
    })
    .sort((a, b) => a.pricePerUnit - b.pricePerUnit);
  const lowestPriceAmongAll = Math.min(
    activeProduct.pricePerUnit,
    ...comparableOffers.map((o) => o.pricePerUnit)
  );
  const publicOrigin =
    formatPublicLocation({
      village: activeProduct.village,
      taluk: activeProduct.taluk,
      district: activeProduct.district,
      state: activeProduct.state,
    }) ||
    activeProduct.farmLocation ||
    activeProduct.location;
  const distanceKm =
    customerCoords &&
    typeof activeProduct.latitude === 'number' &&
    typeof activeProduct.longitude === 'number'
      ? calculateDistanceKm(customerCoords.lat, customerCoords.lng, activeProduct.latitude, activeProduct.longitude)
      : null;
  const cleanCheckPin = checkPin.trim();
  const pinChecked = isValidPinCode(cleanCheckPin) && cleanCheckPin.length === 6;
  const resolvedMarket = resolveMarketPriceForItem({
    title: activeProduct.title,
    subcategory: activeProduct.subcategory,
    categorySlug: activeProduct.categorySlug,
    unit: activeProduct.unit,
    marketPrices,
    embeddedPrice: activeProduct.marketPrice,
    embeddedSource: activeProduct.marketPriceSource,
    embeddedUpdatedAt: activeProduct.marketPriceUpdatedAt,
  });
  const priceCompare = computePriceComparison(activeProduct.pricePerUnit, resolvedMarket);
  const deliveryEstimate = settings
    ? calculateOrderDelivery({
        items: [{ product: activeProduct, quantity: qty }],
        pinCode: cleanCheckPin,
        customerCoords,
        settings,
      })
    : null;
  const pinDeliverable = deliveryEstimate
    ? deliveryEstimate.deliverable
    : (() => {
        if (!pinChecked) return null;
        if (activeProduct.deliveryAvailable === false) return false;
        if (!activeProduct.serviceablePinCodes || activeProduct.serviceablePinCodes.length === 0) return true;
        return activeProduct.serviceablePinCodes.includes(cleanCheckPin) || activeProduct.pinCode === cleanCheckPin;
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
    <div
      className="fixed inset-0 z-50 bg-black/45 flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-label={activeProduct.title}
    >
      <div
        ref={modalBodyRef}
        className="bg-white border border-[#E3E6DF] rounded-xl max-w-4xl w-full max-h-[90vh] overflow-y-auto"
      >
        <div className="sticky top-0 z-10 bg-white border-b border-[#E3E6DF] px-6 py-4 flex items-center justify-between gap-4">
          <div className="text-xs text-[#56635A] flex items-center gap-2">
            <span className="capitalize">{activeProduct.categorySlug}</span>
            {activeProduct.subcategory && (
              <>
                <span aria-hidden="true">·</span>
                <span>{activeProduct.subcategory}</span>
              </>
            )}
            <span aria-hidden="true">·</span>
            <span>{activeProduct.location}</span>
          </div>
          <button
            onClick={onClose}
            aria-label="Close product details"
            className="p-1.5 rounded-lg text-[#56635A] hover:bg-[#F1F3EE] cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-8 p-6 sm:p-8 items-stretch">
          <div className="flex flex-col gap-3">
            <div className="flex items-center justify-between gap-2">
              <div className="inline-flex p-1 bg-[#F1F3EE] rounded-lg text-xs font-medium gap-1">
                <button
                  type="button"
                  onClick={() => setMediaMode('photo')}
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md cursor-pointer transition-colors ${
                    mediaMode === 'photo' ? 'bg-white text-[#18221B] shadow-sm' : 'text-[#56635A] hover:text-[#18221B]'
                  }`}
                >
                  <ImageIcon className="w-3.5 h-3.5" /> Photos
                </button>
                <button
                  type="button"
                  onClick={() => setMediaMode('3d')}
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md cursor-pointer transition-colors ${
                    mediaMode === '3d' ? 'bg-white text-[#18221B] shadow-sm' : 'text-[#56635A] hover:text-[#18221B]'
                  }`}
                >
                  <Box className="w-3.5 h-3.5" /> 3D View
                </button>
              </div>
            </div>

            {mediaMode === '3d' ? (
              <div className="rounded-lg overflow-hidden bg-[#F1F3EE] h-[300px] md:h-[340px] border border-[#E3E6DF]">
                <Suspense
                  fallback={
                    <div className="w-full h-full flex items-center justify-center text-xs text-[#56635A]">
                      Loading 3D showcase...
                    </div>
                  }
                >
                  <ProductShowcase3D categorySlug={activeProduct.categorySlug} label={activeProduct.title} />
                </Suspense>
              </div>
            ) : (
              <ProductImageGallery
                productId={activeProduct.id}
                productName={activeProduct.title}
                primaryImage={activeProduct.imageUrl}
                images={activeProduct.images}
                category={activeProduct.categorySlug}
                subcategory={activeProduct.subcategory}
              />
            )}
          </div>

          <div className="flex flex-col justify-between space-y-6">
            <div className="space-y-4">
              <div className="space-y-1.5">
                <p className="text-xs text-[#56635A]">
                  {activeProduct.farmName} · Grown by {activeProduct.farmerName}
                </p>
                <h2 className="font-display text-2xl sm:text-3xl font-semibold text-[#18221B] leading-tight">
                  {activeProduct.title}
                </h2>
              </div>

              <div className="space-y-2">
                <div className="flex flex-wrap items-baseline gap-2.5">
                  <span className="font-mono text-2xl sm:text-3xl font-bold text-[#18221B] tabular-nums">
                    ₹{activeProduct.pricePerUnit.toLocaleString('en-IN')}
                  </span>
                  <span className="text-sm text-[#56635A]">per {activeProduct.unit} · Our Price</span>
                </div>
                {priceCompare && (
                  <div className="rounded-lg bg-[#F8F8F5] border border-[#E3E6DF] px-3 py-2 text-xs space-y-1">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="text-[#56635A]">
                        Market Price:{' '}
                        <span className={`font-mono font-medium text-[#18221B] ${priceCompare.status === 'saving' ? 'line-through' : ''}`}>
                          ₹{priceCompare.marketPrice.toLocaleString('en-IN')}/{activeProduct.unit}
                        </span>
                      </span>
                      {priceCompare.status === 'saving' ? (
                        <span className="font-semibold text-[#1E5631] tabular-nums">
                          You Save ₹{priceCompare.diff.toLocaleString('en-IN')}/{activeProduct.unit} ({priceCompare.percentDiff}%)
                        </span>
                      ) : priceCompare.status === 'above' ? (
                        <span className="font-semibold text-[#B4690E] tabular-nums">
                          +₹{Math.abs(priceCompare.diff).toLocaleString('en-IN')}/{activeProduct.unit} above market ref
                        </span>
                      ) : (
                        <span className="font-medium text-[#56635A]">Matches market reference</span>
                      )}
                    </div>
                    <p className="text-[11px] text-[#6B776F]">
                      Source: {priceCompare.source}
                      {priceCompare.marketName ? ` · ${priceCompare.marketName}` : ''}
                      {priceCompare.updatedDate ? ` · Updated ${formatMarketDate(priceCompare.updatedDate)}` : ''}
                    </p>
                  </div>
                )}
                {activeCoupon && (
                  <p className="inline-flex items-center gap-1.5 text-xs font-medium text-[#1E5631] bg-[#EAF2EC] border border-[#C6DBC9] px-2.5 py-1 rounded-md">
                    <Tag className="w-3.5 h-3.5" />
                    Save {activeCoupon.discountPercent}% with coupon <strong>{activeCoupon.code}</strong>
                    {activeCoupon.minOrder > 0 ? ` (min order ₹${activeCoupon.minOrder})` : ''}
                  </p>
                )}
              </div>

              <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-[#56635A]">
                <span className={isOutOfStock ? 'text-[#B42318] font-medium' : isLowStock ? 'text-[#B4690E] font-medium' : 'text-[#1E5631] font-medium'}>
                  {isOutOfStock
                    ? 'Out of stock'
                    : isLowStock
                    ? `Low stock · ${activeProduct.stockQty} left`
                    : `In stock · ${activeProduct.stockQty} ${activeProduct.stockUnit || activeProduct.unit}`}
                </span>
                <span aria-hidden="true">·</span>
                <span>Min order {activeProduct.minOrderQty}</span>
                {activeProduct.quality && (
                  <>
                    <span aria-hidden="true">·</span>
                    <span>{activeProduct.quality}</span>
                  </>
                )}
                <span aria-hidden="true">·</span>
                <span className="capitalize">
                  {activeProduct.farmingType || (activeProduct.organic ? 'organic' : 'conventional')}
                </span>
                <span aria-hidden="true">·</span>
                <span>Harvested {activeProduct.harvestDate}</span>
                {activeProduct.expiryDate && (
                  <>
                    <span aria-hidden="true">·</span>
                    <span>Best before {activeProduct.expiryDate}</span>
                  </>
                )}
                <span aria-hidden="true">·</span>
                <span>{activeProduct.deliveryAvailable === false ? 'Farm pickup' : 'Delivery available'}</span>
              </div>

              <p className="text-sm text-[#56635A] leading-relaxed">
                {activeProduct.description}
              </p>

              <div className="rounded-lg bg-[#F8F8F5] border border-[#E3E6DF] px-3.5 py-2.5 space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[#18221B]">
                  <span className="inline-flex items-center gap-1.5 font-medium">
                    <MapPin className="w-3.5 h-3.5 text-[#1E5631] shrink-0" />
                    <span>
                      {publicOrigin}
                      {activeProduct.pinCode ? ` · ${activeProduct.pinCode}` : ''}
                    </span>
                  </span>
                  {distanceKm !== null && (
                    <span className="font-mono text-[11px] font-semibold text-[#1E5631]">
                      {distanceKm} km away
                    </span>
                  )}
                </div>
                <div className="flex items-center gap-2">
                  <Truck className="w-3.5 h-3.5 text-[#56635A] shrink-0" />
                  <input
                    type="text"
                    inputMode="numeric"
                    maxLength={6}
                    value={checkPin}
                    onChange={(e) => setCheckPin(e.target.value.replace(/\D/g, '').slice(0, 6))}
                    placeholder="Check delivery PIN code"
                    className="w-40 px-2 py-1 text-[11px] font-mono bg-white border border-[#E3E6DF] rounded"
                  />
                  {pinChecked ? (
                    <span className={`text-[11px] font-medium ${pinDeliverable ? 'text-[#1E5631]' : 'text-[#B42318]'}`}>
                      {pinDeliverable
                        ? deliveryEstimate
                          ? `${deliveryEstimate.zoneLabel} · ${
                              deliveryEstimate.deliveryFee === 0
                                ? 'FREE delivery'
                                : `₹${deliveryEstimate.deliveryFee} delivery`
                            } · ETA ${deliveryEstimate.estimatedDeliveryDate}`
                          : `Delivers to ${cleanCheckPin}`
                        : deliveryEstimate?.unavailableReason ||
                          (activeProduct.deliveryAvailable === false
                            ? 'Farm pickup only'
                            : `Not serviceable to ${cleanCheckPin}`)}
                    </span>
                  ) : (
                    <span className="text-[11px] text-[#6A766E]">
                      {activeProduct.serviceablePinCodes?.length
                        ? `${activeProduct.serviceablePinCodes.length} listed PINs`
                        : activeProduct.deliveryAvailable === false
                        ? 'Farm pickup only'
                        : 'Enter PIN for live delivery rate & ETA'}
                    </span>
                  )}
                </div>
              </div>

              <div className="pt-1 flex items-center gap-2 text-sm text-[#18221B]">
                <Star className="w-4 h-4 fill-[#B4690E] text-[#B4690E]" />
                <span className="font-mono font-medium tabular-nums">{activeProduct.rating.toFixed(1)}</span>
                <span className="text-[#56635A]">({activeProduct.reviewCount} reviews · {activeProduct.soldCount} sold)</span>
              </div>
            </div>

            <div className="space-y-3 pt-4 border-t border-[#E3E6DF]">
              <div className="flex items-center gap-3">
                <div className="inline-flex items-center border border-[#E3E6DF] rounded-lg">
                  <button
                    onClick={() => setQty((q) => Math.max(activeProduct.minOrderQty, q - 1))}
                    disabled={qty <= activeProduct.minOrderQty || isOutOfStock}
                    className="p-2.5 text-[#18221B] hover:bg-[#F1F3EE] disabled:opacity-40 cursor-pointer"
                    aria-label="Decrease quantity"
                  >
                    <Minus className="w-4 h-4" />
                  </button>
                  <span className="w-12 text-center font-mono text-sm tabular-nums">{qty}</span>
                  <button
                    onClick={() => setQty((q) => Math.min(activeProduct.stockQty, q + 1))}
                    disabled={qty >= activeProduct.stockQty || isOutOfStock}
                    className="p-2.5 text-[#18221B] hover:bg-[#F1F3EE] disabled:opacity-40 cursor-pointer"
                    aria-label="Increase quantity"
                  >
                    <Plus className="w-4 h-4" />
                  </button>
                </div>

                <button
                  disabled={isOutOfStock}
                  onClick={() => {
                    onAddToCart(activeProduct, qty);
                    onClose();
                  }}
                  className="flex-1 py-2.5 px-4 bg-[#E6B34B] text-[#153B22] text-sm font-bold rounded-lg hover:bg-[#D9A238] transition-colors disabled:opacity-50 cursor-pointer"
                >
                  {isOutOfStock ? 'Currently unavailable' : `Add to Cart · ₹${(activeProduct.pricePerUnit * qty).toLocaleString('en-IN')}`}
                </button>

                <button
                  onClick={() => (currentUserId ? onToggleWishlist(activeProduct.id) : onRequireSignIn())}
                  aria-label="Save to wishlist"
                  className={`p-2.5 border rounded-lg transition-colors cursor-pointer ${
                    isWishlisted
                      ? 'border-[#1E5631] bg-[#EAF2EC] text-[#1E5631]'
                      : 'border-[#E3E6DF] text-[#56635A] hover:text-[#18221B]'
                  }`}
                >
                  <Heart className={`w-4 h-4 ${isWishlisted ? 'fill-current' : ''}`} />
                </button>
              </div>
              {onBuyNow && !isOutOfStock && (
                <button
                  type="button"
                  onClick={() => {
                    onBuyNow(activeProduct, qty);
                    onClose();
                  }}
                  className="w-full py-2.5 px-5 bg-[#1E5631] text-white text-sm font-semibold rounded-lg hover:bg-[#164225] inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
                >
                  <Zap className="w-4 h-4" /> Buy Now · Express Checkout
                </button>
              )}
            </div>
          </div>
        </div>

        {/* Product Specifications */}
        <div className="border-t border-[#E3E6DF] px-6 sm:px-8 py-5 space-y-3 bg-white">
          <h3 className="font-display text-lg font-semibold text-[#18221B]">
            Product Specifications
          </h3>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
            {[
              { label: 'Category', value: activeProduct.categorySlug },
              { label: 'Variety', value: activeProduct.subcategory || activeProduct.title },
              { label: 'Farming Type', value: activeProduct.farmingType || (activeProduct.organic ? 'Organic' : 'Conventional') },
              { label: 'Quality Grade', value: activeProduct.quality || 'Standard Farm Grade' },
              { label: 'Harvest Date', value: activeProduct.harvestDate },
              { label: 'Best Before', value: activeProduct.expiryDate || 'Fresh lot' },
              { label: 'Origin', value: publicOrigin },
              { label: 'Delivery', value: activeProduct.deliveryAvailable === false ? 'Farm pickup' : 'Home delivery' },
            ].map((spec) => (
              <div key={spec.label} className="bg-[#F8F8F5] border border-[#E3E6DF] rounded-lg p-3 space-y-0.5">
                <p className="text-[11px] text-[#56635A]">{spec.label}</p>
                <p className="font-semibold text-[#18221B] capitalize truncate">{spec.value}</p>
              </div>
            ))}
          </div>
        </div>

        {/* Compare Farmer Prices Section */}
        {comparableOffers.length > 0 && (
          <div className="border-t border-[#E3E6DF] px-6 sm:px-8 py-6 space-y-3 bg-[#F8F8F5]">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="font-display text-lg font-semibold text-[#18221B]">
                  Compare Prices from Other Farmers
                </h3>
                <p className="text-xs text-[#56635A]">
                  Other verified farms offering {activeProduct.subcategory || activeProduct.title} at their own selling price.
                </p>
              </div>
              <span className="text-xs font-medium text-[#1E5631]">
                Lowest: ₹{lowestPriceAmongAll.toLocaleString('en-IN')}
              </span>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {comparableOffers.map((offer) => (
                <button
                  key={offer.id}
                  type="button"
                  onClick={() => onSelectProduct?.(offer)}
                  className="text-left bg-white border border-[#E3E6DF] hover:border-[#1E5631] rounded-xl p-4 flex items-center justify-between gap-3 transition-colors cursor-pointer"
                >
                  <div className="min-w-0 space-y-0.5">
                    <p className="text-sm font-semibold text-[#18221B] truncate">{offer.farmName}</p>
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
                      {customerCoords &&
                      typeof offer.latitude === 'number' &&
                      typeof offer.longitude === 'number'
                        ? ` · ${calculateDistanceKm(customerCoords.lat, customerCoords.lng, offer.latitude, offer.longitude)} km`
                        : ''}
                    </p>
                  </div>
                  <div className="text-right shrink-0">
                    <p className="font-mono text-base font-semibold text-[#18221B] tabular-nums">
                      ₹{offer.pricePerUnit.toLocaleString('en-IN')}
                    </p>
                    <p className="text-[11px] text-[#56635A]">per {offer.unit}</p>
                    {offer.pricePerUnit === lowestPriceAmongAll && (
                      <span className="text-[10px] font-semibold text-[#1E5631]">Best price</span>
                    )}
                  </div>
                </button>
              ))}
            </div>
          </div>
        )}

        {/* Reviews section */}
        <div className="border-t border-[#E3E6DF] px-6 sm:px-8 py-6 space-y-5">
          <h3 className="font-display text-lg font-semibold text-[#18221B]">
            Customer Reviews
          </h3>

          <form onSubmit={handleReviewSubmit} className="space-y-3 bg-[#F8F8F5] border border-[#E3E6DF] rounded-lg p-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs font-medium text-[#18221B]">Share your experience with this harvest</span>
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
                        n <= rating ? 'fill-[#B4690E] text-[#B4690E]' : 'text-[#C4C9BF]'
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
            <p className="text-sm text-[#56635A]">No reviews yet. Be the first buyer to review this harvest.</p>
          ) : (
            <div className="divide-y divide-[#E3E6DF]">
              {reviews.map((rev) => (
                <div key={rev.id} className="py-3 space-y-1">
                  <div className="flex items-center gap-2 text-xs text-[#56635A]">
                    <span className="font-medium text-[#18221B]">{rev.customerName}</span>
                    <span aria-hidden="true">·</span>
                    <span className="font-mono tabular-nums">{rev.rating}/5</span>
                  </div>
                  <p className="text-sm text-[#56635A]">{rev.comment}</p>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Related Products */}
        {(() => {
          const related = allProducts
            .filter((p) => p.id !== product.id && p.categorySlug === product.categorySlug && p.stockQty > 0)
            .slice(0, 4);
          if (related.length === 0) return null;
          return (
            <div className="border-t border-[#E3E6DF] px-6 sm:px-8 py-6 space-y-3 bg-[#F8F8F5]">
              <h3 className="font-display text-lg font-semibold text-[#18221B]">
                Related Products
              </h3>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                {related.map((rel) => (
                  <button
                    key={rel.id}
                    type="button"
                    onClick={() => onSelectProduct?.(rel)}
                    className="text-left bg-white border border-[#E3E6DF] hover:border-[#1E5631] rounded-xl overflow-hidden transition-colors cursor-pointer"
                  >
                    <div className="aspect-[4/3] bg-[#F1F3EE] overflow-hidden">
                      <SmartImage
                        src={rel.imageUrl || rel.images?.[0] || ''}
                        alt={rel.title}
                        fallbackLabel={rel.title}
                        productTitle={rel.title}
                        category={rel.categorySlug}
                        subcategory={rel.subcategory}
                        fit="cover"
                      />
                    </div>
                    <div className="p-2.5 space-y-0.5">
                      <p className="text-xs font-semibold text-[#18221B] line-clamp-1">{rel.title}</p>
                      <p className="font-mono text-xs font-bold text-[#1E5631]">
                        ₹{rel.pricePerUnit.toLocaleString('en-IN')}/{rel.unit}
                      </p>
                    </div>
                  </button>
                ))}
              </div>
            </div>
          );
        })()}
      </div>
    </div>
  );
};
