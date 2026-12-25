import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  ArrowRight,
  Layers,
  LayoutGrid,
  List,
  RefreshCw,
  Search,
  ShoppingBag,
  SlidersHorizontal,
  Tag,
  X,
} from 'lucide-react';
import type { MergedIndiaLocations } from '../data/indiaLocations';
import { FOOD_CATEGORIES } from '../data/foodCategories';
import type { Category, Coupon, CustomerProduct, MarketPriceRecord, PlatformSettings, Product } from '../types';
import {
  MarketplaceProductCard,
  ProductCardSkeleton,
  buildUnifiedCatalog,
} from './MarketplaceProductCard';

interface CustomerMarketplacePanelProps {
  loading: boolean;
  error?: string;
  onRetry?: () => void;
  products: Product[];
  customerProducts?: CustomerProduct[];
  marketPrices?: MarketPriceRecord[];
  platformSettings?: PlatformSettings;
  categories: Category[];
  coupons?: Coupon[];
  indiaLocations: MergedIndiaLocations;
  wishlistedIds: Set<string>;
  onToggleWishlist: (productId: string) => void;
  onAddToCart: (product: Product, qty: number) => void;
  onBuyNow: (product: Product) => void;
  onSelectProduct: (product: Product) => void;
  onSelectCustomerProduct: (cp: CustomerProduct) => void;
  stats?: {
    totalOrders: number;
    activeDeliveries: number;
    cartCount: number;
    wishlistCount: number;
  };
  greetingName?: string;
  initialCategory?: string;
  showPromotions?: boolean;
}

