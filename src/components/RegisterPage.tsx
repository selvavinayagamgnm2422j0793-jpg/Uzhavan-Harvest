import React, { Suspense, lazy, useEffect, useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  Eye,
  EyeOff,
  Image as ImageIcon,
  Leaf,
  Lock,
  Mail,
  Phone,
  ShieldCheck,
  ShoppingBag,
  Sprout,
  User as UserIcon,
} from 'lucide-react';
import type { User } from 'firebase/auth';
import {
  checkPasswordStrength,
  completeGoogleRegistration,
  loginWithGoogle,
  mapAuthErrorMessage,
  normalizeIndianMobile,
  registerUserAccount,
  type RegisterableRole,
} from '../services/authService';
import { GoogleAuthButton } from './GoogleAuthButton';
import { IndiaLocationPicker, type LocationValue } from './IndiaLocationPicker';
import type { MergedIndiaLocations } from '../data/indiaLocations';
import type { UserProfile } from '../types';

const LoginFarmCanvas = lazy(() => import('./three/LoginFarmCanvas'));

interface RegisterPageProps {
  indiaLocations: MergedIndiaLocations;
  pendingGoogleUser?: User | null;
  onStartGoogleAuth?: (googleUser: User) => void;
  onExistingGoogleAccount?: (profile: UserProfile, googleUser: User) => void;
  onCancelGoogleRegistration?: () => Promise<void>;
  onEmailRegistrationComplete: (email: string, role: RegisterableRole) => void;
  onGoogleRegistrationComplete: (profile: UserProfile, user: User) => void;
  onNavigateLogin: () => void;
}

const EMPTY_LOCATION: LocationValue = {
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
};

