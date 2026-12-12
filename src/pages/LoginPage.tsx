import { useEffect, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { Users, Mail, Lock, Chrome, Loader2, AlertCircle, CheckCircle2 } from 'lucide-react';
import { loginWithEmail, loginWithGoogle, requestPasswordReset } from '../services/authService';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { STITCH_IMAGES } from '../utils/assets';

const loginSchema = z.object({
  email: z.string().email('Please enter a valid college or personal email address.'),
  password: z.string().min(6, 'Password must be at least 6 characters.'),
  rememberMe: z.boolean().optional(),
});

type LoginFormValues = z.infer<typeof loginSchema>;

export default function LoginPage() {
  const { user, profile, authReady, refreshProfile } = useAuth();
  const { showToast } = useToast();
  const navigate = useNavigate();
  const location = useLocation();
  const [authError, setAuthError] = useState<string | null>(null);
  const [googleLoading, setGoogleLoading] = useState(false);
  const [showReset, setShowReset] = useState(false);
  const [resetEmail, setResetEmail] = useState('');
  const [resetSending, setResetSending] = useState(false);
  const [resetMessage, setResetMessage] = useState<string | null>(null);

  const isVerifiedRedirect = new URLSearchParams(location.search).get('verified') === '1';
  const fromPath =
    (location.state as { from?: { pathname?: string } } | null)?.from?.pathname || '/dashboard';

  useEffect(() => {
    if (authReady && user) {
      if (profile && !profile.onboardingCompleted) {
        navigate('/onboarding', { replace: true });
      } else {
        navigate(fromPath, { replace: true });
      }
    }
  }, [authReady, user, profile, navigate, fromPath]);

  const {
    register,
    handleSubmit,
    getValues,
    formState: { errors, isSubmitting },
  } = useForm<LoginFormValues>({
    resolver: zodResolver(loginSchema),
    defaultValues: {
      email: '',
      password: '',
      rememberMe: true,
    },
  });

  const onSubmit = async (values: LoginFormValues) => {
    setAuthError(null);
    try {
      await loginWithEmail(values.email, values.password);
      await refreshProfile();
      showToast('Welcome back to TeamFinder!', 'success');
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : 'Unable to sign in.');
    }
  };

  const handleGoogleSignIn = async () => {
    setAuthError(null);
    setGoogleLoading(true);
    try {
      const { profile: userProfile, isNew } = await loginWithGoogle();
      await refreshProfile();
      if (isNew || !userProfile.onboardingCompleted) {
        showToast('Signed in! Let us finish setting up your profile.', 'success');
        navigate('/onboarding', { replace: true });
      } else {
        showToast('Signed in with Google!', 'success');
        navigate(fromPath, { replace: true });
      }
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : 'Google sign-in failed.');
    } finally {
      setGoogleLoading(false);
    }
  };

  const handlePasswordReset = async () => {
    const emailToUse = resetEmail.trim() || getValues('email').trim();
    if (!emailToUse) {
      setAuthError('Enter your email address to receive a password reset link.');
      return;
    }
    setResetSending(true);
    setAuthError(null);
    setResetMessage(null);
    try {
      await requestPasswordReset(emailToUse);
      setResetMessage(`Password reset email sent to ${emailToUse}. Check your inbox.`);
      showToast('Password reset link sent.', 'success');
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : 'Failed to send reset link.');
    } finally {
      setResetSending(false);
    }
  };

  return (
    <div className="min-h-screen grid grid-cols-1 lg:grid-cols-12 bg-background text-on-background">
      {/* Left Illustration Panel */}
      <div className="lg:col-span-6 bg-primary-container p-gutter-lg lg:p-16 flex flex-col justify-between gap-gutter-xl border-b lg:border-b-0 lg:border-r border-border">
        <Link to="/" className="flex items-center gap-2.5 self-start">
          <div className="w-9 h-9 rounded bg-primary text-on-primary flex items-center justify-center shadow-sm">
            <Users className="w-5 h-5" />
          </div>
          <span className="font-headline text-title-lg text-on-surface">TeamFinder</span>
        </Link>

        <div className="max-w-lg mx-auto w-full flex flex-col gap-gutter-lg">
          <div className="rounded-lg overflow-hidden border border-border bg-surface shadow-sm p-3">
            <img
              src={STITCH_IMAGES.authIllustration}
              alt="Students connecting skills and building teams"
              className="w-full aspect-[4/3] object-cover rounded-md"
            />
          </div>
          <div>
            <h1 className="font-headline text-headline-lg-mobile lg:text-headline-lg text-on-surface">
              Welcome Back!
            </h1>
            <p className="text-body-lg text-on-primary-container mt-2">
              Your next great team is waiting for you.
            </p>
          </div>
        </div>

        <p className="text-body-sm text-on-primary-container">
          Find Your People. Build Your Future.
        </p>
      </div>

      {/* Right Login Form */}
      <main className="lg:col-span-6 bg-surface flex items-center justify-center p-gutter-lg sm:p-12">
        <div className="w-full max-w-md flex flex-col gap-gutter-lg">
          <div>
            <h2 className="font-headline text-headline-md text-on-surface">
              Sign in to your account
            </h2>
            <p className="text-body-md text-text-secondary mt-1">
              Enter your college email and password to continue.
            </p>
          </div>

          {authError && (
            <div
              role="alert"
              className="flex items-start gap-2.5 p-3.5 rounded-md bg-danger-container text-on-danger-container border border-danger/20 text-body-sm"
            >
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{authError}</span>
            </div>
          )}

          {isVerifiedRedirect && !resetMessage && (
            <div className="flex items-start gap-2.5 p-3.5 rounded-md bg-success-container text-on-success-container border border-success/20 text-body-sm">
              <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
              <span>Email verified successfully! Sign in below to access your TeamFinder account.</span>
            </div>
          )}

          {resetMessage && (
            <div className="flex items-start gap-2.5 p-3.5 rounded-md bg-success-container text-on-success-container border border-success/20 text-body-sm">
              <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{resetMessage}</span>
            </div>
          )}

          <form onSubmit={handleSubmit(onSubmit)} className="flex flex-col gap-gutter-md" noValidate>
            <label className="flex flex-col gap-1.5">
              <span className="text-label-md text-on-surface">Email address</span>
              <div className="relative flex items-center">
                <span
                  aria-hidden="true"
                  className="absolute left-3.5 text-text-secondary pointer-events-none flex items-center"
                >
                  <Mail className="w-4 h-4" />
                </span>
                <input
                  type="email"
                  autoComplete="email"
                  placeholder="you@college.edu"
                  {...register('email')}
                  className="w-full rounded border border-border bg-surface pl-10 pr-3.5 py-2.5 text-body-md text-on-surface placeholder:text-text-secondary focus:border-primary focus:ring-2 focus:ring-primary-container focus:outline-none"
                />
              </div>
              {errors.email && (
                <span className="text-body-sm text-danger">{errors.email.message}</span>
              )}
            </label>

            <label className="flex flex-col gap-1.5">
              <span className="text-label-md text-on-surface">Password</span>
              <div className="relative flex items-center">
                <span
                  aria-hidden="true"
                  className="absolute left-3.5 text-text-secondary pointer-events-none flex items-center"
                >
                  <Lock className="w-4 h-4" />
                </span>
                <input
                  type="password"
                  autoComplete="current-password"
                  placeholder="Enter your password"
                  {...register('password')}
                  className="w-full rounded border border-border bg-surface pl-10 pr-3.5 py-2.5 text-body-md text-on-surface placeholder:text-text-secondary focus:border-primary focus:ring-2 focus:ring-primary-container focus:outline-none"
                />
              </div>
              {errors.password && (
                <span className="text-body-sm text-danger">{errors.password.message}</span>
              )}
            </label>

            <div className="flex items-center justify-between gap-2">
              <label className="inline-flex items-center gap-2 text-body-sm text-on-surface cursor-pointer">
                <input
                  type="checkbox"
                  {...register('rememberMe')}
                  className="rounded border-border text-primary focus:ring-primary"
                />
                <span>Remember me</span>
              </label>
              <button
                type="button"
                onClick={() => {
                  setShowReset((prev) => !prev);
                  setResetEmail(getValues('email') || '');
                }}
                className="text-label-lg text-primary hover:text-primary-hover"
              >
                Forgot password?
              </button>
            </div>

            {showReset && (
              <div className="p-3.5 rounded-md bg-background border border-border flex flex-col gap-2.5">
                <p className="text-body-sm text-text-secondary">
                  Enter your account email and we will send a password reset link.
                </p>
                <div className="flex gap-2">
                  <input
                    type="email"
                    value={resetEmail}
                    onChange={(e) => setResetEmail(e.target.value)}
                    placeholder="you@college.edu"
                    className="flex-1 rounded border border-border bg-surface px-3 py-2 text-body-sm focus:border-primary focus:outline-none"
                  />
                  <button
                    type="button"
                    onClick={handlePasswordReset}
                    disabled={resetSending}
                    className="px-3.5 py-2 rounded bg-primary text-on-primary hover:bg-primary-hover text-label-md disabled:opacity-60"
                  >
                    {resetSending ? 'Sending...' : 'Send Link'}
                  </button>
                </div>
              </div>
            )}

            <button
              type="submit"
              disabled={isSubmitting || googleLoading}
              className="w-full inline-flex items-center justify-center gap-2 px-gutter-lg py-2.5 rounded bg-primary text-on-primary hover:bg-primary-hover transition-colors duration-state-change shadow-sm mt-1 text-label-lg disabled:opacity-60"
            >
              {isSubmitting && <Loader2 className="w-4 h-4 animate-spin" />}
              <span>{isSubmitting ? 'Signing in...' : 'Login'}</span>
            </button>
          </form>

          <div className="relative flex items-center justify-center">
            <div className="border-t border-border w-full" />
            <span className="bg-surface px-3 text-body-sm text-text-secondary shrink-0">or</span>
            <div className="border-t border-border w-full" />
          </div>

          <button
            type="button"
            onClick={handleGoogleSignIn}
            disabled={googleLoading || isSubmitting}
            className="w-full inline-flex items-center justify-center gap-2.5 px-gutter-lg py-2.5 rounded bg-surface text-on-surface border border-border hover:bg-surface-subtle transition-colors duration-state-change text-label-lg disabled:opacity-60"
          >
            {googleLoading ? (
              <Loader2 className="w-4 h-4 animate-spin text-secondary" />
            ) : (
              <Chrome className="w-4 h-4 text-secondary" />
            )}
            <span>{googleLoading ? 'Connecting with Google...' : 'Continue with Google'}</span>
          </button>

          <p className="text-center text-body-md text-text-secondary">
            New to TeamFinder?
            <Link to="/register" className="text-label-lg text-primary hover:text-primary-hover ml-1">
              Create Account
            </Link>
          </p>
        </div>
      </main>
    </div>
  );
}
