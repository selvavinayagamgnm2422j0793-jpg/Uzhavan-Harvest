import React, { useEffect, useMemo, useRef, useState } from 'react';
import { collection, getDocs, limit, orderBy, query } from 'firebase/firestore';
import {
  AlertCircle,
  ArrowRight,
  ChevronLeft,
  ChevronRight,
  MapPin,
  RefreshCw,
  ShieldCheck,
  ShoppingBag,
  Star,
  Store,
  Tag,
  Truck,
} from 'lucide-react';
import { db } from '../firebase';
import { FOOD_CATEGORIES, FOOD_MEDIA_ASSETS } from '../data/foodCategories';
import type { Coupon, CustomerProduct, FarmerProfile, MarketPriceRecord, PlatformSettings, Product, Review } from '../types';
import {
  MarketplaceProductCard,
  ProductCardSkeleton,
  buildUnifiedCatalog,
  type UnifiedCatalogItem,
} from './MarketplaceProductCard';
import { SmartImage } from './SmartImage';

interface AmazonHomepageProps {
  catalogLoaded: boolean;
  catalogError?: string;
  onRetryCatalog?: () => void;
  products: Product[];
  publicCustomerProducts?: CustomerProduct[];
  marketPrices?: MarketPriceRecord[];
  platformSettings?: PlatformSettings;
  canSellProduce?: boolean;
  farmers: FarmerProfile[];
  coupons: Coupon[];
  recentlyViewedIds: string[];
  wishlistIds: string[];
  isAdmin: boolean;
  seedBusy: boolean;
  onQuickSeed: () => void;
  onOpenCategory: (slug: string, options?: { organicOnly?: boolean; subcategory?: string; query?: string }) => void;
  onOpenMarketplace: () => void;
  onOpenFarmers: () => void;
  onOpenAdvisor: () => void;
  onOpenSell: () => void;
  onSelectProduct: (product: Product) => void;
  onSelectCustomerProduct: (cp: CustomerProduct) => void;
  onAddToCart: (product: Product, qty: number) => void;
  onBuyNow: (product: Product) => void;
  onToggleWishlist: (productId: string) => void;
}

const HERO_SLIDES = [
  {
    id: 'direct',
    eyebrow: 'Fresh from Indian Farms',
    title: 'Farm-fresh harvests delivered direct from verified growers.',
    subtitle:
      'Discover approved vegetables, fruits, rice, pulses, spices, and dairy with honest farmer-set prices.',
    cta: 'Shop Now',
    image: FOOD_MEDIA_ASSETS.hero,
    category: 'all',
  },
  {
    id: 'vegetables',
    eyebrow: 'Harvested Daily',
    title: 'Crisp seasonal vegetables & tree-ripened fruits.',
    subtitle:
      'Real-time farm inventory with transparent origin, district, and seller details.',
    cta: 'Shop Vegetables',
    image: FOOD_MEDIA_ASSETS.vegetables,
    category: 'vegetables',
  },
  {
    id: 'grains',
    eyebrow: 'Heirloom Staples',
    title: 'Organic grains, traditional rice & single-origin spices.',
    subtitle:
      'Compare verified sellers and order directly from farming households across India.',
    cta: 'Shop Organic',
    image: FOOD_MEDIA_ASSETS.organic,
    category: 'organic',
  },
];

interface CarouselSectionProps {
  id: string;
  title: string;
  subtitle: string;
  items: UnifiedCatalogItem[];
  marketPrices?: MarketPriceRecord[];
  platformSettings?: PlatformSettings;
  activeCoupon?: Coupon | null;
  showDealDiscount?: boolean;
  wishlistSet: Set<string>;
  onSeeAll: () => void;
  onToggleWishlist: (productId: string) => void;
  onSelectProduct: (product: Product) => void;
  onSelectCustomerProduct: (cp: CustomerProduct) => void;
  onAddToCart: (product: Product, qty: number) => void;
  onBuyNow: (product: Product) => void;
}

