import React, { useEffect, useMemo, useState } from 'react';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { CheckCircle2, Download, Eye, History, Power, Star, Trash2, UserPlus, X } from 'lucide-react';
import {
  adminActivateLegacyProducts,
  adminApproveFarmer,
  adminAssignUserRole,
  adminCreatePayout,
  adminSaveCategory,
  adminSaveCoupon,
  adminSaveSettings,
  adminSetProductActive,
  adminSetUserAccountStatus,
  adminToggleUserBlocked,
  deleteProductListing,
  fetchAllReviews,
  fetchProductApprovalHistory,
  seedMarketplaceCore,
  updateOrderStatus,
} from '../services/firestoreService';
import {
  adminProvisionUserAccount,
  mapAuthErrorMessage,
  type RegisterableRole,
} from '../services/authService';
import type {
  Category,
  Coupon,
  CustomerProduct,
  FarmerProfile,
  LocationDbMeta,
  MarketPriceRecord,
  OrderRecord,
  OrderStatus,
  PayoutRecord,
  PlatformSettings,
  Product,
  ProductApprovalHistory,
  Review,
  UserProfile,
  UserRole,
} from '../types';
import type { MergedIndiaLocations } from '../data/indiaLocations';
import { ORDER_STAGES } from '../data/seedCatalog';
import { AdminLocationsPanel } from './AdminLocationsPanel';
import { AdminMarketPricesPanel } from './AdminMarketPricesPanel';
import { AdminCustomerProductsPanel } from './AdminCustomerProductsPanel';
import { IndiaLocationPicker, type LocationValue } from './IndiaLocationPicker';
import { SmartImage } from './SmartImage';

export type AdminSection =
  | 'overview'
  | 'users'
  | 'farmers'
  | 'customers'
  | 'products'
  | 'farmer-approval'
  | 'customer-products'
  | 'market-prices'
  | 'categories'
  | 'locations'
  | 'orders'
  | 'payments'
  | 'feedback'
  | 'reports'
  | 'settings';

interface AdminDashboardProps {
  activeSection: AdminSection;
  onNavigateSection: (section: AdminSection) => void;
  currentUserId: string;
  users: UserProfile[];
  farmers: FarmerProfile[];
  products: Product[];
  customerProducts: CustomerProduct[];
  marketPrices?: MarketPriceRecord[];
  orders: OrderRecord[];
  categories: Category[];
  coupons: Coupon[];
  payouts: PayoutRecord[];
  settings: PlatformSettings;
  indiaLocations: MergedIndiaLocations;
  locationMeta: LocationDbMeta | null;
}

