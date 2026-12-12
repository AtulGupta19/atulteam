import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import {
  ArrowLeft,
  MapPin,
  Github,
  Linkedin,
  Globe,
  UserPlus,
  MessageSquare,
  Edit3,
  Trophy,
  Award,
  Sparkles,
  Star,
  ExternalLink,
  Upload,
  Plus,
  X,
  Save,
  Eye,
  Briefcase,
} from 'lucide-react';
import { AppLayout } from '../components/layout/AppLayout';
import { Avatar } from '../components/common/Avatar';
import { InviteModal } from '../components/common/InviteModal';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import {
  getStudentProfile,
  incrementProfileViews,
  updateStudentProfile,
  uploadProfileAvatar,
} from '../services/userService';
import { fetchGitHubProfile } from '../services/githubService';
import { startOrGetDirectConversation } from '../services/messageService';
import {
  INTEREST_OPTIONS,
  PREFERRED_ROLES,
  SKILL_CATEGORIES,
  sanitizeExternalUrl,
} from '../utils/assets';
import type {
  AcademicYear,
  AvailabilityStatus,
  ExperienceLevel,
  GitHubProfileData,
  StudentProfile,
} from '../types';

const ACADEMIC_YEARS: AcademicYear[] = ['1st Year', '2nd Year', '3rd Year', '4th Year', 'Postgraduate'];
const AVAILABILITY_OPTIONS: AvailabilityStatus[] = ['Available', 'In a Team', 'Busy'];
const EXPERIENCE_OPTIONS: ExperienceLevel[] = ['Beginner', 'Intermediate', 'Advanced'];