const ProductCarouselSection: React.FC<CarouselSectionProps> = ({
  id,
  title,
  subtitle,
  items,
  marketPrices = [],
  platformSettings,
  activeCoupon,
  showDealDiscount = false,
  wishlistSet,
  onSeeAll,
  onToggleWishlist,
  onSelectProduct,
  onSelectCustomerProduct,
  onAddToCart,
  onBuyNow,
}) => {
  const trackRef = useRef<HTMLDivElement | null>(null);

  if (items.length === 0) return null;

  const scrollTrack = (direction: 'left' | 'right') => {
    const el = trackRef.current;
    if (!el) return;
    const step = Math.max(300, el.clientWidth * 0.8);
    el.scrollBy({
      left: direction === 'left' ? -step : step,
      behavior: 'smooth',
    });
  };

  return (
    <section
      id={id}
      className="max-w-[1440px] mx-auto px-3 sm:px-6 space-y-3"
    >
      <div className="bg-white border border-[#E3E6DF] rounded-xl px-4 sm:px-5 py-3 flex flex-wrap items-center justify-between gap-2">
        <div className="min-w-0">
          <h2 className="font-display text-lg sm:text-xl font-semibold text-[#18221B] truncate">
            {title}
          </h2>
          <p className="text-xs text-[#56635A] truncate">{subtitle}</p>
        </div>
        <div className="flex items-center gap-2 shrink-0">
          {items.length > 4 && (
            <div className="hidden md:flex items-center gap-1">
              <button
                type="button"
                onClick={() => scrollTrack('left')}
                aria-label={`Scroll ${title} left`}
                className="w-8 h-8 rounded-lg border border-[#E3E6DF] bg-[#F8F8F5] hover:bg-[#EAF2EC] hover:border-[#1E5631] text-[#18221B] flex items-center justify-center cursor-pointer transition-colors"
              >
                <ChevronLeft className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => scrollTrack('right')}
                aria-label={`Scroll ${title} right`}
                className="w-8 h-8 rounded-lg border border-[#E3E6DF] bg-[#F8F8F5] hover:bg-[#EAF2EC] hover:border-[#1E5631] text-[#18221B] flex items-center justify-center cursor-pointer transition-colors"
              >
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>
          )}
          <button
            type="button"
            onClick={onSeeAll}
            className="text-xs font-semibold text-[#1E5631] hover:underline inline-flex items-center gap-1 cursor-pointer whitespace-nowrap"
          >
            See all <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {/* Horizontal Carousel on Desktop/Tablet, Smooth Swipe on Mobile */}
      <div
        ref={trackRef}
        className="flex gap-3 sm:gap-4 overflow-x-auto pb-2 snap-x snap-mandatory scroll-smooth no-scrollbar"
      >
        {items.map((item) => (
          <div
            key={item.id}
            className="snap-start shrink-0 w-[calc(50%-6px)] sm:w-[calc(33.333%-11px)] lg:w-[calc(25%-12px)] xl:w-[calc(20%-13px)]"
          >
            <MarketplaceProductCard
              item={item}
              marketPrices={marketPrices}
              platformSettings={platformSettings}
              activeCoupon={activeCoupon}
              showDealDiscount={showDealDiscount}
              wishlisted={Boolean(item.product && wishlistSet.has(item.product.id))}
              onToggleWishlist={onToggleWishlist}
              onSelectProduct={onSelectProduct}
              onSelectCustomerProduct={onSelectCustomerProduct}
              onAddToCart={onAddToCart}
              onBuyNow={onBuyNow}
            />
          </div>
        ))}
      </div>
    </section>
  );
};

