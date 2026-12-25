import type { ApprovalStatus, Product } from '../types';
import { isUsableImageUrl } from './productImageFallbacks';

function toCleanString(val: unknown): string {
  return typeof val === 'string' ? val.trim() : '';
}

function toFiniteNumber(val: unknown, fallback = 0): number {
  const n = typeof val === 'number' ? val : Number(val);
  return Number.isFinite(n) ? n : fallback;
}

function normalizeApproval(raw: Record<string, unknown>, rawStatus: string): ApprovalStatus {
  const upper = toCleanString(raw.approvalStatus).toUpperCase();
  if (upper === 'APPROVED' || upper === 'PENDING' || upper === 'REJECTED') {
    return upper;
  }
  if (rawStatus === 'pending') return 'PENDING';
  if (rawStatus === 'rejected') return 'REJECTED';
  if (rawStatus === 'active' || rawStatus === 'out_of_stock') return 'APPROVED';
  return 'PENDING';
}

function collectValidImages(raw: Record<string, unknown>): {
  imageUrl: string;
  images: string[];
} {
  const candidates: string[] = [];
  const pushIfUsable = (v: unknown) => {
    if (typeof v === 'string') {
      const trimmed = v.trim();
      if (isUsableImageUrl(trimmed)) candidates.push(trimmed);
    }
  };

  pushIfUsable(raw.imageUrl);
  if (Array.isArray(raw.images)) raw.images.forEach(pushIfUsable);
  if (Array.isArray(raw.additionalImages)) raw.additionalImages.forEach(pushIfUsable);

  const unique = Array.from(new Set(candidates));
  return {
    imageUrl: unique[0] || '',
    images: unique,
  };
}

/**
 * Normalizes a Firestore document from the existing `products` collection
 * so alternate field names (e.g. productName, sellingPrice, availableStock,
 * category, additionalImages, isActive) map seamlessly to `Product`, and
 * `id` is always guaranteed to be the real Firestore document ID.
 */
export function normalizeFirestoreProduct(
  docId: string,
  rawData: Record<string, unknown>
): Product {
  const rawStatus = toCleanString(rawData.status).toLowerCase();
  const explicitActive = typeof rawData.isActive === 'boolean' ? rawData.isActive : undefined;
  const stockQty = Math.max(
    0,
    toFiniteNumber(rawData.stockQty ?? rawData.availableStock, 0)
  );
  const pricePerUnit = Math.max(
    0,
    toFiniteNumber(rawData.pricePerUnit ?? rawData.sellingPrice, 0)
  );
  const approvalStatus = normalizeApproval(rawData, rawStatus);

  let status: Product['status'];
  if (rawStatus === 'pending' || rawStatus === 'rejected' || rawStatus === 'out_of_stock' || rawStatus === 'active') {
    status = rawStatus;
  } else if (approvalStatus === 'PENDING') {
    status = 'pending';
  } else if (approvalStatus === 'REJECTED') {
    status = 'rejected';
  } else if (stockQty <= 0) {
    status = 'out_of_stock';
  } else {
    status = 'active';
  }

  const isActive = explicitActive !== undefined ? explicitActive : status === 'active';
  const { imageUrl, images } = collectValidImages(rawData);

  const rawCategory =
    toCleanString(rawData.categorySlug) ||
    toCleanString(rawData.category) ||
    'agri-products';

  const marketPriceRaw = rawData.marketPrice;
  const marketPrice =
    typeof marketPriceRaw === 'number' && Number.isFinite(marketPriceRaw) && marketPriceRaw > 0
      ? marketPriceRaw
      : typeof marketPriceRaw === 'string' && Number(marketPriceRaw) > 0
      ? Number(marketPriceRaw)
      : undefined;

  const locationFallback = [
    toCleanString(rawData.village),
    toCleanString(rawData.district),
    toCleanString(rawData.state),
  ]
    .filter(Boolean)
    .join(', ');

  return {
    ...(rawData as Partial<Product>),
    id: docId,
    farmerId: toCleanString(rawData.farmerId),
    ownerId: toCleanString(rawData.ownerId) || toCleanString(rawData.farmerId),
    farmerName: toCleanString(rawData.farmerName) || 'Verified Farmer',
    farmName: toCleanString(rawData.farmName) || toCleanString(rawData.farmerName) || 'Uzhavan Farm',
    location:
      toCleanString(rawData.location) ||
      toCleanString(rawData.farmLocation) ||
      locationFallback ||
      'India',
    title:
      toCleanString(rawData.title) ||
      toCleanString(rawData.productName) ||
      'Agricultural Product',
    categorySlug: rawCategory,
    subcategory: toCleanString(rawData.subcategory) || undefined,
    description: toCleanString(rawData.description) || 'Fresh farm produce listed by a verified farmer.',
    pricePerUnit,
    unit: toCleanString(rawData.unit) || 'kg',
    minOrderQty: Math.max(1, toFiniteNumber(rawData.minOrderQty, 1)),
    stockQty,
    stockUnit: toCleanString(rawData.stockUnit) || toCleanString(rawData.unit) || 'kg',
    lowStockThreshold: Math.max(0, toFiniteNumber(rawData.lowStockThreshold, 5)),
    quality: toCleanString(rawData.quality) || undefined,
    farmingType:
      rawData.farmingType === 'organic' || rawData.farmingType === 'conventional'
        ? rawData.farmingType
        : undefined,
    organic: Boolean(rawData.organic || rawCategory.toLowerCase() === 'organic'),
    imageUrl,
    images,
    harvestDate: toCleanString(rawData.harvestDate),
    expiryDate: toCleanString(rawData.expiryDate) || undefined,
    deliveryAvailable: rawData.deliveryAvailable !== false,
    rating: Math.max(0, Math.min(5, toFiniteNumber(rawData.rating, 0))),
    reviewCount: Math.max(0, toFiniteNumber(rawData.reviewCount, 0)),
    soldCount: Math.max(0, toFiniteNumber(rawData.soldCount, 0)),
    status,
    approvalStatus,
    isActive,
    marketPrice,
    marketPriceSource: toCleanString(rawData.marketPriceSource) || undefined,
    marketPriceUpdatedAt: toCleanString(rawData.marketPriceUpdatedAt) || undefined,
  };
}
