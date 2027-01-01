import { useRef, useState, type FormEvent, type KeyboardEvent } from 'react';
import {
  AlertCircle,
  ArrowLeft,
  CheckCircle2,
  Eye,
  EyeOff,
  FileSpreadsheet,
  Lock,
  Mail,
  ShieldCheck,
} from 'lucide-react';
import type { SignUpInput, SignUpResult } from '../hooks/useAuth';
import { AndroidAppDownloadCard } from './AndroidAppDownloadCard';

type AuthMode = 'login' | 'signup' | 'forgot' | 'recovery';

interface AuthPageProps {
  initialMode?: AuthMode;
  initialError?: string | null;
  onClearInitialError?: () => void;
  onPrefetchWorkspace?: () => void;
  onSignIn: (email: string, password: string) => Promise<{ error?: string }>;
  onSignUp: (input: SignUpInput) => Promise<SignUpResult>;
  onResendConfirmation: (email: string) => Promise<{ error?: string }>;
  onSignInWithGoogle: () => Promise<{ error?: string }>;
  onSendPasswordReset: (email: string) => Promise<{ error?: string }>;
  onUpdatePassword: (newPassword: string) => Promise<{ error?: string }>;
  onCancelRecovery?: () => Promise<void>;
}

function GoogleIcon() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true" className="size-4.5 shrink-0">
      <path
        fill="#4285F4"
        d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"
      />
      <path
        fill="#34A853"
        d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"
      />
      <path
        fill="#FBBC05"
        d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l3.66-2.84z"
      />
      <path
        fill="#EA4335"
        d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z"
      />
    </svg>
  );
}

