import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Plus,
  FolderKanban,
  Users,
  MailPlus,
  Eye,
  Sparkles,
  CheckCircle,
  Rocket,
  MessageSquare,
  Calendar,
  Trash2,
  LogOut,
  UsersRound,
} from 'lucide-react';
import { AppLayout } from '../components/layout/AppLayout';
import { Avatar } from '../components/common/Avatar';
import { InviteModal } from '../components/common/InviteModal';
import { ApplyModal } from '../components/common/ApplyModal';
import { ConfirmDialog } from '../components/common/ConfirmDialog';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import {
  deleteProjectAndTeam,
  listMyProjects,
  listPublishedProjects,
} from '../services/projectService';
import { getStudentProfile, listStudents } from '../services/userService';
import { leaveTeam, listRealUserTeams } from '../services/teamService';
import { listRealReceivedInvitations } from '../services/invitationService';
import { subscribeDemoStore } from '../services/demoDataStore';
import { calculateDeterministicMatches, DEFAULT_MATCH_WEIGHTS } from '../utils/matching';
import { formatRelativeDate, formatShortDate } from '../utils/assets';
import type { Project, StudentProfile, Team } from '../types';

function getGreeting(): string {
  const hour = new Date().getHours();
  if (hour < 12) return 'Good Morning';
  if (hour < 17) return 'Good Afternoon';
  return 'Good Evening';
}