export const CustomerMarketplacePanel: React.FC<CustomerMarketplacePanelProps> = ({
  loading,
  error = '',
  onRetry,
  products,
  marketPrices = [],
  platformSettings,
  categories,
  coupons = [],
  indiaLocations,
  wishlistedIds,
  onToggleWishlist,
  onAddToCart,
  onBuyNow,
  onSelectProduct,
  onSelectCustomerProduct,
  stats,
  greetingName,
  initialCategory,
  showPromotions = true,
}) => {
  const [search, setSearch] = useState('');
  const [categoryFilter, setCategoryFilter] = useState(initialCategory || 'all');
  const [stateFilter, setStateFilter] = useState('');
  const [districtFilter, setDistrictFilter] = useState('');
  const [priceRange, setPriceRange] = useState<'all' | 'under100' | '100to500' | '500to1000' | 'over1000'>('all');
  const [minRating, setMinRating] = useState<number>(0);
  const [organicOnly, setOrganicOnly] = useState(false);
  const [viewMode, setViewMode] = useState<'grid' | 'list' | 'category'>('grid');
  const [visibleCount, setVisibleCount] = useState(20);
  const [sortBy, setSortBy] = useState<'newest' | 'popular' | 'rating' | 'price_asc' | 'price_desc'>('popular');
  const [filtersOpen, setFiltersOpen] = useState(false);

  useEffect(() => {
    setCategoryFilter(initialCategory || 'all');
  }, [initialCategory]);

  const topCoupon = useMemo(() => coupons.find((c) => c.active) || null, [coupons]);

  const categoryNameBySlug = useMemo(() => {
    const map = new Map<string, string>();
    for (const c of FOOD_CATEGORIES) map.set(c.slug, c.name);
    for (const c of categories) map.set(c.slug, c.name);
    return map;
  }, [categories]);

  const allItems = useMemo(
    () => buildUnifiedCatalog(products, [], categoryNameBySlug),
    [products, categoryNameBySlug]
  );

  const categoryOptions = useMemo(() => {
    const names = new Set<string>();
    for (const c of FOOD_CATEGORIES) names.add(c.name);
    for (const c of categories) names.add(c.name);
    for (const item of allItems) {
      if (item.categoryLabel) names.add(item.categoryLabel);
    }
    return Array.from(names).sort((a, b) => a.localeCompare(b));
  }, [categories, allItems]);

  const categoryCounts = useMemo(() => {
    const counts = new Map<string, number>();
    for (const item of allItems) {
      const key = item.categoryLabel;
      if (key) counts.set(key, (counts.get(key) || 0) + 1);
    }
    return counts;
  }, [allItems]);

  const activeCategoryTabs = useMemo(
    () =>
      Array.from(categoryCounts.entries())
        .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])),
    [categoryCounts]
  );

  const activeStates = useMemo(
    () => indiaLocations.states.filter((s) => s.isActive),
    [indiaLocations.states]
  );

  const selectedStateObj = useMemo(
    () => activeStates.find((s) => s.stateName === stateFilter),
    [activeStates, stateFilter]
  );

  const availableDistricts = useMemo(() => {
    if (!selectedStateObj) return [];
    return (indiaLocations.districtsByState.get(selectedStateObj.stateId) || []).filter(
      (d) => d.isActive
    );
  }, [indiaLocations.districtsByState, selectedStateObj]);

  const filteredItems = useMemo(() => {
    const q = search.trim().toLowerCase();
    const list = allItems.filter((item) => {
      if (
        categoryFilter !== 'all' &&
        item.categoryLabel.toLowerCase() !== categoryFilter.toLowerCase() &&
        item.categorySlug.toLowerCase() !== categoryFilter.toLowerCase()
      ) {
        return false;
      }
      if (organicOnly && !item.organic) return false;
      if (stateFilter) {
        const matchesState =
          item.state.toLowerCase() === stateFilter.toLowerCase() ||
          item.location.toLowerCase().includes(stateFilter.toLowerCase());
        if (!matchesState) return false;
      }
      if (districtFilter) {
        const matchesDist =
          item.district.toLowerCase() === districtFilter.toLowerCase() ||
          item.location.toLowerCase().includes(districtFilter.toLowerCase());
        if (!matchesDist) return false;
      }
      if (priceRange === 'under100' && item.price >= 100) return false;
      if (priceRange === '100to500' && (item.price < 100 || item.price > 500)) return false;
      if (priceRange === '500to1000' && (item.price < 500 || item.price > 1000)) return false;
      if (priceRange === 'over1000' && item.price <= 1000) return false;
      if (minRating > 0 && item.rating < minRating) return false;

      if (q) {
        return (
          item.title.toLowerCase().includes(q) ||
          item.categoryLabel.toLowerCase().includes(q) ||
          item.sellerName.toLowerCase().includes(q) ||
          item.location.toLowerCase().includes(q)
        );
      }
      return true;
    });

    const sorted = [...list];
    if (sortBy === 'price_asc') {
      sorted.sort((a, b) => a.price - b.price);
    } else if (sortBy === 'price_desc') {
      sorted.sort((a, b) => b.price - a.price);
    } else if (sortBy === 'rating') {
      sorted.sort((a, b) => b.rating - a.rating);
    } else if (sortBy === 'popular') {
      sorted.sort((a, b) => b.soldCount - a.soldCount || b.rating - a.rating);
    } else {
      sorted.sort((a, b) => b.createdAtMs - a.createdAtMs);
    }
    return sorted;
  }, [allItems, search, categoryFilter, organicOnly, stateFilter, districtFilter, priceRange, minRating, sortBy]);

  const displayedItems = filteredItems.slice(0, visibleCount);

  const groupedByCategory = useMemo(() => {
    const groups = new Map<string, typeof filteredItems>();
    for (const item of filteredItems) {
      const label = item.categoryLabel || 'Other';
      const arr = groups.get(label) || [];
      arr.push(item);
      groups.set(label, arr);
    }
    return Array.from(groups.entries()).sort(
      (a, b) => b[1].length - a[1].length || a[0].localeCompare(b[0])
    );
  }, [filteredItems]);

  const hasFilters = Boolean(
    search.trim() ||
      categoryFilter !== 'all' ||
      organicOnly ||
      stateFilter ||
      districtFilter ||
      priceRange !== 'all' ||
      minRating > 0
  );

  const trendingItems = useMemo(
    () =>
      [...allItems]
        .sort(
          (a, b) =>
            b.soldCount * 2 +
            b.reviewCount * 3 +
            b.rating * 5 -
            (a.soldCount * 2 + a.reviewCount * 3 + a.rating * 5)
        )
        .slice(0, 6),
    [allItems]
  );

  const recommendedItems = useMemo(
    () =>
      [...allItems]
        .sort((a, b) => b.rating - a.rating || b.createdAtMs - a.createdAtMs)
        .slice(0, 6),
    [allItems]
  );

  const clearAllFilters = () => {
    setSearch('');
    setCategoryFilter('all');
    setOrganicOnly(false);
    setStateFilter('');
    setDistrictFilter('');
    setPriceRange('all');
    setMinRating(0);
    setSortBy('popular');
    setVisibleCount(20);
  };

  return (
    <div className="space-y-5">
      {/* Header + Welcome */}
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-[#E3E6DF] pb-4">
        <div className="space-y-1">
          <h2 className="font-display text-2xl sm:text-3xl font-semibold text-[#18221B]">
            {greetingName ? `Welcome, ${greetingName}` : 'Uzhavan Harvest Marketplace'}
          </h2>
          <p className="text-sm text-[#56635A]">
            Approved, in-stock harvests directly from verified Indian farmers.
          </p>
        </div>
      </div>

      {/* Compact Live KPI Strip */}
      {stats && (
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
          {[
            { label: 'Available Products', value: loading ? '—' : allItems.length },
            { label: 'My Orders', value: stats.totalOrders },
            { label: 'Active Deliveries', value: stats.activeDeliveries },
            { label: 'Saved Wishlist', value: stats.wishlistCount },
          ].map((kpi) => (
            <div
              key={kpi.label}
              className="bg-white border border-[#E3E6DF] rounded-xl px-4 py-3 flex items-center justify-between gap-2"
            >
              <span className="text-xs text-[#56635A]">{kpi.label}</span>
              <span className="font-mono text-lg font-semibold text-[#18221B] tabular-nums">
                {kpi.value}
              </span>
            </div>
          ))}
        </div>
      )}

      {/* Compact Promotional Banner + Trending & Recommended Carousels */}
      {showPromotions && !hasFilters && (
        <div className="space-y-4">
          <div className="bg-gradient-to-r from-[#153B22] to-[#1E5631] text-white rounded-xl px-5 py-5 sm:px-7 sm:py-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="space-y-1 max-w-xl">
              <p className="text-[11px] font-semibold text-[#F6D37C] inline-flex items-center gap-1.5">
                <Tag className="w-3.5 h-3.5" />
                {topCoupon
                  ? `Active offer: Code ${topCoupon.code} for ${topCoupon.discountPercent}% off`
                  : 'Direct Farm Pricing · Approved Daily'}
              </p>
              <h3 className="font-display text-lg sm:text-xl font-bold leading-snug">
                Fresh vegetables, heirloom rice, spices &amp; agri supplies direct from Indian farms.
              </h3>
            </div>
            <button
              type="button"
              onClick={() => setOrganicOnly(true)}
              className="self-start sm:self-center inline-flex items-center gap-1.5 px-4 py-2 bg-[#E6B34B] hover:bg-[#D9A238] text-[#153B22] text-xs font-bold rounded-lg transition-colors cursor-pointer shrink-0"
            >
              Shop Organic <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>

          {!loading && trendingItems.length > 0 && (
            <div className="space-y-2.5">
              <div className="flex items-baseline justify-between gap-2">
                <h3 className="font-display text-base sm:text-lg font-semibold text-[#18221B]">
                  Trending Products
                </h3>
                <span className="text-[11px] text-[#56635A]">Most ordered &amp; viewed</span>
              </div>
              <div className="flex gap-3 overflow-x-auto pb-1.5 snap-x snap-mandatory no-scrollbar">
                {trendingItems.map((item) => (
                  <div
                    key={`trend_${item.id}`}
                    className="snap-start shrink-0 w-[calc(65%)] sm:w-[220px] xl:w-[230px]"
                  >
                    <MarketplaceProductCard
                      item={item}
                      marketPrices={marketPrices}
                      platformSettings={platformSettings}
                      activeCoupon={topCoupon}
                      showDealDiscount={Boolean(topCoupon)}
                      wishlisted={Boolean(item.product && wishlistedIds.has(item.product.id))}
                      onToggleWishlist={onToggleWishlist}
                      onSelectProduct={onSelectProduct}
                      onSelectCustomerProduct={onSelectCustomerProduct}
                      onAddToCart={onAddToCart}
                      onBuyNow={onBuyNow}
                    />
                  </div>
                ))}
              </div>
            </div>
          )}

          {!loading && recommendedItems.length > 0 && (
            <div className="space-y-2.5">
              <div className="flex items-baseline justify-between gap-2">
                <h3 className="font-display text-base sm:text-lg font-semibold text-[#18221B]">
                  Recommended Products
                </h3>
                <span className="text-[11px] text-[#56635A]">Top-rated &amp; newly approved</span>
              </div>
              <div className="flex gap-3 overflow-x-auto pb-1.5 snap-x snap-mandatory no-scrollbar">
                {recommendedItems.map((item) => (
                  <div
                    key={`rec_${item.id}`}
                    className="snap-start shrink-0 w-[calc(65%)] sm:w-[220px] xl:w-[230px]"
                  >
                    <MarketplaceProductCard
                      item={item}
                      marketPrices={marketPrices}
                      platformSettings={platformSettings}
                      activeCoupon={topCoupon}
                      wishlisted={Boolean(item.product && wishlistedIds.has(item.product.id))}
                      onToggleWishlist={onToggleWishlist}
                      onSelectProduct={onSelectProduct}
                      onSelectCustomerProduct={onSelectCustomerProduct}
                      onAddToCart={onAddToCart}
                      onBuyNow={onBuyNow}
                    />
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      {/* Category-Wise Browse Strip */}
      {!loading && activeCategoryTabs.length > 0 && (
        <div className="flex items-center gap-2 overflow-x-auto pb-1 no-scrollbar">
          <button
            type="button"
            onClick={() => setCategoryFilter('all')}
            className={`px-3 py-1.5 text-xs font-medium rounded-lg border whitespace-nowrap transition-colors cursor-pointer shrink-0 ${
              categoryFilter === 'all'
                ? 'bg-[#1E5631] border-[#1E5631] text-white'
                : 'bg-white border-[#E3E6DF] text-[#56635A] hover:border-[#1E5631] hover:text-[#1E5631]'
            }`}
          >
            All ({allItems.length})
          </button>
          {activeCategoryTabs.map(([catName, count]) => (
            <button
              key={catName}
              type="button"
              onClick={() => setCategoryFilter(catName)}
              className={`px-3 py-1.5 text-xs font-medium rounded-lg border whitespace-nowrap transition-colors cursor-pointer shrink-0 ${
                categoryFilter.toLowerCase() === catName.toLowerCase()
                  ? 'bg-[#1E5631] border-[#1E5631] text-white'
                  : 'bg-white border-[#E3E6DF] text-[#56635A] hover:border-[#1E5631] hover:text-[#1E5631]'
              }`}
            >
              {catName} ({count})
            </button>
          ))}
        </div>
      )}

      {/* Search & Sort Bar */}
      <div className="bg-white border border-[#E3E6DF] rounded-xl p-3 flex flex-col sm:flex-row gap-2.5 items-stretch sm:items-center">
        <div className="relative flex-1">
          <Search className="w-4 h-4 text-[#86928A] absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search products, categories, farms, or locations..."
            className="w-full pl-9 pr-3 py-2 text-sm border border-[#E3E6DF] rounded-lg focus:outline-none focus:border-[#1E5631]"
          />
        </div>
        <div className="flex items-center gap-2">
          <select
            value={sortBy}
            onChange={(e) =>
              setSortBy(e.target.value as typeof sortBy)
            }
            className="px-3 py-2 text-xs font-medium bg-[#F8F8F5] border border-[#E3E6DF] rounded-lg text-[#18221B] cursor-pointer focus:outline-none focus:border-[#1E5631]"
          >
            <option value="popular">Sort: Popularity</option>
            <option value="newest">Sort: Newest</option>
            <option value="price_asc">Price: Low to High</option>
            <option value="price_desc">Price: High to Low</option>
            <option value="rating">Highest Rated</option>
          </select>

          <div className="inline-flex border border-[#E3E6DF] rounded-lg overflow-hidden bg-[#F8F8F5] shrink-0">
            <button
              type="button"
              aria-label="Grid view"
              title="Grid view"
              onClick={() => setViewMode('grid')}
              className={`p-2 cursor-pointer ${viewMode === 'grid' ? 'bg-[#1E5631] text-white' : 'text-[#56635A]'}`}
            >
              <LayoutGrid className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              aria-label="Category view"
              title="Group by category"
              onClick={() => setViewMode('category')}
              className={`p-2 cursor-pointer ${viewMode === 'category' ? 'bg-[#1E5631] text-white' : 'text-[#56635A]'}`}
            >
              <Layers className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              aria-label="List view"
              title="List view"
              onClick={() => setViewMode('list')}
              className={`p-2 cursor-pointer ${viewMode === 'list' ? 'bg-[#1E5631] text-white' : 'text-[#56635A]'}`}
            >
              <List className="w-3.5 h-3.5" />
            </button>
          </div>

          <button
            type="button"
            onClick={() => setFiltersOpen((v) => !v)}
            className="inline-flex lg:hidden items-center gap-1.5 px-3 py-2 text-xs font-medium border border-[#E3E6DF] rounded-lg bg-[#F8F8F5] text-[#18221B] cursor-pointer shrink-0"
          >
            <SlidersHorizontal className="w-3.5 h-3.5" /> Filters
          </button>
        </div>
      </div>

      {/* Main Sidebar + Responsive 2/3/4/5 Col Product Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-[240px_1fr] gap-5 items-start">
        <aside
          className={`bg-white border border-[#E3E6DF] rounded-xl p-4 space-y-5 lg:sticky lg:top-20 ${
            filtersOpen ? 'block' : 'hidden lg:block'
          }`}
        >
          <div className="flex items-center justify-between border-b border-[#E3E6DF] pb-2.5">
            <h3 className="text-sm font-semibold text-[#18221B]">Filters</h3>
            {hasFilters && (
              <button
                type="button"
                onClick={clearAllFilters}
                className="text-[11px] font-medium text-[#B42318] hover:underline inline-flex items-center gap-0.5 cursor-pointer"
              >
                <X className="w-3 h-3" /> Reset
              </button>
            )}
          </div>

          {/* Categories */}
          <div className="space-y-1.5">
            <p className="text-xs font-semibold text-[#18221B]">Categories</p>
            <div className="max-h-48 overflow-y-auto space-y-1 pr-1">
              <button
                type="button"
                onClick={() => setCategoryFilter('all')}
                className={`w-full text-left px-2 py-1.5 text-xs rounded-md cursor-pointer ${
                  categoryFilter === 'all'
                    ? 'bg-[#EAF2EC] text-[#1E5631] font-semibold'
                    : 'text-[#56635A] hover:bg-[#F8F8F5]'
                }`}
              >
                All Categories
              </button>
              {categoryOptions.map((cat) => (
                <button
                  key={cat}
                  type="button"
                  onClick={() => setCategoryFilter(cat)}
                  className={`w-full text-left px-2 py-1.5 text-xs rounded-md cursor-pointer truncate ${
                    categoryFilter === cat
                      ? 'bg-[#EAF2EC] text-[#1E5631] font-semibold'
                      : 'text-[#56635A] hover:bg-[#F8F8F5]'
                  }`}
                >
                  {cat}
                </button>
              ))}
            </div>
          </div>

          {/* Price Range */}
          <div className="space-y-1.5 border-t border-[#F1F3EE] pt-3">
            <p className="text-xs font-semibold text-[#18221B]">Price Range</p>
            <select
              value={priceRange}
              onChange={(e) => setPriceRange(e.target.value as typeof priceRange)}
              className="w-full px-2.5 py-2 text-xs border border-[#E3E6DF] rounded-lg bg-white text-[#18221B]"
            >
              <option value="all">Any Price</option>
              <option value="under100">Under ₹100</option>
              <option value="100to500">₹100 – ₹500</option>
              <option value="500to1000">₹500 – ₹1,000</option>
              <option value="over1000">Above ₹1,000</option>
            </select>
          </div>

          {/* Product Rating */}
          <div className="space-y-1.5 border-t border-[#F1F3EE] pt-3">
            <p className="text-xs font-semibold text-[#18221B]">Product Rating</p>
            <select
              value={minRating}
              onChange={(e) => setMinRating(Number(e.target.value))}
              className="w-full px-2.5 py-2 text-xs border border-[#E3E6DF] rounded-lg bg-white text-[#18221B]"
            >
              <option value={0}>All Ratings</option>
              <option value={4}>4★ &amp; above</option>
              <option value={3}>3★ &amp; above</option>
              <option value={2}>2★ &amp; above</option>
            </select>
          </div>

          {/* State & District */}
          <div className="space-y-2 border-t border-[#F1F3EE] pt-3">
            <p className="text-xs font-semibold text-[#18221B]">Location</p>
            <select
              value={stateFilter}
              onChange={(e) => {
                setStateFilter(e.target.value);
                setDistrictFilter('');
              }}
              className="w-full px-2.5 py-2 text-xs border border-[#E3E6DF] rounded-lg bg-white text-[#18221B]"
            >
              <option value="">All States &amp; UTs</option>
              {activeStates.map((st) => (
                <option key={st.stateId} value={st.stateName}>
                  {st.stateName}
                </option>
              ))}
            </select>
            <select
              value={districtFilter}
              disabled={!stateFilter}
              onChange={(e) => setDistrictFilter(e.target.value)}
              className="w-full px-2.5 py-2 text-xs border border-[#E3E6DF] rounded-lg bg-white text-[#18221B] disabled:opacity-50"
            >
              <option value="">{stateFilter ? 'All Districts' : 'Select State first'}</option>
              {availableDistricts.map((dist) => (
                <option key={dist.districtId} value={dist.districtName}>
                  {dist.districtName}
                </option>
              ))}
            </select>
          </div>

          {/* Availability & Organic */}
          <div className="space-y-2 border-t border-[#F1F3EE] pt-3 text-xs text-[#18221B]">
            <p className="font-semibold">Availability</p>
            <p className="text-[11px] text-[#1E5631] font-medium">
              Showing approved, in-stock listings only
            </p>
            <label className="inline-flex items-center gap-2 cursor-pointer pt-1">
              <input
                type="checkbox"
                checked={organicOnly}
                onChange={(e) => setOrganicOnly(e.target.checked)}
              />
              <span>Organic only</span>
            </label>
          </div>
        </aside>

        {/* Results Area */}
        <div className="space-y-4 min-w-0">
          {!loading && (
            <p className="text-xs text-[#56635A]">
              Showing <strong className="text-[#18221B] tabular-nums">{filteredItems.length}</strong>{' '}
              {filteredItems.length === 1 ? 'product' : 'products'}
            </p>
          )}

          {loading ? (
            <div className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-4 2xl:grid-cols-5 gap-3 sm:gap-4">
              {Array.from({ length: 10 }).map((_, idx) => (
                <ProductCardSkeleton key={idx} />
              ))}
            </div>
          ) : error && allItems.length === 0 ? (
            <div className="bg-white border border-[#FECDCA] rounded-xl p-10 text-center space-y-3">
              <AlertCircle className="w-8 h-8 text-[#B42318] mx-auto" />
              <p className="font-medium text-[#18221B]">
                Unable to load products right now
              </p>
              <p className="text-xs text-[#56635A] max-w-md mx-auto">
                {error}
              </p>
              {onRetry && (
                <button
                  type="button"
                  onClick={onRetry}
                  className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold bg-[#1E5631] text-white rounded-lg cursor-pointer"
                >
                  <RefreshCw className="w-3.5 h-3.5" /> Retry loading
                </button>
              )}
            </div>
          ) : filteredItems.length === 0 ? (
            <div className="bg-white border border-[#E3E6DF] rounded-xl p-12 text-center space-y-3">
              <ShoppingBag className="w-8 h-8 text-[#86928A] mx-auto" />
              <p className="font-medium text-[#18221B]">
                {allItems.length === 0
                  ? 'No approved agricultural products are available right now'
                  : 'No products match your search or filters'}
              </p>
              <p className="text-xs text-[#56635A] max-w-md mx-auto">
                {allItems.length === 0
                  ? 'Newly approved products from verified farmers will appear here automatically.'
                  : 'Try adjusting your category, rating, location, or price filters.'}
              </p>
              {hasFilters && (
                <button
                  type="button"
                  onClick={clearAllFilters}
                  className="px-4 py-2 text-xs font-semibold bg-[#1E5631] text-white rounded-lg cursor-pointer"
                >
                  Reset all filters
                </button>
              )}
            </div>
          ) : viewMode === 'category' ? (
            <div className="space-y-6">
              {groupedByCategory.map(([catName, items]) => (
                <section key={catName} className="space-y-3">
                  <div className="flex items-center justify-between border-b border-[#E3E6DF] pb-2">
                    <h3 className="font-display text-base sm:text-lg font-semibold text-[#18221B] capitalize">
                      {catName}
                      <span className="ml-2 text-xs font-sans font-normal text-[#56635A] tabular-nums">
                        ({items.length})
                      </span>
                    </h3>
                    {categoryFilter === 'all' && (
                      <button
                        type="button"
                        onClick={() => {
                          setCategoryFilter(catName);
                          setViewMode('grid');
                        }}
                        className="text-xs font-semibold text-[#1E5631] hover:underline inline-flex items-center gap-1 cursor-pointer"
                      >
                        View all <ArrowRight className="w-3 h-3" />
                      </button>
                    )}
                  </div>
                  <div className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-4 2xl:grid-cols-5 gap-3 sm:gap-4">
                    {items.map((item) => (
                      <MarketplaceProductCard
                        key={`cat_${catName}_${item.id}`}
                        item={item}
                        marketPrices={marketPrices}
                        platformSettings={platformSettings}
                        viewMode="grid"
                        activeCoupon={topCoupon}
                        wishlisted={Boolean(item.product && wishlistedIds.has(item.product.id))}
                        onToggleWishlist={onToggleWishlist}
                        onSelectProduct={onSelectProduct}
                        onSelectCustomerProduct={onSelectCustomerProduct}
                        onAddToCart={onAddToCart}
                        onBuyNow={onBuyNow}
                      />
                    ))}
                  </div>
                </section>
              ))}
            </div>
          ) : (
            <>
              <div
                className={
                  viewMode === 'list'
                    ? 'flex flex-col gap-3'
                    : 'grid grid-cols-2 md:grid-cols-3 xl:grid-cols-4 2xl:grid-cols-5 gap-3 sm:gap-4'
                }
              >
                {displayedItems.map((item) => (
                  <MarketplaceProductCard
                    key={item.id}
                    item={item}
                    marketPrices={marketPrices}
                    platformSettings={platformSettings}
                    viewMode={viewMode}
                    activeCoupon={topCoupon}
                    wishlisted={Boolean(item.product && wishlistedIds.has(item.product.id))}
                    onToggleWishlist={onToggleWishlist}
                    onSelectProduct={onSelectProduct}
                    onSelectCustomerProduct={onSelectCustomerProduct}
                    onAddToCart={onAddToCart}
                    onBuyNow={onBuyNow}
                  />
                ))}
              </div>

              {visibleCount < filteredItems.length && (
                <div className="text-center pt-2">
                  <button
                    type="button"
                    onClick={() => setVisibleCount((n) => n + 20)}
                    className="px-6 py-2.5 text-xs font-semibold border border-[#E3E6DF] bg-white text-[#18221B] rounded-lg hover:border-[#1E5631] hover:text-[#1E5631] cursor-pointer"
                  >
                    Load more products ({filteredItems.length - visibleCount} remaining)
                  </button>
                </div>
              )}
            </>
          )}
        </div>
      </div>
    </div>
  );
};