export const AmazonHomepage: React.FC<AmazonHomepageProps> = ({
  catalogLoaded,
  catalogError = '',
  onRetryCatalog,
  products,
  marketPrices = [],
  platformSettings,
  canSellProduce = true,
  farmers,
  coupons,
  recentlyViewedIds,
  wishlistIds,
  isAdmin,
  seedBusy,
  onQuickSeed,
  onOpenCategory,
  onOpenMarketplace,
  onOpenFarmers,
  onOpenAdvisor,
  onOpenSell,
  onSelectProduct,
  onSelectCustomerProduct,
  onAddToCart,
  onBuyNow,
  onToggleWishlist,
}) => {
  const [heroIdx, setHeroIdx] = useState(0);
  const [recentReviews, setRecentReviews] = useState<Review[]>([]);
  const [allGridCount, setAllGridCount] = useState(20);

  useEffect(() => {
    const timer = setInterval(() => {
      setHeroIdx((prev) => (prev + 1) % HERO_SLIDES.length);
    }, 6500);
    return () => clearInterval(timer);
  }, []);

  useEffect(() => {
    getDocs(query(collection(db, 'reviews'), orderBy('createdAt', 'desc'), limit(6)))
      .then((snap) => setRecentReviews(snap.docs.map((d) => d.data() as Review)))
      .catch(() => setRecentReviews([]));
  }, []);

  const topCoupon = useMemo(
    () => coupons.find((c) => c.active) || null,
    [coupons]
  );

  const wishlistSet = useMemo(() => new Set(wishlistIds), [wishlistIds]);

  const categoryNameBySlug = useMemo(() => {
    const map = new Map<string, string>();
    for (const c of FOOD_CATEGORIES) map.set(c.slug, c.name);
    return map;
  }, []);

  const unifiedCatalog = useMemo(
    () => buildUnifiedCatalog(products, [], categoryNameBySlug),
    [products, categoryNameBySlug]
  );

  // 0. Trending Products (velocity from orders, reviews, and rating)
  const trendingProducts = useMemo(
    () =>
      [...unifiedCatalog]
        .sort(
          (a, b) =>
            b.soldCount * 2 +
            b.reviewCount * 3 +
            b.rating * 5 -
            (a.soldCount * 2 + a.reviewCount * 3 + a.rating * 5)
        )
        .slice(0, 10),
    [unifiedCatalog]
  );

  // 1. Today's Deals (real farmer products eligible for active coupon savings)
  const todaysDeals = useMemo(
    () => unifiedCatalog.filter((item) => item.kind === 'farmer').slice(0, 10),
    [unifiedCatalog]
  );

  // 2. Best Selling Products
  const bestSellers = useMemo(
    () =>
      [...unifiedCatalog]
        .filter((item) => item.kind === 'farmer')
        .sort((a, b) => b.soldCount - a.soldCount || b.rating - a.rating)
        .slice(0, 10),
    [unifiedCatalog]
  );

  // 3. Fresh Vegetables
  const vegetables = useMemo(
    () =>
      unifiedCatalog
        .filter(
          (i) =>
            i.categorySlug === 'vegetables' ||
            i.categoryLabel.toLowerCase().includes('vegetable')
        )
        .slice(0, 10),
    [unifiedCatalog]
  );

  // 4. Fresh Fruits
  const fruits = useMemo(
    () =>
      unifiedCatalog
        .filter(
          (i) =>
            i.categorySlug === 'fruits' ||
            i.categoryLabel.toLowerCase().includes('fruit')
        )
        .slice(0, 10),
    [unifiedCatalog]
  );

  // 5. Rice and Grains
  const riceAndGrains = useMemo(
    () =>
      unifiedCatalog
        .filter((i) => {
          const cat = i.categoryLabel.toLowerCase();
          const title = i.title.toLowerCase();
          return (
            i.categorySlug === 'grains' ||
            cat.includes('grain') ||
            cat.includes('rice') ||
            cat.includes('cereal') ||
            title.includes('rice') ||
            title.includes('paddy')
          );
        })
        .slice(0, 10),
    [unifiedCatalog]
  );

  // 6. Organic Products
  const organicProducts = useMemo(
    () => unifiedCatalog.filter((i) => i.organic).slice(0, 10),
    [unifiedCatalog]
  );

  // 7. Pulses and Cereals
  const pulsesAndCereals = useMemo(
    () =>
      unifiedCatalog
        .filter((i) => {
          const cat = i.categoryLabel.toLowerCase();
          return (
            i.categorySlug === 'pulses' ||
            cat.includes('pulse') ||
            cat.includes('legume') ||
            cat.includes('cereal') ||
            cat.includes('millet')
          );
        })
        .slice(0, 10),
    [unifiedCatalog]
  );

  // 8. Spices and Masala
  const spicesAndMasala = useMemo(
    () =>
      unifiedCatalog
        .filter((i) => {
          const cat = i.categoryLabel.toLowerCase();
          return (
            i.categorySlug === 'spices' ||
            cat.includes('spice') ||
            cat.includes('masala')
          );
        })
        .slice(0, 10),
    [unifiedCatalog]
  );

  // 9. Direct from Farmers (prioritizes approved member/farmer community listings & verified farms)
  const directFromFarmers = useMemo(() => {
    const memberFirst = [
      ...unifiedCatalog.filter((i) => i.kind === 'customer'),
      ...unifiedCatalog.filter((i) => i.kind === 'farmer'),
    ];
    return memberFirst.slice(0, 10);
  }, [unifiedCatalog]);

  // 10. Recently Added Products
  const recentlyAdded = useMemo(
    () =>
      [...unifiedCatalog]
        .sort((a, b) => b.createdAtMs - a.createdAtMs)
        .slice(0, 10),
    [unifiedCatalog]
  );

  // 11. Recommended Products (combines recently viewed + highest rated)
  const recommendedProducts = useMemo(() => {
    const viewedSet = new Set(recentlyViewedIds);
    const viewedItems = recentlyViewedIds
      .map((id) => unifiedCatalog.find((item) => item.product?.id === id))
      .filter(Boolean) as UnifiedCatalogItem[];
    const topRated = [...unifiedCatalog]
      .filter((item) => !item.product || !viewedSet.has(item.product.id))
      .sort((a, b) => b.rating - a.rating || b.soldCount - a.soldCount);
    return [...viewedItems, ...topRated].slice(0, 10);
  }, [unifiedCatalog, recentlyViewedIds]);

  const slide = HERO_SLIDES[heroIdx];

  return (
    <div className="space-y-6 pb-16 bg-[#F2F4EF]">
      {/* Compact Green Hero Banner so real products show immediately above/at the fold */}
      <section className="relative bg-[#153B22]">
        <div className="relative h-[260px] sm:h-[310px] lg:h-[350px] overflow-hidden">
          <SmartImage
            src={slide.image}
            alt={slide.title}
            className="w-full h-full object-cover transition-opacity duration-500"
          />
          <div className="absolute inset-0 bg-gradient-to-r from-[#0F2A18]/92 via-[#0F2A18]/60 to-transparent" />
          <div className="absolute inset-0 max-w-[1440px] mx-auto px-4 sm:px-8 flex items-center">
            <div className="max-w-xl space-y-3 text-white">
              <p className="text-xs font-semibold text-[#F6D37C]">
                {slide.eyebrow}
              </p>
              <h1 className="font-display text-2xl sm:text-4xl font-bold leading-tight [text-wrap:balance]">
                {slide.title}
              </h1>
              <p className="text-xs sm:text-sm text-white/90 leading-relaxed max-w-lg hidden sm:block">
                {slide.subtitle}
              </p>
              <div className="flex flex-wrap items-center gap-2.5 pt-1">
                <button
                  type="button"
                  onClick={() =>
                    slide.category === 'all'
                      ? onOpenMarketplace()
                      : onOpenCategory(slide.category, {
                          organicOnly: slide.category === 'organic',
                        })
                  }
                  className="inline-flex items-center gap-2 px-5 py-2.5 bg-[#E6B34B] hover:bg-[#D9A238] text-[#153B22] text-xs sm:text-sm font-bold rounded-lg transition-colors cursor-pointer"
                >
                  {slide.cta} <ArrowRight className="w-4 h-4" />
                </button>
                {canSellProduce ? (
                  <button
                    type="button"
                    onClick={onOpenSell}
                    className="px-4 py-2.5 bg-white/15 hover:bg-white/25 text-white border border-white/30 text-xs sm:text-sm font-semibold rounded-lg transition-colors cursor-pointer"
                  >
                    Sell as Farmer
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={onOpenFarmers}
                    className="px-4 py-2.5 bg-white/15 hover:bg-white/25 text-white border border-white/30 text-xs sm:text-sm font-semibold rounded-lg transition-colors cursor-pointer"
                  >
                    Meet Farmers
                  </button>
                )}
              </div>
            </div>
          </div>

          <button
            type="button"
            aria-label="Previous banner"
            onClick={() =>
              setHeroIdx((i) => (i - 1 + HERO_SLIDES.length) % HERO_SLIDES.length)
            }
            className="absolute left-2 sm:left-3 top-1/2 -translate-y-1/2 w-8 h-8 rounded-full bg-black/35 hover:bg-black/55 text-white flex items-center justify-center cursor-pointer"
          >
            <ChevronLeft className="w-4 h-4" />
          </button>
          <button
            type="button"
            aria-label="Next banner"
            onClick={() => setHeroIdx((i) => (i + 1) % HERO_SLIDES.length)}
            className="absolute right-2 sm:right-3 top-1/2 -translate-y-1/2 w-8 h-8 rounded-full bg-black/35 hover:bg-black/55 text-white flex items-center justify-center cursor-pointer"
          >
            <ChevronRight className="w-4 h-4" />
          </button>
        </div>

        {/* Trust Strip */}
        <div className="bg-white border-b border-[#E3E6DF]">
          <div className="max-w-[1440px] mx-auto px-4 sm:px-6 py-2.5 grid grid-cols-2 lg:grid-cols-4 gap-3 text-xs text-[#18221B]">
            <div className="flex items-center gap-2">
              <ShieldCheck className="w-4 h-4 text-[#1E5631] shrink-0" />
              <span className="font-medium truncate">Admin-Approved Quality</span>
            </div>
            <div className="flex items-center gap-2">
              <Store className="w-4 h-4 text-[#1E5631] shrink-0" />
              <span className="font-medium truncate">Direct from Farmers</span>
            </div>
            <div className="flex items-center gap-2">
              <Truck className="w-4 h-4 text-[#1E5631] shrink-0" />
              <span className="font-medium truncate">Pan-India PIN Delivery</span>
            </div>
            <div className="flex items-center gap-2">
              <Tag className="w-4 h-4 text-[#1E5631] shrink-0" />
              <span className="font-medium truncate">
                {topCoupon
                  ? `Code ${topCoupon.code} · ${topCoupon.discountPercent}% off`
                  : 'Fair Farmer Pricing'}
              </span>
            </div>
          </div>
        </div>
      </section>

      {/* Loading Skeletons */}
      {!catalogLoaded ? (
        <section className="max-w-[1440px] mx-auto px-3 sm:px-6 space-y-4">
          <div className="h-12 bg-white border border-[#E3E6DF] rounded-xl animate-pulse" />
          <div className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-4 2xl:grid-cols-5 gap-3 sm:gap-4">
            {Array.from({ length: 5 }).map((_, idx) => (
              <ProductCardSkeleton key={idx} />
            ))}
          </div>
        </section>
      ) : catalogError && unifiedCatalog.length === 0 ? (
        <section className="max-w-[1440px] mx-auto px-3 sm:px-6">
          <div className="bg-white border border-[#FECDCA] rounded-xl p-10 text-center space-y-4">
            <AlertCircle className="w-9 h-9 text-[#B42318] mx-auto" />
            <h2 className="font-display text-xl sm:text-2xl font-semibold text-[#18221B]">
              Unable to load products right now
            </h2>
            <p className="text-sm text-[#56635A] max-w-md mx-auto">
              {catalogError}
            </p>
            {onRetryCatalog && (
              <button
                type="button"
                onClick={onRetryCatalog}
                className="inline-flex items-center gap-1.5 px-5 py-2.5 bg-[#1E5631] hover:bg-[#164225] text-white text-sm font-semibold rounded-lg cursor-pointer"
              >
                <RefreshCw className="w-4 h-4" /> Retry loading
              </button>
            )}
          </div>
        </section>
      ) : unifiedCatalog.length === 0 ? (
        <section className="max-w-[1440px] mx-auto px-3 sm:px-6">
          <div className="bg-white border border-[#E3E6DF] rounded-xl p-10 text-center space-y-4">
            <ShoppingBag className="w-9 h-9 text-[#1E5631]/60 mx-auto" />
            <h2 className="font-display text-xl sm:text-2xl font-semibold text-[#18221B]">
              No approved agricultural products are listed yet
            </h2>
            <p className="text-sm text-[#56635A] max-w-md mx-auto">
              {isAdmin
                ? 'Populate the starter catalog to activate approved farm listings, categories, and coupons.'
                : 'Verified farmers can submit fresh harvests for Admin approval from their Farmer Dashboard.'}
            </p>
            {isAdmin ? (
              <button
                type="button"
                disabled={seedBusy}
                onClick={onQuickSeed}
                className="px-5 py-2.5 bg-[#1E5631] hover:bg-[#164225] text-white text-sm font-semibold rounded-lg disabled:opacity-60 cursor-pointer"
              >
                {seedBusy ? 'Populating...' : 'Populate starter catalog'}
              </button>
            ) : canSellProduce ? (
              <button
                type="button"
                onClick={onOpenSell}
                className="px-5 py-2.5 bg-[#1E5631] hover:bg-[#164225] text-white text-sm font-semibold rounded-lg cursor-pointer"
              >
                Register as Farmer
              </button>
            ) : null}
          </div>
        </section>
      ) : (
        <>
          {/* 1. Trending Products */}
          <ProductCarouselSection
            id="trending-products"
            title="Trending Products"
            subtitle="Popular fresh harvests gaining interest from buyers today"
            items={trendingProducts}
            marketPrices={marketPrices}
            platformSettings={platformSettings}
            activeCoupon={topCoupon}
            showDealDiscount={Boolean(topCoupon)}
            wishlistSet={wishlistSet}
            onSeeAll={onOpenMarketplace}
            onToggleWishlist={onToggleWishlist}
            onSelectProduct={onSelectProduct}
            onSelectCustomerProduct={onSelectCustomerProduct}
            onAddToCart={onAddToCart}
            onBuyNow={onBuyNow}
          />

          {/* 2. Best Selling Products */}
          <ProductCarouselSection
            id="best-sellers"
            title="Best Selling Products"
            subtitle="Most ordered produce across Uzhavan Harvest households"
            items={bestSellers}
            marketPrices={marketPrices}
            platformSettings={platformSettings}
            wishlistSet={wishlistSet}
            onSeeAll={onOpenMarketplace}
            onToggleWishlist={onToggleWishlist}
            onSelectProduct={onSelectProduct}
            onSelectCustomerProduct={onSelectCustomerProduct}
            onAddToCart={onAddToCart}
            onBuyNow={onBuyNow}
          />

          {/* Shop by Category Compact Visual Grid */}
          <section className="max-w-[1440px] mx-auto px-3 sm:px-6 space-y-3">
            <div className="flex items-end justify-between gap-2">
              <h2 className="font-display text-lg sm:text-xl font-semibold text-[#18221B]">
                Shop by Category
              </h2>
              <button
                type="button"
                onClick={onOpenMarketplace}
                className="text-xs font-semibold text-[#1E5631] hover:underline cursor-pointer"
              >
                Browse all
              </button>
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6 gap-3">
              {FOOD_CATEGORIES.map((cat) => (
                <button
                  key={cat.slug}
                  type="button"
                  onClick={() =>
                    onOpenCategory(cat.slug, { organicOnly: cat.slug === 'organic' })
                  }
                  className="group bg-white border border-[#E3E6DF] rounded-xl overflow-hidden text-left hover:border-[#1E5631] transition-colors cursor-pointer"
                >
                  <div className="aspect-[4/3] bg-[#F4F6F2] overflow-hidden">
                    <SmartImage
                      src={cat.imageUrl}
                      alt={cat.name}
                      fallbackLabel={cat.name}
                      category={cat.slug || cat.name}
                      className="w-full h-full object-cover group-hover:scale-[1.06] transition-transform duration-300"
                    />
                  </div>
                  <p className="p-2 text-[11px] font-semibold text-[#18221B] truncate group-hover:text-[#1E5631]">
                    {cat.name}
                  </p>
                </button>
              ))}
            </div>
          </section>

          {/* 3. Fresh Vegetables */}
          <ProductCarouselSection
            id="fresh-vegetables"
            title="Fresh Vegetables"
            subtitle="Crisp tomatoes, onions, leafy greens, and seasonal farm vegetables"
            items={vegetables}
            marketPrices={marketPrices}
            platformSettings={platformSettings}
            wishlistSet={wishlistSet}
            onSeeAll={() => onOpenCategory('vegetables')}
            onToggleWishlist={onToggleWishlist}
            onSelectProduct={onSelectProduct}
            onSelectCustomerProduct={onSelectCustomerProduct}
            onAddToCart={onAddToCart}
            onBuyNow={onBuyNow}
          />

          {/* 4. Fresh Fruits */}
          <ProductCarouselSection
            id="fresh-fruits"
            title="Fresh Fruits"
            subtitle="Naturally ripened mangoes, bananas, citrus, and tender coconuts"
            items={fruits}
            marketPrices={marketPrices}
            platformSettings={platformSettings}
            wishlistSet={wishlistSet}
            onSeeAll={() => onOpenCategory('fruits')}
            onToggleWishlist={onToggleWishlist}
            onSelectProduct={onSelectProduct}
            onSelectCustomerProduct={onSelectCustomerProduct}
            onAddToCart={onAddToCart}
            onBuyNow={onBuyNow}
          />

          {/* 5. Rice and Grains */}
          <ProductCarouselSection
            id="rice-and-grains"
            title="Rice and Grains"
            subtitle="Heirloom rice varieties, paddy, millets, and farm staples"
            items={riceAndGrains}
            marketPrices={marketPrices}
            platformSettings={platformSettings}
            wishlistSet={wishlistSet}
            onSeeAll={() => onOpenCategory('grains')}
            onToggleWishlist={onToggleWishlist}
            onSelectProduct={onSelectProduct}
            onSelectCustomerProduct={onSelectCustomerProduct}
            onAddToCart={onAddToCart}
            onBuyNow={onBuyNow}
          />

          {/* 6. Organic Products */}
          <ProductCarouselSection
            id="organic-products"
            title="Organic Products"
            subtitle="Chemical-free harvests, raw honey, jaggery, and cold-pressed oils"
            items={organicProducts}
            marketPrices={marketPrices}
            platformSettings={platformSettings}
            wishlistSet={wishlistSet}
            onSeeAll={() => onOpenCategory('organic', { organicOnly: true })}
            onToggleWishlist={onToggleWishlist}
            onSelectProduct={onSelectProduct}
            onSelectCustomerProduct={onSelectCustomerProduct}
            onAddToCart={onAddToCart}
            onBuyNow={onBuyNow}
          />

          {/* 7. Pulses and Cereals */}
          <ProductCarouselSection
            id="pulses-and-cereals"
            title="Pulses and Cereals"
            subtitle="Protein-rich dals, grams, groundnuts, and whole cereals"
            items={pulsesAndCereals}
            marketPrices={marketPrices}
            platformSettings={platformSettings}
            wishlistSet={wishlistSet}
            onSeeAll={() => onOpenCategory('pulses')}
            onToggleWishlist={onToggleWishlist}
            onSelectProduct={onSelectProduct}
            onSelectCustomerProduct={onSelectCustomerProduct}
            onAddToCart={onAddToCart}
            onBuyNow={onBuyNow}
          />

          {/* 8. Spices and Masala */}
          <ProductCarouselSection
            id="spices-and-masala"
            title="Spices and Masala"
            subtitle="Sun-cured turmeric, pepper, cardamom, and whole aromatic spices"
            items={spicesAndMasala}
            marketPrices={marketPrices}
            platformSettings={platformSettings}
            wishlistSet={wishlistSet}
            onSeeAll={() => onOpenCategory('spices')}
            onToggleWishlist={onToggleWishlist}
            onSelectProduct={onSelectProduct}
            onSelectCustomerProduct={onSelectCustomerProduct}
            onAddToCart={onAddToCart}
            onBuyNow={onBuyNow}
          />

          {/* 9. Fresh From Farmers */}
          <ProductCarouselSection
            id="fresh-from-farmers"
            title="Fresh From Farmers"
            subtitle="Admin-approved harvests directly from verified farmers"
            items={directFromFarmers}
            marketPrices={marketPrices}
            platformSettings={platformSettings}
            wishlistSet={wishlistSet}
            onSeeAll={onOpenMarketplace}
            onToggleWishlist={onToggleWishlist}
            onSelectProduct={onSelectProduct}
            onSelectCustomerProduct={onSelectCustomerProduct}
            onAddToCart={onAddToCart}
            onBuyNow={onBuyNow}
          />

          {/* 10. Recommended Products */}
          <ProductCarouselSection
            id="recommended-products"
            title="Recommended Products"
            subtitle="Top-rated picks and harvests based on your browsing history"
            items={recommendedProducts}
            marketPrices={marketPrices}
            platformSettings={platformSettings}
            wishlistSet={wishlistSet}
            onSeeAll={onOpenMarketplace}
            onToggleWishlist={onToggleWishlist}
            onSelectProduct={onSelectProduct}
            onSelectCustomerProduct={onSelectCustomerProduct}
            onAddToCart={onAddToCart}
            onBuyNow={onBuyNow}
          />

          {/* 11. Recently Added Products */}
          <ProductCarouselSection
            id="recently-added"
            title="Recently Added Products"
            subtitle="Freshly approved harvests newly listed on Uzhavan Harvest"
            items={recentlyAdded}
            marketPrices={marketPrices}
            platformSettings={platformSettings}
            wishlistSet={wishlistSet}
            onSeeAll={onOpenMarketplace}
            onToggleWishlist={onToggleWishlist}
            onSelectProduct={onSelectProduct}
            onSelectCustomerProduct={onSelectCustomerProduct}
            onAddToCart={onAddToCart}
            onBuyNow={onBuyNow}
          />

          {/* 12. Today's Deals (active coupon savings) */}
          {topCoupon && (
            <ProductCarouselSection
              id="todays-deals"
              title="Today's Deals"
              subtitle={`Apply coupon ${topCoupon.code} at checkout for ${topCoupon.discountPercent}% off`}
              items={todaysDeals}
              marketPrices={marketPrices}
            platformSettings={platformSettings}
              activeCoupon={topCoupon}
              showDealDiscount
              wishlistSet={wishlistSet}
              onSeeAll={onOpenMarketplace}
              onToggleWishlist={onToggleWishlist}
              onSelectProduct={onSelectProduct}
              onSelectCustomerProduct={onSelectCustomerProduct}
              onAddToCart={onAddToCart}
              onBuyNow={onBuyNow}
            />
          )}

          {/* 13. All Approved Products — Full Responsive Marketplace Grid */}
          <section
            id="all-approved-products"
            className="max-w-[1440px] mx-auto px-3 sm:px-6 space-y-3"
          >
            <div className="bg-white border border-[#E3E6DF] rounded-xl px-4 sm:px-5 py-3 flex flex-wrap items-center justify-between gap-2">
              <div className="min-w-0">
                <h2 className="font-display text-lg sm:text-xl font-semibold text-[#18221B]">
                  All Approved Products
                </h2>
                <p className="text-xs text-[#56635A] tabular-nums">
                  Showing {Math.min(allGridCount, unifiedCatalog.length)} of {unifiedCatalog.length} in-stock approved listings
                </p>
              </div>
              <button
                type="button"
                onClick={onOpenMarketplace}
                className="text-xs font-semibold text-[#1E5631] hover:underline inline-flex items-center gap-1 cursor-pointer whitespace-nowrap"
              >
                Filter &amp; sort all <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 gap-3 sm:gap-4">
              {unifiedCatalog.slice(0, allGridCount).map((item) => (
                <MarketplaceProductCard
                  key={`grid_${item.id}`}
                  item={item}
                  marketPrices={marketPrices}
            platformSettings={platformSettings}
                  activeCoupon={topCoupon}
                  wishlisted={Boolean(item.product && wishlistSet.has(item.product.id))}
                  onToggleWishlist={onToggleWishlist}
                  onSelectProduct={onSelectProduct}
                  onSelectCustomerProduct={onSelectCustomerProduct}
                  onAddToCart={onAddToCart}
                  onBuyNow={onBuyNow}
                />
              ))}
            </div>
            {allGridCount < unifiedCatalog.length && (
              <div className="text-center pt-2">
                <button
                  type="button"
                  onClick={() => setAllGridCount((n) => n + 20)}
                  className="px-6 py-2.5 text-xs font-semibold bg-white border border-[#E3E6DF] hover:border-[#1E5631] hover:text-[#1E5631] text-[#18221B] rounded-lg transition-colors cursor-pointer"
                >
                  Load more products ({unifiedCatalog.length - allGridCount} remaining)
                </button>
              </div>
            )}
          </section>
        </>
      )}

      {/* Dual Promotional Row (Sell Produce + AI Crop Advisor) */}
      <section className="max-w-[1440px] mx-auto px-3 sm:px-6 grid grid-cols-1 md:grid-cols-2 gap-4">
        <div className="bg-[#183D24] text-white rounded-xl p-6 flex flex-col justify-between gap-3">
          {canSellProduce ? (
            <>
              <div className="space-y-1.5">
                <p className="text-xs font-semibold text-[#F6D37C]">
                  Verified Farmer Marketplace
                </p>
                <h3 className="font-display text-xl sm:text-2xl font-bold">
                  Are you a farmer? Sell your harvest directly
                </h3>
                <p className="text-xs sm:text-sm text-white/85 max-w-md">
                  Only verified farmers can list and manage products. Set your own selling price; every listing goes live after Admin approval.
                </p>
              </div>
              <button
                type="button"
                onClick={onOpenSell}
                className="self-start px-4 py-2 bg-[#E6B34B] hover:bg-[#D9A238] text-[#153B22] text-xs font-bold rounded-lg cursor-pointer"
              >
                Farmer Portal
              </button>
            </>
          ) : (
            <>
              <div className="space-y-1.5">
                <p className="text-xs font-semibold text-[#F6D37C]">
                  Direct From Verified Farms
                </p>
                <h3 className="font-display text-xl sm:text-2xl font-bold">
                  Shop fresh, Admin-approved harvests
                </h3>
                <p className="text-xs sm:text-sm text-white/85 max-w-md">
                  Every product on Uzhavan Harvest is listed by verified farmers and reviewed by Admin before delivery to your doorstep.
                </p>
              </div>
              <button
                type="button"
                onClick={onOpenMarketplace}
                className="self-start px-4 py-2 bg-[#E6B34B] hover:bg-[#D9A238] text-[#153B22] text-xs font-bold rounded-lg cursor-pointer"
              >
                Browse All Products
              </button>
            </>
          )}
        </div>

        <div className="bg-white border border-[#E3E6DF] rounded-xl p-6 flex flex-col justify-between gap-3">
          <div className="space-y-1.5">
            <p className="text-xs font-semibold text-[#1E5631]">
              Tamil &amp; English Crop Guidance
            </p>
            <h3 className="font-display text-xl sm:text-2xl font-bold text-[#18221B]">
              Get seasonal advice from the AI Crop Advisor
            </h3>
            <p className="text-xs sm:text-sm text-[#56635A] max-w-md">
              Ask about soil care, pest management, and crop planning tailored to your district.
            </p>
          </div>
          <button
            type="button"
            onClick={onOpenAdvisor}
            className="self-start px-4 py-2 bg-[#1E5631] hover:bg-[#164225] text-white text-xs font-semibold rounded-lg cursor-pointer"
          >
            Open Crop Advisor
          </button>
        </div>
      </section>

      {/* Featured Verified Farmers */}
      {farmers.length > 0 && (
        <section className="max-w-[1440px] mx-auto px-3 sm:px-6 space-y-3">
          <div className="bg-white border border-[#E3E6DF] rounded-xl px-4 sm:px-5 py-3 flex items-center justify-between gap-2">
            <div>
              <h2 className="font-display text-lg sm:text-xl font-semibold text-[#18221B]">
                Featured Verified Farmers
              </h2>
              <p className="text-xs text-[#56635A]">Independent growers cultivating fresh seasonal produce</p>
            </div>
            <button
              type="button"
              onClick={onOpenFarmers}
              className="text-xs font-semibold text-[#1E5631] hover:underline cursor-pointer whitespace-nowrap"
            >
              Meet all farmers →
            </button>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            {farmers.slice(0, 3).map((farm) => (
              <article
                key={farm.id}
                onClick={onOpenFarmers}
                className="bg-white border border-[#E3E6DF] rounded-xl overflow-hidden hover:border-[#1E5631] transition-colors cursor-pointer"
              >
                <div className="aspect-[16/9] bg-[#F4F6F2] overflow-hidden">
                  <SmartImage src={farm.imageUrl} alt={farm.farmName} className="w-full h-full object-cover" />
                </div>
                <div className="p-4 space-y-1">
                  <h3 className="font-display text-base font-semibold text-[#18221B]">{farm.farmName}</h3>
                  <p className="text-xs text-[#56635A]">{farm.farmerName} · {farm.specialty}</p>
                  <p className="text-[11px] text-[#56635A] inline-flex items-center gap-1">
                    <MapPin className="w-3 h-3 text-[#1E5631]" /> {farm.location}
                  </p>
                </div>
              </article>
            ))}
          </div>
        </section>
      )}

      {/* Real Firestore Customer Reviews */}
      {recentReviews.length > 0 && (
        <section className="max-w-[1440px] mx-auto px-3 sm:px-6 space-y-3">
          <h2 className="font-display text-lg sm:text-xl font-semibold text-[#18221B]">
            Verified Customer Reviews
          </h2>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            {recentReviews.slice(0, 3).map((rev) => (
              <article key={rev.id} className="bg-white border border-[#E3E6DF] rounded-xl p-5 space-y-2">
                <div className="flex items-center gap-0.5 text-[#B4690E]">
                  {Array.from({ length: Math.min(5, Math.max(1, rev.rating)) }).map((_, idx) => (
                    <Star key={idx} className="w-3.5 h-3.5 fill-current" />
                  ))}
                </div>
                <p className="text-sm text-[#18221B] line-clamp-3">&ldquo;{rev.comment}&rdquo;</p>
                <p className="text-xs text-[#56635A] font-medium">— {rev.customerName}</p>
              </article>
            ))}
          </div>
        </section>
      )}
    </div>
  );
};