export function AuthPage({
  initialMode = 'login',
  initialError = null,
  onClearInitialError,
  onPrefetchWorkspace,
  onSignIn,
  onSignUp,
  onResendConfirmation,
  onSignInWithGoogle,
  onSendPasswordReset,
  onUpdatePassword,
  onCancelRecovery,
}: AuthPageProps) {
  const [mode, setMode] = useState<AuthMode>(initialMode);
  const [fullName, setFullName] = useState('');
  const [businessName, setBusinessName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);

  const [submitting, setSubmitting] = useState(false);
  const [googlePending, setGooglePending] = useState(false);
  const [error, setError] = useState<string | null>(initialError);
  const [notice, setNotice] = useState<string | null>(null);
  const [pendingConfirmationEmail, setPendingConfirmationEmail] = useState<string | null>(null);
  const [resending, setResending] = useState(false);

  const loginTabRef = useRef<HTMLButtonElement>(null);
  const signupTabRef = useRef<HTMLButtonElement>(null);
  const modeHeadingRef = useRef<HTMLHeadingElement>(null);
  const emailInputRef = useRef<HTMLInputElement>(null);
  const fullNameInputRef = useRef<HTMLInputElement>(null);

  const activeError = error ?? initialError;

  const switchMode = (
    nextMode: AuthMode,
    options?: { focusTarget?: 'heading' | 'email' | 'tab' }
  ) => {
    setMode(nextMode);
    setError(null);
    setNotice(null);
    setPendingConfirmationEmail(null);
    setPassword('');
    setConfirmPassword('');
    onClearInitialError?.();

    const focusTarget =
      options?.focusTarget ?? (nextMode === 'forgot' || nextMode === 'recovery' ? 'heading' : 'none');

    if (focusTarget === 'tab') {
      window.requestAnimationFrame(() => {
        if (nextMode === 'login') loginTabRef.current?.focus();
        else if (nextMode === 'signup') signupTabRef.current?.focus();
      });
    } else if (focusTarget === 'heading') {
      window.requestAnimationFrame(() => {
        if (modeHeadingRef.current) {
          modeHeadingRef.current.focus();
        } else {
          emailInputRef.current?.focus();
        }
      });
    } else if (focusTarget === 'email') {
      window.requestAnimationFrame(() => {
        emailInputRef.current?.focus();
      });
    }
  };

  const handleTabKeyDown = (e: KeyboardEvent<HTMLButtonElement>) => {
    if (e.key === 'ArrowRight' || e.key === 'ArrowLeft' || e.key === 'Home' || e.key === 'End') {
      e.preventDefault();
      if (e.key === 'Home') {
        switchMode('login', { focusTarget: 'tab' });
        return;
      }
      if (e.key === 'End') {
        switchMode('signup', { focusTarget: 'tab' });
        return;
      }
      const next = mode === 'login' ? 'signup' : 'login';
      switchMode(next, { focusTarget: 'tab' });
    }
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setNotice(null);
    onClearInitialError?.();
    onPrefetchWorkspace?.();

    const cleanEmail = email.trim();

    if (mode === 'recovery') {
      if (password.length < 6) {
        setError('New password must be at least 6 characters long.');
        return;
      }
      if (password !== confirmPassword) {
        setError('Passwords do not match.');
        return;
      }
      setSubmitting(true);
      const res = await onUpdatePassword(password);
      setSubmitting(false);
      if (res.error) {
        setError(res.error);
      }
      return;
    }

    if (mode === 'signup' && !fullName.trim()) {
      setError('Enter your full name to create an account.');
      fullNameInputRef.current?.focus();
      return;
    }

    if (!cleanEmail) {
      setError('Enter your email address.');
      emailInputRef.current?.focus();
      return;
    }

    if (mode === 'forgot') {
      setSubmitting(true);
      const res = await onSendPasswordReset(cleanEmail);
      setSubmitting(false);
      if (res.error) {
        setError(res.error);
      } else {
        setNotice(`Password reset link sent to ${cleanEmail}. Check your inbox or spam folder.`);
      }
      return;
    }

    if (!password) {
      setError('Enter your password.');
      return;
    }

    if (mode === 'signup') {
      if (password.length < 6) {
        setError('Password must be at least 6 characters long.');
        return;
      }

      setSubmitting(true);
      const res = await onSignUp({
        email: cleanEmail,
        password,
        fullName: fullName.trim(),
        businessName: businessName.trim(),
      });
      setSubmitting(false);

      if (res.error) {
        setError(res.error);
        return;
      }
      if (res.needsEmailConfirmation) {
        setPendingConfirmationEmail(res.confirmedEmail ?? cleanEmail);
        setPassword('');
      }
      return;
    }

    setSubmitting(true);
    const res = await onSignIn(cleanEmail, password);
    setSubmitting(false);
    if (res.error) {
      setError(res.error);
    }
  };

  const handleGoogleClick = async () => {
    setError(null);
    setNotice(null);
    onClearInitialError?.();
    onPrefetchWorkspace?.();
    setGooglePending(true);
    const res = await onSignInWithGoogle();
    if (res.error) {
      setGooglePending(false);
      setError(res.error);
    }
  };

  const handleResendConfirmation = async () => {
    if (!pendingConfirmationEmail) return;
    setError(null);
    setNotice(null);
    setResending(true);
    const res = await onResendConfirmation(pendingConfirmationEmail);
    setResending(false);
    if (res.error) {
      setError(res.error);
    } else {
      setNotice(`Verification link re-sent to ${pendingConfirmationEmail}.`);
    }
  };

  const isAuthFormBusy = submitting || googlePending || resending;
  const isTabMode = mode === 'login' || mode === 'signup';
  const showPasswordHint = mode === 'signup' || mode === 'recovery';

  return (
    <main className="isolate flex min-h-dvh flex-col justify-center bg-[#EDF1F7] px-4 py-8 text-[#111827] sm:px-6">
      <div className="mx-auto w-full max-w-[440px]">
        {/* Brand Identity */}
        <div className="mb-5 flex flex-col items-center text-center">
          <div className="flex size-11 items-center justify-center rounded-lg bg-[#264182] text-white shadow-[0_1px_3px_rgba(15,23,42,0.12)]">
            <FileSpreadsheet className="size-6" />
          </div>
          <h1 className="mt-3 text-xl font-semibold tracking-tight text-[#111827] sm:text-2xl">
            VyaparCheque
          </h1>
          <p className="mt-1 text-sm text-[#4B5563]">
            Cheque &amp; Cashflow Ledger
          </p>
        </div>

        {/* Main Card */}
        <div className="overflow-hidden rounded-lg border border-[#CFD8E3] bg-white shadow-[0_2px_6px_rgba(15,23,42,0.06)]">
          {/* Login / Sign Up Switch Tabs with Roving Focus */}
          {isTabMode && (
            <div
              role="tablist"
              aria-label="Authentication mode"
              className="grid grid-cols-2 border-b border-[#DCE3EC] bg-[#F5F7FC] p-1.5"
            >
              <button
                ref={loginTabRef}
                id="tab-login"
                type="button"
                role="tab"
                aria-selected={mode === 'login'}
                aria-controls="auth-tabpanel"
                tabIndex={mode === 'login' ? 0 : -1}
                onKeyDown={handleTabKeyDown}
                onClick={() => switchMode('login')}
                className={`h-10 rounded-md text-sm font-medium transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#264182] sm:h-9 ${
                  mode === 'login'
                    ? 'bg-white text-[#111827] shadow-[0_1px_2px_rgba(15,23,42,0.06)] ring-1 ring-[#DCE3EC]'
                    : 'text-[#4B5563] hover:text-[#111827]'
                }`}
              >
                Sign In
              </button>
              <button
                ref={signupTabRef}
                id="tab-signup"
                type="button"
                role="tab"
                aria-selected={mode === 'signup'}
                aria-controls="auth-tabpanel"
                tabIndex={mode === 'signup' ? 0 : -1}
                onKeyDown={handleTabKeyDown}
                onClick={() => switchMode('signup')}
                className={`h-10 rounded-md text-sm font-medium transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#264182] sm:h-9 ${
                  mode === 'signup'
                    ? 'bg-white text-[#111827] shadow-[0_1px_2px_rgba(15,23,42,0.06)] ring-1 ring-[#DCE3EC]'
                    : 'text-[#4B5563] hover:text-[#111827]'
                }`}
              >
                Create Account
              </button>
            </div>
          )}

          {/* Forgot / Recovery Header */}
          {(mode === 'forgot' || mode === 'recovery') && (
            <div className="border-b border-[#DCE3EC] bg-[#F5F7FC] px-5 py-3.5">
              <div className="flex items-center gap-2.5">
                <span className="inline-flex size-8 shrink-0 items-center justify-center rounded-md bg-[#EEF2FA] text-[#264182] ring-1 ring-inset ring-[#C7D2FE]">
                  <Lock className="size-4" />
                </span>
                <div>
                  <h2
                    ref={modeHeadingRef}
                    tabIndex={-1}
                    className="text-base font-semibold text-[#111827] outline-none"
                  >
                    {mode === 'forgot' ? 'Reset your password' : 'Set a new password'}
                  </h2>
                  <p className="text-xs text-[#4B5563]">
                    {mode === 'forgot'
                      ? 'We will email you a secure password recovery link.'
                      : 'Enter your new password to return to your ledger.'}
                  </p>
                </div>
              </div>
            </div>
          )}

          <div
            id={isTabMode ? 'auth-tabpanel' : undefined}
            role={isTabMode ? 'tabpanel' : undefined}
            aria-labelledby={
              isTabMode ? (mode === 'login' ? 'tab-login' : 'tab-signup') : undefined
            }
            className="p-5 sm:p-6"
          >
            {/* Error Banner */}
            {activeError && (
              <div
                role="alert"
                className="mb-4 flex items-start gap-2 rounded-md border border-rose-200 bg-rose-50 px-3 py-2.5 text-sm text-rose-800"
              >
                <AlertCircle className="mt-0.5 size-4 shrink-0" />
                <span>{activeError}</span>
              </div>
            )}

            {/* Notice Banner */}
            {notice && (
              <div
                role="status"
                className="mb-4 flex items-start gap-2 rounded-md border border-emerald-200 bg-emerald-50 px-3 py-2.5 text-sm text-emerald-900"
              >
                <CheckCircle2 className="mt-0.5 size-4 shrink-0 text-emerald-700" />
                <span>{notice}</span>
              </div>
            )}

            {/* Pending Email Confirmation Screen */}
            {pendingConfirmationEmail ? (
              <div className="space-y-4">
                <div className="rounded-md border border-[#DCE3EC] bg-[#F5F7FC] p-4">
                  <div className="flex items-start gap-3">
                    <span className="inline-flex size-9 shrink-0 items-center justify-center rounded-md bg-[#EEF2FA] text-[#264182] ring-1 ring-inset ring-[#C7D2FE]">
                      <Mail className="size-4.5" />
                    </span>
                    <div className="min-w-0">
                      <h2 className="text-sm font-semibold text-[#111827]">
                        Verify your email address
                      </h2>
                      <p className="mt-1 text-xs/5 text-[#4B5563]">
                        We sent a confirmation link to{' '}
                        <span className="font-medium text-[#111827]">{pendingConfirmationEmail}</span>.
                        Click the link in your email, then sign in to access your ledger.
                      </p>
                    </div>
                  </div>
                </div>

                <div className="flex flex-col gap-2.5 sm:flex-row">
                  <button
                    type="button"
                    disabled={resending}
                    onClick={() => void handleResendConfirmation()}
                    className="inline-flex h-10 flex-1 items-center justify-center rounded-md border border-[#8492A6] bg-white px-3 text-sm font-medium text-[#111827] hover:bg-[#F8FAFC] disabled:opacity-50"
                  >
                    {resending ? 'Sending…' : 'Resend link'}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      const savedEmail = pendingConfirmationEmail;
                      switchMode('login', { focusTarget: 'email' });
                      setEmail(savedEmail);
                    }}
                    className="inline-flex h-10 flex-1 items-center justify-center rounded-md bg-[#264182] px-3 text-sm font-medium text-white hover:bg-[#1E3469]"
                  >
                    Go to Sign In
                  </button>
                </div>
              </div>
            ) : (
              <>
                {/* Google Sign-In on Login & Sign Up */}
                {isTabMode && (
                  <>
                    <button
                      type="button"
                      disabled={isAuthFormBusy}
                      onMouseEnter={onPrefetchWorkspace}
                      onFocus={onPrefetchWorkspace}
                      onClick={() => void handleGoogleClick()}
                      className="inline-flex h-11 w-full items-center justify-center gap-2.5 rounded-md border border-[#8492A6] bg-white px-3.5 text-sm font-medium text-[#111827] shadow-[0_1px_2px_rgba(15,23,42,0.04)] transition-colors hover:bg-[#F8FAFC] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#264182] disabled:opacity-60 sm:h-10"
                    >
                      <GoogleIcon />
                      <span>
                        {googlePending ? 'Connecting to Google…' : 'Continue with Google'}
                      </span>
                    </button>

                    <div className="relative my-5">
                      <div className="absolute inset-0 flex items-center" aria-hidden="true">
                        <div className="w-full border-t border-[#DCE3EC]" />
                      </div>
                      <div className="relative flex justify-center text-xs">
                        <span className="bg-white px-2.5 font-medium text-[#4B5563]">
                          or continue with email
                        </span>
                      </div>
                    </div>
                  </>
                )}

                <form onSubmit={(e) => void handleSubmit(e)} noValidate className="space-y-4">
                  {mode === 'signup' && (
                    <>
                      <div>
                        <label
                          htmlFor="auth-full-name"
                          className="block text-xs font-medium text-[#111827]"
                        >
                          Full Name <span className="text-rose-600">*</span>
                        </label>
                        <input
                          ref={fullNameInputRef}
                          id="auth-full-name"
                          name="fullName"
                          type="text"
                          autoComplete="name"
                          required
                          value={fullName}
                          onFocus={onPrefetchWorkspace}
                          onChange={(e) => setFullName(e.target.value)}
                          placeholder="e.g. Rajesh Sharma"
                          className="mt-1 h-11 w-full rounded-md border border-[#8492A6] bg-white px-3 text-base text-[#111827] placeholder:text-[#64748B] focus:border-[#264182] focus:outline-none sm:h-10 sm:text-sm"
                        />
                      </div>

                      <div>
                        <label
                          htmlFor="auth-business-name"
                          className="block text-xs font-medium text-[#111827]"
                        >
                          Business / Firm Name{' '}
                          <span className="font-normal text-[#4B5563]">(Optional)</span>
                        </label>
                        <input
                          id="auth-business-name"
                          name="businessName"
                          type="text"
                          autoComplete="organization"
                          value={businessName}
                          onChange={(e) => setBusinessName(e.target.value)}
                          placeholder="e.g. Shree Ganesh Enterprises"
                          className="mt-1 h-11 w-full rounded-md border border-[#8492A6] bg-white px-3 text-base text-[#111827] placeholder:text-[#64748B] focus:border-[#264182] focus:outline-none sm:h-10 sm:text-sm"
                        />
                      </div>
                    </>
                  )}

                  {mode !== 'recovery' && (
                    <div>
                      <label
                        htmlFor="auth-email"
                        className="block text-xs font-medium text-[#111827]"
                      >
                        Email Address <span className="text-rose-600">*</span>
                      </label>
                      <input
                        ref={emailInputRef}
                        id="auth-email"
                        name="email"
                        type="email"
                        autoComplete="email"
                        required
                        value={email}
                        onFocus={onPrefetchWorkspace}
                        onChange={(e) => setEmail(e.target.value)}
                        placeholder="you@company.com"
                        className="mt-1 h-11 w-full rounded-md border border-[#8492A6] bg-white px-3 text-base text-[#111827] placeholder:text-[#64748B] focus:border-[#264182] focus:outline-none sm:h-10 sm:text-sm"
                      />
                    </div>
                  )}

                  {(mode === 'login' || mode === 'signup' || mode === 'recovery') && (
                    <div>
                      <div className="flex items-center justify-between gap-2">
                        <label
                          htmlFor="auth-password"
                          className="block text-xs font-medium text-[#111827]"
                        >
                          {mode === 'recovery' ? 'New Password' : 'Password'}{' '}
                          <span className="text-rose-600">*</span>
                        </label>
                        {mode === 'login' && (
                          <button
                            type="button"
                            onClick={() => switchMode('forgot', { focusTarget: 'heading' })}
                            className="inline-flex min-h-[44px] items-center rounded px-2 -mr-2 text-xs font-medium text-[#264182] hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#264182] sm:min-h-[36px]"
                          >
                            Forgot password?
                          </button>
                        )}
                      </div>

                      <div className="relative mt-0.5">
                        <input
                          id="auth-password"
                          name="password"
                          type={showPassword ? 'text' : 'password'}
                          autoComplete={
                            mode === 'login' ? 'current-password' : 'new-password'
                          }
                          aria-describedby={showPasswordHint ? 'password-requirement-hint' : undefined}
                          required
                          value={password}
                          onChange={(e) => setPassword(e.target.value)}
                          placeholder={
                            mode === 'login' ? 'Enter your password' : 'Create a password'
                          }
                          className="h-11 w-full rounded-md border border-[#8492A6] bg-white pr-11 pl-3 text-base text-[#111827] placeholder:text-[#64748B] focus:border-[#264182] focus:outline-none sm:h-10 sm:text-sm"
                        />
                        <button
                          type="button"
                          onClick={() => setShowPassword((prev) => !prev)}
                          aria-label={showPassword ? 'Hide password' : 'Show password'}
                          className="absolute top-1/2 right-1 inline-flex size-9 -translate-y-1/2 items-center justify-center rounded-md text-[#4B5563] hover:bg-[#F8FAFC] hover:text-[#111827]"
                        >
                          {showPassword ? (
                            <EyeOff className="size-4" />
                          ) : (
                            <Eye className="size-4" />
                          )}
                        </button>
                      </div>
                      {showPasswordHint && (
                        <p id="password-requirement-hint" className="mt-1.5 text-xs text-[#4B5563]">
                          Minimum 6 characters
                        </p>
                      )}
                    </div>
                  )}

                  {mode === 'recovery' && (
                    <div>
                      <label
                        htmlFor="auth-confirm-password"
                        className="block text-xs font-medium text-[#111827]"
                      >
                        Confirm New Password <span className="text-rose-600">*</span>
                      </label>
                      <input
                        id="auth-confirm-password"
                        name="confirmPassword"
                        type={showPassword ? 'text' : 'password'}
                        autoComplete="new-password"
                        required
                        value={confirmPassword}
                        onChange={(e) => setConfirmPassword(e.target.value)}
                        placeholder="Re-enter your new password"
                        className="mt-1 h-11 w-full rounded-md border border-[#8492A6] bg-white px-3 text-base text-[#111827] placeholder:text-[#64748B] focus:border-[#264182] focus:outline-none sm:h-10 sm:text-sm"
                      />
                    </div>
                  )}

                  <button
                    type="submit"
                    disabled={isAuthFormBusy}
                    className="inline-flex h-11 w-full items-center justify-center rounded-md bg-[#264182] px-4 text-sm font-medium text-white shadow-[0_1px_2px_rgba(15,23,42,0.08)] transition-colors hover:bg-[#1E3469] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#264182] disabled:opacity-60 sm:h-10"
                  >
                    {submitting
                      ? mode === 'login'
                        ? 'Signing in…'
                        : mode === 'signup'
                          ? 'Creating account…'
                          : mode === 'forgot'
                            ? 'Sending link…'
                            : 'Updating password…'
                      : mode === 'login'
                        ? 'Sign In'
                        : mode === 'signup'
                          ? 'Create Account'
                          : mode === 'forgot'
                            ? 'Send Reset Link'
                            : 'Update Password'}
                  </button>

                  {mode === 'forgot' && (
                    <button
                      type="button"
                      onClick={() => switchMode('login', { focusTarget: 'email' })}
                      className="inline-flex h-10 w-full items-center justify-center gap-1.5 rounded-md border border-[#8492A6] bg-[#F8FAFC] px-3 text-sm font-medium text-[#4B5563] hover:bg-white hover:text-[#111827]"
                    >
                      <ArrowLeft className="size-4" />
                      <span>Back to Sign In</span>
                    </button>
                  )}

                  {mode === 'recovery' && onCancelRecovery && (
                    <button
                      type="button"
                      onClick={() => void onCancelRecovery()}
                      className="inline-flex h-10 w-full items-center justify-center gap-1.5 rounded-md border border-[#8492A6] bg-[#F8FAFC] px-3 text-sm font-medium text-[#4B5563] hover:bg-white hover:text-[#111827]"
                    >
                      <ArrowLeft className="size-4" />
                      <span>Return to Sign In</span>
                    </button>
                  )}
                </form>
              </>
            )}
          </div>
        </div>

        {/* Account Privacy Footer Note */}
        <p className="mt-4 flex items-center justify-center gap-1.5 text-center text-xs text-[#4B5563]">
          <ShieldCheck className="size-3.5 shrink-0 text-[#264182]" />
          <span>Each account has its own private cheques and bank balance.</span>
        </p>

        <AndroidAppDownloadCard variant="auth" />
      </div>
    </main>
  );
}