export const AdminDashboard: React.FC<AdminDashboardProps> = ({
  activeSection,
  onNavigateSection,
  currentUserId,
  users,
  farmers,
  products,
  customerProducts,
  marketPrices = [],
  orders,
  categories,
  coupons,
  payouts,
  settings,
  indiaLocations,
  locationMeta,
}) => {
  const [seedMessage, setSeedMessage] = useState('');
  const [seeding, setSeeding] = useState(false);

  // Reviews state (lazy-loaded on feedback tab)
  const [reviews, setReviews] = useState<Review[]>([]);
  const [loadingReviews, setLoadingReviews] = useState(false);

  // Settings form
  const [commissionPercent, setCommissionPercent] = useState(settings.commissionPercent);
  const [deliveryFee, setDeliveryFee] = useState(settings.deliveryFee);
  const [freeThreshold, setFreeThreshold] = useState(settings.freeDeliveryThreshold);
  const [supportEmail, setSupportEmail] = useState(settings.supportEmail);
  const [taxPercent, setTaxPercent] = useState(settings.taxPercent ?? 0);
  const [localDeliveryFee, setLocalDeliveryFee] = useState(settings.localDeliveryFee ?? 30);
  const [nearbyDistrictFee, setNearbyDistrictFee] = useState(settings.nearbyDistrictFee ?? 50);
  const [otherDistrictFee, setOtherDistrictFee] = useState(settings.otherDistrictFee ?? 80);
  const [longDistanceFee, setLongDistanceFee] = useState(settings.longDistanceFee ?? 120);
  const [weightChargePerKg, setWeightChargePerKg] = useState(settings.weightChargePerKg ?? 5);
  const [localEtaDays, setLocalEtaDays] = useState(settings.localEtaDays ?? 1);
  const [nearbyEtaDays, setNearbyEtaDays] = useState(settings.nearbyEtaDays ?? 2);
  const [otherEtaDays, setOtherEtaDays] = useState(settings.otherEtaDays ?? 4);
  const [longDistanceEtaDays, setLongDistanceEtaDays] = useState(settings.longDistanceEtaDays ?? 6);
  const [unavailablePrefixes, setUnavailablePrefixes] = useState(settings.deliveryUnavailablePrefixes || '');
  const [settingsMsg, setSettingsMsg] = useState('');

  // New category & coupon forms
  const [catSlug, setCatSlug] = useState('');
  const [catName, setCatName] = useState('');
  const [catDesc, setCatDesc] = useState('');
  const [catMsg, setCatMsg] = useState('');
  const [couponCode, setCouponCode] = useState('');
  const [couponPct, setCouponPct] = useState(10);
  const [couponMin, setCouponMin] = useState(500);
  const [couponMsg, setCouponMsg] = useState('');

  // Search filters
  const [userQuery, setUserQuery] = useState('');
  const [prodQuery, setProdQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<'ALL' | 'ACTIVE' | 'INACTIVE' | 'OUT_OF_STOCK'>('ALL');
  const [roleNotice, setRoleNotice] = useState('');

  useEffect(() => {
    if (activeSection === 'products' || activeSection === 'farmer-approval') {
      setStatusFilter('ALL');
    }
  }, [activeSection]);

  // Admin Create User Account modal
  const [showCreateUser, setShowCreateUser] = useState(false);
  const [cuRole, setCuRole] = useState<RegisterableRole>('farmer');
  const [cuName, setCuName] = useState('');
  const [cuEmail, setCuEmail] = useState('');
  const [cuMobile, setCuMobile] = useState('');
  const [cuPassword, setCuPassword] = useState('');
  const [cuFarmName, setCuFarmName] = useState('');
  const [cuActivateNow, setCuActivateNow] = useState(true);
  const [cuLocation, setCuLocation] = useState<LocationValue>({
    country: 'India',
    stateId: '',
    state: '',
    stateCode: '',
    districtId: '',
    district: '',
    districtCode: '',
    taluk: '',
    village: '',
    farmAddress: '',
    pinCode: '',
    latitude: null,
    longitude: null,
  });
  const [cuBusy, setCuBusy] = useState(false);
  const [cuError, setCuError] = useState('');

  // Product preview, deactivate/remove confirmation & audit history
  const [previewProduct, setPreviewProduct] = useState<Product | null>(null);
  const [previewImageIdx, setPreviewImageIdx] = useState(0);
  const [deleteTarget, setDeleteTarget] = useState<Product | null>(null);
  const [reviewError, setReviewError] = useState('');
  const [reviewBusy, setReviewBusy] = useState(false);
  const [actionMsg, setActionMsg] = useState('');
  const [migratingLegacy, setMigratingLegacy] = useState(false);
  const [showHistoryPanel, setShowHistoryPanel] = useState(false);
  const [approvalHistory, setApprovalHistory] = useState<ProductApprovalHistory[]>([]);
  const [loadingHistory, setLoadingHistory] = useState(false);
  const [productHistory, setProductHistory] = useState<ProductApprovalHistory[]>([]);

  useEffect(() => {
    setCommissionPercent(settings.commissionPercent);
    setDeliveryFee(settings.deliveryFee);
    setFreeThreshold(settings.freeDeliveryThreshold);
    setSupportEmail(settings.supportEmail);
  }, [settings]);

  useEffect(() => {
    if (activeSection !== 'feedback') return;
    setLoadingReviews(true);
    fetchAllReviews()
      .then((rows) => setReviews(rows as Review[]))
      .catch(() => setReviews([]))
      .finally(() => setLoadingReviews(false));
  }, [activeSection]);

  const stats = useMemo(() => {
    const activeOrders = orders.filter((o) => o.status !== 'cancelled');
    const revenue = activeOrders.reduce((s, o) => s + o.totalAmount, 0);
    const commission = activeOrders.reduce((s, o) => s + o.commissionAmount, 0);
    const pendingFarmers = farmers.filter((f) => f.status === 'pending').length;
    const activeProducts = products.filter((p) => p.status === 'active' && p.isActive !== false && p.stockQty > 0).length;
    const customers = users.filter((u) => u.role === 'customer');
    const refunded = orders.filter((o) => o.paymentStatus === 'refunded').reduce((s, o) => s + o.totalAmount, 0);
    return {
      revenue,
      commission,
      pendingFarmers,
      activeProducts,
      customerCount: customers.length,
      refunded,
    };
  }, [orders, farmers, products, users]);

  const categoryRevenueChart = useMemo(() => {
    return categories.map((cat) => {
      const catProds = products.filter((p) => p.categorySlug === cat.slug);
      const val = catProds.reduce((s, p) => s + p.soldCount * p.pricePerUnit, 0);
      return { name: cat.name.split(' ')[0], sales: val, count: catProds.length };
    });
  }, [categories, products]);

  const orderStatusChart = useMemo(() => {
    return ORDER_STAGES.map((stage) => ({
      name: stage.label.split(' ')[0],
      orders: orders.filter((o) => o.status === stage.key).length,
    }));
  }, [orders]);

  const customerSummaries = useMemo(() => {
    return users
      .filter((u) => u.role === 'customer')
      .map((u) => {
        const uOrders = orders.filter((o) => o.customerId === u.uid);
        const spent = uOrders
          .filter((o) => o.status !== 'cancelled')
          .reduce((s, o) => s + o.totalAmount, 0);
        return { ...u, orderCount: uOrders.length, spent };
      });
  }, [users, orders]);

  const handleSeed = async () => {
    setSeeding(true);
    setSeedMessage('');
    try {
      const res = await seedMarketplaceCore(currentUserId);
      setSeedMessage(`Populated ${res.created} starter marketplace records.`);
    } catch (err) {
      setSeedMessage(err instanceof Error ? err.message : 'Unable to seed marketplace data.');
    } finally {
      setSeeding(false);
    }
  };

  const exportCsvReport = () => {
    const header = ['Order Number', 'Customer', 'Farm', 'Product', 'Qty', 'Total INR', 'Commission INR', 'Payment', 'Status'];
    const rows = orders.map((o) => [
      o.orderNumber,
      `"${o.customerName.replace(/"/g, '""')}"`,
      `"${o.farmName.replace(/"/g, '""')}"`,
      `"${o.productTitle.replace(/"/g, '""')}"`,
      o.quantity,
      o.totalAmount,
      o.commissionAmount,
      o.paymentStatus,
      o.status,
    ]);
    const csv = [header.join(','), ...rows.map((r) => r.join(','))].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `uzhavan-harvest-report-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const filteredUsers = users.filter(
    (u) =>
      !userQuery.trim() ||
      u.displayName.toLowerCase().includes(userQuery.toLowerCase()) ||
      u.role.toLowerCase().includes(userQuery.toLowerCase()) ||
      u.location.toLowerCase().includes(userQuery.toLowerCase())
  );

  const productStatusKey = (p: Product): 'ACTIVE' | 'OUT_OF_STOCK' | 'INACTIVE' => {
    if (p.status === 'active' && p.isActive !== false && p.stockQty > 0) return 'ACTIVE';
    if (p.status === 'out_of_stock' || (p.status === 'active' && p.stockQty <= 0)) return 'OUT_OF_STOCK';
    return 'INACTIVE';
  };

  const productCounts = useMemo(() => {
    let active = 0;
    let inactive = 0;
    let outOfStock = 0;
    for (const p of products) {
      const k = productStatusKey(p);
      if (k === 'ACTIVE') active += 1;
      else if (k === 'OUT_OF_STOCK') outOfStock += 1;
      else inactive += 1;
    }
    return { active, inactive, outOfStock, all: products.length };
  }, [products]);

  const legacyProductCount = useMemo(
    () =>
      products.filter(
        (p) => p.status === 'pending' || (p.status === 'active' && p.isActive === undefined)
      ).length,
    [products]
  );

  const filteredProducts = products.filter((p) => {
    const statusMatch = statusFilter === 'ALL' || productStatusKey(p) === statusFilter;
    if (!statusMatch) return false;
    if (!prodQuery.trim()) return true;
    const q = prodQuery.toLowerCase();
    return (
      p.title.toLowerCase().includes(q) ||
      p.farmName.toLowerCase().includes(q) ||
      p.farmerName.toLowerCase().includes(q) ||
      p.categorySlug.toLowerCase().includes(q)
    );
  });

  const loadAllHistory = async () => {
    setLoadingHistory(true);
    try {
      const rows = await fetchProductApprovalHistory();
      setApprovalHistory(rows as ProductApprovalHistory[]);
    } catch {
      setApprovalHistory([]);
    } finally {
      setLoadingHistory(false);
    }
  };

  const openProductPreview = (p: Product) => {
    setPreviewProduct(p);
    setPreviewImageIdx(0);
    setProductHistory([]);
    fetchProductApprovalHistory({ productId: p.id })
      .then((rows) => setProductHistory(rows as ProductApprovalHistory[]))
      .catch(() => setProductHistory([]));
  };

  const handleToggleProductActive = async (p: Product, activate: boolean) => {
    setReviewBusy(true);
    setActionMsg('');
    setReviewError('');
    try {
      await adminSetProductActive(
        p,
        activate,
        activate ? undefined : 'Deactivated by platform administration.'
      );
      setActionMsg(
        activate
          ? `"${p.title}" is now active${p.stockQty > 0 ? ' and visible in the Customer Marketplace.' : ' (restock required to show in marketplace).'}`
          : `"${p.title}" has been deactivated and hidden from customers.`
      );
      if (previewProduct?.id === p.id) setPreviewProduct(null);
    } catch (err) {
      setReviewError(err instanceof Error ? err.message : 'Unable to update product status.');
    } finally {
      setReviewBusy(false);
    }
  };

  const handleConfirmDeleteProduct = async () => {
    if (!deleteTarget) return;
    setReviewBusy(true);
    setActionMsg('');
    setReviewError('');
    try {
      await deleteProductListing(deleteTarget.id);
      setActionMsg(`"${deleteTarget.title}" was permanently removed from the catalog.`);
      if (previewProduct?.id === deleteTarget.id) setPreviewProduct(null);
      setDeleteTarget(null);
    } catch (err) {
      setReviewError(err instanceof Error ? err.message : 'Unable to remove product.');
    } finally {
      setReviewBusy(false);
    }
  };

  const handleActivateLegacy = async () => {
    setMigratingLegacy(true);
    setActionMsg('');
    setReviewError('');
    try {
      const count = await adminActivateLegacyProducts(products);
      setActionMsg(
        count > 0
          ? `Migrated ${count} legacy product(s) to direct-publish marketplace status.`
          : 'All existing products are already up to date.'
      );
    } catch (err) {
      setReviewError(err instanceof Error ? err.message : 'Unable to migrate legacy products.');
    } finally {
      setMigratingLegacy(false);
    }
  };

  const formatTimestamp = (ts: unknown) => {
    if (!ts) return 'Just now';
    if (typeof ts === 'string') {
      const d = new Date(ts);
      return Number.isNaN(d.getTime()) ? ts : d.toLocaleString('en-IN');
    }
    const maybe = ts as { toDate?: () => Date; seconds?: number };
    if (typeof maybe.toDate === 'function') return maybe.toDate().toLocaleString('en-IN');
    if (typeof maybe.seconds === 'number') return new Date(maybe.seconds * 1000).toLocaleString('en-IN');
    return 'Recent';
  };

  const productTitleById = useMemo(() => {
    const m = new Map<string, string>();
    for (const p of products) m.set(p.id, p.title);
    return m;
  }, [products]);

  const sectionHeading: Record<AdminSection, { title: string; subtitle: string }> = {
    overview: { title: 'Admin Overview', subtitle: 'Live marketplace health, revenue, and farm verification.' },
    users: { title: 'Manage Users', subtitle: 'View all registered accounts, roles, and access status.' },
    farmers: { title: 'Manage Farmers', subtitle: 'Review farm onboarding applications, verify growers, and settle payouts.' },
    customers: { title: 'Customer Management', subtitle: 'Active buyers with order totals and account status.' },
    products: { title: 'Product Management', subtitle: 'View all farmer-published products, deactivate inappropriate items, or remove listings.' },
    'farmer-approval': {
      title: 'Product Management',
      subtitle: 'Direct publishing is enabled. View, activate, deactivate, or remove marketplace products.',
    },
    'customer-products': {
      title: 'Customer Product Approval',
      subtitle: 'Review, inspect images, approve, reject, or manage customer-submitted agricultural listings.',
    },
    'market-prices': {
      title: 'Market Prices',
      subtitle: 'Sync verified AGMARKNET mandi rates or maintain reference market prices without overwriting farmer selling prices.',
    },
    categories: { title: 'Category Management', subtitle: 'Organize storefront aisles and agricultural collections.' },
    locations: { title: 'Location Master', subtitle: 'Manage all 28 States, 8 Union Territories, official Districts, and Taluks.' },
    orders: { title: 'Order Management', subtitle: 'Monitor fulfillment across farms and handle cancellations or disputes.' },
    payments: { title: 'Payment Management', subtitle: 'Track verified transactions, commissions, refunds, and farmer settlements.' },
    feedback: { title: 'Reviews Management', subtitle: 'Recent verified buyer ratings and comments across the catalog.' },
    reports: { title: 'Reports & Analytics', subtitle: 'Sales performance, fulfillment breakdown, and CSV exports.' },
    settings: { title: 'Website Settings', subtitle: 'Configure commissions, delivery rules, coupons, and starter data.' },
  };

  const head = sectionHeading[activeSection];

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-4 border-b border-[#E3E6DF] pb-4">
        <div className="space-y-0.5">
          <h2 className="font-display text-2xl sm:text-3xl font-semibold text-[#18221B]">
            {head.title}
          </h2>
          <p className="text-sm text-[#56635A]">{head.subtitle}</p>
        </div>
        {(activeSection === 'overview' || activeSection === 'settings') && (
          <button
            disabled={seeding}
            onClick={() => void handleSeed()}
            className="px-4 py-2 text-xs font-medium border border-[#E3E6DF] bg-white text-[#18221B] rounded-lg hover:bg-[#EAF2EC] hover:text-[#1E5631] cursor-pointer whitespace-nowrap disabled:opacity-60"
          >
            {seeding ? 'Seeding...' : 'Populate starter catalog'}
          </button>
        )}
        {activeSection === 'reports' && (
          <button
            onClick={exportCsvReport}
            className="inline-flex items-center gap-2 px-4 py-2 text-xs font-medium bg-[#1E5631] text-white rounded-lg hover:bg-[#164225] cursor-pointer whitespace-nowrap"
          >
            <Download className="w-3.5 h-3.5" /> Export CSV
          </button>
        )}
      </div>

      {seedMessage && (
        <p className="text-xs text-[#1E5631] bg-[#EAF2EC] border border-[#C6DBC9] rounded-lg px-4 py-2">
          {seedMessage}
        </p>
      )}

      {activeSection === 'overview' && (
        <div className="space-y-6">
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
            {[
              { label: 'Gross revenue', value: `₹${Math.round(stats.revenue).toLocaleString('en-IN')}` },
              { label: 'Platform commission', value: `₹${Math.round(stats.commission).toLocaleString('en-IN')}` },
              { label: 'Total users', value: users.length },
              { label: 'Pending farm reviews', value: stats.pendingFarmers },
            ].map((kpi) => (
              <div key={kpi.label} className="bg-white border border-[#E3E6DF] rounded-xl p-5 space-y-1">
                <p className="text-xs text-[#56635A]">{kpi.label}</p>
                <p className="font-mono text-2xl font-semibold text-[#18221B] tabular-nums">{kpi.value}</p>
              </div>
            ))}
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <div className="bg-white border border-[#E3E6DF] rounded-xl p-6 space-y-4">
              <h3 className="text-sm font-semibold text-[#18221B]">Estimated Sales by Category</h3>
              <div className="h-[260px]">
                <ResponsiveContainer width="100%" height="100%">
                  <AreaChart data={categoryRevenueChart}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#E3E6DF" vertical={false} />
                    <XAxis dataKey="name" tick={{ fontSize: 11, fill: '#56635A' }} />
                    <YAxis tick={{ fontSize: 11, fill: '#56635A' }} />
                    <Tooltip />
                    <Area type="monotone" dataKey="sales" stroke="#1E5631" fill="#EAF2EC" strokeWidth={2} />
                  </AreaChart>
                </ResponsiveContainer>
              </div>
            </div>

            <div className="bg-white border border-[#E3E6DF] rounded-xl p-6 space-y-4">
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-semibold text-[#18221B]">Marketplace Snapshot</h3>
                <button
                  onClick={() => onNavigateSection('reports')}
                  className="text-xs font-medium text-[#1E5631] hover:underline cursor-pointer"
                >
                  Open reports
                </button>
              </div>
              <div className="divide-y divide-[#E3E6DF] text-sm">
                <div className="py-2.5 flex justify-between">
                  <span className="text-[#56635A]">Verified farmers</span>
                  <span className="font-mono tabular-nums">{farmers.filter((f) => f.status === 'approved').length}</span>
                </div>
                <div className="py-2.5 flex justify-between">
                  <span className="text-[#56635A]">Registered customers</span>
                  <span className="font-mono tabular-nums">{stats.customerCount}</span>
                </div>
                <div className="py-2.5 flex justify-between">
                  <span className="text-[#56635A]">Active product listings</span>
                  <span className="font-mono tabular-nums">{products.filter((p) => p.status === 'active').length}</span>
                </div>
                <div className="py-2.5 flex justify-between">
                  <span className="text-[#56635A]">Total orders placed</span>
                  <span className="font-mono tabular-nums">{orders.length}</span>
                </div>
                <div className="py-2.5 flex justify-between">
                  <span className="text-[#56635A]">Settled farmer payouts</span>
                  <span className="font-mono tabular-nums">{payouts.length}</span>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {activeSection === 'users' && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <input
              type="text"
              value={userQuery}
              onChange={(e) => setUserQuery(e.target.value)}
              placeholder="Filter users by name, email, role, or location..."
              className="w-full max-w-sm px-3.5 py-2 text-sm bg-white border border-[#E3E6DF] rounded-lg"
            />
            <button
              type="button"
              onClick={() => {
                setCuError('');
                setShowCreateUser(true);
              }}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold bg-[#1E5631] text-white rounded-lg hover:bg-[#164225] cursor-pointer"
            >
              <UserPlus className="w-4 h-4" />
              <span>Create User Account</span>
            </button>
          </div>
          {roleNotice && (
            <p className="text-xs text-[#1E5631] bg-[#EAF2EC] border border-[#C6DBC9] rounded-lg px-3 py-1.5">
              {roleNotice}
            </p>
          )}
          <div className="bg-white border border-[#E3E6DF] rounded-xl overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-[#E3E6DF] text-xs text-[#56635A] text-left">
                  <th className="py-3 px-4 font-medium">Member</th>
                  <th className="py-3 px-4 font-medium">Role &amp; Permissions</th>
                  <th className="py-3 px-4 font-medium">Location</th>
                  <th className="py-3 px-4 font-medium">Account Status</th>
                  <th className="py-3 px-4 font-medium text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E3E6DF]">
                {filteredUsers.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="py-8 text-center text-[#56635A]">No matching users found.</td>
                  </tr>
                ) : (
                  filteredUsers.map((u) => {
                    const effectiveStatus = u.blocked
                      ? 'deactivated'
                      : u.accountStatus || 'active';
                    return (
                      <tr key={u.uid} className="hover:bg-[#F8F8F5]">
                        <td className="py-3 px-4">
                          <p className="font-medium text-[#18221B]">{u.fullName || u.displayName}</p>
                          {(u.email || u.mobileNumber) && (
                            <p className="text-[11px] text-[#6A766E]">
                              {[u.email, u.mobileNumber].filter(Boolean).join(' · ')}
                            </p>
                          )}
                        </td>
                        <td className="py-3 px-4">
                          {u.uid === currentUserId ? (
                            <span className="capitalize text-xs font-medium text-[#1E5631] bg-[#EAF2EC] px-2.5 py-1 rounded-md">
                              {u.role} (You)
                            </span>
                          ) : (
                            <select
                              aria-label={`Role for ${u.displayName}`}
                              value={u.role}
                              onChange={async (e) => {
                                const nextRole = e.target.value as UserRole;
                                setRoleNotice('');
                                try {
                                  await adminAssignUserRole(u, nextRole);
                                  setRoleNotice(`Updated ${u.fullName || u.displayName} to ${nextRole}.`);
                                } catch (err) {
                                  setRoleNotice(err instanceof Error ? err.message : 'Unable to update role.');
                                }
                              }}
                              className="text-xs border border-[#E3E6DF] rounded-md px-2.5 py-1 bg-white capitalize cursor-pointer"
                            >
                              <option value="customer">Customer</option>
                              <option value="farmer">Farmer</option>
                              <option value="admin">Admin</option>
                            </select>
                          )}
                        </td>
                        <td className="py-3 px-4 text-[#56635A] text-xs">{u.location}</td>
                        <td className="py-3 px-4">
                          <div className="flex flex-col items-start gap-1">
                            <span
                              className={`text-[11px] font-semibold capitalize px-2 py-0.5 rounded-full ${
                                effectiveStatus === 'active'
                                  ? 'bg-[#EAF2EC] text-[#1E5631]'
                                  : effectiveStatus === 'pending'
                                  ? 'bg-[#FEF6E6] text-[#9A5B0B]'
                                  : 'bg-[#FEF3F2] text-[#B42318]'
                              }`}
                            >
                              {effectiveStatus}
                            </span>
                            {typeof u.emailVerified === 'boolean' && (
                              <span className="text-[10px] text-[#6A766E]">
                                {u.emailVerified ? 'Email verified' : 'Email unverified'}
                              </span>
                            )}
                          </div>
                        </td>
                        <td className="py-3 px-4 text-right">
                          {u.uid !== currentUserId && (
                            <div className="inline-flex items-center gap-1.5">
                              {effectiveStatus !== 'active' && (
                                <button
                                  type="button"
                                  onClick={async () => {
                                    setRoleNotice('');
                                    try {
                                      await adminSetUserAccountStatus(u, 'active');
                                      setRoleNotice(`Activated ${u.fullName || u.displayName}.`);
                                    } catch (err) {
                                      setRoleNotice(err instanceof Error ? err.message : 'Unable to activate user.');
                                    }
                                  }}
                                  className="px-2.5 py-1 text-xs font-medium bg-[#1E5631] text-white rounded-md hover:bg-[#164225] cursor-pointer"
                                >
                                  {effectiveStatus === 'pending' ? 'Verify' : 'Activate'}
                                </button>
                              )}
                              {effectiveStatus !== 'deactivated' && (
                                <button
                                  type="button"
                                  onClick={async () => {
                                    setRoleNotice('');
                                    try {
                                      await adminSetUserAccountStatus(u, 'deactivated');
                                      setRoleNotice(`Deactivated ${u.fullName || u.displayName}.`);
                                    } catch (err) {
                                      setRoleNotice(err instanceof Error ? err.message : 'Unable to deactivate user.');
                                    }
                                  }}
                                  className="px-2.5 py-1 text-xs font-medium border border-[#FECDCA] text-[#B42318] rounded-md hover:bg-[#FEF3F2] cursor-pointer"
                                >
                                  Deactivate
                                </button>
                              )}
                            </div>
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
      )}

      {activeSection === 'farmers' && (
        <div className="bg-white border border-[#E3E6DF] rounded-xl overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-[#E3E6DF] text-xs text-[#56635A] text-left">
                <th className="py-3 px-4 font-medium">Farm</th>
                <th className="py-3 px-4 font-medium">District</th>
                <th className="py-3 px-4 font-medium">Specialty</th>
                <th className="py-3 px-4 font-medium">Status</th>
                <th className="py-3 px-4 font-medium text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E3E6DF]">
              {farmers.length === 0 ? (
                <tr>
                  <td colSpan={5} className="py-8 text-center text-[#56635A]">No farmer applications yet.</td>
                </tr>
              ) : (
                farmers.map((f) => (
                  <tr key={f.id} className="hover:bg-[#F8F8F5]">
                    <td className="py-3 px-4">
                      <p className="font-medium text-[#18221B]">{f.farmName}</p>
                      <p className="text-xs text-[#56635A]">{f.farmerName} · {f.acres} acres</p>
                    </td>
                    <td className="py-3 px-4 text-[#56635A]">{f.district}</td>
                    <td className="py-3 px-4 text-[#56635A]">{f.specialty}</td>
                    <td className="py-3 px-4 text-xs capitalize text-[#56635A]">{f.status}</td>
                    <td className="py-3 px-4 text-right space-x-2 whitespace-nowrap">
                      {f.status !== 'approved' && (
                        <button
                          onClick={() => void adminApproveFarmer(f, 'approved')}
                          className="px-3 py-1 text-xs font-medium bg-[#1E5631] text-white rounded-md cursor-pointer"
                        >
                          Approve
                        </button>
                      )}
                      {f.status !== 'rejected' && (
                        <button
                          onClick={() => void adminApproveFarmer(f, 'rejected')}
                          className="px-3 py-1 text-xs font-medium border border-[#E3E6DF] text-[#B42318] rounded-md cursor-pointer"
                        >
                          Reject
                        </button>
                      )}
                      <button
                        onClick={() => {
                          const gross = orders
                            .filter((o) => o.farmerId === f.id && o.status !== 'cancelled')
                            .reduce((s, o) => s + o.subtotal, 0);
                          const comm = orders
                            .filter((o) => o.farmerId === f.id && o.status !== 'cancelled')
                            .reduce((s, o) => s + o.commissionAmount, 0);
                          void adminCreatePayout({ farmer: f, grossAmount: gross, commission: comm });
                        }}
                        className="px-3 py-1 text-xs font-medium border border-[#E3E6DF] rounded-md hover:bg-[#F1F3EE] cursor-pointer"
                      >
                        Settle payout
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      )}

      {activeSection === 'customers' && (
        <div className="bg-white border border-[#E3E6DF] rounded-xl overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-[#E3E6DF] text-xs text-[#56635A] text-left">
                <th className="py-3 px-4 font-medium">Customer</th>
                <th className="py-3 px-4 font-medium">Region</th>
                <th className="py-3 px-4 font-medium text-right">Orders</th>
                <th className="py-3 px-4 font-medium text-right">Total Spent</th>
                <th className="py-3 px-4 font-medium text-right">Account</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E3E6DF]">
              {customerSummaries.length === 0 ? (
                <tr>
                  <td colSpan={5} className="py-8 text-center text-[#56635A]">No customer accounts registered yet.</td>
                </tr>
              ) : (
                customerSummaries.map((c) => (
                  <tr key={c.uid} className="hover:bg-[#F8F8F5]">
                    <td className="py-3 px-4 font-medium text-[#18221B]">{c.displayName}</td>
                    <td className="py-3 px-4 text-[#56635A]">{c.location}</td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums">{c.orderCount}</td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums">₹{Math.round(c.spent).toLocaleString('en-IN')}</td>
                    <td className="py-3 px-4 text-right">
                      <button
                        onClick={() => void adminToggleUserBlocked(c)}
                        className="px-3 py-1 text-xs font-medium border border-[#E3E6DF] rounded-md cursor-pointer"
                      >
                        {c.blocked ? 'Unblock' : 'Block'}
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      )}

      {(activeSection === 'products' || activeSection === 'farmer-approval') && (
        <div className="space-y-5">
          <div className="rounded-xl bg-[#EAF2EC] border border-[#C6DBC9] px-4 py-3 text-xs text-[#1E5631] flex flex-wrap items-center justify-between gap-3">
            <span>
              <strong>Direct publishing active:</strong> Farmers publish directly to the Customer Marketplace without approval. Admins can deactivate or remove inappropriate or invalid listings while preserving farmer pricing.
            </span>
            {legacyProductCount > 0 && (
              <button
                type="button"
                disabled={migratingLegacy}
                onClick={() => void handleActivateLegacy()}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium bg-[#1E5631] text-white rounded-md hover:bg-[#164225] disabled:opacity-60 cursor-pointer whitespace-nowrap"
              >
                <CheckCircle2 className="w-3.5 h-3.5" />
                {migratingLegacy ? 'Activating...' : `Activate Legacy Products (${legacyProductCount})`}
              </button>
            )}
          </div>

          {/* Status filter tabs + Search + Legacy audit history toggle */}
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
            <div className="inline-flex flex-wrap p-1 bg-[#F1F3EE] rounded-lg gap-1 text-xs font-medium">
              {([
                { id: 'ALL', label: `All (${productCounts.all})` },
                { id: 'ACTIVE', label: `Active (${productCounts.active})` },
                { id: 'INACTIVE', label: `Inactive (${productCounts.inactive})` },
                { id: 'OUT_OF_STOCK', label: `Out of Stock (${productCounts.outOfStock})` },
              ] as const).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setStatusFilter(tab.id)}
                  className={`px-3 py-1.5 rounded-md cursor-pointer whitespace-nowrap transition-colors ${
                    statusFilter === tab.id
                      ? 'bg-white text-[#18221B] shadow-sm'
                      : 'text-[#56635A] hover:text-[#18221B]'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <input
                type="text"
                value={prodQuery}
                onChange={(e) => setProdQuery(e.target.value)}
                placeholder="Search title, farmer, farm, category..."
                className="w-full sm:w-64 px-3.5 py-2 text-sm bg-white border border-[#E3E6DF] rounded-lg"
              />
              <button
                type="button"
                onClick={() => {
                  const next = !showHistoryPanel;
                  setShowHistoryPanel(next);
                  if (next) void loadAllHistory();
                }}
                className={`inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium rounded-lg border cursor-pointer whitespace-nowrap ${
                  showHistoryPanel
                    ? 'bg-[#18221B] text-white border-[#18221B]'
                    : 'bg-white text-[#18221B] border-[#E3E6DF] hover:bg-[#F1F3EE]'
                }`}
              >
                <History className="w-3.5 h-3.5" />
                {showHistoryPanel ? 'Hide log' : 'Past audit log'}
              </button>
            </div>
          </div>

          {actionMsg && (
            <p className="text-xs text-[#1E5631] bg-[#EAF2EC] border border-[#C6DBC9] rounded-lg px-4 py-2">
              {actionMsg}
            </p>
          )}
          {reviewError && !deleteTarget && (
            <p className="text-xs text-[#B42318] bg-[#FEF3F2] border border-[#FECDCA] rounded-lg px-4 py-2">
              {reviewError}
            </p>
          )}

          {showHistoryPanel && (
            <div className="bg-white border border-[#E3E6DF] rounded-xl overflow-hidden">
              <div className="px-5 py-3.5 border-b border-[#E3E6DF] flex items-center justify-between">
                <h3 className="text-sm font-semibold text-[#18221B]">Platform Approval Audit Log</h3>
                <span className="text-xs text-[#56635A] font-mono tabular-nums">{approvalHistory.length} events</span>
              </div>
              {loadingHistory ? (
                <p className="p-6 text-xs text-[#56635A] text-center">Loading approval history...</p>
              ) : approvalHistory.length === 0 ? (
                <p className="p-6 text-xs text-[#56635A] text-center">No approval history events logged yet.</p>
              ) : (
                <div className="divide-y divide-[#E3E6DF] max-h-64 overflow-y-auto">
                  {approvalHistory.map((ev) => (
                    <div key={ev.id} className="px-5 py-3 flex flex-wrap items-start justify-between gap-2 text-xs">
                      <div className="space-y-0.5 min-w-0">
                        <p className="font-medium text-[#18221B]">
                          {ev.productTitle}{' '}
                          <span className="font-normal text-[#56635A] capitalize">· {ev.action.replace(/_/g, ' ')}</span>
                        </p>
                        <p className="text-[#56635A]">{ev.reason}</p>
                      </div>
                      <span className="font-mono text-[11px] text-[#6A766E] whitespace-nowrap">
                        {formatTimestamp(ev.timestamp)}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          <div className="bg-white border border-[#E3E6DF] rounded-xl overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-[#E3E6DF] text-xs text-[#56635A] text-left">
                  <th className="py-3 px-4 font-medium">Product</th>
                  <th className="py-3 px-4 font-medium">Farmer / Farm</th>
                  <th className="py-3 px-4 font-medium text-right">Price</th>
                  <th className="py-3 px-4 font-medium text-right">Stock</th>
                  <th className="py-3 px-4 font-medium">Status</th>
                  <th className="py-3 px-4 font-medium text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E3E6DF]">
                {filteredProducts.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="py-10 text-center text-[#56635A]">
                      No products match this filter.
                    </td>
                  </tr>
                ) : (
                  filteredProducts.map((p) => {
                    const key = productStatusKey(p);
                    const galleryCount = p.images?.length || (p.imageUrl ? 1 : 0);
                    const badge =
                      key === 'ACTIVE'
                        ? { label: 'Active', cls: 'bg-[#EAF2EC] text-[#1E5631] border-[#C6DBC9]' }
                        : key === 'OUT_OF_STOCK'
                        ? { label: 'Out of Stock', cls: 'bg-[#FEF6E6] text-[#9A5B06] border-[#F5D693]' }
                        : { label: 'Inactive', cls: 'bg-[#FEF3F2] text-[#B42318] border-[#FECDCA]' };
                    return (
                      <tr key={p.id} className="hover:bg-[#F8F8F5]">
                        <td className="py-3 px-4">
                          <div className="flex items-center gap-3">
                            <button
                              type="button"
                              onClick={() => openProductPreview(p)}
                              className="w-11 h-11 rounded-lg overflow-hidden bg-[#F1F3EE] shrink-0 cursor-pointer border border-[#E3E6DF]"
                            >
                              <SmartImage
                                src={p.imageUrl || p.images?.[0] || ''}
                                alt={p.title}
                                fallbackLabel={p.title}
                                productTitle={p.title}
                                category={p.categorySlug}
                                subcategory={p.subcategory}
                                fit="cover"
                              />
                            </button>
                            <div className="min-w-0">
                              <button
                                type="button"
                                onClick={() => openProductPreview(p)}
                                className="font-medium text-[#18221B] hover:text-[#1E5631] truncate block text-left cursor-pointer"
                              >
                                {p.title}
                              </button>
                              <p className="text-[11px] text-[#56635A] capitalize">
                                {p.categorySlug}{p.subcategory ? ` · ${p.subcategory}` : ''} · {galleryCount} photo{galleryCount === 1 ? '' : 's'}
                              </p>
                            </div>
                          </div>
                        </td>
                        <td className="py-3 px-4">
                          <p className="text-[#18221B] font-medium">{p.farmName}</p>
                          <p className="text-xs text-[#56635A]">{p.farmerName} · {p.location}</p>
                        </td>
                        <td className="py-3 px-4 text-right font-mono tabular-nums">₹{p.pricePerUnit}/{p.unit}</td>
                        <td className="py-3 px-4 text-right font-mono tabular-nums">{p.stockQty}</td>
                        <td className="py-3 px-4">
                          <div className="space-y-1">
                            <span className={`inline-flex items-center px-2 py-0.5 text-[11px] font-medium border rounded-md ${badge.cls}`}>
                              {badge.label}
                            </span>
                            {key === 'INACTIVE' && p.rejectionReason && (
                              <p className="text-[11px] text-[#B42318] max-w-[180px] truncate" title={p.rejectionReason}>
                                {p.rejectionReason}
                              </p>
                            )}
                          </div>
                        </td>
                        <td className="py-3 px-4 text-right space-x-1.5 whitespace-nowrap">
                          <button
                            type="button"
                            onClick={() => openProductPreview(p)}
                            className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium border border-[#E3E6DF] rounded-md hover:bg-[#F1F3EE] cursor-pointer"
                          >
                            <Eye className="w-3 h-3" /> Preview
                          </button>
                          {key === 'INACTIVE' ? (
                            <button
                              type="button"
                              disabled={reviewBusy}
                              onClick={() => void handleToggleProductActive(p, true)}
                              className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium bg-[#1E5631] text-white rounded-md hover:bg-[#164225] disabled:opacity-50 cursor-pointer"
                            >
                              <Power className="w-3 h-3" /> Reactivate
                            </button>
                          ) : (
                            <button
                              type="button"
                              disabled={reviewBusy}
                              onClick={() => void handleToggleProductActive(p, false)}
                              className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium border border-[#E3E6DF] text-[#56635A] bg-white rounded-md hover:bg-[#FEF6E6] hover:text-[#9A5B06] hover:border-[#F5D693] disabled:opacity-50 cursor-pointer"
                            >
                              <Power className="w-3 h-3" /> Deactivate
                            </button>
                          )}
                          <button
                            type="button"
                            disabled={reviewBusy}
                            onClick={() => {
                              setDeleteTarget(p);
                              setReviewError('');
                            }}
                            className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium border border-[#FECDCA] text-[#B42318] bg-[#FEF3F2] rounded-md hover:bg-[#FEE4E2] disabled:opacity-50 cursor-pointer"
                          >
                            <Trash2 className="w-3 h-3" /> Remove
                          </button>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>

          {/* Product Preview & Management Modal */}
          {previewProduct && (
            <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4" role="dialog" aria-modal="true">
              <div className="bg-white border border-[#E3E6DF] rounded-2xl max-w-3xl w-full max-h-[90vh] overflow-y-auto">
                <div className="sticky top-0 z-10 bg-white border-b border-[#E3E6DF] px-6 py-4 flex items-center justify-between gap-4">
                  <div className="flex items-center gap-2.5">
                    {(() => {
                      const k = productStatusKey(previewProduct);
                      return (
                        <span className={`inline-flex items-center px-2 py-0.5 text-[11px] font-medium border rounded-md ${
                          k === 'ACTIVE'
                            ? 'bg-[#EAF2EC] text-[#1E5631] border-[#C6DBC9]'
                            : k === 'OUT_OF_STOCK'
                            ? 'bg-[#FEF6E6] text-[#9A5B06] border-[#F5D693]'
                            : 'bg-[#FEF3F2] text-[#B42318] border-[#FECDCA]'
                        }`}>
                          {k === 'ACTIVE' ? 'Active' : k === 'OUT_OF_STOCK' ? 'Out of Stock' : 'Inactive'}
                        </span>
                      );
                    })()}
                    <span className="text-xs text-[#56635A] capitalize">{previewProduct.categorySlug}</span>
                  </div>
                  <button
                    type="button"
                    onClick={() => setPreviewProduct(null)}
                    aria-label="Close product preview"
                    className="p-1.5 rounded-lg text-[#56635A] hover:bg-[#F1F3EE] cursor-pointer"
                  >
                    <X className="w-5 h-5" />
                  </button>
                </div>

                <div className="p-6 space-y-6">
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                    <div className="space-y-3">
                      {(() => {
                        const imgs = previewProduct.images?.length
                          ? previewProduct.images
                          : [previewProduct.imageUrl];
                        const activeImg = imgs[previewImageIdx] || imgs[0];
                        return (
                          <>
                            <div className="aspect-[4/3] rounded-xl overflow-hidden bg-[#F1F3EE] border border-[#E3E6DF]">
                              <SmartImage
                                src={activeImg}
                                alt={previewProduct.title}
                                productTitle={previewProduct.title}
                                category={previewProduct.categorySlug}
                                subcategory={previewProduct.subcategory}
                                className="w-full h-full object-cover"
                              />
                            </div>
                            {imgs.length > 1 && (
                              <div className="flex gap-2 overflow-x-auto pb-1">
                                {imgs.map((url, idx) => (
                                  <button
                                    key={`${url}-${idx}`}
                                    type="button"
                                    onClick={() => setPreviewImageIdx(idx)}
                                    className={`w-14 h-14 rounded-lg overflow-hidden shrink-0 border-2 cursor-pointer ${
                                      idx === previewImageIdx ? 'border-[#1E5631]' : 'border-transparent opacity-70 hover:opacity-100'
                                    }`}
                                  >
                                    <SmartImage
                                      src={url}
                                      alt=""
                                      productTitle={previewProduct.title}
                                      category={previewProduct.categorySlug}
                                      subcategory={previewProduct.subcategory}
                                      className="w-full h-full object-cover"
                                    />
                                  </button>
                                ))}
                              </div>
                            )}
                          </>
                        );
                      })()}
                    </div>

                    <div className="space-y-4">
                      <div>
                        <p className="text-xs text-[#1E5631] font-medium">
                          {previewProduct.farmName} · {previewProduct.farmerName} ({previewProduct.location})
                        </p>
                        <h3 className="font-display text-2xl font-semibold text-[#18221B] mt-0.5">
                          {previewProduct.title}
                        </h3>
                      </div>

                      <div className="grid grid-cols-2 gap-3 text-xs bg-[#F8F8F5] border border-[#E3E6DF] rounded-xl p-3.5">
                        <div>
                          <p className="text-[#56635A]">Farmer-set price</p>
                          <p className="font-mono font-semibold text-[#18221B] text-sm">
                            ₹{previewProduct.pricePerUnit} / {previewProduct.unit}
                          </p>
                        </div>
                        <div>
                          <p className="text-[#56635A]">Available stock</p>
                          <p className="font-mono font-semibold text-[#18221B] text-sm">
                            {previewProduct.stockQty} {previewProduct.stockUnit || previewProduct.unit}
                          </p>
                        </div>
                        <div>
                          <p className="text-[#56635A]">Category / Crop</p>
                          <p className="font-medium text-[#18221B] capitalize">
                            {previewProduct.categorySlug}{previewProduct.subcategory ? ` · ${previewProduct.subcategory}` : ''}
                          </p>
                        </div>
                        <div>
                          <p className="text-[#56635A]">Quality & Farming</p>
                          <p className="font-medium text-[#18221B] capitalize">
                            {previewProduct.quality || 'Farm Fresh'} · {previewProduct.farmingType || (previewProduct.organic ? 'organic' : 'conventional')}
                          </p>
                        </div>
                        <div>
                          <p className="text-[#56635A]">Harvest date</p>
                          <p className="font-medium text-[#18221B]">{previewProduct.harvestDate}</p>
                        </div>
                        <div>
                          <p className="text-[#56635A]">{previewProduct.expiryDate ? 'Best before' : 'Delivery'}</p>
                          <p className="font-medium text-[#18221B]">
                            {previewProduct.expiryDate || (previewProduct.deliveryAvailable === false ? 'Farm pickup' : 'Delivery available')}
                          </p>
                        </div>
                      </div>

                      <p className="text-sm text-[#56635A] leading-relaxed">{previewProduct.description}</p>

                      {previewProduct.revisionRequest && (
                        <div className="text-xs text-[#7D4B06] bg-[#FEF6E6] border border-[#F5D693] rounded-lg px-3.5 py-2.5">
                          <strong>Active revision request:</strong> {previewProduct.revisionRequest}
                        </div>
                      )}
                      {previewProduct.rejectionReason && (
                        <div className="text-xs text-[#B42318] bg-[#FEF3F2] border border-[#FECDCA] rounded-lg px-3.5 py-2.5">
                          <strong>Previous rejection reason:</strong> {previewProduct.rejectionReason}
                        </div>
                      )}

                      <div className="flex flex-wrap gap-2 pt-2">
                        {productStatusKey(previewProduct) === 'INACTIVE' ? (
                          <button
                            type="button"
                            disabled={reviewBusy}
                            onClick={() => void handleToggleProductActive(previewProduct, true)}
                            className="flex-1 py-2.5 px-4 bg-[#1E5631] text-white text-xs font-medium rounded-lg hover:bg-[#164225] disabled:opacity-50 cursor-pointer"
                          >
                            Reactivate Listing
                          </button>
                        ) : (
                          <button
                            type="button"
                            disabled={reviewBusy}
                            onClick={() => void handleToggleProductActive(previewProduct, false)}
                            className="flex-1 py-2.5 px-4 bg-[#FEF6E6] border border-[#F5D693] text-[#7D4B06] text-xs font-medium rounded-lg hover:bg-[#FDECC8] disabled:opacity-50 cursor-pointer"
                          >
                            Deactivate Listing
                          </button>
                        )}
                        <button
                          type="button"
                          disabled={reviewBusy}
                          onClick={() => {
                            setDeleteTarget(previewProduct);
                            setReviewError('');
                          }}
                          className="flex-1 py-2.5 px-4 bg-[#FEF3F2] border border-[#FECDCA] text-[#B42318] text-xs font-medium rounded-lg hover:bg-[#FEE4E2] disabled:opacity-50 cursor-pointer"
                        >
                          Remove Product
                        </button>
                      </div>
                    </div>
                  </div>

                  {/* Past Audit History (read-only legacy events) */}
                  {productHistory.length > 0 && (
                    <div className="border-t border-[#E3E6DF] pt-4 space-y-2.5">
                      <h4 className="text-xs font-semibold text-[#18221B] uppercase tracking-wider">
                        Past Audit Events
                      </h4>
                      <div className="space-y-2">
                        {productHistory.map((ev) => (
                          <div key={ev.id} className="text-xs bg-[#F8F8F5] border border-[#E3E6DF] rounded-lg px-3.5 py-2 flex flex-wrap items-center justify-between gap-2">
                            <span>
                              <strong className="capitalize">{ev.action.replace(/_/g, ' ')}</strong> — {ev.reason}
                            </span>
                            <span className="font-mono text-[11px] text-[#6A766E]">{formatTimestamp(ev.timestamp)}</span>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              </div>
            </div>
          )}

          {/* Confirm Remove Product Modal */}
          {deleteTarget && (
            <div className="fixed inset-0 z-[60] bg-black/55 flex items-center justify-center p-4" role="dialog" aria-modal="true">
              <div className="bg-white border border-[#E3E6DF] rounded-2xl max-w-md w-full p-6 space-y-4 shadow-xl">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <h3 className="font-display text-xl font-semibold text-[#18221B]">Remove Product</h3>
                    <p className="text-xs text-[#56635A] mt-0.5">{deleteTarget.title}</p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setDeleteTarget(null)}
                    className="p-1 rounded text-[#56635A] hover:bg-[#F1F3EE] cursor-pointer"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>

                <p className="text-xs text-[#56635A] leading-relaxed">
                  Are you sure you want to permanently remove this listing from <strong>{deleteTarget.farmName}</strong>? To temporarily hide it instead, cancel and use <strong>Deactivate</strong>.
                </p>

                {reviewError && <p className="text-xs text-[#B42318]">{reviewError}</p>}

                <div className="flex justify-end gap-2 pt-1">
                  <button
                    type="button"
                    onClick={() => setDeleteTarget(null)}
                    className="px-4 py-2 text-xs font-medium border border-[#E3E6DF] rounded-lg cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    disabled={reviewBusy}
                    onClick={() => void handleConfirmDeleteProduct()}
                    className="px-4 py-2 text-xs font-medium bg-[#B42318] text-white rounded-lg hover:bg-[#912018] disabled:opacity-60 cursor-pointer"
                  >
                    {reviewBusy ? 'Removing...' : 'Remove permanently'}
                  </button>
                </div>
              </div>
            </div>
          )}
        </div>
      )}

      {activeSection === 'categories' && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 items-start">
          <div className="lg:col-span-2 bg-white border border-[#E3E6DF] rounded-xl overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-[#E3E6DF] text-xs text-[#56635A] text-left">
                  <th className="py-3 px-4 font-medium">Category</th>
                  <th className="py-3 px-4 font-medium">Slug</th>
                  <th className="py-3 px-4 font-medium text-right">Products</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E3E6DF]">
                {categories.map((cat) => (
                  <tr key={cat.slug} className="hover:bg-[#F8F8F5]">
                    <td className="py-3 px-4">
                      <p className="font-medium text-[#18221B]">{cat.name}</p>
                      <p className="text-xs text-[#56635A]">{cat.description}</p>
                    </td>
                    <td className="py-3 px-4 font-mono text-xs text-[#56635A]">{cat.slug}</td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums">
                      {products.filter((p) => p.categorySlug === cat.slug).length}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <form
            onSubmit={async (e) => {
              e.preventDefault();
              if (!catSlug || !catName) return;
              await adminSaveCategory({
                slug: catSlug,
                name: catName,
                description: catDesc || `Fresh agricultural ${catName.toLowerCase()} direct from verified growers.`,
              });
              setCatMsg(`Category "${catName}" saved.`);
              setCatSlug('');
              setCatName('');
              setCatDesc('');
            }}
            className="bg-white border border-[#E3E6DF] rounded-xl p-6 space-y-3"
          >
            <h3 className="text-sm font-semibold text-[#18221B]">Add or Update Category</h3>
            <input
              required
              value={catSlug}
              onChange={(e) => setCatSlug(e.target.value)}
              placeholder="slug (e.g. millets)"
              className="w-full px-3 py-2 text-sm border border-[#E3E6DF] rounded-lg font-mono"
            />
            <input
              required
              value={catName}
              onChange={(e) => setCatName(e.target.value)}
              placeholder="Display name"
              className="w-full px-3 py-2 text-sm border border-[#E3E6DF] rounded-lg"
            />
            <textarea
              rows={2}
              value={catDesc}
              onChange={(e) => setCatDesc(e.target.value)}
              placeholder="Short aisle description"
              className="w-full px-3 py-2 text-sm border border-[#E3E6DF] rounded-lg resize-none"
            />
            {catMsg && <p className="text-xs text-[#1E5631]">{catMsg}</p>}
            <button
              type="submit"
              className="w-full px-4 py-2 bg-[#1E5631] text-white text-xs font-medium rounded-lg hover:bg-[#164225] cursor-pointer"
            >
              Save category
            </button>
          </form>
        </div>
      )}

      {activeSection === 'orders' && (
        <div className="bg-white border border-[#E3E6DF] rounded-xl overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-[#E3E6DF] text-xs text-[#56635A] text-left">
                <th className="py-3 px-4 font-medium">Order</th>
                <th className="py-3 px-4 font-medium">Customer</th>
                <th className="py-3 px-4 font-medium">Farm</th>
                <th className="py-3 px-4 font-medium text-right">Total</th>
                <th className="py-3 px-4 font-medium">Payment</th>
                <th className="py-3 px-4 font-medium">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E3E6DF]">
              {orders.length === 0 ? (
                <tr>
                  <td colSpan={6} className="py-8 text-center text-[#56635A]">No orders placed yet.</td>
                </tr>
              ) : (
                orders.map((o) => (
                  <tr key={o.id} className="hover:bg-[#F8F8F5]">
                    <td className="py-3 px-4 font-mono text-xs">{o.orderNumber}</td>
                    <td className="py-3 px-4 text-[#18221B]">{o.customerName}</td>
                    <td className="py-3 px-4 text-[#56635A]">{o.farmName}</td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums">₹{o.totalAmount.toLocaleString('en-IN')}</td>
                    <td className="py-3 px-4 text-xs capitalize text-[#56635A]">{o.paymentStatus}</td>
                    <td className="py-3 px-4">
                      <select
                        value={o.status}
                        onChange={(e) =>
                          void updateOrderStatus({
                            order: o,
                            status: e.target.value as OrderStatus,
                            paymentStatus:
                              e.target.value === 'cancelled' && o.paymentStatus === 'paid'
                                ? 'refunded'
                                : o.paymentStatus,
                          })
                        }
                        className="text-xs border border-[#E3E6DF] rounded-md px-2.5 py-1 bg-white"
                      >
                        {ORDER_STAGES.map((s) => (
                          <option key={s.key} value={s.key}>
                            {s.label}
                          </option>
                        ))}
                        <option value="cancelled">Cancelled / Refunded</option>
                      </select>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      )}

      {activeSection === 'payments' && (
        <div className="space-y-6">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div className="bg-white border border-[#E3E6DF] rounded-xl p-5 space-y-1">
              <p className="text-xs text-[#56635A]">Collected revenue</p>
              <p className="font-mono text-2xl font-semibold text-[#18221B] tabular-nums">
                ₹{Math.round(stats.revenue).toLocaleString('en-IN')}
              </p>
            </div>
            <div className="bg-white border border-[#E3E6DF] rounded-xl p-5 space-y-1">
              <p className="text-xs text-[#56635A]">Platform commission</p>
              <p className="font-mono text-2xl font-semibold text-[#1E5631] tabular-nums">
                ₹{Math.round(stats.commission).toLocaleString('en-IN')}
              </p>
            </div>
            <div className="bg-white border border-[#E3E6DF] rounded-xl p-5 space-y-1">
              <p className="text-xs text-[#56635A]">Refunded amount</p>
              <p className="font-mono text-2xl font-semibold text-[#B42318] tabular-nums">
                ₹{Math.round(stats.refunded).toLocaleString('en-IN')}
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <div className="bg-white border border-[#E3E6DF] rounded-xl overflow-x-auto">
              <div className="px-5 py-4 border-b border-[#E3E6DF]">
                <h3 className="text-sm font-semibold text-[#18221B]">Recent Transactions</h3>
              </div>
              <table className="w-full text-xs">
                <thead>
                  <tr className="border-b border-[#E3E6DF] text-[#56635A] text-left">
                    <th className="py-2.5 px-4 font-medium">Order</th>
                    <th className="py-2.5 px-4 font-medium">Method</th>
                    <th className="py-2.5 px-4 font-medium">Status</th>
                    <th className="py-2.5 px-4 font-medium text-right">Amount</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E3E6DF]">
                  {orders.slice(0, 12).map((o) => (
                    <tr key={o.id}>
                      <td className="py-2.5 px-4 font-mono">{o.orderNumber}</td>
                      <td className="py-2.5 px-4 uppercase text-[#56635A]">{o.paymentMethod}</td>
                      <td className="py-2.5 px-4 capitalize">{o.paymentStatus}</td>
                      <td className="py-2.5 px-4 text-right font-mono tabular-nums">₹{o.totalAmount.toLocaleString('en-IN')}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <div className="bg-white border border-[#E3E6DF] rounded-xl overflow-x-auto">
              <div className="px-5 py-4 border-b border-[#E3E6DF]">
                <h3 className="text-sm font-semibold text-[#18221B]">Farmer Payout Settlements</h3>
              </div>
              <table className="w-full text-xs">
                <thead>
                  <tr className="border-b border-[#E3E6DF] text-[#56635A] text-left">
                    <th className="py-2.5 px-4 font-medium">Reference</th>
                    <th className="py-2.5 px-4 font-medium">Farm</th>
                    <th className="py-2.5 px-4 font-medium text-right">Net Paid</th>
                    <th className="py-2.5 px-4 font-medium">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E3E6DF]">
                  {payouts.length === 0 ? (
                    <tr>
                      <td colSpan={4} className="py-6 text-center text-[#56635A]">No payouts settled yet.</td>
                    </tr>
                  ) : (
                    payouts.map((p) => (
                      <tr key={p.id}>
                        <td className="py-2.5 px-4 font-mono">{p.reference}</td>
                        <td className="py-2.5 px-4 text-[#18221B]">{p.farmName}</td>
                        <td className="py-2.5 px-4 text-right font-mono tabular-nums">₹{p.netAmount.toLocaleString('en-IN')}</td>
                        <td className="py-2.5 px-4 capitalize text-[#1E5631]">{p.status}</td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {activeSection === 'feedback' && (
        <div className="bg-white border border-[#E3E6DF] rounded-xl divide-y divide-[#E3E6DF]">
          {loadingReviews ? (
            <p className="p-8 text-sm text-[#56635A] text-center">Loading customer feedback...</p>
          ) : reviews.length === 0 ? (
            <p className="p-8 text-sm text-[#56635A] text-center">No customer product reviews submitted yet.</p>
          ) : (
            reviews.map((rev) => (
              <div key={rev.id} className="p-5 flex flex-col sm:flex-row sm:items-start justify-between gap-3">
                <div className="space-y-1">
                  <p className="text-xs text-[#56635A]">
                    <span className="font-semibold text-[#18221B]">{rev.customerName}</span>
                    <span aria-hidden="true"> · </span>
                    <span>{productTitleById.get(rev.productId) || rev.productId}</span>
                  </p>
                  <p className="text-sm text-[#18221B] leading-relaxed">{rev.comment}</p>
                </div>
                <span className="inline-flex items-center gap-1 font-mono text-xs font-semibold text-[#B4690E] shrink-0">
                  <Star className="w-3.5 h-3.5 fill-current" /> {rev.rating}/5
                </span>
              </div>
            ))
          )}
        </div>
      )}

      {activeSection === 'reports' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <div className="bg-white border border-[#E3E6DF] rounded-xl p-6 space-y-4">
            <h3 className="text-sm font-semibold text-[#18221B]">Orders by Fulfillment Stage</h3>
            <div className="h-[260px]">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={orderStatusChart}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#E3E6DF" vertical={false} />
                  <XAxis dataKey="name" tick={{ fontSize: 11, fill: '#56635A' }} />
                  <YAxis allowDecimals={false} tick={{ fontSize: 11, fill: '#56635A' }} />
                  <Tooltip />
                  <Bar dataKey="orders" fill="#1E5631" radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>

          <div className="bg-white border border-[#E3E6DF] rounded-xl p-6 space-y-4">
            <h3 className="text-sm font-semibold text-[#18221B]">Category Volume Summary</h3>
            <div className="divide-y divide-[#E3E6DF] text-sm">
              {categoryRevenueChart.map((row) => (
                <div key={row.name} className="py-2.5 flex items-center justify-between">
                  <span className="text-[#18221B]">{row.name} ({row.count} listings)</span>
                  <span className="font-mono tabular-nums text-[#56635A]">
                    ₹{Math.round(row.sales).toLocaleString('en-IN')}
                  </span>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {activeSection === 'settings' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              await adminSaveSettings({
                commissionPercent,
                deliveryFee,
                freeDeliveryThreshold: freeThreshold,
                supportEmail,
                taxPercent,
                localDeliveryFee,
                nearbyDistrictFee,
                otherDistrictFee,
                longDistanceFee,
                weightChargePerKg,
                localEtaDays,
                nearbyEtaDays,
                otherEtaDays,
                longDistanceEtaDays,
                deliveryUnavailablePrefixes: unavailablePrefixes,
              });
              setSettingsMsg('Platform & delivery zone settings saved.');
            }}
            className="bg-white border border-[#E3E6DF] rounded-xl p-6 space-y-4"
          >
            <h3 className="text-sm font-semibold text-[#18221B]">Commission, Tax &amp; Delivery Zone Rates</h3>
            <div className="grid grid-cols-2 gap-3">
              <label className="space-y-1 text-xs font-medium text-[#18221B]">
                <span>Commission (%)</span>
                <input
                  type="number"
                  min={0}
                  max={40}
                  value={commissionPercent}
                  onChange={(e) => setCommissionPercent(Number(e.target.value))}
                  className="w-full px-3 py-2 text-sm border border-[#E3E6DF] rounded-lg font-mono"
                />
              </label>
              <label className="space-y-1 text-xs font-medium text-[#18221B]">
                <span>Applicable Tax / GST (%)</span>
                <input
                  type="number"
                  min={0}
                  max={28}
                  step="0.5"
                  value={taxPercent}
                  onChange={(e) => setTaxPercent(Number(e.target.value))}
                  className="w-full px-3 py-2 text-sm border border-[#E3E6DF] rounded-lg font-mono"
                />
              </label>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <label className="space-y-1 text-xs font-medium text-[#18221B]">
                <span>Local Delivery Fee (₹)</span>
                <input
                  type="number"
                  min={0}
                  value={localDeliveryFee}
                  onChange={(e) => setLocalDeliveryFee(Number(e.target.value))}
                  className="w-full px-3 py-2 text-sm border border-[#E3E6DF] rounded-lg font-mono"
                />
              </label>
              <label className="space-y-1 text-xs font-medium text-[#18221B]">
                <span>Local ETA (days)</span>
                <input
                  type="number"
                  min={1}
                  max={30}
                  value={localEtaDays}
                  onChange={(e) => setLocalEtaDays(Number(e.target.value))}
                  className="w-full px-3 py-2 text-sm border border-[#E3E6DF] rounded-lg font-mono"
                />
              </label>
              <label className="space-y-1 text-xs font-medium text-[#18221B]">
                <span>Nearby District Fee (₹)</span>
                <input
                  type="number"
                  min={0}
                  value={nearbyDistrictFee}
                  onChange={(e) => setNearbyDistrictFee(Number(e.target.value))}
                  className="w-full px-3 py-2 text-sm border border-[#E3E6DF] rounded-lg font-mono"
                />
              </label>
              <label className="space-y-1 text-xs font-medium text-[#18221B]">
                <span>Nearby ETA (days)</span>
                <input
                  type="number"
                  min={1}
                  max={30}
                  value={nearbyEtaDays}
                  onChange={(e) => setNearbyEtaDays(Number(e.target.value))}
                  className="w-full px-3 py-2 text-sm border border-[#E3E6DF] rounded-lg font-mono"
                />
              </label>
              <label className="space-y-1 text-xs font-medium text-[#18221B]">
                <span>Other District Fee (₹)</span>
                <input
                  type="number"
                  min={0}
                  value={otherDistrictFee}
                  onChange={(e) => {
                    const val = Number(e.target.value);
                    setOtherDistrictFee(val);
                    setDeliveryFee(val);
                  }}
                  className="w-full px-3 py-2 text-sm border border-[#E3E6DF] rounded-lg font-mono"
                />
              </label>
              <label className="space-y-1 text-xs font-medium text-[#18221B]">
                <span>Other District ETA (days)</span>
                <input
                  type="number"
                  min={1}
                  max={30}
                  value={otherEtaDays}
                  onChange={(e) => setOtherEtaDays(Number(e.target.value))}
                  className="w-full px-3 py-2 text-sm border border-[#E3E6DF] rounded-lg font-mono"
                />
              </label>
              <label className="space-y-1 text-xs font-medium text-[#18221B]">
                <span>Long-Distance Fee (₹)</span>
                <input
                  type="number"
                  min={0}
                  value={longDistanceFee}
                  onChange={(e) => setLongDistanceFee(Number(e.target.value))}
                  className="w-full px-3 py-2 text-sm border border-[#E3E6DF] rounded-lg font-mono"
                />
              </label>
              <label className="space-y-1 text-xs font-medium text-[#18221B]">
                <span>Long-Distance ETA (days)</span>
                <input
                  type="number"
                  min={1}
                  max={30}
                  value={longDistanceEtaDays}
                  onChange={(e) => setLongDistanceEtaDays(Number(e.target.value))}
                  className="w-full px-3 py-2 text-sm border border-[#E3E6DF] rounded-lg font-mono"
                />
              </label>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <label className="block space-y-1 text-xs font-medium text-[#18221B]">
                <span>Extra Weight Rate (₹/kg above 5 kg)</span>
                <input
                  type="number"
                  min={0}
                  value={weightChargePerKg}
                  onChange={(e) => setWeightChargePerKg(Number(e.target.value))}
                  className="w-full px-3 py-2 text-sm border border-[#E3E6DF] rounded-lg font-mono"
                />
              </label>
              <label className="block space-y-1 text-xs font-medium text-[#18221B]">
                <span>Free Delivery Threshold (₹)</span>
                <input
                  type="number"
                  min={0}
                  value={freeThreshold}
                  onChange={(e) => setFreeThreshold(Number(e.target.value))}
                  className="w-full px-3 py-2 text-sm border border-[#E3E6DF] rounded-lg font-mono"
                />
              </label>
            </div>
            <label className="block space-y-1 text-xs font-medium text-[#18221B]">
              <span>Unavailable PIN Prefixes (comma-separated, optional)</span>
              <input
                type="text"
                value={unavailablePrefixes}
                onChange={(e) => setUnavailablePrefixes(e.target.value)}
                placeholder="e.g., 194, 744"
                className="w-full px-3 py-2 text-sm border border-[#E3E6DF] rounded-lg font-mono"
              />
            </label>
            <label className="block space-y-1 text-xs font-medium text-[#18221B]">
              <span>Support email</span>
              <input
                type="email"
                value={supportEmail}
                onChange={(e) => setSupportEmail(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-[#E3E6DF] rounded-lg"
              />
            </label>
            {settingsMsg && <p className="text-xs text-[#1E5631]">{settingsMsg}</p>}
            <button
              type="submit"
              className="px-4 py-2 bg-[#1E5631] text-white text-xs font-medium rounded-lg hover:bg-[#164225] cursor-pointer"
            >
              Save settings
            </button>
          </form>

          <form
            onSubmit={async (e) => {
              e.preventDefault();
              if (!couponCode) return;
              await adminSaveCoupon({
                code: couponCode,
                discountPercent: couponPct,
                minOrder: couponMin,
                active: true,
                description: `${couponPct}% off orders above ₹${couponMin}`,
              });
              setCouponMsg(`Coupon ${couponCode.toUpperCase()} saved.`);
              setCouponCode('');
            }}
            className="bg-white border border-[#E3E6DF] rounded-xl p-6 space-y-4 h-fit"
          >
            <h3 className="text-sm font-semibold text-[#18221B]">Promotional Coupons ({coupons.length})</h3>
            <div className="divide-y divide-[#E3E6DF] text-xs">
              {coupons.map((c) => (
                <div key={c.code} className="py-2 flex justify-between">
                  <span className="font-mono font-medium text-[#18221B]">{c.code}</span>
                  <span className="text-[#56635A]">{c.discountPercent}% off · min ₹{c.minOrder}</span>
                </div>
              ))}
            </div>
            <div className="grid grid-cols-3 gap-2 pt-2">
              <input
                value={couponCode}
                onChange={(e) => setCouponCode(e.target.value)}
                placeholder="CODE"
                className="px-3 py-2 text-sm border border-[#E3E6DF] rounded-lg uppercase"
              />
              <input
                type="number"
                value={couponPct}
                onChange={(e) => setCouponPct(Number(e.target.value))}
                placeholder="%"
                className="px-3 py-2 text-sm border border-[#E3E6DF] rounded-lg font-mono"
              />
              <input
                type="number"
                value={couponMin}
                onChange={(e) => setCouponMin(Number(e.target.value))}
                placeholder="Min ₹"
                className="px-3 py-2 text-sm border border-[#E3E6DF] rounded-lg font-mono"
              />
            </div>
            {couponMsg && <p className="text-xs text-[#1E5631]">{couponMsg}</p>}
            <button
              type="submit"
              className="px-4 py-2 bg-[#18221B] text-white text-xs font-medium rounded-lg cursor-pointer"
            >
              Save coupon
            </button>
          </form>
        </div>
      )}
      {activeSection === 'market-prices' && (
        <AdminMarketPricesPanel
          currentUserId={currentUserId}
          marketPrices={marketPrices}
        />
      )}
      {activeSection === 'locations' && (
        <AdminLocationsPanel
          currentUserId={currentUserId}
          indiaLocations={indiaLocations}
          locationMeta={locationMeta}
        />
      )}

      {showCreateUser && (
        <div className="fixed inset-0 z-50 bg-black/45 flex items-center justify-center p-4 overflow-y-auto">
          <div className="bg-white border border-[#E3E6DF] rounded-2xl shadow-xl w-full max-w-2xl max-h-[90vh] overflow-y-auto p-6 space-y-5">
            <div className="flex items-center justify-between border-b border-[#E3E6DF] pb-3">
              <div>
                <h3 className="text-base font-semibold text-[#18221B]">Create User Account</h3>
                <p className="text-xs text-[#56635A]">
                  Provisions a real Firebase Auth account and Firestore profile without signing you out.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowCreateUser(false)}
                className="p-1.5 rounded-lg hover:bg-[#F1F3EE] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form
              onSubmit={async (e) => {
                e.preventDefault();
                setCuError('');
                setCuBusy(true);
                try {
                  const created = await adminProvisionUserAccount({
                    role: cuRole,
                    fullName: cuName,
                    email: cuEmail,
                    mobileNumber: cuMobile,
                    password: cuPassword,
                    confirmPassword: cuPassword,
                    country: 'India',
                    state: cuLocation.state,
                    stateCode: cuLocation.stateCode,
                    district: cuLocation.district,
                    districtCode: cuLocation.districtCode,
                    taluk: cuLocation.taluk,
                    village: cuLocation.village,
                    pinCode: cuLocation.pinCode,
                    address: cuLocation.farmAddress || '',
                    farmName: cuRole === 'farmer' ? cuFarmName : undefined,
                    activateImmediately: cuActivateNow,
                  });
                  setRoleNotice(`Created ${cuRole} account for ${created.fullName || created.displayName}. Verification email sent.`);
                  setShowCreateUser(false);
                  setCuName('');
                  setCuEmail('');
                  setCuMobile('');
                  setCuPassword('');
                  setCuFarmName('');
                } catch (err) {
                  setCuError(mapAuthErrorMessage(err));
                } finally {
                  setCuBusy(false);
                }
              }}
              className="space-y-4"
            >
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <label className="space-y-1 text-xs font-medium text-[#18221B]">
                  <span>Account Type</span>
                  <select
                    value={cuRole}
                    onChange={(e) => setCuRole(e.target.value as RegisterableRole)}
                    className="w-full px-3 py-2 text-sm border border-[#E3E6DF] rounded-lg bg-white font-normal"
                  >
                    <option value="farmer">Farmer</option>
                    <option value="customer">Customer</option>
                  </select>
                </label>
                <label className="space-y-1 text-xs font-medium text-[#18221B]">
                  <span>Full Name *</span>
                  <input
                    required
                    value={cuName}
                    onChange={(e) => setCuName(e.target.value)}
                    placeholder="Full name"
                    className="w-full px-3 py-2 text-sm border border-[#E3E6DF] rounded-lg font-normal"
                  />
                </label>
                <label className="space-y-1 text-xs font-medium text-[#18221B]">
                  <span>Email Address *</span>
                  <input
                    type="email"
                    required
                    value={cuEmail}
                    onChange={(e) => setCuEmail(e.target.value)}
                    placeholder="user@example.com"
                    className="w-full px-3 py-2 text-sm border border-[#E3E6DF] rounded-lg font-normal"
                  />
                </label>
                <label className="space-y-1 text-xs font-medium text-[#18221B]">
                  <span>Mobile Number (India) *</span>
                  <input
                    type="tel"
                    required
                    value={cuMobile}
                    onChange={(e) => setCuMobile(e.target.value)}
                    placeholder="10-digit mobile"
                    className="w-full px-3 py-2 text-sm border border-[#E3E6DF] rounded-lg font-normal"
                  />
                </label>
                <label className="space-y-1 text-xs font-medium text-[#18221B]">
                  <span>Temporary Strong Password *</span>
                  <input
                    type="text"
                    required
                    value={cuPassword}
                    onChange={(e) => setCuPassword(e.target.value)}
                    placeholder="e.g. Harvest@2026"
                    className="w-full px-3 py-2 text-sm border border-[#E3E6DF] rounded-lg font-normal"
                  />
                </label>
                {cuRole === 'farmer' && (
                  <label className="space-y-1 text-xs font-medium text-[#18221B]">
                    <span>Farm Name</span>
                    <input
                      value={cuFarmName}
                      onChange={(e) => setCuFarmName(e.target.value)}
                      placeholder="Optional farm name"
                      className="w-full px-3 py-2 text-sm border border-[#E3E6DF] rounded-lg font-normal"
                    />
                  </label>
                )}
              </div>

              <div className="pt-2 border-t border-[#E3E6DF]">
                <IndiaLocationPicker
                  locations={indiaLocations}
                  value={cuLocation}
                  onChange={setCuLocation}
                  showAddress={true}
                  showCoordinates={false}
                  showServiceablePins={false}
                  required={true}
                />
              </div>

              <label className="inline-flex items-center gap-2 text-xs text-[#56635A] cursor-pointer">
                <input
                  type="checkbox"
                  checked={cuActivateNow}
                  onChange={(e) => setCuActivateNow(e.target.checked)}
                  className="accent-[#1E5631]"
                />
                <span>Approve &amp; activate account immediately (user still verifies email before login)</span>
              </label>

              {cuError && (
                <p className="text-xs text-[#B42318] bg-[#FEF3F2] border border-[#FECDCA] rounded-lg px-3 py-2">
                  {cuError}
                </p>
              )}

              <div className="flex items-center justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowCreateUser(false)}
                  className="px-4 py-2 text-xs font-medium border border-[#E3E6DF] rounded-lg cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={cuBusy}
                  className="px-4 py-2 text-xs font-semibold bg-[#1E5631] text-white rounded-lg hover:bg-[#164225] disabled:opacity-60 cursor-pointer"
                >
                  {cuBusy ? 'Creating...' : 'Create Account'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {activeSection === 'customer-products' && (
        <AdminCustomerProductsPanel
          currentUserId={currentUserId}
          customerProducts={customerProducts}
        />
      )}
    </div>
  );
};
