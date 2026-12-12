import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { ArrowLeft, Edit3, Users, Sparkles, Lock, CheckCircle2, Trash2, LogOut } from 'lucide-react';
import { AppLayout } from '../components/layout/AppLayout';
import { Avatar } from '../components/common/Avatar';
import { ApplyModal } from '../components/common/ApplyModal';
import { ConfirmDialog } from '../components/common/ConfirmDialog';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { deleteProjectAndTeam, getProjectById, updateProject } from '../services/projectService';
import { getTeamById, leaveTeam } from '../services/teamService';
import { formatRelativeDate, formatShortDate, STITCH_IMAGES } from '../utils/assets';
import type { Project, Team } from '../types';

export default function ProjectDetailsPage() {
  const { projectId } = useParams<{ projectId: string }>();
  const { user } = useAuth();
  const { showToast } = useToast();
  const navigate = useNavigate();

  const [project, setProject] = useState<Project | null>(null);
  const [team, setTeam] = useState<Team | null>(null);
  const [loading, setLoading] = useState(true);
  const [applyOpen, setApplyOpen] = useState(false);
  const [updatingStatus, setUpdatingStatus] = useState(false);
  const [confirmDeleteOpen, setConfirmDeleteOpen] = useState(false);
  const [deletingProject, setDeletingProject] = useState(false);
  const [confirmLeaveOpen, setConfirmLeaveOpen] = useState(false);
  const [leavingTeam, setLeavingTeam] = useState(false);

  useEffect(() => {
    if (!projectId) return;
    let active = true;
    setLoading(true);
    Promise.all([getProjectById(projectId), getTeamById(projectId).catch(() => null)])
      .then(([proj, tm]) => {
        if (!active) return;
        setProject(proj);
        setTeam(tm);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [projectId]);

  const handleStatusChange = async (nextStatus: 'Published' | 'Closed' | 'Completed') => {
    if (!project) return;
    setUpdatingStatus(true);
    try {
      await updateProject(project.projectId, { status: nextStatus });
      setProject((prev) => (prev ? { ...prev, status: nextStatus } : null));
      showToast(`Project marked as ${nextStatus}.`, 'success');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Unable to update status.', 'error');
    } finally {
      setUpdatingStatus(false);
    }
  };

  const handleConfirmDeleteProject = async () => {
    if (!project) return;
    setDeletingProject(true);
    try {
      await deleteProjectAndTeam(project.projectId);
      showToast(`Deleted "${project.title}" and its team.`, 'success');
      navigate('/my-projects', { replace: true });
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Unable to delete project and team.', 'error');
    } finally {
      setDeletingProject(false);
      setConfirmDeleteOpen(false);
    }
  };

  const handleConfirmLeaveTeam = async () => {
    if (!project || !user?.uid) return;
    setLeavingTeam(true);
    try {
      await leaveTeam(project.projectId, user.uid);
      setProject((prev) =>
        prev
          ? {
              ...prev,
              memberIds: prev.memberIds.filter((id) => id !== user.uid),
              currentMemberCount: Math.max(1, prev.currentMemberCount - 1),
              openPositionsCount: Math.min(prev.maxTeamSize, prev.openPositionsCount + 1),
            }
          : null
      );
      setTeam((prev) =>
        prev
          ? {
              ...prev,
              memberIds: prev.memberIds.filter((id) => id !== user.uid),
              members: prev.members.filter((m) => m.uid !== user.uid),
            }
          : null
      );
      showToast(`You left the "${project.title}" team.`, 'info');
      setConfirmLeaveOpen(false);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Unable to leave team.', 'error');
    } finally {
      setLeavingTeam(false);
    }
  };

  const isOwner = Boolean(project && user && project.ownerId === user.uid);
  const isMember = Boolean(project && user && project.memberIds.includes(user.uid));

  return (
    <AppLayout
      showSearch={false}
      headerLeft={
        <Link
          to="/discover-projects"
          className="inline-flex items-center gap-1.5 text-label-lg text-text-secondary hover:text-on-surface"
        >
          <ArrowLeft className="w-4 h-4" />
          <span>Back to Projects</span>
        </Link>
      }
    >
      {loading ? (
        <div className="max-w-6xl w-full mx-auto flex flex-col gap-gutter-lg">
          <div className="h-64 rounded-md border border-border bg-surface animate-pulse" />
          <div className="h-72 rounded-md border border-border bg-surface animate-pulse" />
        </div>
      ) : !project ? (
        <div className="max-w-2xl mx-auto bg-surface rounded-md border border-border p-12 text-center flex flex-col items-center gap-3">
          <h1 className="font-headline text-headline-sm text-on-surface">Project not found</h1>
          <p className="text-body-md text-text-secondary">
            This project may have been removed or is no longer public.
          </p>
          <Link
            to="/discover-projects"
            className="px-gutter-lg py-2 rounded bg-primary text-on-primary text-label-lg"
          >
            Explore Other Projects
          </Link>
        </div>
      ) : (
        <div className="max-w-6xl w-full mx-auto flex flex-col gap-gutter-lg">
          {/* Top Banner */}
          <section className="bg-surface rounded-md border border-border overflow-hidden shadow-sm">
            <img
              src={project.coverImage || STITCH_IMAGES.projectCoverAi}
              alt={`${project.title} banner`}
              className="w-full h-44 object-cover border-b border-border"
            />
            <div className="p-gutter-lg flex flex-col md:flex-row md:items-center justify-between gap-gutter-md">
              <div className="flex flex-col gap-2">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="px-2.5 py-0.5 rounded-full bg-accent-container text-on-accent-container text-label-md">
                    {project.category}
                  </span>
                  <span
                    className={`px-2.5 py-0.5 rounded-full text-label-md ${
                      project.status === 'Published' && project.openPositionsCount > 0
                        ? 'bg-success-container text-on-success-container'
                        : project.status === 'Completed'
                          ? 'bg-primary-container text-on-primary-container'
                          : 'bg-warning-container text-on-warning-container'
                    }`}
                  >
                    {project.status === 'Published'
                      ? project.openPositionsCount > 0
                        ? 'Recruiting'
                        : 'Team Full'
                      : project.status}
                  </span>
                  {project.isDemo && (
                    <span className="px-2.5 py-0.5 rounded-full bg-surface-subtle text-text-secondary text-label-md">
                      Demo Project
                    </span>
                  )}
                  <span className="text-body-sm text-text-secondary">
                    Created {formatRelativeDate(project.createdAt)}
                  </span>
                </div>
                <h1 className="font-headline text-headline-md text-on-surface">{project.title}</h1>
              </div>

              <div className="flex flex-wrap items-center gap-2 self-start md:self-auto">
                {isOwner ? (
                  <>
                    <Link
                      to={`/projects/${project.projectId}/edit`}
                      className="inline-flex items-center gap-1.5 px-gutter-md py-2 rounded border border-border text-label-lg text-on-surface hover:bg-surface-subtle"
                    >
                      <Edit3 className="w-4 h-4" />
                      <span>Edit</span>
                    </Link>
                    <Link
                      to={`/ai-recommendations?projectId=${project.projectId}`}
                      className="inline-flex items-center gap-1.5 px-gutter-md py-2 rounded bg-accent-container text-on-accent-container hover:opacity-90 text-label-lg"
                    >
                      <Sparkles className="w-4 h-4" />
                      <span>AI Teammates</span>
                    </Link>
                    {project.status === 'Published' ? (
                      <button
                        type="button"
                        disabled={updatingStatus}
                        onClick={() => handleStatusChange('Closed')}
                        className="inline-flex items-center gap-1.5 px-gutter-md py-2 rounded border border-border text-label-lg text-text-secondary hover:bg-surface-subtle"
                      >
                        <Lock className="w-4 h-4" />
                        <span>Close</span>
                      </button>
                    ) : (
                      <button
                        type="button"
                        disabled={updatingStatus}
                        onClick={() => handleStatusChange('Published')}
                        className="inline-flex items-center gap-1.5 px-gutter-md py-2 rounded bg-primary text-on-primary text-label-lg hover:bg-primary-hover"
                      >
                        <CheckCircle2 className="w-4 h-4" />
                        <span>Reopen</span>
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => setConfirmDeleteOpen(true)}
                      className="inline-flex items-center gap-1.5 px-gutter-md py-2 rounded border border-border text-label-lg text-danger hover:bg-danger-container"
                    >
                      <Trash2 className="w-4 h-4" />
                      <span>Delete Project</span>
                    </button>
                  </>
                ) : isMember ? (
                  <>
                    <Link
                      to={`/my-teams?teamId=${project.projectId}`}
                      className="inline-flex items-center gap-2 px-gutter-lg py-2.5 rounded bg-primary-container text-on-primary-container text-label-lg"
                    >
                      <Users className="w-4 h-4" />
                      <span>Open Team Workspace</span>
                    </Link>
                    <button
                      type="button"
                      onClick={() => setConfirmLeaveOpen(true)}
                      className="inline-flex items-center gap-1.5 px-gutter-md py-2.5 rounded border border-border text-label-lg text-danger hover:bg-danger-container"
                    >
                      <LogOut className="w-4 h-4" />
                      <span>Leave Team</span>
                    </button>
                  </>
                ) : (
                  <button
                    type="button"
                    disabled={project.status !== 'Published' || project.openPositionsCount <= 0}
                    onClick={() => setApplyOpen(true)}
                    className="px-gutter-xl py-2.5 rounded bg-primary text-on-primary hover:bg-primary-hover text-label-lg shadow-sm disabled:opacity-50"
                  >
                    {project.openPositionsCount <= 0 ? 'Team Full' : 'Apply to Join'}
                  </button>
                )}
              </div>
            </div>
          </section>

          {/* Main + Sidebar */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-gutter-lg">
            <div className="lg:col-span-8 flex flex-col gap-gutter-lg">
              <section className="bg-surface rounded-md border border-border p-gutter-lg shadow-sm flex flex-col gap-3">
                <h2 className="font-title text-title-lg text-on-surface">Project Overview</h2>
                <p className="text-body-md text-text-secondary whitespace-pre-line">
                  {project.description}
                </p>
                {(project.objectives || project.expectedOutcome) && (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2">
                    <div className="p-3.5 rounded bg-background border border-border">
                      <p className="text-label-md text-on-surface mb-1">Project Objectives</p>
                      <p className="text-body-sm text-text-secondary">
                        {project.objectives || 'Build and ship a functional prototype together.'}
                      </p>
                    </div>
                    <div className="p-3.5 rounded bg-background border border-border">
                      <p className="text-label-md text-on-surface mb-1">Expected Outcome</p>
                      <p className="text-body-sm text-text-secondary">
                        {project.expectedOutcome || 'Deployed demo and portfolio case study.'}
                      </p>
                    </div>
                  </div>
                )}
              </section>

              <section className="bg-surface rounded-md border border-border p-gutter-lg shadow-sm flex flex-col gap-3">
                <h2 className="font-title text-title-lg text-on-surface">Required Skills</h2>
                <div className="flex flex-wrap gap-2">
                  {(project.requiredSkills || []).map((skill) => (
                    <span
                      key={skill}
                      className="px-3 py-1 rounded-full bg-primary-container text-on-primary-container text-label-md"
                    >
                      {skill}
                    </span>
                  ))}
                </div>
              </section>

              <section className="bg-surface rounded-md border border-border p-gutter-lg shadow-sm flex flex-col gap-3">
                <h2 className="font-title text-title-lg text-on-surface">Open Positions</h2>
                {project.openRoles && project.openRoles.length > 0 ? (
                  <div className="flex flex-col gap-2.5">
                    {project.openRoles.map((role, idx) => (
                      <div
                        key={`${role.title}-${idx}`}
                        className="p-3.5 rounded border border-border bg-background flex items-center justify-between gap-3"
                      >
                        <div>
                          <p className="text-label-lg text-on-surface">{role.title}</p>
                          <p className="text-body-sm text-text-secondary">{role.skills}</p>
                        </div>
                        <span
                          className={`px-2.5 py-0.5 rounded-full text-label-md shrink-0 ${
                            role.status === 'Open'
                              ? 'bg-success-container text-on-success-container'
                              : 'bg-surface-subtle text-on-surface-subtle'
                          }`}
                        >
                          {role.status}
                        </span>
                      </div>
                    ))}
                  </div>
                ) : (
                  <p className="text-body-sm text-text-secondary">
                    Open to complementary developers, designers, and researchers.
                  </p>
                )}
              </section>

              <section className="bg-surface rounded-md border border-border p-gutter-lg shadow-sm flex flex-col gap-3">
                <h2 className="font-title text-title-lg text-on-surface">
                  Current Team Members ({team?.members.length || project.currentMemberCount})
                </h2>
                {team && team.members.length > 0 ? (
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    {team.members.map((m) => (
                      <Link
                        key={m.uid}
                        to={`/students/${m.uid}`}
                        className="p-3 rounded border border-border hover:border-primary flex items-center gap-2.5 transition-colors"
                      >
                        <Avatar src={m.avatar} name={m.name} size="md" />
                        <div className="min-w-0">
                          <p className="text-label-lg text-on-surface truncate">{m.name}</p>
                          <p className="text-body-sm text-text-secondary truncate">{m.role}</p>
                        </div>
                      </Link>
                    ))}
                  </div>
                ) : (
                  <div className="p-3 rounded border border-border flex items-center gap-2.5 max-w-xs">
                    <Avatar src={project.ownerAvatar} name={project.ownerName} size="md" />
                    <div>
                      <p className="text-label-lg text-on-surface">{project.ownerName}</p>
                      <p className="text-body-sm text-text-secondary">Team Lead</p>
                    </div>
                  </div>
                )}
              </section>
            </div>

            <aside className="lg:col-span-4 flex flex-col gap-gutter-lg">
              <div className="bg-surface rounded-md border border-border p-gutter-lg shadow-sm flex flex-col gap-4">
                <h2 className="font-title text-title-md text-on-surface pb-2 border-b border-border">
                  Project Summary
                </h2>
                <div className="flex justify-between text-body-md">
                  <span className="text-text-secondary">Team Size</span>
                  <span className="font-semibold text-on-surface tabular-nums">
                    {project.maxTeamSize} Members
                  </span>
                </div>
                <div className="flex justify-between text-body-md">
                  <span className="text-text-secondary">Current Members</span>
                  <span className="font-semibold text-on-surface tabular-nums">
                    {project.currentMemberCount}
                  </span>
                </div>
                <div className="flex justify-between text-body-md">
                  <span className="text-text-secondary">Available Positions</span>
                  <span className="font-semibold text-on-success-container tabular-nums">
                    {project.openPositionsCount} Open
                  </span>
                </div>
                <div className="flex justify-between text-body-md">
                  <span className="text-text-secondary">Experience Level</span>
                  <span className="font-semibold text-on-surface">{project.experienceLevel}</span>
                </div>
                <div className="flex justify-between text-body-md">
                  <span className="text-text-secondary">Duration</span>
                  <span className="font-semibold text-on-surface">{project.duration}</span>
                </div>
                <div className="flex justify-between text-body-md">
                  <span className="text-text-secondary">Application Deadline</span>
                  <span className="font-semibold text-on-surface tabular-nums">
                    {formatShortDate(project.deadline)}
                  </span>
                </div>
                <Link
                  to={`/students/${project.ownerId}`}
                  className="pt-3 border-t border-border flex items-center gap-3 hover:opacity-80"
                >
                  <Avatar src={project.ownerAvatar} name={project.ownerName} size="md" />
                  <div className="min-w-0">
                    <p className="text-label-lg text-on-surface truncate">{project.ownerName}</p>
                    <p className="text-body-sm text-text-secondary truncate">
                      Project Owner • {project.ownerCollege || 'Campus'}
                    </p>
                  </div>
                </Link>
              </div>

              <div className="bg-surface rounded-md border border-border p-gutter-lg shadow-sm flex flex-col gap-3">
                <h2 className="font-title text-title-md text-on-surface">Timeline</h2>
                <div className="flex flex-col gap-2.5 text-body-sm">
                  {(project.timeline || []).map((t, idx) => (
                    <div key={idx} className="flex items-center justify-between gap-2">
                      <span
                        className={
                          t.status === 'Upcoming'
                            ? 'text-text-secondary'
                            : 'text-on-surface font-medium'
                        }
                      >
                        {t.phase}
                      </span>
                      <span
                        className={
                          t.status === 'Done'
                            ? 'text-on-success-container'
                            : t.status === 'In Progress'
                              ? 'text-primary'
                              : 'text-text-secondary'
                        }
                      >
                        {t.status}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            </aside>
          </div>
        </div>
      )}

      <ApplyModal project={applyOpen ? project : null} onClose={() => setApplyOpen(false)} />
      <ConfirmDialog
        open={confirmDeleteOpen}
        title={`Delete "${project?.title || ''}" & its team?`}
        description="This permanently deletes the entire project and its associated team workspace. This action cannot be undone."
        confirmLabel="Delete Project & Team"
        danger
        loading={deletingProject}
        onConfirm={handleConfirmDeleteProject}
        onCancel={() => setConfirmDeleteOpen(false)}
      />
      <ConfirmDialog
        open={confirmLeaveOpen}
        title={`Leave "${project?.title || ''}" team?`}
        description="You will be removed from this team roster and project workspace, and an open spot will be restored for other students."
        confirmLabel="Leave Team"
        danger
        loading={leavingTeam}
        onConfirm={handleConfirmLeaveTeam}
        onCancel={() => setConfirmLeaveOpen(false)}
      />
    </AppLayout>
  );
}
