import {
  collection,
  deleteDoc,
  doc,
  serverTimestamp,
  setDoc,
  updateDoc,
} from 'firebase/firestore';
import { getDownloadURL, ref, uploadBytes } from 'firebase/storage';
import { db, handleFirestoreError, OperationType, storage } from '../firebase';
import { isValidIndianMobile, normalizeIndianMobile } from './authService';
import type { ApprovalStatus, CustomerProduct, CustomerProductUnit } from '../types';

export const CUSTOMER_PRODUCT_UNITS: { value: CustomerProductUnit; label: string }[] = [
  { value: 'kg', label: 'Kilogram (kg)' },
  { value: 'gram', label: 'Gram (g)' },
  { value: 'litre', label: 'Litre (L)' },
  { value: 'packet', label: 'Packet' },
  { value: 'piece', label: 'Piece' },
];

export const ALLOWED_IMAGE_TYPES = ['image/jpeg', 'image/jpg', 'image/png', 'image/webp'];
export const MAX_IMAGE_SIZE_BYTES = 5 * 1024 * 1024; // 5 MB
export const MAX_CUSTOMER_PRODUCT_IMAGES = 6;

const clamp = (val: string, max: number) => val.trim().slice(0, max);

export function isValidHttpsImageUrl(url: string): boolean {
  const trimmed = url.trim();
  if (trimmed.length < 8 || trimmed.length > 600) return false;
  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === 'https:';
  } catch {
    return false;
  }
}

export function generateCustomerProductId(): string {
  return doc(collection(db, 'customerProducts')).id;
}

export function validateImageFile(file: File): string | null {
  if (!ALLOWED_IMAGE_TYPES.includes(file.type)) {
    return `"${file.name}" must be a JPG, PNG, or WebP image.`;
  }
  if (file.size <= 0) {
    return `"${file.name}" appears to be empty.`;
  }
  if (file.size > MAX_IMAGE_SIZE_BYTES) {
    return `"${file.name}" exceeds the 5 MB size limit.`;
  }
  return null;
}

export async function uploadCustomerProductImages(
  files: File[],
  customerId: string,
  productId: string,
  onProgress?: (completed: number, total: number) => void
): Promise<string[]> {
  if (files.length === 0) return [];
  if (files.length > MAX_CUSTOMER_PRODUCT_IMAGES) {
    throw new Error(`You can upload up to ${MAX_CUSTOMER_PRODUCT_IMAGES} images per product.`);
  }

  for (const file of files) {
    const err = validateImageFile(file);
    if (err) throw new Error(err);
  }

  const urls: string[] = [];
  for (let i = 0; i < files.length; i++) {
    const file = files[i];
    const safeExt =
      file.type === 'image/png' ? 'png' : file.type === 'image/webp' ? 'webp' : 'jpg';
    const fileName = `${Date.now()}_${i}_${Math.random().toString(36).slice(2, 8)}.${safeExt}`;
    const storageRef = ref(storage, `customerProducts/${customerId}/${productId}/${fileName}`);
    try {
      const snapshot = await uploadBytes(storageRef, file, { contentType: file.type });
      const downloadUrl = await getDownloadURL(snapshot.ref);
      urls.push(downloadUrl);
      onProgress?.(i + 1, files.length);
    } catch (error) {
      const code = (error as { code?: string })?.code || '';
      if (code === 'storage/unauthorized') {
        throw new Error(
          'Image upload was denied by Firebase Storage Rules. Publish storage.rules in Firebase Console → Storage → Rules, or add an HTTPS image URL instead.'
        );
      }
      if (code === 'storage/retry-limit-exceeded' || code === 'storage/canceled') {
        throw new Error('Image upload timed out. Please check your connection and try again.');
      }
      throw new Error(
        error instanceof Error ? error.message : 'Unable to upload product image.'
      );
    }
  }
  return urls;
}

export interface CustomerProductInput {
  productId?: string;
  customerId: string;
  customerName: string;
  productName: string;
  category: string;
  description: string;
  images: string[];
  quantity: number;
  unit: CustomerProductUnit;
  expectedPrice: number;
  state: string;
  stateCode?: string;
  district: string;
  districtCode?: string;
  taluk?: string;
  village: string;
  pinCode?: string;
  contactNumber: string;
}

function buildLocationSummary(village: string, district: string, state: string): string {
  return [village, district, state].filter((s) => s.trim().length > 0).join(', ').slice(0, 200);
}

