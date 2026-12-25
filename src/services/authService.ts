import { initializeApp, getApps } from 'firebase/app';
import {
  browserLocalPersistence,
  browserSessionPersistence,
  createUserWithEmailAndPassword,
  getAuth,
  sendEmailVerification,
  sendPasswordResetEmail,
  setPersistence,
  signInWithEmailAndPassword,
  signInWithPopup,
  signOut,
  updateProfile,
  type User,
} from 'firebase/auth';
import {
  doc,
  getDoc,
  serverTimestamp,
  setDoc,
  updateDoc,
  writeBatch,
} from 'firebase/firestore';
import firebaseConfig from '../../firebase-applet-config.json';
import {
  auth,
  BOOTSTRAPPED_ADMIN_EMAIL,
  db,
  googleProvider,
} from '../firebase';
import { formatPublicLocation, isValidPinCode } from '../data/indiaLocations';
import { makeSafeId } from './firestoreService';
import type { UserProfile } from '../types';

export type RegisterableRole = 'farmer' | 'customer';

export interface PasswordStrengthResult {
  score: number; // 0..5
  label: 'Very weak' | 'Weak' | 'Fair' | 'Good' | 'Strong';
  valid: boolean;
  missing: string[];
}

export interface RegistrationPayload {
  role: RegisterableRole;
  fullName: string;
  email: string;
  mobileNumber: string;
  password?: string;
  confirmPassword?: string;
  country: string;
  state: string;
  stateCode: string;
  district: string;
  districtCode: string;
  taluk: string;
  village: string;
  pinCode: string;
  address: string;
  farmName?: string;
  profileImage?: string;
  latitude?: number | null;
  longitude?: number | null;
}

export type LoginResult =
  | { status: 'ok'; user: User; profile: UserProfile }
  | { status: 'unverified'; user: User }
  | { status: 'unregistered'; user: User };

export function isValidEmail(email: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email.trim());
}

export function normalizeIndianMobile(raw: string): string {
  const digits = raw.replace(/\D/g, '');
  if (digits.length === 12 && digits.startsWith('91')) {
    return digits.slice(2);
  }
  if (digits.length === 11 && digits.startsWith('0')) {
    return digits.slice(1);
  }
  return digits.slice(0, 10);
}

export function isValidIndianMobile(raw: string): boolean {
  const normalized = normalizeIndianMobile(raw);
  return /^[6-9][0-9]{9}$/.test(normalized);
}

export function checkPasswordStrength(password: string): PasswordStrengthResult {
  const missing: string[] = [];
  let score = 0;

  if (password.length >= 8) score += 1;
  else missing.push('at least 8 characters');

  if (/[A-Z]/.test(password)) score += 1;
  else missing.push('an uppercase letter');

  if (/[a-z]/.test(password)) score += 1;
  else missing.push('a lowercase letter');

  if (/[0-9]/.test(password)) score += 1;
  else missing.push('a number');

  if (/[^A-Za-z0-9]/.test(password)) score += 1;
  else missing.push('a special character');

  const label: PasswordStrengthResult['label'] =
    score <= 1
      ? 'Very weak'
      : score === 2
      ? 'Weak'
      : score === 3
      ? 'Fair'
      : score === 4
      ? 'Good'
      : 'Strong';

  return {
    score,
    label,
    valid: missing.length === 0,
    missing,
  };
}

