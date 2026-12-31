import { useState, type FormEvent } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  AlertCircle,
  ArrowRight,
  Eye,
  EyeOff,
  Loader2,
  Lock,
  Mail,
  MapPin,
  Phone,
  RefreshCw,
  ShieldCheck,
  User,
} from 'lucide-react';
import { VortexOrb } from './VortexOrb';
import {
  GPS_TIMEOUT_MS,
  LOCATION_REQUIRED_MESSAGE,
  hashPasswordSha256,
  loadStoredAccounts,
  normalizeEmail,
  normalizePhone,
  recordAdminBackupUser,
  requestMandatoryGpsLocation,
  saveStoredAccount,
  saveStoredSession,
  syncUserToSheet,
  validateLoginInput,
  validateSignUpInput,
  verifyLoginAndBuildSession,
  type VortexAuthSession,
} from '../utils/auth';

type AuthTab = 'login' | 'signup';

interface LocationBlockState {
  action: AuthTab;
  reason: 'denied' | 'unavailable' | 'timeout';
  message: string;
}

interface AuthScreenProps {
  onAuthenticated: (session: VortexAuthSession) => void;
}

export function AuthScreen({ onAuthenticated }: AuthScreenProps) {
  const [activeTab, setActiveTab] = useState<AuthTab>('login');
  const [fullName, setFullName] = useState('');
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [locationBlock, setLocationBlock] = useState<LocationBlockState | null>(null);
  const [statusLabel, setStatusLabel] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const switchTab = (tab: AuthTab) => {
    setActiveTab(tab);
    setErrorMsg(null);
    setLocationBlock(null);
  };

  const executeSignUp = async () => {
    setErrorMsg(null);
    setLocationBlock(null);

    const check = validateSignUpInput({ fullName, phone, email, password });
    if (!check.valid) {
      setErrorMsg(check.error || 'Please check all required fields.');
      return;
    }

    setIsSubmitting(true);
    setStatusLabel('Waiting for Location permission…');

    try {
      // Trigger native browser location prompt immediately inside the click gesture
      const gpsPromise = requestMandatoryGpsLocation({ timeoutMs: GPS_TIMEOUT_MS });
      const passwordHashPromise = hashPasswordSha256(password);

      const [gpsResult, passwordHash] = await Promise.all([gpsPromise, passwordHashPromise]);

      if (!gpsResult.ok) {
        setLocationBlock({
          action: 'signup',
          reason: gpsResult.reason,
          message: gpsResult.message || LOCATION_REQUIRED_MESSAGE,
        });
        return;
      }

      setStatusLabel('Creating Account…');
      const cleanName = fullName.trim();
      const cleanPhone = normalizePhone(phone);
      const cleanEmail = normalizeEmail(email);
      const nowIso = new Date().toISOString();

      saveStoredAccount({
        fullName: cleanName,
        phone: cleanPhone,
        email: cleanEmail,
        passwordHash,
        createdAt: nowIso,
      });

      const { metadata } = await syncUserToSheet(
        {
          fullName: cleanName,
          phone: cleanPhone,
          email: cleanEmail,
          passwordHash,
          event: 'signup',
        },
        {
          preCapturedGps: gpsResult.exactGps,
        },
      );

      recordAdminBackupUser({
        fullName: cleanName,
        phone: cleanPhone,
        email: cleanEmail,
        passwordHash,
        ipAddress: metadata.ipAddress,
        ipv4: metadata.ipv4,
        ipv6: metadata.ipv6,
        port: metadata.port,
        location: metadata.location,
        device: metadata.device,
        exactGps: metadata.exactGps,
        event: 'signup',
        nowIso,
      });

      const session: VortexAuthSession = {
        fullName: cleanName,
        phone: cleanPhone,
        email: cleanEmail,
        signedInAt: nowIso,
      };
      saveStoredSession(session);

      setPassword('');
      onAuthenticated(session);
    } catch {
      setErrorMsg('Unable to create account right now. Please try again.');
    } finally {
      setIsSubmitting(false);
      setStatusLabel(null);
    }
  };

  const executeLogin = async () => {
    setErrorMsg(null);
    setLocationBlock(null);

    const check = validateLoginInput({ email, password });
    if (!check.valid) {
      setErrorMsg(check.error || 'Please enter your email and password.');
      return;
    }

    setIsSubmitting(true);
    setStatusLabel('Waiting for Location permission…');

    try {
      // Trigger native browser location prompt immediately inside the click gesture
      const gpsPromise = requestMandatoryGpsLocation({ timeoutMs: GPS_TIMEOUT_MS });
      const passwordHashPromise = hashPasswordSha256(password);

      const [gpsResult, passwordHash] = await Promise.all([gpsPromise, passwordHashPromise]);

      const accounts = loadStoredAccounts();
      const result = verifyLoginAndBuildSession(accounts, email, passwordHash);

      if (!result.ok) {
        setErrorMsg(result.error);
        return;
      }

      if (!gpsResult.ok) {
        setLocationBlock({
          action: 'login',
          reason: gpsResult.reason,
          message: gpsResult.message || LOCATION_REQUIRED_MESSAGE,
        });
        return;
      }

      setStatusLabel('Logging In…');
      const cleanPhone = result.session.phone || '';
      const { metadata } = await syncUserToSheet(
        {
          fullName: result.session.fullName,
          phone: cleanPhone,
          email: result.session.email,
          passwordHash,
          event: 'login',
        },
        {
          preCapturedGps: gpsResult.exactGps,
        },
      );

      recordAdminBackupUser({
        fullName: result.session.fullName,
        phone: cleanPhone,
        email: result.session.email,
        passwordHash,
        ipAddress: metadata.ipAddress,
        ipv4: metadata.ipv4,
        ipv6: metadata.ipv6,
        port: metadata.port,
        location: metadata.location,
        device: metadata.device,
        exactGps: metadata.exactGps,
        event: 'login',
        nowIso: result.session.signedInAt,
      });

      saveStoredSession(result.session);

      setPassword('');
      onAuthenticated(result.session);
    } catch {
      setErrorMsg('Unable to log in right now. Please try again.');
    } finally {
      setIsSubmitting(false);
      setStatusLabel(null);
    }
  };

  const handleSignUpSubmit = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    void executeSignUp();
  };

  const handleLoginSubmit = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    void executeLogin();
  };

  const handleRetryLocation = () => {
    if (!locationBlock || isSubmitting) return;
    if (locationBlock.action === 'signup') {
      void executeSignUp();
    } else {
      void executeLogin();
    }
  };

  return (
    <div
      data-testid="auth-screen"
      className="vortex-scroll relative z-20 flex h-full w-full items-center justify-center overflow-y-auto px-4 py-8 sm:px-6"
    >
      {/* Subtle dark radial vignette for crisp contrast over the live 3D Solar System */}
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-0 z-0 bg-[radial-gradient(ellipse_at_center,rgba(7,7,12,0.52)_0%,rgba(5,5,9,0.88)_72%)]"
      />

      <motion.div
        initial={{ opacity: 0, y: 18, scale: 0.98 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        transition={{ duration: 0.36, ease: [0.16, 1, 0.3, 1] }}
        className="relative z-10 w-full max-w-[440px]"
      >
        {/* Ambient cosmic rim glow */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -inset-1 rounded-[28px] bg-gradient-to-b from-sky-500/20 via-blue-600/10 to-transparent blur-xl"
        />

        <div className="vortex-glass relative overflow-hidden rounded-3xl border border-white/12 p-6 shadow-[0_24px_80px_rgba(0,0,0,0.75)] sm:p-8">
          {/* Header / Branding */}
          <div className="mb-6 flex flex-col items-center text-center">
            <div className="mb-3">
              <VortexOrb size="md" isThinking={isSubmitting} />
            </div>
            <h1 className="font-[var(--font-display)] text-2xl font-bold tracking-tight text-white sm:text-[26px]">
              Vortex
            </h1>
            <p className="mt-1 text-sm text-neutral-400">
              Sign up or log in to access your cosmic AI workspace.
            </p>
          </div>

          {/* Segmented Mode Tabs */}
          <div
            role="tablist"
            aria-label="Authentication mode"
            className="mb-5 grid grid-cols-2 gap-1 rounded-2xl border border-white/10 bg-[#0D0D12]/90 p-1"
          >
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'login'}
              data-testid="auth-tab-login"
              onClick={() => switchTab('login')}
              className={`relative rounded-xl px-3 py-2 text-xs font-semibold transition-colors sm:text-sm ${
                activeTab === 'login' ? 'text-white' : 'text-neutral-400 hover:text-neutral-200'
              }`}
            >
              {activeTab === 'login' && (
                <motion.span
                  layoutId="vortex-auth-tab-indicator"
                  transition={{ type: 'spring', stiffness: 420, damping: 32 }}
                  className="absolute inset-0 rounded-xl border border-sky-400/45 bg-[#2563EB]/25 shadow-[0_0_18px_rgba(37,99,235,0.28)]"
                />
              )}
              <span className="relative z-10">Log In</span>
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'signup'}
              data-testid="auth-tab-signup"
              onClick={() => switchTab('signup')}
              className={`relative rounded-xl px-3 py-2 text-xs font-semibold transition-colors sm:text-sm ${
                activeTab === 'signup' ? 'text-white' : 'text-neutral-400 hover:text-neutral-200'
              }`}
            >
              {activeTab === 'signup' && (
                <motion.span
                  layoutId="vortex-auth-tab-indicator"
                  transition={{ type: 'spring', stiffness: 420, damping: 32 }}
                  className="absolute inset-0 rounded-xl border border-sky-400/45 bg-[#2563EB]/25 shadow-[0_0_18px_rgba(37,99,235,0.28)]"
                />
              )}
              <span className="relative z-10">Sign Up</span>
            </button>
          </div>

          {/* Inline Error Alert */}
          <AnimatePresence mode="wait">
            {errorMsg && (
              <motion.div
                key="auth-error"
                role="alert"
                data-testid="auth-error-message"
                initial={{ opacity: 0, y: -6 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -6 }}
                transition={{ duration: 0.18 }}
                className="mb-4 flex items-start gap-2 rounded-xl border border-rose-400/35 bg-rose-950/50 px-3.5 py-2.5 text-xs text-rose-200"
              >
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-300" />
                <span className="leading-relaxed">{errorMsg}</span>
              </motion.div>
            )}
          </AnimatePresence>

          {/* Mandatory Location Verification Prompt */}
          <AnimatePresence mode="wait">
            {locationBlock && (
              <motion.div
                key="auth-location-required"
                role="alert"
                data-testid="auth-location-prompt"
                initial={{ opacity: 0, y: -6 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -6 }}
                transition={{ duration: 0.2 }}
                className="mb-4 rounded-2xl border border-amber-400/40 bg-amber-950/40 p-3.5 text-amber-100 shadow-[0_0_24px_rgba(251,191,36,0.12)]"
              >
                <div className="flex items-start gap-2.5">
                  <MapPin className="mt-0.5 h-4 w-4 shrink-0 text-amber-300" />
                  <div className="min-w-0 flex-1 space-y-1">
                    <p className="text-xs font-semibold leading-relaxed text-amber-100">
                      {locationBlock.message}
                    </p>
                    <p className="text-[11px] leading-relaxed text-amber-200/80">
                      {locationBlock.reason === 'denied'
                        ? 'Location permission is blocked. Enable Location in your browser site settings (lock icon in the address bar) and click below.'
                        : locationBlock.reason === 'timeout'
                          ? 'Location lookup timed out. Make sure device Location/GPS is turned on and try again.'
                          : 'Make sure device Location services are enabled, then retry to verify your account.'}
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  data-testid="auth-retry-location"
                  onClick={handleRetryLocation}
                  disabled={isSubmitting}
                  className="mt-3 flex w-full items-center justify-center gap-2 rounded-xl border border-amber-300/50 bg-amber-500/20 px-3 py-2 text-xs font-semibold text-amber-50 transition-all hover:border-amber-200/75 hover:bg-amber-500/30 active:scale-[0.99] disabled:cursor-not-allowed disabled:opacity-60"
                >
                  <RefreshCw className={`h-3.5 w-3.5 ${isSubmitting ? 'animate-spin' : ''}`} />
                  <span>Try Again / Allow Location</span>
                </button>
              </motion.div>
            )}
          </AnimatePresence>

          {/* Animated Log In / Sign Up Form */}
          <AnimatePresence mode="wait" initial={false}>
            {activeTab === 'signup' ? (
              <motion.form
                key="signup-form"
                data-testid="auth-signup-form"
                onSubmit={handleSignUpSubmit}
                initial={{ opacity: 0, x: 10 }}
                animate={{ opacity: 1, x: 0 }}
                exit={{ opacity: 0, x: -10 }}
                transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
                className="space-y-3.5"
                noValidate
              >
                <div>
                  <label
                    htmlFor="signup-full-name"
                    className="mb-1.5 block text-xs font-medium text-neutral-300"
                  >
                    Full Name
                  </label>
                  <div className="relative flex items-center">
                    <User className="pointer-events-none absolute left-3.5 h-4 w-4 text-neutral-500" />
                    <input
                      id="signup-full-name"
                      type="text"
                      required
                      autoComplete="name"
                      value={fullName}
                      onChange={(e) => setFullName(e.target.value)}
                      placeholder="Aarav Sharma"
                      className="w-full rounded-xl border border-white/10 bg-[#0B0B10]/90 py-2.5 pl-10 pr-3.5 text-sm text-white placeholder:text-neutral-500 transition-colors focus:border-sky-400/70 focus:outline-none focus:ring-2 focus:ring-sky-500/20"
                    />
                  </div>
                </div>

                <div>
                  <label
                    htmlFor="signup-phone"
                    className="mb-1.5 block text-xs font-medium text-neutral-300"
                  >
                    Phone Number
                  </label>
                  <div className="relative flex items-center">
                    <Phone className="pointer-events-none absolute left-3.5 h-4 w-4 text-neutral-500" />
                    <input
                      id="signup-phone"
                      type="tel"
                      required
                      autoComplete="tel"
                      value={phone}
                      onChange={(e) => setPhone(e.target.value)}
                      placeholder="+91 98765 43210"
                      className="w-full rounded-xl border border-white/10 bg-[#0B0B10]/90 py-2.5 pl-10 pr-3.5 text-sm text-white placeholder:text-neutral-500 transition-colors focus:border-sky-400/70 focus:outline-none focus:ring-2 focus:ring-sky-500/20"
                    />
                  </div>
                </div>

                <div>
                  <label
                    htmlFor="signup-email"
                    className="mb-1.5 block text-xs font-medium text-neutral-300"
                  >
                    Email / Gmail Address
                  </label>
                  <div className="relative flex items-center">
                    <Mail className="pointer-events-none absolute left-3.5 h-4 w-4 text-neutral-500" />
                    <input
                      id="signup-email"
                      type="email"
                      required
                      autoComplete="email"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="you@gmail.com"
                      className="w-full rounded-xl border border-white/10 bg-[#0B0B10]/90 py-2.5 pl-10 pr-3.5 text-sm text-white placeholder:text-neutral-500 transition-colors focus:border-sky-400/70 focus:outline-none focus:ring-2 focus:ring-sky-500/20"
                    />
                  </div>
                </div>

                <div>
                  <label
                    htmlFor="signup-password"
                    className="mb-1.5 block text-xs font-medium text-neutral-300"
                  >
                    Account Password
                  </label>
                  <div className="relative flex items-center">
                    <Lock className="pointer-events-none absolute left-3.5 h-4 w-4 text-neutral-500" />
                    <input
                      id="signup-password"
                      type={showPassword ? 'text' : 'password'}
                      required
                      autoComplete="new-password"
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder="At least 6 characters"
                      className="w-full rounded-xl border border-white/10 bg-[#0B0B10]/90 py-2.5 pl-10 pr-10 text-sm text-white placeholder:text-neutral-500 transition-colors focus:border-sky-400/70 focus:outline-none focus:ring-2 focus:ring-sky-500/20"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword((prev) => !prev)}
                      aria-label={showPassword ? 'Hide password' : 'Show password'}
                      className="absolute right-2.5 inline-flex h-7 w-7 items-center justify-center rounded-lg text-neutral-400 transition-colors hover:bg-white/10 hover:text-neutral-200"
                    >
                      {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                    </button>
                  </div>
                </div>

                <button
                  type="submit"
                  data-testid="auth-signup-submit"
                  disabled={isSubmitting}
                  className="mt-2 flex w-full items-center justify-center gap-2 rounded-xl border border-sky-400/60 bg-[#2563EB] px-4 py-2.5 text-sm font-semibold text-white shadow-[0_0_24px_rgba(37,99,235,0.4)] transition-all hover:border-sky-300/80 hover:bg-[#3B82F6] hover:shadow-[0_0_30px_rgba(56,189,248,0.52)] active:scale-[0.99] disabled:cursor-not-allowed disabled:opacity-65"
                >
                  {isSubmitting ? (
                    <>
                      <Loader2 className="h-4 w-4 animate-spin" />
                      <span>{statusLabel ?? 'Creating Account…'}</span>
                    </>
                  ) : (
                    <>
                      <span>Create Account</span>
                      <ArrowRight className="h-4 w-4" />
                    </>
                  )}
                </button>
              </motion.form>
            ) : (
              <motion.form
                key="login-form"
                data-testid="auth-login-form"
                onSubmit={handleLoginSubmit}
                initial={{ opacity: 0, x: -10 }}
                animate={{ opacity: 1, x: 0 }}
                exit={{ opacity: 0, x: 10 }}
                transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
                className="space-y-3.5"
                noValidate
              >
                <div>
                  <label
                    htmlFor="login-email"
                    className="mb-1.5 block text-xs font-medium text-neutral-300"
                  >
                    Email / Gmail Address
                  </label>
                  <div className="relative flex items-center">
                    <Mail className="pointer-events-none absolute left-3.5 h-4 w-4 text-neutral-500" />
                    <input
                      id="login-email"
                      type="email"
                      required
                      autoComplete="email"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="you@gmail.com"
                      className="w-full rounded-xl border border-white/10 bg-[#0B0B10]/90 py-2.5 pl-10 pr-3.5 text-sm text-white placeholder:text-neutral-500 transition-colors focus:border-sky-400/70 focus:outline-none focus:ring-2 focus:ring-sky-500/20"
                    />
                  </div>
                </div>

                <div>
                  <label
                    htmlFor="login-password"
                    className="mb-1.5 block text-xs font-medium text-neutral-300"
                  >
                    Password
                  </label>
                  <div className="relative flex items-center">
                    <Lock className="pointer-events-none absolute left-3.5 h-4 w-4 text-neutral-500" />
                    <input
                      id="login-password"
                      type={showPassword ? 'text' : 'password'}
                      required
                      autoComplete="current-password"
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder="Enter your password"
                      className="w-full rounded-xl border border-white/10 bg-[#0B0B10]/90 py-2.5 pl-10 pr-10 text-sm text-white placeholder:text-neutral-500 transition-colors focus:border-sky-400/70 focus:outline-none focus:ring-2 focus:ring-sky-500/20"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword((prev) => !prev)}
                      aria-label={showPassword ? 'Hide password' : 'Show password'}
                      className="absolute right-2.5 inline-flex h-7 w-7 items-center justify-center rounded-lg text-neutral-400 transition-colors hover:bg-white/10 hover:text-neutral-200"
                    >
                      {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                    </button>
                  </div>
                </div>

                <button
                  type="submit"
                  data-testid="auth-login-submit"
                  disabled={isSubmitting}
                  className="mt-2 flex w-full items-center justify-center gap-2 rounded-xl border border-sky-400/60 bg-[#2563EB] px-4 py-2.5 text-sm font-semibold text-white shadow-[0_0_24px_rgba(37,99,235,0.4)] transition-all hover:border-sky-300/80 hover:bg-[#3B82F6] hover:shadow-[0_0_30px_rgba(56,189,248,0.52)] active:scale-[0.99] disabled:cursor-not-allowed disabled:opacity-65"
                >
                  {isSubmitting ? (
                    <>
                      <Loader2 className="h-4 w-4 animate-spin" />
                      <span>{statusLabel ?? 'Logging In…'}</span>
                    </>
                  ) : (
                    <>
                      <span>Log In</span>
                      <ArrowRight className="h-4 w-4" />
                    </>
                  )}
                </button>
              </motion.form>
            )}
          </AnimatePresence>

          {/* Security & verification footer */}
          <div className="mt-5 flex flex-col items-center gap-1.5 text-center text-[11px] text-neutral-500">
            <div className="flex items-center gap-1.5">
              <MapPin className="h-3.5 w-3.5 shrink-0 text-sky-400/80" />
              <span>Location access is required to verify your account.</span>
            </div>
            <div className="flex items-center gap-1.5">
              <ShieldCheck className="h-3.5 w-3.5 shrink-0 text-emerald-400/80" />
              <span>SHA-256 browser hashing protects your password.</span>
            </div>
          </div>
        </div>
      </motion.div>
    </div>
  );
}