function validateAndSanitizeCustomerProduct(input: CustomerProductInput) {
  const productName = clamp(input.productName, 120);
  const category = clamp(input.category, 80);
  const description = clamp(input.description, 1500);
  const state = clamp(input.state, 80);
  const district = clamp(input.district, 80);
  const village = clamp(input.village, 100);
  const taluk = clamp(input.taluk || '', 80);
  const pinCode = clamp(input.pinCode || '', 6);
  const normalizedMobile = normalizeIndianMobile(input.contactNumber);
  const images = input.images
    .map((u) => u.trim())
    .filter((u) => isValidHttpsImageUrl(u))
    .slice(0, MAX_CUSTOMER_PRODUCT_IMAGES);
  const quantity = Number(input.quantity);
  const expectedPrice = Number(input.expectedPrice);

  if (productName.length < 2) throw new Error('Product name must be at least 2 characters.');
  if (!category) throw new Error('Please choose a product category.');
  if (description.length < 5) throw new Error('Please enter a short description (at least 5 characters).');
  if (!Number.isFinite(quantity) || quantity <= 0 || quantity > 1_000_000) {
    throw new Error('Quantity must be a positive number.');
  }
  if (!['kg', 'gram', 'litre', 'packet', 'piece'].includes(input.unit)) {
    throw new Error('Please choose a valid unit.');
  }
  if (!Number.isFinite(expectedPrice) || expectedPrice <= 0 || expectedPrice > 10_000_000) {
    throw new Error('Expected price must be greater than ₹0.');
  }
  if (state.length < 2 || district.length < 2 || village.length < 2) {
    throw new Error('Please provide your State, District, and Village.');
  }
  if (pinCode && !/^[1-9][0-9]{5}$/.test(pinCode)) {
    throw new Error('PIN code must be a valid 6-digit Indian PIN code.');
  }
  if (!isValidIndianMobile(normalizedMobile)) {
    throw new Error('Please enter a valid 10-digit Indian mobile number.');
  }

  return {
    customerName: clamp(input.customerName || 'Customer', 100),
    productName,
    category,
    description,
    images,
    quantity: Math.round(quantity * 100) / 100,
    unit: input.unit,
    expectedPrice: Math.round(expectedPrice * 100) / 100,
    location: buildLocationSummary(village, district, state),
    state,
    stateCode: clamp(input.stateCode || '', 10),
    district,
    districtCode: clamp(input.districtCode || '', 24),
    taluk,
    village,
    pinCode,
    contactNumber: normalizedMobile,
  };
}

export async function createCustomerProduct(input: CustomerProductInput): Promise<string> {
  const productId = input.productId || generateCustomerProductId();
  const clean = validateAndSanitizeCustomerProduct(input);
  const path = `customerProducts/${productId}`;

  try {
    await setDoc(doc(db, 'customerProducts', productId), {
      productId,
      customerId: input.customerId,
      ...clean,
      // Mandatory: every customer submission starts PENDING admin review
      approvalStatus: 'PENDING' as ApprovalStatus,
      rejectionReason: '',
      approvedBy: '',
      approvedAt: '',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return productId;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function updateCustomerProduct(
  productId: string,
  input: CustomerProductInput
): Promise<void> {
  const clean = validateAndSanitizeCustomerProduct(input);
  const path = `customerProducts/${productId}`;

  try {
    await updateDoc(doc(db, 'customerProducts', productId), {
      ...clean,
      // Editing or resubmitting always resets status to PENDING review
      approvalStatus: 'PENDING' as ApprovalStatus,
      rejectionReason: '',
      approvedBy: '',
      approvedAt: '',
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteCustomerProduct(productId: string): Promise<void> {
  const path = `customerProducts/${productId}`;
  try {
    await deleteDoc(doc(db, 'customerProducts', productId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function adminReviewCustomerProduct(params: {
  product: CustomerProduct;
  adminId: string;
  decision: ApprovalStatus;
  rejectionReason?: string;
}): Promise<void> {
  const { product, adminId, decision, rejectionReason = '' } = params;
  const cleanReason = clamp(rejectionReason, 500);
  if (decision === 'REJECTED' && cleanReason.length < 3) {
    throw new Error('Please provide a rejection reason (at least 3 characters).');
  }

  const path = `customerProducts/${product.productId}`;
  try {
    await updateDoc(doc(db, 'customerProducts', product.productId), {
      approvalStatus: decision,
      rejectionReason: decision === 'REJECTED' ? cleanReason : '',
      approvedBy: decision === 'APPROVED' ? adminId : '',
      approvedAt: decision === 'APPROVED' ? new Date().toISOString() : '',
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }

  // Send real-time notification to the owning customer
  const notifId = `cn_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
  const title =
    decision === 'APPROVED'
      ? 'Product Approved'
      : decision === 'REJECTED'
      ? 'Product Rejected'
      : 'Product Moved to Review';
  const message =
    decision === 'APPROVED'
      ? `Your listing "${product.productName}" is now live in the Uzhavan Harvest marketplace.`
      : decision === 'REJECTED'
      ? `Your listing "${product.productName}" was rejected: ${cleanReason}`
      : `Your listing "${product.productName}" was moved back to Pending Approval for review.`;
  const type =
    decision === 'APPROVED'
      ? 'product_approved'
      : decision === 'REJECTED'
      ? 'product_rejected'
      : 'product_revision_requested';

  try {
    await setDoc(doc(db, 'notifications', notifId), {
      id: notifId,
      userId: product.customerId,
      title: clamp(title, 120),
      message: clamp(message, 400),
      type,
      read: false,
      orderId: product.productId,
      createdAt: serverTimestamp(),
    });
  } catch {
    // Non-blocking: approval status update already succeeded
  }
}

export async function markNotificationRead(notifId: string): Promise<void> {
  try {
    await updateDoc(doc(db, 'notifications', notifId), { read: true });
  } catch {
    // Ignore non-critical read toggle failures
  }
}
