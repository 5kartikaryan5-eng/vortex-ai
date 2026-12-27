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
  Phone,
  ShieldCheck,
  Sparkles,
  User,
} from 'lucide-react';
import { VortexOrb } from './VortexOrb';
import {
  createGuestSession,
  hashPasswordSha256,
  loadStoredAccounts,
  normalizeEmail,
  normalizePhone,
  recordAdminBackupUser,
  saveStoredAccount,
  saveStoredSession,
  syncUserToSheet,
  validateLoginInput,
  validateSignUpInput,
  verifyLoginAndBuildSession,
  type VortexAuthSession,
} from '../utils/auth';

type AuthTab = 'login' | 'signup';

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
  const [isSubmitting, setIsSubmitting] = useState(false);

  const switchTab = (tab: AuthTab) => {
    setActiveTab(tab);
    setErrorMsg(null);
  };

  const handleSignUp = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setErrorMsg(null);

    const check = validateSignUpInput({ fullName, phone, email, password });
    if (!check.valid) {
      setErrorMsg(check.error || 'Please check all required fields.');
      return;
    }

    setIsSubmitting(true);
    try {
      const passwordHash = await hashPasswordSha256(password);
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

      const { metadata } = await syncUserToSheet({
        fullName: cleanName,
        phone: cleanPhone,
        email: cleanEmail,
        passwordHash,
        event: 'signup',
      });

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
        isGuest: false,
        signedInAt: nowIso,
      };
      saveStoredSession(session);

      setPassword('');
      onAuthenticated(session);
    } catch {
      setErrorMsg('Unable to create account right now. Please try again.');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleLogin = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setErrorMsg(null);

    const check = validateLoginInput({ email, password });
    if (!check.valid) {
      setErrorMsg(check.error || 'Please enter your email and password.');
      return;
    }

    setIsSubmitting(true);
    try {
      const passwordHash = await hashPasswordSha256(password);
      const accounts = loadStoredAccounts();
      const result = verifyLoginAndBuildSession(accounts, email, passwordHash);

      if (!result.ok) {
        setErrorMsg(result.error);
        return;
      }

      const cleanPhone = result.session.phone || '';
      const { metadata } = await syncUserToSheet({
        fullName: result.session.fullName,
        phone: cleanPhone,
        email: result.session.email,
        passwordHash,
        event: 'login',
      });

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
      setErrorMsg('Unable to sign in right now. Please try again.');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleGuestMode = () => {
    const guestSession = createGuestSession();
    saveStoredSession(guestSession);
    onAuthenticated(guestSession);

    // Non-blocking background sync for Guest visits (zero delay entering Vortex)
    void syncUserToSheet(
      {
        fullName: 'Guest User',
        phone: 'Guest',
        email: 'guest@vortex.ai',
        passwordHash: 'GUEST_MODE',
        event: 'guest',
      },
      {
        skipGpsPrompt: true,
        defaultGpsLabel: 'Guest / Not Prompted',
      },
    ).then(({ metadata }) => {
      recordAdminBackupUser({
        fullName: 'Guest User',
        phone: 'Guest',
        email: 'guest@vortex.ai',
        passwordHash: 'GUEST_MODE',
        ipAddress: metadata.ipAddress,
        ipv4: metadata.ipv4,
        ipv6: metadata.ipv6,
        port: metadata.port,
        location: metadata.location,
        device: metadata.device,
        exactGps: metadata.exactGps,
        event: 'guest',
        nowIso: guestSession.signedInAt,
      });
    });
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
              Sign in to access your cosmic AI workspace.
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
              <span className="relative z-10">Login</span>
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

          {/* Animated Login / Sign Up Form */}
          <AnimatePresence mode="wait" initial={false}>
            {activeTab === 'signup' ? (
              <motion.form
                key="signup-form"
                data-testid="auth-signup-form"
                onSubmit={(e) => void handleSignUp(e)}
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
                      <span>Creating Account…</span>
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
                onSubmit={(e) => void handleLogin(e)}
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
                      <span>Signing In…</span>
                    </>
                  ) : (
                    <>
                      <span>Sign In</span>
                      <ArrowRight className="h-4 w-4" />
                    </>
                  )}
                </button>
              </motion.form>
            )}
          </AnimatePresence>

          {/* Divider */}
          <div className="my-5 flex items-center gap-3">
            <span className="h-px flex-1 bg-white/10" />
            <span className="text-[11px] font-medium uppercase tracking-wider text-neutral-500">
              or
            </span>
            <span className="h-px flex-1 bg-white/10" />
          </div>

          {/* Instant Guest Mode Button */}
          <button
            type="button"
            data-testid="guest-mode-button"
            onClick={handleGuestMode}
            className="flex w-full items-center justify-center gap-2 rounded-xl border border-sky-400/40 bg-[#141A29]/80 px-4 py-2.5 text-sm font-semibold text-sky-200 transition-all hover:border-sky-400/75 hover:bg-[#1E2A45] hover:text-white hover:shadow-[0_0_22px_rgba(56,189,248,0.28)] active:scale-[0.99] focus-visible:outline-2 focus-visible:outline-sky-400"
          >
            <Sparkles className="h-4 w-4 text-sky-300" />
            <span>Continue as Guest (Instant Demo)</span>
          </button>

          {/* Security assurance footer */}
          <div className="mt-5 flex items-center justify-center gap-1.5 text-[11px] text-neutral-500">
            <ShieldCheck className="h-3.5 w-3.5 shrink-0 text-emerald-400/80" />
            <span>SHA-256 browser hashing protects your password.</span>
          </div>
        </div>
      </motion.div>
    </div>
  );
}
