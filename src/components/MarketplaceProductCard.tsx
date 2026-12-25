import React from 'react';
import { Heart, MapPin, Phone, ShoppingCart, Star, Store, Truck, User, Zap } from 'lucide-react';
import type { Coupon, CustomerProduct, MarketPriceRecord, PlatformSettings, Product } from '../types';
import {
  computePriceComparison,
  formatMarketDate,
  resolveMarketPriceForItem,
} from '../utils/marketPricing';
import { getEffectiveDeliveryRates } from '../utils/deliveryPricing';
import { SmartImage } from './SmartImage';

export interface UnifiedCatalogItem {
  kind: 'farmer' | 'customer';
  id: string;
  title: string;
  categoryLabel: string;
  categorySlug: string;
  subcategory?: string;
  sellerName: string;
  price: number;
  unit: string;
  stockQty: number;
  location: string;
  state: string;
  district: string;
  imageUrl: string;
  rating: number;
  reviewCount: number;
  soldCount: number;
  organic: boolean;
  createdAtMs: number;
  product?: Product;
  customerProduct?: CustomerProduct;
}

export function toMillis(ts: unknown): number {
  if (!ts) return 0;
  if (typeof ts === 'string') {
    const ms = Date.parse(ts);
    return Number.isNaN(ms) ? 0 : ms;
  }
  const maybe = ts as { toMillis?: () => number; toDate?: () => Date; seconds?: number };
  if (typeof maybe.toMillis === 'function') return maybe.toMillis();
  if (typeof maybe.toDate === 'function') return maybe.toDate().getTime();
  if (typeof maybe.seconds === 'number') return maybe.seconds * 1000;
  return 0;
}

export function isApprovedActiveInStockProduct(p: Product): boolean {
  return p.status === 'active' && p.isActive !== false && p.stockQty > 0;
}

export function isApprovedInStockCustomerProduct(cp: CustomerProduct): boolean {
  const rawApproval = (cp.approvalStatus || '').toString().toUpperCase();
  return rawApproval === 'APPROVED' && cp.quantity > 0;
}

export function buildUnifiedCatalog(
  products: Product[],
  customerProducts: CustomerProduct[],
  categoryNameBySlug?: Map<string, string>
): UnifiedCatalogItem[] {
  const farmerItems: UnifiedCatalogItem[] = products
    .filter(isApprovedActiveInStockProduct)
    .map((p) => ({
      kind: 'farmer',
      id: `f_${p.id}`,
      title: p.title,
      categoryLabel:
        categoryNameBySlug?.get(p.categorySlug) ||
        p.categorySlug.replace(/[-_]/g, ' '),
      categorySlug: p.categorySlug,
      subcategory: p.subcategory,
      sellerName: p.farmName || p.farmerName,
      price: p.pricePerUnit,
      unit: p.unit,
      stockQty: p.stockQty,
      location:
        p.location ||
        [p.village, p.district, p.state].filter(Boolean).join(', ') ||
        'India',
      state: p.state || '',
      district: p.district || '',
      imageUrl: p.imageUrl || p.images?.[0] || '',
      rating: p.rating || 0,
      reviewCount: p.reviewCount || 0,
      soldCount: p.soldCount || 0,
      organic: Boolean(p.organic || p.categorySlug === 'organic'),
      createdAtMs:
        toMillis(p.createdAt) || toMillis(p.approvedAt) || toMillis(p.updatedAt),
      product: p,
    }));

  const memberItems: UnifiedCatalogItem[] = customerProducts
    .filter(isApprovedInStockCustomerProduct)
    .map((cp) => ({
      kind: 'customer',
      id: `c_${cp.productId}`,
      title: cp.productName,
      categoryLabel: cp.category,
      categorySlug: cp.category.toLowerCase().replace(/\s+/g, '-'),
      sellerName: cp.customerName,
      price: cp.expectedPrice,
      unit: cp.unit,
      stockQty: cp.quantity,
      location:
        cp.location ||
        [cp.village, cp.district, cp.state].filter(Boolean).join(', ') ||
        'India',
      state: cp.state || '',
      district: cp.district || '',
      imageUrl: cp.images?.[0] || '',
      rating: 0,
      reviewCount: 0,
      soldCount: 0,
      organic: cp.category.toLowerCase().includes('organic'),
      createdAtMs:
        toMillis(cp.createdAt) || toMillis(cp.approvedAt) || toMillis(cp.updatedAt),
      customerProduct: cp,
    }));

  return [...farmerItems, ...memberItems];
}