export default function ProfilePage() {
  const { uid } = useParams<{ uid?: string }>();
  const navigate = useNavigate();
  const { user, profile: myProfile, refreshProfile } = useAuth();
  const { showToast } = useToast();

  const isOwnProfile = !uid || uid === user?.uid;
  const targetUid = uid || user?.uid || '';

  const [student, setStudent] = useState<StudentProfile | null>(null);
  const [loading, setLoading] = useState(true);
  const [startingChat, setStartingChat] = useState(false);
  const [inviteOpen, setInviteOpen] = useState(false);

  // GitHub live data state
  const [githubData, setGithubData] = useState<GitHubProfileData | null>(null);
  const [githubLoading, setGithubLoading] = useState(false);
  const [githubError, setGithubError] = useState<string | null>(null);

  // Edit profile modal state
  const [editOpen, setEditOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [uploadingAvatar, setUploadingAvatar] = useState(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const viewedRef = useRef<string | null>(null);

  const [formState, setFormState] = useState({
    fullName: '',
    college: '',
    branch: '',
    academicYear: '3rd Year' as AcademicYear,
    location: '',
    bio: '',
    availability: 'Available' as AvailabilityStatus,
    experienceLevel: 'Intermediate' as ExperienceLevel,
    preferredRole: PREFERRED_ROLES[0],
    collaborationType: 'Hackathons & Startup MVPs',
    githubUsername: '',
    linkedinUrl: '',
    portfolioUrl: '',
    skills: [] as string[],
    interests: [] as string[],
    achievements: [] as string[],
  });
  const [customSkill, setCustomSkill] = useState('');
  const [newAchievement, setNewAchievement] = useState('');

  useEffect(() => {
    if (!targetUid) return;
    let active = true;
    setLoading(true);

    const load = async () => {
      try {
        const fetched = isOwnProfile && myProfile ? myProfile : await getStudentProfile(targetUid);
        if (!active) return;
        setStudent(fetched);

        if (!isOwnProfile && fetched && viewedRef.current !== targetUid) {
          viewedRef.current = targetUid;
          incrementProfileViews(targetUid);
        }
      } catch (err) {
        if (active) {
          showToast(err instanceof Error ? err.message : 'Failed to load profile.', 'error');
        }
      } finally {
        if (active) setLoading(false);
      }
    };

    load();
    return () => {
      active = false;
    };
  }, [targetUid, isOwnProfile, myProfile, showToast]);

  useEffect(() => {
    const username = student?.githubUsername?.trim();
    if (!username) {
      setGithubData(null);
      setGithubError(null);
      return;
    }
    if (student?.isDemo) {
      const repos = student.demoGithubRepos || [];
      setGithubLoading(false);
      setGithubError(null);
      setGithubData({
        username,
        name: student.fullName,
        avatarUrl: student.photoURL,
        htmlUrl: `https://github.com/${encodeURIComponent(username)}`,
        bio: student.bio,
        publicRepos: repos.length + 6,
        followers: 18 + (student.profileViews % 30),
        repos,
      });
      return;
    }
    let active = true;
    setGithubLoading(true);
    setGithubError(null);
    fetchGitHubProfile(username)
      .then((data) => {
        if (active) setGithubData(data);
      })
      .catch((err) => {
        if (active) {
          setGithubData(null);
          setGithubError(err instanceof Error ? err.message : 'Unable to load GitHub repositories.');
        }
      })
      .finally(() => {
        if (active) setGithubLoading(false);
      });

    return () => {
      active = false;
    };
  }, [student?.githubUsername, student?.isDemo, student?.demoGithubRepos, student?.fullName, student?.photoURL, student?.bio, student?.profileViews]);

  const openEditor = () => {
    if (!student) return;
    setFormState({
      fullName: student.fullName || '',
      college: student.college || '',
      branch: student.branch || '',
      academicYear: student.academicYear || '3rd Year',
      location: student.location || '',
      bio: student.bio || '',
      availability: student.availability || 'Available',
      experienceLevel: student.experienceLevel || 'Intermediate',
      preferredRole: student.preferredRole || PREFERRED_ROLES[0],
      collaborationType: student.collaborationType || 'Hackathons & Startup MVPs',
      githubUsername: student.githubUsername || '',
      linkedinUrl: student.linkedinUrl || '',
      portfolioUrl: student.portfolioUrl || '',
      skills: student.skills || [],
      interests: student.interests || [],
      achievements: student.achievements || [],
    });
    setEditOpen(true);
  };

  const handleAvatarUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !user) return;
    setUploadingAvatar(true);
    try {
      const url = await uploadProfileAvatar(user.uid, file);
      setStudent((prev) => (prev ? { ...prev, photoURL: url } : prev));
      await refreshProfile();
      showToast('Profile photo updated!', 'success');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to upload profile photo.', 'error');
    } finally {
      setUploadingAvatar(false);
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) return;
    if (!formState.fullName.trim()) {
      showToast('Full name is required.', 'error');
      return;
    }
    setSaving(true);
    try {
      await updateStudentProfile(user.uid, {
        fullName: formState.fullName,
        college: formState.college,
        branch: formState.branch,
        academicYear: formState.academicYear,
        location: formState.location,
        bio: formState.bio,
        availability: formState.availability,
        experienceLevel: formState.experienceLevel,
        preferredRole: formState.preferredRole,
        collaborationType: formState.collaborationType,
        githubUsername: formState.githubUsername,
        linkedinUrl: formState.linkedinUrl,
        portfolioUrl: formState.portfolioUrl,
        skills: formState.skills,
        interests: formState.interests,
        achievements: formState.achievements,
        onboardingCompleted: true,
      });
      await refreshProfile();
      const updated = await getStudentProfile(user.uid);
      if (updated) setStudent(updated);
      setEditOpen(false);
      showToast('Profile updated successfully.', 'success');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to save profile changes.', 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleStartMessage = async () => {
    if (!myProfile || !student) return;
    setStartingChat(true);
    try {
      const conv = await startOrGetDirectConversation(myProfile, student);
      navigate(`/messages/${conv.conversationId}`);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Could not start conversation.', 'error');
    } finally {
      setStartingChat(false);
    }
  };

  const toggleSkill = (skill: string) => {
    setFormState((prev) => ({
      ...prev,
      skills: prev.skills.includes(skill)
        ? prev.skills.filter((s) => s !== skill)
        : prev.skills.length < 25
          ? [...prev.skills, skill]
          : prev.skills,
    }));
  };

  const addCustomSkill = () => {
    const clean = customSkill.trim();
    if (!clean) return;
    if (!formState.skills.includes(clean) && formState.skills.length < 25) {
      setFormState((prev) => ({ ...prev, skills: [...prev.skills, clean] }));
    }
    setCustomSkill('');
  };

  const toggleInterest = (interest: string) => {
    setFormState((prev) => ({
      ...prev,
      interests: prev.interests.includes(interest)
        ? prev.interests.filter((i) => i !== interest)
        : prev.interests.length < 15
          ? [...prev.interests, interest]
          : prev.interests,
    }));
  };

  const addAchievement = () => {
    const clean = newAchievement.trim();
    if (!clean || formState.achievements.length >= 10) return;
    setFormState((prev) => ({ ...prev, achievements: [...prev.achievements, clean] }));
    setNewAchievement('');
  };

  const groupedSkills = useMemo(() => {
    const skills = student?.skills || [];
    const groups: { category: string; items: string[]; isAccent: boolean }[] = [];
    const matched = new Set<string>();

    Object.entries(SKILL_CATEGORIES).forEach(([category, catSkills]) => {
      const hits = skills.filter((s) =>
        catSkills.some((cs) => cs.toLowerCase() === s.toLowerCase())
      );
      if (hits.length > 0) {
        hits.forEach((h) => matched.add(h));
        groups.push({
          category,
          items: hits,
          isAccent: category === 'AI / ML' || category === 'Design & Other',
        });
      }
    });

    const other = skills.filter((s) => !matched.has(s));
    if (other.length > 0) {
      groups.push({ category: 'Additional Skills', items: other, isAccent: false });
    }
    return groups;
  }, [student?.skills]);

  const proficiencyBars = useMemo(() => {
    const base =
      student?.experienceLevel === 'Advanced'
        ? 94
        : student?.experienceLevel === 'Intermediate'
          ? 84
          : 70;
    const colors = ['bg-primary', 'bg-accent', 'bg-secondary'];
    const labels =
      groupedSkills.length > 0
        ? groupedSkills.slice(0, 3).map((g) => `${g.items.slice(0, 2).join(' & ')} (${g.category})`)
        : (student?.skills || []).slice(0, 3);
    return labels.map((label, idx) => ({
      label,
      pct: Math.max(55, base - idx * 7),
      colorClass: colors[idx % colors.length],
    }));
  }, [groupedSkills, student?.experienceLevel, student?.skills]);

  const safeGithubUrl = student?.githubUsername
    ? `https://github.com/${encodeURIComponent(student.githubUsername.replace(/^@/, ''))}`
    : null;
  const safeLinkedinUrl = sanitizeExternalUrl(student?.linkedinUrl);
  const safePortfolioUrl = sanitizeExternalUrl(student?.portfolioUrl);

  const availabilityBadge =
    student?.availability === 'Available'
      ? {
          text: 'Available for Projects',
          cls: 'bg-success-container text-on-success-container',
        }
      : student?.availability === 'In a Team'
        ? {
            text: 'In a Team',
            cls: 'bg-warning-container text-on-warning-container',
          }
        : {
            text: 'Busy',
            cls: 'bg-surface-subtle text-on-surface-subtle',
          };

  return (
    <AppLayout
      showSearch={false}
      headerLeft={
        <Link
          to="/discover-students"
          className="inline-flex items-center gap-1.5 text-label-lg text-text-secondary hover:text-on-surface"
        >
          <ArrowLeft className="w-4 h-4" />
          <span>Back to Students</span>
        </Link>
      }
    >
      <div className="max-w-5xl w-full mx-auto flex flex-col gap-gutter-lg">
        {loading ? (
          <div className="bg-surface rounded-md border border-border p-gutter-xl text-center text-body-md text-text-secondary">
            Loading student profile...
          </div>
        ) : !student ? (
          <div className="bg-surface rounded-md border border-border p-gutter-xl text-center flex flex-col items-center gap-3">
            <h1 className="font-headline text-headline-sm text-on-surface">Student profile not found</h1>
            <p className="text-body-md text-text-secondary">
              This profile may have been removed or the link is invalid.
            </p>
            <Link
              to="/discover-students"
              className="px-gutter-lg py-2 rounded bg-primary text-on-primary hover:bg-primary-hover text-label-lg"
            >
              Browse Students
            </Link>
          </div>
        ) : (
          <>
            {/* Profile Header Card */}
            <section className="bg-surface rounded-md border border-border p-gutter-lg lg:p-gutter-xl shadow-sm flex flex-col md:flex-row md:items-center justify-between gap-gutter-lg">
              <div className="flex flex-col sm:flex-row sm:items-center gap-gutter-lg">
                <div className="relative shrink-0 self-start sm:self-center">
                  <Avatar src={student.photoURL} name={student.fullName} size="xl" />
                  {isOwnProfile && (
                    <>
                      <input
                        ref={fileInputRef}
                        type="file"
                        accept="image/jpeg,image/png,image/webp"
                        onChange={handleAvatarUpload}
                        className="hidden"
                      />
                      <button
                        type="button"
                        disabled={uploadingAvatar}
                        onClick={() => fileInputRef.current?.click()}
                        title="Change profile photo"
                        aria-label="Change profile photo"
                        className="absolute bottom-0 right-0 p-1.5 rounded-full bg-primary text-on-primary hover:bg-primary-hover shadow-sm border-2 border-surface"
                      >
                        <Upload className="w-3.5 h-3.5" />
                      </button>
                    </>
                  )}
                </div>
                <div className="flex flex-col gap-1.5">
                  <div className="flex flex-wrap items-center gap-2.5">
                    <h1 className="font-headline text-headline-md text-on-surface">
                      {student.fullName}
                    </h1>
                    <span className={`px-2.5 py-0.5 rounded-full text-label-md ${availabilityBadge.cls}`}>
                      {availabilityBadge.text}
                    </span>
                    {student.isDemo && (
                      <span className="px-2.5 py-0.5 rounded-full bg-accent-container text-on-accent-container text-label-md">
                        Demo Profile
                      </span>
                    )}
                  </div>
                  <p className="text-body-lg text-on-surface">
                    {student.college} • {student.branch || 'Engineering'} ({student.academicYear})
                  </p>
                  <div className="flex flex-wrap items-center gap-4 text-body-sm text-text-secondary">
                    {student.location && (
                      <span className="flex items-center gap-1.5">
                        <MapPin className="w-4 h-4" />
                        <span>{student.location}</span>
                      </span>
                    )}
                    <span className="flex items-center gap-1.5">
                      <Briefcase className="w-4 h-4" />
                      <span>{student.preferredRole || 'Student Builder'}</span>
                    </span>
                    <span className="flex items-center gap-1.5 tabular-nums">
                      <Eye className="w-4 h-4" />
                      <span>{student.profileViews ?? 0} views</span>
                    </span>
                  </div>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2.5">
                {safeGithubUrl && (
                  <a
                    href={safeGithubUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-2 px-3.5 py-2 rounded border border-border text-label-lg text-on-surface hover:bg-surface-subtle"
                  >
                    <Github className="w-4 h-4" />
                    <span>GitHub</span>
                  </a>
                )}
                {safeLinkedinUrl && (
                  <a
                    href={safeLinkedinUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-2 px-3.5 py-2 rounded border border-border text-label-lg text-on-surface hover:bg-surface-subtle"
                  >
                    <Linkedin className="w-4 h-4" />
                    <span>LinkedIn</span>
                  </a>
                )}
                {safePortfolioUrl && (
                  <a
                    href={safePortfolioUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-2 px-3.5 py-2 rounded border border-border text-label-lg text-on-surface hover:bg-surface-subtle"
                  >
                    <Globe className="w-4 h-4" />
                    <span>Portfolio</span>
                  </a>
                )}

                {isOwnProfile ? (
                  <button
                    type="button"
                    onClick={openEditor}
                    className="inline-flex items-center gap-2 px-gutter-lg py-2 rounded bg-primary text-on-primary hover:bg-primary-hover text-label-lg shadow-sm"
                  >
                    <Edit3 className="w-4 h-4" />
                    <span>Edit Profile</span>
                  </button>
                ) : (
                  <>
                    <button
                      type="button"
                      disabled={startingChat}
                      onClick={handleStartMessage}
                      className="inline-flex items-center gap-2 px-3.5 py-2 rounded border border-border text-label-lg text-on-surface hover:bg-surface-subtle disabled:opacity-60"
                    >
                      <MessageSquare className="w-4 h-4" />
                      <span>{startingChat ? 'Opening...' : 'Message'}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setInviteOpen(true)}
                      className="inline-flex items-center gap-2 px-gutter-lg py-2 rounded bg-primary text-on-primary hover:bg-primary-hover text-label-lg shadow-sm"
                    >
                      <UserPlus className="w-4 h-4" />
                      <span>Invite to Team</span>
                    </button>
                  </>
                )}
              </div>
            </section>

            {/* About + Skills + Portfolio + Sidebar */}
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-gutter-lg">
              <div className="lg:col-span-8 flex flex-col gap-gutter-lg">
                {/* About */}
                <section className="bg-surface rounded-md border border-border p-gutter-lg shadow-sm flex flex-col gap-2">
                  <h2 className="font-title text-title-lg text-on-surface">About</h2>
                  <p className="text-body-md text-text-secondary whitespace-pre-line">
                    {student.bio?.trim()
                      ? student.bio
                      : isOwnProfile
                        ? 'Tell potential teammates about your technical strengths, favorite hackathon domains, and what you love building.'
                        : `${student.fullName} is a ${student.academicYear} student at ${student.college} focused on ${student.preferredRole || 'collaborative projects'}.`}
                  </p>
                </section>

                {/* Technical Skills & Proficiency */}
                <section className="bg-surface rounded-md border border-border p-gutter-lg shadow-sm flex flex-col gap-gutter-md">
                  <h2 className="font-title text-title-lg text-on-surface">
                    Technical Skills &amp; Proficiency
                  </h2>
                  {groupedSkills.length === 0 ? (
                    <p className="text-body-sm text-text-secondary">
                      No technical skills added yet.
                      {isOwnProfile && (
                        <>
                          {' '}
                          <button
                            type="button"
                            onClick={openEditor}
                            className="text-primary hover:underline font-medium"
                          >
                            Add skills now
                          </button>
                        </>
                      )}
                    </p>
                  ) : (
                    <>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-gutter-md">
                        {groupedSkills.map((group) => (
                          <div key={group.category}>
                            <p className="text-label-md text-text-secondary mb-2">{group.category}</p>
                            <div className="flex flex-wrap gap-1.5">
                              {group.items.map((skill) => (
                                <span
                                  key={skill}
                                  className={`px-2.5 py-1 rounded-full text-label-md ${
                                    group.isAccent
                                      ? 'bg-accent-container text-on-accent-container'
                                      : 'bg-primary-container text-on-primary-container'
                                  }`}
                                >
                                  {skill}
                                </span>
                              ))}
                            </div>
                          </div>
                        ))}
                      </div>

                      {proficiencyBars.length > 0 && (
                        <div className="flex flex-col gap-3 pt-2 border-t border-border">
                          {proficiencyBars.map((bar) => (
                            <div key={bar.label}>
                              <div className="flex justify-between text-body-sm mb-1">
                                <span className="text-on-surface font-medium">{bar.label}</span>
                                <span className="text-text-secondary tabular-nums">{bar.pct}%</span>
                              </div>
                              <div className="h-2 rounded-full bg-surface-subtle overflow-hidden">
                                <div
                                  className={`h-full rounded-full ${bar.colorClass}`}
                                  style={{ width: `${bar.pct}%` }}
                                />
                              </div>
                            </div>
                          ))}
                        </div>
                      )}
                    </>
                  )}
                </section>

                {/* Live GitHub Repositories & Project Portfolio */}
                <section className="bg-surface rounded-md border border-border p-gutter-lg shadow-sm flex flex-col gap-gutter-md">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <Github className="w-5 h-5 text-on-surface" />
                      <h2 className="font-title text-title-lg text-on-surface">
                        Project Portfolio &amp; GitHub
                      </h2>
                    </div>
                    {githubData && (
                      <span className="text-label-md text-text-secondary tabular-nums">
                        {student.isDemo ? 'Demo GitHub • ' : ''}@{githubData.username} • {githubData.publicRepos} Public Repos • {githubData.followers} Followers
                      </span>
                    )}
                  </div>

                  {!student.githubUsername ? (
                    <div className="rounded border border-dashed border-border bg-background p-gutter-lg text-center flex flex-col items-center gap-2">
                      <p className="text-body-md text-text-secondary">
                        {isOwnProfile
                          ? 'Link your GitHub username to showcase your live public repositories here.'
                          : `${student.fullName} hasn't linked a public GitHub profile yet.`}
                      </p>
                      {isOwnProfile && (
                        <button
                          type="button"
                          onClick={openEditor}
                          className="text-label-lg text-primary hover:underline"
                        >
                          Add GitHub Username
                        </button>
                      )}
                    </div>
                  ) : githubLoading ? (
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-gutter-md">
                      {[1, 2].map((i) => (
                        <div
                          key={i}
                          className="p-gutter-md rounded border border-border bg-background h-32 animate-pulse"
                        />
                      ))}
                    </div>
                  ) : githubError ? (
                    <div className="rounded border border-border bg-background p-gutter-md text-body-sm text-text-secondary">
                      {githubError}
                    </div>
                  ) : githubData && githubData.repos.length > 0 ? (
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-gutter-md">
                      {githubData.repos.slice(0, 6).map((repo) => {
                        const safeRepo = sanitizeExternalUrl(repo.htmlUrl);
                        return (
                          <article
                            key={repo.id}
                            className="p-gutter-md rounded border border-border bg-background flex flex-col justify-between gap-3"
                          >
                            <div>
                              <div className="flex items-start justify-between gap-2">
                                <h3 className="font-title text-title-md text-on-surface break-words">
                                  {repo.name}
                                </h3>
                                <span className="inline-flex items-center gap-1 text-label-sm text-text-secondary tabular-nums shrink-0">
                                  <Star className="w-3.5 h-3.5 text-warning" />
                                  {repo.stargazersCount}
                                </span>
                              </div>
                              <p className="text-body-sm text-text-secondary mt-1 line-clamp-2">
                                {repo.description || 'Public GitHub repository.'}
                              </p>
                              <div className="flex flex-wrap gap-1.5 mt-3">
                                {repo.language && (
                                  <span className="px-2 py-0.5 rounded-full bg-surface border border-border text-label-sm text-on-surface">
                                    {repo.language}
                                  </span>
                                )}
                              </div>
                            </div>
                            {safeRepo && (
                              <a
                                href={safeRepo}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="inline-flex items-center gap-1.5 text-label-lg text-primary hover:underline"
                              >
                                <Github className="w-4 h-4" />
                                <span>View Repository</span>
                                <ExternalLink className="w-3.5 h-3.5" />
                              </a>
                            )}
                          </article>
                        );
                      })}
                    </div>
                  ) : (
                    <p className="text-body-sm text-text-secondary">
                      No public repositories found for @{student.githubUsername}.
                    </p>
                  )}
                </section>
              </div>

              {/* Right Column: Achievements, Interests, Collaboration Details */}
              <div className="lg:col-span-4 flex flex-col gap-gutter-lg">
                <section className="bg-surface rounded-md border border-border p-gutter-lg shadow-sm flex flex-col gap-3">
                  <h2 className="font-title text-title-lg text-on-surface">Achievements</h2>
                  {student.achievements && student.achievements.length > 0 ? (
                    <ul className="flex flex-col gap-3 text-body-sm">
                      {student.achievements.map((item, idx) => (
                        <li key={`${item}-${idx}`} className="flex items-start gap-2.5">
                          {idx % 3 === 0 ? (
                            <Trophy className="w-4 h-4 text-warning shrink-0 mt-0.5" />
                          ) : idx % 3 === 1 ? (
                            <Award className="w-4 h-4 text-primary shrink-0 mt-0.5" />
                          ) : (
                            <Sparkles className="w-4 h-4 text-accent shrink-0 mt-0.5" />
                          )}
                          <span className="text-on-surface">{item}</span>
                        </li>
                      ))}
                    </ul>
                  ) : (
                    <p className="text-body-sm text-text-secondary">
                      {isOwnProfile
                        ? 'Highlight hackathon wins, certifications, or publications in your profile.'
                        : 'No achievements listed yet.'}
                    </p>
                  )}
                </section>

                <section className="bg-surface rounded-md border border-border p-gutter-lg shadow-sm flex flex-col gap-3">
                  <h2 className="font-title text-title-lg text-on-surface">Interests</h2>
                  {student.interests && student.interests.length > 0 ? (
                    <div className="flex flex-wrap gap-2">
                      {student.interests.map((interest) => (
                        <span
                          key={interest}
                          className="px-3 py-1 rounded-full bg-surface-subtle text-on-surface-subtle text-label-md"
                        >
                          {interest}
                        </span>
                      ))}
                    </div>
                  ) : (
                    <p className="text-body-sm text-text-secondary">No collaboration interests listed yet.</p>
                  )}
                </section>

                <section className="bg-surface rounded-md border border-border p-gutter-lg shadow-sm flex flex-col gap-3">
                  <h2 className="font-title text-title-lg text-on-surface">Collaboration Profile</h2>
                  <dl className="flex flex-col gap-2.5 text-body-sm">
                    <div className="flex items-center justify-between gap-2 py-1.5 border-b border-border">
                      <dt className="text-text-secondary">Preferred Role</dt>
                      <dd className="text-on-surface font-medium text-right">
                        {student.preferredRole || 'Flexible'}
                      </dd>
                    </div>
                    <div className="flex items-center justify-between gap-2 py-1.5 border-b border-border">
                      <dt className="text-text-secondary">Experience</dt>
                      <dd className="text-on-surface font-medium text-right">
                        {student.experienceLevel}
                      </dd>
                    </div>
                    <div className="flex items-center justify-between gap-2 py-1.5 border-b border-border">
                      <dt className="text-text-secondary">Looking For</dt>
                      <dd className="text-on-surface font-medium text-right">
                        {student.collaborationType || 'Hackathons & Projects'}
                      </dd>
                    </div>
                    {typeof student.profileCompletion === 'number' && (
                      <div className="flex items-center justify-between gap-2 py-1.5">
                        <dt className="text-text-secondary">Profile Completion</dt>
                        <dd className="text-primary font-mono font-medium tabular-nums text-right">
                          {student.profileCompletion}%
                        </dd>
                      </div>
                    )}
                  </dl>
                </section>
              </div>
            </div>
          </>
        )}
      </div>

      {/* Invite Modal (when viewing another student) */}
      <InviteModal
        student={inviteOpen ? student : null}
        onClose={() => setInviteOpen(false)}
      />

      {/* Edit Profile Modal (own profile) */}
      {editOpen && isOwnProfile && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 bg-on-surface/50 flex items-center justify-center p-gutter-md"
        >
          <div className="bg-surface rounded-md border border-border shadow-lg max-w-3xl w-full max-h-[90vh] flex flex-col">
            <div className="px-gutter-lg py-gutter-md border-b border-border flex items-center justify-between shrink-0">
              <h2 className="font-headline text-headline-sm text-on-surface">Edit Student Profile</h2>
              <button
                type="button"
                onClick={() => setEditOpen(false)}
                aria-label="Close edit profile modal"
                className="p-1.5 rounded text-text-secondary hover:bg-surface-subtle"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSaveProfile} className="overflow-y-auto p-gutter-lg flex flex-col gap-gutter-lg">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-gutter-md">
                <label className="flex flex-col gap-1.5">
                  <span className="text-label-md text-on-surface">Full Name</span>
                  <input
                    type="text"
                    required
                    maxLength={100}
                    value={formState.fullName}
                    onChange={(e) => setFormState((s) => ({ ...s, fullName: e.target.value }))}
                    className="rounded border border-border bg-surface px-3 py-2 text-body-md text-on-surface focus:border-primary focus:outline-none"
                  />
                </label>
                <label className="flex flex-col gap-1.5">
                  <span className="text-label-md text-on-surface">College / University</span>
                  <input
                    type="text"
                    maxLength={120}
                    value={formState.college}
                    onChange={(e) => setFormState((s) => ({ ...s, college: e.target.value }))}
                    className="rounded border border-border bg-surface px-3 py-2 text-body-md text-on-surface focus:border-primary focus:outline-none"
                  />
                </label>
                <label className="flex flex-col gap-1.5">
                  <span className="text-label-md text-on-surface">Department / Branch</span>
                  <input
                    type="text"
                    maxLength={120}
                    value={formState.branch}
                    onChange={(e) => setFormState((s) => ({ ...s, branch: e.target.value }))}
                    className="rounded border border-border bg-surface px-3 py-2 text-body-md text-on-surface focus:border-primary focus:outline-none"
                  />
                </label>
                <label className="flex flex-col gap-1.5">
                  <span className="text-label-md text-on-surface">Academic Year</span>
                  <select
                    value={formState.academicYear}
                    onChange={(e) =>
                      setFormState((s) => ({ ...s, academicYear: e.target.value as AcademicYear }))
                    }
                    className="rounded border border-border bg-surface px-3 py-2 text-body-md text-on-surface focus:border-primary focus:outline-none"
                  >
                    {ACADEMIC_YEARS.map((y) => (
                      <option key={y} value={y}>
                        {y}
                      </option>
                    ))}
                  </select>
                </label>
                <label className="flex flex-col gap-1.5">
                  <span className="text-label-md text-on-surface">Location</span>
                  <input
                    type="text"
                    maxLength={120}
                    placeholder="e.g. Mumbai, India"
                    value={formState.location}
                    onChange={(e) => setFormState((s) => ({ ...s, location: e.target.value }))}
                    className="rounded border border-border bg-surface px-3 py-2 text-body-md text-on-surface focus:border-primary focus:outline-none"
                  />
                </label>
                <label className="flex flex-col gap-1.5">
                  <span className="text-label-md text-on-surface">Availability Status</span>
                  <select
                    value={formState.availability}
                    onChange={(e) =>
                      setFormState((s) => ({
                        ...s,
                        availability: e.target.value as AvailabilityStatus,
                      }))
                    }
                    className="rounded border border-border bg-surface px-3 py-2 text-body-md text-on-surface focus:border-primary focus:outline-none"
                  >
                    {AVAILABILITY_OPTIONS.map((a) => (
                      <option key={a} value={a}>
                        {a}
                      </option>
                    ))}
                  </select>
                </label>
                <label className="flex flex-col gap-1.5">
                  <span className="text-label-md text-on-surface">Experience Level</span>
                  <select
                    value={formState.experienceLevel}
                    onChange={(e) =>
                      setFormState((s) => ({
                        ...s,
                        experienceLevel: e.target.value as ExperienceLevel,
                      }))
                    }
                    className="rounded border border-border bg-surface px-3 py-2 text-body-md text-on-surface focus:border-primary focus:outline-none"
                  >
                    {EXPERIENCE_OPTIONS.map((lvl) => (
                      <option key={lvl} value={lvl}>
                        {lvl}
                      </option>
                    ))}
                  </select>
                </label>
                <label className="flex flex-col gap-1.5">
                  <span className="text-label-md text-on-surface">Preferred Role</span>
                  <select
                    value={formState.preferredRole}
                    onChange={(e) => setFormState((s) => ({ ...s, preferredRole: e.target.value }))}
                    className="rounded border border-border bg-surface px-3 py-2 text-body-md text-on-surface focus:border-primary focus:outline-none"
                  >
                    {PREFERRED_ROLES.map((role) => (
                      <option key={role} value={role}>
                        {role}
                      </option>
                    ))}
                  </select>
                </label>
              </div>

              <label className="flex flex-col gap-1.5">
                <span className="text-label-md text-on-surface">Bio</span>
                <textarea
                  rows={3}
                  maxLength={600}
                  value={formState.bio}
                  onChange={(e) => setFormState((s) => ({ ...s, bio: e.target.value }))}
                  placeholder="Share your background, technical interests, and what kind of teammates you work best with..."
                  className="rounded border border-border bg-surface px-3 py-2 text-body-md text-on-surface focus:border-primary focus:outline-none"
                />
              </label>

              {/* External Links */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-gutter-md">
                <label className="flex flex-col gap-1.5">
                  <span className="text-label-md text-on-surface">GitHub Username</span>
                  <input
                    type="text"
                    maxLength={60}
                    placeholder="e.g. octocat"
                    value={formState.githubUsername}
                    onChange={(e) => setFormState((s) => ({ ...s, githubUsername: e.target.value }))}
                    className="rounded border border-border bg-surface px-3 py-2 text-body-md text-on-surface focus:border-primary focus:outline-none"
                  />
                </label>
                <label className="flex flex-col gap-1.5">
                  <span className="text-label-md text-on-surface">LinkedIn URL</span>
                  <input
                    type="url"
                    maxLength={300}
                    placeholder="https://linkedin.com/in/..."
                    value={formState.linkedinUrl}
                    onChange={(e) => setFormState((s) => ({ ...s, linkedinUrl: e.target.value }))}
                    className="rounded border border-border bg-surface px-3 py-2 text-body-md text-on-surface focus:border-primary focus:outline-none"
                  />
                </label>
                <label className="flex flex-col gap-1.5">
                  <span className="text-label-md text-on-surface">Portfolio URL</span>
                  <input
                    type="url"
                    maxLength={300}
                    placeholder="https://..."
                    value={formState.portfolioUrl}
                    onChange={(e) => setFormState((s) => ({ ...s, portfolioUrl: e.target.value }))}
                    className="rounded border border-border bg-surface px-3 py-2 text-body-md text-on-surface focus:border-primary focus:outline-none"
                  />
                </label>
              </div>

              {/* Technical Skills */}
              <div className="flex flex-col gap-2.5">
                <span className="text-label-md text-on-surface">
                  Technical Skills ({formState.skills.length}/25)
                </span>
                <div className="flex gap-2">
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
                    placeholder="Add custom skill and press Enter..."
                    className="flex-1 rounded border border-border bg-surface px-3 py-1.5 text-body-sm text-on-surface focus:border-primary focus:outline-none"
                  />
                  <button
                    type="button"
                    onClick={addCustomSkill}
                    className="inline-flex items-center gap-1 px-3 py-1.5 rounded border border-border text-label-md text-on-surface hover:bg-surface-subtle"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    Add
                  </button>
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {Array.from(
                    new Set([...Object.values(SKILL_CATEGORIES).flat(), ...formState.skills])
                  ).map((skill) => {
                    const selected = formState.skills.includes(skill);
                    return (
                      <button
                        key={skill}
                        type="button"
                        onClick={() => toggleSkill(skill)}
                        className={`px-2.5 py-1 rounded-full text-label-md transition-colors ${
                          selected
                            ? 'bg-primary text-on-primary'
                            : 'bg-surface-subtle text-on-surface-subtle hover:bg-border'
                        }`}
                      >
                        {skill}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Interests */}
              <div className="flex flex-col gap-2">
                <span className="text-label-md text-on-surface">Collaboration Interests</span>
                <div className="flex flex-wrap gap-1.5">
                  {INTEREST_OPTIONS.map((interest) => {
                    const selected = formState.interests.includes(interest);
                    return (
                      <button
                        key={interest}
                        type="button"
                        onClick={() => toggleInterest(interest)}
                        className={`px-3 py-1 rounded-full text-label-md transition-colors ${
                          selected
                            ? 'bg-accent text-on-accent'
                            : 'bg-surface-subtle text-on-surface-subtle hover:bg-border'
                        }`}
                      >
                        {interest}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Achievements */}
              <div className="flex flex-col gap-2">
                <span className="text-label-md text-on-surface">
                  Achievements ({formState.achievements.length}/10)
                </span>
                <div className="flex gap-2">
                  <input
                    type="text"
                    value={newAchievement}
                    onChange={(e) => setNewAchievement(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        e.preventDefault();
                        addAchievement();
                      }
                    }}
                    placeholder="e.g. 1st Place — Smart India Hackathon 2025"
                    className="flex-1 rounded border border-border bg-surface px-3 py-1.5 text-body-sm text-on-surface focus:border-primary focus:outline-none"
                  />
                  <button
                    type="button"
                    onClick={addAchievement}
                    className="inline-flex items-center gap-1 px-3 py-1.5 rounded border border-border text-label-md text-on-surface hover:bg-surface-subtle"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    Add
                  </button>
                </div>
                {formState.achievements.length > 0 && (
                  <ul className="flex flex-col gap-1.5">
                    {formState.achievements.map((ach, idx) => (
                      <li
                        key={`${ach}-${idx}`}
                        className="flex items-center justify-between gap-2 px-3 py-1.5 rounded bg-background border border-border text-body-sm"
                      >
                        <span className="text-on-surface">{ach}</span>
                        <button
                          type="button"
                          onClick={() =>
                            setFormState((s) => ({
                              ...s,
                              achievements: s.achievements.filter((_, i) => i !== idx),
                            }))
                          }
                          aria-label="Remove achievement"
                          className="text-text-secondary hover:text-danger"
                        >
                          <X className="w-3.5 h-3.5" />
                        </button>
                      </li>
                    ))}
                  </ul>
                )}
              </div>

              <div className="flex items-center justify-end gap-2.5 pt-3 border-t border-border">
                <button
                  type="button"
                  onClick={() => setEditOpen(false)}
                  className="px-gutter-md py-2 rounded border border-border text-label-lg text-on-surface hover:bg-surface-subtle"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="inline-flex items-center gap-2 px-gutter-lg py-2 rounded bg-primary text-on-primary hover:bg-primary-hover text-label-lg shadow-sm disabled:opacity-60"
                >
                  <Save className="w-4 h-4" />
                  <span>{saving ? 'Saving...' : 'Save Changes'}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </AppLayout>
  );
}