export function mapAuthErrorMessage(err: unknown): string {
  const code = (err as { code?: string })?.code || '';
  if (code === 'auth/operation-not-allowed') {
    return 'Email/Password sign-in is not enabled yet in Firebase Authentication. Enable it under Firebase Console → Authentication → Sign-in method, or use Continue with Google.';
  }
  if (
    code === 'auth/invalid-credential' ||
    code === 'auth/wrong-password' ||
    code === 'auth/user-not-found'
  ) {
    return 'Incorrect email or password. If you are new, please register first.';
  }
  if (code === 'auth/email-already-in-use') {
    return 'An account is already registered with this email address. Please sign in instead.';
  }
  if (code === 'auth/weak-password') {
    return 'Password is too weak. Use at least 8 characters with upper/lowercase letters, a number, and a symbol.';
  }
  if (code === 'auth/too-many-requests') {
    return 'Too many attempts. Please wait a minute and try again.';
  }
  if (code === 'auth/popup-closed-by-user') {
    return 'Google sign-in popup was closed before completing.';
  }
  if (code === 'auth/cancelled-popup-request') {
    return 'Another sign-in popup is already open. Please complete or close it and try again.';
  }
  if (code === 'auth/popup-blocked') {
    return 'Your browser blocked the Google sign-in popup. Please allow popups for this site and try again.';
  }
  if (code === 'auth/account-exists-with-different-credential') {
    return 'An account already exists with this email using a different sign-in method. Please sign in with your email and password.';
  }
  if (code === 'auth/unauthorized-domain') {
    return 'This domain is not authorized for Google Sign-In. Add it in Firebase Console → Authentication → Settings → Authorized domains.';
  }
  if (code === 'auth/network-request-failed') {
    return 'Network error while connecting to Firebase Authentication. Please check your internet connection and try again.';
  }
  if (code === 'auth/invalid-email') {
    return 'Please enter a valid email address.';
  }
  return err instanceof Error ? err.message : 'Unable to complete authentication.';
}

function validateRegistrationFields(
  payload: RegistrationPayload,
  requirePassword: boolean
): string {
  if (payload.role !== 'farmer' && payload.role !== 'customer') {
    return 'Only Farmer or Customer accounts can be registered publicly.';
  }
  if (payload.fullName.trim().length < 2) {
    return 'Please enter your full name (at least 2 characters).';
  }
  if (!isValidEmail(payload.email)) {
    return 'Please enter a valid email address.';
  }
  const mobile = normalizeIndianMobile(payload.mobileNumber);
  if (!isValidIndianMobile(mobile)) {
    return 'Please enter a valid 10-digit Indian mobile number starting with 6–9.';
  }
  if (requirePassword) {
    const pwd = payload.password || '';
    const strength = checkPasswordStrength(pwd);
    if (!strength.valid) {
      return `Password needs ${strength.missing.join(', ')}.`;
    }
    if (pwd !== (payload.confirmPassword || '')) {
      return 'Passwords do not match.';
    }
  }
  if (!payload.state.trim() || !payload.district.trim()) {
    return 'Please select your State / Union Territory and District.';
  }
  if (payload.taluk.trim().length < 2) {
    return 'Please enter or select your Taluk / Block.';
  }
  if (payload.village.trim().length < 2) {
    return 'Please enter your Village / Town.';
  }
  if (!isValidPinCode(payload.pinCode.trim())) {
    return 'Please enter a valid 6-digit Indian PIN code.';
  }
  if (payload.address.trim().length < 5) {
    return payload.role === 'farmer'
      ? 'Please enter your full farm address.'
      : 'Please enter your delivery address.';
  }
  if (payload.profileImage && payload.profileImage.trim()) {
    const url = payload.profileImage.trim();
    if (!/^https?:\/\//i.test(url)) {
      return 'Profile photo URL must start with http:// or https://.';
    }
  }
  return mobile;
}