interface MarketplaceProductCardProps {
  item: UnifiedCatalogItem;
  marketPrices?: MarketPriceRecord[];
  platformSettings?: PlatformSettings;
  viewMode?: 'grid' | 'list';
  activeCoupon?: Coupon | null;
  showDealDiscount?: boolean;
  wishlisted?: boolean;
  onToggleWishlist?: (productId: string) => void;
  onSelectProduct: (product: Product) => void;
  onSelectCustomerProduct: (cp: CustomerProduct) => void;
  onAddToCart: (product: Product, qty: number) => void;
  onBuyNow: (product: Product) => void;
}

export const MarketplaceProductCard: React.FC<MarketplaceProductCardProps> = ({
  item,
  marketPrices = [],
  platformSettings,
  viewMode = 'grid',
  activeCoupon = null,
  showDealDiscount = false,
  wishlisted = false,
  onToggleWishlist,
  onSelectProduct,
  onSelectCustomerProduct,
  onAddToCart,
  onBuyNow,
}) => {
  const isFarmer = item.kind === 'farmer' && Boolean(item.product);
  const discountedPrice =
    showDealDiscount && activeCoupon && activeCoupon.discountPercent > 0
      ? Math.max(1, Math.round(item.price * (1 - activeCoupon.discountPercent / 100)))
      : null;

  const marketRef = resolveMarketPriceForItem({
    title: item.title,
    subcategory: item.product?.subcategory,
    categorySlug: item.categorySlug,
    unit: item.unit,
    marketPrices,
    embeddedPrice: item.product?.marketPrice,
    embeddedSource: item.product?.marketPriceSource,
    embeddedUpdatedAt: item.product?.marketPriceUpdatedAt,
  });
  const priceCompare = computePriceComparison(
    discountedPrice !== null ? discountedPrice : item.price,
    marketRef
  );

  const marketDiscountPercent =
    priceCompare && priceCompare.status === 'saving' && priceCompare.marketPrice > 0
      ? Math.max(1, Math.round((priceCompare.diff / priceCompare.marketPrice) * 100))
      : 0;
  const effectiveDiscountPercent =
    discountedPrice !== null && activeCoupon
      ? activeCoupon.discountPercent
      : marketDiscountPercent;

  const deliveryLabel = (() => {
    if (!isFarmer || !item.product) return '';
    if (item.product.deliveryAvailable === false) return 'Farm pickup only';
    if (!platformSettings) return '';
    const rates = getEffectiveDeliveryRates(platformSettings);
    const effectiveUnitPrice = discountedPrice !== null ? discountedPrice : item.price;
    if (rates.freeDeliveryThreshold > 0 && effectiveUnitPrice >= rates.freeDeliveryThreshold) {
      return 'Free delivery';
    }
    const base = Math.round(rates.localFee || platformSettings.deliveryFee || 0);
    return base > 0 ? `Delivery from ₹${base}` : 'Free delivery';
  })();

  const handleOpen = () => {
    if (isFarmer && item.product) {
      onSelectProduct(item.product);
    } else if (item.customerProduct) {
      onSelectCustomerProduct(item.customerProduct);
    }
  };

  return (
    <article
      className={`group bg-white border border-[#E3E6DF] rounded-xl overflow-hidden flex hover:border-[#1E5631]/60 hover:shadow-md transition-all duration-200 ${
        viewMode === 'list' ? 'flex-col sm:flex-row' : 'flex-col h-full'
      }`}
    >
      {/* Image */}
      <div
        className={`relative bg-[#F4F6F2] overflow-hidden shrink-0 ${
          viewMode === 'list' ? 'sm:w-52 aspect-[4/3]' : 'aspect-[4/3]'
        }`}
      >
        <button
          type="button"
          onClick={handleOpen}
          className="w-full h-full block cursor-pointer"
          aria-label={`View ${item.title}`}
        >
          <SmartImage
            src={item.imageUrl}
            alt={item.title}
            fallbackLabel={item.title}
            productTitle={item.title}
            category={item.categorySlug || item.categoryLabel}
            subcategory={item.subcategory}
            strictOriginalOnly={isFarmer}
            className="w-full h-full object-cover group-hover:scale-[1.04] transition-transform duration-300"
          />
        </button>

        {/* At most 1 quiet top-left tag */}
        {effectiveDiscountPercent > 0 ? (
          <span
            className={`absolute top-2 left-2 px-2 py-0.5 rounded text-white text-[10px] font-bold tracking-tight ${
              discountedPrice !== null ? 'bg-[#B42318]' : 'bg-[#1E5631]'
            }`}
          >
            {effectiveDiscountPercent}% OFF
          </span>
        ) : item.organic ? (
          <span className="absolute top-2 left-2 px-2 py-0.5 rounded bg-[#1E5631] text-white text-[10px] font-semibold">
            Organic
          </span>
        ) : !isFarmer ? (
          <span className="absolute top-2 left-2 px-2 py-0.5 rounded bg-white/95 border border-[#C6DBC9] text-[#1E5631] text-[10px] font-semibold">
            Member
          </span>
        ) : null}

        {isFarmer && item.product && onToggleWishlist && (
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onToggleWishlist(item.product!.id);
            }}
            aria-label={wishlisted ? 'Remove from wishlist' : 'Add to wishlist'}
            className={`absolute top-2 right-2 w-8 h-8 rounded-full bg-white/95 border border-[#E3E6DF] flex items-center justify-center transition-colors cursor-pointer ${
              wishlisted ? 'text-[#B42318]' : 'text-[#56635A] hover:text-[#B42318]'
            }`}
          >
            <Heart className={`w-4 h-4 ${wishlisted ? 'fill-current' : ''}`} />
          </button>
        )}
      </div>

      {/* Details */}
      <div className="p-3 sm:p-3.5 flex-1 flex flex-col justify-between gap-2.5 min-w-0">
        <div className="space-y-1 min-w-0">
          <p className="text-[11px] text-[#56635A] capitalize truncate">
            {item.categoryLabel}
          </p>

          <button
            type="button"
            onClick={handleOpen}
            className="text-left text-[13px] sm:text-sm font-semibold text-[#18221B] hover:text-[#1E5631] line-clamp-2 leading-snug cursor-pointer"
          >
            {item.title}
          </button>

          {item.rating > 0 && (
            <div className="flex items-center gap-1 text-[11px]">
              <span className="inline-flex items-center gap-0.5 font-semibold text-[#B4690E] tabular-nums">
                <Star className="w-3 h-3 fill-current" />
                {item.rating.toFixed(1)}
              </span>
              {item.reviewCount > 0 && (
                <span className="text-[#86928A] tabular-nums">({item.reviewCount})</span>
              )}
            </div>
          )}

          <p className="text-[11px] text-[#56635A] flex items-center gap-1 truncate">
            {isFarmer ? (
              <Store className="w-3 h-3 text-[#1E5631] shrink-0" />
            ) : (
              <User className="w-3 h-3 text-[#1E5631] shrink-0" />
            )}
            <span className="truncate">{item.sellerName}</span>
          </p>

          <p className="text-[11px] text-[#6B776F] flex items-center gap-1 truncate">
            <MapPin className="w-3 h-3 shrink-0" />
            <span className="truncate">{item.location}</span>
          </p>
        </div>

        {/* Price & Actions */}
        <div className="pt-2 border-t border-[#F1F3EE] space-y-2">
          <div className="space-y-0.5">
            {priceCompare && (
              <div className="flex items-center justify-between gap-1 text-[10px] text-[#56635A] tabular-nums">
                <span className="truncate">
                  Market: <span className={priceCompare.status === 'saving' ? 'line-through' : 'font-mono'}>₹{priceCompare.marketPrice.toLocaleString('en-IN')}/{item.unit}</span>
                </span>
                {priceCompare.status === 'saving' ? (
                  <span className="font-semibold text-[#1E5631] whitespace-nowrap">
                    {marketDiscountPercent > 0 ? `${marketDiscountPercent}% off · ` : ''}Save ₹{priceCompare.diff.toLocaleString('en-IN')}
                  </span>
                ) : priceCompare.status === 'above' ? (
                  <span className="font-medium text-[#B4690E] whitespace-nowrap">
                    +₹{Math.abs(priceCompare.diff).toLocaleString('en-IN')} vs mandi
                  </span>
                ) : (
                  <span className="text-[#56635A] whitespace-nowrap">At market</span>
                )}
              </div>
            )}

            <div className="flex items-baseline justify-between gap-1.5 flex-wrap">
              <div className="flex items-baseline gap-1.5">
                {discountedPrice !== null ? (
                  <>
                    <span className="font-mono text-sm sm:text-base font-bold text-[#B42318] tabular-nums">
                      ₹{discountedPrice.toLocaleString('en-IN')}
                    </span>
                    <span className="font-mono text-[11px] text-[#86928A] line-through tabular-nums">
                      ₹{item.price.toLocaleString('en-IN')}
                    </span>
                  </>
                ) : (
                  <span className="font-mono text-sm sm:text-base font-bold text-[#18221B] tabular-nums">
                    ₹{item.price.toLocaleString('en-IN')}
                  </span>
                )}
                <span className="text-[11px] text-[#56635A]">/{item.unit}</span>
              </div>
              <span className="text-[10px] font-medium text-[#1E5631] tabular-nums whitespace-nowrap">
                {item.stockQty} {item.unit} left
              </span>
            </div>

            {deliveryLabel && (
              <p className="text-[10px] text-[#56635A] flex items-center gap-1 truncate">
                <Truck className="w-3 h-3 text-[#1E5631] shrink-0" />
                <span className="truncate">{deliveryLabel}</span>
              </p>
            )}

            {priceCompare && priceCompare.updatedDate && (
              <p className="text-[10px] text-[#6B776F] truncate">
                {priceCompare.source.split('(')[0].trim()} · {formatMarketDate(priceCompare.updatedDate)}
              </p>
            )}
          </div>

          {isFarmer && item.product ? (
            <div className="space-y-1.5">
              <button
                type="button"
                onClick={() => onAddToCart(item.product!, item.product!.minOrderQty || 1)}
                className="w-full py-2 px-2.5 text-[11px] font-semibold bg-[#1E5631] hover:bg-[#164225] text-white rounded-lg inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap"
              >
                <ShoppingCart className="w-3.5 h-3.5 shrink-0" /> Add to Cart
              </button>
              <div className="grid grid-cols-2 gap-1.5">
                <button
                  type="button"
                  onClick={() => onBuyNow(item.product!)}
                  className="py-1.5 px-2 text-[11px] font-semibold bg-[#E6B34B] hover:bg-[#D9A238] text-[#153B22] rounded-lg inline-flex items-center justify-center gap-1 transition-colors cursor-pointer whitespace-nowrap"
                >
                  <Zap className="w-3 h-3 shrink-0" /> Buy Now
                </button>
                <button
                  type="button"
                  onClick={handleOpen}
                  className="py-1.5 px-2 text-[11px] font-medium text-[#1E5631] bg-[#F4F7F4] hover:bg-[#EAF2EC] rounded-lg transition-colors cursor-pointer whitespace-nowrap"
                >
                  View Details
                </button>
              </div>
            </div>
          ) : item.customerProduct ? (
            <div className="grid grid-cols-2 gap-1.5">
              <button
                type="button"
                onClick={handleOpen}
                className="py-2 px-2 text-[11px] font-semibold bg-[#EAF2EC] hover:bg-[#DCEAE0] text-[#1E5631] rounded-lg transition-colors cursor-pointer whitespace-nowrap"
              >
                View Details
              </button>
              <a
                href={`tel:+91${item.customerProduct.contactNumber}`}
                className="py-2 px-2 text-[11px] font-semibold bg-[#1E5631] hover:bg-[#164225] text-white rounded-lg inline-flex items-center justify-center gap-1 transition-colors whitespace-nowrap"
              >
                <Phone className="w-3 h-3 shrink-0" /> Contact
              </a>
            </div>
          ) : null}
        </div>
      </div>
    </article>
  );
};

export const ProductCardSkeleton: React.FC = () => (
  <div className="bg-white border border-[#E3E6DF] rounded-xl overflow-hidden animate-pulse">
    <div className="aspect-[4/3] bg-[#EAECE6]" />
    <div className="p-3.5 space-y-2.5">
      <div className="h-2.5 w-16 bg-[#EAECE6] rounded" />
      <div className="h-3.5 w-5/6 bg-[#EAECE6] rounded" />
      <div className="h-2.5 w-1/2 bg-[#EAECE6] rounded" />
      <div className="h-2.5 w-2/3 bg-[#EAECE6] rounded" />
      <div className="pt-2 border-t border-[#F1F3EE] space-y-2">
        <div className="h-4 w-20 bg-[#EAECE6] rounded" />
        <div className="grid grid-cols-2 gap-1.5">
          <div className="h-8 bg-[#EAECE6] rounded-lg" />
          <div className="h-8 bg-[#EAECE6] rounded-lg" />
        </div>
      </div>
    </div>
  </div>
);