export const RegisterPage: React.FC<RegisterPageProps> = ({
  indiaLocations,
  pendingGoogleUser,
  onStartGoogleAuth,
  onExistingGoogleAccount,
  onCancelGoogleRegistration,
  onEmailRegistrationComplete,
  onGoogleRegistrationComplete,
  onNavigateLogin,
}) => {
  const isGoogleMode = Boolean(pendingGoogleUser);
  const [role, setRole] = useState<RegisterableRole | null>(null);
  const [fullName, setFullName] = useState(pendingGoogleUser?.displayName || '');
  const [email, setEmail] = useState(pendingGoogleUser?.email || '');
  const [mobileNumber, setMobileNumber] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPwd, setShowPwd] = useState(false);
  const [showConfirmPwd, setShowConfirmPwd] = useState(false);
  const [farmName, setFarmName] = useState('');
  const [profileImage, setProfileImage] = useState(pendingGoogleUser?.photoURL || '');
  const [location, setLocation] = useState<LocationValue>(EMPTY_LOCATION);
  const [busy, setBusy] = useState(false);
  const [googleBusy, setGoogleBusy] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (pendingGoogleUser) {
      setFullName((prev) => pendingGoogleUser.displayName || prev);
      setEmail(pendingGoogleUser.email || '');
      if (pendingGoogleUser.photoURL) {
        setProfileImage(pendingGoogleUser.photoURL);
      }
    }
  }, [pendingGoogleUser]);

  const pwdStrength = checkPasswordStrength(password);

  const handleGoogleRegister = async () => {
    setError('');
    setGoogleBusy(true);
    try {
      const result = await loginWithGoogle(true);
      if (result.status === 'ok') {
        if (onExistingGoogleAccount) {
          onExistingGoogleAccount(result.profile, result.user);
        } else {
          onGoogleRegistrationComplete(result.profile, result.user);
        }
        return;
      }
      if (result.status === 'unregistered') {
        onStartGoogleAuth?.(result.user);
        setFullName(result.user.displayName || '');
        setEmail(result.user.email || '');
        if (result.user.photoURL) {
          setProfileImage(result.user.photoURL);
        }
      }
    } catch (err) {
      setError(mapAuthErrorMessage(err));
    } finally {
      setGoogleBusy(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!role) return;
    setError('');
    setBusy(true);
    try {
      const normalizedMobile = normalizeIndianMobile(mobileNumber);
      const basePayload = {
        role,
        fullName,
        mobileNumber: normalizedMobile,
        country: 'India',
        state: location.state,
        stateCode: location.stateCode,
        district: location.district,
        districtCode: location.districtCode,
        taluk: location.taluk,
        village: location.village,
        pinCode: location.pinCode,
        address: location.farmAddress || '',
        farmName: role === 'farmer' ? farmName : undefined,
        profileImage: profileImage || pendingGoogleUser?.photoURL || undefined,
        latitude: location.latitude ?? null,
        longitude: location.longitude ?? null,
      };

      if (isGoogleMode && pendingGoogleUser) {
        const profile = await completeGoogleRegistration(pendingGoogleUser, basePayload);
        onGoogleRegistrationComplete(profile, pendingGoogleUser);
      } else {
        const result = await registerUserAccount({
          ...basePayload,
          email,
          password,
          confirmPassword,
        });
        onEmailRegistrationComplete(result.email, result.role);
      }
    } catch (err) {
      setError(mapAuthErrorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  const strengthColor =
    pwdStrength.score <= 1
      ? 'bg-[#D92D20]'
      : pwdStrength.score === 2
      ? 'bg-[#F79009]'
      : pwdStrength.score === 3
      ? 'bg-[#EAAA08]'
      : pwdStrength.score === 4
      ? 'bg-[#4E8C5B]'
      : 'bg-[#1E5631]';

  return (
    <div className="relative min-h-[calc(100vh-4rem)] w-full flex items-center justify-center overflow-hidden bg-[#EDF2EA] px-4 py-10">
      <Suspense fallback={<div className="absolute inset-0 bg-[#EDF2EA]" />}>
        <LoginFarmCanvas />
      </Suspense>

      <motion.div
        initial={{ opacity: 0, y: 18 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.35, ease: [0.16, 1, 0.3, 1] }}
        className="relative z-10 w-full max-w-2xl bg-white border border-[#E3E6DF] rounded-2xl shadow-lg p-6 sm:p-9 space-y-6"
      >
        <div className="text-center space-y-2">
          <div className="w-11 h-11 rounded-full bg-[#EAF2EC] text-[#1E5631] flex items-center justify-center mx-auto">
            <Leaf className="w-5 h-5" />
          </div>
          <h1 className="font-display text-2xl sm:text-3xl font-semibold text-[#18221B]">
            {isGoogleMode ? 'Complete Your Registration' : 'Create Your Account'}
          </h1>
          <p className="text-xs sm:text-sm text-[#56635A] max-w-lg mx-auto">
            {isGoogleMode
              ? `Choose Farmer or Customer and complete your address details to finish creating your Uzhavan Harvest account.`
              : 'New to Uzhavan Harvest? Register as a Farmer or Customer first, then sign in to access your personalized dashboard.'}
          </p>
        </div>

        {isGoogleMode && pendingGoogleUser && (
          <div className="flex items-center gap-3 rounded-xl bg-[#EAF2EC] border border-[#C6DBC9] p-3">
            {pendingGoogleUser.photoURL ? (
              <img
                src={pendingGoogleUser.photoURL}
                alt={pendingGoogleUser.displayName || 'Google profile'}
                referrerPolicy="no-referrer"
                className="w-10 h-10 rounded-full object-cover border border-white shadow-sm shrink-0"
              />
            ) : (
              <div className="w-10 h-10 rounded-full bg-[#1E5631] text-white font-semibold text-sm flex items-center justify-center shrink-0">
                {(pendingGoogleUser.displayName || pendingGoogleUser.email || 'U')[0].toUpperCase()}
              </div>
            )}
            <div className="min-w-0 flex-1">
              <p className="text-sm font-semibold text-[#18221B] truncate">
                {pendingGoogleUser.displayName || 'Google Account'}
              </p>
              <p className="text-xs text-[#56635A] truncate">{pendingGoogleUser.email}</p>
            </div>
            <span className="text-[11px] font-semibold text-[#1E5631] bg-white border border-[#C6DBC9] px-2.5 py-1 rounded-full shrink-0">
              Google Verified
            </span>
          </div>
        )}

        <AnimatePresence mode="wait">
          {!role ? (
            <motion.div
              key="role-picker"
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -10 }}
              transition={{ duration: 0.2 }}
              className="space-y-5"
            >
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <button
                  type="button"
                  onClick={() => {
                    setRole('farmer');
                    setError('');
                  }}
                  className="group text-left p-6 rounded-2xl border-2 border-[#E3E6DF] bg-[#F8F8F5] hover:border-[#1E5631] hover:bg-[#EAF2EC]/50 transition-all cursor-pointer space-y-3"
                >
                  <div className="w-12 h-12 rounded-xl bg-[#1E5631] text-white flex items-center justify-center group-hover:scale-105 transition-transform">
                    <Sprout className="w-6 h-6" />
                  </div>
                  <div className="space-y-1">
                    <h2 className="text-lg font-semibold text-[#18221B] flex items-center justify-between">
                      <span>Register as Farmer</span>
                      <ArrowRight className="w-4 h-4 text-[#1E5631] opacity-70 group-hover:translate-x-1 transition-transform" />
                    </h2>
                    <p className="text-xs text-[#56635A] leading-relaxed">
                      List your farm harvest, set your own prices, manage inventory, and sell directly to buyers after admin verification.
                    </p>
                  </div>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setRole('customer');
                    setError('');
                  }}
                  className="group text-left p-6 rounded-2xl border-2 border-[#E3E6DF] bg-[#F8F8F5] hover:border-[#1E5631] hover:bg-[#EAF2EC]/50 transition-all cursor-pointer space-y-3"
                >
                  <div className="w-12 h-12 rounded-xl bg-[#2E6B42] text-white flex items-center justify-center group-hover:scale-105 transition-transform">
                    <ShoppingBag className="w-6 h-6" />
                  </div>
                  <div className="space-y-1">
                    <h2 className="text-lg font-semibold text-[#18221B] flex items-center justify-between">
                      <span>Register as Customer</span>
                      <ArrowRight className="w-4 h-4 text-[#1E5631] opacity-70 group-hover:translate-x-1 transition-transform" />
                    </h2>
                    <p className="text-xs text-[#56635A] leading-relaxed">
                      Discover verified fresh produce from farms across India, filter by your district or PIN code, and track every order.
                    </p>
                  </div>
                </button>
              </div>

              {!isGoogleMode && (
                <div className="space-y-3 pt-1">
                  <div className="relative">
                    <div className="absolute inset-0 flex items-center">
                      <div className="w-full border-t border-[#E3E6DF]" />
                    </div>
                    <div className="relative flex justify-center text-[11px] uppercase tracking-wider">
                      <span className="bg-white px-2.5 text-[#86928A]">or register quickly</span>
                    </div>
                  </div>
                  <GoogleAuthButton
                    label="Continue with Google"
                    loadingLabel="Connecting Google account..."
                    loading={googleBusy}
                    disabled={busy}
                    onClick={() => void handleGoogleRegister()}
                  />
                  {error && (
                    <p className="text-xs text-[#B42318] bg-[#FEF3F2] border border-[#FECDCA] rounded-lg px-3.5 py-2.5">
                      {error}
                    </p>
                  )}
                </div>
              )}

              <p className="text-[11px] text-[#56635A] flex items-start gap-2 bg-[#F8F8F5] border border-[#E3E6DF] rounded-xl px-3.5 py-2.5">
                <ShieldCheck className="w-4 h-4 text-[#1E5631] shrink-0 mt-0.5" />
                <span>
                  Administrator accounts cannot be created publicly. Only existing platform administrators can authorize Admin permissions.
                </span>
              </p>
            </motion.div>
          ) : (
            <motion.form
              key={`form-${role}`}
              initial={{ opacity: 0, x: 10 }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0, x: -10 }}
              transition={{ duration: 0.2 }}
              onSubmit={handleSubmit}
              className="space-y-5"
            >
              <div className="flex items-center justify-between pb-3 border-b border-[#E3E6DF]">
                <button
                  type="button"
                  onClick={() => {
                    setRole(null);
                    setError('');
                  }}
                  className="inline-flex items-center gap-1.5 text-xs font-medium text-[#56635A] hover:text-[#18221B] cursor-pointer"
                >
                  <ArrowLeft className="w-3.5 h-3.5" />
                  <span>Change account type</span>
                </button>
                <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-semibold bg-[#EAF2EC] text-[#1E5631]">
                  {role === 'farmer' ? (
                    <>
                      <Sprout className="w-3.5 h-3.5" />
                      Farmer Registration
                    </>
                  ) : (
                    <>
                      <ShoppingBag className="w-3.5 h-3.5" />
                      Customer Registration
                    </>
                  )}
                </span>
              </div>

              {!isGoogleMode && (
                <div className="space-y-3">
                  <GoogleAuthButton
                    label="Continue with Google"
                    loadingLabel="Connecting Google account..."
                    loading={googleBusy}
                    disabled={busy}
                    onClick={() => void handleGoogleRegister()}
                  />
                  <div className="relative">
                    <div className="absolute inset-0 flex items-center">
                      <div className="w-full border-t border-[#E3E6DF]" />
                    </div>
                    <div className="relative flex justify-center text-[11px] uppercase tracking-wider">
                      <span className="bg-white px-2.5 text-[#86928A]">or register with email</span>
                    </div>
                  </div>
                </div>
              )}

              {/* Account Identity */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <label className="block space-y-1 text-xs font-medium text-[#18221B]">
                  <span>
                    Full Name <span className="text-[#B42318]">*</span>
                  </span>
                  <div className="relative">
                    <UserIcon className="w-4 h-4 text-[#86928A] absolute left-3 top-1/2 -translate-y-1/2" />
                    <input
                      required
                      minLength={2}
                      maxLength={100}
                      value={fullName}
                      onChange={(e) => setFullName(e.target.value)}
                      placeholder="Your full name"
                      className="w-full pl-9 pr-3 py-2.5 text-sm border border-[#E3E6DF] rounded-lg font-normal"
                    />
                  </div>
                </label>

                <label className="block space-y-1 text-xs font-medium text-[#18221B]">
                  <span>
                    Email Address <span className="text-[#B42318]">*</span>
                  </span>
                  <div className="relative">
                    <Mail className="w-4 h-4 text-[#86928A] absolute left-3 top-1/2 -translate-y-1/2" />
                    <input
                      type="email"
                      required
                      readOnly={isGoogleMode}
                      autoComplete="email"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="you@example.com"
                      className={`w-full pl-9 pr-3 py-2.5 text-sm border border-[#E3E6DF] rounded-lg font-normal ${
                        isGoogleMode ? 'bg-[#F8F8F5] text-[#56635A]' : ''
                      }`}
                    />
                  </div>
                </label>

                <label className="block space-y-1 text-xs font-medium text-[#18221B]">
                  <span>
                    Mobile Number (India) <span className="text-[#B42318]">*</span>
                  </span>
                  <div className="relative">
                    <Phone className="w-4 h-4 text-[#86928A] absolute left-3 top-1/2 -translate-y-1/2" />
                    <input
                      type="tel"
                      required
                      inputMode="numeric"
                      maxLength={14}
                      value={mobileNumber}
                      onChange={(e) => setMobileNumber(e.target.value.replace(/[^\d+\s-]/g, ''))}
                      placeholder="10-digit mobile (e.g. 9876543210)"
                      className="w-full pl-9 pr-3 py-2.5 text-sm border border-[#E3E6DF] rounded-lg font-normal"
                    />
                  </div>
                </label>

                {role === 'farmer' && (
                  <label className="block space-y-1 text-xs font-medium text-[#18221B]">
                    <span>Farm Name (optional)</span>
                    <input
                      maxLength={120}
                      value={farmName}
                      onChange={(e) => setFarmName(e.target.value)}
                      placeholder="e.g. Green Valley Organic Farm"
                      className="w-full px-3 py-2.5 text-sm border border-[#E3E6DF] rounded-lg font-normal"
                    />
                  </label>
                )}
              </div>

              {role === 'farmer' && (
                <label className="block space-y-1 text-xs font-medium text-[#18221B]">
                  <span>Profile / Farm Photo URL (optional)</span>
                  <div className="relative">
                    <ImageIcon className="w-4 h-4 text-[#86928A] absolute left-3 top-1/2 -translate-y-1/2" />
                    <input
                      type="url"
                      maxLength={400}
                      value={profileImage}
                      onChange={(e) => setProfileImage(e.target.value)}
                      placeholder="https://example.com/my-farm.jpg"
                      className="w-full pl-9 pr-3 py-2.5 text-sm border border-[#E3E6DF] rounded-lg font-normal"
                    />
                  </div>
                </label>
              )}

              {/* Password Fields (hidden in Google completion mode) */}
              {!isGoogleMode && (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div className="space-y-1.5">
                    <label className="block space-y-1 text-xs font-medium text-[#18221B]">
                      <span>
                        Password <span className="text-[#B42318]">*</span>
                      </span>
                      <div className="relative">
                        <Lock className="w-4 h-4 text-[#86928A] absolute left-3 top-1/2 -translate-y-1/2" />
                        <input
                          type={showPwd ? 'text' : 'password'}
                          required
                          autoComplete="new-password"
                          value={password}
                          onChange={(e) => setPassword(e.target.value)}
                          placeholder="Create strong password"
                          className="w-full pl-9 pr-10 py-2.5 text-sm border border-[#E3E6DF] rounded-lg font-normal"
                        />
                        <button
                          type="button"
                          onClick={() => setShowPwd((v) => !v)}
                          aria-label={showPwd ? 'Hide password' : 'Show password'}
                          className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[#6A766E] hover:text-[#18221B] cursor-pointer"
                        >
                          {showPwd ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                        </button>
                      </div>
                    </label>
                    {password && (
                      <div className="space-y-1">
                        <div className="flex items-center gap-1">
                          {[1, 2, 3, 4, 5].map((lvl) => (
                            <span
                              key={lvl}
                              className={`h-1 flex-1 rounded-full transition-colors ${
                                pwdStrength.score >= lvl ? strengthColor : 'bg-[#E3E6DF]'
                              }`}
                            />
                          ))}
                        </div>
                        <p className="text-[11px] text-[#56635A]">
                          Strength: <strong className="text-[#18221B]">{pwdStrength.label}</strong>
                          {!pwdStrength.valid && ` — add ${pwdStrength.missing[0]}`}
                        </p>
                      </div>
                    )}
                  </div>

                  <label className="block space-y-1 text-xs font-medium text-[#18221B]">
                    <span>
                      Confirm Password <span className="text-[#B42318]">*</span>
                    </span>
                    <div className="relative">
                      <Lock className="w-4 h-4 text-[#86928A] absolute left-3 top-1/2 -translate-y-1/2" />
                      <input
                        type={showConfirmPwd ? 'text' : 'password'}
                        required
                        autoComplete="new-password"
                        value={confirmPassword}
                        onChange={(e) => setConfirmPassword(e.target.value)}
                        placeholder="Re-enter password"
                        className="w-full pl-9 pr-10 py-2.5 text-sm border border-[#E3E6DF] rounded-lg font-normal"
                      />
                      <button
                        type="button"
                        onClick={() => setShowConfirmPwd((v) => !v)}
                        aria-label={showConfirmPwd ? 'Hide password' : 'Show password'}
                        className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[#6A766E] hover:text-[#18221B] cursor-pointer"
                      >
                        {showConfirmPwd ? (
                          <EyeOff className="w-4 h-4" />
                        ) : (
                          <Eye className="w-4 h-4" />
                        )}
                      </button>
                    </div>
                  </label>
                </div>
              )}

              {/* India Administrative Location Picker */}
              <div className="pt-2 border-t border-[#E3E6DF] space-y-3">
                <div className="flex items-center justify-between">
                  <h3 className="text-xs font-semibold uppercase tracking-wider text-[#1E5631]">
                    {role === 'farmer' ? 'Farm Location Details' : 'Delivery Location Details'}
                  </h3>
                  <span className="text-[11px] text-[#6A766E]">All India • 28 States &amp; 8 UTs</span>
                </div>
                <IndiaLocationPicker
                  locations={indiaLocations}
                  value={location}
                  onChange={setLocation}
                  showAddress={true}
                  showCoordinates={false}
                  showServiceablePins={false}
                  required={true}
                />
              </div>

              {role === 'farmer' && (
                <p className="text-[11px] text-[#1E5631] bg-[#EAF2EC] border border-[#C6DBC9] rounded-xl px-3.5 py-2.5 flex items-start gap-2">
                  <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
                  <span>
                    Farmer accounts start in <strong>Pending Verification</strong> status. You can explore your dashboard after logging in, and publish products once an administrator approves your farm.
                  </span>
                </p>
              )}

              {error && (
                <p className="text-xs text-[#B42318] bg-[#FEF3F2] border border-[#FECDCA] rounded-lg px-3.5 py-2.5">
                  {error}
                </p>
              )}

              <button
                type="submit"
                disabled={busy || googleBusy}
                className="w-full py-3 px-5 bg-[#1E5631] text-white text-sm font-medium rounded-lg hover:bg-[#164225] transition-colors disabled:opacity-60 cursor-pointer"
              >
                {busy
                  ? 'Creating your account...'
                  : isGoogleMode
                  ? `Complete ${role === 'farmer' ? 'Farmer' : 'Customer'} Registration`
                  : `Register as ${role === 'farmer' ? 'Farmer' : 'Customer'}`}
              </button>
            </motion.form>
          )}
        </AnimatePresence>

        <div className="pt-2 border-t border-[#E3E6DF] flex flex-wrap items-center justify-center gap-3 text-xs text-[#56635A]">
          {isGoogleMode && onCancelGoogleRegistration ? (
            <button
              type="button"
              onClick={() => void onCancelGoogleRegistration()}
              className="text-[#B42318] hover:underline font-medium cursor-pointer"
            >
              Cancel &amp; use a different account
            </button>
          ) : (
            <>
              <span>Already have a registered account?</span>
              <button
                type="button"
                onClick={onNavigateLogin}
                className="text-[#1E5631] font-semibold hover:underline cursor-pointer"
              >
                Sign in here
              </button>
            </>
          )}
        </div>
      </motion.div>
    </div>
  );
};
