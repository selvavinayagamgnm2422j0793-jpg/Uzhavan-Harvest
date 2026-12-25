import React, { useEffect, useMemo, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import {
  BarChart3,
  Bell,
  Boxes,
  CheckCheck,
  ClipboardList,
  CreditCard,
  Eye,
  Headphones,
  Heart,
  History,
  LayoutDashboard,
  MapPin,
  MessageSquare,
  Minus,
  Package,
  Plus,
  PlusCircle,
  Search,
  Settings,
  ShieldCheck,
  ShoppingBag,
  ShoppingCart,
  Star,
  Store,
  Tags,
  Trash2,
  TrendingUp,
  Truck,
  UserCircle,
  Users,
  Wallet,
} from 'lucide-react';
import { ORDER_STAGES } from '../data/seedCatalog';
import {
  fetchMyReviews,
  loadUserPrivateInfo,
  saveUserPrivateInfo,
  saveUserProfile,
  submitProductReview,
  updateOrderStatus,
} from '../services/firestoreService';
import { markNotificationRead } from '../services/customerProductService';
import type {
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
  Review,
  UserProfile,
} from '../types';
import type { MergedIndiaLocations } from '../data/indiaLocations';
import { AuthGateCard } from './AuthGateCard';
import { DashboardSidebar, type SidebarNavItem } from './DashboardSidebar';
import { AdminDashboard, type AdminSection } from './AdminDashboard';
import { FarmerDashboard, type FarmerSection } from './FarmerDashboard';
import { CustomerMarketplacePanel } from './CustomerMarketplacePanel';
import { PortalHeader } from './PortalHeader';
import { FOOD_CATEGORIES } from '../data/foodCategories';
import { SmartImage } from './SmartImage';
import type { LocalCartLine } from './CartDrawer';

export type CustomerSection =
  | 'home'
  | 'marketplace'
  | 'overview'
  | 'browse'
  | 'categories'
  | 'search'
  | 'cart'
  | 'orders'
  | 'history'
  | 'track'
  | 'wishlist'
  | 'recently-viewed'
  | 'addresses'
  | 'feedback'
  | 'notifications'
  | 'profile';

export type DashboardRole = 'customer' | 'farmer' | 'admin';

interface WorkspaceHubProps {
  currentUserId?: string;
  userEmail?: string;
  userPhoto?: string;
  userProfile: UserProfile | null;
  isAdmin: boolean;
  onSignIn: () => void | Promise<void>;
  onSignOut: () => Promise<void>;
  activeRole: DashboardRole;
  activeSection: string;
  onNavigateDashboard: (role: DashboardRole, section: string) => void;
  onNavigateHome: () => void;
  onOpenAiAdvisor: () => void;
  catalogLoading: boolean;
  categories: Category[];
  products: Product[];
  catalogError?: string;
  onRetryCatalog?: () => void;
  publicCustomerProducts: CustomerProduct[];
  marketPrices?: MarketPriceRecord[];
  farmers: FarmerProfile[];
  orders: OrderRecord[];
  notifications: NotificationItem[];
  customerProducts: CustomerProduct[];
  adminUsers: UserProfile[];
  adminFarmers: FarmerProfile[];
  adminProducts: Product[];
  adminCustomerProducts: CustomerProduct[];
  adminOrders: OrderRecord[];
  inventoryLogs: InventoryLog[];
  coupons: Coupon[];
  payouts: PayoutRecord[];
  settings: PlatformSettings;
  indiaLocations: MergedIndiaLocations;
  locationMeta: LocationDbMeta | null;
  cart: LocalCartLine[];
  onAddToCart: (product: Product, qty: number) => void;
  onBuyNow: (product: Product) => void;
  onUpdateCartQty: (productId: string, qty: number) => void;
  onRemoveCart: (productId: string) => void;
  onOpenCartDrawer: () => void;
  wishlistedProducts: Product[];
  recentlyViewedIds: string[];
  onToggleWishlist: (productId: string) => void;
  onSelectProduct: (p: Product) => void;
  onSelectCustomerProduct: (cp: CustomerProduct) => void;
}

const ADMIN_NAV: SidebarNavItem[] = [
  { id: 'overview', label: 'Dashboard Overview', icon: LayoutDashboard },
  { id: 'farmers', label: 'Farmer Management', icon: Store },
  { id: 'customers', label: 'Customer Management', icon: UserCircle },
  { id: 'products', label: 'Product Management', icon: Package },
  { id: 'customer-products', label: 'Customer Product Approval', icon: CheckCheck },
  { id: 'market-prices', label: 'Market Prices', icon: TrendingUp },
  { id: 'orders', label: 'Order Management', icon: ClipboardList },
  { id: 'payments', label: 'Payment Management', icon: CreditCard },
  { id: 'categories', label: 'Category Management', icon: Tags },
  { id: 'feedback', label: 'Reviews Management', icon: MessageSquare },
  { id: 'reports', label: 'Reports & Analytics', icon: BarChart3 },
  { id: 'users', label: 'User Roles', icon: Users },
  { id: 'locations', label: 'Location Master', icon: MapPin },
  { id: 'settings', label: 'Website Settings', icon: Settings },
];

const FARMER_NAV: SidebarNavItem[] = [
  { id: 'overview', label: 'Dashboard', icon: LayoutDashboard },
  { id: 'add-product', label: 'Add Products', icon: PlusCircle },
  { id: 'products', label: 'My Products', icon: Package },
  { id: 'inventory', label: 'Inventory Management', icon: Boxes },
  { id: 'orders', label: 'Manage Orders', icon: ClipboardList },
  { id: 'reports', label: 'Sales Reports', icon: BarChart3 },
  { id: 'revenue', label: 'Revenue', icon: Wallet },
  { id: 'support', label: 'Customer Support', icon: Headphones },
  { id: 'notifications', label: 'Notifications', icon: Bell },
  { id: 'profile', label: 'My Profile', icon: UserCircle },
];

const CUSTOMER_NAV: SidebarNavItem[] = [
  { id: 'marketplace', label: 'Home / Marketplace', icon: Store },
  { id: 'browse', label: 'Browse Products', icon: ShoppingBag },
  { id: 'categories', label: 'Product Categories', icon: Tags },
  { id: 'search', label: 'Search Products', icon: Search },
  { id: 'cart', label: 'My Cart', icon: ShoppingCart },
  { id: 'wishlist', label: 'Wishlist', icon: Heart },
  { id: 'orders', label: 'My Orders', icon: ClipboardList },
  { id: 'history', label: 'Purchase History', icon: History },
  { id: 'addresses', label: 'Saved Delivery Addresses', icon: MapPin },
  { id: 'feedback', label: 'Customer Feedback', icon: MessageSquare },
  { id: 'notifications', label: 'Notifications', icon: Bell },
  { id: 'profile', label: 'Profile Settings', icon: UserCircle },
];

export const WorkspaceHub: React.FC<WorkspaceHubProps> = ({
  currentUserId,
  userEmail,
  userPhoto,
  userProfile,
  isAdmin,
  onSignIn,
  onSignOut,
  activeRole,
  activeSection,
  onNavigateDashboard,
  onNavigateHome,
  onOpenAiAdvisor,
  catalogLoading,
  catalogError = '',
  onRetryCatalog,
  categories,
  products,
  publicCustomerProducts,
  marketPrices = [],
  farmers,
  orders,
  notifications,
  customerProducts,
  adminUsers,
  adminFarmers,
  adminProducts,
  adminCustomerProducts,
  adminOrders,
  inventoryLogs,
  coupons,
  payouts,
  settings,
  indiaLocations,
  locationMeta,
  cart,
  onAddToCart,
  onBuyNow,
  onUpdateCartQty,
  onRemoveCart,
  onOpenCartDrawer,
  wishlistedProducts,
  recentlyViewedIds,
  onToggleWishlist,
  onSelectProduct,
  onSelectCustomerProduct,
}) => {
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [mobileDrawerOpen, setMobileDrawerOpen] = useState(false);

  // Customer profile fields
  const [displayName, setDisplayName] = useState(userProfile?.displayName || '');
  const [location, setLocation] = useState(userProfile?.location || '');
  const [phone, setPhone] = useState('');
  const [address, setAddress] = useState('');
  const [city, setCity] = useState('Chennai');
  const [postalCode, setPostalCode] = useState('');
  const [savedMsg, setSavedMsg] = useState('');

  // Customer category navigation state
  const [selectedCustomerCategory, setSelectedCustomerCategory] = useState<string>('all');

  // Saved delivery addresses (localStorage per user + synced default to users/{uid}/private/info)
  type SavedAddress = {
    id: string;
    label: string;
    recipientName: string;
    phone: string;
    street: string;
    city: string;
    postalCode: string;
    isDefault: boolean;
  };
  const [savedAddresses, setSavedAddresses] = useState<SavedAddress[]>([]);
  const [newAddrLabel, setNewAddrLabel] = useState('Home');
  const [newAddrName, setNewAddrName] = useState('');
  const [newAddrPhone, setNewAddrPhone] = useState('');
  const [newAddrStreet, setNewAddrStreet] = useState('');
  const [newAddrCity, setNewAddrCity] = useState('Chennai');
  const [newAddrPin, setNewAddrPin] = useState('');
  const [addrMsg, setAddrMsg] = useState('');

  // Customer feedback state
  const [myReviews, setMyReviews] = useState<Review[]>([]);
  const [revProductId, setRevProductId] = useState('');
  const [revRating, setRevRating] = useState(5);
  const [revComment, setRevComment] = useState('');
  const [revMsg, setRevMsg] = useState('');

  useEffect(() => {
    if (!currentUserId) return;
    setDisplayName(userProfile?.displayName || '');
    setLocation(userProfile?.location || '');
    setNewAddrName(userProfile?.displayName || '');
    try {
      const raw = localStorage.getItem(`uzhavan_addresses_${currentUserId}`);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) setSavedAddresses(parsed);
      }
    } catch {
      setSavedAddresses([]);
    }
    loadUserPrivateInfo(currentUserId)
      .then((priv) => {
        if (!priv) return;
        setPhone(priv.phone || '');
        setAddress(priv.address || '');
        setCity(priv.city || 'Chennai');
        setPostalCode(priv.postalCode || '');
        setNewAddrPhone(priv.phone || '');
        setNewAddrCity(priv.city || 'Chennai');
        setSavedAddresses((prev) => {
          if (prev.length > 0 || !priv.address) return prev;
          const seeded: SavedAddress[] = [
            {
              id: `addr-default`,
              label: 'Default',
              recipientName: userProfile?.displayName || 'Customer',
              phone: priv.phone || '',
              street: priv.address,
              city: priv.city || 'Chennai',
              postalCode: priv.postalCode || '',
              isDefault: true,
            },
          ];
          try {
            localStorage.setItem(`uzhavan_addresses_${currentUserId}`, JSON.stringify(seeded));
          } catch {}
          return seeded;
        });
      })
      .catch(() => {});
  }, [currentUserId, userProfile]);

  useEffect(() => {
    if (!currentUserId || activeRole !== 'customer' || activeSection !== 'feedback') return;
    fetchMyReviews(currentUserId)
      .then((rows) => setMyReviews(rows as Review[]))
      .catch(() => setMyReviews([]));
  }, [currentUserId, activeRole, activeSection]);

  const authorizedRole: DashboardRole = isAdmin
    ? 'admin'
    : userProfile?.role === 'farmer'
    ? 'farmer'
    : 'customer';

  const hasFarmerAccess = authorizedRole === 'farmer' || isAdmin;
  // Strictly lock each user inside their own authorized role portal
  const effectiveRole: DashboardRole = authorizedRole;
  const availableRoles: DashboardRole[] = [effectiveRole];

  const pendingCustomerProductCount = useMemo(
    () => adminCustomerProducts.filter((p) => p.approvalStatus === 'PENDING').length,
    [adminCustomerProducts]
  );

  const unreadNotifCount = useMemo(
    () => notifications.filter((n) => !n.read).length,
    [notifications]
  );

  const wishlistedIds = useMemo(
    () => new Set(wishlistedProducts.map((p) => p.id)),
    [wishlistedProducts]
  );

  const navItems = useMemo(() => {
    if (effectiveRole === 'admin') {
      return ADMIN_NAV.map((item) => {
        if (item.id === 'customer-products') return { ...item, badge: pendingCustomerProductCount };
        return item;
      });
    }
    if (effectiveRole === 'farmer') {
      return FARMER_NAV.map((item) => {
        if (item.id === 'notifications' && unreadNotifCount > 0) {
          return { ...item, badge: unreadNotifCount };
        }
        return item;
      });
    }
    return CUSTOMER_NAV.map((item) => {
      if (item.id === 'cart') return { ...item, badge: cart.reduce((s, c) => s + c.quantity, 0) };
      if (item.id === 'notifications' && unreadNotifCount > 0) {
        return { ...item, badge: unreadNotifCount };
      }
      return item;
    });
  }, [
    effectiveRole,
    cart,
    pendingCustomerProductCount,
    unreadNotifCount,
  ]);

  const validSection =
    effectiveRole === 'customer' && activeSection === 'track'
      ? 'track'
      : navItems.some((item) => item.id === activeSection && item.id !== 'home')
      ? activeSection
      : effectiveRole === 'customer'
      ? 'marketplace'
      : 'overview';

  if (!currentUserId || !userProfile) {
    return (
      <div className="max-w-[1280px] mx-auto px-4 sm:px-6 lg:px-8 py-10">
        <AuthGateCard
          title="Sign in to access your dashboard"
          description="Manage customer orders and wishlists, register your farm and inventory, or administer the marketplace securely."
          onSignIn={onSignIn}
        />
      </div>
    );
  }

  const myCustomerOrders = orders.filter((o) => o.customerId === currentUserId);
  const completedOrders = myCustomerOrders.filter((o) => o.status === 'delivered');
  const activeDeliveries = myCustomerOrders.filter(
    (o) => o.status !== 'delivered' && o.status !== 'cancelled'
  );
  const totalSpent = myCustomerOrders
    .filter((o) => o.status !== 'cancelled')
    .reduce((s, o) => s + o.totalAmount, 0);

  const myFarmers = farmers.filter((f) => f.ownerId === currentUserId);
  const myProducts = (isAdmin ? adminProducts : products).filter(
    (p) => p.ownerId === currentUserId
  );
  const myFarmerOrders = (isAdmin ? adminOrders : orders).filter(
    (o) => o.farmerOwnerId === currentUserId
  );

  const roleLabel =
    effectiveRole === 'admin'
      ? 'Admin Dashboard'
      : effectiveRole === 'farmer'
      ? 'Farmer Dashboard'
      : 'Customer Dashboard';

  const cartSubtotal = cart.reduce((s, item) => s + item.product.pricePerUnit * item.quantity, 0);

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavedMsg('');
    await saveUserProfile(currentUserId, { displayName, location });
    await saveUserPrivateInfo(currentUserId, {
      email: userEmail || '',
      phone,
      address,
      city,
      postalCode,
    });
    setSavedMsg('Account details saved.');
  };

  const renderCustomerContent = () => {
    const sec = validSection as CustomerSection;

    if (sec === 'categories') {
      const catCards = FOOD_CATEGORIES.map((fc) => ({
        slug: fc.slug,
        name: fc.name,
        imageUrl: fc.imageUrl,
        count: products.filter((p) => p.categorySlug === fc.slug).length,
      }));
      return (
        <div className="space-y-6">
          <div className="border-b border-[#E3E6DF] pb-4">
            <h2 className="font-display text-2xl font-semibold text-[#18221B]">Product Categories</h2>
            <p className="text-sm text-[#56635A]">Explore farm-fresh produce grouped by agricultural category.</p>
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-4">
            {catCards.map((cat) => (
              <button
                key={cat.slug}
                type="button"
                onClick={() => {
                  setSelectedCustomerCategory(cat.slug);
                  onNavigateDashboard('customer', 'browse');
                }}
                className="group bg-white border border-[#E3E6DF] hover:border-[#1E5631] rounded-xl overflow-hidden text-left transition-all cursor-pointer"
              >
                <div className="aspect-[4/3] bg-[#F4F6F2] overflow-hidden">
                  <SmartImage
                    src={cat.imageUrl}
                    alt={cat.name}
                    fallbackLabel={cat.name}
                    category={cat.slug || cat.name}
                    fit="cover"
                  />
                </div>
                <div className="p-3.5 space-y-0.5">
                  <p className="text-sm font-semibold text-[#18221B] group-hover:text-[#1E5631]">{cat.name}</p>
                  <p className="text-xs text-[#56635A]">{cat.count} live listing{cat.count === 1 ? '' : 's'}</p>
                </div>
              </button>
            ))}
          </div>
        </div>
      );
    }

    if (sec === 'marketplace' || sec === 'overview' || sec === 'browse' || sec === 'search') {
      return (
        <CustomerMarketplacePanel
          loading={catalogLoading}
          error={catalogError}
          onRetry={onRetryCatalog}
          products={products}
          marketPrices={marketPrices}
          platformSettings={settings}
          categories={categories}
          coupons={coupons}
          indiaLocations={indiaLocations}
          wishlistedIds={wishlistedIds}
          onToggleWishlist={onToggleWishlist}
          onAddToCart={onAddToCart}
          onBuyNow={onBuyNow}
          onSelectProduct={onSelectProduct}
          onSelectCustomerProduct={onSelectCustomerProduct}
          initialCategory={sec === 'browse' ? selectedCustomerCategory : 'all'}
          showPromotions={sec !== 'search'}
          greetingName={sec === 'browse' ? undefined : userProfile.displayName}
          stats={
            sec === 'browse'
              ? undefined
              : {
                  totalOrders: myCustomerOrders.length,
                  activeDeliveries: activeDeliveries.length,
                  cartCount: cart.reduce((s, c) => s + c.quantity, 0),
                  wishlistCount: wishlistedProducts.length,
                }
          }
        />
      );
    }

    if (sec === 'recently-viewed') {
      const byId = new Map(products.map((p) => [p.id, p]));
      const recentList = recentlyViewedIds
        .map((id) => byId.get(id))
        .filter(Boolean) as Product[];
      return (
        <div className="space-y-6">
          <div className="border-b border-[#E3E6DF] pb-4">
            <h2 className="font-display text-2xl font-semibold text-[#18221B]">Recently Viewed</h2>
            <p className="text-sm text-[#56635A]">
              Quickly return to agricultural products you inspected recently.
            </p>
          </div>
          {recentList.length === 0 ? (
            <div className="bg-white border border-[#E3E6DF] rounded-xl p-10 text-center space-y-3">
              <p className="font-medium text-[#18221B]">No recently viewed products yet</p>
              <button
                type="button"
                onClick={() => onNavigateDashboard('customer', 'marketplace')}
                className="px-4 py-2 text-xs font-medium bg-[#1E5631] text-white rounded-lg cursor-pointer"
              >
                Explore Marketplace
              </button>
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
              {recentList.map((p) => (
                <article key={p.id} className="bg-white border border-[#E3E6DF] rounded-xl overflow-hidden flex flex-col">
                  <button
                    type="button"
                    onClick={() => onSelectProduct(p)}
                    className="aspect-[4/3] w-full bg-[#F1F3EE] overflow-hidden cursor-pointer"
                  >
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
                  </button>
                  <div className="p-4 space-y-2">
                    <p className="text-[11px] text-[#56635A] capitalize">{p.categorySlug} · {p.location}</p>
                    <h3 className="text-sm font-semibold text-[#18221B] line-clamp-1">{p.title}</h3>
                    <div className="flex items-center justify-between pt-1">
                      <span className="font-mono text-sm font-semibold text-[#1E5631]">
                        ₹{p.pricePerUnit}/{p.unit}
                      </span>
                      <button
                        type="button"
                        onClick={() => onAddToCart(p, p.minOrderQty || 1)}
                        className="px-3 py-1.5 text-xs font-medium bg-[#EAF2EC] text-[#1E5631] rounded-md hover:bg-[#1E5631] hover:text-white cursor-pointer"
                      >
                        Add to Cart
                      </button>
                    </div>
                  </div>
                </article>
              ))}
            </div>
          )}
        </div>
      );
    }

    if (sec === 'notifications') {
      return (
        <div className="space-y-6">
          <div className="border-b border-[#E3E6DF] pb-4 flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="font-display text-2xl font-semibold text-[#18221B]">Notifications</h2>
              <p className="text-sm text-[#56635A]">
                Updates on your orders, submitted product approvals, and platform announcements.
              </p>
            </div>
            {unreadNotifCount > 0 && (
              <span className="text-xs font-medium px-2.5 py-1 rounded-full bg-[#EAF2EC] text-[#1E5631] border border-[#C6DBC9]">
                {unreadNotifCount} unread
              </span>
            )}
          </div>

          <div className="bg-white border border-[#E3E6DF] rounded-xl divide-y divide-[#E3E6DF]">
            {notifications.length === 0 ? (
              <div className="p-10 text-center space-y-2">
                <Bell className="w-7 h-7 text-[#86928A] mx-auto" />
                <p className="text-sm font-medium text-[#18221B]">No notifications yet</p>
                <p className="text-xs text-[#56635A]">
                  You will be notified here when your orders update or Admin reviews your submitted products.
                </p>
              </div>
            ) : (
              notifications.map((n) => (
                <div
                  key={n.id}
                  className={`p-5 flex items-start justify-between gap-4 ${
                    n.read ? 'bg-white' : 'bg-[#EAF2EC]/40'
                  }`}
                >
                  <div className="space-y-1 min-w-0">
                    <div className="flex items-center gap-2">
                      {!n.read && <span className="w-2 h-2 rounded-full bg-[#1E5631] shrink-0" />}
                      <p className="text-sm font-semibold text-[#18221B]">{n.title}</p>
                    </div>
                    <p className="text-xs text-[#56635A]">{n.message}</p>
                  </div>
                  {!n.read && (
                    <button
                      type="button"
                      onClick={() => void markNotificationRead(n.id)}
                      className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-medium border border-[#E3E6DF] rounded-md bg-white text-[#1E5631] hover:border-[#1E5631] cursor-pointer shrink-0"
                    >
                      <CheckCheck className="w-3.5 h-3.5" /> Mark read
                    </button>
                  )}
                </div>
              ))
            )}
          </div>
        </div>
      );
    }

    if (sec === 'cart') {
      return (
        <div className="space-y-6">
          <div className="border-b border-[#E3E6DF] pb-4">
            <h2 className="font-display text-2xl font-semibold text-[#18221B]">My Cart</h2>
            <p className="text-sm text-[#56635A]">Review item quantities before completing verified checkout.</p>
          </div>
          {cart.length === 0 ? (
            <div className="bg-white border border-[#E3E6DF] rounded-xl p-10 text-center space-y-3">
              <p className="font-medium text-[#18221B]">Your bag is empty</p>
              <button
                onClick={() => onNavigateDashboard('customer', 'browse')}
                className="px-4 py-2 bg-[#1E5631] text-white text-sm font-medium rounded-lg cursor-pointer"
              >
                Browse products
              </button>
            </div>
          ) : (
            <div className="bg-white border border-[#E3E6DF] rounded-xl divide-y divide-[#E3E6DF]">
              {cart.map((line) => (
                <div key={line.product.id} className="p-4 flex flex-wrap items-center justify-between gap-4">
                  <div className="min-w-0">
                    <p className="font-medium text-[#18221B]">{line.product.title}</p>
                    <p className="text-xs text-[#56635A]">{line.product.farmName} · ₹{line.product.pricePerUnit}/{line.product.unit}</p>
                  </div>
                  <div className="flex items-center gap-4">
                    <div className="inline-flex items-center border border-[#E3E6DF] rounded-md">
                      <button
                        onClick={() => onUpdateCartQty(line.product.id, line.quantity - 1)}
                        className="p-1.5 hover:bg-[#F1F3EE] cursor-pointer"
                        aria-label="Decrease quantity"
                      >
                        <Minus className="w-3.5 h-3.5" />
                      </button>
                      <span className="w-8 text-center font-mono text-xs tabular-nums">{line.quantity}</span>
                      <button
                        onClick={() =>
                          onUpdateCartQty(line.product.id, Math.min(line.product.stockQty, line.quantity + 1))
                        }
                        className="p-1.5 hover:bg-[#F1F3EE] cursor-pointer"
                        aria-label="Increase quantity"
                      >
                        <Plus className="w-3.5 h-3.5" />
                      </button>
                    </div>
                    <span className="font-mono text-sm font-semibold tabular-nums w-20 text-right">
                      ₹{(line.product.pricePerUnit * line.quantity).toLocaleString('en-IN')}
                    </span>
                    <button
                      onClick={() => onRemoveCart(line.product.id)}
                      className="text-[#56635A] hover:text-[#B42318] cursor-pointer"
                      aria-label="Remove item"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              ))}
              <div className="p-5 flex flex-wrap items-center justify-between gap-4 bg-[#F8F8F5]">
                <div>
                  <p className="text-xs text-[#56635A]">Subtotal (delivery & coupons applied at checkout)</p>
                  <p className="font-mono text-xl font-semibold tabular-nums text-[#18221B]">
                    ₹{cartSubtotal.toLocaleString('en-IN')}
                  </p>
                </div>
                <button
                  onClick={onOpenCartDrawer}
                  className="px-5 py-2.5 bg-[#1E5631] text-white text-sm font-medium rounded-lg hover:bg-[#164225] cursor-pointer"
                >
                  Proceed to checkout
                </button>
              </div>
            </div>
          )}
        </div>
      );
    }

    if (sec === 'orders') {
      return (
        <div className="space-y-6">
          <div className="border-b border-[#E3E6DF] pb-4">
            <h2 className="font-display text-2xl font-semibold text-[#18221B]">My Orders</h2>
            <p className="text-sm text-[#56635A]">All orders placed with verified farm partners.</p>
          </div>
          <div className="bg-white border border-[#E3E6DF] rounded-xl overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-[#E3E6DF] text-xs text-[#56635A] text-left">
                  <th className="py-3 px-4 font-medium">Order</th>
                  <th className="py-3 px-4 font-medium">Product</th>
                  <th className="py-3 px-4 font-medium">Farm</th>
                  <th className="py-3 px-4 font-medium text-right">Total</th>
                  <th className="py-3 px-4 font-medium">Status</th>
                  <th className="py-3 px-4 font-medium text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E3E6DF]">
                {myCustomerOrders.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="py-8 text-center text-[#56635A]">No orders placed yet.</td>
                  </tr>
                ) : (
                  myCustomerOrders.map((o) => {
                    const match = products.find((p) => p.id === o.productId);
                    return (
                      <tr key={o.id} className="hover:bg-[#F8F8F5]">
                        <td className="py-3 px-4 font-mono text-xs">{o.orderNumber}</td>
                        <td className="py-3 px-4">
                          <div className="flex items-center gap-2.5">
                            <div className="w-9 h-9 rounded-md overflow-hidden bg-[#F1F3EE] border border-[#E3E6DF] shrink-0">
                              <SmartImage
                                src={match?.imageUrl || match?.images?.[0] || ''}
                                alt={o.productTitle}
                                fallbackLabel={o.productTitle}
                                productTitle={o.productTitle}
                                category={match?.categorySlug}
                                subcategory={match?.subcategory}
                                fit="cover"
                              />
                            </div>
                            <span className="font-medium text-[#18221B]">{o.productTitle}</span>
                          </div>
                        </td>
                        <td className="py-3 px-4 text-[#56635A]">{o.farmName}</td>
                        <td className="py-3 px-4 text-right font-mono tabular-nums">₹{o.totalAmount.toLocaleString('en-IN')}</td>
                        <td className="py-3 px-4 text-xs capitalize text-[#56635A]">{o.status.replace(/_/g, ' ')}</td>
                      <td className="py-3 px-4 text-right">
                        {(o.status === 'placed' || o.status === 'confirmed') && (
                          <button
                            onClick={() => void updateOrderStatus({ order: o, status: 'cancelled' })}
                            className="text-xs font-medium text-[#B42318] hover:underline cursor-pointer"
                          >
                            Cancel
                          </button>
                        )}
                      </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </div>
      );
    }

    if (sec === 'history') {
      return (
        <div className="space-y-6">
          <div className="border-b border-[#E3E6DF] pb-4">
            <h2 className="font-display text-2xl font-semibold text-[#18221B]">Purchase History</h2>
            <p className="text-sm text-[#56635A]">Completed deliveries ready for one-click reordering.</p>
          </div>
          {completedOrders.length === 0 ? (
            <div className="bg-white border border-[#E3E6DF] rounded-xl p-10 text-center text-sm text-[#56635A]">
              Delivered orders will appear here once completed.
            </div>
          ) : (
            <div className="bg-white border border-[#E3E6DF] rounded-xl divide-y divide-[#E3E6DF]">
              {completedOrders.map((o) => {
                const match = products.find((p) => p.id === o.productId);
                return (
                  <div key={o.id} className="p-4 flex flex-wrap items-center justify-between gap-4">
                    <div className="flex items-center gap-3">
                      <div className="w-12 h-12 rounded-lg overflow-hidden bg-[#F1F3EE] border border-[#E3E6DF] shrink-0">
                        <SmartImage
                          src={match?.imageUrl || match?.images?.[0] || ''}
                          alt={o.productTitle}
                          fallbackLabel={o.productTitle}
                          productTitle={o.productTitle}
                          category={match?.categorySlug}
                          subcategory={match?.subcategory}
                          fit="cover"
                        />
                      </div>
                      <div>
                        <p className="font-medium text-[#18221B]">{o.productTitle}</p>
                        <p className="text-xs text-[#56635A]">{o.orderNumber} · {o.farmName} · {o.quantity} {o.unit}</p>
                      </div>
                    </div>
                    <div className="flex items-center gap-4">
                      <span className="font-mono text-sm tabular-nums">₹{o.totalAmount.toLocaleString('en-IN')}</span>
                      {match && (
                        <button
                          onClick={() => onAddToCart(match, o.quantity)}
                          className="px-3 py-1.5 text-xs font-medium border border-[#E3E6DF] rounded-lg hover:bg-[#EAF2EC] hover:text-[#1E5631] cursor-pointer"
                        >
                          Reorder
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      );
    }

    if (sec === 'track') {
      return (
        <div className="space-y-6">
          <div className="border-b border-[#E3E6DF] pb-4">
            <h2 className="font-display text-2xl font-semibold text-[#18221B]">Track Orders</h2>
            <p className="text-sm text-[#56635A]">Real-time 7-stage fulfillment progress synced from farms.</p>
          </div>
          {activeDeliveries.length === 0 ? (
            <div className="bg-white border border-[#E3E6DF] rounded-xl p-10 text-center text-sm text-[#56635A]">
              No active deliveries right now.
            </div>
          ) : (
            <div className="space-y-4">
              {activeDeliveries.map((order) => {
                const stageIdx = ORDER_STAGES.findIndex((s) => s.key === order.status);
                const match = products.find((p) => p.id === order.productId);
                return (
                  <article key={order.id} className="bg-white border border-[#E3E6DF] rounded-xl p-6 space-y-4">
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div className="flex items-center gap-3">
                        <div className="w-14 h-14 rounded-lg overflow-hidden bg-[#F1F3EE] border border-[#E3E6DF] shrink-0">
                          <SmartImage
                            src={match?.imageUrl || match?.images?.[0] || ''}
                            alt={order.productTitle}
                            fallbackLabel={order.productTitle}
                            productTitle={order.productTitle}
                            category={match?.categorySlug}
                            subcategory={match?.subcategory}
                            fit="cover"
                          />
                        </div>
                        <div>
                          <p className="font-mono text-xs text-[#56635A]">{order.orderNumber} · {order.farmName}</p>
                          <h3 className="font-display text-lg font-semibold text-[#18221B]">{order.productTitle}</h3>
                        </div>
                      </div>
                      <span className="text-xs font-medium capitalize text-[#B4690E]">
                        {order.status.replace(/_/g, ' ')}
                      </span>
                    </div>
                    <div className="grid grid-cols-2 sm:grid-cols-7 gap-2">
                      {ORDER_STAGES.map((stage, idx) => (
                        <div key={stage.key} className="space-y-1.5">
                          <div className={`h-1.5 rounded-full ${stageIdx >= idx ? 'bg-[#1E5631]' : 'bg-[#E3E6DF]'}`} />
                          <p className={`text-[11px] leading-tight ${stageIdx >= idx ? 'text-[#18221B] font-medium' : 'text-[#86928A]'}`}>
                            {stage.label}
                          </p>
                        </div>
                      ))}
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </div>
      );
    }

    if (sec === 'wishlist') {
      return (
        <div className="space-y-6">
          <div className="border-b border-[#E3E6DF] pb-4">
            <h2 className="font-display text-2xl font-semibold text-[#18221B]">Wishlist</h2>
            <p className="text-sm text-[#56635A]">Harvests you saved for later.</p>
          </div>
          {wishlistedProducts.length === 0 ? (
            <div className="bg-white border border-[#E3E6DF] rounded-xl p-10 text-center space-y-3">
              <p className="text-sm text-[#56635A]">No saved products yet.</p>
              <button
                onClick={() => onNavigateDashboard('customer', 'browse')}
                className="px-4 py-2 bg-[#1E5631] text-white text-sm font-medium rounded-lg cursor-pointer"
              >
                Explore marketplace
              </button>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-5">
              {wishlistedProducts.map((p) => (
                <article key={p.id} className="bg-white border border-[#E3E6DF] rounded-xl overflow-hidden flex flex-col">
                  <button onClick={() => onSelectProduct(p)} className="aspect-[4/3] bg-[#F1F3EE] cursor-pointer overflow-hidden">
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
                  </button>
                  <div className="p-4 flex-1 flex flex-col justify-between gap-3">
                    <div>
                      <h3 className="font-display text-base font-semibold text-[#18221B]">{p.title}</h3>
                      <p className="font-mono text-sm tabular-nums text-[#56635A]">₹{p.pricePerUnit}/{p.unit}</p>
                    </div>
                    <div className="flex gap-2">
                      <button
                        onClick={() => onAddToCart(p, p.minOrderQty)}
                        className="flex-1 py-1.5 text-xs font-medium bg-[#1E5631] text-white rounded-md cursor-pointer"
                      >
                        Add to bag
                      </button>
                      <button
                        onClick={() => onToggleWishlist(p.id)}
                        className="px-3 py-1.5 text-xs font-medium border border-[#E3E6DF] rounded-md text-[#B42318] cursor-pointer"
                      >
                        Remove
                      </button>
                    </div>
                  </div>
                </article>
              ))}
            </div>
          )}
        </div>
      );
    }

    if (sec === 'addresses') {
      const persistAddresses = (next: SavedAddress[]) => {
        setSavedAddresses(next);
        try {
          localStorage.setItem(`uzhavan_addresses_${currentUserId}`, JSON.stringify(next));
        } catch {}
      };
      const syncDefault = async (item: SavedAddress) => {
        setAddress(item.street);
        setCity(item.city);
        setPostalCode(item.postalCode);
        if (item.phone) setPhone(item.phone);
        await saveUserPrivateInfo(currentUserId, {
          email: userEmail || '',
          phone: item.phone || phone,
          address: item.street,
          city: item.city,
          postalCode: item.postalCode,
        });
      };
      return (
        <div className="space-y-6">
          <div className="border-b border-[#E3E6DF] pb-4">
            <h2 className="font-display text-2xl font-semibold text-[#18221B]">Saved Delivery Addresses</h2>
            <p className="text-sm text-[#56635A]">Manage your home, office, and farm pickup addresses for faster checkout.</p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {savedAddresses.length === 0 ? (
              <div className="md:col-span-2 bg-white border border-[#E3E6DF] rounded-xl p-8 text-center text-sm text-[#56635A]">
                No saved delivery addresses yet. Add one below to speed up checkout.
              </div>
            ) : (
              savedAddresses.map((addr) => (
                <article
                  key={addr.id}
                  className={`bg-white border rounded-xl p-5 space-y-2 ${
                    addr.isDefault ? 'border-[#1E5631]' : 'border-[#E3E6DF]'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <MapPin className="w-4 h-4 text-[#1E5631]" />
                      <span className="text-sm font-semibold text-[#18221B]">{addr.label}</span>
                    </div>
                    {addr.isDefault && (
                      <span className="text-[11px] font-semibold text-[#1E5631]">Default</span>
                    )}
                  </div>
                  <p className="text-sm font-medium text-[#18221B]">{addr.recipientName}</p>
                  <p className="text-xs text-[#56635A] leading-relaxed">
                    {addr.street}, {addr.city} — {addr.postalCode}
                  </p>
                  {addr.phone && <p className="text-xs font-mono text-[#56635A]">{addr.phone}</p>}
                  <div className="flex items-center gap-3 pt-2 border-t border-[#F1F3EE]">
                    {!addr.isDefault && (
                      <button
                        type="button"
                        onClick={() => {
                          const next = savedAddresses.map((a) => ({ ...a, isDefault: a.id === addr.id }));
                          persistAddresses(next);
                          void syncDefault(addr);
                          setAddrMsg(`${addr.label} set as default delivery address.`);
                        }}
                        className="text-xs font-semibold text-[#1E5631] hover:underline cursor-pointer"
                      >
                        Set as default
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => {
                        const next = savedAddresses.filter((a) => a.id !== addr.id);
                        persistAddresses(next);
                        setAddrMsg('Address removed.');
                      }}
                      className="text-xs font-medium text-[#B42318] hover:underline cursor-pointer"
                    >
                      Remove
                    </button>
                  </div>
                </article>
              ))
            )}
          </div>

          <form
            onSubmit={async (e) => {
              e.preventDefault();
              if (!newAddrStreet.trim() || !newAddrCity.trim() || !newAddrPin.trim()) return;
              const isFirst = savedAddresses.length === 0;
              const entry: SavedAddress = {
                id: `addr-${Date.now()}`,
                label: newAddrLabel.trim() || 'Home',
                recipientName: newAddrName.trim() || userProfile.displayName,
                phone: newAddrPhone.trim(),
                street: newAddrStreet.trim(),
                city: newAddrCity.trim(),
                postalCode: newAddrPin.trim(),
                isDefault: isFirst,
              };
              const next = isFirst ? [entry] : [...savedAddresses, entry];
              persistAddresses(next);
              if (isFirst) await syncDefault(entry);
              setNewAddrStreet('');
              setNewAddrPin('');
              setAddrMsg('Delivery address saved.');
            }}
            className="bg-white border border-[#E3E6DF] rounded-xl p-6 max-w-2xl space-y-4"
          >
            <h3 className="text-sm font-semibold text-[#18221B]">Add New Address</h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <label className="space-y-1 text-xs font-medium text-[#18221B]">
                <span>Address Label</span>
                <select
                  value={newAddrLabel}
                  onChange={(e) => setNewAddrLabel(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-[#E3E6DF] rounded-lg bg-white font-normal"
                >
                  <option value="Home">Home</option>
                  <option value="Work">Work</option>
                  <option value="Farm / Warehouse">Farm / Warehouse</option>
                  <option value="Other">Other</option>
                </select>
              </label>
              <label className="space-y-1 text-xs font-medium text-[#18221B]">
                <span>Recipient Name</span>
                <input
                  required
                  value={newAddrName}
                  onChange={(e) => setNewAddrName(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-[#E3E6DF] rounded-lg font-normal"
                />
              </label>
              <label className="space-y-1 text-xs font-medium text-[#18221B]">
                <span>Phone Number</span>
                <input
                  value={newAddrPhone}
                  onChange={(e) => setNewAddrPhone(e.target.value)}
                  placeholder="+91 98XXXXXXXX"
                  className="w-full px-3 py-2 text-sm border border-[#E3E6DF] rounded-lg font-normal font-mono"
                />
              </label>
              <label className="space-y-1 text-xs font-medium text-[#18221B]">
                <span>PIN Code</span>
                <input
                  required
                  value={newAddrPin}
                  onChange={(e) => setNewAddrPin(e.target.value)}
                  placeholder="600001"
                  className="w-full px-3 py-2 text-sm border border-[#E3E6DF] rounded-lg font-normal font-mono"
                />
              </label>
            </div>
            <label className="block space-y-1 text-xs font-medium text-[#18221B]">
              <span>Street Address / Landmark</span>
              <textarea
                required
                rows={2}
                value={newAddrStreet}
                onChange={(e) => setNewAddrStreet(e.target.value)}
                placeholder="Door no, street name, locality..."
                className="w-full px-3 py-2 text-sm border border-[#E3E6DF] rounded-lg font-normal resize-none"
              />
            </label>
            <label className="block space-y-1 text-xs font-medium text-[#18221B]">
              <span>City / District</span>
              <input
                required
                value={newAddrCity}
                onChange={(e) => setNewAddrCity(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-[#E3E6DF] rounded-lg font-normal"
              />
            </label>
            {addrMsg && <p className="text-xs text-[#1E5631]">{addrMsg}</p>}
            <button
              type="submit"
              className="px-5 py-2 bg-[#1E5631] hover:bg-[#164225] text-white text-xs font-semibold rounded-lg cursor-pointer"
            >
              Save Address
            </button>
          </form>
        </div>
      );
    }

    if (sec === 'feedback') {
      return (
        <div className="space-y-6">
          <div className="border-b border-[#E3E6DF] pb-4">
            <h2 className="font-display text-2xl font-semibold text-[#18221B]">My Feedback</h2>
            <p className="text-sm text-[#56635A]">Share ratings and view your submitted product reviews.</p>
          </div>

          <form
            onSubmit={async (e) => {
              e.preventDefault();
              const target = products.find((p) => p.id === revProductId);
              if (!target || revComment.trim().length < 3) return;
              await submitProductReview({
                product: target,
                customerId: currentUserId,
                customerName: userProfile.displayName,
                rating: revRating,
                comment: revComment,
              });
              setMyReviews((prev) => [
                {
                  id: `local-${Date.now()}`,
                  productId: target.id,
                  customerId: currentUserId,
                  customerName: userProfile.displayName,
                  rating: revRating,
                  comment: revComment.trim(),
                },
                ...prev,
              ]);
              setRevComment('');
              setRevMsg('Thank you — your review is live.');
            }}
            className="bg-white border border-[#E3E6DF] rounded-xl p-6 max-w-2xl space-y-3"
          >
            <h3 className="text-sm font-semibold text-[#18221B]">Write a Review</h3>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <select
                required
                value={revProductId}
                onChange={(e) => setRevProductId(e.target.value)}
                className="sm:col-span-2 px-3 py-2 text-sm border border-[#E3E6DF] rounded-lg bg-white"
              >
                <option value="">Select a product...</option>
                {products.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.title}
                  </option>
                ))}
              </select>
              <select
                value={revRating}
                onChange={(e) => setRevRating(Number(e.target.value))}
                className="px-3 py-2 text-sm border border-[#E3E6DF] rounded-lg bg-white"
              >
                {[5, 4, 3, 2, 1].map((n) => (
                  <option key={n} value={n}>{n} Stars</option>
                ))}
              </select>
            </div>
            <textarea
              required
              rows={2}
              value={revComment}
              onChange={(e) => setRevComment(e.target.value)}
              placeholder="Share freshness, packaging, or delivery feedback..."
              className="w-full px-3 py-2 text-sm border border-[#E3E6DF] rounded-lg resize-none"
            />
            {revMsg && <p className="text-xs text-[#1E5631]">{revMsg}</p>}
            <button
              type="submit"
              className="px-4 py-2 bg-[#1E5631] text-white text-xs font-medium rounded-lg hover:bg-[#164225] cursor-pointer"
            >
              Submit feedback
            </button>
          </form>

          <div className="bg-white border border-[#E3E6DF] rounded-xl divide-y divide-[#E3E6DF]">
            {myReviews.length === 0 ? (
              <p className="p-8 text-sm text-[#56635A] text-center">You haven’t submitted any reviews yet.</p>
            ) : (
              myReviews.map((rev) => (
                <div key={rev.id} className="p-5 flex items-start justify-between gap-4">
                  <div className="space-y-1">
                    <p className="text-xs text-[#56635A]">
                      {products.find((p) => p.id === rev.productId)?.title || rev.productId}
                    </p>
                    <p className="text-sm text-[#18221B]">{rev.comment}</p>
                  </div>
                  <span className="inline-flex items-center gap-1 font-mono text-xs font-semibold text-[#B4690E]">
                    <Star className="w-3.5 h-3.5 fill-current" /> {rev.rating}/5
                  </span>
                </div>
              ))
            )}
          </div>
        </div>
      );
    }

    // Profile
    return (
      <div className="space-y-6">
        <div className="border-b border-[#E3E6DF] pb-4">
          <h2 className="font-display text-2xl font-semibold text-[#18221B]">My Profile</h2>
          <p className="text-sm text-[#56635A]">Update your contact info and default delivery address.</p>
        </div>
        <form onSubmit={handleSaveProfile} className="bg-white border border-[#E3E6DF] rounded-xl p-6 sm:p-8 max-w-2xl space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <label className="space-y-1 text-xs font-medium text-[#18221B]">
              <span>Full name</span>
              <input
                required
                value={displayName}
                onChange={(e) => setDisplayName(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-[#E3E6DF] rounded-lg font-normal"
              />
            </label>
            <label className="space-y-1 text-xs font-medium text-[#18221B]">
              <span>Phone number</span>
              <input
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="+91 98XXXXXXXX"
                className="w-full px-3 py-2 text-sm border border-[#E3E6DF] rounded-lg font-normal font-mono"
              />
            </label>
            <label className="space-y-1 text-xs font-medium text-[#18221B]">
              <span>City</span>
              <input
                value={city}
                onChange={(e) => setCity(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-[#E3E6DF] rounded-lg font-normal"
              />
            </label>
            <label className="space-y-1 text-xs font-medium text-[#18221B]">
              <span>Postal code</span>
              <input
                value={postalCode}
                onChange={(e) => setPostalCode(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-[#E3E6DF] rounded-lg font-normal font-mono"
              />
            </label>
          </div>
          <label className="block space-y-1 text-xs font-medium text-[#18221B]">
            <span>Default delivery address</span>
            <textarea
              rows={2}
              value={address}
              onChange={(e) => setAddress(e.target.value)}
              className="w-full px-3 py-2 text-sm border border-[#E3E6DF] rounded-lg font-normal resize-none"
            />
          </label>
          <label className="block space-y-1 text-xs font-medium text-[#18221B]">
            <span>Region</span>
            <input
              value={location}
              onChange={(e) => setLocation(e.target.value)}
              className="w-full px-3 py-2 text-sm border border-[#E3E6DF] rounded-lg font-normal"
            />
          </label>
          {savedMsg && <p className="text-xs text-[#1E5631]">{savedMsg}</p>}
          <button
            type="submit"
            className="px-5 py-2.5 bg-[#1E5631] text-white text-sm font-medium rounded-lg hover:bg-[#164225] cursor-pointer"
          >
            Save profile
          </button>
        </form>
      </div>
    );
  };

  const activeLabel = navItems.find((i) => i.id === validSection)?.label || 'Dashboard';

  return (
    <div className="min-h-screen w-full flex flex-col bg-[#F8F8F5]">
      <PortalHeader
        role={effectiveRole}
        activeLabel={activeLabel}
        userName={userProfile.fullName || userProfile.displayName}
        userEmail={userEmail}
        userPhoto={userPhoto || userProfile.profileImage}
        notifications={notifications}
        cartCount={cart.reduce((s, c) => s + c.quantity, 0)}
        onOpenCart={onOpenCartDrawer}
        onOpenNotifications={() =>
          onNavigateDashboard(
            effectiveRole,
            effectiveRole === 'admin' ? 'overview' : 'notifications'
          )
        }
        onMarkNotificationRead={markNotificationRead}
        onOpenProfile={() =>
          onNavigateDashboard(
            effectiveRole,
            effectiveRole === 'admin' ? 'settings' : 'profile'
          )
        }
        onOpenStorefront={onNavigateHome}
        onOpenMobileMenu={() => setMobileDrawerOpen(true)}
        onSignOut={onSignOut}
      />

      <div className="flex flex-col md:flex-row flex-1 w-full">
        <DashboardSidebar
          roleLabel={roleLabel}
          userName={userProfile.fullName || userProfile.displayName}
          userEmail={userEmail}
          items={navItems}
          activeId={validSection}
          onSelect={(sectionId) => {
            if (sectionId === 'marketplace' || sectionId === 'search') {
              setSelectedCustomerCategory('all');
            }
            onNavigateDashboard(effectiveRole, sectionId);
          }}
          collapsed={sidebarCollapsed}
          onToggleCollapse={() => setSidebarCollapsed((v) => !v)}
          mobileOpen={mobileDrawerOpen}
          onSetMobileOpen={setMobileDrawerOpen}
          availableRoles={availableRoles}
          currentRole={effectiveRole}
          onSwitchRole={(nextRole) =>
            onNavigateDashboard(nextRole, nextRole === 'customer' ? 'marketplace' : 'overview')
          }
          onSignOut={onSignOut}
        />

        <section className="flex-1 min-w-0 p-4 sm:p-6 lg:p-8 max-w-[1280px] mx-auto w-full">
          <AnimatePresence mode="wait">
            <motion.div
              key={`${effectiveRole}:${validSection}`}
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -4 }}
              transition={{ duration: 0.18, ease: [0.16, 1, 0.3, 1] }}
            >
            {effectiveRole === 'customer' && (
              <>
                {(activeRole === 'admin' && !isAdmin) || (activeRole === 'farmer' && !hasFarmerAccess) ? (
                  <div className="mb-5 rounded-xl bg-[#FEF6E6] border border-[#F5D693] px-4 py-3 text-xs text-[#7D4B06]">
                    Access to the {activeRole} dashboard requires verified {activeRole} permissions assigned by a platform administrator. Showing your Customer Dashboard instead.
                  </div>
                ) : null}
                {renderCustomerContent()}
              </>
            )}

            {effectiveRole === 'farmer' && hasFarmerAccess && (
              <FarmerDashboard
                activeSection={validSection as FarmerSection}
                onNavigateSection={(sec) => onNavigateDashboard('farmer', sec)}
                onOpenAiAdvisor={onOpenAiAdvisor}
                currentUserId={currentUserId}
                currentUserName={userProfile.displayName}
                userProfile={userProfile}
                isAdmin={isAdmin}
                categories={categories}
                myFarmers={isAdmin ? adminFarmers : myFarmers}
                myProducts={myProducts}
                farmerOrders={myFarmerOrders}
                inventoryLogs={inventoryLogs}
                notifications={notifications}
                indiaLocations={indiaLocations}
              />
            )}

            {effectiveRole === 'admin' && isAdmin && (
              <AdminDashboard
                activeSection={validSection as AdminSection}
                onNavigateSection={(sec) => onNavigateDashboard('admin', sec)}
                currentUserId={currentUserId}
                users={adminUsers}
                farmers={adminFarmers}
                products={adminProducts}
                customerProducts={adminCustomerProducts}
                marketPrices={marketPrices}
                orders={adminOrders}
                categories={categories}
                coupons={coupons}
                payouts={payouts}
                settings={settings}
                indiaLocations={indiaLocations}
                locationMeta={locationMeta}
              />
            )}
          </motion.div>
        </AnimatePresence>
      </section>
      </div>
    </div>
  );
};
