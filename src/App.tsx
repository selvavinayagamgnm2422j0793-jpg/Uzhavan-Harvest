import { useEffect, useMemo, useState } from 'react';
import { onAuthStateChanged, sendEmailVerification, signOut, type User } from 'firebase/auth';
import {
  collection,
  doc,
  getDoc,
  getDocs,
  limit,
  onSnapshot,
  query,
  serverTimestamp,
  updateDoc,
  where,
} from 'firebase/firestore';
import { AlertCircle, ChevronRight, Crosshair, LayoutGrid, List, MapPin, RefreshCw, Search, ShoppingBag, SlidersHorizontal, Sparkles, Star, X } from 'lucide-react';
import { auth, BOOTSTRAPPED_ADMIN_EMAIL, db } from './firebase';
import {
  seedMarketplaceCore,
  toggleWishlist,
} from './services/firestoreService';
import { ensureBootstrappedAdminDoc } from './services/authService';
import { FOOD_CATEGORIES, getCategoryBySlug } from './data/foodCategories';
import {
  calculateDistanceKm,
  isValidPinCode,
  mergeIndiaLocations,
  type IndiaDistrictView,
  type IndiaStateView,
  type IndiaTalukView,
} from './data/indiaLocations';
import type {
  AppView,
  Category,
  Coupon,
  CustomerProduct,
  FarmerProfile,
  InventoryLog,
  LocationDbMeta,
  MarketPriceRecord,
  NotificationItem,
  OrderRecord,
  PayoutRecord,
  PlatformSettings,
  Product,
  UserProfile,
} from './types';
import { ErrorBoundary } from './components/ErrorBoundary';
import { Navbar } from './components/Navbar';
import { AmazonHomepage } from './components/AmazonHomepage';
import {
  MarketplaceProductCard,
  ProductCardSkeleton,
  buildUnifiedCatalog,
  type UnifiedCatalogItem,
} from './components/MarketplaceProductCard';
import { CustomerProductDetailModal } from './components/CustomerProductDetailModal';
import { SmartImage } from './components/SmartImage';
import { ProductDetailPage } from './components/ProductDetailPage';
import { normalizeFirestoreProduct } from './utils/productNormalizer';
import { CartDrawer, type LocalCartLine } from './components/CartDrawer';
import { AiAdvisorView } from './components/AiAdvisorView';
import { OrdersView } from './components/OrdersView';
import { WorkspaceHub, type DashboardRole } from './components/WorkspaceHub';
import { LoginPage } from './components/LoginPage';
import { RegisterPage } from './components/RegisterPage';
import { SearchableLocationSelect } from './components/IndiaLocationPicker';

const DEFAULT_SETTINGS: PlatformSettings = {
  commissionPercent: 8,
  deliveryFee: 45,
  freeDeliveryThreshold: 800,
  supportEmail: 'support@uzhavanharvest.in',
};

function getDefaultSectionForRole(role: DashboardRole): string {
  return role === 'customer' ? 'marketplace' : 'overview';
}

function getPortalPath(role: DashboardRole, section?: string): string {
  const defaultSection = getDefaultSectionForRole(role);
  if (!section || section === defaultSection) {
    return `/${role}/dashboard`;
  }
  return `/${role}/dashboard/${section}`;
}