export default function DashboardPage() {
  const { user, profile, notifications, refreshBadges } = useAuth();
  const { showToast } = useToast();

  const [loading, setLoading] = useState(true);
  const [myProjects, setMyProjects] = useState<Project[]>([]);
  const [publishedProjects, setPublishedProjects] = useState<Project[]>([]);
  const [students, setStudents] = useState<StudentProfile[]>([]);
  const [realTeams, setRealTeams] = useState<Team[]>([]);
  const [selectedTeamId, setSelectedTeamId] = useState<string>('');
  const [realPendingInvitationsCount, setRealPendingInvitationsCount] = useState<number>(0);
  const [liveProfileViews, setLiveProfileViews] = useState<number>(profile?.profileViews ?? 0);
  const [inviteTarget, setInviteTarget] = useState<StudentProfile | null>(null);
  const [applyTarget, setApplyTarget] = useState<Project | null>(null);
  const [confirmDeleteOpen, setConfirmDeleteOpen] = useState(false);
  const [deletingTeam, setDeletingTeam] = useState(false);
  const [confirmLeaveOpen, setConfirmLeaveOpen] = useState(false);
  const [leavingTeam, setLeavingTeam] = useState(false);

  useEffect(() => {
    if (!user?.uid) return;
    let active = true;
    const loadDashboard = () => {
      setLoading(true);
      Promise.all([
        listMyProjects(user.uid).catch(() => []),
        listPublishedProjects(30).catch(() => []),
        listStudents(40).catch(() => []),
        listRealUserTeams(user.uid).catch(() => []),
        listRealReceivedInvitations(user.uid).catch(() => []),
        getStudentProfile(user.uid).catch(() => null),
      ])
        .then(([mine, pub, studs, userRealTeams, realInvites, freshProfile]) => {
          if (!active) return;
          setMyProjects(mine);
          setPublishedProjects(pub);
          setStudents(studs.filter((s) => s.uid !== user.uid));
          setRealTeams(userRealTeams);
          setSelectedTeamId((prev) =>
            prev && userRealTeams.some((t) => t.teamId === prev)
              ? prev
              : userRealTeams[0]?.teamId || ''
          );
          setRealPendingInvitationsCount(
            realInvites.filter((inv) => inv.status === 'Pending').length
          );
          setLiveProfileViews(freshProfile?.profileViews ?? profile?.profileViews ?? 0);
        })
        .finally(() => {
          if (active) setLoading(false);
        });
    };
    loadDashboard();
    const unsubDemo = subscribeDemoStore(loadDashboard);
    return () => {
      active = false;
      unsubDemo();
    };
  }, [user?.uid, profile?.profileViews]);

  const selectedTeam = useMemo(
    () => realTeams.find((t) => t.teamId === selectedTeamId) || realTeams[0] || null,
    [realTeams, selectedTeamId]
  );

  const selectedProjectMemberCount = selectedTeam ? selectedTeam.members.length : 0;
  const isSelectedTeamOwner = Boolean(selectedTeam && user && selectedTeam.ownerId === user.uid);

  const handleConfirmDeleteSelectedTeam = async () => {
    if (!selectedTeam) return;
    setDeletingTeam(true);
    try {
      await deleteProjectAndTeam(selectedTeam.teamId);
      const remainingTeams = realTeams.filter((t) => t.teamId !== selectedTeam.teamId);
      setRealTeams(remainingTeams);
      setMyProjects((prev) => prev.filter((p) => p.projectId !== selectedTeam.projectId));
      setSelectedTeamId(remainingTeams[0]?.teamId || '');
      showToast(`Deleted "${selectedTeam.projectName}" and its team.`, 'success');
      setConfirmDeleteOpen(false);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Unable to delete project and team.', 'error');
    } finally {
      setDeletingTeam(false);
    }
  };

  const handleConfirmLeaveSelectedTeam = async () => {
    if (!selectedTeam || !user?.uid) return;
    setLeavingTeam(true);
    try {
      await leaveTeam(selectedTeam.teamId, user.uid);
      const remainingTeams = realTeams.filter((t) => t.teamId !== selectedTeam.teamId);
      setRealTeams(remainingTeams);
      setSelectedTeamId(remainingTeams[0]?.teamId || '');
      showToast(`You left "${selectedTeam.projectName}".`, 'info');
      setConfirmLeaveOpen(false);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Unable to leave team.', 'error');
    } finally {
      setLeavingTeam(false);
    }
  };

  const recommendedTeammates = useMemo(() => {
    if (students.length === 0) return [];
    const activeProject = myProjects.find((p) => p.status === 'Published') || myProjects[0];
    const projectInput = {
      title: activeProject?.title || 'Your Next Project',
      category: activeProject?.category || profile?.interests?.[0] || 'AI/ML',
      requiredSkills: activeProject?.requiredSkills.length
        ? activeProject.requiredSkills
        : ['React', 'Python', 'Node.js', 'Machine Learning', 'UI/UX'],
      experienceLevel:
        activeProject?.experienceLevel || profile?.experienceLevel || ('Intermediate' as const),
      memberIds: activeProject?.memberIds || (user?.uid ? [user.uid] : []),
    };
    const currentTeamSkills = profile?.skills || [];
    const scored = calculateDeterministicMatches(
      projectInput,
      currentTeamSkills,
      students,
      DEFAULT_MATCH_WEIGHTS
    );
    const byId = new Map(students.map((s) => [s.uid, s]));
    return scored
      .slice(0, 3)
      .map((item) => ({
        student: byId.get(item.studentId)!,
        compatibilityScore: item.compatibilityScore,
      }))
      .filter((x) => Boolean(x.student));
  }, [students, myProjects, profile, user?.uid]);

  const trendingProjects = useMemo(() => {
    return publishedProjects
      .filter((p) => p.ownerId !== user?.uid)
      .sort((a, b) => Number(b.openPositionsCount > 0) - Number(a.openPositionsCount > 0))
      .slice(0, 3);
  }, [publishedProjects, user?.uid]);

  const upcomingDeadlines = useMemo(() => {
    const combined = [...myProjects, ...publishedProjects.filter((p) => p.memberIds.includes(user?.uid || ''))];
    const seen = new Set<string>();
    return combined
      .filter((p) => {
        if (seen.has(p.projectId) || !p.deadline) return false;
        seen.add(p.projectId);
        return true;
      })
      .sort((a, b) => new Date(a.deadline).getTime() - new Date(b.deadline).getTime())
      .slice(0, 4);
  }, [myProjects, publishedProjects, user?.uid]);

  const firstName = (profile?.fullName || user?.displayName || 'Builder').split(' ')[0];

  return (
    <AppLayout>
      {/* Welcome Banner */}
      <section className="flex flex-col sm:flex-row sm:items-center justify-between gap-gutter-md">
        <div>
          <h1 className="font-headline text-headline-lg-mobile lg:text-headline-md text-on-surface">
            {getGreeting()}, {firstName}!
          </h1>
          <p className="text-body-md text-text-secondary mt-1">
            Discover opportunities and build something extraordinary.
          </p>
        </div>
        <Link
          to="/projects/create"
          className="inline-flex items-center justify-center gap-2 px-gutter-lg py-2.5 rounded bg-primary text-on-primary hover:bg-primary-hover transition-colors shadow-sm self-start sm:self-auto text-label-lg"
        >
          <Plus className="w-4 h-4" aria-hidden="true" />
          <span>Create New Project</span>
        </Link>
      </section>

      {/* 4 Statistics Cards */}
      <section className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-gutter-md">
        <article className="bg-surface rounded-md border border-border p-gutter-lg shadow-sm flex flex-col gap-3">
          <div className="flex items-center justify-between">
            <span className="text-body-md text-text-secondary">Projects Created</span>
            <div className="w-9 h-9 rounded bg-primary-container text-on-primary-container flex items-center justify-center">
              <FolderKanban className="w-4 h-4" />
            </div>
          </div>
          <div className="flex items-baseline justify-between">
            <span className="font-headline text-headline-lg text-on-surface tabular-nums">
              {String(myProjects.length).padStart(2, '0')}
            </span>
            <Link
              to="/my-projects"
              className="px-2 py-0.5 rounded-full bg-success-container text-on-success-container text-label-md"
            >
              {myProjects.filter((p) => p.status === 'Published').length} live
            </Link>
          </div>
        </article>

        <article className="bg-surface rounded-md border border-border p-gutter-lg shadow-sm flex flex-col gap-3">
          <div className="flex items-center justify-between">
            <span className="text-body-md text-text-secondary">Team Members</span>
            <div className="w-9 h-9 rounded bg-secondary-container text-on-secondary-container flex items-center justify-center">
              <Users className="w-4 h-4" />
            </div>
          </div>
          <div className="flex items-baseline justify-between gap-2">
            <span className="font-headline text-headline-lg text-on-surface tabular-nums">
              {String(selectedProjectMemberCount).padStart(2, '0')}
            </span>
            <Link
              to={selectedTeam ? `/my-teams?teamId=${selectedTeam.teamId}` : '/my-teams'}
              className="px-2 py-0.5 rounded-full bg-success-container text-on-success-container text-label-md truncate max-w-[150px]"
              title={selectedTeam ? selectedTeam.projectName : 'No team yet'}
            >
              {selectedTeam ? selectedTeam.projectName : '0 teams'}
            </Link>
          </div>
        </article>

        <article className="bg-surface rounded-md border border-border p-gutter-lg shadow-sm flex flex-col gap-3">
          <div className="flex items-center justify-between">
            <span className="text-body-md text-text-secondary">Pending Invitations</span>
            <div className="w-9 h-9 rounded bg-warning-container text-on-warning-container flex items-center justify-center">
              <MailPlus className="w-4 h-4" />
            </div>
          </div>
          <div className="flex items-baseline justify-between">
            <span className="font-headline text-headline-lg text-on-surface tabular-nums">
              {String(realPendingInvitationsCount).padStart(2, '0')}
            </span>
            <Link
              to="/invitations"
              className="px-2 py-0.5 rounded-full bg-warning-container text-on-warning-container text-label-md"
            >
              Review
            </Link>
          </div>
        </article>

        <article className="bg-surface rounded-md border border-border p-gutter-lg shadow-sm flex flex-col gap-3">
          <div className="flex items-center justify-between">
            <span className="text-body-md text-text-secondary">Profile Views</span>
            <div className="w-9 h-9 rounded bg-accent-container text-on-accent-container flex items-center justify-center">
              <Eye className="w-4 h-4" />
            </div>
          </div>
          <div className="flex items-baseline justify-between">
            <span className="font-headline text-headline-lg text-on-surface tabular-nums">
              {liveProfileViews}
            </span>
            <Link
              to="/profile"
              className="px-2 py-0.5 rounded-full bg-primary-container text-on-primary-container text-label-md"
            >
              View profile
            </Link>
          </div>
        </article>
      </section>

      {/* Active Project Team (One Project at a Time - Real Firestore Data) */}
      <section className="bg-surface rounded-md border border-border p-gutter-lg shadow-sm flex flex-col gap-gutter-md">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-9 h-9 rounded bg-primary-container text-on-primary-container flex items-center justify-center shrink-0">
              <UsersRound className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <h2 className="font-headline text-headline-sm text-on-surface truncate">
                {selectedTeam ? `Team: ${selectedTeam.projectName}` : 'My Project Team'}
              </h2>
              <p className="text-body-sm text-text-secondary">
                {selectedTeam
                  ? `Showing ${selectedTeam.members.length} ${selectedTeam.members.length === 1 ? 'member' : 'members'} for this project`
                  : 'Create a project or join a team to see your project team members here.'}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            {realTeams.length > 1 && (
              <select
                aria-label="Select project team"
                value={selectedTeam?.teamId || ''}
                onChange={(e) => setSelectedTeamId(e.target.value)}
                className="rounded border border-border bg-background px-3 py-1.5 text-label-md text-on-surface focus:border-primary focus:outline-none"
              >
                {realTeams.map((t) => (
                  <option key={t.teamId} value={t.teamId}>
                    {t.projectName} ({t.members.length})
                  </option>
                ))}
              </select>
            )}
            {selectedTeam && (
              <>
                <Link
                  to={`/my-teams?teamId=${selectedTeam.teamId}`}
                  className="px-3 py-1.5 rounded border border-border text-label-md text-on-surface hover:bg-surface-subtle"
                >
                  Open Team
                </Link>
                {isSelectedTeamOwner ? (
                  <button
                    type="button"
                    onClick={() => setConfirmDeleteOpen(true)}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded border border-border text-label-md text-danger hover:bg-danger-container"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    <span>Delete Project &amp; Team</span>
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => setConfirmLeaveOpen(true)}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded border border-border text-label-md text-danger hover:bg-danger-container"
                  >
                    <LogOut className="w-3.5 h-3.5" />
                    <span>Leave Team</span>
                  </button>
                )}
              </>
            )}
          </div>
        </div>

        {loading ? (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
            {[1, 2].map((i) => (
              <div key={i} className="h-16 rounded border border-border bg-background animate-pulse" />
            ))}
          </div>
        ) : !selectedTeam ? (
          <div className="py-4 flex flex-wrap items-center justify-between gap-3 border-t border-border">
            <p className="text-body-sm text-text-secondary">
              You don&apos;t have any active real project teams yet.
            </p>
            <div className="flex items-center gap-2">
              <Link
                to="/projects/create"
                className="px-3.5 py-1.5 rounded bg-primary text-on-primary text-label-md hover:bg-primary-hover"
              >
                Create Project
              </Link>
              <Link
                to="/discover-projects"
                className="px-3.5 py-1.5 rounded border border-border text-on-surface text-label-md hover:bg-surface-subtle"
              >
                Explore Projects
              </Link>
            </div>
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
            {selectedTeam.members.map((member) => (
              <Link
                key={member.uid}
                to={member.uid === user?.uid ? '/profile' : `/students/${member.uid}`}
                className="p-3 rounded border border-border bg-background hover:border-primary flex items-center gap-3 transition-colors"
              >
                <Avatar src={member.avatar} name={member.name} size="md" />
                <div className="min-w-0">
                  <p className="text-label-lg text-on-surface truncate">
                    {member.name}
                    {member.uid === user?.uid ? ' (You)' : ''}
                  </p>
                  <p className="text-body-sm text-text-secondary truncate">{member.role}</p>
                </div>
              </Link>
            ))}
          </div>
        )}
      </section>

      {/* AI Recommended Teammates */}
      <section className="flex flex-col gap-gutter-md">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Sparkles className="w-5 h-5 text-accent" />
            <h2 className="font-headline text-headline-sm text-on-surface">
              Recommended Teammates
            </h2>
          </div>
          <Link
            to="/ai-recommendations"
            className="text-label-lg text-primary hover:text-primary-hover"
          >
            View all AI matches
          </Link>
        </div>

        {loading ? (
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-gutter-md">
            {[1, 2, 3].map((i) => (
              <div
                key={i}
                className="h-44 rounded-md border border-border bg-surface animate-pulse"
              />
            ))}
          </div>
        ) : recommendedTeammates.length === 0 ? (
          <div className="bg-surface rounded-md border border-border p-gutter-lg text-center flex flex-col items-center gap-2">
            <p className="text-body-md text-text-secondary">
              As more students join TeamFinder, AI-matched teammates will appear here.
            </p>
            <Link
              to="/discover-students"
              className="text-label-lg text-primary hover:underline"
            >
              Browse Student Directory
            </Link>
          </div>
        ) : (
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-gutter-md items-stretch">
            {recommendedTeammates.map(({ student, compatibilityScore }) => (
              <article
                key={student.uid}
                className="bg-surface rounded-md border border-border p-gutter-lg shadow-sm flex flex-col justify-between gap-gutter-md h-full"
              >
                <div className="flex flex-col gap-3">
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-center gap-3 min-w-0">
                      <Avatar src={student.photoURL} name={student.fullName} size="md" />
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5">
                          <h3 className="font-title text-title-md text-on-surface truncate">
                            {student.fullName}
                          </h3>
                          {student.isDemo && (
                            <span className="px-1.5 py-0.5 rounded bg-accent-container/70 text-on-accent-container text-[10px] font-medium shrink-0">
                              Demo
                            </span>
                          )}
                        </div>
                        <p className="text-body-sm text-text-secondary truncate">
                          {student.college || 'Student Member'}
                        </p>
                      </div>
                    </div>
                    <span className="px-2.5 py-1 rounded-full bg-accent-container text-on-accent-container font-mono text-mono-md tabular-nums shrink-0">
                      {compatibilityScore}%
                    </span>
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {(student.skills || []).slice(0, 4).map((skill) => (
                      <span
                        key={skill}
                        className="px-2.5 py-0.5 rounded-full bg-surface-subtle text-on-surface-subtle text-label-md"
                      >
                        {skill}
                      </span>
                    ))}
                  </div>
                </div>
                <div className="flex items-center gap-2 pt-3 border-t border-border">
                  <Link
                    to={`/students/${student.uid}`}
                    className="flex-1 text-center py-2 rounded border border-border text-label-lg text-on-surface hover:bg-surface-subtle"
                  >
                    View Profile
                  </Link>
                  <button
                    type="button"
                    onClick={() => setInviteTarget(student)}
                    className="flex-1 py-2 rounded bg-primary text-on-primary hover:bg-primary-hover text-label-lg"
                  >
                    Invite
                  </button>
                </div>
              </article>
            ))}
          </div>
        )}
      </section>

      {/* Trending Projects */}
      <section className="flex flex-col gap-gutter-md">
        <div className="flex items-center justify-between">
          <h2 className="font-headline text-headline-sm text-on-surface">Trending Projects</h2>
          <Link
            to="/discover-projects"
            className="text-label-lg text-primary hover:text-primary-hover"
          >
            Explore all
          </Link>
        </div>

        {loading ? (
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-gutter-md">
            {[1, 2, 3].map((i) => (
              <div
                key={i}
                className="h-44 rounded-md border border-border bg-surface animate-pulse"
              />
            ))}
          </div>
        ) : trendingProjects.length === 0 ? (
          <div className="bg-surface rounded-md border border-border p-gutter-lg flex flex-col sm:flex-row items-center justify-between gap-4">
            <div>
              <p className="font-title text-title-md text-on-surface">
                No open community projects yet
              </p>
              <p className="text-body-sm text-text-secondary">
                Be the first to publish an idea and recruit teammates across campus.
              </p>
            </div>
            <Link
              to="/projects/create"
              className="px-gutter-lg py-2 rounded bg-primary text-on-primary hover:bg-primary-hover text-label-lg shrink-0"
            >
              Publish a Project
            </Link>
          </div>
        ) : (
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-gutter-md items-stretch">
            {trendingProjects.map((proj) => {
              const isMember = proj.memberIds.includes(user?.uid || '');
              return (
                <article
                  key={proj.projectId}
                  className="bg-surface rounded-md border border-border p-gutter-lg shadow-sm flex flex-col justify-between gap-gutter-md h-full"
                >
                  <div className="flex flex-col gap-2.5">
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-1.5">
                        <span className="px-2.5 py-0.5 rounded-full bg-accent-container text-on-accent-container text-label-md">
                          {proj.category}
                        </span>
                        {proj.isDemo && (
                          <span className="px-1.5 py-0.5 rounded bg-surface-subtle text-text-secondary text-[10px] font-medium">
                            Demo
                          </span>
                        )}
                      </div>
                      <span className="text-body-sm text-text-secondary tabular-nums">
                        {proj.openPositionsCount}{' '}
                        {proj.openPositionsCount === 1 ? 'position' : 'positions'} open
                      </span>
                    </div>
                    <Link
                      to={`/projects/${proj.projectId}`}
                      className="font-title text-title-md text-on-surface hover:text-primary"
                    >
                      {proj.title}
                    </Link>
                    <p className="text-body-sm text-text-secondary line-clamp-2">
                      {proj.description}
                    </p>
                    <div className="flex flex-wrap gap-1.5">
                      {(proj.requiredSkills || []).slice(0, 3).map((skill) => (
                        <span
                          key={skill}
                          className="px-2 py-0.5 rounded-full bg-surface-subtle text-on-surface-subtle text-label-md"
                        >
                          {skill}
                        </span>
                      ))}
                    </div>
                  </div>
                  <div className="pt-3 border-t border-border flex items-center justify-between gap-2">
                    <span className="text-body-sm text-text-secondary truncate">
                      By {proj.ownerName}
                    </span>
                    {isMember ? (
                      <Link
                        to={`/projects/${proj.projectId}`}
                        className="px-4 py-1.5 rounded border border-border text-on-surface hover:bg-surface-subtle text-label-lg"
                      >
                        View
                      </Link>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setApplyTarget(proj)}
                        className="px-4 py-1.5 rounded bg-primary text-on-primary hover:bg-primary-hover text-label-lg"
                      >
                        Join
                      </button>
                    )}
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </section>

      {/* Bottom 2-Column: Recent Activity + Upcoming Deadlines */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-gutter-lg">
        <div className="lg:col-span-7 bg-surface rounded-md border border-border p-gutter-lg shadow-sm flex flex-col gap-gutter-md">
          <div className="flex items-center justify-between">
            <h2 className="font-headline text-headline-sm text-on-surface">Recent Activity</h2>
            <Link to="/notifications" className="text-label-md text-primary hover:underline">
              View all
            </Link>
          </div>
          {notifications.length === 0 ? (
            <div className="py-8 text-center text-body-md text-text-secondary">
              No recent activity yet. Invite teammates or apply to a project to get started!
            </div>
          ) : (
            <div className="divide-y divide-border">
              {notifications.slice(0, 5).map((item) => (
                <div key={item.notificationId} className="py-3 flex items-start gap-3">
                  <div
                    className={`w-8 h-8 rounded-full flex items-center justify-center shrink-0 ${
                      item.type.includes('accepted')
                        ? 'bg-success-container text-on-success-container'
                        : item.type === 'message'
                          ? 'bg-secondary-container text-on-secondary-container'
                          : item.type === 'project_update'
                            ? 'bg-accent-container text-on-accent-container'
                            : 'bg-primary-container text-on-primary-container'
                    }`}
                  >
                    {item.type.includes('accepted') ? (
                      <CheckCircle className="w-4 h-4" />
                    ) : item.type === 'message' ? (
                      <MessageSquare className="w-4 h-4" />
                    ) : item.type === 'project_update' ? (
                      <Rocket className="w-4 h-4" />
                    ) : (
                      <MailPlus className="w-4 h-4" />
                    )}
                  </div>
                  <div className="flex-1 min-w-0">
                    <p className="text-body-md text-on-surface">
                      <span className="font-semibold">{item.title}</span> — {item.message}
                    </p>
                    <p className="text-body-sm text-text-secondary">
                      {formatRelativeDate(item.createdAt)}
                    </p>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="lg:col-span-5 bg-surface rounded-md border border-border p-gutter-lg shadow-sm flex flex-col gap-gutter-md">
          <h2 className="font-headline text-headline-sm text-on-surface">
            Upcoming Project Deadlines
          </h2>
          {upcomingDeadlines.length === 0 ? (
            <div className="py-8 text-center flex flex-col items-center gap-2 text-text-secondary">
              <Calendar className="w-6 h-6" />
              <p className="text-body-md">No upcoming project deadlines scheduled yet.</p>
              <Link
                to="/projects/create"
                className="text-label-lg text-primary hover:underline"
              >
                Create a project with a target deadline
              </Link>
            </div>
          ) : (
            <div className="flex flex-col gap-3">
              {upcomingDeadlines.map((proj) => {
                const daysLeft = Math.ceil(
                  (new Date(proj.deadline).getTime() - Date.now()) / (1000 * 60 * 60 * 24)
                );
                return (
                  <Link
                    key={proj.projectId}
                    to={`/projects/${proj.projectId}`}
                    className="p-3.5 rounded border border-border bg-background hover:border-primary flex items-center justify-between gap-3 transition-colors"
                  >
                    <div className="min-w-0">
                      <p className="text-label-lg text-on-surface truncate">{proj.title}</p>
                      <p className="text-body-sm text-text-secondary">
                        {proj.projectType} • Due {formatShortDate(proj.deadline)}
                      </p>
                    </div>
                    <span
                      className={`px-2.5 py-1 rounded-full text-label-md shrink-0 tabular-nums ${
                        daysLeft <= 7
                          ? 'bg-warning-container text-on-warning-container'
                          : 'bg-primary-container text-on-primary-container'
                      }`}
                    >
                      {daysLeft < 0 ? 'Past due' : daysLeft === 0 ? 'Today' : `${daysLeft}d left`}
                    </span>
                  </Link>
                );
              })}
            </div>
          )}
        </div>
      </section>

      <InviteModal
        student={inviteTarget}
        onClose={() => setInviteTarget(null)}
        onInvited={refreshBadges}
      />
      <ApplyModal project={applyTarget} onClose={() => setApplyTarget(null)} />
      <ConfirmDialog
        open={confirmDeleteOpen}
        title={`Delete "${selectedTeam?.projectName || ''}" & its team?`}
        description="This permanently deletes the entire project and its associated team workspace. This action cannot be undone."
        confirmLabel="Delete Project & Team"
        danger
        loading={deletingTeam}
        onConfirm={handleConfirmDeleteSelectedTeam}
        onCancel={() => setConfirmDeleteOpen(false)}
      />
      <ConfirmDialog
        open={confirmLeaveOpen}
        title={`Leave "${selectedTeam?.projectName || ''}" team?`}
        description="You will be logged out of this team workspace and removed from the project roster."
        confirmLabel="Leave Team"
        danger
        loading={leavingTeam}
        onConfirm={handleConfirmLeaveSelectedTeam}
        onCancel={() => setConfirmLeaveOpen(false)}
      />
    </AppLayout>
  );
}
