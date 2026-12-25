import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  orderBy,
  query,
  runTransaction,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import { getDownloadURL, ref as storageRef, uploadBytes } from 'firebase/storage';
import { auth, db, handleFirestoreError, OperationType, BOOTSTRAPPED_ADMIN_EMAIL, storage } from '../firebase';
import {
  SEED_CATEGORIES,
  SEED_COUPONS,
  buildSeedFarmers,
  buildSeedProducts,
} from '../data/seedCatalog';
import {
  formatPublicLocation,
  isValidPinCode,
  LOCATION_DB_SOURCE,
  LOCATION_DB_UPDATED,
  LOCATION_DB_VERSION,
  makeDistrictId,
  makeTalukId,
  slugifyLocationId,
} from '../data/indiaLocations';
import type {
  AccountStatus,
  Category,
  Coupon,
  FarmerProfile,
  IndiaDistrictDoc,
  IndiaStateDoc,
  IndiaTalukDoc,
  LocationDbMeta,
  MarketPriceRecord,
  OrderRecord,
  OrderStatus,
  PlatformSettings,
  Product,
  UserPrivateInfo,
  UserProfile,
  UserRole,
} from '../types';

export function makeSafeId(prefix: string): string {
  const rand = Math.random().toString(36).slice(2, 10);
  return `${prefix}-${Date.now()}-${rand}`.replace(/[^a-zA-Z0-9_-]/g, '');
}

