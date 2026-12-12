import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import {
  Sparkles,
  SlidersHorizontal,
  RefreshCw,
  FolderPlus,
  AlertCircle,
  CheckCircle2,
  UserPlus,
} from 'lucide-react';
import { AppLayout } from '../components/layout/AppLayout';
import { Avatar } from '../components/common/Avatar';
import { InviteModal } from '../components/common/InviteModal';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { listMyProjects, listPublishedProjects } from '../services/projectService';
import { getTeamById } from '../services/teamService';
import { listStudents } from '../services/userService';
import { subscribeDemoStore } from '../services/demoDataStore';
import { fetchAIRecommendations, type RecommendationResponse } from '../services/recommendationService';
import { DEFAULT_MATCH_WEIGHTS } from '../utils/matching';
import type { AIRecommendationResult, MatchWeights, Project, StudentProfile } from '../types';

type SortFilter = 'highest' | 'complementary' | 'experience' | 'availability';

const EXP_ORDER: Record<string, number> = { Advanced: 3, Intermediate: 2, Beginner: 1 };
const AVAIL_ORDER: Record<string, number> = { Available: 3, 'In a Team': 2, Busy: 1 };

export default function AIRecommendationsPage() {
  const { user, profile } = useAuth();
  const { showToast } = useToast();
  const [searchParams, setSearchParams] = useSearchParams();

  const [myProjects, setMyProjects] = useState<Project[]>([]);
  const [sampleProjects, setSampleProjects] = useState<Project[]>([]);
  const [allStudents, setAllStudents] = useState<StudentProfile[]>([]);
  const [selectedProjectId, setSelectedProjectId] = useState<string>(searchParams.get('projectId') || '');
  const [loadingInit, setLoadingInit] = useState(true);
  const [loadingMatch, setLoadingMatch] = useState(false);

  const [weights, setWeights] = useState<MatchWeights>(DEFAULT_MATCH_WEIGHTS);
  const [showWeights, setShowWeights] = useState(false);
  const [sortBy, setSortBy] = useState<SortFilter>('highest');

  const [result, setResult] = useState<RecommendationResponse | null>(null);
  const [inviteTarget, setInviteTarget] = useState<StudentProfile | null>(null);

  useEffect(() => {
    if (!user) return;
    let active = true;

    const loadInit = () => {
      setLoadingInit(true);
      Promise.all([
        listMyProjects(user.uid).catch(() => []),
        listPublishedProjects(60).catch(() => []),
        listStudents(80).catch(() => []),
      ])
        .then(([mine, published, students]) => {
          if (!active) return;
          const mineIds = new Set(mine.map((p) => p.projectId));
          const samples = published.filter((p) => !mineIds.has(p.projectId));
          setMyProjects(mine);
          setSampleProjects(samples);
          setAllStudents(students);

          const allSelectable = [...mine, ...samples];
          const paramId = searchParams.get('projectId');
          if (paramId && allSelectable.some((p) => p.projectId === paramId)) {
            setSelectedProjectId(paramId);
          } else if (mine.length > 0) {
            setSelectedProjectId(mine[0].projectId);
          } else if (samples.length > 0) {
            setSelectedProjectId(samples[0].projectId);
          } else {
            setSelectedProjectId('');
          }
        })
        .catch((err) => {
          if (active) {
            showToast(err instanceof Error ? err.message : 'Failed to load projects or students.', 'error');
          }
        })
        .finally(() => {
          if (active) setLoadingInit(false);
        });
    };

    loadInit();
    const unsubDemo = subscribeDemoStore(loadInit);

    return () => {
      active = false;
      unsubDemo();
    };
  }, [user, searchParams, showToast]);

  const selectableProjects = useMemo(
    () => [...myProjects, ...sampleProjects],
    [myProjects, sampleProjects]
  );

  const selectedProject = useMemo(
    () => selectableProjects.find((p) => p.projectId === selectedProjectId) || null,
    [selectableProjects, selectedProjectId]
  );

  const runMatching = useCallback(
    async (project: Project, studentsList: StudentProfile[], activeWeights: MatchWeights) => {
      setLoadingMatch(true);
      try {
        const team = await getTeamById(project.projectId).catch(() => null);
        const existingSkillsSet = new Set<string>();
        if (project.ownerId === user?.uid && profile?.skills) {
          profile.skills.forEach((s) => existingSkillsSet.add(s));
        }
        if (team?.members) {
          team.members.forEach((m) => (m.skills || []).forEach((s) => existingSkillsSet.add(s)));
        }

        const candidates = studentsList.filter(
          (s) => s.uid !== user?.uid && !project.memberIds.includes(s.uid)
        );

        const response = await fetchAIRecommendations({
          project,
          existingTeamSkills: Array.from(existingSkillsSet),
          candidates,
          weights: activeWeights,
        });
        setResult(response);
      } catch (err) {
        showToast(err instanceof Error ? err.message : 'Could not run AI teammate matching.', 'error');
      } finally {
        setLoadingMatch(false);
      }
    },
    [profile?.skills, user?.uid, showToast]
  );

  useEffect(() => {
    if (!selectedProject || loadingInit) return;
    runMatching(selectedProject, allStudents, weights);
    // Run automatically when project changes or initial load completes
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedProject?.projectId, loadingInit]);

  const sortedRecommendations = useMemo(() => {
    if (!result?.recommendations) return [];
    const list = [...result.recommendations];
    if (sortBy === 'complementary') {
      return list.sort(
        (a, b) =>
          b.missingSkillsCovered.length - a.missingSkillsCovered.length ||
          b.complementarySkills.length - a.complementarySkills.length ||
          b.compatibilityScore - a.compatibilityScore
      );
    }
    if (sortBy === 'experience') {
      return list.sort(
        (a, b) =>
          (EXP_ORDER[b.experienceLevel] || 0) - (EXP_ORDER[a.experienceLevel] || 0) ||
          b.compatibilityScore - a.compatibilityScore
      );
    }
    if (sortBy === 'availability') {
      return list.sort(
        (a, b) =>
          (AVAIL_ORDER[b.availability] || 0) - (AVAIL_ORDER[a.availability] || 0) ||
          b.compatibilityScore - a.compatibilityScore
      );
    }
    return list.sort((a, b) => b.compatibilityScore - a.compatibilityScore);
  }, [result, sortBy]);

  const handleProjectChange = (projectId: string) => {
    setSelectedProjectId(projectId);
    setSearchParams(projectId ? { projectId } : {});
  };

  const handleInviteClick = (rec: AIRecommendationResult) => {
    const fullStudent = allStudents.find((s) => s.uid === rec.studentId);
    if (fullStudent) {
      setInviteTarget(fullStudent);
    } else {
      setInviteTarget({
        uid: rec.studentId,
        fullName: rec.studentName,
        photoURL: rec.avatar,
        college: rec.college,
        branch: '',
        academicYear: (rec.academicYear as StudentProfile['academicYear']) || '3rd Year',
        location: '',
        bio: '',
        skills: [...rec.matchedSkills, ...rec.complementarySkills],
        interests: [],
        experienceLevel: rec.experienceLevel,
        preferredRole: 'Contributor',
        collaborationType: 'Hackathons',
        availability: rec.availability,
        githubUsername: '',
        linkedinUrl: '',
        portfolioUrl: '',
        achievements: [],
        onboardingCompleted: true,
        profileViews: 0,
      });
    }
  };

  const getRingColor = (score: number) => {
    if (score >= 90) return { stroke: '#7C3AED', textClass: 'text-accent' };
    if (score >= 85) return { stroke: '#4F46E5', textClass: 'text-primary' };
    return { stroke: '#2563EB', textClass: 'text-secondary' };
  };

  const totalWeightSum =
    weights.requiredSkills +
    weights.complementarySkills +
    weights.interests +
    weights.availability +
    weights.experience;

  return (
    <AppLayout
      showSearch={false}
      headerLeft={
        <div className="flex items-center gap-2">
          <Sparkles className="w-5 h-5 text-accent" />
          <span className="font-title text-title-lg text-on-surface">AI Teammate Matching</span>
        </div>
      }
      headerRight={
        selectedProject ? (
          <button
            type="button"
            onClick={() => setShowWeights((v) => !v)}
            className="inline-flex items-center gap-2 px-3 py-1.5 rounded border border-border bg-surface text-label-md text-on-surface hover:bg-surface-subtle"
          >
            <SlidersHorizontal className="w-4 h-4 text-accent" />
            <span className="hidden sm:inline">Tune Weights</span>
          </button>
        ) : undefined
      }
    >
      {/* Header & Project Selector */}
      <section className="flex flex-col lg:flex-row lg:items-end justify-between gap-gutter-md">
        <div>
          <h1 className="font-headline text-headline-lg-mobile lg:text-headline-md text-on-surface">
            Meet Your Perfect Project Team
          </h1>
          <p className="text-body-md text-text-secondary mt-1">
            Our AI analyzes skills, interests, and project requirements to help you find compatible teammates.
          </p>
        </div>
        {selectableProjects.length > 0 && (
          <label className="flex flex-col gap-1 min-w-[260px]">
            <span className="text-label-md text-text-secondary">Selected Project</span>
            <select
              value={selectedProjectId}
              onChange={(e) => handleProjectChange(e.target.value)}
              className="rounded border border-border bg-surface px-3.5 py-2.5 text-label-lg text-on-surface shadow-sm focus:border-primary focus:outline-none"
            >
              {myProjects.length > 0 && (
                <optgroup label="My Projects">
                  {myProjects.map((proj) => (
                    <option key={proj.projectId} value={proj.projectId}>
                      {proj.title} ({proj.currentMemberCount}/{proj.maxTeamSize} Members)
                    </option>
                  ))}
                </optgroup>
              )}
              {sampleProjects.length > 0 && (
                <optgroup label="Community & Demo Projects">
                  {sampleProjects.map((proj) => (
                    <option key={proj.projectId} value={proj.projectId}>
                      {proj.title} {proj.isDemo ? '(Demo)' : ''}
                    </option>
                  ))}
                </optgroup>
              )}
            </select>
          </label>
        )}
      </section>

      {loadingInit ? (
        <div className="bg-surface rounded-md border border-border p-gutter-xl text-center text-body-md text-text-secondary">
          Loading your projects and student pool...
        </div>
      ) : selectableProjects.length === 0 ? (
        <section className="bg-surface rounded-md border border-border p-gutter-xl shadow-sm flex flex-col items-center text-center gap-gutter-md">
          <div className="w-12 h-12 rounded-full bg-accent-container text-accent flex items-center justify-center">
            <FolderPlus className="w-6 h-6" />
          </div>
          <div className="max-w-md">
            <h2 className="font-title text-title-lg text-on-surface">Create a project to unlock AI matching</h2>
            <p className="text-body-md text-text-secondary mt-1">
              Publish a hackathon, capstone, or startup project with required skills so TeamFinder can analyze your team&apos;s skill gaps and recommend compatible teammates.
            </p>
          </div>
          <Link
            to="/projects/create"
            className="inline-flex items-center gap-2 px-gutter-lg py-2.5 rounded bg-primary text-on-primary hover:bg-primary-hover text-label-lg shadow-sm"
          >
            <FolderPlus className="w-4 h-4" />
            <span>Create New Project</span>
          </Link>
        </section>
      ) : selectedProject ? (
        <>
          {/* Optional Weight Customization Panel */}
          {showWeights && (
            <section className="bg-surface rounded-md border border-accent/30 p-gutter-lg shadow-sm flex flex-col gap-gutter-md">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h2 className="font-title text-title-md text-on-surface">Match Scoring Weights</h2>
                  <p className="text-body-sm text-text-secondary">
                    Customize how compatibility scores prioritize required skills vs. complementary depth.
                  </p>
                </div>
                <span className="font-mono text-label-md px-2.5 py-1 rounded bg-surface-subtle text-on-surface tabular-nums">
                  Total Weight: {totalWeightSum}
                </span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-gutter-md">
                {(
                  [
                    ['requiredSkills', 'Required Skills'],
                    ['complementarySkills', 'Complementary Skills'],
                    ['interests', 'Domain Interests'],
                    ['availability', 'Availability'],
                    ['experience', 'Experience Level'],
                  ] as const
                ).map(([key, label]) => (
                  <label key={key} className="flex flex-col gap-1.5 bg-background rounded border border-border p-3">
                    <div className="flex items-center justify-between text-label-md">
                      <span className="text-on-surface">{label}</span>
                      <span className="font-mono text-accent tabular-nums">{weights[key]}%</span>
                    </div>
                    <input
                      type="range"
                      min={0}
                      max={60}
                      step={5}
                      value={weights[key]}
                      onChange={(e) =>
                        setWeights((prev) => ({ ...prev, [key]: Number(e.target.value) }))
                      }
                      className="accent-accent"
                    />
                  </label>
                ))}
              </div>

              <div className="flex flex-wrap items-center justify-end gap-2.5 pt-2 border-t border-border">
                <button
                  type="button"
                  onClick={() => setWeights(DEFAULT_MATCH_WEIGHTS)}
                  className="px-3.5 py-2 rounded border border-border text-label-md text-on-surface hover:bg-surface-subtle"
                >
                  Reset Defaults
                </button>
                <button
                  type="button"
                  disabled={loadingMatch}
                  onClick={() => runMatching(selectedProject, allStudents, weights)}
                  className="inline-flex items-center gap-2 px-gutter-md py-2 rounded bg-accent text-on-accent hover:opacity-95 text-label-lg shadow-sm disabled:opacity-60"
                >
                  <RefreshCw className={`w-4 h-4 ${loadingMatch ? 'animate-spin' : ''}`} />
                  <span>{loadingMatch ? 'Analyzing...' : 'Re-run AI Match'}</span>
                </button>
              </div>
            </section>
          )}

          {/* Skill Gap Analysis Card */}
          <section className="bg-surface rounded-md border border-border p-gutter-lg shadow-sm flex flex-col gap-gutter-md">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="font-title text-title-lg text-on-surface">
                Skill Gap Analysis — {selectedProject.title}
              </h2>
              <span className="px-3 py-1 rounded-full bg-accent-container text-on-accent-container text-label-md tabular-nums">
                {result?.skillGap.covered.length ?? 0} Skills Covered • {result?.skillGap.missing.length ?? 0} Missing
              </span>
            </div>

            {selectedProject.requiredSkills.length === 0 ? (
              <p className="text-body-sm text-text-secondary">
                No required skills specified on this project yet.{' '}
                <Link to={`/projects/${selectedProject.projectId}/edit`} className="text-primary hover:underline">
                  Add required skills
                </Link>{' '}
                for sharper gap detection.
              </p>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                {(result?.skillGap.covered || []).map((skill) => (
                  <div
                    key={`cov-${skill}`}
                    className="p-3.5 rounded border border-border bg-background flex items-center justify-between gap-2"
                  >
                    <span className="text-label-lg text-on-surface truncate">{skill}</span>
                    <span className="px-2.5 py-0.5 rounded-full bg-success-container text-on-success-container text-label-md shrink-0">
                      Covered
                    </span>
                  </div>
                ))}
                {(result?.skillGap.missing || []).map((skill, idx) => (
                  <div
                    key={`miss-${skill}`}
                    className="p-3.5 rounded border border-border bg-background flex items-center justify-between gap-2"
                  >
                    <span className="text-label-lg text-on-surface truncate">{skill}</span>
                    <span
                      className={`px-2.5 py-0.5 rounded-full text-label-md shrink-0 ${
                        idx % 2 === 0
                          ? 'bg-danger-container text-on-danger-container'
                          : 'bg-warning-container text-on-warning-container'
                      }`}
                    >
                      Missing
                    </span>
                  </div>
                ))}
              </div>
            )}
          </section>

          {/* AI Engine Banner / Notice */}
          {result?.aiStatus === 'gemini' ? (
            <div className="flex items-center gap-2 text-body-sm text-on-accent-container bg-accent-container border border-accent/20 rounded px-3.5 py-2">
              <CheckCircle2 className="w-4 h-4 text-accent shrink-0" />
              <span>AI explanations generated live based on your team&apos;s current skill gaps and candidate profiles.</span>
            </div>
          ) : result?.notice ? (
            <div className="flex items-center gap-2 text-body-sm text-on-warning-container bg-warning-container border border-warning/30 rounded px-3.5 py-2">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{result.notice}</span>
            </div>
          ) : null}

          {/* Filters Bar */}
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap gap-2">
              {(
                [
                  ['highest', 'Highest Match'],
                  ['complementary', 'Complementary Skills'],
                  ['experience', 'Experience'],
                  ['availability', 'Availability'],
                ] as const
              ).map(([key, label]) => (
                <button
                  key={key}
                  type="button"
                  onClick={() => setSortBy(key)}
                  className={`px-3.5 py-1.5 rounded-full text-label-md transition-colors ${
                    sortBy === key
                      ? 'bg-accent text-on-accent'
                      : 'bg-surface border border-border text-on-surface hover:border-accent'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>
            <div className="flex items-center gap-3">
              <span className="text-body-sm text-text-secondary tabular-nums">
                Showing top {sortedRecommendations.length} AI-ranked candidate
                {sortedRecommendations.length === 1 ? '' : 's'}
              </span>
              <button
                type="button"
                disabled={loadingMatch}
                onClick={() => runMatching(selectedProject, allStudents, weights)}
                className="inline-flex items-center gap-1.5 text-label-md text-accent hover:underline disabled:opacity-50"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${loadingMatch ? 'animate-spin' : ''}`} />
                <span>Refresh</span>
              </button>
            </div>
          </div>

          {/* AI Recommended Student Cards */}
          {loadingMatch ? (
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-gutter-lg">
              {[1, 2, 3].map((n) => (
                <div
                  key={n}
                  className="bg-surface rounded-md border border-border p-gutter-lg shadow-sm h-80 animate-pulse flex flex-col justify-between"
                >
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-3">
                      <div className="w-12 h-12 rounded-full bg-surface-subtle" />
                      <div className="space-y-2">
                        <div className="w-28 h-4 rounded bg-surface-subtle" />
                        <div className="w-36 h-3 rounded bg-surface-subtle" />
                      </div>
                    </div>
                    <div className="w-14 h-14 rounded-full bg-surface-subtle" />
                  </div>
                  <div className="h-24 rounded bg-surface-subtle" />
                  <div className="h-10 rounded bg-surface-subtle" />
                </div>
              ))}
            </div>
          ) : sortedRecommendations.length === 0 ? (
            <div className="bg-surface rounded-md border border-border p-gutter-xl text-center flex flex-col items-center gap-3">
              <p className="text-body-md text-text-secondary">
                No other student profiles are available to recommend for this project yet. Invite classmates to join TeamFinder or check back soon!
              </p>
              <Link
                to="/discover-students"
                className="px-gutter-lg py-2 rounded border border-border text-label-lg text-on-surface hover:bg-surface-subtle"
              >
                Browse All Students
              </Link>
            </div>
          ) : (
            <section className="grid grid-cols-1 lg:grid-cols-3 gap-gutter-lg items-stretch">
              {sortedRecommendations.map((rec) => {
                const ring = getRingColor(rec.compatibilityScore);
                return (
                  <article
                    key={rec.studentId}
                    className="bg-surface rounded-md border border-border p-gutter-lg shadow-sm flex flex-col justify-between gap-gutter-md h-full"
                  >
                    <div className="flex flex-col gap-gutter-md">
                      <div className="flex items-center justify-between gap-3">
                        <Link to={`/students/${rec.studentId}`} className="flex items-center gap-3 min-w-0 group">
                          <Avatar src={rec.avatar} name={rec.studentName} size="md" />
                          <div className="min-w-0">
                            <div className="flex items-center gap-1.5">
                              <h3 className="font-title text-title-md text-on-surface group-hover:text-primary truncate">
                                {rec.studentName}
                              </h3>
                              {rec.isDemo && (
                                <span className="px-1.5 py-0.5 rounded bg-accent-container/70 text-on-accent-container text-[10px] font-medium shrink-0">
                                  Demo
                                </span>
                              )}
                            </div>
                            <p className="text-body-sm text-text-secondary truncate">
                              {rec.college} • {rec.academicYear}
                            </p>
                          </div>
                        </Link>
                        {/* Circular Compatibility Indicator */}
                        <div className="relative w-14 h-14 flex items-center justify-center shrink-0">
                          <svg className="w-14 h-14 -rotate-90" viewBox="0 0 36 36">
                            <circle
                              cx="18"
                              cy="18"
                              r="15.5"
                              fill="none"
                              stroke="#E2E8F0"
                              strokeWidth="3"
                            />
                            <circle
                              cx="18"
                              cy="18"
                              r="15.5"
                              fill="none"
                              stroke={ring.stroke}
                              strokeWidth="3"
                              strokeDasharray={`${rec.compatibilityScore} 100`}
                              strokeLinecap="round"
                            />
                          </svg>
                          <span className={`absolute font-mono text-label-md tabular-nums ${ring.textClass}`}>
                            {rec.compatibilityScore}%
                          </span>
                        </div>
                      </div>

                      {rec.suggestedRole && (
                        <div className="flex items-center justify-between gap-2 px-3 py-1.5 rounded bg-primary-container/50 text-on-primary-container text-label-md">
                          <span className="text-text-secondary font-normal">Suggested Role</span>
                          <span className="font-semibold truncate">{rec.suggestedRole}</span>
                        </div>
                      )}

                      <div className="flex flex-col gap-2 bg-background rounded border border-border p-3">
                        <div>
                          <p className="text-label-sm text-text-secondary">Matched Skills</p>
                          <div className="flex flex-wrap gap-1.5 mt-1">
                            {rec.matchedSkills.length > 0 ? (
                              rec.matchedSkills.map((skill) => (
                                <span
                                  key={skill}
                                  className="px-2 py-0.5 rounded-full bg-primary-container text-on-primary-container text-label-md"
                                >
                                  {skill}
                                </span>
                              ))
                            ) : (
                              <span className="text-body-sm text-text-secondary">Cross-functional fit</span>
                            )}
                          </div>
                        </div>
                        <div>
                          <p className="text-label-sm text-text-secondary">Complementary Skills</p>
                          <div className="flex flex-wrap gap-1.5 mt-1">
                            {rec.complementarySkills.length > 0 ? (
                              rec.complementarySkills.map((skill) => (
                                <span
                                  key={skill}
                                  className="px-2 py-0.5 rounded-full bg-accent-container text-on-accent-container text-label-md"
                                >
                                  {skill}
                                </span>
                              ))
                            ) : (
                              <span className="text-body-sm text-text-secondary">Team depth</span>
                            )}
                          </div>
                        </div>
                        {rec.unmatchedRequiredSkills && rec.unmatchedRequiredSkills.length > 0 && (
                          <div>
                            <p className="text-label-sm text-text-secondary">Other Project Needs</p>
                            <p className="text-body-sm text-text-secondary mt-0.5 truncate">
                              {rec.unmatchedRequiredSkills.join(', ')}
                            </p>
                          </div>
                        )}
                      </div>

                      <p className="text-body-sm text-text-secondary">
                        &ldquo;{rec.explanation}&rdquo;
                      </p>
                    </div>

                    <div className="flex items-center gap-2 pt-1">
                      <button
                        type="button"
                        onClick={() => handleInviteClick(rec)}
                        className="flex-1 inline-flex items-center justify-center gap-2 py-2.5 rounded bg-primary text-on-primary hover:bg-primary-hover text-label-lg shadow-sm"
                      >
                        <UserPlus className="w-4 h-4" />
                        <span>Invite to Project</span>
                      </button>
                      <Link
                        to={`/students/${rec.studentId}`}
                        className="px-3.5 py-2.5 rounded border border-border text-label-lg text-on-surface hover:bg-surface-subtle"
                      >
                        Profile
                      </Link>
                    </div>
                  </article>
                );
              })}
            </section>
          )}
        </>
      ) : null}

      <InviteModal
        student={inviteTarget}
        defaultProjectId={selectedProject?.projectId}
        onClose={() => setInviteTarget(null)}
      />
    </AppLayout>
  );
}
