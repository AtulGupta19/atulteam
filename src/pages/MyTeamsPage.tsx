import { useEffect, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { UsersRound, MessageSquare, UserMinus, Edit2, Check, X, Trash2, LogOut } from 'lucide-react';
import { AppLayout } from '../components/layout/AppLayout';
import { Avatar } from '../components/common/Avatar';
import { ConfirmDialog } from '../components/common/ConfirmDialog';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import {
  deleteTeamAndProject,
  leaveTeam,
  listUserTeams,
  removeTeamMember,
  updateTeamMemberRole,
  updateTeamProgress,
} from '../services/teamService';
import { startOrGetDirectConversation } from '../services/messageService';
import { getStudentProfile } from '../services/userService';
import { subscribeDemoStore } from '../services/demoDataStore';
import { STITCH_IMAGES } from '../utils/assets';
import type { Team, TeamMember } from '../types';

export default function MyTeamsPage() {
  const { user, profile } = useAuth();
  const { showToast } = useToast();
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const requestedTeamId = searchParams.get('teamId') || '';

  const [teams, setTeams] = useState<Team[]>([]);
  const [selectedTeamId, setSelectedTeamId] = useState<string>(requestedTeamId);
  const [loading, setLoading] = useState(true);

  const [editingProgress, setEditingProgress] = useState(false);
  const [progressDraft, setProgressDraft] = useState(0);
  const [milestonesDraft, setMilestonesDraft] = useState(4);
  const [completedDraft, setCompletedDraft] = useState(0);
  const [pendingDraft, setPendingDraft] = useState(0);
  const [savingProgress, setSavingProgress] = useState(false);

  const [editingRoleUid, setEditingRoleUid] = useState<string | null>(null);
  const [roleDraft, setRoleDraft] = useState('');
  const [removeTarget, setRemoveTarget] = useState<TeamMember | null>(null);
  const [removing, setRemoving] = useState(false);
  const [confirmDeleteOpen, setConfirmDeleteOpen] = useState(false);
  const [deletingTeam, setDeletingTeam] = useState(false);
  const [confirmLeaveOpen, setConfirmLeaveOpen] = useState(false);
  const [leavingTeam, setLeavingTeam] = useState(false);

  const loadTeams = async () => {
    if (!user?.uid) return;
    setLoading(true);
    try {
      const list = await listUserTeams(user.uid);
      setTeams(list);
      if (list.length > 0) {
        if (requestedTeamId && list.some((t) => t.teamId === requestedTeamId)) {
          setSelectedTeamId(requestedTeamId);
        } else if (!selectedTeamId || !list.some((t) => t.teamId === selectedTeamId)) {
          setSelectedTeamId(list[0].teamId);
        }
      } else {
        setSelectedTeamId('');
      }
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadTeams();
    const unsubDemo = subscribeDemoStore(() => {
      loadTeams();
    });
    return () => unsubDemo();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user?.uid, requestedTeamId]);

  const activeTeam = teams.find((t) => t.teamId === selectedTeamId) || teams[0] || null;
  const isLead = Boolean(activeTeam && user && activeTeam.ownerId === user.uid);

  const startEditProgress = () => {
    if (!activeTeam) return;
    setProgressDraft(activeTeam.progress);
    setMilestonesDraft(activeTeam.milestonesTotal);
    setCompletedDraft(activeTeam.completedTasks);
    setPendingDraft(activeTeam.pendingTasks);
    setEditingProgress(true);
  };

  const handleSaveProgress = async () => {
    if (!activeTeam) return;
    setSavingProgress(true);
    try {
      const cleanProgress = Math.max(0, Math.min(100, Number(progressDraft) || 0));
      const cleanMilestones = Math.max(1, Math.min(50, Number(milestonesDraft) || 1));
      const cleanCompleted = Math.max(0, Math.min(500, Number(completedDraft) || 0));
      const cleanPending = Math.max(0, Math.min(500, Number(pendingDraft) || 0));
      await updateTeamProgress(activeTeam.teamId, {
        progress: cleanProgress,
        milestonesTotal: cleanMilestones,
        completedTasks: cleanCompleted,
        pendingTasks: cleanPending,
      });
      setTeams((prev) =>
        prev.map((t) =>
          t.teamId === activeTeam.teamId
            ? {
                ...t,
                progress: cleanProgress,
                milestonesTotal: cleanMilestones,
                completedTasks: cleanCompleted,
                pendingTasks: cleanPending,
              }
            : t
        )
      );
      setEditingProgress(false);
      showToast('Team progress updated!', 'success');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Unable to update progress.', 'error');
    } finally {
      setSavingProgress(false);
    }
  };

  const handleSaveRole = async (memberUid: string) => {
    if (!activeTeam || !roleDraft.trim()) return;
    try {
      await updateTeamMemberRole(activeTeam.teamId, memberUid, roleDraft.trim());
      setTeams((prev) =>
        prev.map((t) =>
          t.teamId === activeTeam.teamId
            ? {
                ...t,
                members: t.members.map((m) =>
                  m.uid === memberUid ? { ...m, role: roleDraft.trim() } : m
                ),
              }
            : t
        )
      );
      setEditingRoleUid(null);
      showToast('Member role updated.', 'success');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Unable to update role.', 'error');
    }
  };

  const handleConfirmRemove = async () => {
    if (!activeTeam || !removeTarget) return;
    setRemoving(true);
    try {
      await removeTeamMember(activeTeam.teamId, removeTarget.uid);
      setTeams((prev) =>
        prev.map((t) =>
          t.teamId === activeTeam.teamId
            ? {
                ...t,
                memberIds: t.memberIds.filter((id) => id !== removeTarget.uid),
                members: t.members.filter((m) => m.uid !== removeTarget.uid),
              }
            : t
        )
      );
      showToast(`${removeTarget.name} was removed from the team.`, 'info');
      setRemoveTarget(null);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Unable to remove member.', 'error');
    } finally {
      setRemoving(false);
    }
  };

  const handleConfirmDeleteTeamAndProject = async () => {
    if (!activeTeam) return;
    setDeletingTeam(true);
    try {
      await deleteTeamAndProject(activeTeam.teamId);
      const remaining = teams.filter((t) => t.teamId !== activeTeam.teamId);
      setTeams(remaining);
      const nextId = remaining[0]?.teamId || '';
      setSelectedTeamId(nextId);
      if (nextId) {
        setSearchParams({ teamId: nextId }, { replace: true });
      } else {
        setSearchParams({}, { replace: true });
      }
      showToast(`Deleted "${activeTeam.projectName}" and its entire team.`, 'success');
      setConfirmDeleteOpen(false);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Unable to delete project and team.', 'error');
    } finally {
      setDeletingTeam(false);
    }
  };

  const handleConfirmLeaveTeam = async () => {
    if (!activeTeam || !user?.uid) return;
    setLeavingTeam(true);
    try {
      await leaveTeam(activeTeam.teamId, user.uid);
      const remaining = teams.filter((t) => t.teamId !== activeTeam.teamId);
      setTeams(remaining);
      const nextId = remaining[0]?.teamId || '';
      setSelectedTeamId(nextId);
      if (nextId) {
        setSearchParams({ teamId: nextId }, { replace: true });
      } else {
        setSearchParams({}, { replace: true });
      }
      showToast(`You left "${activeTeam.projectName}".`, 'info');
      setConfirmLeaveOpen(false);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Unable to leave team.', 'error');
    } finally {
      setLeavingTeam(false);
    }
  };

  const handleContactMember = async (member: TeamMember) => {
    if (!profile || member.uid === profile.uid) return;
    try {
      const targetProfile = await getStudentProfile(member.uid);
      const other = targetProfile || {
        uid: member.uid,
        fullName: member.name,
        photoURL: member.avatar,
        college: '',
        branch: '',
        academicYear: '3rd Year' as const,
        location: '',
        bio: '',
        skills: member.skills || [],
        interests: [],
        experienceLevel: 'Intermediate' as const,
        preferredRole: member.role,
        collaborationType: '',
        availability: 'Available' as const,
        githubUsername: '',
        linkedinUrl: '',
        portfolioUrl: '',
        achievements: [],
        onboardingCompleted: true,
        profileViews: 0,
      };
      const conv = await startOrGetDirectConversation(profile, other);
      navigate(`/messages/${conv.conversationId}`);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Unable to open direct chat.', 'error');
    }
  };

  return (
    <AppLayout
      showSearch={false}
      headerLeft={<h1 className="font-title text-title-lg text-on-surface">My Teams</h1>}
    >
      <div className="max-w-6xl w-full mx-auto flex flex-col gap-gutter-lg">
        {loading ? (
          <div className="h-64 rounded-md border border-border bg-surface animate-pulse" />
        ) : !activeTeam ? (
          <div className="bg-surface rounded-md border border-border p-12 text-center flex flex-col items-center gap-3">
            <div className="w-12 h-12 rounded-full bg-surface-subtle text-text-secondary flex items-center justify-center">
              <UsersRound className="w-6 h-6" />
            </div>
            <h2 className="font-title text-title-lg text-on-surface">You aren&apos;t in a team yet</h2>
            <p className="text-body-md text-text-secondary max-w-md">
              Create your own project or apply to join an open project to collaborate in a team
              workspace.
            </p>
            <div className="flex flex-wrap gap-3 mt-2">
              <Link
                to="/projects/create"
                className="px-gutter-lg py-2 rounded bg-primary text-on-primary text-label-lg hover:bg-primary-hover"
              >
                Create Project
              </Link>
              <Link
                to="/discover-projects"
                className="px-gutter-lg py-2 rounded border border-border text-on-surface text-label-lg hover:bg-surface-subtle"
              >
                Explore Projects
              </Link>
            </div>
          </div>
        ) : (
          <>
            {/* Multi-team switcher */}
            {teams.length > 1 && (
              <div className="flex flex-wrap gap-2">
                {teams.map((t) => (
                  <button
                    key={t.teamId}
                    type="button"
                    onClick={() => {
                      setSelectedTeamId(t.teamId);
                      setSearchParams({ teamId: t.teamId }, { replace: true });
                      setEditingProgress(false);
                    }}
                    className={`px-3.5 py-2 rounded-md border text-label-lg transition-colors ${
                      t.teamId === activeTeam.teamId
                        ? 'border-primary bg-primary-container text-on-primary-container'
                        : 'border-border bg-surface text-on-surface hover:bg-surface-subtle'
                    }`}
                  >
                    {t.projectName} ({t.members.length})
                  </button>
                ))}
              </div>
            )}

            {/* Team Header Card */}
            <section className="bg-surface rounded-md border border-border p-gutter-lg shadow-sm flex flex-col lg:flex-row lg:items-center justify-between gap-gutter-lg">
              <div className="flex items-start gap-gutter-md">
                <img
                  src={activeTeam.projectCover || STITCH_IMAGES.projectCoverAi}
                  alt={activeTeam.projectName}
                  className="w-16 h-16 rounded-md object-cover border border-border shrink-0"
                />
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2.5">
                    <h2 className="font-headline text-headline-md text-on-surface">
                      {activeTeam.projectName}
                    </h2>
                    <span className="px-2.5 py-0.5 rounded-full bg-success-container text-on-success-container text-label-md">
                      {activeTeam.status}
                    </span>
                    {activeTeam.isDemo && (
                      <span className="px-2.5 py-0.5 rounded-full bg-accent-container text-on-accent-container text-label-md">
                        Demo Team
                      </span>
                    )}
                  </div>
                  <p className="text-body-md text-text-secondary mt-1">
                    {activeTeam.projectDescription} • Team Lead: {activeTeam.ownerName} •{' '}
                    {activeTeam.members.length}{' '}
                    {activeTeam.members.length === 1 ? 'Member' : 'Members'}
                  </p>
                </div>
              </div>
              <div className="flex flex-wrap items-center gap-2.5 shrink-0">
                <Link
                  to={`/messages/team_${activeTeam.projectId}`}
                  className="px-4 py-2 rounded bg-primary text-on-primary hover:bg-primary-hover text-label-lg"
                >
                  Open Team Workspace
                </Link>
                <Link
                  to={`/projects/${activeTeam.projectId}`}
                  className="px-4 py-2 rounded border border-border text-on-surface hover:bg-surface-subtle text-label-lg"
                >
                  View Project
                </Link>
                {isLead ? (
                  <>
                    <Link
                      to={`/ai-recommendations?projectId=${activeTeam.projectId}`}
                      className="px-4 py-2 rounded border border-border text-primary hover:bg-primary-container text-label-lg"
                    >
                      Find Teammates
                    </Link>
                    <button
                      type="button"
                      onClick={() => setConfirmDeleteOpen(true)}
                      className="inline-flex items-center gap-1.5 px-4 py-2 rounded border border-border text-danger hover:bg-danger-container text-label-lg"
                    >
                      <Trash2 className="w-4 h-4" />
                      <span>Delete Project &amp; Team</span>
                    </button>
                  </>
                ) : (
                  <button
                    type="button"
                    onClick={() => setConfirmLeaveOpen(true)}
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded border border-border text-danger hover:bg-danger-container text-label-lg"
                  >
                    <LogOut className="w-4 h-4" />
                    <span>Leave Team</span>
                  </button>
                )}
              </div>
            </section>

            {/* Team Progress + Milestones */}
            <section className="bg-surface rounded-md border border-border p-gutter-lg shadow-sm flex flex-col gap-gutter-md">
              <div className="flex items-center justify-between gap-2">
                <h3 className="font-title text-title-lg text-on-surface">Team Progress</h3>
                <div className="flex items-center gap-3">
                  <span className="font-mono text-mono-md text-primary tabular-nums">
                    {activeTeam.progress}% Complete
                  </span>
                  {isLead && !editingProgress && (
                    <button
                      type="button"
                      onClick={startEditProgress}
                      className="text-label-md text-primary hover:underline"
                    >
                      Update
                    </button>
                  )}
                </div>
              </div>

              <div className="h-2.5 rounded-full bg-surface-subtle overflow-hidden">
                <div
                  className="h-full bg-primary rounded-full transition-all"
                  style={{ width: `${Math.min(100, Math.max(0, activeTeam.progress))}%` }}
                />
              </div>

              {editingProgress ? (
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-2">
                  <label className="flex flex-col gap-1">
                    <span className="text-label-sm text-text-secondary">Progress (%)</span>
                    <input
                      type="number"
                      min={0}
                      max={100}
                      value={progressDraft}
                      onChange={(e) => setProgressDraft(Number(e.target.value))}
                      className="rounded border border-border px-3 py-2 text-body-md tabular-nums"
                    />
                  </label>
                  <label className="flex flex-col gap-1">
                    <span className="text-label-sm text-text-secondary">Total Milestones</span>
                    <input
                      type="number"
                      min={1}
                      max={50}
                      value={milestonesDraft}
                      onChange={(e) => setMilestonesDraft(Number(e.target.value))}
                      className="rounded border border-border px-3 py-2 text-body-md tabular-nums"
                    />
                  </label>
                  <label className="flex flex-col gap-1">
                    <span className="text-label-sm text-text-secondary">Completed Tasks</span>
                    <input
                      type="number"
                      min={0}
                      max={500}
                      value={completedDraft}
                      onChange={(e) => setCompletedDraft(Number(e.target.value))}
                      className="rounded border border-border px-3 py-2 text-body-md tabular-nums"
                    />
                  </label>
                  <label className="flex flex-col gap-1">
                    <span className="text-label-sm text-text-secondary">Pending Tasks</span>
                    <input
                      type="number"
                      min={0}
                      max={500}
                      value={pendingDraft}
                      onChange={(e) => setPendingDraft(Number(e.target.value))}
                      className="rounded border border-border px-3 py-2 text-body-md tabular-nums"
                    />
                  </label>
                  <div className="col-span-2 sm:col-span-4 flex justify-end gap-2">
                    <button
                      type="button"
                      onClick={() => setEditingProgress(false)}
                      className="px-3.5 py-1.5 rounded border border-border text-label-md"
                    >
                      Cancel
                    </button>
                    <button
                      type="button"
                      disabled={savingProgress}
                      onClick={handleSaveProgress}
                      className="px-4 py-1.5 rounded bg-primary text-on-primary text-label-md hover:bg-primary-hover"
                    >
                      {savingProgress ? 'Saving...' : 'Save Progress'}
                    </button>
                  </div>
                </div>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-2">
                  <div className="p-3.5 rounded bg-background border border-border">
                    <p className="text-label-md text-text-secondary">Project Milestones</p>
                    <p className="font-headline text-headline-sm text-on-surface tabular-nums mt-1">
                      {activeTeam.milestonesTotal} Total
                    </p>
                  </div>
                  <div className="p-3.5 rounded bg-background border border-border">
                    <p className="text-label-md text-text-secondary">Completed Tasks</p>
                    <p className="font-headline text-headline-sm text-on-success-container tabular-nums mt-1">
                      {activeTeam.completedTasks} Done
                    </p>
                  </div>
                  <div className="p-3.5 rounded bg-background border border-border">
                    <p className="text-label-md text-text-secondary">Pending Tasks</p>
                    <p className="font-headline text-headline-sm text-on-warning-container tabular-nums mt-1">
                      {activeTeam.pendingTasks} Remaining
                    </p>
                  </div>
                </div>
              )}
            </section>

            {/* Team Member Cards */}
            <section className="flex flex-col gap-gutter-md">
              <h3 className="font-title text-title-lg text-on-surface">
                Team Members ({activeTeam.members.length})
              </h3>
              <div className="grid grid-cols-1 md:grid-cols-3 gap-gutter-md">
                {activeTeam.members.map((member) => {
                  const isSelf = member.uid === user?.uid;
                  const isTeamOwner = member.uid === activeTeam.ownerId;
                  const editingThisRole = editingRoleUid === member.uid;

                  return (
                    <article
                      key={member.uid}
                      className="bg-surface rounded-md border border-border p-gutter-lg shadow-sm flex flex-col justify-between gap-4"
                    >
                      <div className="flex flex-col gap-3">
                        <div className="flex items-start justify-between gap-2">
                          <Link
                            to={`/students/${member.uid}`}
                            className="flex items-center gap-3 min-w-0"
                          >
                            <Avatar src={member.avatar} name={member.name} size="lg" />
                            <div className="min-w-0">
                              <h4 className="font-title text-title-md text-on-surface truncate">
                                {member.name}
                              </h4>
                              {!editingThisRole && (
                                <p
                                  className={`text-body-sm truncate ${
                                    isTeamOwner
                                      ? 'text-primary font-medium'
                                      : 'text-text-secondary'
                                  }`}
                                >
                                  {member.role}
                                </p>
                              )}
                            </div>
                          </Link>

                          {isLead && !editingThisRole && (
                            <div className="flex items-center gap-1 shrink-0">
                              <button
                                type="button"
                                onClick={() => {
                                  setEditingRoleUid(member.uid);
                                  setRoleDraft(member.role);
                                }}
                                aria-label={`Edit role for ${member.name}`}
                                className="p-1.5 rounded text-text-secondary hover:bg-surface-subtle hover:text-on-surface"
                              >
                                <Edit2 className="w-3.5 h-3.5" />
                              </button>
                              {!isTeamOwner && (
                                <button
                                  type="button"
                                  onClick={() => setRemoveTarget(member)}
                                  aria-label={`Remove ${member.name}`}
                                  className="p-1.5 rounded text-text-secondary hover:bg-danger-container hover:text-danger"
                                >
                                  <UserMinus className="w-3.5 h-3.5" />
                                </button>
                              )}
                            </div>
                          )}
                        </div>

                        {editingThisRole && (
                          <div className="flex items-center gap-1.5">
                            <input
                              type="text"
                              value={roleDraft}
                              onChange={(e) => setRoleDraft(e.target.value)}
                              className="flex-1 rounded border border-border px-2.5 py-1 text-body-sm"
                            />
                            <button
                              type="button"
                              onClick={() => handleSaveRole(member.uid)}
                              aria-label="Save role"
                              className="p-1.5 rounded bg-primary text-on-primary"
                            >
                              <Check className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => setEditingRoleUid(null)}
                              aria-label="Cancel edit"
                              className="p-1.5 rounded border border-border"
                            >
                              <X className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        )}

                        <div className="flex flex-wrap gap-1.5">
                          {(member.skills || []).slice(0, 4).map((skill) => (
                            <span
                              key={skill}
                              className="px-2 py-0.5 rounded-full bg-surface-subtle text-label-md"
                            >
                              {skill}
                            </span>
                          ))}
                        </div>
                      </div>

                      {isSelf ? (
                        <Link
                          to="/profile"
                          className="w-full text-center py-2 rounded border border-border text-label-lg text-on-surface hover:bg-surface-subtle"
                        >
                          View My Profile
                        </Link>
                      ) : (
                        <button
                          type="button"
                          onClick={() => handleContactMember(member)}
                          className="w-full inline-flex items-center justify-center gap-1.5 py-2 rounded border border-border text-label-lg text-on-surface hover:bg-surface-subtle"
                        >
                          <MessageSquare className="w-4 h-4" />
                          <span>Contact</span>
                        </button>
                      )}
                    </article>
                  );
                })}
              </div>
            </section>
          </>
        )}
      </div>

      <ConfirmDialog
        open={Boolean(removeTarget)}
        title={`Remove ${removeTarget?.name || ''} from team?`}
        description="They will be removed from the team roster and an open position will be restored on the project."
        confirmLabel="Remove Member"
        danger
        loading={removing}
        onConfirm={handleConfirmRemove}
        onCancel={() => setRemoveTarget(null)}
      />
      <ConfirmDialog
        open={confirmDeleteOpen}
        title={`Delete "${activeTeam?.projectName || ''}" & its team?`}
        description="This permanently deletes the entire project and its team workspace for all members. This action cannot be undone."
        confirmLabel="Delete Project & Team"
        danger
        loading={deletingTeam}
        onConfirm={handleConfirmDeleteTeamAndProject}
        onCancel={() => setConfirmDeleteOpen(false)}
      />
      <ConfirmDialog
        open={confirmLeaveOpen}
        title={`Leave "${activeTeam?.projectName || ''}" team?`}
        description="You will be logged out of this team workspace and removed from the project roster, freeing your spot for another student."
        confirmLabel="Leave Team"
        danger
        loading={leavingTeam}
        onConfirm={handleConfirmLeaveTeam}
        onCancel={() => setConfirmLeaveOpen(false)}
      />
    </AppLayout>
  );
}
