import React, { useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import {
  ChevronDown,
  Clock,
  Globe,
  Leaf,
  MapPin,
  Menu,
  Search,
  ShoppingCart,
  Store,
  UserCircle,
  X,
} from 'lucide-react';
import { FOOD_CATEGORIES } from '../data/foodCategories';
import type { AppView, Product } from '../types';
import { SmartImage } from './SmartImage';
import { isApprovedActiveInStockProduct } from './MarketplaceProductCard';

export interface NavbarSearchParams {
  query: string;
  categorySlug: string;
  subcategory?: string;
  organicOnly?: boolean;
  dealsOnly?: boolean;
}

interface NavbarProps {
  activeView: AppView;
  onNavigate: (view: AppView) => void;
  cartCount: number;
  onOpenCart: () => void;
  isSignedIn: boolean;
  userName?: string;
  onOpenLogin: () => void;
  onOpenRegister?: () => void;
  products: Product[];
  onSelectProduct: (product: Product) => void;
  onSearchSubmit: (params: NavbarSearchParams) => void;
  deliveryLabel: string;
  availableStates: string[];
  onSelectDeliveryState: (stateName: string) => void;
  language: 'en' | 'ta';
  onChangeLanguage: (lang: 'en' | 'ta') => void;
}

const RECENT_SEARCH_KEY = 'uzhavan_recent_searches_v1';

const SUB_NAV_ITEMS: Array<{
  id: string;
  label: string;
  categorySlug: string;
  subcategory?: string;
  query?: string;
  organicOnly?: boolean;
  dealsOnly?: boolean;
}> = [
  { id: 'vegetables', label: 'Fresh Vegetables', categorySlug: 'vegetables' },
  { id: 'fruits', label: 'Fresh Fruits', categorySlug: 'fruits' },
  { id: 'grains', label: 'Rice & Grains', categorySlug: 'grains' },
  { id: 'pulses', label: 'Pulses & Lentils', categorySlug: 'pulses' },
  { id: 'oil-seeds', label: 'Oil Seeds', categorySlug: 'oil-seeds' },
  { id: 'organic', label: 'Organic Products', categorySlug: 'organic', organicOnly: true },
  { id: 'spices', label: 'Spices', categorySlug: 'spices' },
  { id: 'dairy', label: 'Dairy Products', categorySlug: 'dairy' },
  { id: 'seeds', label: 'Seeds', categorySlug: 'seeds' },
  { id: 'fertilizers', label: 'Fertilizers', categorySlug: 'fertilizers' },
  { id: 'agri-products', label: 'Agricultural Products', categorySlug: 'agri-products' },
  { id: 'all', label: 'All Products', categorySlug: 'all' },
];

export const Navbar: React.FC<NavbarProps> = ({
  activeView,
  onNavigate,
  cartCount,
  onOpenCart,
  isSignedIn,
  userName,
  onOpenLogin,
  onOpenRegister,
  products,
  onSelectProduct,
  onSearchSubmit,
  deliveryLabel,
  availableStates,
  onSelectDeliveryState,
  language,
  onChangeLanguage,
}) => {
  const [mobileOpen, setMobileOpen] = useState(false);
  const [searchText, setSearchText] = useState('');
  const [selectedCategory, setSelectedCategory] = useState('all');
  const [searchFocused, setSearchFocused] = useState(false);
  const [locationOpen, setLocationOpen] = useState(false);
  const [langOpen, setLangOpen] = useState(false);
  const [recentSearches, setRecentSearches] = useState<string[]>([]);
  const [cartPulse, setCartPulse] = useState(false);
  const prevCartCountRef = useRef(cartCount);
  const searchBoxRef = useRef<HTMLDivElement | null>(null);
  const locBoxRef = useRef<HTMLDivElement | null>(null);
  const langBoxRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    try {
      const saved = JSON.parse(localStorage.getItem(RECENT_SEARCH_KEY) || '[]');
      if (Array.isArray(saved)) {
        setRecentSearches(saved.filter((s) => typeof s === 'string').slice(0, 6));
      }
    } catch {
      setRecentSearches([]);
    }
  }, []);

  useEffect(() => {
    if (cartCount > prevCartCountRef.current) {
      setCartPulse(true);
      const t = setTimeout(() => setCartPulse(false), 450);
      prevCartCountRef.current = cartCount;
      return () => clearTimeout(t);
    }
    prevCartCountRef.current = cartCount;
  }, [cartCount]);

  useEffect(() => {
    const onDocClick = (e: MouseEvent) => {
      const target = e.target as Node;
      if (searchBoxRef.current && !searchBoxRef.current.contains(target)) {
        setSearchFocused(false);
      }
      if (locBoxRef.current && !locBoxRef.current.contains(target)) {
        setLocationOpen(false);
      }
      if (langBoxRef.current && !langBoxRef.current.contains(target)) {
        setLangOpen(false);
      }
    };
    document.addEventListener('mousedown', onDocClick);
    return () => document.removeEventListener('mousedown', onDocClick);
  }, []);

  const saveRecentSearch = (term: string) => {
    const clean = term.trim();
    if (!clean) return;
    const next = [clean, ...recentSearches.filter((t) => t.toLowerCase() !== clean.toLowerCase())].slice(0, 6);
    setRecentSearches(next);
    try {
      localStorage.setItem(RECENT_SEARCH_KEY, JSON.stringify(next));
    } catch {
      // Ignore storage quota errors
    }
  };

  const suggestions = useMemo(() => {
    const q = searchText.trim().toLowerCase();
    if (!q) return [];
    return products
      .filter((p) => {
        if (!isApprovedActiveInStockProduct(p)) return false;
        if (selectedCategory !== 'all' && p.categorySlug !== selectedCategory) return false;
        return (
          p.title.toLowerCase().includes(q) ||
          p.farmName.toLowerCase().includes(q) ||
          p.farmerName.toLowerCase().includes(q) ||
          p.categorySlug.toLowerCase().includes(q) ||
          p.location.toLowerCase().includes(q)
        );
      })
      .slice(0, 6);
  }, [products, searchText, selectedCategory]);

  const submitSearch = (overrideQuery?: string) => {
    const q = (overrideQuery ?? searchText).trim();
    if (q) saveRecentSearch(q);
    setSearchFocused(false);
    setMobileOpen(false);
    onSearchSubmit({ query: q, categorySlug: selectedCategory });
  };

  const handleSubNavClick = (item: (typeof SUB_NAV_ITEMS)[number]) => {
    setMobileOpen(false);
    setSelectedCategory(item.categorySlug);
    setSearchText(item.query || '');
    onSearchSubmit({
      query: item.query || '',
      categorySlug: item.categorySlug,
      subcategory: item.subcategory,
      organicOnly: item.organicOnly,
      dealsOnly: item.dealsOnly,
    });
  };

  return (
    <header className="sticky top-0 z-40 shadow-sm">
      {/* Top Amazon-Style Header */}
      <div className="bg-[#153B22] text-white">
        <div className="max-w-[1400px] mx-auto px-3 sm:px-6 h-16 flex items-center gap-2 sm:gap-4">
          {/* Mobile Menu Toggle */}
          <button
            type="button"
            onClick={() => setMobileOpen((v) => !v)}
            aria-label="Toggle navigation menu"
            className="lg:hidden p-2 rounded-lg text-white/90 hover:bg-white/10 cursor-pointer shrink-0"
          >
            {mobileOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
          </button>

          {/* Logo */}
          <button
            type="button"
            onClick={() => {
              onNavigate('home');
              setMobileOpen(false);
            }}
            className="inline-flex items-center gap-2 shrink-0 px-1.5 py-1 rounded-md hover:outline hover:outline-1 hover:outline-white/40 cursor-pointer"
          >
            <span className="w-8 h-8 rounded-lg bg-[#E6B34B] text-[#153B22] flex items-center justify-center shrink-0">
              <Leaf className="w-5 h-5" />
            </span>
            <span className="text-left leading-none">
              <span className="block font-display text-base sm:text-lg font-bold tracking-tight whitespace-nowrap">
                Uzhavan Harvest
              </span>
              <span className="hidden sm:block text-[10px] text-[#C8DFCE] tracking-wide">
                Direct Farm Market
              </span>
            </span>
          </button>

          {/* Delivery Location Selector */}
          <div ref={locBoxRef} className="relative hidden xl:block shrink-0">
            <button
              type="button"
              onClick={() => setLocationOpen((v) => !v)}
              className="flex items-center gap-1.5 px-2 py-1.5 rounded-md hover:outline hover:outline-1 hover:outline-white/40 text-left cursor-pointer"
            >
              <MapPin className="w-4 h-4 text-[#E6B34B] shrink-0 mt-1" />
              <span className="leading-tight">
                <span className="block text-[10px] text-[#C8DFCE]">Deliver to</span>
                <span className="block text-xs font-semibold text-white max-w-[110px] truncate">
                  {deliveryLabel}
                </span>
              </span>
            </button>
            {locationOpen && (
              <div className="absolute left-0 mt-2 w-64 bg-white text-[#18221B] rounded-xl border border-[#E3E6DF] shadow-xl p-3 z-50 space-y-2">
                <p className="text-xs font-semibold">Choose delivery location</p>
                <div className="max-h-56 overflow-y-auto divide-y divide-[#F1F3EE]">
                  <button
                    type="button"
                    onClick={() => {
                      onSelectDeliveryState('');
                      setLocationOpen(false);
                    }}
                    className="w-full text-left px-2 py-2 text-xs hover:bg-[#EAF2EC] rounded-md font-medium text-[#1E5631] cursor-pointer"
                  >
                    All India (Pan-India)
                  </button>
                  {availableStates.map((st) => (
                    <button
                      key={st}
                      type="button"
                      onClick={() => {
                        onSelectDeliveryState(st);
                        setLocationOpen(false);
                      }}
                      className="w-full text-left px-2 py-1.5 text-xs hover:bg-[#EAF2EC] rounded-md cursor-pointer"
                    >
                      {st}
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>

          {/* Central Large Search Bar with Category Selector & Live Suggestions */}
          <div ref={searchBoxRef} className="relative flex-1 min-w-0 hidden md:block">
            <form
              onSubmit={(e) => {
                e.preventDefault();
                submitSearch();
              }}
              className="flex h-10 rounded-lg overflow-hidden bg-white ring-2 ring-transparent focus-within:ring-[#E6B34B] transition-shadow"
            >
              <select
                aria-label="Search category"
                value={selectedCategory}
                onChange={(e) => setSelectedCategory(e.target.value)}
                className="bg-[#EEF1EC] text-[#18221B] text-xs font-medium px-2.5 border-r border-[#D6DBD3] outline-none cursor-pointer max-w-[140px] shrink-0"
              >
                <option value="all">All</option>
                {FOOD_CATEGORIES.map((cat) => (
                  <option key={cat.slug} value={cat.slug}>
                    {cat.name}
                  </option>
                ))}
              </select>
              <input
                type="text"
                value={searchText}
                onFocus={() => setSearchFocused(true)}
                onChange={(e) => {
                  setSearchText(e.target.value);
                  setSearchFocused(true);
                }}
                placeholder={
                  language === 'ta'
                    ? 'காய்கறிகள், பழங்கள், அரிசி, விவசாயிகளை தேடுங்கள்...'
                    : 'Search fresh vegetables, fruits, rice, spices, farmers...'
                }
                className="flex-1 min-w-0 px-3 text-sm text-[#18221B] placeholder:text-[#78847C] outline-none"
              />
              {searchText && (
                <button
                  type="button"
                  onClick={() => setSearchText('')}
                  aria-label="Clear search"
                  className="px-2 text-[#78847C] hover:text-[#18221B] cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              )}
              <button
                type="submit"
                aria-label="Search marketplace"
                className="px-4 bg-[#E6B34B] hover:bg-[#D9A238] text-[#153B22] flex items-center justify-center transition-colors cursor-pointer shrink-0"
              >
                <Search className="w-4 h-4" />
              </button>
            </form>

            {/* Live Search Suggestions & Recent Searches */}
            <AnimatePresence>
              {searchFocused && (suggestions.length > 0 || (searchText.trim() === '' && recentSearches.length > 0)) && (
                <motion.div
                  initial={{ opacity: 0, y: 4 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: 2 }}
                  transition={{ duration: 0.14 }}
                  className="absolute left-0 right-0 mt-1.5 bg-white text-[#18221B] rounded-xl border border-[#E3E6DF] shadow-xl overflow-hidden z-50"
                >
                  {searchText.trim() === '' ? (
                    <div className="p-2.5 space-y-1">
                      <p className="px-2 text-[11px] font-semibold text-[#56635A] uppercase tracking-wider">
                        Recent Searches
                      </p>
                      {recentSearches.map((term) => (
                        <button
                          key={term}
                          type="button"
                          onClick={() => {
                            setSearchText(term);
                            submitSearch(term);
                          }}
                          className="w-full text-left px-2.5 py-2 text-xs rounded-lg hover:bg-[#EAF2EC] flex items-center gap-2 cursor-pointer"
                        >
                          <Clock className="w-3.5 h-3.5 text-[#86928A]" />
                          <span className="truncate">{term}</span>
                        </button>
                      ))}
                    </div>
                  ) : (
                    <div className="divide-y divide-[#F1F3EE]">
                      {suggestions.map((p) => (
                        <button
                          key={p.id}
                          type="button"
                          onClick={() => {
                            saveRecentSearch(p.title);
                            setSearchFocused(false);
                            onSelectProduct(p);
                          }}
                          className="w-full text-left px-3 py-2.5 hover:bg-[#EAF2EC]/70 flex items-center gap-3 cursor-pointer"
                        >
                          <div className="w-10 h-10 rounded-md overflow-hidden bg-[#F1F3EE] shrink-0">
                            <SmartImage
                              src={p.imageUrl || p.images?.[0] || ''}
                              alt={p.title}
                              fallbackLabel={p.title}
                              productTitle={p.title}
                              category={p.categorySlug}
                              subcategory={p.subcategory}
                              strictOriginalOnly
                              fit="cover"
                            />
                          </div>
                          <div className="flex-1 min-w-0">
                            <p className="text-xs font-semibold text-[#18221B] truncate">{p.title}</p>
                            <p className="text-[11px] text-[#56635A] truncate">
                              {p.farmName} · {p.location}
                            </p>
                          </div>
                          <span className="font-mono text-xs font-semibold text-[#1E5631] shrink-0">
                            ₹{p.pricePerUnit}/{p.unit}
                          </span>
                        </button>
                      ))}
                      <button
                        type="button"
                        onClick={() => submitSearch()}
                        className="w-full px-3 py-2 text-xs font-medium text-[#1E5631] bg-[#F8F8F5] hover:bg-[#EAF2EC] text-center cursor-pointer"
                      >
                        View all results for &ldquo;{searchText}&rdquo;
                      </button>
                    </div>
                  )}
                </motion.div>
              )}
            </AnimatePresence>
          </div>

          {/* Right Action Cluster */}
          <div className="flex items-center gap-1 sm:gap-2 shrink-0 ml-auto md:ml-0">
            {/* Language Switcher */}
            <div ref={langBoxRef} className="relative hidden sm:block">
              <button
                type="button"
                onClick={() => setLangOpen((v) => !v)}
                className="inline-flex items-center gap-1 px-2 py-2 rounded-md text-xs font-semibold hover:outline hover:outline-1 hover:outline-white/40 cursor-pointer"
              >
                <Globe className="w-3.5 h-3.5 text-[#E6B34B]" />
                <span>{language.toUpperCase()}</span>
                <ChevronDown className="w-3 h-3 opacity-80" />
              </button>
              {langOpen && (
                <div className="absolute right-0 mt-2 w-36 bg-white text-[#18221B] rounded-xl border border-[#E3E6DF] shadow-xl p-1.5 z-50 text-xs">
                  <button
                    type="button"
                    onClick={() => {
                      onChangeLanguage('en');
                      setLangOpen(false);
                    }}
                    className={`w-full text-left px-2.5 py-2 rounded-lg cursor-pointer ${
                      language === 'en' ? 'bg-[#EAF2EC] text-[#1E5631] font-semibold' : 'hover:bg-[#F8F8F5]'
                    }`}
                  >
                    English (EN)
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      onChangeLanguage('ta');
                      setLangOpen(false);
                    }}
                    className={`w-full text-left px-2.5 py-2 rounded-lg cursor-pointer ${
                      language === 'ta' ? 'bg-[#EAF2EC] text-[#1E5631] font-semibold' : 'hover:bg-[#F8F8F5]'
                    }`}
                  >
                    தமிழ் (TA)
                  </button>
                </div>
              )}
            </div>

            {/* Account & Login */}
            {isSignedIn ? (
              <button
                type="button"
                onClick={() => onNavigate('dashboard')}
                className="hidden sm:flex flex-col items-start px-2.5 py-1 rounded-md hover:outline hover:outline-1 hover:outline-white/40 text-left leading-tight cursor-pointer max-w-[140px]"
              >
                <span className="text-[10px] text-[#C8DFCE] truncate w-full">
                  Hello, {userName?.split(' ')[0] || 'Member'}
                </span>
                <span className="text-xs font-semibold text-white inline-flex items-center gap-1">
                  Account &amp; Lists <ChevronDown className="w-3 h-3" />
                </span>
              </button>
            ) : (
              <div className="hidden sm:flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={onOpenLogin}
                  className="flex flex-col items-start px-2.5 py-1 rounded-md hover:outline hover:outline-1 hover:outline-white/40 text-left leading-tight cursor-pointer"
                >
                  <span className="text-[10px] text-[#C8DFCE]">Hello, sign in</span>
                  <span className="text-xs font-semibold text-white">Login</span>
                </button>
                <button
                  type="button"
                  onClick={onOpenRegister || onOpenLogin}
                  className="px-2.5 py-1.5 rounded-md bg-white/15 hover:bg-white/25 border border-white/25 text-xs font-semibold text-white transition-colors cursor-pointer whitespace-nowrap"
                >
                  Register
                </button>
              </div>
            )}

            {/* My Orders */}
            <button
              type="button"
              onClick={() => onNavigate('orders')}
              className="hidden lg:flex flex-col items-start px-2.5 py-1 rounded-md hover:outline hover:outline-1 hover:outline-white/40 text-left leading-tight cursor-pointer"
            >
              <span className="text-[10px] text-[#C8DFCE]">Returns</span>
              <span className="text-xs font-semibold text-white">My Orders</span>
            </button>

            {/* Cart with Live Animated Item Count */}
            <button
              type="button"
              onClick={onOpenCart}
              aria-label={`Shopping cart with ${cartCount} items`}
              className={`inline-flex items-center gap-2 px-2.5 sm:px-3 py-1.5 rounded-lg bg-[#1E5631] hover:bg-[#24663B] border border-white/15 transition-transform cursor-pointer ${
                cartPulse ? 'scale-110' : 'scale-100'
              }`}
            >
              <span className="relative">
                <ShoppingCart className="w-5 h-5 text-white" />
                <span className="absolute -top-2 -right-2 min-w-[18px] h-[18px] px-1 rounded-full bg-[#E6B34B] text-[#153B22] text-[10px] font-bold flex items-center justify-center tabular-nums">
                  {cartCount}
                </span>
              </span>
              <span className="hidden sm:inline text-xs font-semibold">Cart</span>
            </button>
          </div>
        </div>

        {/* Mobile Search Bar */}
        <div className="md:hidden px-3 pb-2.5">
          <form
            onSubmit={(e) => {
              e.preventDefault();
              submitSearch();
            }}
            className="flex h-9 rounded-lg overflow-hidden bg-white"
          >
            <input
              type="text"
              value={searchText}
              onChange={(e) => setSearchText(e.target.value)}
              placeholder="Search farm produce, fruits, grains..."
              className="flex-1 min-w-0 px-3 text-xs text-[#18221B] placeholder:text-[#78847C] outline-none"
            />
            <button
              type="submit"
              aria-label="Search"
              className="px-3.5 bg-[#E6B34B] text-[#153B22] flex items-center justify-center cursor-pointer"
            >
              <Search className="w-4 h-4" />
            </button>
          </form>
        </div>
      </div>

      {/* Second Navigation Bar */}
      <div className="bg-[#1E5631] text-white/95 border-t border-white/10">
        <div className="max-w-[1400px] mx-auto px-3 sm:px-6 h-10 flex items-center gap-1 overflow-x-auto no-scrollbar">
          {SUB_NAV_ITEMS.map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => handleSubNavClick(item)}
              className={`px-3 py-1.5 text-xs font-medium rounded whitespace-nowrap shrink-0 hover:bg-white/15 transition-colors cursor-pointer ${
                item.id === 'all' ? 'text-[#F6D37C] font-semibold' : ''
              }`}
            >
              {item.label}
            </button>
          ))}
          <button
            type="button"
            onClick={() => onNavigate('advisor')}
            className="ml-auto hidden lg:inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium text-[#D9EFE0] hover:bg-white/15 rounded whitespace-nowrap shrink-0 cursor-pointer"
          >
            AI Crop Advisor
          </button>
        </div>
      </div>

      {/* Mobile Navigation Drawer */}
      <AnimatePresence>
        {mobileOpen && (
          <motion.div
            initial={{ opacity: 0, height: 0 }}
            animate={{ opacity: 1, height: 'auto' }}
            exit={{ opacity: 0, height: 0 }}
            transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
            className="lg:hidden overflow-hidden border-t border-[#E3E6DF] bg-white shadow-lg"
          >
            <div className="px-4 py-3 space-y-2">
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => {
                    onNavigate('shop');
                    setMobileOpen(false);
                  }}
                  className={`px-3 py-2.5 rounded-lg text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer ${
                    activeView === 'shop' ? 'bg-[#EAF2EC] text-[#1E5631]' : 'bg-[#F8F8F5] text-[#18221B]'
                  }`}
                >
                  <Store className="w-3.5 h-3.5" /> Marketplace
                </button>
                <button
                  type="button"
                  onClick={() => {
                    onNavigate('dashboard');
                    setMobileOpen(false);
                  }}
                  className={`px-3 py-2.5 rounded-lg text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer ${
                    activeView === 'dashboard' ? 'bg-[#EAF2EC] text-[#1E5631]' : 'bg-[#F8F8F5] text-[#18221B]'
                  }`}
                >
                  <UserCircle className="w-3.5 h-3.5" /> Dashboard
                </button>
              </div>
              <div className="flex flex-wrap gap-1.5 pt-1">
                {[
                  { label: 'Home', view: 'home' as AppView },
                  { label: 'Farmers', view: 'farmers' as AppView },
                  { label: 'Orders', view: 'orders' as AppView },
                  { label: 'AI Advisor', view: 'advisor' as AppView },
                ].map((nav) => (
                  <button
                    key={nav.view}
                    type="button"
                    onClick={() => {
                      onNavigate(nav.view);
                      setMobileOpen(false);
                    }}
                    className="px-3 py-1.5 rounded-md text-xs border border-[#E3E6DF] text-[#56635A] cursor-pointer"
                  >
                    {nav.label}
                  </button>
                ))}
              </div>
              {!isSignedIn && (
                <div className="grid grid-cols-2 gap-2 pt-2 border-t border-[#E3E6DF]">
                  <button
                    type="button"
                    onClick={() => {
                      onOpenLogin();
                      setMobileOpen(false);
                    }}
                    className="w-full py-2.5 rounded-lg text-xs font-semibold text-[#18221B] border border-[#E3E6DF] cursor-pointer"
                  >
                    Sign in
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      (onOpenRegister || onOpenLogin)();
                      setMobileOpen(false);
                    }}
                    className="w-full py-2.5 rounded-lg text-xs font-semibold text-white bg-[#1E5631] cursor-pointer"
                  >
                    Register
                  </button>
                </div>
              )}
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </header>
  );
};