async function writeRegisteredUserDocuments(params: {
  uid: string;
  email: string;
  emailVerified: boolean;
  mobile: string;
  payload: RegistrationPayload;
  forceActive?: boolean;
}): Promise<UserProfile> {
  const { uid, email, emailVerified, mobile, payload, forceActive } = params;
  const cleanName = payload.fullName.trim().slice(0, 100);
  const cleanEmail = email.trim().toLowerCase().slice(0, 160);
  const cleanAddress = payload.address.trim().slice(0, 300);
  const cleanPin = payload.pinCode.trim();
  const cleanState = payload.state.trim().slice(0, 80);
  const cleanDistrict = payload.district.trim().slice(0, 80);
  const cleanTaluk = payload.taluk.trim().slice(0, 80);
  const cleanVillage = payload.village.trim().slice(0, 100);
  const cleanFarmName = (payload.farmName || `${cleanName}'s Farm`).trim().slice(0, 120);
  const cleanPhoto = (payload.profileImage || '').trim().slice(0, 400);
  const publicLoc = formatPublicLocation({
    village: cleanVillage,
    taluk: cleanTaluk,
    district: cleanDistrict,
    state: cleanState,
  }).slice(0, 120);

  const accountStatus: UserProfile['accountStatus'] = forceActive
    ? 'active'
    : payload.role === 'farmer'
    ? 'pending'
    : 'active';

  const batch = writeBatch(db);

  batch.set(doc(db, 'registeredMobiles', mobile), {
    uid,
    mobileNumber: mobile,
    createdAt: serverTimestamp(),
  });

  const userDoc: Record<string, unknown> = {
    uid,
    displayName: cleanName,
    fullName: cleanName,
    email: cleanEmail,
    mobileNumber: mobile,
    role: payload.role,
    location: publicLoc || `${cleanDistrict}, ${cleanState}`.slice(0, 120),
    country: (payload.country || 'India').slice(0, 60),
    state: cleanState,
    stateCode: (payload.stateCode || '').slice(0, 10),
    district: cleanDistrict,
    districtCode: (payload.districtCode || '').slice(0, 24),
    taluk: cleanTaluk,
    village: cleanVillage,
    address: cleanAddress,
    farmAddress: payload.role === 'farmer' ? cleanAddress : '',
    farmName: payload.role === 'farmer' ? cleanFarmName : '',
    profileImage: cleanPhoto,
    pinCode: cleanPin,
    latitude: payload.latitude ?? null,
    longitude: payload.longitude ?? null,
    locationVerified: Boolean(cleanState && cleanDistrict && cleanPin),
    emailVerified,
    accountStatus,
    blocked: false,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  batch.set(doc(db, 'users', uid), userDoc);

  batch.set(doc(db, 'users', uid, 'private', 'info'), {
    uid,
    email: cleanEmail,
    phone: mobile,
    address: cleanAddress,
    city: (cleanVillage || cleanDistrict).slice(0, 100),
    postalCode: cleanPin,
    updatedAt: serverTimestamp(),
  });

  if (payload.role === 'farmer') {
    const farmId = makeSafeId('farm');
    batch.set(doc(db, 'farmerProfiles', farmId), {
      id: farmId,
      ownerId: uid,
      farmName: cleanFarmName,
      farmerName: cleanName,
      country: (payload.country || 'India').slice(0, 60),
      state: cleanState,
      stateCode: (payload.stateCode || '').slice(0, 10),
      district: cleanDistrict,
      districtCode: (payload.districtCode || '').slice(0, 24),
      taluk: cleanTaluk,
      village: cleanVillage,
      pinCode: cleanPin,
      latitude: payload.latitude ?? null,
      longitude: payload.longitude ?? null,
      locationVerified: Boolean(cleanState && cleanDistrict && cleanPin),
      serviceablePinCodes: cleanPin ? [cleanPin] : [],
      location: publicLoc || `${cleanDistrict}, ${cleanState}`.slice(0, 140),
      specialty: 'Direct Farm Produce',
      bio: `Registered farmer from ${cleanDistrict}, ${cleanState}.`.slice(0, 800),
      acres: 1,
      rating: 0,
      imageUrl: cleanPhoto || 'https://images.unsplash.com/photo-1500937386664-56d1dfef3854?w=800',
      status: forceActive ? 'approved' : 'pending',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  }

  await batch.commit();

  return {
    uid,
    displayName: cleanName,
    fullName: cleanName,
    email: cleanEmail,
    mobileNumber: mobile,
    role: payload.role,
    location: publicLoc || `${cleanDistrict}, ${cleanState}`.slice(0, 120),
    country: (payload.country || 'India').slice(0, 60),
    state: cleanState,
    stateCode: (payload.stateCode || '').slice(0, 10),
    district: cleanDistrict,
    districtCode: (payload.districtCode || '').slice(0, 24),
    taluk: cleanTaluk,
    village: cleanVillage,
    address: cleanAddress,
    farmAddress: payload.role === 'farmer' ? cleanAddress : '',
    farmName: payload.role === 'farmer' ? cleanFarmName : '',
    profileImage: cleanPhoto,
    pinCode: cleanPin,
    latitude: payload.latitude ?? null,
    longitude: payload.longitude ?? null,
    locationVerified: Boolean(cleanState && cleanDistrict && cleanPin),
    emailVerified,
    accountStatus,
    blocked: false,
  };
}

export async function ensureBootstrappedAdminDoc(user: User): Promise<UserProfile> {
  const email = (user.email || '').toLowerCase();
  if (email !== BOOTSTRAPPED_ADMIN_EMAIL.toLowerCase()) {
    throw new Error('Unauthorized admin bootstrap attempt.');
  }
  const userRef = doc(db, 'users', user.uid);
  const snap = await getDoc(userRef);
  if (snap.exists()) {
    return snap.data() as UserProfile;
  }

  const displayName = (user.displayName || 'Platform Administrator').slice(0, 100);
  const batch = writeBatch(db);
  batch.set(userRef, {
    uid: user.uid,
    displayName,
    fullName: displayName,
    email: email.slice(0, 160),
    mobileNumber: '',
    role: 'admin',
    location: 'Chennai, Tamil Nadu',
    emailVerified: user.emailVerified,
    accountStatus: 'active',
    blocked: false,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });
  batch.set(doc(db, 'users', user.uid, 'private', 'info'), {
    uid: user.uid,
    email: email.slice(0, 160),
    phone: '',
    address: '',
    city: 'Chennai',
    postalCode: '',
    updatedAt: serverTimestamp(),
  });
  batch.set(doc(db, 'admins', user.uid), {
    uid: user.uid,
    displayName,
    role: 'admin',
    location: 'Chennai, Tamil Nadu',
    blocked: false,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });
  await batch.commit();

  return {
    uid: user.uid,
    displayName,
    fullName: displayName,
    email,
    role: 'admin',
    location: 'Chennai, Tamil Nadu',
    emailVerified: user.emailVerified,
    accountStatus: 'active',
    blocked: false,
  };
}

export async function registerUserAccount(
  payload: RegistrationPayload
): Promise<{ email: string; role: RegisterableRole }> {
  const validated = validateRegistrationFields(payload, true);
  if (!isValidIndianMobile(validated)) {
    throw new Error(validated);
  }
  const mobile = validated;
  const email = payload.email.trim().toLowerCase();

  const cred = await createUserWithEmailAndPassword(auth, email, payload.password!);

  try {
    const mobileSnap = await getDoc(doc(db, 'registeredMobiles', mobile));
    if (mobileSnap.exists()) {
      await cred.user.delete();
      throw new Error(
        'This mobile number is already registered with another account. Please sign in or use a different mobile number.'
      );
    }

    await updateProfile(cred.user, {
      displayName: payload.fullName.trim().slice(0, 100),
      photoURL: payload.profileImage?.trim() || undefined,
    });

    await writeRegisteredUserDocuments({
      uid: cred.user.uid,
      email,
      emailVerified: false,
      mobile,
      payload,
    });

    await sendEmailVerification(cred.user);
    await signOut(auth);

    return { email, role: payload.role };
  } catch (err) {
    // Clean up Auth user if Firestore registration failed before completing
    if (auth.currentUser && auth.currentUser.uid === cred.user.uid) {
      const mobileCheckMsg = err instanceof Error ? err.message : '';
      if (!mobileCheckMsg.includes('already registered with another account')) {
        try {
          await cred.user.delete();
        } catch {
          await signOut(auth);
        }
      }
    }
    throw err;
  }
}

export async function completeGoogleRegistration(
  user: User,
  payload: Omit<RegistrationPayload, 'email' | 'password' | 'confirmPassword'>
): Promise<UserProfile> {
  const email = (user.email || '').trim().toLowerCase();
  const fullPayload: RegistrationPayload = {
    ...payload,
    email,
  };
  const validated = validateRegistrationFields(fullPayload, false);
  if (!isValidIndianMobile(validated)) {
    throw new Error(validated);
  }
  const mobile = validated;

  const mobileSnap = await getDoc(doc(db, 'registeredMobiles', mobile));
  if (mobileSnap.exists() && mobileSnap.data()?.uid !== user.uid) {
    throw new Error(
      'This mobile number is already registered with another account. Please use a different mobile number.'
    );
  }

  const profile = await writeRegisteredUserDocuments({
    uid: user.uid,
    email,
    emailVerified: user.emailVerified,
    mobile,
    payload: fullPayload,
  });

  if (payload.fullName.trim() && payload.fullName.trim() !== user.displayName) {
    try {
      await updateProfile(user, { displayName: payload.fullName.trim().slice(0, 100) });
    } catch {
      // Non-fatal
    }
  }

  return profile;
}

export async function loginWithEmailPassword(params: {
  email: string;
  password: string;
  rememberMe: boolean;
}): Promise<LoginResult> {
  const email = params.email.trim().toLowerCase();
  if (!isValidEmail(email)) {
    throw new Error('Please enter a valid email address.');
  }
  if (!params.password) {
    throw new Error('Please enter your password.');
  }

  await setPersistence(
    auth,
    params.rememberMe ? browserLocalPersistence : browserSessionPersistence
  );

  const cred = await signInWithEmailAndPassword(auth, email, params.password);
  const user = cred.user;

  if (!user.emailVerified) {
    return { status: 'unverified', user };
  }

  const userSnap = await getDoc(doc(db, 'users', user.uid));
  if (!userSnap.exists()) {
    if (email === BOOTSTRAPPED_ADMIN_EMAIL.toLowerCase()) {
      const adminProfile = await ensureBootstrappedAdminDoc(user);
      return { status: 'ok', user, profile: adminProfile };
    }
    await signOut(auth);
    throw new Error(
      'No registered account profile found. Please register as a Farmer or Customer first.'
    );
  }

  const profile = userSnap.data() as UserProfile;
  if (profile.blocked || profile.accountStatus === 'deactivated') {
    await signOut(auth);
    throw new Error(
      'Your account has been deactivated by platform administration. Please contact support.'
    );
  }

  if (profile.emailVerified !== true) {
    try {
      await updateDoc(doc(db, 'users', user.uid), {
        emailVerified: true,
        updatedAt: serverTimestamp(),
      });
      profile.emailVerified = true;
    } catch {
      // Non-fatal sync
    }
  }

  return { status: 'ok', user, profile };
}

export async function loginWithGoogle(rememberMe: boolean): Promise<LoginResult> {
  await setPersistence(
    auth,
    rememberMe ? browserLocalPersistence : browserSessionPersistence
  );

  const cred = await signInWithPopup(auth, googleProvider);
  const user = cred.user;
  const email = (user.email || '').trim().toLowerCase();

  const userSnap = await getDoc(doc(db, 'users', user.uid));
  if (!userSnap.exists()) {
    if (email === BOOTSTRAPPED_ADMIN_EMAIL.toLowerCase()) {
      const adminProfile = await ensureBootstrappedAdminDoc(user);
      return { status: 'ok', user, profile: adminProfile };
    }
    // DO NOT auto-create user documents on login! Redirect to registration completion.
    return { status: 'unregistered', user };
  }

  const profile = userSnap.data() as UserProfile;
  if (profile.blocked || profile.accountStatus === 'deactivated') {
    await signOut(auth);
    throw new Error(
      'Your account has been deactivated by platform administration. Please contact support.'
    );
  }

  return { status: 'ok', user, profile };
}

export async function sendResetPasswordLink(email: string): Promise<void> {
  const clean = email.trim().toLowerCase();
  if (!isValidEmail(clean)) {
    throw new Error('Please enter a valid email address.');
  }
  await sendPasswordResetEmail(auth, clean);
}

function getSecondaryAuth() {
  const existing = getApps().find((a) => a.name === 'AdminProvisioning');
  const secondaryApp =
    existing || initializeApp(firebaseConfig, 'AdminProvisioning');
  return getAuth(secondaryApp);
}

export async function adminProvisionUserAccount(
  payload: RegistrationPayload & { activateImmediately?: boolean }
): Promise<UserProfile> {
  const validated = validateRegistrationFields(payload, true);
  if (!isValidIndianMobile(validated)) {
    throw new Error(validated);
  }
  const mobile = validated;
  const email = payload.email.trim().toLowerCase();

  const mobileSnap = await getDoc(doc(db, 'registeredMobiles', mobile));
  if (mobileSnap.exists()) {
    throw new Error('This mobile number is already registered.');
  }

  const secondaryAuth = getSecondaryAuth();
  const cred = await createUserWithEmailAndPassword(
    secondaryAuth,
    email,
    payload.password!
  );

  try {
    await updateProfile(cred.user, {
      displayName: payload.fullName.trim().slice(0, 100),
    });
    await sendEmailVerification(cred.user);

    const profile = await writeRegisteredUserDocuments({
      uid: cred.user.uid,
      email,
      emailVerified: false,
      mobile,
      payload,
      forceActive: payload.activateImmediately ?? true,
    });

    await signOut(secondaryAuth);
    return profile;
  } catch (err) {
    try {
      await cred.user.delete();
    } catch {
      await signOut(secondaryAuth);
    }
    throw err;
  }
}
