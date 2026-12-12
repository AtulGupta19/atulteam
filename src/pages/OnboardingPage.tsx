import { useEffect, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Users, Upload, Plus, Loader2, MailCheck, RefreshCw, LogOut } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { ensureUserDocuments, updateStudentProfile, uploadProfileAvatar } from '../services/userService';
import { logoutUser, resendVerificationEmail } from '../services/authService';
import { INTEREST_OPTIONS, PREFERRED_ROLES, SKILL_CATEGORIES } from '../utils/assets';
import { Avatar } from '../components/common/Avatar';
import type { AcademicYear, ExperienceLevel } from '../types';

const STEP_LABELS = ['Personal', 'Skills', 'Interests', 'Experience', 'Socials', 'Preferences'];

function extractGitHubUsername(raw: string): string {
  const trimmed = raw.trim();
  if (!trimmed) return '';
  try {
    if (trimmed.includes('github.com')) {
      const url = new URL(trimmed.startsWith('http') ? trimmed : `https://${trimmed}`);
      const parts = url.pathname.split('/').filter(Boolean);
      return (parts[0] || '').replace(/^@/, '');
    }
  } catch {
    // Fall through to plain username cleanup
  }
  return trimmed.replace(/^@/, '').replace(/\s+/g, '');
}

export default function OnboardingPage() {
  const { user, emailVerified, profile, refreshProfile } = useAuth();
  const { showToast } = useToast();
  const navigate = useNavigate();
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const [step, setStep] = useState(1);
  const [saving, setSaving] = useState(false);
  const [uploadingPhoto, setUploadingPhoto] = useState(false);
  const [customSkill, setCustomSkill] = useState('');
  const [resending, setResending] = useState(false);
  const [checking, setChecking] = useState(false);
  const [cooldown, setCooldown] = useState(0);

  useEffect(() => {
    if (cooldown <= 0) return;
    const timer = window.setInterval(() => {
      setCooldown((prev) => (prev <= 1 ? 0 : prev - 1));
    }, 1000);
    return () => window.clearInterval(timer);
  }, [cooldown]);

  // Form state hydrated from profile
  const [fullName, setFullName] = useState('');
  const [photoURL, setPhotoURL] = useState('');
  const [college, setCollege] = useState('');
  const [branch, setBranch] = useState('Computer Science & Engineering');
  const [academicYear, setAcademicYear] = useState<AcademicYear>('3rd Year');
  const [location, setLocation] = useState('');
  const [bio, setBio] = useState('');
  const [skills, setSkills] = useState<string[]>(['React', 'Python']);
  const [interests, setInterests] = useState<string[]>(['Web Development', 'Artificial Intelligence']);
  const [experienceLevel, setExperienceLevel] = useState<ExperienceLevel>('Intermediate');
  const [githubInput, setGithubInput] = useState('');
  const [linkedinUrl, setLinkedinUrl] = useState('');
  const [portfolioUrl, setPortfolioUrl] = useState('');
  const [preferredRole, setPreferredRole] = useState('Full-Stack Developer');
  const [collaborationType, setCollaborationType] = useState('Hackathons & Startup MVPs');
  const [isAvailable, setIsAvailable] = useState(true);

  useEffect(() => {
    if (profile) {
      setFullName(profile.fullName || user?.displayName || '');
      setPhotoURL(profile.photoURL || user?.photoURL || '');
      setCollege(profile.college || '');
      setBranch(profile.branch || 'Computer Science & Engineering');
      setAcademicYear(profile.academicYear || '3rd Year');
      setLocation(profile.location || '');
      setBio(profile.bio || '');
      if (profile.skills.length > 0) setSkills(profile.skills);
      if (profile.interests.length > 0) setInterests(profile.interests);
      setExperienceLevel(profile.experienceLevel || 'Intermediate');
      setGithubInput(profile.githubUsername || '');
      setLinkedinUrl(profile.linkedinUrl || '');
      setPortfolioUrl(profile.portfolioUrl || '');
      setPreferredRole(profile.preferredRole || 'Full-Stack Developer');
      setCollaborationType(profile.collaborationType || 'Hackathons & Startup MVPs');
      setIsAvailable(profile.availability === 'Available');
    } else if (user) {
      setFullName(user.displayName || '');
      setPhotoURL(user.photoURL || '');
    }
  }, [profile, user]);

  const toggleSkill = (skill: string) => {
    setSkills((prev) =>
      prev.includes(skill) ? prev.filter((s) => s !== skill) : prev.length < 25 ? [...prev, skill] : prev
    );
  };

  const addCustomSkill = () => {
    const trimmed = customSkill.trim();
    if (!trimmed) return;
    if (!skills.includes(trimmed) && skills.length < 25) {
      setSkills((prev) => [...prev, trimmed]);
    }
    setCustomSkill('');
  };

  const toggleInterest = (interest: string) => {
    setInterests((prev) =>
      prev.includes(interest)
        ? prev.filter((i) => i !== interest)
        : prev.length < 15
          ? [...prev, interest]
          : prev
    );
  };

  const handlePhotoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !user) return;
    setUploadingPhoto(true);
    try {
      const url = await uploadProfileAvatar(user.uid, file);
      setPhotoURL(url);
      showToast('Profile photo uploaded!', 'success');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Photo upload failed.', 'error');
    } finally {
      setUploadingPhoto(false);
    }
  };

  const handleComplete = async () => {
    if (!user) return;
    if (!emailVerified) {
      showToast('Please verify your email address before saving your profile.', 'info');
      return;
    }
    if (!fullName.trim() || !college.trim()) {
      showToast('Please enter your full name and college on Step 1.', 'error');
      setStep(1);
      return;
    }
    setSaving(true);
    try {
      await ensureUserDocuments(user, {
        fullName: fullName.trim(),
        college: college.trim(),
        academicYear,
      });
      await updateStudentProfile(user.uid, {
        fullName: fullName.trim(),
        photoURL,
        college: college.trim(),
        branch: branch.trim(),
        academicYear,
        location: location.trim(),
        bio: bio.trim(),
        skills,
        interests,
        experienceLevel,
        githubUsername: extractGitHubUsername(githubInput),
        linkedinUrl: linkedinUrl.trim(),
        portfolioUrl: portfolioUrl.trim(),
        preferredRole,
        collaborationType,
        availability: isAvailable ? 'Available' : 'Busy',
        onboardingCompleted: true,
      });
      await refreshProfile();
      showToast('Profile setup complete! Welcome to TeamFinder.', 'success');
      navigate('/dashboard', { replace: true });
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to save profile.', 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleCheckEmailVerified = async () => {
    setChecking(true);
    try {
      const verified = await refreshProfile();
      if (verified) {
        showToast('Email verified! Let us finish setting up your profile.', 'success');
      } else {
        showToast('Still waiting for verification. Please click the link in your inbox first.', 'info');
      }
    } finally {
      setChecking(false);
    }
  };

  const handleResendEmail = async () => {
    if (cooldown > 0) return;
    setResending(true);
    try {
      await resendVerificationEmail();
      const verified = await refreshProfile();
      if (verified) {
        showToast('Your email is already verified!', 'success');
      } else {
        setCooldown(60);
        showToast('Verification link sent! Please check your inbox and spam folder.', 'success');
      }
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Could not send verification email.', 'error');
    } finally {
      setResending(false);
    }
  };

  if (user && !emailVerified) {
    return (
      <div className="min-h-screen flex flex-col bg-background text-on-background">
        <header className="bg-surface border-b border-border">
          <div className="max-w-4xl mx-auto px-gutter-md sm:px-gutter-lg h-16 flex items-center justify-between">
            <Link to="/" title="Go to Home Page" className="flex items-center gap-2.5 hover:opacity-90 transition-opacity">
              <div className="w-8 h-8 rounded bg-primary text-on-primary flex items-center justify-center">
                <Users className="w-4 h-4" />
              </div>
              <span className="font-headline text-title-md text-on-surface">TeamFinder</span>
            </Link>
            <button
              type="button"
              onClick={async () => {
                await logoutUser();
                navigate('/login', { replace: true });
              }}
              className="inline-flex items-center gap-1.5 text-label-md text-text-secondary hover:text-on-surface"
            >
              <LogOut className="w-4 h-4" />
              <span>Sign Out</span>
            </button>
          </div>
        </header>

        <main className="flex-1 max-w-lg w-full mx-auto px-gutter-md py-12 flex items-center justify-center">
          <div className="w-full bg-surface rounded-md border border-border p-gutter-xl shadow-sm flex flex-col items-center text-center gap-gutter-md">
            <div className="w-12 h-12 rounded-full bg-primary-container text-primary flex items-center justify-center">
              <MailCheck className="w-6 h-6" />
            </div>
            <div>
              <h1 className="font-headline text-headline-sm text-on-surface">
                Verify your email address
              </h1>
              <p className="text-body-md text-text-secondary mt-2">
                We sent a verification link to <strong className="text-on-surface">{user.email}</strong>. Click the link in your inbox (or spam folder) to activate your account and complete your student profile.
              </p>
            </div>
            <div className="w-full flex flex-col gap-2.5 pt-2">
              <button
                type="button"
                disabled={checking}
                onClick={handleCheckEmailVerified}
                className="w-full inline-flex items-center justify-center gap-2 px-gutter-lg py-2.5 rounded bg-primary text-on-primary hover:bg-primary-hover text-label-lg shadow-sm disabled:opacity-60"
              >
                <RefreshCw className={`w-4 h-4 ${checking ? 'animate-spin' : ''}`} />
                <span>{checking ? 'Checking Verification...' : "I've Verified — Continue"}</span>
              </button>
              <button
                type="button"
                disabled={resending || cooldown > 0}
                onClick={handleResendEmail}
                className="w-full px-gutter-lg py-2.5 rounded border border-border text-label-lg text-on-surface hover:bg-surface-subtle disabled:opacity-60"
              >
                {resending
                  ? 'Sending Email...'
                  : cooldown > 0
                    ? `Resend Available in ${cooldown}s`
                    : 'Resend Verification Email'}
              </button>
            </div>
          </div>
        </main>
      </div>
    );
  }

  return (
    <div className="min-h-screen flex flex-col bg-background text-on-background">
      {/* Minimal Onboarding Header */}
      <header className="bg-surface border-b border-border">
        <div className="max-w-4xl mx-auto px-gutter-md sm:px-gutter-lg h-16 flex items-center justify-between">
          <Link to="/" title="Go to Home Page" className="flex items-center gap-2.5 hover:opacity-90 transition-opacity">
            <div className="w-8 h-8 rounded bg-primary text-on-primary flex items-center justify-center">
              <Users className="w-4 h-4" />
            </div>
            <span className="font-headline text-title-md text-on-surface">TeamFinder</span>
          </Link>
          <span className="text-label-lg text-text-secondary tabular-nums">Step {step} of 6</span>
        </div>
      </header>

      <main className="flex-1 max-w-4xl w-full mx-auto px-gutter-md sm:px-gutter-lg py-8 lg:py-12 flex flex-col gap-gutter-lg">
        {/* Progress Bar */}
        <div className="bg-surface rounded-md border border-border p-gutter-md sm:p-gutter-lg">
          <div className="grid grid-cols-6 gap-2 mb-3">
            {STEP_LABELS.map((label, idx) => {
              const stepNum = idx + 1;
              return (
                <button
                  key={label}
                  type="button"
                  onClick={() => setStep(stepNum)}
                  aria-label={`Go to step ${stepNum}: ${label}`}
                  className={`h-2 rounded-full transition-colors ${
                    stepNum <= step ? 'bg-primary' : 'bg-surface-subtle'
                  }`}
                />
              );
            })}
          </div>
          <div className="grid grid-cols-6 gap-2 text-center text-label-sm text-text-secondary">
            {STEP_LABELS.map((label, idx) => (
              <button
                key={label}
                type="button"
                onClick={() => setStep(idx + 1)}
                className={`truncate ${
                  idx + 1 === step ? 'text-primary font-semibold' : 'hover:text-on-surface'
                }`}
              >
                {label}
              </button>
            ))}
          </div>
        </div>

        {/* Wizard Card */}
        <div className="bg-surface rounded-md border border-border p-gutter-lg sm:p-gutter-xl shadow-sm">
          {/* Step 1: Personal Info */}
          {step === 1 && (
            <section className="flex flex-col gap-gutter-lg">
              <div>
                <h1 className="font-headline text-headline-md text-on-surface">
                  Personal Information
                </h1>
                <p className="text-body-md text-text-secondary mt-1">
                  Help teammates know who you are and where you study.
                </p>
              </div>
              <div className="flex items-center gap-gutter-md">
                <Avatar src={photoURL} name={fullName || 'Student'} size="xl" />
                <div>
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept="image/jpeg,image/png,image/webp"
                    onChange={handlePhotoUpload}
                    className="hidden"
                  />
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    disabled={uploadingPhoto}
                    className="inline-flex items-center gap-2 px-gutter-md py-2 rounded border border-border text-label-lg text-on-surface hover:bg-surface-subtle disabled:opacity-60"
                  >
                    {uploadingPhoto ? (
                      <Loader2 className="w-4 h-4 animate-spin" />
                    ) : (
                      <Upload className="w-4 h-4" />
                    )}
                    <span>{uploadingPhoto ? 'Uploading...' : 'Upload Photo'}</span>
                  </button>
                  <p className="text-body-sm text-text-secondary mt-1">JPG, PNG, or WebP under 2MB</p>
                </div>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-gutter-md">
                <label className="flex flex-col gap-1.5">
                  <span className="text-label-md text-on-surface">Full Name</span>
                  <input
                    type="text"
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    placeholder="Rahul Verma"
                    className="rounded border border-border px-3.5 py-2.5 text-body-md focus:border-primary focus:outline-none"
                  />
                </label>
                <label className="flex flex-col gap-1.5">
                  <span className="text-label-md text-on-surface">College Name</span>
                  <input
                    type="text"
                    value={college}
                    onChange={(e) => setCollege(e.target.value)}
                    placeholder="IIT Bombay"
                    className="rounded border border-border px-3.5 py-2.5 text-body-md focus:border-primary focus:outline-none"
                  />
                </label>
                <label className="flex flex-col gap-1.5">
                  <span className="text-label-md text-on-surface">Branch / Major</span>
                  <input
                    type="text"
                    value={branch}
                    onChange={(e) => setBranch(e.target.value)}
                    placeholder="Computer Science & Engineering"
                    className="rounded border border-border px-3.5 py-2.5 text-body-md focus:border-primary focus:outline-none"
                  />
                </label>
                <label className="flex flex-col gap-1.5">
                  <span className="text-label-md text-on-surface">Academic Year</span>
                  <select
                    value={academicYear}
                    onChange={(e) => setAcademicYear(e.target.value as AcademicYear)}
                    className="rounded border border-border px-3.5 py-2.5 text-body-md focus:border-primary focus:outline-none bg-surface"
                  >
                    <option value="1st Year">1st Year</option>
                    <option value="2nd Year">2nd Year</option>
                    <option value="3rd Year">3rd Year</option>
                    <option value="4th Year">4th Year</option>
                    <option value="Postgraduate">Postgraduate</option>
                  </select>
                </label>
                <label className="flex flex-col gap-1.5 sm:col-span-2">
                  <span className="text-label-md text-on-surface">Location</span>
                  <input
                    type="text"
                    value={location}
                    onChange={(e) => setLocation(e.target.value)}
                    placeholder="Mumbai, India"
                    className="rounded border border-border px-3.5 py-2.5 text-body-md focus:border-primary focus:outline-none"
                  />
                </label>
                <label className="flex flex-col gap-1.5 sm:col-span-2">
                  <span className="text-label-md text-on-surface">Short Bio (Optional)</span>
                  <textarea
                    rows={3}
                    value={bio}
                    onChange={(e) => setBio(e.target.value)}
                    placeholder="Tell peers what you love building, your hackathon goals, or your engineering strengths..."
                    className="rounded border border-border px-3.5 py-2.5 text-body-md focus:border-primary focus:outline-none"
                  />
                </label>
              </div>
            </section>
          )}

          {/* Step 2: Technical Skills */}
          {step === 2 && (
            <section className="flex flex-col gap-gutter-lg">
              <div>
                <h1 className="font-headline text-headline-md text-on-surface">
                  Select Your Technical Skills
                </h1>
                <p className="text-body-md text-text-secondary mt-1">
                  Choose the technologies you build with so AI can match you with complementary
                  teammates. ({skills.length} selected)
                </p>
              </div>

              <div className="flex flex-col gap-gutter-md">
                {Object.entries(SKILL_CATEGORIES).map(([category, items]) => (
                  <div key={category}>
                    <p className="text-label-md text-text-secondary mb-2">{category}</p>
                    <div className="flex flex-wrap gap-2">
                      {items.map((skill) => {
                        const selected = skills.includes(skill);
                        return (
                          <button
                            key={skill}
                            type="button"
                            onClick={() => toggleSkill(skill)}
                            className={`px-3.5 py-1.5 rounded-full border text-label-lg transition-colors ${
                              selected
                                ? 'border-primary bg-primary-container text-on-primary-container'
                                : 'border-border bg-surface text-on-surface hover:border-primary'
                            }`}
                          >
                            {skill}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                ))}

                <div className="pt-2">
                  <p className="text-label-md text-text-secondary mb-2">Add another skill</p>
                  <div className="flex gap-2 max-w-md">
                    <input
                      type="text"
                      value={customSkill}
                      onChange={(e) => setCustomSkill(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') {
                          e.preventDefault();
                          addCustomSkill();
                        }
                      }}
                      placeholder="e.g., Rust, Solidity, GraphQL"
                      className="flex-1 rounded border border-border px-3.5 py-2 text-body-md focus:border-primary focus:outline-none"
                    />
                    <button
                      type="button"
                      onClick={addCustomSkill}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded border border-border text-label-lg text-on-surface hover:bg-surface-subtle"
                    >
                      <Plus className="w-4 h-4" />
                      <span>Add</span>
                    </button>
                  </div>
                </div>
              </div>
            </section>
          )}

          {/* Step 3: Interests */}
          {step === 3 && (
            <section className="flex flex-col gap-gutter-lg">
              <div>
                <h1 className="font-headline text-headline-md text-on-surface">Project Interests</h1>
                <p className="text-body-md text-text-secondary mt-1">
                  Pick the domains you are excited to build in.
                </p>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                {INTEREST_OPTIONS.map((interest) => {
                  const selected = interests.includes(interest);
                  return (
                    <button
                      key={interest}
                      type="button"
                      onClick={() => toggleInterest(interest)}
                      className={`p-3.5 rounded-md border text-label-lg text-left transition-colors ${
                        selected
                          ? 'border-primary bg-primary-container text-on-primary-container'
                          : 'border-border bg-surface text-on-surface hover:border-primary'
                      }`}
                    >
                      {interest}
                    </button>
                  );
                })}
              </div>
            </section>
          )}

          {/* Step 4: Experience */}
          {step === 4 && (
            <section className="flex flex-col gap-gutter-lg">
              <div>
                <h1 className="font-headline text-headline-md text-on-surface">Experience Level</h1>
                <p className="text-body-md text-text-secondary mt-1">
                  Select the level that best reflects your project and hackathon experience.
                </p>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-gutter-md">
                {(
                  [
                    {
                      level: 'Beginner',
                      desc: 'First hackathon or learning core fundamentals',
                    },
                    {
                      level: 'Intermediate',
                      desc: 'Built 2-5 projects and shipped working MVPs',
                    },
                    {
                      level: 'Advanced',
                      desc: 'Led teams, won hackathons, or interned in prod',
                    },
                  ] as const
                ).map((item) => {
                  const selected = experienceLevel === item.level;
                  return (
                    <label
                      key={item.level}
                      className={`p-gutter-lg rounded-md cursor-pointer flex flex-col gap-1 transition-colors ${
                        selected
                          ? 'border-2 border-primary bg-primary-container'
                          : 'border border-border hover:border-primary bg-surface'
                      }`}
                    >
                      <input
                        type="radio"
                        name="exp"
                        checked={selected}
                        onChange={() => setExperienceLevel(item.level)}
                        className="text-primary mb-2"
                      />
                      <span
                        className={`font-title text-title-md ${
                          selected ? 'text-on-primary-container' : 'text-on-surface'
                        }`}
                      >
                        {item.level}
                      </span>
                      <span
                        className={`text-body-sm ${
                          selected ? 'text-on-primary-container' : 'text-text-secondary'
                        }`}
                      >
                        {item.desc}
                      </span>
                    </label>
                  );
                })}
              </div>
            </section>
          )}

          {/* Step 5: Social Links */}
          {step === 5 && (
            <section className="flex flex-col gap-gutter-lg">
              <div>
                <h1 className="font-headline text-headline-md text-on-surface">
                  Social &amp; Portfolio Links
                </h1>
                <p className="text-body-md text-text-secondary mt-1">
                  Add links so teams can review your live GitHub repositories and design work.
                </p>
              </div>
              <div className="flex flex-col gap-gutter-md">
                <label className="flex flex-col gap-1.5">
                  <span className="text-label-md text-on-surface">GitHub Username or Profile URL</span>
                  <input
                    type="text"
                    value={githubInput}
                    onChange={(e) => setGithubInput(e.target.value)}
                    placeholder="e.g., octocat or https://github.com/octocat"
                    className="rounded border border-border px-3.5 py-2.5 text-body-md focus:border-primary focus:outline-none"
                  />
                  <span className="text-body-sm text-text-secondary">
                    We use your public GitHub username to display your top repositories on your
                    profile.
                  </span>
                </label>
                <label className="flex flex-col gap-1.5">
                  <span className="text-label-md text-on-surface">LinkedIn Profile</span>
                  <input
                    type="url"
                    value={linkedinUrl}
                    onChange={(e) => setLinkedinUrl(e.target.value)}
                    placeholder="https://linkedin.com/in/your-handle"
                    className="rounded border border-border px-3.5 py-2.5 text-body-md focus:border-primary focus:outline-none"
                  />
                </label>
                <label className="flex flex-col gap-1.5">
                  <span className="text-label-md text-on-surface">Portfolio Website</span>
                  <input
                    type="url"
                    value={portfolioUrl}
                    onChange={(e) => setPortfolioUrl(e.target.value)}
                    placeholder="https://yourportfolio.dev"
                    className="rounded border border-border px-3.5 py-2.5 text-body-md focus:border-primary focus:outline-none"
                  />
                </label>
              </div>
            </section>
          )}

          {/* Step 6: Preferences */}
          {step === 6 && (
            <section className="flex flex-col gap-gutter-lg">
              <div>
                <h1 className="font-headline text-headline-md text-on-surface">
                  Collaboration Preferences
                </h1>
                <p className="text-body-md text-text-secondary mt-1">
                  Let teams know how and when you want to collaborate.
                </p>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-gutter-md">
                <label className="flex flex-col gap-1.5">
                  <span className="text-label-md text-on-surface">Preferred Project Role</span>
                  <select
                    value={preferredRole}
                    onChange={(e) => setPreferredRole(e.target.value)}
                    className="rounded border border-border px-3.5 py-2.5 text-body-md bg-surface focus:border-primary focus:outline-none"
                  >
                    {PREFERRED_ROLES.map((role) => (
                      <option key={role} value={role}>
                        {role}
                      </option>
                    ))}
                  </select>
                </label>
                <label className="flex flex-col gap-1.5">
                  <span className="text-label-md text-on-surface">
                    Preferred Collaboration Type
                  </span>
                  <select
                    value={collaborationType}
                    onChange={(e) => setCollaborationType(e.target.value)}
                    className="rounded border border-border px-3.5 py-2.5 text-body-md bg-surface focus:border-primary focus:outline-none"
                  >
                    <option value="Hackathons & Startup MVPs">Hackathons &amp; Startup MVPs</option>
                    <option value="Research Projects">Research Projects</option>
                    <option value="Academic Coursework">Academic Coursework</option>
                    <option value="Open Source & Competitions">Open Source &amp; Competitions</option>
                  </select>
                </label>
                <label className="sm:col-span-2 flex items-center justify-between p-4 rounded-md border border-border bg-background cursor-pointer">
                  <div>
                    <p className="text-label-lg text-on-surface">Available for New Projects</p>
                    <p className="text-body-sm text-text-secondary">
                      Show your profile as open to team invitations
                    </p>
                  </div>
                  <input
                    type="checkbox"
                    checked={isAvailable}
                    onChange={(e) => setIsAvailable(e.target.checked)}
                    className="rounded border-border text-primary w-5 h-5"
                  />
                </label>
              </div>
            </section>
          )}

          {/* Footer Controls */}
          <div className="pt-gutter-lg mt-gutter-lg border-t border-border flex items-center justify-between gap-gutter-md">
            <button
              type="button"
              disabled={step === 1 || saving}
              onClick={() => setStep((s) => Math.max(1, s - 1))}
              className="px-gutter-lg py-2.5 rounded border border-border text-label-lg text-on-surface hover:bg-surface-subtle transition-colors disabled:opacity-40"
            >
              Previous
            </button>
            <div className="flex items-center gap-3">
              {step < 6 ? (
                <button
                  type="button"
                  onClick={() => setStep((s) => Math.min(6, s + 1))}
                  className="px-gutter-lg py-2.5 rounded bg-primary text-on-primary hover:bg-primary-hover text-label-lg transition-colors shadow-sm"
                >
                  Continue
                </button>
              ) : (
                <button
                  type="button"
                  onClick={handleComplete}
                  disabled={saving}
                  className="inline-flex items-center gap-2 px-gutter-lg py-2.5 rounded bg-primary text-on-primary hover:bg-primary-hover text-label-lg transition-colors shadow-sm disabled:opacity-60"
                >
                  {saving && <Loader2 className="w-4 h-4 animate-spin" />}
                  <span>{saving ? 'Saving Profile...' : 'Complete Profile'}</span>
                </button>
              )}
            </div>
          </div>
        </div>
      </main>
    </div>
  );
}
