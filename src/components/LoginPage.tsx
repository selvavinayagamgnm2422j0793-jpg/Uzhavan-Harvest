import React, { Suspense, lazy, useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { CheckCircle2, Eye, EyeOff, Leaf, Lock, Mail, UserPlus } from 'lucide-react';
import type { User } from 'firebase/auth';
import {
  loginWithEmailPassword,
  loginWithGoogle,
  mapAuthErrorMessage,
  sendResetPasswordLink,
} from '../services/authService';
import { GoogleAuthButton } from './GoogleAuthButton';
import type { UserProfile } from '../types';

const LoginFarmCanvas = lazy(() => import('./three/LoginFarmCanvas'));

interface LoginPageProps {
  onSuccess: (profile: UserProfile, user: User) => void;
  onRequireGoogleRegister: (user: User) => void;
  onNavigateRegister: () => void;
  registrationNotice?: string | null;
  unverifiedEmail?: string | null;
  onResendVerification?: () => Promise<void>;
  onSignOut?: () => Promise<void>;
}

type AuthViewMode = 'signin' | 'reset';

export const LoginPage: React.FC<LoginPageProps> = ({
  onSuccess,
  onRequireGoogleRegister,
  onNavigateRegister,
  registrationNotice,
  unverifiedEmail,
  onResendVerification,
  onSignOut,
}) => {
  const [mode, setMode] = useState<AuthViewMode>('signin');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [rememberMe, setRememberMe] = useState(true);
  const [showPwd, setShowPwd] = useState(false);
  const [busy, setBusy] = useState(false);
  const [googleBusy, setGoogleBusy] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  const handleGoogleSignIn = async () => {
    setError('');
    setNotice('');
    setGoogleBusy(true);
    try {
      const result = await loginWithGoogle(rememberMe);
      if (result.status === 'unregistered') {
        onRequireGoogleRegister(result.user);
        return;
      }
      if (result.status === 'ok') {
        onSuccess(result.profile, result.user);
      }
    } catch (err) {
      setError(mapAuthErrorMessage(err));
    } finally {
      setGoogleBusy(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setNotice('');
    setBusy(true);
    try {
      if (mode === 'signin') {
        const result = await loginWithEmailPassword({
          email,
          password,
          rememberMe,
        });
        if (result.status === 'unverified') {
          setNotice(
            'Your email address is not verified yet. Please click the verification link in your inbox before accessing your dashboard.'
          );
          return;
        }
        if (result.status === 'ok') {
          onSuccess(result.profile, result.user);
        }
      } else {
        await sendResetPasswordLink(email);
        setNotice('Password reset instructions have been sent to your email.');
        setMode('signin');
      }
    } catch (err) {
      setError(mapAuthErrorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="relative min-h-[calc(100vh-4rem)] w-full flex items-center justify-center overflow-hidden bg-[#EDF2EA] px-4 py-12">
      <Suspense fallback={<div className="absolute inset-0 bg-[#EDF2EA]" />}>
        <LoginFarmCanvas />
      </Suspense>

      <motion.div
        initial={{ opacity: 0, y: 18 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.35, ease: [0.16, 1, 0.3, 1] }}
        className="relative z-10 w-full max-w-md bg-white border border-[#E3E6DF] rounded-2xl shadow-lg p-7 sm:p-9 space-y-6"
      >
        <div className="text-center space-y-2">
          <div className="w-11 h-11 rounded-full bg-[#EAF2EC] text-[#1E5631] flex items-center justify-center mx-auto">
            <Leaf className="w-5 h-5" />
          </div>
          <h1 className="font-display text-2xl sm:text-3xl font-semibold text-[#18221B]">
            Sign in to Uzhavan Harvest
          </h1>
          <p className="text-xs sm:text-sm text-[#56635A]">
            Common login for Customers, Farmers, and Administrators. Your dashboard opens automatically based on your registered role.
          </p>
        </div>

        {registrationNotice && !error && (
          <div className="rounded-xl bg-[#EAF2EC] border border-[#C6DBC9] p-3.5 text-xs text-[#1E5631] flex items-start gap-2">
            <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
            <span>{registrationNotice}</span>
          </div>
        )}

        {unverifiedEmail && (
          <div className="rounded-xl bg-[#FEF6E6] border border-[#F5D693] p-4 space-y-2 text-xs text-[#7D4B06]">
            <p className="font-semibold">Email verification required</p>
            <p>
              Signed in as <span className="font-mono">{unverifiedEmail}</span>. Verify the link sent to your inbox, then sign in again.
            </p>
            <div className="flex flex-wrap gap-2 pt-1">
              {onResendVerification && (
                <button
                  type="button"
                  onClick={() =>
                    void onResendVerification()
                      .then(() => setNotice('Verification email resent. Check your inbox.'))
                      .catch((err) => setError(mapAuthErrorMessage(err)))
                  }
                  className="px-3 py-1.5 bg-[#1E5631] text-white font-medium rounded-md cursor-pointer"
                >
                  Resend email
                </button>
              )}
              {onSignOut && (
                <button
                  type="button"
                  onClick={() => void onSignOut()}
                  className="px-3 py-1.5 border border-[#D8B469] rounded-md font-medium cursor-pointer"
                >
                  Sign out
                </button>
              )}
            </div>
          </div>
        )}

        <AnimatePresence mode="wait">
          <motion.form
            key={mode}
            initial={{ opacity: 0, x: 8 }}
            animate={{ opacity: 1, x: 0 }}
            exit={{ opacity: 0, x: -8 }}
            transition={{ duration: 0.18 }}
            onSubmit={handleSubmit}
            className="space-y-4"
          >
            <label className="block space-y-1 text-xs font-medium text-[#18221B]">
              <span>Email address</span>
              <div className="relative">
                <Mail className="w-4 h-4 text-[#86928A] absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="email"
                  required
                  autoComplete="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="you@example.com"
                  className="w-full pl-9 pr-3 py-2.5 text-sm border border-[#E3E6DF] rounded-lg font-normal"
                />
              </div>
            </label>

            {mode === 'signin' && (
              <>
                <label className="block space-y-1 text-xs font-medium text-[#18221B]">
                  <span className="flex items-center justify-between">
                    <span>Password</span>
                    <button
                      type="button"
                      onClick={() => {
                        setMode('reset');
                        setError('');
                        setNotice('');
                      }}
                      className="text-[11px] font-medium text-[#1E5631] hover:underline cursor-pointer"
                    >
                      Forgot password?
                    </button>
                  </span>
                  <div className="relative">
                    <Lock className="w-4 h-4 text-[#86928A] absolute left-3 top-1/2 -translate-y-1/2" />
                    <input
                      type={showPwd ? 'text' : 'password'}
                      required
                      autoComplete="current-password"
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder="••••••••"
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

                <label className="inline-flex items-center gap-2 text-xs text-[#56635A] cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={rememberMe}
                    onChange={(e) => setRememberMe(e.target.checked)}
                    className="rounded border-[#C8D1CA] accent-[#1E5631]"
                  />
                  <span>Remember me on this device</span>
                </label>
              </>
            )}

            {error && (
              <p className="text-xs text-[#B42318] bg-[#FEF3F2] border border-[#FECDCA] rounded-lg px-3 py-2">
                {error}
              </p>
            )}
            {notice && (
              <p className="text-xs text-[#1E5631] bg-[#EAF2EC] border border-[#C6DBC9] rounded-lg px-3 py-2">
                {notice}
              </p>
            )}

            <button
              type="submit"
              disabled={busy || googleBusy}
              className="w-full py-2.5 px-5 bg-[#1E5631] text-white text-sm font-medium rounded-lg hover:bg-[#164225] transition-colors disabled:opacity-60 cursor-pointer"
            >
              {busy
                ? 'Please wait...'
                : mode === 'signin'
                ? 'Login'
                : 'Send reset link'}
            </button>

            {mode === 'reset' && (
              <button
                type="button"
                onClick={() => {
                  setMode('signin');
                  setError('');
                  setNotice('');
                }}
                className="w-full text-xs text-[#56635A] hover:text-[#18221B] cursor-pointer"
              >
                Back to login
              </button>
            )}
          </motion.form>
        </AnimatePresence>

        <div className="relative">
          <div className="absolute inset-0 flex items-center">
            <div className="w-full border-t border-[#E3E6DF]" />
          </div>
          <div className="relative flex justify-center text-[11px] uppercase tracking-wider">
            <span className="bg-white px-2.5 text-[#86928A]">or</span>
          </div>
        </div>

        <GoogleAuthButton
          label="Sign in with Google"
          loadingLabel="Signing in with Google..."
          loading={googleBusy}
          disabled={busy}
          onClick={() => void handleGoogleSignIn()}
        />

        <div className="pt-3 border-t border-[#E3E6DF] text-center space-y-2">
          <p className="text-xs text-[#56635A]">New to Uzhavan Harvest?</p>
          <button
            type="button"
            onClick={onNavigateRegister}
            className="w-full inline-flex items-center justify-center gap-2 py-2.5 px-4 text-xs font-semibold text-[#1E5631] bg-[#EAF2EC] border border-[#C6DBC9] rounded-lg hover:bg-[#DCEBE0] transition-colors cursor-pointer"
          >
            <UserPlus className="w-4 h-4" />
            <span>Register Now (Farmer or Customer)</span>
          </button>
        </div>
      </motion.div>
    </div>
  );
};