function parseAppRoute(): { view: AppView; role?: DashboardRole; section?: string; productId?: string } {
  const pathname = window.location.pathname.replace(/\/+$/, '') || '/';
  const pathParts = pathname.replace(/^\/+/, '').split('/').filter(Boolean);

  // Dedicated Individual Product Details Page: /product/:productId
  if (pathParts[0] === 'product' && pathParts[1]) {
    try {
      return { view: 'product', productId: decodeURIComponent(pathParts.slice(1).join('/')) };
    } catch {
      return { view: 'product', productId: pathParts[1] };
    }
  }

  // Clean role portal paths: /admin/dashboard, /farmer/dashboard, /customer/dashboard
  if (
    (pathParts[0] === 'admin' || pathParts[0] === 'farmer' || pathParts[0] === 'customer') &&
    pathParts[1] === 'dashboard'
  ) {
    const role = pathParts[0] as DashboardRole;
    return {
      view: 'dashboard',
      role,
      section: pathParts[2] || getDefaultSectionForRole(role),
    };
  }
  if (pathParts[0] === 'login' || pathParts[0] === 'signin') return { view: 'login' };
  if (pathParts[0] === 'register' || pathParts[0] === 'signup') return { view: 'register' };
  if (pathParts[0] === 'shop') return { view: 'shop' };
  if (pathParts[0] === 'farmers') return { view: 'farmers' };
  if (pathParts[0] === 'advisor') return { view: 'advisor' };
  if (pathParts[0] === 'orders') return { view: 'orders' };

  // Legacy hash route compatibility (#/dashboard/admin/overview, #/login, etc.)
  const rawHash = window.location.hash.replace(/^#\/?/, '').trim();
  if (!rawHash || rawHash === 'home') return { view: 'home' };
  const parts = rawHash.split('/').filter(Boolean);
  if (parts[0] === 'product' && parts[1]) {
    try {
      return { view: 'product', productId: decodeURIComponent(parts.slice(1).join('/')) };
    } catch {
      return { view: 'product', productId: parts[1] };
    }
  }
  if (parts[0] === 'login' || parts[0] === 'signin') return { view: 'login' };
  if (parts[0] === 'register' || parts[0] === 'signup') return { view: 'register' };
  if (parts[0] === 'shop') return { view: 'shop' };
  if (parts[0] === 'farmers') return { view: 'farmers' };
  if (parts[0] === 'advisor') return { view: 'advisor' };
  if (parts[0] === 'orders') return { view: 'orders' };
  if (
    (parts[0] === 'admin' || parts[0] === 'farmer' || parts[0] === 'customer') &&
    parts[1] === 'dashboard'
  ) {
    const role = parts[0] as DashboardRole;
    return {
      view: 'dashboard',
      role,
      section: parts[2] || getDefaultSectionForRole(role),
    };
  }
  if (parts[0] === 'dashboard' || parts[0] === 'account') {
    const role = parts[1];
    const validRole: DashboardRole | undefined =
      role === 'admin' || role === 'farmer' || role === 'customer' ? role : undefined;
    return {
      view: 'dashboard',
      role: validRole,
      section: parts[2] || (validRole ? getDefaultSectionForRole(validRole) : 'overview'),
    };
  }
  return { view: 'home' };
}

function MarketplaceApp() {
  const initialRoute = useMemo(() => parseAppRoute(), []);
  const [view, setView] = useState<AppView>(initialRoute.view);
  const [dashboardRole, setDashboardRole] = useState<DashboardRole>(initialRoute.role || 'customer');
  const [dashboardSection, setDashboardSection] = useState<string>(initialRoute.section || 'overview');
  const [roleExplicitlySet, setRoleExplicitlySet] = useState<boolean>(Boolean(initialRoute.role));
  const [authReady, setAuthReady] = useState(false);
  const [user, setUser] = useState<User | null>(null);
  const [userProfile, setUserProfile] = useState<UserProfile | null>(null);

  // Public catalog state
  const [categories, setCategories] = useState<Category[]>([]);
  const [products, setProducts] = useState<Product[]>([]);
  const [marketPrices, setMarketPrices] = useState<MarketPriceRecord[]>([]);
  const [farmers, setFarmers] = useState<FarmerProfile[]>([]);
  const [coupons, setCoupons] = useState<Coupon[]>([]);
  const [settings, setSettings] = useState<PlatformSettings>(DEFAULT_SETTINGS);
  const [catalogLoaded, setCatalogLoaded] = useState(false);
  const [customerCatalogLoaded, setCustomerCatalogLoaded] = useState(false);
  const [catalogError, setCatalogError] = useState('');
  const [catalogRetryKey, setCatalogRetryKey] = useState(0);

  // India Administrative Location Master overrides (hybrid static + live Firestore)
  const [stateOverrides, setStateOverrides] = useState<IndiaStateView[]>([]);
  const [districtOverrides, setDistrictOverrides] = useState<IndiaDistrictView[]>([]);
  const [talukOverrides, setTalukOverrides] = useState<IndiaTalukView[]>([]);
  const [locationMeta, setLocationMeta] = useState<LocationDbMeta | null>(null);

  // User-scoped state
  const [orders, setOrders] = useState<OrderRecord[]>([]);
  const [farmerOrders, setFarmerOrders] = useState<OrderRecord[]>([]);
  const [myFarmProfiles, setMyFarmProfiles] = useState<FarmerProfile[]>([]);
  const [notifications, setNotifications] = useState<NotificationItem[]>([]);
  const [wishlistIds, setWishlistIds] = useState<string[]>([]);
  const [inventoryLogs, setInventoryLogs] = useState<InventoryLog[]>([]);
  const [myCustomerProducts, setMyCustomerProducts] = useState<CustomerProduct[]>([]);

  // Public approved community listings
  const [publicCustomerProducts, setPublicCustomerProducts] = useState<CustomerProduct[]>([]);
  const [selectedCustomerProduct, setSelectedCustomerProduct] = useState<CustomerProduct | null>(null);

  // Admin-scoped state
  const [adminUsers, setAdminUsers] = useState<UserProfile[]>([]);
  const [adminFarmers, setAdminFarmers] = useState<FarmerProfile[]>([]);
  const [adminProducts, setAdminProducts] = useState<Product[]>([]);
  const [adminCustomerProducts, setAdminCustomerProducts] = useState<CustomerProduct[]>([]);
  const [adminOrders, setAdminOrders] = useState<OrderRecord[]>([]);
  const [payouts, setPayouts] = useState<PayoutRecord[]>([]);

  // Storefront interaction state
  const [cart, setCart] = useState<LocalCartLine[]>([]);
  const [cartOpen, setCartOpen] = useState(false);
  const [selectedProduct, setSelectedProduct] = useState<Product | null>(null);
  const [selectedProductId, setSelectedProductId] = useState<string>(initialRoute.productId || '');
  const [lastListingView, setLastListingView] = useState<'home' | 'shop' | 'dashboard'>(
    initialRoute.view === 'dashboard' ? 'dashboard' : initialRoute.view === 'shop' ? 'shop' : 'home'
  );
  const [searchTerm, setSearchTerm] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('all');
  const [subcategoryFilter, setSubcategoryFilter] = useState('all');
  const [stateFilterId, setStateFilterId] = useState('');
  const [districtFilterId, setDistrictFilterId] = useState('');
  const [talukFilter, setTalukFilter] = useState('');
  const [villageFilter, setVillageFilter] = useState('');
  const [pinFilter, setPinFilter] = useState('');
  const [mobileFiltersOpen, setMobileFiltersOpen] = useState(false);
  const [customerCoords, setCustomerCoords] = useState<{ lat: number; lng: number } | null>(null);
  const [gpsNotice, setGpsNotice] = useState('');
  const [maxPriceFilter, setMaxPriceFilter] = useState<number>(0);
  const [minRatingFilter, setMinRatingFilter] = useState<number>(0);
  const [sellerTypeFilter, setSellerTypeFilter] = useState<'all' | 'farmer' | 'customer'>('all');
  const [organicOnly, setOrganicOnly] = useState(false);
  const [shopViewMode, setShopViewMode] = useState<'grid' | 'list'>('grid');
  const [sortBy, setSortBy] = useState<'popular' | 'newest' | 'price_asc' | 'price_desc' | 'nearest'>('popular');
  const [aiPicks, setAiPicks] = useState<Array<{ productId: string; reason: string }>>([]);
  const [aiPickLoading, setAiPickLoading] = useState(false);
  const [toast, setToast] = useState('');
  const [language, setLanguage] = useState<'en' | 'ta'>('en');
  const [recentlyViewedIds, setRecentlyViewedIds] = useState<string[]>(() => {
    try {
      const saved = JSON.parse(localStorage.getItem('uzhavan_recently_viewed_v1') || '[]');
      return Array.isArray(saved) ? saved.filter((id) => typeof id === 'string').slice(0, 12) : [];
    } catch {
      return [];
    }
  });

  const openProductDetails = (product: Product | null) => {
    if (!product) {
      setSelectedProduct(null);
      setSelectedProductId('');
      if (view === 'product') {
        if (lastListingView === 'dashboard' && authorizedRole) {
          navigateDashboard(authorizedRole, dashboardSection);
        } else {
          navigateView(lastListingView === 'shop' ? 'shop' : 'home');
        }
      }
      return;
    }

    if (view === 'home' || view === 'shop' || view === 'dashboard') {
      setLastListingView(view);
    }
    setSelectedProduct(product);
    setSelectedProductId(product.id);
    setView('product');
    const nextPath = `/product/${encodeURIComponent(product.id)}`;
    if (window.location.pathname !== nextPath || window.location.hash) {
      window.history.pushState(null, '', nextPath);
    }
    setRecentlyViewedIds((prev) => {
      const next = [product.id, ...prev.filter((id) => id !== product.id)].slice(0, 12);
      try {
        localStorage.setItem('uzhavan_recently_viewed_v1', JSON.stringify(next));
      } catch {
        // Ignore storage error
      }
      return next;
    });
  };
  const [seedBusy, setSeedBusy] = useState(false);
  const [pendingLoginRedirect, setPendingLoginRedirect] = useState(false);
  const [pendingGoogleUser, setPendingGoogleUser] = useState<User | null>(null);
  const [registrationNotice, setRegistrationNotice] = useState<string | null>(null);

  const isAdmin = Boolean(
    user &&
      user.emailVerified &&
      (user.email?.toLowerCase() === BOOTSTRAPPED_ADMIN_EMAIL.toLowerCase() ||
        userProfile?.role === 'admin')
  );

  const showToast = (msg: string) => {
    setToast(msg);
    window.setTimeout(() => setToast((curr) => (curr === msg ? '' : curr)), 2800);
  };

  const authorizedRole: DashboardRole | null =
    user && user.emailVerified && userProfile
      ? isAdmin
        ? 'admin'
        : userProfile.role === 'farmer'
        ? 'farmer'
        : 'customer'
      : null;

  // Enforce role-based portal redirection & protect dashboard URLs
  useEffect(() => {
    if (!authReady) return;

    // 1. After login / Google registration: redirect straight to authorized role portal
    if (pendingLoginRedirect && authorizedRole) {
      const targetSection = getDefaultSectionForRole(authorizedRole);
      setPendingLoginRedirect(false);
      setRoleExplicitlySet(true);
      setDashboardRole(authorizedRole);
      setDashboardSection(targetSection);
      setView('dashboard');
      const nextPath = getPortalPath(authorizedRole, targetSection);
      if (window.location.pathname !== nextPath || window.location.hash) {
        window.history.replaceState(null, '', nextPath);
      }
      showToast(`Signed in to ${authorizedRole.charAt(0).toUpperCase() + authorizedRole.slice(1)} Portal.`);
      return;
    }

    // 2. Protected route guard for /admin/dashboard, /farmer/dashboard, /customer/dashboard
    if (view === 'dashboard' || view === 'account') {
      if (!authorizedRole) {
        setView('login');
        if (window.location.pathname !== '/login' || window.location.hash) {
          window.history.replaceState(null, '', '/login');
        }
        return;
      }

      if (dashboardRole !== authorizedRole || !roleExplicitlySet) {
        const wasMismatch = roleExplicitlySet && dashboardRole !== authorizedRole;
        const targetSection = getDefaultSectionForRole(authorizedRole);
        setRoleExplicitlySet(true);
        setDashboardRole(authorizedRole);
        setDashboardSection(targetSection);
        const nextPath = getPortalPath(authorizedRole, targetSection);
        if (window.location.pathname !== nextPath || window.location.hash) {
          window.history.replaceState(null, '', nextPath);
        }
        if (wasMismatch) {
          showToast(
            `Redirected to your authorized ${authorizedRole.charAt(0).toUpperCase() + authorizedRole.slice(1)} Portal.`
          );
        }
      }
      return;
    }

    // Keep default role synced even on storefront pages
    if (authorizedRole && !roleExplicitlySet) {
      setDashboardRole(authorizedRole);
    }
  }, [authReady, authorizedRole, view, dashboardRole, roleExplicitlySet, pendingLoginRedirect]);

  // Listen to browser Back/Forward navigation
  useEffect(() => {
    const syncFromLocation = () => {
      const parsed = parseAppRoute();
      setView(parsed.view);
      if (parsed.view === 'product' && parsed.productId) {
        setSelectedProductId(parsed.productId);
      }
      if (parsed.role) {
        setDashboardRole(parsed.role);
        setRoleExplicitlySet(true);
      }
      if (parsed.section) {
        setDashboardSection(parsed.section);
      }
    };
    window.addEventListener('hashchange', syncFromLocation);
    window.addEventListener('popstate', syncFromLocation);
    return () => {
      window.removeEventListener('hashchange', syncFromLocation);
      window.removeEventListener('popstate', syncFromLocation);
    };
  }, []);

  const navigateView = (nextView: AppView) => {
    if (nextView === 'dashboard' || nextView === 'account') {
      if (!authorizedRole) {
        setView('login');
        if (window.location.pathname !== '/login' || window.location.hash) {
          window.history.pushState(null, '', '/login');
        }
        return;
      }
      const nextSection = getDefaultSectionForRole(authorizedRole);
      setRoleExplicitlySet(true);
      setDashboardRole(authorizedRole);
      setDashboardSection(nextSection);
      setView('dashboard');
      const nextPath = getPortalPath(authorizedRole, nextSection);
      if (window.location.pathname !== nextPath || window.location.hash) {
        window.history.pushState(null, '', nextPath);
      }
      return;
    }

    setView(nextView);
    const nextPath = nextView === 'home' ? '/' : `/${nextView}`;
    if (window.location.pathname !== nextPath || window.location.hash) {
      window.history.pushState(null, '', nextPath);
    }
  };

  const navigateDashboard = (role: DashboardRole, section: string) => {
    if (!authorizedRole) {
      setView('login');
      if (window.location.pathname !== '/login' || window.location.hash) {
        window.history.pushState(null, '', '/login');
      }
      return;
    }
    // Always enforce the user's authoritative Firestore role
    const safeRole: DashboardRole = authorizedRole;
    const safeSection = role === authorizedRole ? section : getDefaultSectionForRole(authorizedRole);
    setRoleExplicitlySet(true);
    setDashboardRole(safeRole);
    setDashboardSection(safeSection);
    setView('dashboard');
    const nextPath = getPortalPath(safeRole, safeSection);
    if (window.location.pathname !== nextPath || window.location.hash) {
      window.history.pushState(null, '', nextPath);
    }
  };

  // Registration-first Auth subscription (NEVER auto-creates non-admin accounts on login!)
  useEffect(() => {
    const unsub = onAuthStateChanged(auth, async (nextUser) => {
      setUser(nextUser);
      if (nextUser && nextUser.emailVerified) {
        try {
          const userSnap = await getDoc(doc(db, 'users', nextUser.uid));
          if (userSnap.exists()) {
            const prof = userSnap.data() as UserProfile;
            if (prof.blocked || prof.accountStatus === 'deactivated') {
              await signOut(auth);
              setUserProfile(null);
              setPendingGoogleUser(null);
              showToast('Your account has been deactivated by administration.');
            } else {
              if (prof.emailVerified !== true) {
                try {
                  await updateDoc(doc(db, 'users', nextUser.uid), {
                    emailVerified: true,
                    updatedAt: serverTimestamp(),
                  });
                  prof.emailVerified = true;
                } catch {
                  // Non-fatal
                }
              }
              setUserProfile(prof);
              setPendingGoogleUser(null);
            }
          } else if (
            nextUser.email?.toLowerCase() === BOOTSTRAPPED_ADMIN_EMAIL.toLowerCase()
          ) {
            const adminProf = await ensureBootstrappedAdminDoc(nextUser);
            setUserProfile(adminProf);
            setPendingGoogleUser(null);
          } else {
            // Unregistered user — do NOT create profile or grant dashboard access!
            setUserProfile(null);
          }
        } catch {
          setUserProfile(null);
        }
      } else {
        setUserProfile(null);
      }
      setAuthReady(true);
    });
    return unsub;
  }, []);

  // Public catalog listeners (live sync for marketplace data; one-time reads for reference tables)
  useEffect(() => {
    let active = true;
    const loadReferenceData = async () => {
      const [catsRes, couponsRes, locMetaRes, statesRes, districtsRes, taluksRes] =
        await Promise.allSettled([
          getDocs(query(collection(db, 'categories'), limit(20))),
          getDocs(query(collection(db, 'coupons'), where('active', '==', true), limit(10))),
          getDoc(doc(db, 'settings', 'locations')),
          getDocs(query(collection(db, 'states'), limit(60))),
          getDocs(query(collection(db, 'districts'), limit(200))),
          getDocs(query(collection(db, 'taluks'), limit(200))),
        ]);
      if (!active) return;
      if (catsRes.status === 'fulfilled') {
        setCategories(catsRes.value.docs.map((d) => d.data() as Category));
      }
      if (couponsRes.status === 'fulfilled') {
        setCoupons(couponsRes.value.docs.map((d) => d.data() as Coupon));
      }
      if (locMetaRes.status === 'fulfilled' && locMetaRes.value.exists()) {
        setLocationMeta(locMetaRes.value.data() as LocationDbMeta);
      }
      if (statesRes.status === 'fulfilled') {
        setStateOverrides(statesRes.value.docs.map((d) => d.data() as IndiaStateView));
      }
      if (districtsRes.status === 'fulfilled') {
        setDistrictOverrides(districtsRes.value.docs.map((d) => d.data() as IndiaDistrictView));
      }
      if (taluksRes.status === 'fulfilled') {
        setTalukOverrides(taluksRes.value.docs.map((d) => d.data() as IndiaTalukView));
      }
    };
    void loadReferenceData();

    setCatalogError('');
    const unsubProds = onSnapshot(
      query(
        collection(db, 'products'),
        where('status', '==', 'active'),
        limit(120)
      ),
      (snap) => {
        const publicActive = snap.docs
          .map((d) => normalizeFirestoreProduct(d.id, d.data() as Record<string, unknown>))
          .filter((p) => p.status === 'active' && p.isActive !== false && p.stockQty > 0);
        setProducts(publicActive);
        setCatalogError('');
        setCatalogLoaded(true);
      },
      (err) => {
        console.error('Products catalog listener error:', err);
        setCatalogError(
          err instanceof Error
            ? err.message
            : 'Unable to reach the marketplace database. Please check your internet connection and retry.'
        );
        setCatalogLoaded(true);
      }
    );
    const unsubFarmers = onSnapshot(
      query(collection(db, 'farmerProfiles'), where('status', '==', 'approved'), limit(30)),
      (snap) => setFarmers(snap.docs.map((d) => d.data() as FarmerProfile)),
      () => {}
    );
    const unsubSettings = onSnapshot(
      doc(db, 'settings', 'platform'),
      (snap) => {
        if (snap.exists()) setSettings(snap.data() as PlatformSettings);
      },
      () => {}
    );
    setCustomerCatalogLoaded(true);
    const unsubMarketPrices = onSnapshot(
      query(collection(db, 'marketPrices'), limit(120)),
      (snap) => setMarketPrices(snap.docs.map((d) => d.data() as MarketPriceRecord)),
      () => {}
    );

    return () => {
      active = false;
      unsubProds();
      unsubFarmers();
      unsubSettings();
      unsubMarketPrices();
    };
  }, [catalogRetryKey]);

  // User-scoped listeners
  useEffect(() => {
    if (!authReady || !user || !userProfile) {
      setOrders([]);
      setFarmerOrders([]);
      setMyFarmProfiles([]);
      setNotifications([]);
      setWishlistIds([]);
      setInventoryLogs([]);
      setMyCustomerProducts([]);
      return;
    }

    const uid = user.uid;
    const unsubOrders = onSnapshot(
      query(collection(db, 'orders'), where('customerId', '==', uid), limit(40)),
      (snap) => setOrders(snap.docs.map((d) => d.data() as OrderRecord)),
      () => {}
    );
    const unsubFarmerOrders = onSnapshot(
      query(collection(db, 'orders'), where('farmerOwnerId', '==', uid), limit(40)),
      (snap) => setFarmerOrders(snap.docs.map((d) => d.data() as OrderRecord)),
      () => {}
    );
    const unsubMyFarms = onSnapshot(
      query(collection(db, 'farmerProfiles'), where('ownerId', '==', uid), limit(10)),
      (snap) => setMyFarmProfiles(snap.docs.map((d) => d.data() as FarmerProfile)),
      () => {}
    );
    const unsubNotifs = onSnapshot(
      query(collection(db, 'notifications'), where('userId', '==', uid), limit(25)),
      (snap) => setNotifications(snap.docs.map((d) => d.data() as NotificationItem)),
      () => {}
    );
    const unsubWish = onSnapshot(
      query(collection(db, 'wishlists', uid, 'items'), limit(50)),
      (snap) => setWishlistIds(snap.docs.map((d) => d.id)),
      () => {}
    );
    const unsubLogs = onSnapshot(
      query(collection(db, 'inventoryLogs'), where('farmerOwnerId', '==', uid), limit(30)),
      (snap) => setInventoryLogs(snap.docs.map((d) => d.data() as InventoryLog)),
      () => {}
    );

    return () => {
      unsubOrders();
      unsubFarmerOrders();
      unsubMyFarms();
      unsubNotifs();
      unsubWish();
      unsubLogs();
    };
  }, [authReady, user, userProfile]);

  // Admin-scoped listeners
  useEffect(() => {
    if (!authReady || !isAdmin) {
      setAdminUsers([]);
      setAdminFarmers([]);
      setAdminProducts([]);
      setAdminCustomerProducts([]);
      setAdminOrders([]);
      setPayouts([]);
      return;
    }
    const unsubU = onSnapshot(
      query(collection(db, 'users'), limit(100)),
      (snap) => setAdminUsers(snap.docs.map((d) => d.data() as UserProfile)),
      () => {}
    );
    const unsubF = onSnapshot(
      query(collection(db, 'farmerProfiles'), limit(100)),
      (snap) => setAdminFarmers(snap.docs.map((d) => d.data() as FarmerProfile)),
      () => {}
    );
    const unsubP = onSnapshot(
      query(collection(db, 'products'), limit(100)),
      (snap) => setAdminProducts(snap.docs.map((d) => d.data() as Product)),
      () => {}
    );
    const unsubCP = onSnapshot(
      query(collection(db, 'customerProducts'), limit(100)),
      (snap) => setAdminCustomerProducts(snap.docs.map((d) => d.data() as CustomerProduct)),
      () => {}
    );
    const unsubO = onSnapshot(
      query(collection(db, 'orders'), limit(100)),
      (snap) => setAdminOrders(snap.docs.map((d) => d.data() as OrderRecord)),
      () => {}
    );
    const unsubPay = onSnapshot(
      query(collection(db, 'payouts'), limit(50)),
      (snap) => setPayouts(snap.docs.map((d) => d.data() as PayoutRecord)),
      () => {}
    );
    const unsubAdminCoupons = onSnapshot(
      query(collection(db, 'coupons'), where('active', '==', true), limit(10)),
      (snap) => setCoupons(snap.docs.map((d) => d.data() as Coupon)),
      () => {}
    );
    const unsubAdminLocMeta = onSnapshot(
      doc(db, 'settings', 'locations'),
      (snap) => {
        if (snap.exists()) setLocationMeta(snap.data() as LocationDbMeta);
      },
      () => {}
    );
    const unsubAdminStates = onSnapshot(
      query(collection(db, 'states'), limit(60)),
      (snap) => setStateOverrides(snap.docs.map((d) => d.data() as IndiaStateView)),
      () => {}
    );
    const unsubAdminDistricts = onSnapshot(
      query(collection(db, 'districts'), limit(200)),
      (snap) => setDistrictOverrides(snap.docs.map((d) => d.data() as IndiaDistrictView)),
      () => {}
    );
    const unsubAdminTaluks = onSnapshot(
      query(collection(db, 'taluks'), limit(200)),
      (snap) => setTalukOverrides(snap.docs.map((d) => d.data() as IndiaTalukView)),
      () => {}
    );

    return () => {
      unsubU();
      unsubF();
      unsubP();
      unsubCP();
      unsubO();
      unsubPay();
      unsubAdminCoupons();
      unsubAdminLocMeta();
      unsubAdminStates();
      unsubAdminDistricts();
      unsubAdminTaluks();
    };
  }, [authReady, isAdmin]);

  const handleSignIn = () => {
    navigateView('login');
  };

  const handleResendVerification = async () => {
    if (auth.currentUser && !auth.currentUser.emailVerified) {
      await sendEmailVerification(auth.currentUser);
      showToast('Verification link sent.');
    }
  };

  const handleSignOut = async () => {
    setPendingLoginRedirect(false);
    setPendingGoogleUser(null);
    setRoleExplicitlySet(false);
    setUserProfile(null);
    setDashboardRole('customer');
    setDashboardSection('marketplace');
    await signOut(auth);
    setView('login');
    if (window.location.pathname !== '/login' || window.location.hash) {
      window.history.replaceState(null, '', '/login');
    }
    showToast('Signed out. Please login to access your portal.');
  };

  const dashboardFarmers = useMemo(() => {
    const map = new Map<string, FarmerProfile>();
    farmers.forEach((f) => map.set(f.id, f));
    myFarmProfiles.forEach((f) => map.set(f.id, f));
    return Array.from(map.values());
  }, [farmers, myFarmProfiles]);

  const addToCart = (product: Product, qty = 1) => {
    if (!user || !user.emailVerified) {
      showToast('Please sign in to add products to your cart or place orders.');
      navigateView('login');
      return;
    }
    if (product.status !== 'active' || product.isActive === false || product.stockQty <= 0) {
      showToast('This product is currently unavailable or out of stock.');
      return;
    }
    setCart((prev) => {
      const idx = prev.findIndex((item) => item.product.id === product.id);
      if (idx >= 0) {
        const next = [...prev];
        next[idx] = {
          product,
          quantity: Math.min(product.stockQty, next[idx].quantity + qty),
        };
        return next;
      }
      return [...prev, { product, quantity: Math.min(product.stockQty, Math.max(product.minOrderQty, qty)) }];
    });
    showToast(`Added ${product.title} to your bag.`);
  };

  const handleBuyNow = (product: Product, qty?: number) => {
    if (!user || !user.emailVerified) {
      showToast('Please sign in to buy products and place orders.');
      navigateView('login');
      return;
    }
    if (product.status !== 'active' || product.isActive === false || product.stockQty <= 0) {
      showToast('This product is currently unavailable or out of stock.');
      return;
    }
    addToCart(product, qty ?? (product.minOrderQty || 1));
    setCartOpen(true);
  };

  const updateCartQty = (productId: string, qty: number) => {
    if (qty <= 0) {
      setCart((prev) => prev.filter((item) => item.product.id !== productId));
      return;
    }
    setCart((prev) =>
      prev.map((item) => (item.product.id === productId ? { ...item, quantity: qty } : item))
    );
  };

  const handleToggleWishlist = async (productId: string) => {
    if (!user || !user.emailVerified) {
      navigateView('login');
      return;
    }
    const exists = wishlistIds.includes(productId);
    await toggleWishlist(user.uid, productId, exists);
    showToast(exists ? 'Removed from wishlist.' : 'Saved to wishlist.');
  };

  const handleAiRecommendations = async () => {
    if (products.length === 0 || aiPickLoading) return;
    setAiPickLoading(true);
    try {
      const res = await fetch('/api/ai/recommendations', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          catalog: products.map((p) => ({
            id: p.id,
            title: p.title,
            categorySlug: p.categorySlug,
            location: p.location,
            organic: p.organic,
            pricePerUnit: p.pricePerUnit,
            unit: p.unit,
            rating: p.rating,
            soldCount: p.soldCount,
          })),
          location: userProfile?.location || 'Tamil Nadu',
          viewedCategory: categoryFilter !== 'all' ? categoryFilter : undefined,
          searchQuery: searchTerm || undefined,
          pastTitles: orders.slice(0, 5).map((o) => o.productTitle),
        }),
      });
      if (!res.ok) throw new Error('Unable to generate suggestions right now.');
      const data = (await res.json()) as {
        recommendations?: Array<{ productId: string; reason: string }>;
      };
      setAiPicks(data.recommendations || []);
    } catch {
      showToast('AI recommendations are temporarily unavailable.');
    } finally {
      setAiPickLoading(false);
    }
  };

  const handleQuickSeed = async () => {
    if (!user || !isAdmin) return;
    setSeedBusy(true);
    try {
      const res = await seedMarketplaceCore(user.uid);
      showToast(`Added ${res.created} starter marketplace items.`);
    } catch {
      showToast('Could not populate starter items.');
    } finally {
      setSeedBusy(false);
    }
  };

  const displayCategories = useMemo(() => {
    const map = new Map<string, { slug: string; name: string; description: string; imageUrl?: string; subcategories: string[] }>();
    for (const fc of FOOD_CATEGORIES) {
      map.set(fc.slug, {
        slug: fc.slug,
        name: fc.name,
        description: fc.description,
        imageUrl: fc.imageUrl,
        subcategories: fc.subcategories,
      });
    }
    for (const c of categories) {
      if (!map.has(c.slug)) {
        map.set(c.slug, {
          slug: c.slug,
          name: c.name,
          description: c.description,
          subcategories: [],
        });
      }
    }
    return Array.from(map.values());
  }, [categories]);

  const subcategoryOfferCounts = useMemo(() => {
    const counts = new Map<string, number>();
    for (const p of products) {
      const key = (p.subcategory || '').trim().toLowerCase();
      if (!key) continue;
      counts.set(key, (counts.get(key) || 0) + 1);
    }
    return counts;
  }, [products]);

  const indiaLocations = useMemo(
    () => mergeIndiaLocations(stateOverrides, districtOverrides, talukOverrides),
    [stateOverrides, districtOverrides, talukOverrides]
  );

  const activeFilterState = stateFilterId ? indiaLocations.statesById.get(stateFilterId) : undefined;
  const availableFilterDistricts = useMemo(
    () => (stateFilterId ? (indiaLocations.districtsByState.get(stateFilterId) || []).filter((d) => d.isActive) : []),
    [indiaLocations.districtsByState, stateFilterId]
  );
  const activeFilterDistrict = districtFilterId
    ? availableFilterDistricts.find((d) => d.districtId === districtFilterId)
    : undefined;
  const availableFilterTaluks = useMemo(
    () => (districtFilterId ? (indiaLocations.taluksByDistrict.get(districtFilterId) || []).filter((t) => t.isActive) : []),
    [indiaLocations.taluksByDistrict, districtFilterId]
  );

  const clearLocationFilters = () => {
    setStateFilterId('');
    setDistrictFilterId('');
    setTalukFilter('');
    setVillageFilter('');
    setPinFilter('');
    setCustomerCoords(null);
    setGpsNotice('');
    if (sortBy === 'nearest') setSortBy('popular');
  };

  const handleToggleNearbyGps = () => {
    if (customerCoords) {
      setCustomerCoords(null);
      setGpsNotice('');
      if (sortBy === 'nearest') setSortBy('popular');
      return;
    }
    if (!navigator.geolocation) {
      setGpsNotice('GPS is not supported in this browser.');
      return;
    }
    setGpsNotice('Finding nearby farms...');
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setCustomerCoords({
          lat: Math.round(pos.coords.latitude * 10000) / 10000,
          lng: Math.round(pos.coords.longitude * 10000) / 10000,
        });
        setSortBy('nearest');
        setGpsNotice('Sorted by closest farm');
      },
      () => setGpsNotice('Location access denied. Filter by State, District, or PIN instead.'),
      { enableHighAccuracy: false, timeout: 8000 }
    );
  };

  const hasActiveLocationFilter = Boolean(
    stateFilterId || districtFilterId || talukFilter.trim() || villageFilter.trim() || pinFilter.trim() || customerCoords
  );

  const getProductDistance = (p: Product): number | null => {
    if (!customerCoords || typeof p.latitude !== 'number' || typeof p.longitude !== 'number') return null;
    return calculateDistanceKm(customerCoords.lat, customerCoords.lng, p.latitude, p.longitude);
  };

  const filteredProducts = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    const talukQ = talukFilter.trim().toLowerCase();
    const villageQ = villageFilter.trim().toLowerCase();
    const pinQ = pinFilter.trim();
    const validPinFilter = pinQ.length === 6 && isValidPinCode(pinQ);
    const stateNameQ = activeFilterState?.stateName.toLowerCase() || '';
    const distNameQ = activeFilterDistrict?.districtName.toLowerCase() || '';

    return products
      .filter((p) => {
        if (categoryFilter !== 'all' && p.categorySlug !== categoryFilter) return false;
        if (
          subcategoryFilter !== 'all' &&
          (p.subcategory || '').trim().toLowerCase() !== subcategoryFilter.toLowerCase()
        ) {
          return false;
        }
        if (stateNameQ) {
          const pState = (p.state || '').toLowerCase();
          const pLoc = (p.location || '').toLowerCase();
          if (pState !== stateNameQ && !pLoc.includes(stateNameQ)) return false;
        }
        if (distNameQ) {
          const pDist = (p.district || '').toLowerCase();
          const pLoc = (p.location || '').toLowerCase();
          if (pDist !== distNameQ && !pLoc.includes(distNameQ)) return false;
        }
        if (talukQ) {
          const pTaluk = (p.taluk || '').toLowerCase();
          const pFull = (p.farmLocation || p.location || '').toLowerCase();
          if (!pTaluk.includes(talukQ) && !pFull.includes(talukQ)) return false;
        }
        if (villageQ) {
          const pVil = (p.village || '').toLowerCase();
          const pFull = (p.farmLocation || p.location || '').toLowerCase();
          if (!pVil.includes(villageQ) && !pFull.includes(villageQ)) return false;
        }
        if (validPinFilter) {
          if (p.deliveryAvailable === false && p.pinCode !== pinQ) return false;
          if (p.serviceablePinCodes && p.serviceablePinCodes.length > 0) {
            if (!p.serviceablePinCodes.includes(pinQ) && p.pinCode !== pinQ) return false;
          }
        } else if (pinQ) {
          if (p.pinCode && !p.pinCode.startsWith(pinQ)) return false;
        }
        if (maxPriceFilter > 0 && p.pricePerUnit > maxPriceFilter) return false;
        if (organicOnly && !p.organic) return false;
        if (!q) return true;
        return (
          p.title.toLowerCase().includes(q) ||
          p.categorySlug.toLowerCase().includes(q) ||
          (p.subcategory || '').toLowerCase().includes(q) ||
          p.farmName.toLowerCase().includes(q) ||
          p.farmerName.toLowerCase().includes(q) ||
          p.location.toLowerCase().includes(q) ||
          (p.state || '').toLowerCase().includes(q) ||
          (p.district || '').toLowerCase().includes(q) ||
          (p.taluk || '').toLowerCase().includes(q) ||
          (p.village || '').toLowerCase().includes(q) ||
          (p.pinCode || '').includes(q) ||
          (p.serviceablePinCodes || []).some((code) => code.includes(q))
        );
      })
      .sort((a, b) => {
        if (sortBy === 'nearest' && customerCoords) {
          const da = getProductDistance(a) ?? Number.POSITIVE_INFINITY;
          const db = getProductDistance(b) ?? Number.POSITIVE_INFINITY;
          if (da !== db) return da - db;
        }
        if (sortBy === 'price_asc') return a.pricePerUnit - b.pricePerUnit;
        if (sortBy === 'price_desc') return b.pricePerUnit - a.pricePerUnit;
        return b.soldCount - a.soldCount;
      });
  }, [
    products,
    searchTerm,
    categoryFilter,
    subcategoryFilter,
    activeFilterState,
    activeFilterDistrict,
    talukFilter,
    villageFilter,
    pinFilter,
    customerCoords,
    maxPriceFilter,
    organicOnly,
    sortBy,
  ]);

  const mergedOrders = useMemo(() => {
    const map = new Map<string, OrderRecord>();
    for (const o of orders) map.set(o.id, o);
    for (const o of farmerOrders) map.set(o.id, o);
    return Array.from(map.values());
  }, [orders, farmerOrders]);

  const wishlistedProducts = useMemo(
    () => products.filter((p) => wishlistIds.includes(p.id)),
    [products, wishlistIds]
  );

  const cartCount = cart.reduce((s, item) => s + item.quantity, 0);

  const categoryNameBySlug = useMemo(() => {
    const map = new Map<string, string>();
    for (const fc of FOOD_CATEGORIES) map.set(fc.slug, fc.name);
    for (const c of categories) map.set(c.slug, c.name);
    return map;
  }, [categories]);

  const unifiedShopItems = useMemo<UnifiedCatalogItem[]>(() => {
    const q = searchTerm.trim().toLowerCase();
    const talukQ = talukFilter.trim().toLowerCase();
    const villageQ = villageFilter.trim().toLowerCase();
    const pinQ = pinFilter.trim();
    const validPinFilter = pinQ.length === 6 && isValidPinCode(pinQ);
    const stateNameQ = activeFilterState?.stateName.toLowerCase() || '';
    const distNameQ = activeFilterDistrict?.districtName.toLowerCase() || '';

    const all = buildUnifiedCatalog(products, [], categoryNameBySlug);

    return all
      .filter((item) => {
        if (sellerTypeFilter !== 'all' && item.kind !== sellerTypeFilter) return false;
        if (categoryFilter !== 'all') {
          const catSlugMatch = item.categorySlug.toLowerCase() === categoryFilter.toLowerCase();
          const catLabelMatch = item.categoryLabel
            .toLowerCase()
            .includes(categoryFilter.toLowerCase());
          if (!catSlugMatch && !catLabelMatch) return false;
        }
        if (subcategoryFilter !== 'all') {
          const subQ = subcategoryFilter.toLowerCase();
          const matchesSub =
            item.title.toLowerCase().includes(subQ) ||
            (item.product?.subcategory || '').toLowerCase() === subQ;
          if (!matchesSub) return false;
        }
        if (stateNameQ) {
          if (
            item.state.toLowerCase() !== stateNameQ &&
            !item.location.toLowerCase().includes(stateNameQ)
          ) {
            return false;
          }
        }
        if (distNameQ) {
          if (
            item.district.toLowerCase() !== distNameQ &&
            !item.location.toLowerCase().includes(distNameQ)
          ) {
            return false;
          }
        }
        if (talukQ) {
          const rawTaluk = (item.product?.taluk || item.customerProduct?.taluk || '').toLowerCase();
          if (!rawTaluk.includes(talukQ) && !item.location.toLowerCase().includes(talukQ)) return false;
        }
        if (villageQ) {
          const rawVil = (item.product?.village || item.customerProduct?.village || '').toLowerCase();
          if (!rawVil.includes(villageQ) && !item.location.toLowerCase().includes(villageQ)) return false;
        }
        if (validPinFilter && item.product) {
          const p = item.product;
          if (p.deliveryAvailable === false && p.pinCode !== pinQ) return false;
          if (p.serviceablePinCodes && p.serviceablePinCodes.length > 0) {
            if (!p.serviceablePinCodes.includes(pinQ) && p.pinCode !== pinQ) return false;
          }
        } else if (pinQ) {
          const pPin = item.product?.pinCode || item.customerProduct?.pinCode || '';
          if (pPin && !pPin.startsWith(pinQ)) return false;
        }
        if (maxPriceFilter > 0 && item.price > maxPriceFilter) return false;
        if (minRatingFilter > 0 && item.rating < minRatingFilter) return false;
        if (organicOnly && !item.organic) return false;
        if (!q) return true;
        return (
          item.title.toLowerCase().includes(q) ||
          item.categoryLabel.toLowerCase().includes(q) ||
          item.categorySlug.toLowerCase().includes(q) ||
          (item.product?.subcategory || '').toLowerCase().includes(q) ||
          item.sellerName.toLowerCase().includes(q) ||
          item.location.toLowerCase().includes(q) ||
          item.state.toLowerCase().includes(q) ||
          item.district.toLowerCase().includes(q) ||
          (item.product?.pinCode || '').includes(q)
        );
      })
      .sort((a, b) => {
        if (sortBy === 'nearest' && customerCoords) {
          const da = a.product ? (getProductDistance(a.product) ?? Number.POSITIVE_INFINITY) : Number.POSITIVE_INFINITY;
          const db = b.product ? (getProductDistance(b.product) ?? Number.POSITIVE_INFINITY) : Number.POSITIVE_INFINITY;
          if (da !== db) return da - db;
        }
        if (sortBy === 'newest') return b.createdAtMs - a.createdAtMs;
        if (sortBy === 'price_asc') return a.price - b.price;
        if (sortBy === 'price_desc') return b.price - a.price;
        return b.soldCount - a.soldCount || b.rating - a.rating;
      });
  }, [
    products,
    publicCustomerProducts,
    categoryNameBySlug,
    sellerTypeFilter,
    categoryFilter,
    subcategoryFilter,
    activeFilterState,
    activeFilterDistrict,
    talukFilter,
    villageFilter,
    pinFilter,
    maxPriceFilter,
    minRatingFilter,
    organicOnly,
    searchTerm,
    sortBy,
    customerCoords,
  ]);

  const activeCouponForDisplay = useMemo(() => coupons.find((c) => c.active) || null, [coupons]);

  const wishlistIdSet = useMemo(() => new Set(wishlistIds), [wishlistIds]);

  const clearAllShopFilters = () => {
    setSearchTerm('');
    setCategoryFilter('all');
    setSubcategoryFilter('all');
    setSellerTypeFilter('all');
    setMaxPriceFilter(0);
    setMinRatingFilter(0);
    setOrganicOnly(false);
    clearLocationFilters();
    setSortBy('popular');
  };

  const hasAnyShopFilter = Boolean(
    searchTerm.trim() ||
      categoryFilter !== 'all' ||
      subcategoryFilter !== 'all' ||
      sellerTypeFilter !== 'all' ||
      maxPriceFilter > 0 ||
      minRatingFilter > 0 ||
      organicOnly ||
      hasActiveLocationFilter
  );

  // Keep reference clean for legacy TS checks
  void filteredProducts;
  void subcategoryOfferCounts;

  const isPortalView = view === 'dashboard' || view === 'account';

  return (
    <div className="min-h-screen bg-[#F8F8F5] flex flex-col">
      {!isPortalView && (
        <Navbar
          activeView={view}
          onNavigate={navigateView}
          cartCount={cartCount}
          onOpenCart={() => setCartOpen(true)}
          isSignedIn={Boolean(user && user.emailVerified && userProfile)}
          userName={userProfile?.fullName || userProfile?.displayName || user?.displayName || undefined}
          onOpenLogin={() => {
            setPendingGoogleUser(null);
            navigateView('login');
          }}
          onOpenRegister={() => {
            setPendingGoogleUser(null);
            navigateView('register');
          }}
          products={products}
          onSelectProduct={(p) => openProductDetails(p)}
          onSearchSubmit={({ query, categorySlug, subcategory, organicOnly: orgFlag }) => {
            setSearchTerm(query);
            setCategoryFilter(categorySlug || 'all');
            setSubcategoryFilter(subcategory || 'all');
            setOrganicOnly(Boolean(orgFlag));
            navigateView('shop');
          }}
          deliveryLabel={
            stateFilterId
              ? indiaLocations.statesById.get(stateFilterId)?.stateName || 'India'
              : userProfile?.state || 'India'
          }
          availableStates={indiaLocations.states.filter((s) => s.isActive).map((s) => s.stateName)}
          onSelectDeliveryState={(stateName) => {
            const match = indiaLocations.states.find((s) => s.stateName === stateName);
            setStateFilterId(match?.stateId || '');
            setDistrictFilterId('');
            setTalukFilter('');
            setVillageFilter('');
            if (stateName) showToast(`Showing harvests for ${stateName}`);
          }}
          language={language}
          onChangeLanguage={setLanguage}
        />
      )}

      <main className="flex-1">
        {view === 'login' && (
          <LoginPage
            onSuccess={(profile, authUser) => {
              setRegistrationNotice(null);
              setPendingGoogleUser(null);
              setUser(authUser);
              setUserProfile(profile);
              setPendingLoginRedirect(true);
            }}
            onRequireGoogleRegister={(gUser) => {
              setPendingGoogleUser(gUser);
              setRegistrationNotice(null);
              navigateView('register');
            }}
            onNavigateRegister={() => {
              setPendingGoogleUser(null);
              setRegistrationNotice(null);
              navigateView('register');
            }}
            registrationNotice={registrationNotice}
            unverifiedEmail={user && !user.emailVerified ? user.email : null}
            onResendVerification={handleResendVerification}
            onSignOut={handleSignOut}
          />
        )}

        {view === 'register' && (
          <RegisterPage
            indiaLocations={indiaLocations}
            pendingGoogleUser={pendingGoogleUser}
            onStartGoogleAuth={(gUser) => {
              setPendingGoogleUser(gUser);
              setRegistrationNotice(null);
            }}
            onExistingGoogleAccount={(profile, gUser) => {
              setPendingGoogleUser(null);
              setRegistrationNotice(null);
              setUser(gUser);
              setUserProfile(profile);
              setPendingLoginRedirect(true);
              showToast('Welcome back! Signed in with your existing Google account.');
            }}
            onCancelGoogleRegistration={async () => {
              setPendingGoogleUser(null);
              await signOut(auth);
              navigateView('login');
            }}
            onEmailRegistrationComplete={(registeredEmail, registeredRole) => {
              setRegistrationNotice(
                `Registration complete for ${registeredEmail} (${registeredRole === 'farmer' ? 'Farmer — pending verification' : 'Customer'}). Check your inbox to verify your email, then log in below.`
              );
              navigateView('login');
            }}
            onGoogleRegistrationComplete={(profile, gUser) => {
              setPendingGoogleUser(null);
              setUser(gUser);
              setUserProfile(profile);
              setPendingLoginRedirect(true);
            }}
            onNavigateLogin={() => {
              setPendingGoogleUser(null);
              navigateView('login');
            }}
          />
        )}

        {view === 'home' && (
          <AmazonHomepage
            catalogLoaded={catalogLoaded}
            catalogError={catalogError}
            onRetryCatalog={() => {
              setCatalogLoaded(false);
              setCatalogError('');
              setCatalogRetryKey((k) => k + 1);
            }}
            products={products}
            publicCustomerProducts={[]}
            marketPrices={marketPrices}
            platformSettings={settings}
            canSellProduce={!user || userProfile?.role === 'farmer' || isAdmin}
            farmers={farmers}
            coupons={coupons}
            recentlyViewedIds={recentlyViewedIds}
            wishlistIds={wishlistIds}
            isAdmin={isAdmin}
            seedBusy={seedBusy}
            onQuickSeed={() => void handleQuickSeed()}
            onOpenCategory={(slug, opts) => {
              setCategoryFilter(slug);
              setSubcategoryFilter(opts?.subcategory || 'all');
              setSearchTerm(opts?.query || '');
              setOrganicOnly(Boolean(opts?.organicOnly));
              navigateView('shop');
            }}
            onOpenMarketplace={() => {
              clearAllShopFilters();
              navigateView('shop');
            }}
            onOpenFarmers={() => navigateView('farmers')}
            onOpenAdvisor={() => navigateView('advisor')}
            onOpenSell={() => {
              if (isAdmin) {
                navigateDashboard('admin', 'products');
              } else if (user && user.emailVerified && userProfile?.role === 'farmer') {
                navigateDashboard('farmer', 'add-product');
              } else if (user) {
                navigateView('farmers');
              } else {
                navigateView('register');
              }
            }}
            onSelectProduct={(p) => openProductDetails(p)}
            onSelectCustomerProduct={setSelectedCustomerProduct}
            onAddToCart={addToCart}
            onBuyNow={(p) => handleBuyNow(p)}
            onToggleWishlist={(id) => void handleToggleWishlist(id)}
          />
        )}

        {view === 'shop' && (
          <div className="max-w-[1440px] mx-auto px-3 sm:px-6 py-6 sm:py-8 space-y-5">
            {/* Compact Marketplace Header + Search + Sort */}
            <div className="bg-white border border-[#E3E6DF] rounded-xl p-4 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h1 className="font-display text-2xl sm:text-3xl font-semibold text-[#18221B]">
                    Browse Products
                  </h1>
                  <p className="text-xs sm:text-sm text-[#56635A]">
                    Shop approved, in-stock harvests directly from verified farmers.
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setMobileFiltersOpen((v) => !v)}
                    className="lg:hidden inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium bg-[#F8F8F5] border border-[#E3E6DF] text-[#18221B] rounded-lg cursor-pointer"
                  >
                    <SlidersHorizontal className="w-3.5 h-3.5" />
                    Filters
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleAiRecommendations()}
                    disabled={aiPickLoading || products.length === 0}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium bg-[#EAF2EC] text-[#1E5631] rounded-lg hover:bg-[#1E5631] hover:text-white transition-colors cursor-pointer whitespace-nowrap disabled:opacity-50"
                  >
                    <Sparkles className="w-3.5 h-3.5" />
                    {aiPickLoading ? 'Selecting...' : 'Suggest picks'}
                  </button>
                </div>
              </div>

              <div className="flex flex-col sm:flex-row gap-2.5">
                <div className="relative flex-1">
                  <Search className="w-4 h-4 text-[#86928A] absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={searchTerm}
                    onChange={(e) => setSearchTerm(e.target.value)}
                    placeholder="Search vegetables, fruits, rice, sellers, state, district, or PIN..."
                    className="w-full pl-9 pr-3 py-2 text-sm bg-white border border-[#E3E6DF] rounded-lg focus:outline-none focus:border-[#1E5631]"
                  />
                </div>
                <div className="flex items-center gap-2">
                  <select
                    value={sortBy}
                    onChange={(e) => setSortBy(e.target.value as typeof sortBy)}
                    className="px-3 py-2 text-xs font-medium bg-[#F8F8F5] border border-[#E3E6DF] rounded-lg cursor-pointer focus:outline-none focus:border-[#1E5631]"
                  >
                    <option value="popular">Sort: Popularity</option>
                    <option value="newest">Sort: Newest</option>
                    <option value="price_asc">Price: Low to High</option>
                    <option value="price_desc">Price: High to Low</option>
                    {customerCoords && <option value="nearest">Nearest farms first</option>}
                  </select>
                  <div className="inline-flex border border-[#E3E6DF] rounded-lg overflow-hidden bg-[#F8F8F5] shrink-0">
                    <button
                      type="button"
                      aria-label="Grid view"
                      onClick={() => setShopViewMode('grid')}
                      className={`p-2 cursor-pointer ${shopViewMode === 'grid' ? 'bg-[#1E5631] text-white' : 'text-[#56635A]'}`}
                    >
                      <LayoutGrid className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      aria-label="List view"
                      onClick={() => setShopViewMode('list')}
                      className={`p-2 cursor-pointer ${shopViewMode === 'list' ? 'bg-[#1E5631] text-white' : 'text-[#56635A]'}`}
                    >
                      <List className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              </div>

              {categoryFilter !== 'all' && (getCategoryBySlug(categoryFilter)?.subcategories.length || 0) > 0 && (
                <div className="flex flex-wrap items-center gap-1.5 pt-1 border-t border-[#F1F3EE]">
                  <button
                    type="button"
                    onClick={() => setSubcategoryFilter('all')}
                    className={`px-2.5 py-1 text-[11px] font-medium rounded-md border cursor-pointer ${
                      subcategoryFilter === 'all'
                        ? 'bg-[#EAF2EC] border-[#1E5631] text-[#1E5631]'
                        : 'bg-white border-[#E3E6DF] text-[#56635A] hover:text-[#18221B]'
                    }`}
                  >
                    All {getCategoryBySlug(categoryFilter)?.name}
                  </button>
                  {getCategoryBySlug(categoryFilter)?.subcategories.map((sub) => (
                    <button
                      key={sub}
                      type="button"
                      onClick={() => setSubcategoryFilter(sub)}
                      className={`px-2.5 py-1 text-[11px] font-medium rounded-md border cursor-pointer ${
                        subcategoryFilter === sub
                          ? 'bg-[#EAF2EC] border-[#1E5631] text-[#1E5631]'
                          : 'bg-white border-[#E3E6DF] text-[#56635A] hover:text-[#18221B]'
                      }`}
                    >
                      {sub}
                    </button>
                  ))}
                </div>
              )}
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-[260px_1fr] gap-5 items-start">
              {/* Amazon-Style Left Sidebar Filters */}
              <aside
                className={`bg-white border border-[#E3E6DF] rounded-xl p-4 space-y-5 lg:sticky lg:top-28 ${
                  mobileFiltersOpen ? 'block' : 'hidden lg:block'
                }`}
              >
                <div className="flex items-center justify-between border-b border-[#E3E6DF] pb-2.5">
                  <h2 className="text-sm font-semibold text-[#18221B]">Filters</h2>
                  {hasAnyShopFilter && (
                    <button
                      type="button"
                      onClick={clearAllShopFilters}
                      className="text-[11px] font-medium text-[#B42318] hover:underline cursor-pointer inline-flex items-center gap-0.5"
                    >
                      <X className="w-3 h-3" /> Reset All
                    </button>
                  )}
                </div>

                {/* Categories */}
                <div className="space-y-1.5">
                  <p className="text-xs font-semibold text-[#18221B]">Categories</p>
                  <div className="space-y-0.5 max-h-52 overflow-y-auto pr-1">
                    <button
                      type="button"
                      onClick={() => {
                        setCategoryFilter('all');
                        setSubcategoryFilter('all');
                      }}
                      className={`w-full text-left px-2.5 py-1.5 text-xs rounded-md cursor-pointer ${
                        categoryFilter === 'all'
                          ? 'bg-[#EAF2EC] text-[#1E5631] font-semibold'
                          : 'text-[#56635A] hover:bg-[#F8F8F5]'
                      }`}
                    >
                      All Products
                    </button>
                    {displayCategories.map((cat) => (
                      <button
                        key={cat.slug}
                        type="button"
                        onClick={() => {
                          setCategoryFilter(cat.slug);
                          setSubcategoryFilter('all');
                        }}
                        className={`w-full text-left px-2.5 py-1.5 text-xs rounded-md cursor-pointer truncate ${
                          categoryFilter === cat.slug
                            ? 'bg-[#EAF2EC] text-[#1E5631] font-semibold'
                            : 'text-[#56635A] hover:bg-[#F8F8F5]'
                        }`}
                      >
                        {cat.name}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Price Range */}
                <div className="space-y-1.5 border-t border-[#F1F3EE] pt-3">
                  <p className="text-xs font-semibold text-[#18221B]">Price Range</p>
                  <select
                    value={maxPriceFilter}
                    onChange={(e) => setMaxPriceFilter(Number(e.target.value))}
                    className="w-full px-2.5 py-2 text-xs bg-white border border-[#E3E6DF] rounded-lg"
                  >
                    <option value={0}>Any price</option>
                    <option value={100}>Under ₹100</option>
                    <option value={250}>Under ₹250</option>
                    <option value={500}>Under ₹500</option>
                    <option value={1000}>Under ₹1,000</option>
                    <option value={2500}>Under ₹2,500</option>
                  </select>
                </div>

                {/* Product Rating */}
                <div className="space-y-1.5 border-t border-[#F1F3EE] pt-3">
                  <p className="text-xs font-semibold text-[#18221B]">Product Rating</p>
                  <select
                    value={minRatingFilter}
                    onChange={(e) => setMinRatingFilter(Number(e.target.value))}
                    className="w-full px-2.5 py-2 text-xs bg-white border border-[#E3E6DF] rounded-lg"
                  >
                    <option value={0}>All Ratings</option>
                    <option value={4}>4★ &amp; above</option>
                    <option value={3}>3★ &amp; above</option>
                    <option value={2}>2★ &amp; above</option>
                  </select>
                </div>

                {/* Availability */}
                <div className="space-y-1.5 border-t border-[#F1F3EE] pt-3">
                  <p className="text-xs font-semibold text-[#18221B]">Availability</p>
                  <p className="text-[11px] text-[#1E5631] font-medium">
                    Approved, in-stock items only
                  </p>
                  <label className="inline-flex items-center gap-2 text-xs text-[#18221B] cursor-pointer pt-1">
                    <input
                      type="checkbox"
                      checked={organicOnly}
                      onChange={(e) => setOrganicOnly(e.target.checked)}
                    />
                    <span>Organic only</span>
                  </label>
                </div>

                {/* India Location Filter */}
                <div className="space-y-3 border-t border-[#F1F3EE] pt-3">
                  <p className="text-xs font-semibold text-[#18221B] inline-flex items-center gap-1.5">
                    <MapPin className="w-3.5 h-3.5 text-[#1E5631]" />
                    Location Filter
                  </p>
                  <SearchableLocationSelect
                    label="State / UT"
                    placeholder="All States & UTs"
                    value={stateFilterId}
                    options={indiaLocations.states
                      .filter((s) => s.isActive)
                      .map((s) => ({
                        value: s.stateId,
                        label: s.stateName,
                        meta: s.type === 'UNION_TERRITORY' ? 'UT' : s.stateCode,
                      }))}
                    onChange={(nextState) => {
                      setStateFilterId(nextState);
                      setDistrictFilterId('');
                      setTalukFilter('');
                      setVillageFilter('');
                    }}
                  />
                  <SearchableLocationSelect
                    label="District"
                    disabled={!stateFilterId}
                    placeholder={stateFilterId ? 'All Districts' : 'Select State first'}
                    value={districtFilterId}
                    options={availableFilterDistricts.map((d) => ({
                      value: d.districtId,
                      label: d.districtName,
                      meta: d.districtCode,
                    }))}
                    onChange={(nextDist) => {
                      setDistrictFilterId(nextDist);
                      setTalukFilter('');
                      setVillageFilter('');
                    }}
                  />
                  {availableFilterTaluks.length > 0 ? (
                    <SearchableLocationSelect
                      label="Taluk / Mandal"
                      placeholder="All Taluks"
                      value={talukFilter}
                      options={availableFilterTaluks.map((t) => ({
                        value: t.talukName,
                        label: t.talukName,
                      }))}
                      onChange={(nextTaluk) => setTalukFilter(nextTaluk)}
                    />
                  ) : (
                    <label className="block space-y-1 text-xs font-medium text-[#18221B]">
                      <span>Taluk / Mandal</span>
                      <input
                        type="text"
                        value={talukFilter}
                        onChange={(e) => setTalukFilter(e.target.value)}
                        placeholder="Filter by taluk"
                        className="w-full px-2.5 py-2 text-xs bg-white border border-[#E3E6DF] rounded-lg font-normal"
                      />
                    </label>
                  )}
                  <label className="block space-y-1 text-xs font-medium text-[#18221B]">
                    <span>PIN Code</span>
                    <input
                      type="text"
                      inputMode="numeric"
                      maxLength={6}
                      value={pinFilter}
                      onChange={(e) => setPinFilter(e.target.value.replace(/\D/g, '').slice(0, 6))}
                      placeholder="e.g., 600001"
                      className="w-full px-2.5 py-2 text-xs font-mono bg-white border border-[#E3E6DF] rounded-lg font-normal"
                    />
                  </label>
                  <button
                    type="button"
                    onClick={handleToggleNearbyGps}
                    className={`w-full inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-medium rounded-lg border cursor-pointer transition-colors ${
                      customerCoords
                        ? 'bg-[#1E5631] border-[#1E5631] text-white'
                        : 'bg-[#F8F8F5] border-[#E3E6DF] text-[#1E5631] hover:bg-[#EAF2EC]'
                    }`}
                  >
                    <Crosshair className="w-3.5 h-3.5" />
                    {customerCoords ? 'Nearby Farms (GPS On)' : 'Find Nearby Farms'}
                  </button>
                  {gpsNotice && (
                    <p className="text-[11px] text-[#56635A] text-center">{gpsNotice}</p>
                  )}
                </div>
              </aside>

              {/* Main Marketplace Results */}
              <div className="space-y-4 min-w-0">
                {/* Breadcrumb + Total Product Count */}
                <div className="flex flex-wrap items-center justify-between gap-2 bg-white border border-[#E3E6DF] rounded-xl px-4 py-2.5 text-xs">
                  <div className="flex flex-wrap items-center gap-1 text-[#56635A]">
                    <button
                      type="button"
                      onClick={clearAllShopFilters}
                      className="font-medium text-[#1E5631] hover:underline cursor-pointer"
                    >
                      All India
                    </button>
                    {categoryFilter !== 'all' && (
                      <>
                        <ChevronRight className="w-3.5 h-3.5 text-[#86928A]" />
                        <span className="font-medium text-[#18221B] capitalize">
                          {categoryNameBySlug.get(categoryFilter) || categoryFilter}
                        </span>
                      </>
                    )}
                    {activeFilterState && (
                      <>
                        <ChevronRight className="w-3.5 h-3.5 text-[#86928A]" />
                        <span className="font-medium text-[#18221B]">{activeFilterState.stateName}</span>
                      </>
                    )}
                    {activeFilterDistrict && (
                      <>
                        <ChevronRight className="w-3.5 h-3.5 text-[#86928A]" />
                        <span className="font-medium text-[#18221B]">{activeFilterDistrict.districtName}</span>
                      </>
                    )}
                    {searchTerm.trim() && (
                      <>
                        <ChevronRight className="w-3.5 h-3.5 text-[#86928A]" />
                        <span className="text-[#18221B]">&ldquo;{searchTerm.trim()}&rdquo;</span>
                      </>
                    )}
                  </div>
                  <span className="text-[#56635A] font-mono tabular-nums">
                    {!catalogLoaded || !customerCatalogLoaded
                      ? 'Loading...'
                      : `${unifiedShopItems.length} product${unifiedShopItems.length === 1 ? '' : 's'}`}
                  </span>
                </div>

                {aiPicks.length > 0 && (
                  <div className="bg-[#EAF2EC] border border-[#C6DBC9] rounded-xl p-4 space-y-3">
                    <div className="flex items-center justify-between">
                      <h2 className="text-sm font-semibold text-[#18221B]">Recommended for your basket</h2>
                      <button
                        type="button"
                        onClick={() => setAiPicks([])}
                        className="text-xs text-[#56635A] hover:text-[#18221B] cursor-pointer"
                      >
                        Dismiss
                      </button>
                    </div>
                    <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                      {aiPicks.map((pick) => {
                        const prod = products.find((p) => p.id === pick.productId);
                        if (!prod) return null;
                        return (
                          <button
                            key={pick.productId}
                            type="button"
                            onClick={() => openProductDetails(prod)}
                            className="text-left bg-white border border-[#E3E6DF] rounded-lg p-3 space-y-1 hover:border-[#1E5631] cursor-pointer"
                          >
                            <p className="text-sm font-semibold text-[#18221B]">{prod.title}</p>
                            <p className="text-xs text-[#56635A]">{pick.reason}</p>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}

                {/* Loading Skeletons */}
                {!catalogLoaded || !customerCatalogLoaded ? (
                  <div className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-4 2xl:grid-cols-5 gap-3 sm:gap-4">
                    {Array.from({ length: 10 }).map((_, idx) => (
                      <ProductCardSkeleton key={idx} />
                    ))}
                  </div>
                ) : catalogError && products.length === 0 ? (
                  <div className="bg-white border border-[#FECDCA] rounded-xl p-10 text-center space-y-3">
                    <AlertCircle className="w-8 h-8 text-[#B42318] mx-auto" />
                    <p className="font-medium text-[#18221B]">
                      Unable to load marketplace products
                    </p>
                    <p className="text-xs text-[#56635A] max-w-md mx-auto">
                      {catalogError}
                    </p>
                    <button
                      type="button"
                      onClick={() => {
                        setCatalogLoaded(false);
                        setCatalogError('');
                        setCatalogRetryKey((k) => k + 1);
                      }}
                      className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold bg-[#1E5631] text-white rounded-lg cursor-pointer"
                    >
                      <RefreshCw className="w-3.5 h-3.5" /> Retry loading
                    </button>
                  </div>
                ) : unifiedShopItems.length === 0 ? (
                  <div className="bg-white border border-[#E3E6DF] rounded-xl p-12 text-center space-y-3">
                    <ShoppingBag className="w-8 h-8 text-[#86928A] mx-auto" />
                    <p className="font-medium text-[#18221B]">
                      No approved agricultural products match your filters
                    </p>
                    <p className="text-xs text-[#56635A] max-w-md mx-auto">
                      Clear your search or filter selections to discover all available approved farm listings.
                    </p>
                    {hasAnyShopFilter && (
                      <button
                        type="button"
                        onClick={clearAllShopFilters}
                        className="px-4 py-2 text-xs font-semibold bg-[#1E5631] text-white rounded-lg cursor-pointer"
                      >
                        Reset all filters
                      </button>
                    )}
                  </div>
                ) : (
                  <div
                    className={
                      shopViewMode === 'list'
                        ? 'flex flex-col gap-3'
                        : 'grid grid-cols-2 md:grid-cols-3 xl:grid-cols-4 2xl:grid-cols-5 gap-3 sm:gap-4'
                    }
                  >
                    {unifiedShopItems.map((item) => (
                      <MarketplaceProductCard
                        key={item.id}
                        item={item}
                        marketPrices={marketPrices}
                        platformSettings={settings}
                        viewMode={shopViewMode}
                        activeCoupon={activeCouponForDisplay}
                        wishlisted={Boolean(item.product && wishlistIdSet.has(item.product.id))}
                        onToggleWishlist={(id) => void handleToggleWishlist(id)}
                        onSelectProduct={(p) => openProductDetails(p)}
                        onSelectCustomerProduct={setSelectedCustomerProduct}
                        onAddToCart={addToCart}
                        onBuyNow={(p) => handleBuyNow(p)}
                      />
                    ))}
                  </div>
                )}
              </div>
            </div>
          </div>
        )}

        {view === 'product' && selectedProductId && (
          <ProductDetailPage
            productId={selectedProductId}
            initialProduct={
              selectedProduct && selectedProduct.id === selectedProductId
                ? selectedProduct
                : products.find((p) => p.id === selectedProductId) || null
            }
            allProducts={products}
            categoryNameBySlug={categoryNameBySlug}
            marketPrices={marketPrices}
            settings={settings}
            activeCoupon={coupons.find((c) => c.active) || null}
            onBack={() => openProductDetails(null)}
            onSelectCategory={(slug) => {
              setCategoryFilter(slug);
              setSubcategoryFilter('all');
              navigateView('shop');
            }}
            onSelectProduct={(p) => openProductDetails(p)}
            onAddToCart={addToCart}
            onBuyNow={(p, q) => handleBuyNow(p, q)}
            isWishlisted={wishlistIds.includes(selectedProductId)}
            onToggleWishlist={(id) => void handleToggleWishlist(id)}
            currentUserId={user?.emailVerified ? user.uid : undefined}
            currentUserName={userProfile?.displayName}
            customerCoords={customerCoords}
            onRequireSignIn={() => navigateView('login')}
          />
        )}

        {view === 'farmers' && (
          <div className="max-w-[1280px] mx-auto px-4 sm:px-6 lg:px-8 py-10 space-y-8">
            <div className="border-b border-[#E3E6DF] pb-5 space-y-1">
              <h1 className="font-display text-3xl sm:text-4xl font-semibold text-[#18221B]">
                Verified Growers
              </h1>
              <p className="text-sm text-[#56635A]">
                Meet the independent farms cultivating grains, vegetables, fruits, and spices sold directly on Uzhavan Harvest.
              </p>
            </div>

            {farmers.length === 0 ? (
              <div className="bg-white border border-[#E3E6DF] rounded-xl p-10 text-center space-y-3">
                <p className="font-medium text-[#18221B]">No verified farms listed yet</p>
                <button
                  onClick={() => navigateView('dashboard')}
                  className="px-4 py-2 bg-[#1E5631] text-white text-sm font-medium rounded-lg cursor-pointer"
                >
                  Apply as a farmer
                </button>
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
                {farmers.map((farm) => (
                  <article
                    key={farm.id}
                    className="bg-white border border-[#E3E6DF] rounded-xl overflow-hidden flex flex-col"
                  >
                    <div className="aspect-[4/3] bg-[#F1F3EE]">
                      <SmartImage
                        src={farm.imageUrl}
                        alt={farm.farmName}
                        fallbackLabel={farm.farmName}
                        className="w-full h-full object-cover"
                      />
                    </div>
                    <div className="p-5 flex-1 flex flex-col justify-between gap-4">
                      <div className="space-y-1.5">
                        <p className="text-xs text-[#56635A] flex items-center gap-1">
                          <MapPin className="w-3.5 h-3.5" /> {farm.location}
                        </p>
                        <h2 className="font-display text-xl font-semibold text-[#18221B]">
                          {farm.farmName}
                        </h2>
                        <p className="text-xs text-[#1E5631] font-medium">
                          {farm.farmerName} · {farm.specialty}
                        </p>
                        <p className="text-sm text-[#56635A] leading-relaxed pt-1">{farm.bio}</p>
                      </div>

                      <div className="pt-3 border-t border-[#E3E6DF] flex items-center justify-between text-xs text-[#56635A]">
                        <span className="inline-flex items-center gap-1 font-mono tabular-nums text-[#18221B]">
                          <Star className="w-3.5 h-3.5 fill-[#B4690E] text-[#B4690E]" />
                          {farm.rating.toFixed(1)} · {farm.acres} acres
                        </span>
                        <button
                          onClick={() => {
                            setSearchTerm(farm.farmName);
                            navigateView('shop');
                          }}
                          className="font-medium text-[#1E5631] hover:underline cursor-pointer"
                        >
                          View harvests
                        </button>
                      </div>
                    </div>
                  </article>
                ))}
              </div>
            )}
          </div>
        )}

        {view === 'advisor' && (
          <AiAdvisorView
            currentUserId={user?.emailVerified ? user.uid : undefined}
            userDistrict={userProfile?.location}
          />
        )}

        {view === 'orders' && (
          <OrdersView
            currentUserId={user?.emailVerified ? user.uid : undefined}
            orders={mergedOrders}
            products={products}
            notifications={notifications}
            onSignIn={handleSignIn}
            onGoShop={() => navigateView('shop')}
          />
        )}

        {(view === 'dashboard' || view === 'account') && !authReady && (
          <div className="min-h-screen flex items-center justify-center bg-[#F8F8F5]">
            <div className="text-center space-y-2">
              <div className="w-8 h-8 border-2 border-[#1E5631] border-t-transparent rounded-full animate-spin mx-auto" />
              <p className="text-xs font-medium text-[#56635A]">Verifying your portal access...</p>
            </div>
          </div>
        )}

        {(view === 'dashboard' || view === 'account') && authReady && authorizedRole && (
          <WorkspaceHub
            currentUserId={user?.emailVerified && userProfile ? user.uid : undefined}
            userEmail={user?.email || undefined}
            userPhoto={userProfile?.profileImage || user?.photoURL || undefined}
            userProfile={userProfile}
            isAdmin={isAdmin}
            onSignIn={handleSignIn}
            onSignOut={handleSignOut}
            activeRole={authorizedRole}
            activeSection={dashboardSection}
            onNavigateDashboard={navigateDashboard}
            onNavigateHome={() => navigateView('home')}
            onOpenAiAdvisor={() => navigateView('advisor')}
            catalogLoading={!catalogLoaded || !customerCatalogLoaded}
            catalogError={catalogError}
            onRetryCatalog={() => {
              setCatalogLoaded(false);
              setCatalogError('');
              setCatalogRetryKey((k) => k + 1);
            }}
            categories={categories}
            products={products}
            publicCustomerProducts={publicCustomerProducts}
            marketPrices={marketPrices}
            farmers={dashboardFarmers}
            orders={mergedOrders}
            notifications={notifications}
            customerProducts={myCustomerProducts}
            adminUsers={adminUsers}
            adminFarmers={adminFarmers}
            adminProducts={adminProducts}
            adminCustomerProducts={adminCustomerProducts}
            adminOrders={adminOrders}
            inventoryLogs={inventoryLogs}
            coupons={coupons}
            payouts={payouts}
            settings={settings}
            indiaLocations={indiaLocations}
            locationMeta={locationMeta}
            cart={cart}
            onAddToCart={addToCart}
            onBuyNow={(product) => handleBuyNow(product)}
            onUpdateCartQty={updateCartQty}
            onRemoveCart={(id) => setCart((prev) => prev.filter((item) => item.product.id !== id))}
            onOpenCartDrawer={() => setCartOpen(true)}
            wishlistedProducts={wishlistedProducts}
            recentlyViewedIds={recentlyViewedIds}
            onToggleWishlist={(id) => void handleToggleWishlist(id)}
            onSelectProduct={(p) => openProductDetails(p)}
            onSelectCustomerProduct={setSelectedCustomerProduct}
          />
        )}
      </main>

      {view !== 'dashboard' && view !== 'account' && view !== 'login' && view !== 'register' && (
        <footer className="bg-[#153B22] text-white mt-auto">
          <div className="max-w-[1400px] mx-auto px-4 sm:px-6 py-10 grid grid-cols-2 md:grid-cols-4 gap-8 text-xs">
            <div className="col-span-2 md:col-span-1 space-y-2">
              <p className="font-display text-lg font-bold text-white">Uzhavan Harvest</p>
              <p className="text-[#C8DFCE] leading-relaxed">
                Direct farm-to-home agriculture marketplace connecting verified Indian farmers, community sellers, and households.
              </p>
            </div>
            <div className="space-y-2">
              <p className="font-semibold text-[#F6D37C] uppercase tracking-wider text-[11px]">Shop</p>
              <ul className="space-y-1.5 text-[#D8E7DC]">
                <li><button onClick={() => { setCategoryFilter('vegetables'); navigateView('shop'); }} className="hover:text-white cursor-pointer">Fresh Vegetables</button></li>
                <li><button onClick={() => { setCategoryFilter('fruits'); navigateView('shop'); }} className="hover:text-white cursor-pointer">Fresh Fruits</button></li>
                <li><button onClick={() => { setCategoryFilter('grains'); navigateView('shop'); }} className="hover:text-white cursor-pointer">Grains &amp; Cereals</button></li>
                <li><button onClick={() => { setCategoryFilter('organic'); setOrganicOnly(true); navigateView('shop'); }} className="hover:text-white cursor-pointer">Organic Products</button></li>
              </ul>
            </div>
            <div className="space-y-2">
              <p className="font-semibold text-[#F6D37C] uppercase tracking-wider text-[11px]">Sell &amp; Grow</p>
              <ul className="space-y-1.5 text-[#D8E7DC]">
                <li><button onClick={() => navigateView('farmers')} className="hover:text-white cursor-pointer">Verified Farmers</button></li>
                {(!user || userProfile?.role === 'farmer' || isAdmin) && (
                  <li>
                    <button
                      onClick={() =>
                        isAdmin
                          ? navigateDashboard('admin', 'products')
                          : user && user.emailVerified && userProfile?.role === 'farmer'
                          ? navigateDashboard('farmer', 'add-product')
                          : navigateView('register')
                      }
                      className="hover:text-white cursor-pointer"
                    >
                      Sell as Farmer
                    </button>
                  </li>
                )}
                <li><button onClick={() => navigateView('advisor')} className="hover:text-white cursor-pointer">AI Crop Advisor</button></li>
              </ul>
            </div>
            <div className="space-y-2">
              <p className="font-semibold text-[#F6D37C] uppercase tracking-wider text-[11px]">Account</p>
              <ul className="space-y-1.5 text-[#D8E7DC]">
                <li><button onClick={() => navigateView('orders')} className="hover:text-white cursor-pointer">Orders &amp; Tracking</button></li>
                <li><button onClick={() => navigateView('dashboard')} className="hover:text-white cursor-pointer">My Dashboard</button></li>
                <li><button onClick={() => setCartOpen(true)} className="hover:text-white cursor-pointer">Shopping Cart</button></li>
              </ul>
            </div>
          </div>
          <div className="border-t border-white/15 py-4 text-center text-[11px] text-[#B9D4C1]">
            © {new Date().getFullYear()} Uzhavan Harvest. Direct Agriculture E-Commerce Marketplace.
          </div>
        </footer>
      )}

      

      <CartDrawer
        open={cartOpen}
        onClose={() => setCartOpen(false)}
        items={cart}
        onUpdateQty={updateCartQty}
        onRemove={(id) => setCart((prev) => prev.filter((item) => item.product.id !== id))}
        onSaveForLater={(product) => {
          setCart((prev) => prev.filter((item) => item.product.id !== product.id));
          if (user?.emailVerified) {
            void handleToggleWishlist(product.id);
          }
          showToast(`Saved "${product.title}" for later.`);
        }}
        onClear={() => setCart([])}
        coupons={coupons}
        settings={settings}
        marketPrices={marketPrices}
        customerCoords={customerCoords}
        currentUserId={user?.emailVerified ? user.uid : undefined}
        currentUserName={userProfile?.displayName}
        defaultCity={userProfile?.location?.split(',')[0] || 'Chennai'}
        defaultState={userProfile?.state || 'Tamil Nadu'}
        defaultDistrict={userProfile?.district || ''}
        defaultPinCode={userProfile?.pinCode || ''}
        defaultAddress={userProfile?.address || ''}
        onRequireSignIn={() => {
          setCartOpen(false);
          navigateView('login');
        }}
        onOrdersPlaced={() => navigateDashboard('customer', 'track')}
      />

      <CustomerProductDetailModal
        item={selectedCustomerProduct}
        marketPrices={marketPrices}
        relatedItems={publicCustomerProducts}
        onSelectItem={setSelectedCustomerProduct}
        onClose={() => setSelectedCustomerProduct(null)}
      />

      {toast && (
        <div
          role="status"
          className="fixed bottom-5 right-5 z-50 bg-[#18221B] text-white text-xs font-medium px-4 py-2.5 rounded-lg shadow-md"
        >
          {toast}
        </div>
      )}
    </div>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <MarketplaceApp />
    </ErrorBoundary>
  );
}
