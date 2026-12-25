export type UserRole = 'customer' | 'farmer' | 'admin';

export type AccountStatus = 'active' | 'pending' | 'deactivated';

export interface UserProfile {
  uid: string;
  displayName: string;
  fullName?: string;
  email?: string;
  mobileNumber?: string;
  role: UserRole;
  location: string;
  country?: string;
  state?: string;
  stateCode?: string;
  district?: string;
  districtCode?: string;
  taluk?: string;
  village?: string;
  address?: string;
  farmAddress?: string;
  farmName?: string;
  profileImage?: string;
  pinCode?: string;
  latitude?: number | null;
  longitude?: number | null;
  locationVerified?: boolean;
  emailVerified?: boolean;
  accountStatus?: AccountStatus;
  blocked: boolean;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface UserPrivateInfo {
  uid: string;
  email: string;
  phone?: string;
  address?: string;
  city?: string;
  postalCode?: string;
  updatedAt?: unknown;
}

export interface FarmerProfile {
  id: string;
  ownerId: string;
  farmName: string;
  farmerName: string;
  country?: string;
  state?: string;
  stateCode?: string;
  district: string;
  districtCode?: string;
  taluk?: string;
  village?: string;
  pinCode?: string;
  latitude?: number | null;
  longitude?: number | null;
  locationVerified?: boolean;
  serviceablePinCodes?: string[];
  location: string;
  specialty: string;
  bio: string;
  acres: number;
  rating: number;
  imageUrl: string;
  status: 'pending' | 'approved' | 'rejected';
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface FarmerDocument {
  id: string;
  farmerId: string;
  ownerId: string;
  docType: 'land_patta' | 'identity_card' | 'organic_certificate' | 'bank_passbook';
  docNumberMasked: string;
  status: 'pending' | 'verified' | 'rejected';
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface Category {
  slug: string;
  name: string;
  description: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export type ApprovalStatus = 'PENDING' | 'APPROVED' | 'REJECTED';

export interface Product {
  id: string;
  farmerId: string;
  ownerId: string;
  farmerName: string;
  farmName: string;
  location: string;
  state?: string;
  stateCode?: string;
  district?: string;
  districtCode?: string;
  taluk?: string;
  village?: string;
  pinCode?: string;
  farmLocation?: string;
  latitude?: number | null;
  longitude?: number | null;
  serviceablePinCodes?: string[];
  title: string;
  categorySlug: string;
  subcategory?: string;
  description: string;
  pricePerUnit: number;
  unit: string;
  minOrderQty: number;
  stockQty: number;
  stockUnit?: string;
  lowStockThreshold: number;
  quality?: string;
  farmingType?: 'organic' | 'conventional';
  organic: boolean;
  imageUrl: string;
  images?: string[];
  harvestDate: string;
  expiryDate?: string;
  deliveryAvailable?: boolean;
  rating: number;
  reviewCount: number;
  soldCount: number;
  status: 'pending' | 'active' | 'rejected' | 'out_of_stock';
  isActive?: boolean;
  approvalStatus?: ApprovalStatus;
  rejectionReason?: string;
  revisionRequest?: string;
  approvedBy?: string;
  approvedAt?: string;
  marketPrice?: number;
  marketPriceSource?: string;
  marketPriceUpdatedAt?: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface MarketPriceRecord {
  id: string;
  commodityName: string;
  categorySlug: string;
  unit: string;
  marketPrice: number;
  minPrice?: number;
  maxPrice?: number;
  source: string;
  marketName?: string;
  state?: string;
  district?: string;
  updatedDate: string;
  updatedBy?: string;
  updatedAt?: unknown;
}

export type CustomerProductUnit = 'kg' | 'gram' | 'litre' | 'packet' | 'piece';

export interface CustomerProduct {
  productId: string;
  customerId: string;
  customerName: string;
  productName: string;
  category: string;
  description: string;
  images: string[];
  quantity: number;
  unit: CustomerProductUnit;
  expectedPrice: number;
  location: string;
  state: string;
  stateCode?: string;
  district: string;
  districtCode?: string;
  taluk?: string;
  village: string;
  pinCode?: string;
  contactNumber: string;
  approvalStatus: ApprovalStatus;
  rejectionReason: string;
  approvedBy: string;
  approvedAt: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface ProductApprovalHistory {
  id: string;
  productId: string;
  productTitle: string;
  farmerId: string;
  farmerOwnerId: string;
  adminId: string;
  action: 'submitted' | 'resubmitted' | 'approved' | 'rejected' | 'edited_pending' | 'revision_requested';
  reason: string;
  timestamp?: unknown;
}

export interface InventoryLog {
  id: string;
  productId: string;
  productTitle: string;
  farmerOwnerId: string;
  actorId: string;
  changeQty: number;
  previousQty: number;
  newQty: number;
  reason: 'restock' | 'order_deduction' | 'manual_adjustment' | 'order_cancel';
  referenceId: string;
  createdAt?: unknown;
}

export type OrderStatus =
  | 'placed'
  | 'confirmed'
  | 'processing'
  | 'packed'
  | 'shipped'
  | 'out_for_delivery'
  | 'delivered'
  | 'cancelled';

export interface OrderRecord {
  id: string;
  orderNumber: string;
  customerId: string;
  customerName: string;
  farmerId: string;
  farmerOwnerId: string;
  farmName: string;
  productId: string;
  productTitle: string;
  quantity: number;
  unitPrice: number;
  unit: string;
  subtotal: number;
  deliveryFee: number;
  discountAmount: number;
  couponCode: string;
  totalAmount: number;
  commissionAmount: number;
  paymentMethod: 'upi' | 'card' | 'netbanking' | 'cod';
  paymentStatus: 'pending' | 'paid' | 'failed' | 'refunded';
  paymentOrderId: string;
  paymentRef: string;
  status: OrderStatus;
  shippingCity: string;
  shippingAddress: string;
  taxAmount?: number;
  deliveryZone?: string;
  deliveryPinCode?: string;
  marketPriceRef?: number;
  totalWeightKg?: number;
  estimatedDeliveryDate?: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface Review {
  id: string;
  productId: string;
  customerId: string;
  customerName: string;
  rating: number;
  comment: string;
  createdAt?: unknown;
}

export type NotificationType =
  | 'order'
  | 'inventory'
  | 'verification'
  | 'payment'
  | 'system'
  | 'product_submitted'
  | 'product_approved'
  | 'product_rejected'
  | 'product_modification'
  | 'product_revision_requested';

export interface NotificationItem {
  id: string;
  userId: string;
  title: string;
  message: string;
  type: NotificationType;
  read: boolean;
  orderId: string;
  createdAt?: unknown;
}

export interface AiSession {
  id: string;
  ownerId: string;
  title: string;
  language: 'en' | 'ta';
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface AiMessage {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  language: 'en' | 'ta';
  createdAt?: unknown;
}

export interface Coupon {
  code: string;
  discountPercent: number;
  minOrder: number;
  active: boolean;
  description: string;
  updatedAt?: unknown;
}

export interface PlatformSettings {
  commissionPercent: number;
  deliveryFee: number;
  freeDeliveryThreshold: number;
  supportEmail: string;
  taxPercent?: number;
  localDeliveryFee?: number;
  nearbyDistrictFee?: number;
  otherDistrictFee?: number;
  longDistanceFee?: number;
  weightChargePerKg?: number;
  localEtaDays?: number;
  nearbyEtaDays?: number;
  otherEtaDays?: number;
  longDistanceEtaDays?: number;
  deliveryUnavailablePrefixes?: string;
  updatedAt?: unknown;
}

export interface CartItem {
  productId: string;
  customerId: string;
  quantity: number;
  updatedAt?: unknown;
}

export interface WishlistItem {
  productId: string;
  customerId: string;
  createdAt?: unknown;
}

export interface PayoutRecord {
  id: string;
  farmerId: string;
  farmerOwnerId: string;
  farmName: string;
  grossAmount: number;
  commission: number;
  netAmount: number;
  status: 'pending' | 'paid';
  reference: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface LocationDbMeta {
  version: string;
  sourceUrl: string;
  lastUpdated: string;
  notes?: string;
  updatedBy?: string;
  updatedAt?: unknown;
}

export interface IndiaStateDoc {
  stateId: string;
  stateName: string;
  stateCode: string;
  type: 'STATE' | 'UNION_TERRITORY';
  isActive: boolean;
  updatedAt?: unknown;
}

export interface IndiaDistrictDoc {
  districtId: string;
  districtName: string;
  stateId: string;
  districtCode: string;
  isActive: boolean;
  updatedAt?: unknown;
}

export interface IndiaTalukDoc {
  talukId: string;
  talukName: string;
  districtId: string;
  isActive: boolean;
  updatedAt?: unknown;
}

export type AppView =
  | 'home'
  | 'shop'
  | 'product'
  | 'farmers'
  | 'advisor'
  | 'orders'
  | 'dashboard'
  | 'account'
  | 'login'
  | 'register';
