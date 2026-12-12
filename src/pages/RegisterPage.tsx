import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { Users, Chrome, Loader2, AlertCircle } from 'lucide-react';
import { loginWithGoogle, registerWithEmail } from '../services/authService';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { STITCH_IMAGES } from '../utils/assets';
import type { AcademicYear } from '../types';

const registerSchema = z
  .object({
    fullName: z.string().trim().min(2, 'Please enter your full name.').max(100),
    email: z.string().trim().email('Please enter a valid email address.'),
    college: z.string().trim().min(2, 'Please enter your college or university name.').max(120),
    academicYear: z.enum(['1st Year', '2nd Year', '3rd Year', '4th Year', 'Postgraduate']),
    password: z.string().min(6, 'Password must be at least 6 characters.'),
    confirmPassword: z.string().min(6, 'Please confirm your password.'),
    acceptTerms: z.boolean().refine((val) => val === true, {
      message: 'Please accept the Terms and Conditions to continue.',
    }),
  })
  .refine((data) => data.password === data.confirmPassword, {
    path: ['confirmPassword'],
    message: 'Passwords do not match.',
  });

type RegisterFormValues = z.infer<typeof registerSchema>;

export default function RegisterPage() {
  const { user, profile, authReady, refreshProfile } = useAuth();
  const { showToast } = useToast();
  const navigate = useNavigate();
  const [authError, setAuthError] = useState<string | null>(null);
  const [googleLoading, setGoogleLoading] = useState(false);

  useEffect(() => {
    if (authReady && user) {
      navigate(profile?.onboardingCompleted ? '/dashboard' : '/onboarding', { replace: true });
    }
  }, [authReady, user, profile, navigate]);

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<RegisterFormValues>({
    resolver: zodResolver(registerSchema),
    defaultValues: {
      fullName: '',
      email: '',
      college: '',
      academicYear: '3rd Year',
      password: '',
      confirmPassword: '',
      acceptTerms: true,
    },
  });

  const onSubmit = async (values: RegisterFormValues) => {
    setAuthError(null);
    try {
      const result = await registerWithEmail({
        fullName: values.fullName,
        email: values.email,
        password: values.password,
        college: values.college,
        academicYear: values.academicYear as AcademicYear,
      });
      await refreshProfile();
      if (result.verificationSent) {
        showToast('Account created! Check your inbox to verify your email.', 'success');
      } else if (result.verificationError) {
        showToast(result.verificationError, 'info');
      }
      navigate('/onboarding', { replace: true });
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : 'Unable to create account.');
    }
  };

  const handleGoogleSignUp = async () => {
    setAuthError(null);
    setGoogleLoading(true);
    try {
      const { profile: userProfile } = await loginWithGoogle();
      await refreshProfile();
      showToast('Welcome to TeamFinder!', 'success');
      navigate(userProfile.onboardingCompleted ? '/dashboard' : '/onboarding', { replace: true });
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : 'Google sign-up failed.');
    } finally {
      setGoogleLoading(false);
    }
  };

  return (
    <div className="min-h-screen grid grid-cols-1 lg:grid-cols-12 bg-background text-on-background">
      {/* Left Panel */}
      <div className="lg:col-span-5 bg-primary-container p-gutter-lg lg:p-12 flex flex-col justify-between gap-gutter-xl border-b lg:border-b-0 lg:border-r border-border">
        <Link to="/" className="flex items-center gap-2.5 self-start">
          <div className="w-9 h-9 rounded bg-primary text-on-primary flex items-center justify-center shadow-sm">
            <Users className="w-5 h-5" />
          </div>
          <span className="font-headline text-title-lg text-on-surface">TeamFinder</span>
        </Link>

        <div className="flex flex-col gap-gutter-lg">
          <div className="rounded-lg overflow-hidden border border-border bg-surface shadow-sm p-3">
            <img
              src={STITCH_IMAGES.authIllustration}
              alt="Student builders collaborating"
              className="w-full aspect-[4/3] object-cover rounded-md"
            />
          </div>
          <div>
            <h1 className="font-headline text-headline-md text-on-surface">
              Join the TeamFinder Community
            </h1>
            <p className="text-body-md text-on-primary-container mt-2">
              Connect with 12,480+ developers, designers, and innovators across 165+ colleges.
            </p>
          </div>
        </div>

        <p className="text-body-sm text-on-primary-container">
          Takes less than 2 minutes to set up your technical profile.
        </p>
      </div>

      {/* Right Registration Form */}
      <main className="lg:col-span-7 bg-surface flex items-center justify-center p-gutter-lg sm:p-12">
        <div className="w-full max-w-lg flex flex-col gap-gutter-lg">
          <div>
            <h2 className="font-headline text-headline-md text-on-surface">
              Create your student account
            </h2>
            <p className="text-body-md text-text-secondary mt-1">
              Start finding teammates for hackathons, startups, and research.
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

          <button
            type="button"
            onClick={handleGoogleSignUp}
            disabled={googleLoading || isSubmitting}
            className="w-full inline-flex items-center justify-center gap-2.5 px-gutter-lg py-2.5 rounded bg-surface text-on-surface border border-border hover:bg-surface-subtle transition-colors duration-state-change text-label-lg disabled:opacity-60"
          >
            {googleLoading ? (
              <Loader2 className="w-4 h-4 animate-spin text-secondary" />
            ) : (
              <Chrome className="w-4 h-4 text-secondary" />
            )}
            <span>{googleLoading ? 'Signing up with Google...' : 'Sign up with Google'}</span>
          </button>

          <div className="relative flex items-center justify-center">
            <div className="border-t border-border w-full" />
            <span className="bg-surface px-3 text-body-sm text-text-secondary shrink-0">
              or register with email
            </span>
            <div className="border-t border-border w-full" />
          </div>

          <form
            onSubmit={handleSubmit(onSubmit)}
            className="grid grid-cols-1 sm:grid-cols-2 gap-gutter-md"
            noValidate
          >
            <label className="flex flex-col gap-1.5 sm:col-span-2">
              <span className="text-label-md text-on-surface">Full Name</span>
              <input
                type="text"
                autoComplete="name"
                placeholder="Rahul Verma"
                {...register('fullName')}
                className="w-full rounded border border-border bg-surface px-3.5 py-2.5 text-body-md text-on-surface placeholder:text-text-secondary focus:border-primary focus:ring-2 focus:ring-primary-container focus:outline-none"
              />
              {errors.fullName && (
                <span className="text-body-sm text-danger">{errors.fullName.message}</span>
              )}
            </label>

            <label className="flex flex-col gap-1.5 sm:col-span-2">
              <span className="text-label-md text-on-surface">Email Address</span>
              <input
                type="email"
                autoComplete="email"
                placeholder="rahul.verma@iitb.ac.in"
                {...register('email')}
                className="w-full rounded border border-border bg-surface px-3.5 py-2.5 text-body-md text-on-surface placeholder:text-text-secondary focus:border-primary focus:ring-2 focus:ring-primary-container focus:outline-none"
              />
              {errors.email && (
                <span className="text-body-sm text-danger">{errors.email.message}</span>
              )}
            </label>

            <label className="flex flex-col gap-1.5">
              <span className="text-label-md text-on-surface">College Name</span>
              <input
                type="text"
                placeholder="IIT Bombay"
                {...register('college')}
                className="w-full rounded border border-border bg-surface px-3.5 py-2.5 text-body-md text-on-surface placeholder:text-text-secondary focus:border-primary focus:ring-2 focus:ring-primary-container focus:outline-none"
              />
              {errors.college && (
                <span className="text-body-sm text-danger">{errors.college.message}</span>
              )}
            </label>

            <label className="flex flex-col gap-1.5">
              <span className="text-label-md text-on-surface">Academic Year</span>
              <select
                {...register('academicYear')}
                className="w-full rounded border border-border bg-surface px-3.5 py-2.5 text-body-md text-on-surface focus:border-primary focus:ring-2 focus:ring-primary-container focus:outline-none"
              >
                <option value="1st Year">1st Year</option>
                <option value="2nd Year">2nd Year</option>
                <option value="3rd Year">3rd Year</option>
                <option value="4th Year">4th Year</option>
                <option value="Postgraduate">Postgraduate</option>
              </select>
            </label>

            <label className="flex flex-col gap-1.5">
              <span className="text-label-md text-on-surface">Password</span>
              <input
                type="password"
                autoComplete="new-password"
                placeholder="Create password"
                {...register('password')}
                className="w-full rounded border border-border bg-surface px-3.5 py-2.5 text-body-md text-on-surface placeholder:text-text-secondary focus:border-primary focus:ring-2 focus:ring-primary-container focus:outline-none"
              />
              {errors.password && (
                <span className="text-body-sm text-danger">{errors.password.message}</span>
              )}
            </label>

            <label className="flex flex-col gap-1.5">
              <span className="text-label-md text-on-surface">Confirm Password</span>
              <input
                type="password"
                autoComplete="new-password"
                placeholder="Repeat password"
                {...register('confirmPassword')}
                className="w-full rounded border border-border bg-surface px-3.5 py-2.5 text-body-md text-on-surface placeholder:text-text-secondary focus:border-primary focus:ring-2 focus:ring-primary-container focus:outline-none"
              />
              {errors.confirmPassword && (
                <span className="text-body-sm text-danger">{errors.confirmPassword.message}</span>
              )}
            </label>

            <div className="sm:col-span-2 flex flex-col gap-1 pt-1">
              <label className="flex items-start gap-2.5 text-body-sm text-text-secondary cursor-pointer">
                <input
                  type="checkbox"
                  {...register('acceptTerms')}
                  className="mt-0.5 rounded border-border text-primary focus:ring-primary"
                />
                <span>
                  I agree to the{' '}
                  <Link to="/" className="text-primary hover:underline">
                    Terms and Conditions
                  </Link>{' '}
                  and{' '}
                  <Link to="/" className="text-primary hover:underline">
                    Privacy Policy
                  </Link>
                  .
                </span>
              </label>
              {errors.acceptTerms && (
                <span className="text-body-sm text-danger">{errors.acceptTerms.message}</span>
              )}
            </div>

            <button
              type="submit"
              disabled={isSubmitting || googleLoading}
              className="sm:col-span-2 w-full inline-flex items-center justify-center gap-2 px-gutter-lg py-2.5 rounded bg-primary text-on-primary hover:bg-primary-hover transition-colors duration-state-change shadow-sm mt-1 text-label-lg disabled:opacity-60"
            >
              {isSubmitting && <Loader2 className="w-4 h-4 animate-spin" />}
              <span>{isSubmitting ? 'Creating Account...' : 'Create Account'}</span>
            </button>
          </form>

          <p className="text-center text-body-md text-text-secondary">
            Already have an account?
            <Link to="/login" className="text-label-lg text-primary hover:text-primary-hover ml-1">
              Login
            </Link>
          </p>
        </div>
      </main>
    </div>
  );
}