export async function ensureUserDocuments(params: {
  uid: string;
  displayName: string;
  email: string;
}): Promise<UserProfile> {
  const { uid, displayName, email } = params;
  const userRef = doc(db, 'users', uid);
  const privateRef = doc(db, 'users', uid, 'private', 'info');
  const isBootstrappedAdmin =
    email.toLowerCase() === BOOTSTRAPPED_ADMIN_EMAIL.toLowerCase();

  try {
    const snap = await getDoc(userRef);
    let profile: UserProfile;
    if (!snap.exists()) {
      const assignedRole: UserRole = isBootstrappedAdmin ? 'admin' : 'customer';
      await setDoc(userRef, {
        uid,
        displayName: (displayName || 'Uzhavan Harvest Member').slice(0, 100),
        role: assignedRole,
        location: 'Chennai, Tamil Nadu',
        blocked: false,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      profile = {
        uid,
        displayName: (displayName || 'Uzhavan Harvest Member').slice(0, 100),
        role: assignedRole,
        location: 'Chennai, Tamil Nadu',
        blocked: false,
      };
    } else {
      profile = snap.data() as UserProfile;
    }

    const privSnap = await getDoc(privateRef);
    if (!privSnap.exists()) {
      await setDoc(privateRef, {
        uid,
        email: email.slice(0, 160),
        phone: '',
        address: '',
        city: 'Chennai',
        postalCode: '',
        updatedAt: serverTimestamp(),
      });
    }

    return profile;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `users/${uid}`);
  }
}

export async function saveUserProfile(
  uid: string,
  updates: { displayName: string; location: string }
): Promise<void> {
  try {
    const cleanName = updates.displayName.trim().slice(0, 100);
    const userRef = doc(db, 'users', uid);
    await updateDoc(userRef, {
      displayName: cleanName,
      fullName: cleanName,
      location: updates.location.trim().slice(0, 120),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `users/${uid}`);
  }
}

export async function saveUserPrivateInfo(
  uid: string,
  data: Pick<UserPrivateInfo, 'email' | 'phone' | 'address' | 'city' | 'postalCode'>
): Promise<void> {
  try {
    await updateDoc(doc(db, 'users', uid, 'private', 'info'), {
      email: (data.email || '').trim().slice(0, 160),
      phone: (data.phone || '').trim().slice(0, 30),
      address: (data.address || '').trim().slice(0, 300),
      city: (data.city || '').trim().slice(0, 100),
      postalCode: (data.postalCode || '').trim().slice(0, 20),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `users/${uid}/private/info`);
  }
}

export async function loadUserPrivateInfo(uid: string): Promise<UserPrivateInfo | null> {
  try {
    const snap = await getDoc(doc(db, 'users', uid, 'private', 'info'));
    return snap.exists() ? (snap.data() as UserPrivateInfo) : null;
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, `users/${uid}/private/info`);
  }
}

export async function seedMarketplaceCore(ownerId: string): Promise<{ created: number }> {
  try {
    const batchA = writeBatch(db);
    let count = 0;

    batchA.set(doc(db, 'settings', 'platform'), {
      commissionPercent: 8,
      deliveryFee: 45,
      freeDeliveryThreshold: 800,
      supportEmail: 'support@uzhavanharvest.in',
      updatedAt: serverTimestamp(),
    });
    count += 1;

    for (const cat of SEED_CATEGORIES) {
      batchA.set(doc(db, 'categories', cat.slug), {
        slug: cat.slug,
        name: cat.name,
        description: cat.description,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      count += 1;
    }

    for (const coupon of SEED_COUPONS) {
      batchA.set(doc(db, 'coupons', coupon.code), {
        ...coupon,
        updatedAt: serverTimestamp(),
      });
      count += 1;
    }

    for (const farm of buildSeedFarmers(ownerId)) {
      batchA.set(doc(db, 'farmerProfiles', farm.id), {
        ...farm,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      count += 1;
    }

    await batchA.commit();

    // Second small batch (6 products <= 10 docs)
    const batchB = writeBatch(db);
    for (const prod of buildSeedProducts(ownerId)) {
      batchB.set(doc(db, 'products', prod.id), {
        ...prod,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      count += 1;
    }
    await batchB.commit();

    return { created: count };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, 'seed_marketplace');
  }
}

export function sanitizePinList(raw?: string[] | string): string[] {
  const tokens = Array.isArray(raw)
    ? raw
    : typeof raw === 'string'
    ? raw.split(/[\s,;]+/)
    : [];
  const valid = tokens
    .map((t) => t.trim())
    .filter((t) => t.length === 6 && isValidPinCode(t));
  return Array.from(new Set(valid)).slice(0, 30);
}

function sanitizeCoord(val: number | null | undefined, minV: number, maxV: number): number | null {
  if (val === null || val === undefined || Number.isNaN(Number(val))) return null;
  const n = Number(val);
  if (n < minV || n > maxV) return null;
  return Math.round(n * 100000) / 100000;
}

export async function submitFarmerApplication(params: {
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
  farmAddress?: string;
  pinCode?: string;
  latitude?: number | null;
  longitude?: number | null;
  serviceablePinCodes?: string[] | string;
  location: string;
  specialty: string;
  bio: string;
  acres: number;
  imageUrl: string;
  docType: 'land_patta' | 'identity_card' | 'organic_certificate' | 'bank_passbook';
  docNumberMasked: string;
}): Promise<FarmerProfile> {
  const farmerId = makeSafeId('farm');
  const docId = makeSafeId('fdoc');
  const cleanPin = (params.pinCode || '').trim();
  if (cleanPin && !isValidPinCode(cleanPin)) {
    throw new Error('Please enter a valid 6-digit Indian PIN code.');
  }
  const cleanCountry = (params.country || 'India').trim().slice(0, 60);
  const cleanState = (params.state || '').trim().slice(0, 80);
  const cleanStateCode = (params.stateCode || '').trim().slice(0, 10);
  const cleanDistrict = params.district.trim().slice(0, 80);
  const cleanDistrictCode = (params.districtCode || '').trim().slice(0, 24);
  const cleanTaluk = (params.taluk || '').trim().slice(0, 80);
  const cleanVillage = (params.village || '').trim().slice(0, 100);
  const cleanFarmAddress = (params.farmAddress || '').trim().slice(0, 300);
  const safeLat = sanitizeCoord(params.latitude, -90, 90);
  const safeLng = sanitizeCoord(params.longitude, -180, 180);
  const safeServiceablePins = sanitizePinList(params.serviceablePinCodes);
  const publicLoc = (
    formatPublicLocation({
      village: cleanVillage,
      district: cleanDistrict,
      state: cleanState,
    }) ||
    params.location.trim() ||
    cleanDistrict
  ).slice(0, 140);

  try {
    const batch = writeBatch(db);
    // Public farm profile — intentionally excludes private street farmAddress
    const farmData = {
      id: farmerId,
      ownerId: params.ownerId,
      farmName: params.farmName.trim().slice(0, 120),
      farmerName: params.farmerName.trim().slice(0, 100),
      country: cleanCountry,
      state: cleanState,
      stateCode: cleanStateCode,
      district: cleanDistrict,
      districtCode: cleanDistrictCode,
      taluk: cleanTaluk,
      village: cleanVillage,
      pinCode: cleanPin,
      latitude: safeLat,
      longitude: safeLng,
      locationVerified: Boolean(cleanState && cleanDistrict && cleanPin),
      serviceablePinCodes: safeServiceablePins,
      location: publicLoc,
      specialty: params.specialty.trim().slice(0, 120),
      bio: params.bio.trim().slice(0, 800),
      acres: Math.max(0.5, Number(params.acres) || 1),
      rating: 0,
      imageUrl: params.imageUrl.slice(0, 400),
      status: 'pending' as const,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };
    batch.set(doc(db, 'farmerProfiles', farmerId), farmData);

    // Sync full location including private farmAddress ONLY on owner/admin-readable users/{uid}
    batch.update(doc(db, 'users', params.ownerId), {
      location: publicLoc.slice(0, 120),
      country: cleanCountry,
      state: cleanState,
      stateCode: cleanStateCode,
      district: cleanDistrict,
      districtCode: cleanDistrictCode,
      taluk: cleanTaluk,
      village: cleanVillage,
      farmAddress: cleanFarmAddress,
      pinCode: cleanPin,
      latitude: safeLat,
      longitude: safeLng,
      locationVerified: Boolean(cleanState && cleanDistrict && cleanPin),
      updatedAt: serverTimestamp(),
    });

    batch.set(doc(db, 'farmerDocuments', docId), {
      id: docId,
      farmerId,
      ownerId: params.ownerId,
      docType: params.docType,
      docNumberMasked: params.docNumberMasked.trim().slice(0, 64),
      status: 'pending',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    await batch.commit();
    return farmData;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `farmerProfiles/${farmerId}`);
  }
}

const FARMER_ALLOWED_IMAGE_TYPES = ['image/jpeg', 'image/jpg', 'image/png', 'image/webp'];
const FARMER_MAX_IMAGE_BYTES = 5 * 1024 * 1024; // 5 MB
const SAFE_PATH_SEGMENT_RE = /^[a-zA-Z0-9_-]{1,128}$/;

export function formatProductPermissionError(error: unknown, fallback = 'Unable to save product.'): string {
  const raw = error instanceof Error ? error.message : String(error || '');
  let parsedError = raw;
  let parsedPath = '';
  let parsedOp = '';

  if (raw.startsWith('{') && raw.includes('"error"')) {
    try {
      const info = JSON.parse(raw) as { error?: string; path?: string; operationType?: string };
      if (info.error) parsedError = info.error;
      if (info.path) parsedPath = info.path;
      if (info.operationType) parsedOp = info.operationType;
    } catch {
      // keep raw string
    }
  }

  const lower = parsedError.toLowerCase();
  if (lower.includes('storage/unauthorized') || lower.includes('storage rules')) {
    return 'Image upload permission denied by Firebase Storage. Ensure you are signed in with a verified Google account, your farm is admin-approved, and storage.rules is published in Firebase Console → Storage → Rules.';
  }
  if (lower.includes('storage/unauthenticated')) {
    return 'Please sign in again before uploading product images.';
  }
  if (lower.includes('missing or insufficient permissions') || lower.includes('permission-denied')) {
    if (!auth.currentUser) {
      return 'You are signed out. Please sign in with your farmer account and try again.';
    }
    if (!auth.currentUser.emailVerified) {
      return 'Your email address is not verified yet. Please verify your email or sign in with Google to submit products.';
    }
    if (parsedPath.startsWith('products/')) {
      return `Product ${parsedOp || 'save'} was denied by Firestore security rules. Please confirm your farmer account is active, your farm profile is admin-approved, and all product fields (including image URLs under 600 characters) are valid.`;
    }
    return 'Missing or insufficient permissions. Please verify that your farmer account is active and your farm profile is approved by an administrator.';
  }

  return parsedError || fallback;
}

export async function uploadFarmerProductImages(
  files: File[],
  ownerId: string,
  productId: string,
  onProgress?: (completed: number, total: number) => void,
  farmerId?: string
): Promise<string[]> {
  if (files.length === 0) return [];
  if (files.length > 6) {
    throw new Error('Maximum 6 images allowed per product.');
  }

  const currentUser = auth.currentUser;
  if (!currentUser) {
    throw new Error('You must be signed in to upload product images.');
  }
  if (currentUser.uid !== ownerId) {
    throw new Error('You can only upload product images to your own authorized farmer folder.');
  }
  if (!currentUser.emailVerified) {
    throw new Error('Please verify your email address (or sign in with Google) before uploading product images.');
  }
  if (!SAFE_PATH_SEGMENT_RE.test(ownerId) || !SAFE_PATH_SEGMENT_RE.test(productId)) {
    throw new Error('Invalid product upload path. Please refresh the page and try again.');
  }

  const isBootstrappedAdmin = currentUser.email === BOOTSTRAPPED_ADMIN_EMAIL;
  if (!isBootstrappedAdmin) {
    const userSnap = await getDoc(doc(db, 'users', ownerId));
    if (!userSnap.exists()) {
      throw new Error('Your farmer account profile could not be found. Please complete registration and try again.');
    }
    const userData = userSnap.data() as Partial<UserProfile>;
    const isAdminUser = userData.role === 'admin';
    if (!isAdminUser) {
      if (userData.role !== 'farmer') {
        throw new Error('Only registered and admin-approved farmers can upload marketplace product images.');
      }
      if (userData.blocked) {
        throw new Error('Your account is currently blocked from uploading product images. Please contact support.');
      }
      if (userData.accountStatus === 'pending') {
        throw new Error('Your farmer account is pending admin approval. You can upload product images once approved.');
      }
      if (userData.accountStatus === 'deactivated') {
        throw new Error('Your farmer account is deactivated. Please contact support.');
      }
      if (farmerId) {
        if (!SAFE_PATH_SEGMENT_RE.test(farmerId)) {
          throw new Error('Invalid farm profile selected.');
        }
        const farmSnap = await getDoc(doc(db, 'farmerProfiles', farmerId));
        if (!farmSnap.exists()) {
          throw new Error('Selected farm profile could not be found.');
        }
        const farmData = farmSnap.data() as Partial<FarmerProfile>;
        if (farmData.ownerId !== ownerId) {
          throw new Error('You do not have permission to upload products for this farm.');
        }
        if (farmData.status !== 'approved') {
          throw new Error('Your farm profile must be approved by an administrator before uploading product images.');
        }
      }
    }
  }

  for (const file of files) {
    if (!FARMER_ALLOWED_IMAGE_TYPES.includes(file.type)) {
      throw new Error(`"${file.name}" must be a JPG, PNG, or WebP image.`);
    }
    if (file.size <= 0 || file.size > FARMER_MAX_IMAGE_BYTES) {
      throw new Error(`"${file.name}" must be under 5 MB.`);
    }
  }

  const urls: string[] = [];
  for (let i = 0; i < files.length; i++) {
    const file = files[i];
    const ext =
      file.type === 'image/png' ? 'png' : file.type === 'image/webp' ? 'webp' : 'jpg';
    const fileName = `${Date.now()}_${i}_${Math.random().toString(36).slice(2, 8)}.${ext}`;
    const imgRef = storageRef(storage, `products/${ownerId}/${productId}/${fileName}`);
    try {
      const snap = await uploadBytes(imgRef, file, { contentType: file.type });
      const url = await getDownloadURL(snap.ref);
      urls.push(url);
      onProgress?.(i + 1, files.length);
    } catch (error) {
      const code = (error as { code?: string })?.code || '';
      if (code === 'storage/unauthorized') {
        throw new Error(
          'Image upload was denied by Firebase Storage Rules (storage/unauthorized). Verify storage.rules is published in Firebase Console → Storage → Rules for project tangential-yew-pdrm3.'
        );
      }
      if (code === 'storage/unauthenticated') {
        throw new Error('Your login session expired. Please sign in again before uploading images.');
      }
      throw new Error(formatProductPermissionError(error, 'Unable to upload product image.'));
    }
  }
  return urls;
}

function sanitizeImageUrls(primary: string, extras?: string[]): string[] {
  const rawList = [primary, ...(extras || [])]
    .map((u) => String(u || '').trim())
    .filter((u) => u.length > 0);

  for (const url of rawList) {
    if (url.length >= 600) {
      throw new Error(
        `Product image URL must be under 600 characters (got ${url.length}). Please upload the photo directly or use a shorter https:// image link.`
      );
    }
    if (
      !url.startsWith('https://') &&
      !url.startsWith('http://') &&
      !url.startsWith('/src/assets/') &&
      !url.startsWith('/assets/')
    ) {
      throw new Error('Product image URLs must start with https:// or http://.');
    }
  }
  return Array.from(new Set(rawList)).slice(0, 6);
}

export async function upsertProductListing(params: {
  id?: string;
  isNew?: boolean;
  previousStatus?: Product['status'];
  previousApprovalStatus?: Product['approvalStatus'];
  farmer: FarmerProfile;
  ownerId: string;
  isAdmin: boolean;
  title: string;
  categorySlug: string;
  subcategory?: string;
  location?: string;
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
}): Promise<string> {
  const productId = params.id || makeSafeId('prod');
  const historyId = makeSafeId('hist');
  const notifId = makeSafeId('ntf');
  const ref = doc(db, 'products', productId);
  const safeImages = sanitizeImageUrls(params.imageUrl, params.images);
  const primaryImage = safeImages[0] || '';
  const wasRejected = params.previousApprovalStatus === 'REJECTED' || params.previousStatus === 'rejected';
  const wasApproved = params.previousApprovalStatus === 'APPROVED' || params.previousStatus === 'active' || params.previousStatus === 'out_of_stock';
  const safeStock = Math.max(0, Math.round(params.stockQty));
  const safeFarmingType: 'organic' | 'conventional' = params.farmingType || (params.organic ? 'organic' : 'conventional');
  const safeOrganic = safeFarmingType === 'organic';

  const resolvedState = String(params.state ?? params.farmer.state ?? '').trim().slice(0, 80);
  const resolvedStateCode = String(params.stateCode ?? params.farmer.stateCode ?? '').trim().slice(0, 10);
  const resolvedDistrict = String(params.district ?? params.farmer.district ?? '').trim().slice(0, 80);
  const resolvedDistrictCode = String(params.districtCode ?? params.farmer.districtCode ?? '').trim().slice(0, 24);
  const resolvedTaluk = String(params.taluk ?? params.farmer.taluk ?? '').trim().slice(0, 80);
  const resolvedVillage = String(params.village ?? params.farmer.village ?? '').trim().slice(0, 100);
  const resolvedPin = String(params.pinCode ?? params.farmer.pinCode ?? '').trim();
  const safePin = resolvedPin && isValidPinCode(resolvedPin) ? resolvedPin : '';
  const safeLat = sanitizeCoord(params.latitude !== undefined ? params.latitude : params.farmer.latitude, -90, 90);
  const safeLng = sanitizeCoord(params.longitude !== undefined ? params.longitude : params.farmer.longitude, -180, 180);
  const safeServiceablePins = sanitizePinList(
    params.serviceablePinCodes !== undefined ? params.serviceablePinCodes : params.farmer.serviceablePinCodes
  );
  const resolvedFarmLocation = String(
    params.farmLocation ||
    formatPublicLocation({
      village: resolvedVillage,
      taluk: resolvedTaluk,
      district: resolvedDistrict,
      state: resolvedState,
    }) ||
    params.location ||
    params.farmer.location ||
    params.farmer.district ||
    'India'
  ).trim().slice(0, 180);
  const safeLocation = String(
    formatPublicLocation({
      village: resolvedVillage,
      district: resolvedDistrict,
      state: resolvedState,
    }) ||
    params.location ||
    params.farmer.location ||
    params.farmer.district ||
    'Tamil Nadu'
  ).trim().slice(0, 120);

  const currentUser = auth.currentUser;
  if (!currentUser) {
    throw new Error('You must be signed in to submit a product listing.');
  }
  if (!currentUser.emailVerified) {
    throw new Error('Please verify your email address (or sign in with Google) before submitting products.');
  }
  // Ensure Firebase Auth ID token carries the latest email_verified claim for Firestore rules
  try {
    const tokenRes = await currentUser.getIdTokenResult();
    if (tokenRes.claims.email_verified !== true) {
      const refreshed = await currentUser.getIdTokenResult(true);
      if (refreshed.claims.email_verified !== true) {
        throw new Error('Your login token does not yet reflect a verified email. Please sign out and sign back in.');
      }
    }
  } catch (tokErr) {
    if (tokErr instanceof Error && tokErr.message.includes('sign out')) {
      throw tokErr;
    }
  }

  const isBootstrappedAdmin =
    (currentUser.email || '').toLowerCase() === BOOTSTRAPPED_ADMIN_EMAIL.toLowerCase();
  let effectiveIsAdmin = isBootstrappedAdmin;
  if (params.isAdmin && !isBootstrappedAdmin) {
    try {
      const adminSnap = await getDoc(doc(db, 'admins', currentUser.uid));
      effectiveIsAdmin = adminSnap.exists();
    } catch {
      effectiveIsAdmin = false;
    }
    if (!effectiveIsAdmin) {
      throw new Error(
        'Your admin account is missing an authorization record in admins/{uid}. Please ask the platform owner to re-assign your admin role in User Roles.'
      );
    }
  }

  if (!effectiveIsAdmin && currentUser.uid !== params.ownerId) {
    throw new Error('You can only create or edit products under your own farmer account.');
  }

  // Pre-flight check mirrors firestore.rules so farmers see an exact reason before setDoc()
  if (!effectiveIsAdmin) {
    const [userSnap, farmSnap] = await Promise.all([
      getDoc(doc(db, 'users', currentUser.uid)),
      getDoc(doc(db, 'farmerProfiles', params.farmer.id)),
    ]);
    if (!userSnap.exists()) {
      throw new Error('Your farmer account profile could not be found in Firestore. Please complete registration and try again.');
    }
    const userData = userSnap.data() as Partial<UserProfile>;
    if (userData.role !== 'farmer') {
      throw new Error(`Your account role is "${userData.role || 'unknown'}". Only registered farmers can submit farm products.`);
    }
    if (userData.blocked === true || userData.accountStatus === 'deactivated') {
      throw new Error('Your account is currently blocked or deactivated. Please contact support.');
    }
    if (userData.accountStatus === 'pending') {
      throw new Error('Your farmer account status is still pending admin approval. Ask an admin to approve your farm profile before listing products.');
    }
    if (userData.accountStatus && userData.accountStatus !== 'active') {
      throw new Error(`Your farmer account status is "${userData.accountStatus}". Only active accounts can submit products.`);
    }
    if (!farmSnap.exists()) {
      throw new Error('The selected farm profile could not be found. Please register your farm first.');
    }
    const farmData = farmSnap.data() as Partial<FarmerProfile>;
    if (farmData.ownerId !== currentUser.uid) {
      throw new Error('You do not own the selected farm profile.');
    }
    if (farmData.status !== 'approved') {
      throw new Error(`Your farm profile "${farmData.farmName || params.farmer.farmName}" is currently "${farmData.status || 'pending'}". An admin must approve your farm profile before you can publish products.`);
    }
  }

  if (!SAFE_PATH_SEGMENT_RE.test(productId) || !SAFE_PATH_SEGMENT_RE.test(params.farmer.id)) {
    throw new Error('Invalid product or farm identifier. Please refresh and try again.');
  }

  const safeOwnerId = effectiveIsAdmin ? params.ownerId : currentUser.uid;
  const safeTitle = String(params.title || '').trim().slice(0, 120);
  if (safeTitle.length < 2) {
    throw new Error('Product name must be at least 2 characters.');
  }
  const safeCategorySlug = (
    String(params.categorySlug || '')
      .trim()
      .toLowerCase()
      .replace(/[^a-z0-9_-]/g, '-')
      .replace(/-+/g, '-')
      .replace(/^-|-$/g, '')
      .slice(0, 64) || 'vegetables'
  );
  const safeFarmerName = String(params.farmer.farmerName || 'Farmer').trim().slice(0, 100) || 'Farmer';
  const safeFarmName = String(params.farmer.farmName || 'Local Farm').trim().slice(0, 120) || 'Local Farm';
  const safeUnit = String(params.unit || 'kg').trim().slice(0, 30) || 'kg';
  const safeStockUnit = String(params.stockUnit || safeUnit).trim().slice(0, 30) || safeUnit;
  const safePrice = Number.isFinite(Number(params.pricePerUnit))
    ? Math.min(1000000, Math.max(1, Number(params.pricePerUnit)))
    : 1;
  const safeMinOrder = Number.isFinite(Number(params.minOrderQty))
    ? Math.min(1000, Math.max(1, Math.round(Number(params.minOrderQty))))
    : 1;
  const safeThreshold = Number.isFinite(Number(params.lowStockThreshold))
    ? Math.min(10000, Math.max(0, Math.round(Number(params.lowStockThreshold))))
    : 10;
  const safeStockClamped = Number.isFinite(safeStock) ? Math.min(1000000, Math.max(0, Math.round(safeStock))) : 0;
  const safeHarvestDate = String(params.harvestDate || new Date().toISOString().slice(0, 10)).trim().slice(0, 40);
  const safeExpiryDate = String(params.expiryDate || '').trim().slice(0, 40);
  const safeDescription = String(params.description || '').trim().slice(0, 1000);
  const safeSubcategory = String(params.subcategory || '').trim().slice(0, 80);
  const safeQuality = String(params.quality || 'Farm Fresh').trim().slice(0, 60);

  const isUpdate = params.isNew === undefined ? Boolean(params.id) : !params.isNew;

  const nextIsActive = safeStockClamped > 0;
  const nextStatus: Product['status'] = nextIsActive ? 'active' : 'out_of_stock';

  try {
    if (isUpdate) {
      // Farmers publish edits directly — live immediately with no admin approval gate
      await updateDoc(ref, {
        title: safeTitle,
        categorySlug: safeCategorySlug,
        subcategory: safeSubcategory,
        location: safeLocation,
        state: resolvedState,
        stateCode: resolvedStateCode,
        district: resolvedDistrict,
        districtCode: resolvedDistrictCode,
        taluk: resolvedTaluk,
        village: resolvedVillage,
        pinCode: safePin,
        farmLocation: resolvedFarmLocation,
        latitude: safeLat,
        longitude: safeLng,
        serviceablePinCodes: safeServiceablePins,
        description: safeDescription,
        pricePerUnit: safePrice,
        unit: safeUnit,
        minOrderQty: safeMinOrder,
        stockQty: safeStockClamped,
        stockUnit: safeStockUnit,
        lowStockThreshold: safeThreshold,
        quality: safeQuality,
        farmingType: safeFarmingType,
        organic: safeOrganic,
        imageUrl: primaryImage,
        images: safeImages,
        harvestDate: safeHarvestDate,
        expiryDate: safeExpiryDate,
        deliveryAvailable: params.deliveryAvailable ?? true,
        status: nextStatus,
        isActive: nextIsActive,
        approvalStatus: 'APPROVED',
        rejectionReason: '',
        revisionRequest: '',
        updatedAt: serverTimestamp(),
      });
    } else {
      await setDoc(ref, {
        id: productId,
        farmerId: params.farmer.id,
        ownerId: safeOwnerId,
        farmerName: safeFarmerName,
        farmName: safeFarmName,
        location: safeLocation,
        state: resolvedState,
        stateCode: resolvedStateCode,
        district: resolvedDistrict,
        districtCode: resolvedDistrictCode,
        taluk: resolvedTaluk,
        village: resolvedVillage,
        pinCode: safePin,
        farmLocation: resolvedFarmLocation,
        latitude: safeLat,
        longitude: safeLng,
        serviceablePinCodes: safeServiceablePins,
        title: safeTitle,
        categorySlug: safeCategorySlug,
        subcategory: safeSubcategory,
        description: safeDescription,
        pricePerUnit: safePrice,
        unit: safeUnit,
        minOrderQty: safeMinOrder,
        stockQty: safeStockClamped,
        stockUnit: safeStockUnit,
        lowStockThreshold: safeThreshold,
        quality: safeQuality,
        farmingType: safeFarmingType,
        organic: safeOrganic,
        imageUrl: primaryImage,
        images: safeImages,
        harvestDate: safeHarvestDate,
        expiryDate: safeExpiryDate,
        deliveryAvailable: params.deliveryAvailable ?? true,
        rating: 0,
        reviewCount: 0,
        soldCount: 0,
        status: nextStatus,
        isActive: nextIsActive,
        approvalStatus: 'APPROVED',
        rejectionReason: '',
        revisionRequest: '',
        approvedBy: safeOwnerId,
        approvedAt: new Date().toISOString(),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    console.warn('[upsertProductListing] product write rejected', {
      productId,
      isUpdate,
      effectiveIsAdmin,
      ownerId: safeOwnerId,
      farmerId: params.farmer.id,
      farmStatus: params.farmer.status,
      categorySlug: safeCategorySlug,
      imageCount: safeImages.length,
      maxImageUrlLen: Math.max(0, primaryImage.length, ...safeImages.map((u) => u.length)),
      pinCodeValid: !safePin || isValidPinCode(safePin),
      serviceablePinCount: safeServiceablePins.length,
      harvestDateLen: safeHarvestDate.length,
      expiryDateLen: safeExpiryDate.length,
      pricePerUnit: safePrice,
      stockQty: safeStockClamped,
      minOrderQty: safeMinOrder,
      lowStockThreshold: safeThreshold,
      nextStatus,
      nextIsActive,
    });
    handleFirestoreError(error, isUpdate ? OperationType.UPDATE : OperationType.CREATE, `products/${productId}`);
  }

  // Secondary notification/history write runs independently so failures never misattribute to products/{productId}
  if (!isUpdate) {
    try {
      await setDoc(doc(db, 'notifications', notifId), {
        id: notifId,
        userId: safeOwnerId,
        title: 'Product published'.slice(0, 120),
        message: `${safeTitle} (₹${safePrice}/${safeUnit}) is now live in the Customer Marketplace.`.slice(0, 400),
        type: 'product_approved',
        read: false,
        orderId: productId,
        createdAt: serverTimestamp(),
      });
    } catch (notifError) {
      console.warn('[upsertProductListing] notification write failed', {
        path: `notifications/${notifId}`,
        error: notifError instanceof Error ? notifError.message : String(notifError),
      });
    }
  } else if (wasRejected || wasApproved) {
    try {
      await setDoc(doc(db, 'productApprovalHistory', historyId), {
        id: historyId,
        productId,
        productTitle: safeTitle,
        farmerId: params.farmer.id,
        farmerOwnerId: safeOwnerId,
        adminId: effectiveIsAdmin ? currentUser.uid : '',
        action: effectiveIsAdmin ? 'approved' : 'resubmitted',
        reason: 'Product updated and published directly to the Customer Marketplace.',
        timestamp: serverTimestamp(),
      });
    } catch (histError) {
      console.warn('[upsertProductListing] history write failed', {
        path: `productApprovalHistory/${historyId}`,
        error: histError instanceof Error ? histError.message : String(histError),
      });
    }
  }

  return productId;
}

export async function adjustProductStock(params: {
  product: Product;
  newQty: number;
  actorId: string;
  reason: 'restock' | 'manual_adjustment';
}): Promise<void> {
  const safeNew = Math.max(0, Math.round(params.newQty));
  const logId = makeSafeId('inv');
  try {
    await runTransaction(db, async (tx) => {
      const prodRef = doc(db, 'products', params.product.id);
      const snap = await tx.get(prodRef);
      if (!snap.exists()) throw new Error('Product no longer exists.');
      const current = snap.data() as Product;
      const diff = safeNew - current.stockQty;
      tx.update(prodRef, {
        stockQty: safeNew,
        isActive: safeNew > 0,
        status: safeNew === 0 ? 'out_of_stock' : 'active',
        updatedAt: serverTimestamp(),
      });
      tx.set(doc(db, 'inventoryLogs', logId), {
        id: logId,
        productId: current.id,
        productTitle: current.title,
        farmerOwnerId: current.ownerId,
        actorId: params.actorId,
        changeQty: diff,
        previousQty: current.stockQty,
        newQty: safeNew,
        reason: params.reason,
        referenceId: 'manual',
        createdAt: serverTimestamp(),
      });
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `products/${params.product.id}`);
  }
}

export async function deleteProductListing(productId: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'products', productId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `products/${productId}`);
  }
}

export async function placeAtomicOrder(params: {
  customerId: string;
  customerName: string;
  productId: string;
  quantity: number;
  deliveryFee: number;
  discountAmount: number;
  couponCode: string;
  commissionPercent: number;
  paymentMethod: 'upi' | 'card' | 'netbanking' | 'cod';
  paymentStatus: 'pending' | 'paid';
  paymentOrderId: string;
  paymentRef: string;
  shippingCity: string;
  shippingAddress: string;
  taxAmount?: number;
  deliveryZone?: string;
  deliveryPinCode?: string;
  marketPriceRef?: number;
  totalWeightKg?: number;
  estimatedDeliveryDate?: string;
}): Promise<OrderRecord> {
  const orderId = makeSafeId('ord');
  const orderNumber = `KH-${Math.floor(100000 + Math.random() * 899999)}`;
  const logId = makeSafeId('inv');
  const farmerNotifId = makeSafeId('ntf');
  const custNotifId = makeSafeId('ntf');

  try {
    let createdOrder: OrderRecord | null = null;
    await runTransaction(db, async (tx) => {
      const prodRef = doc(db, 'products', params.productId);
      const prodSnap = await tx.get(prodRef);
      if (!prodSnap.exists()) {
        throw new Error('Selected product is no longer available.');
      }
      const product = prodSnap.data() as Product;
      if (product.status !== 'active' || product.isActive === false) {
        throw new Error(`${product.title} is currently unavailable.`);
      }
      if (product.stockQty < params.quantity) {
        throw new Error(`Only ${product.stockQty} ${product.unit} left in stock for ${product.title}.`);
      }

      const safeTax = Math.max(0, Math.round((params.taxAmount || 0) * 100) / 100);
      const nextStock = product.stockQty - params.quantity;
      const subtotal = Math.round(product.pricePerUnit * params.quantity * 100) / 100;
      const totalAmount = Math.max(0, Math.round((subtotal + params.deliveryFee + safeTax - params.discountAmount) * 100) / 100);
      const commissionAmount = Math.round(subtotal * (params.commissionPercent / 100) * 100) / 100;

      tx.update(prodRef, {
        stockQty: nextStock,
        soldCount: product.soldCount + params.quantity,
        isActive: nextStock > 0,
        status: nextStock === 0 ? 'out_of_stock' : 'active',
        updatedAt: serverTimestamp(),
      });

      const orderDoc: Record<string, unknown> = {
        id: orderId,
        orderNumber,
        customerId: params.customerId,
        customerName: params.customerName.trim().slice(0, 100) || 'Customer',
        farmerId: product.farmerId,
        farmerOwnerId: product.ownerId,
        farmName: product.farmName,
        productId: product.id,
        productTitle: product.title,
        quantity: params.quantity,
        unitPrice: product.pricePerUnit,
        unit: product.unit,
        subtotal,
        deliveryFee: params.deliveryFee,
        discountAmount: params.discountAmount,
        couponCode: params.couponCode.slice(0, 40),
        totalAmount,
        commissionAmount,
        paymentMethod: params.paymentMethod,
        paymentStatus: params.paymentStatus,
        paymentOrderId: params.paymentOrderId.slice(0, 128),
        paymentRef: params.paymentRef.slice(0, 128),
        status: 'placed' as const,
        shippingCity: params.shippingCity.trim().slice(0, 100),
        shippingAddress: params.shippingAddress.trim().slice(0, 300),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      };
      if (safeTax > 0) orderDoc.taxAmount = safeTax;
      if (params.deliveryZone) orderDoc.deliveryZone = params.deliveryZone.slice(0, 40);
      if (params.deliveryPinCode && isValidPinCode(params.deliveryPinCode)) {
        orderDoc.deliveryPinCode = params.deliveryPinCode;
      }
      if (typeof params.marketPriceRef === 'number' && params.marketPriceRef > 0) {
        orderDoc.marketPriceRef = Math.round(params.marketPriceRef * 100) / 100;
      }
      if (typeof params.totalWeightKg === 'number' && params.totalWeightKg >= 0) {
        orderDoc.totalWeightKg = Math.round(params.totalWeightKg * 100) / 100;
      }
      if (params.estimatedDeliveryDate) {
        orderDoc.estimatedDeliveryDate = params.estimatedDeliveryDate.slice(0, 40);
      }

      tx.set(doc(db, 'orders', orderId), orderDoc);

      tx.set(doc(db, 'inventoryLogs', logId), {
        id: logId,
        productId: product.id,
        productTitle: product.title,
        farmerOwnerId: product.ownerId,
        actorId: params.customerId,
        changeQty: -params.quantity,
        previousQty: product.stockQty,
        newQty: nextStock,
        reason: 'order_deduction',
        referenceId: orderId,
        createdAt: serverTimestamp(),
      });

      tx.set(doc(db, 'notifications', farmerNotifId), {
        id: farmerNotifId,
        userId: product.ownerId,
        title: `New order ${orderNumber}`,
        message: `${params.quantity} ${product.unit} of ${product.title} ordered for ${params.shippingCity}.`,
        type: 'order',
        read: false,
        orderId,
        createdAt: serverTimestamp(),
      });

      tx.set(doc(db, 'notifications', custNotifId), {
        id: custNotifId,
        userId: params.customerId,
        title: `Order ${orderNumber} placed`,
        message: `${product.farmName} has received your order for ${product.title}.`,
        type: 'order',
        read: false,
        orderId,
        createdAt: serverTimestamp(),
      });

      createdOrder = orderDoc as unknown as OrderRecord;
    });

    if (!createdOrder) throw new Error('Order could not be finalized.');
    return createdOrder;
  } catch (error) {
    if (error instanceof Error && (error.message.includes('stock') || error.message.includes('unavailable'))) {
      throw error;
    }
    handleFirestoreError(error, OperationType.WRITE, `orders/${orderId}`);
  }
}

export async function updateOrderStatus(params: {
  order: OrderRecord;
  status: OrderStatus;
  paymentStatus?: 'pending' | 'paid' | 'failed' | 'refunded';
}): Promise<void> {
  const notifId = makeSafeId('ntf');
  try {
    const batch = writeBatch(db);
    const updates: Record<string, unknown> = {
      status: params.status,
      updatedAt: serverTimestamp(),
    };
    if (params.paymentStatus) updates.paymentStatus = params.paymentStatus;
    batch.update(doc(db, 'orders', params.order.id), updates);

    batch.set(doc(db, 'notifications', notifId), {
      id: notifId,
      userId: params.order.customerId,
      title: `Order ${params.order.orderNumber} updated`,
      message: `Status changed to ${params.status.replace(/_/g, ' ')}.`,
      type: 'order',
      read: false,
      orderId: params.order.id,
      createdAt: serverTimestamp(),
    });
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `orders/${params.order.id}`);
  }
}

export async function submitProductReview(params: {
  product: Product;
  customerId: string;
  customerName: string;
  rating: number;
  comment: string;
}): Promise<void> {
  const reviewId = makeSafeId('rev');
  try {
    await runTransaction(db, async (tx) => {
      const prodRef = doc(db, 'products', params.product.id);
      const snap = await tx.get(prodRef);
      if (!snap.exists()) throw new Error('Product not found.');
      const current = snap.data() as Product;
      const nextCount = current.reviewCount + 1;
      const nextRating =
        Math.round((((current.rating * current.reviewCount) + params.rating) / nextCount) * 10) / 10;

      tx.set(doc(db, 'reviews', reviewId), {
        id: reviewId,
        productId: current.id,
        customerId: params.customerId,
        customerName: params.customerName.trim().slice(0, 100) || 'Customer',
        rating: Math.min(5, Math.max(1, Math.round(params.rating))),
        comment: params.comment.trim().slice(0, 600),
        createdAt: serverTimestamp(),
      });
      tx.update(prodRef, {
        reviewCount: nextCount,
        rating: nextRating,
        updatedAt: serverTimestamp(),
      });
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `reviews/${reviewId}`);
  }
}

export async function fetchProductReviews(productId: string) {
  try {
    const q = query(
      collection(db, 'reviews'),
      where('productId', '==', productId),
      orderBy('createdAt', 'desc'),
      limit(20)
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => d.data());
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'reviews');
  }
}

export async function toggleWishlist(uid: string, productId: string, exists: boolean): Promise<void> {
  const ref = doc(db, 'wishlists', uid, 'items', productId);
  try {
    if (exists) {
      await deleteDoc(ref);
    } else {
      await setDoc(ref, {
        productId,
        customerId: uid,
        createdAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `wishlists/${uid}/items/${productId}`);
  }
}

export async function markNotificationRead(notifId: string): Promise<void> {
  try {
    await updateDoc(doc(db, 'notifications', notifId), { read: true });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `notifications/${notifId}`);
  }
}

export async function adminApproveFarmer(
  farmer: FarmerProfile,
  status: 'approved' | 'rejected'
): Promise<void> {
  const notifId = makeSafeId('ntf');
  try {
    const batch = writeBatch(db);
    batch.update(doc(db, 'farmerProfiles', farmer.id), {
      status,
      updatedAt: serverTimestamp(),
    });
    if (status === 'approved') {
      batch.update(doc(db, 'users', farmer.ownerId), {
        role: 'farmer',
        accountStatus: 'active',
        blocked: false,
        updatedAt: serverTimestamp(),
      });
    }
    batch.set(doc(db, 'notifications', notifId), {
      id: notifId,
      userId: farmer.ownerId,
      title: `Farm application ${status}`,
      message: `${farmer.farmName} has been ${status} by platform administration.`,
      type: 'verification',
      read: false,
      orderId: '',
      createdAt: serverTimestamp(),
    });
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `farmerProfiles/${farmer.id}`);
  }
}

export async function adminReviewProduct(params: {
  product: Product;
  adminId: string;
  action: 'APPROVED' | 'REJECTED';
  reason: string;
}): Promise<void> {
  const cleanReason = params.reason.trim().slice(0, 500);
  if (params.action === 'REJECTED' && cleanReason.length < 3) {
    throw new Error('Please provide a clear rejection reason (at least 3 characters).');
  }
  const historyId = makeSafeId('hist');
  const notifId = makeSafeId('ntf');
  try {
    const batch = writeBatch(db);
    const nextStatus =
      params.action === 'APPROVED'
        ? params.product.stockQty <= 0
          ? 'out_of_stock'
          : 'active'
        : 'rejected';

    batch.update(doc(db, 'products', params.product.id), {
      status: nextStatus,
      approvalStatus: params.action,
      rejectionReason: params.action === 'REJECTED' ? cleanReason : '',
      revisionRequest: '',
      approvedBy: params.adminId,
      approvedAt: params.action === 'APPROVED' ? new Date().toISOString() : '',
      updatedAt: serverTimestamp(),
    });

    batch.set(doc(db, 'productApprovalHistory', historyId), {
      id: historyId,
      productId: params.product.id,
      productTitle: params.product.title.slice(0, 120),
      farmerId: params.product.farmerId,
      farmerOwnerId: params.product.ownerId,
      adminId: params.adminId,
      action: params.action === 'APPROVED' ? 'approved' : 'rejected',
      reason: cleanReason || 'Approved by platform administration.',
      timestamp: serverTimestamp(),
    });

    batch.set(doc(db, 'notifications', notifId), {
      id: notifId,
      userId: params.product.ownerId,
      title:
        params.action === 'APPROVED'
          ? `Approved: ${params.product.title}`
          : `Rejected: ${params.product.title}`,
      message:
        params.action === 'APPROVED'
          ? 'Your product is approved and now visible to all customers in the marketplace.'
          : `Reason: ${cleanReason}. Edit and resubmit when ready.`,
      type: params.action === 'APPROVED' ? 'product_approved' : 'product_rejected',
      read: false,
      orderId: params.product.id,
      createdAt: serverTimestamp(),
    });

    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `products/${params.product.id}`);
  }
}

export async function adminRequestProductRevision(params: {
  product: Product;
  adminId: string;
  note: string;
}): Promise<void> {
  const cleanNote = params.note.trim().slice(0, 500);
  if (cleanNote.length < 5) {
    throw new Error('Please explain what price or detail the farmer should revise (at least 5 characters).');
  }
  const historyId = makeSafeId('hist');
  const notifId = makeSafeId('ntf');
  try {
    const batch = writeBatch(db);
    // NOTE: Admin intentionally does NOT modify pricePerUnit or unit — only farmer sets the selling price!
    batch.update(doc(db, 'products', params.product.id), {
      status: 'pending',
      approvalStatus: 'PENDING',
      revisionRequest: cleanNote,
      approvedBy: '',
      approvedAt: '',
      updatedAt: serverTimestamp(),
    });
    batch.set(doc(db, 'productApprovalHistory', historyId), {
      id: historyId,
      productId: params.product.id,
      productTitle: params.product.title.slice(0, 120),
      farmerId: params.product.farmerId,
      farmerOwnerId: params.product.ownerId,
      adminId: params.adminId,
      action: 'revision_requested',
      reason: cleanNote,
      timestamp: serverTimestamp(),
    });
    batch.set(doc(db, 'notifications', notifId), {
      id: notifId,
      userId: params.product.ownerId,
      title: `Revision requested: ${params.product.title}`,
      message: `${cleanNote} (Only you can update and resubmit your selling price.)`,
      type: 'product_revision_requested',
      read: false,
      orderId: params.product.id,
      createdAt: serverTimestamp(),
    });
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `products/${params.product.id}`);
  }
}

export async function adminUpdateProductStatus(
  productId: string,
  status: 'active' | 'rejected' | 'pending' | 'out_of_stock',
  reason?: string
): Promise<void> {
  try {
    const cleanReason = (reason || 'Deactivated by platform administration.').trim().slice(0, 500);
    await updateDoc(doc(db, 'products', productId), {
      status,
      isActive: status === 'active',
      rejectionReason: status === 'rejected' ? cleanReason : '',
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `products/${productId}`);
  }
}

export async function adminSetProductActive(
  product: Pick<Product, 'id' | 'stockQty'>,
  active: boolean,
  reason?: string
): Promise<void> {
  try {
    const nextStatus: Product['status'] = !active
      ? 'rejected'
      : product.stockQty > 0
      ? 'active'
      : 'out_of_stock';
    await updateDoc(doc(db, 'products', product.id), {
      isActive: active && product.stockQty > 0,
      status: nextStatus,
      rejectionReason: active ? '' : (reason || 'Deactivated by platform administration.').trim().slice(0, 500),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `products/${product.id}`);
  }
}

export async function adminActivateLegacyProducts(products: Product[]): Promise<number> {
  const candidates = products.filter(
    (p) => p.status === 'pending' || (p.status === 'active' && p.isActive === undefined)
  );
  if (candidates.length === 0) return 0;
  try {
    const batch = writeBatch(db);
    for (const p of candidates.slice(0, 400)) {
      const hasStock = p.stockQty > 0;
      batch.update(doc(db, 'products', p.id), {
        isActive: hasStock,
        status: hasStock ? 'active' : 'out_of_stock',
        approvalStatus: 'APPROVED',
        rejectionReason: '',
        updatedAt: serverTimestamp(),
      });
    }
    await batch.commit();
    return Math.min(candidates.length, 400);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, 'products');
  }
}

export async function adminAssignUserRole(
  targetUser: UserProfile,
  nextRole: UserRole
): Promise<void> {
  const notifId = makeSafeId('ntf');
  try {
    const batch = writeBatch(db);
    batch.update(doc(db, 'users', targetUser.uid), {
      role: nextRole,
      updatedAt: serverTimestamp(),
    });
    if (nextRole === 'admin') {
      batch.set(doc(db, 'admins', targetUser.uid), {
        uid: targetUser.uid,
        displayName: targetUser.displayName,
        role: 'admin',
        location: targetUser.location,
        blocked: false,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else if (targetUser.role === 'admin') {
      batch.delete(doc(db, 'admins', targetUser.uid));
    }
    batch.set(doc(db, 'notifications', notifId), {
      id: notifId,
      userId: targetUser.uid,
      title: 'Account permissions updated',
      message: `Your account role has been updated to ${nextRole}.`,
      type: 'verification',
      read: false,
      orderId: '',
      createdAt: serverTimestamp(),
    });
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `users/${targetUser.uid}`);
  }
}

export async function fetchProductApprovalHistory(params?: {
  productId?: string;
  farmerOwnerId?: string;
}) {
  try {
    const constraints = [];
    if (params?.productId) {
      constraints.push(where('productId', '==', params.productId));
    }
    if (params?.farmerOwnerId) {
      constraints.push(where('farmerOwnerId', '==', params.farmerOwnerId));
    }
    constraints.push(limit(60));
    const q = query(collection(db, 'productApprovalHistory'), ...constraints);
    const snap = await getDocs(q);
    return snap.docs.map((d) => d.data());
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'productApprovalHistory');
  }
}

export async function adminSaveCategory(cat: Omit<Category, 'createdAt' | 'updatedAt'>): Promise<void> {
  const safeSlug = cat.slug.toLowerCase().replace(/[^a-z0-9_-]/g, '-').slice(0, 64);
  try {
    const ref = doc(db, 'categories', safeSlug);
    const snap = await getDoc(ref);
    if (snap.exists()) {
      await updateDoc(ref, {
        name: cat.name.trim().slice(0, 80),
        description: cat.description.trim().slice(0, 240),
        updatedAt: serverTimestamp(),
      });
    } else {
      await setDoc(ref, {
        slug: safeSlug,
        name: cat.name.trim().slice(0, 80),
        description: cat.description.trim().slice(0, 240),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `categories/${safeSlug}`);
  }
}

export async function adminSaveCoupon(coupon: Omit<Coupon, 'updatedAt'>): Promise<void> {
  const safeCode = coupon.code.toUpperCase().replace(/[^A-Z0-9_-]/g, '').slice(0, 40);
  try {
    await setDoc(doc(db, 'coupons', safeCode), {
      code: safeCode,
      discountPercent: Math.min(80, Math.max(1, Number(coupon.discountPercent))),
      minOrder: Math.max(0, Number(coupon.minOrder)),
      active: coupon.active,
      description: coupon.description.trim().slice(0, 180),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `coupons/${safeCode}`);
  }
}

export async function adminSaveSettings(settings: Omit<PlatformSettings, 'updatedAt'>): Promise<void> {
  try {
    const payload: Record<string, unknown> = {
      commissionPercent: Math.min(40, Math.max(0, Number(settings.commissionPercent))),
      deliveryFee: Math.max(0, Number(settings.deliveryFee)),
      freeDeliveryThreshold: Math.max(0, Number(settings.freeDeliveryThreshold)),
      supportEmail: settings.supportEmail.trim().slice(0, 140),
      updatedAt: serverTimestamp(),
    };
    if (typeof settings.taxPercent === 'number') {
      payload.taxPercent = Math.min(28, Math.max(0, Number(settings.taxPercent)));
    }
    if (typeof settings.localDeliveryFee === 'number') {
      payload.localDeliveryFee = Math.max(0, Number(settings.localDeliveryFee));
    }
    if (typeof settings.nearbyDistrictFee === 'number') {
      payload.nearbyDistrictFee = Math.max(0, Number(settings.nearbyDistrictFee));
    }
    if (typeof settings.otherDistrictFee === 'number') {
      payload.otherDistrictFee = Math.max(0, Number(settings.otherDistrictFee));
    }
    if (typeof settings.longDistanceFee === 'number') {
      payload.longDistanceFee = Math.max(0, Number(settings.longDistanceFee));
    }
    if (typeof settings.weightChargePerKg === 'number') {
      payload.weightChargePerKg = Math.max(0, Number(settings.weightChargePerKg));
    }
    if (typeof settings.localEtaDays === 'number') {
      payload.localEtaDays = Math.min(30, Math.max(1, Math.round(settings.localEtaDays)));
    }
    if (typeof settings.nearbyEtaDays === 'number') {
      payload.nearbyEtaDays = Math.min(30, Math.max(1, Math.round(settings.nearbyEtaDays)));
    }
    if (typeof settings.otherEtaDays === 'number') {
      payload.otherEtaDays = Math.min(30, Math.max(1, Math.round(settings.otherEtaDays)));
    }
    if (typeof settings.longDistanceEtaDays === 'number') {
      payload.longDistanceEtaDays = Math.min(30, Math.max(1, Math.round(settings.longDistanceEtaDays)));
    }
    if (typeof settings.deliveryUnavailablePrefixes === 'string') {
      payload.deliveryUnavailablePrefixes = settings.deliveryUnavailablePrefixes.trim().slice(0, 300);
    }
    await setDoc(doc(db, 'settings', 'platform'), payload);
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, 'settings/platform');
  }
}

export async function adminSaveMarketPrice(
  record: Omit<MarketPriceRecord, 'updatedAt' | 'id'> & { id?: string },
  adminUid: string
): Promise<string> {
  const safeSlug = record.commodityName
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 60);
  const safeUnit = (record.unit || 'kg').toLowerCase().replace(/[^a-z0-9]/g, '').slice(0, 16) || 'kg';
  const docId = record.id || `${safeSlug || 'commodity'}_${safeUnit}`.slice(0, 100);
  const payload: Record<string, unknown> = {
    id: docId,
    commodityName: record.commodityName.trim().slice(0, 100),
    categorySlug: (record.categorySlug || 'vegetables').trim().toLowerCase().replace(/[^a-z0-9_-]/g, '').slice(0, 64),
    unit: (record.unit || 'kg').trim().slice(0, 30),
    marketPrice: Math.max(0.01, Math.round(Number(record.marketPrice) * 100) / 100),
    source: (record.source || 'Admin Verified Mandi Price').trim().slice(0, 100),
    updatedDate: (record.updatedDate || new Date().toISOString().slice(0, 10)).slice(0, 40),
    updatedBy: adminUid.slice(0, 128),
    updatedAt: serverTimestamp(),
  };
  if (typeof record.minPrice === 'number' && record.minPrice > 0) {
    payload.minPrice = Math.round(record.minPrice * 100) / 100;
  }
  if (typeof record.maxPrice === 'number' && record.maxPrice > 0) {
    payload.maxPrice = Math.round(record.maxPrice * 100) / 100;
  }
  if (record.marketName?.trim()) payload.marketName = record.marketName.trim().slice(0, 100);
  if (record.state?.trim()) payload.state = record.state.trim().slice(0, 80);
  if (record.district?.trim()) payload.district = record.district.trim().slice(0, 80);

  try {
    await setDoc(doc(db, 'marketPrices', docId), payload);
    return docId;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `marketPrices/${docId}`);
  }
}

export async function adminDeleteMarketPrice(id: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'marketPrices', id));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `marketPrices/${id}`);
  }
}

export async function adminBulkSyncMarketPrices(
  records: Array<{
    commodityName: string;
    categorySlug?: string;
    unit: string;
    marketPrice: number;
    minPrice?: number;
    maxPrice?: number;
    source: string;
    marketName?: string;
    state?: string;
    district?: string;
    updatedDate: string;
  }>,
  adminUid: string
): Promise<number> {
  if (records.length === 0) return 0;
  const limited = records.slice(0, 60);
  const batch = writeBatch(db);
  let count = 0;

  for (const r of limited) {
    if (!r.commodityName || !Number.isFinite(r.marketPrice) || r.marketPrice <= 0) continue;
    const safeSlug = r.commodityName
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 50);
    const stateSlug = (r.state || 'in')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .slice(0, 20);
    const safeUnit = (r.unit || 'kg').toLowerCase().replace(/[^a-z0-9]/g, '').slice(0, 12) || 'kg';
    const docId = `${safeSlug}_${stateSlug}_${safeUnit}`.replace(/_+/g, '_').slice(0, 100);

    const payload: Record<string, unknown> = {
      id: docId,
      commodityName: r.commodityName.trim().slice(0, 100),
      categorySlug: (r.categorySlug || 'vegetables').trim().toLowerCase().slice(0, 64),
      unit: (r.unit || 'kg').trim().slice(0, 30),
      marketPrice: Math.round(r.marketPrice * 100) / 100,
      source: r.source.trim().slice(0, 100),
      updatedDate: (r.updatedDate || new Date().toISOString().slice(0, 10)).slice(0, 40),
      updatedBy: adminUid.slice(0, 128),
      updatedAt: serverTimestamp(),
    };
    if (typeof r.minPrice === 'number' && r.minPrice > 0) {
      payload.minPrice = Math.round(r.minPrice * 100) / 100;
    }
    if (typeof r.maxPrice === 'number' && r.maxPrice > 0) {
      payload.maxPrice = Math.round(r.maxPrice * 100) / 100;
    }
    if (r.marketName) payload.marketName = r.marketName.trim().slice(0, 100);
    if (r.state) payload.state = r.state.trim().slice(0, 80);
    if (r.district) payload.district = r.district.trim().slice(0, 80);

    batch.set(doc(db, 'marketPrices', docId), payload);
    count += 1;
  }

  try {
    if (count > 0) await batch.commit();
    return count;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, 'marketPrices');
  }
}

export async function adminToggleUserBlocked(user: UserProfile): Promise<void> {
  const nextBlocked = !user.blocked;
  const nextStatus: AccountStatus = nextBlocked ? 'deactivated' : 'active';
  try {
    await updateDoc(doc(db, 'users', user.uid), {
      blocked: nextBlocked,
      accountStatus: nextStatus,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `users/${user.uid}`);
  }
}

export async function adminSetUserAccountStatus(
  targetUser: UserProfile,
  accountStatus: AccountStatus
): Promise<void> {
  const notifId = makeSafeId('ntf');
  try {
    const batch = writeBatch(db);
    batch.update(doc(db, 'users', targetUser.uid), {
      accountStatus,
      blocked: accountStatus === 'deactivated',
      updatedAt: serverTimestamp(),
    });
    batch.set(doc(db, 'notifications', notifId), {
      id: notifId,
      userId: targetUser.uid,
      title:
        accountStatus === 'active'
          ? 'Account activated'
          : accountStatus === 'deactivated'
          ? 'Account deactivated'
          : 'Account pending review',
      message:
        accountStatus === 'active'
          ? 'Your account has been verified and activated by administration.'
          : accountStatus === 'deactivated'
          ? 'Your account has been deactivated by administration. Contact support for help.'
          : 'Your account is pending administrative verification.',
      type: 'verification',
      read: false,
      orderId: '',
      createdAt: serverTimestamp(),
    });
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `users/${targetUser.uid}`);
  }
}

export async function adminCreatePayout(params: {
  farmer: FarmerProfile;
  grossAmount: number;
  commission: number;
}): Promise<void> {
  const id = makeSafeId('pay');
  try {
    await setDoc(doc(db, 'payouts', id), {
      id,
      farmerId: params.farmer.id,
      farmerOwnerId: params.farmer.ownerId,
      farmName: params.farmer.farmName,
      grossAmount: Math.round(params.grossAmount * 100) / 100,
      commission: Math.round(params.commission * 100) / 100,
      netAmount: Math.max(0, Math.round((params.grossAmount - params.commission) * 100) / 100),
      status: 'paid',
      reference: `STL-${Math.floor(100000 + Math.random() * 899999)}`,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `payouts/${id}`);
  }
}

export async function saveAiMessagePair(params: {
  ownerId: string;
  sessionId: string;
  language: 'en' | 'ta';
  userMessage: string;
  assistantReply: string;
}): Promise<void> {
  const sessionRef = doc(db, 'aiSessions', params.sessionId);
  const userMsgId = makeSafeId('msg');
  const botMsgId = makeSafeId('msg');
  try {
    const snap = await getDoc(sessionRef);
    const batch = writeBatch(db);
    if (!snap.exists()) {
      batch.set(sessionRef, {
        id: params.sessionId,
        ownerId: params.ownerId,
        title: params.userMessage.slice(0, 80),
        language: params.language,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else {
      batch.update(sessionRef, {
        language: params.language,
        updatedAt: serverTimestamp(),
      });
    }
    batch.set(doc(db, 'aiSessions', params.sessionId, 'messages', userMsgId), {
      id: userMsgId,
      role: 'user',
      content: params.userMessage.slice(0, 4000),
      language: params.language,
      createdAt: serverTimestamp(),
    });
    batch.set(doc(db, 'aiSessions', params.sessionId, 'messages', botMsgId), {
      id: botMsgId,
      role: 'assistant',
      content: params.assistantReply.slice(0, 4000),
      language: params.language,
      createdAt: serverTimestamp(),
    });
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `aiSessions/${params.sessionId}`);
  }
}

export async function updateFarmProfileDetails(
  farmerId: string,
  updates: {
    ownerId?: string;
    farmName: string;
    farmerName: string;
    country?: string;
    state?: string;
    stateCode?: string;
    district: string;
    districtCode?: string;
    taluk?: string;
    village?: string;
    farmAddress?: string;
    pinCode?: string;
    latitude?: number | null;
    longitude?: number | null;
    serviceablePinCodes?: string[] | string;
    location: string;
    specialty: string;
    bio: string;
    acres: number;
  }
): Promise<void> {
  const cleanPin = (updates.pinCode || '').trim();
  if (cleanPin && !isValidPinCode(cleanPin)) {
    throw new Error('Please enter a valid 6-digit Indian PIN code.');
  }
  const cleanCountry = (updates.country || 'India').trim().slice(0, 60);
  const cleanState = (updates.state || '').trim().slice(0, 80);
  const cleanStateCode = (updates.stateCode || '').trim().slice(0, 10);
  const cleanDistrict = updates.district.trim().slice(0, 80);
  const cleanDistrictCode = (updates.districtCode || '').trim().slice(0, 24);
  const cleanTaluk = (updates.taluk || '').trim().slice(0, 80);
  const cleanVillage = (updates.village || '').trim().slice(0, 100);
  const cleanFarmAddress = (updates.farmAddress || '').trim().slice(0, 300);
  const safeLat = sanitizeCoord(updates.latitude, -90, 90);
  const safeLng = sanitizeCoord(updates.longitude, -180, 180);
  const safeServiceablePins = sanitizePinList(updates.serviceablePinCodes);
  const publicLoc = (
    formatPublicLocation({
      village: cleanVillage,
      district: cleanDistrict,
      state: cleanState,
    }) ||
    updates.location.trim() ||
    cleanDistrict
  ).slice(0, 140);

  try {
    const batch = writeBatch(db);
    // Public farm profile — never write private farmAddress here
    batch.update(doc(db, 'farmerProfiles', farmerId), {
      farmName: updates.farmName.trim().slice(0, 120),
      farmerName: updates.farmerName.trim().slice(0, 100),
      country: cleanCountry,
      state: cleanState,
      stateCode: cleanStateCode,
      district: cleanDistrict,
      districtCode: cleanDistrictCode,
      taluk: cleanTaluk,
      village: cleanVillage,
      pinCode: cleanPin,
      latitude: safeLat,
      longitude: safeLng,
      locationVerified: Boolean(cleanState && cleanDistrict && cleanPin),
      serviceablePinCodes: safeServiceablePins,
      location: publicLoc,
      specialty: updates.specialty.trim().slice(0, 120),
      bio: updates.bio.trim().slice(0, 800),
      acres: Math.max(0.5, Number(updates.acres) || 1),
      updatedAt: serverTimestamp(),
    });
    if (updates.ownerId) {
      batch.update(doc(db, 'users', updates.ownerId), {
        location: publicLoc.slice(0, 120),
        country: cleanCountry,
        state: cleanState,
        stateCode: cleanStateCode,
        district: cleanDistrict,
        districtCode: cleanDistrictCode,
        taluk: cleanTaluk,
        village: cleanVillage,
        farmAddress: cleanFarmAddress,
        pinCode: cleanPin,
        latitude: safeLat,
        longitude: safeLng,
        locationVerified: Boolean(cleanState && cleanDistrict && cleanPin),
        updatedAt: serverTimestamp(),
      });
    }
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `farmerProfiles/${farmerId}`);
  }
}

export async function adminSaveStateRecord(
  record: Omit<IndiaStateDoc, 'updatedAt'>
): Promise<void> {
  const safeId = slugifyLocationId(record.stateId || record.stateName);
  try {
    await setDoc(doc(db, 'states', safeId), {
      stateId: safeId,
      stateName: record.stateName.trim().slice(0, 80),
      stateCode: record.stateCode.trim().toUpperCase().slice(0, 10),
      type: record.type,
      isActive: Boolean(record.isActive),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `states/${safeId}`);
  }
}

export async function adminSaveDistrictRecord(params: {
  districtId?: string;
  districtName: string;
  stateId: string;
  districtCode: string;
  isActive: boolean;
}): Promise<IndiaDistrictDoc> {
  const safeName = params.districtName.trim().slice(0, 80);
  const safeStateId = params.stateId.trim().slice(0, 80);
  const safeId = (params.districtId || makeDistrictId(safeStateId, safeName)).slice(0, 120);
  const payload: Omit<IndiaDistrictDoc, 'updatedAt'> = {
    districtId: safeId,
    districtName: safeName,
    stateId: safeStateId,
    districtCode: params.districtCode.trim().toUpperCase().slice(0, 24),
    isActive: Boolean(params.isActive),
  };
  try {
    await setDoc(doc(db, 'districts', safeId), {
      ...payload,
      updatedAt: serverTimestamp(),
    });
    return payload;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `districts/${safeId}`);
  }
}

export async function adminSaveTalukRecord(params: {
  talukId?: string;
  talukName: string;
  districtId: string;
  isActive: boolean;
}): Promise<IndiaTalukDoc> {
  const safeName = params.talukName.trim().slice(0, 80);
  const safeDistrictId = params.districtId.trim().slice(0, 120);
  const safeId = (params.talukId || makeTalukId(safeDistrictId, safeName)).slice(0, 128);
  const payload: Omit<IndiaTalukDoc, 'updatedAt'> = {
    talukId: safeId,
    talukName: safeName,
    districtId: safeDistrictId,
    isActive: Boolean(params.isActive),
  };
  try {
    await setDoc(doc(db, 'taluks', safeId), {
      ...payload,
      updatedAt: serverTimestamp(),
    });
    return payload;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `taluks/${safeId}`);
  }
}

export async function adminSaveLocationMeta(
  meta: Omit<LocationDbMeta, 'updatedAt'>,
  adminUid: string
): Promise<void> {
  try {
    await setDoc(doc(db, 'settings', 'locations'), {
      version: (meta.version || LOCATION_DB_VERSION).trim().slice(0, 40),
      sourceUrl: (meta.sourceUrl || LOCATION_DB_SOURCE).trim().slice(0, 240),
      lastUpdated: (meta.lastUpdated || LOCATION_DB_UPDATED).trim().slice(0, 40),
      notes: (meta.notes || '').trim().slice(0, 300),
      updatedBy: adminUid,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, 'settings/locations');
  }
}

export async function updateProductPriceAndMoq(
  product: Product,
  pricePerUnit: number,
  minOrderQty: number,
  _isAdmin: boolean
): Promise<void> {
  try {
    const hasStock = product.stockQty > 0;
    const isDeactivated = product.status === 'rejected';
    const nextStatus: Product['status'] = isDeactivated
      ? 'rejected'
      : hasStock
      ? 'active'
      : 'out_of_stock';
    await updateDoc(doc(db, 'products', product.id), {
      pricePerUnit: Math.max(1, Number(pricePerUnit)),
      minOrderQty: Math.max(1, Math.round(minOrderQty)),
      status: nextStatus,
      isActive: !isDeactivated && hasStock,
      approvalStatus: isDeactivated ? 'REJECTED' : 'APPROVED',
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `products/${product.id}`);
  }
}

export async function fetchAllReviews() {
  try {
    const q = query(collection(db, 'reviews'), orderBy('createdAt', 'desc'), limit(50));
    const snap = await getDocs(q);
    return snap.docs.map((d) => d.data());
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'reviews');
  }
}

export async function fetchMyReviews(customerId: string) {
  try {
    const q = query(
      collection(db, 'reviews'),
      where('customerId', '==', customerId),
      orderBy('createdAt', 'desc'),
      limit(40)
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => d.data());
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'reviews');
  }
}

