import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { Plus, Trash2, FolderOpen, CheckCircle2 } from 'lucide-react';
import { AppLayout } from '../components/layout/AppLayout';
import { ConfirmDialog } from '../components/common/ConfirmDialog';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { deleteProject, listMyProjects, updateProject } from '../services/projectService';
import { listIncomingApplications } from '../services/applicationService';
import { formatRelativeDate } from '../utils/assets';
import type { Application, Project } from '../types';

type TabKey = 'all' | 'published' | 'drafts' | 'completed';

export default function MyProjectsPage() {
  const { user } = useAuth();
  const { showToast } = useToast();

  const [projects, setProjects] = useState<Project[]>([]);
  const [applications, setApplications] = useState<Application[]>([]);
  const [loading, setLoading] = useState(true);
  const [activeTab, setActiveTab] = useState<TabKey>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [deleteTarget, setDeleteTarget] = useState<Project | null>(null);
  const [deleting, setDeleting] = useState(false);

  useEffect(() => {
    if (!user?.uid) return;
    let active = true;
    setLoading(true);
    Promise.all([
      listMyProjects(user.uid).catch(() => []),
      listIncomingApplications(user.uid).catch(() => []),
    ])
      .then(([projs, apps]) => {
        if (!active) return;
        setProjects(projs);
        setApplications(apps);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [user?.uid]);

  const counts = useMemo(
    () => ({
      all: projects.length,
      published: projects.filter((p) => p.status === 'Published').length,
      drafts: projects.filter((p) => p.status === 'Draft').length,
      completed: projects.filter((p) => p.status === 'Completed' || p.status === 'Closed').length,
    }),
    [projects]
  );

  const visibleProjects = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return projects.filter((p) => {
      if (activeTab === 'published' && p.status !== 'Published') return false;
      if (activeTab === 'drafts' && p.status !== 'Draft') return false;
      if (activeTab === 'completed' && p.status !== 'Completed' && p.status !== 'Closed')
        return false;
      if (q && !p.title.toLowerCase().includes(q) && !p.category.toLowerCase().includes(q)) {
        return false;
      }
      return true;
    });
  }, [projects, activeTab, searchQuery]);

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      await deleteProject(deleteTarget.projectId);
      setProjects((prev) => prev.filter((p) => p.projectId !== deleteTarget.projectId));
      showToast(`Deleted "${deleteTarget.title}" and its team.`, 'success');
      setDeleteTarget(null);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Unable to delete project.', 'error');
    } finally {
      setDeleting(false);
    }
  };

  const handleMarkCompleted = async (proj: Project) => {
    try {
      await updateProject(proj.projectId, { status: 'Completed' });
      setProjects((prev) =>
        prev.map((p) => (p.projectId === proj.projectId ? { ...p, status: 'Completed' } : p))
      );
      showToast(`"${proj.title}" marked as completed!`, 'success');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to update project.', 'error');
    }
  };

  return (
    <AppLayout
      searchPlaceholder="Search my projects..."
      onGlobalSearch={(q) => setSearchQuery(q)}
      headerRight={
        <Link
          to="/projects/create"
          className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded bg-primary text-on-primary text-label-lg hover:bg-primary-hover"
        >
          <Plus className="w-4 h-4" />
          <span>Create Project</span>
        </Link>
      }
    >
      <div>
        <h1 className="font-headline text-headline-md text-on-surface">My Projects</h1>
        <p className="text-body-md text-text-secondary mt-1">
          Manage published projects, drafts, team rosters, and incoming applications.
        </p>
      </div>

      {/* Tabs */}
      <div role="tablist" className="flex flex-wrap items-center gap-gutter-lg border-b border-border">
        {(
          [
            { key: 'all', label: `All Projects (${counts.all})` },
            { key: 'published', label: `Published (${counts.published})` },
            { key: 'drafts', label: `Drafts (${counts.drafts})` },
            { key: 'completed', label: `Completed (${counts.completed})` },
          ] as const
        ).map((tab) => (
          <button
            key={tab.key}
            role="tab"
            type="button"
            aria-selected={activeTab === tab.key}
            onClick={() => setActiveTab(tab.key)}
            className={`pb-3 border-b-2 text-label-lg transition-colors ${
              activeTab === tab.key
                ? 'border-primary text-primary'
                : 'border-transparent text-text-secondary hover:text-on-surface'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {loading ? (
        <div className="flex flex-col gap-gutter-md">
          {[1, 2, 3].map((i) => (
            <div key={i} className="h-24 rounded-md border border-border bg-surface animate-pulse" />
          ))}
        </div>
      ) : visibleProjects.length === 0 ? (
        <div className="bg-surface rounded-md border border-border p-12 text-center flex flex-col items-center gap-3">
          <div className="w-12 h-12 rounded-full bg-surface-subtle text-text-secondary flex items-center justify-center">
            <FolderOpen className="w-6 h-6" />
          </div>
          <h2 className="font-title text-title-lg text-on-surface">
            {activeTab === 'completed'
              ? 'No completed projects yet'
              : activeTab === 'drafts'
                ? 'No drafts saved'
                : 'No projects yet'}
          </h2>
          <p className="text-body-md text-text-secondary max-w-md">
            {activeTab === 'completed'
              ? 'Once you wrap up a hackathon or academic build, mark it completed to showcase it on your portfolio.'
              : 'Launch a project to recruit teammates, run AI skill matching, and collaborate in a dedicated team workspace.'}
          </p>
          <Link
            to="/projects/create"
            className="mt-2 px-gutter-lg py-2 rounded bg-primary text-on-primary text-label-lg hover:bg-primary-hover"
          >
            Create New Project
          </Link>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-gutter-md">
          {visibleProjects.map((proj) => {
            const pendingAppsCount = applications.filter(
              (a) => a.projectId === proj.projectId && a.status === 'Pending'
            ).length;
            return (
              <article
                key={proj.projectId}
                className="bg-surface rounded-md border border-border p-gutter-lg shadow-sm flex flex-col lg:flex-row lg:items-center justify-between gap-gutter-md"
              >
                <div className="flex flex-col gap-1.5">
                  <div className="flex flex-wrap items-center gap-2.5">
                    <h2 className="font-title text-title-lg text-on-surface">{proj.title}</h2>
                    <span
                      className={`px-2.5 py-0.5 rounded-full text-label-md ${
                        proj.status === 'Published'
                          ? 'bg-success-container text-on-success-container'
                          : proj.status === 'Draft'
                            ? 'bg-warning-container text-on-warning-container'
                            : 'bg-primary-container text-on-primary-container'
                      }`}
                    >
                      {proj.status}
                    </span>
                  </div>
                  <p className="text-body-sm text-text-secondary tabular-nums">
                    {proj.currentMemberCount}/{proj.maxTeamSize} Team Members •{' '}
                    {proj.openPositionsCount} Open{' '}
                    {proj.openPositionsCount === 1 ? 'Position' : 'Positions'} • {pendingAppsCount}{' '}
                    Pending Applications • Created {formatRelativeDate(proj.createdAt)}
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  {proj.status === 'Draft' ? (
                    <Link
                      to={`/projects/${proj.projectId}/edit`}
                      className="px-4 py-1.5 rounded bg-primary text-on-primary text-label-lg hover:bg-primary-hover"
                    >
                      Continue Editing
                    </Link>
                  ) : (
                    <>
                      <Link
                        to={`/projects/${proj.projectId}`}
                        className="px-3 py-1.5 rounded border border-border text-label-lg text-on-surface hover:bg-surface-subtle"
                      >
                        View
                      </Link>
                      <Link
                        to={`/projects/${proj.projectId}/edit`}
                        className="px-3 py-1.5 rounded border border-border text-label-lg text-on-surface hover:bg-surface-subtle"
                      >
                        Edit
                      </Link>
                      <Link
                        to={`/my-teams?teamId=${proj.projectId}`}
                        className="px-3 py-1.5 rounded border border-border text-label-lg text-on-surface hover:bg-surface-subtle"
                      >
                        Manage Team
                      </Link>
                      <Link
                        to="/invitations?tab=applications"
                        className="px-3 py-1.5 rounded bg-primary-container text-on-primary-container text-label-lg"
                      >
                        Applications{pendingAppsCount > 0 ? ` (${pendingAppsCount})` : ''}
                      </Link>
                      {proj.status === 'Published' && (
                        <button
                          type="button"
                          onClick={() => handleMarkCompleted(proj)}
                          title="Mark project completed"
                          className="p-2 rounded border border-border text-success hover:bg-success-container"
                        >
                          <CheckCircle2 className="w-4 h-4" />
                        </button>
                      )}
                    </>
                  )}
                  <button
                    type="button"
                    onClick={() => setDeleteTarget(proj)}
                    title="Delete project and team"
                    aria-label="Delete project and team"
                    className="p-2 rounded border border-border text-danger hover:bg-danger-container"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </article>
            );
          })}
        </div>
      )}

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title={`Delete "${deleteTarget?.title || ''}" & its team?`}
        description="This permanently deletes the entire project and its associated team workspace. This action cannot be undone."
        confirmLabel="Delete Project & Team"
        danger
        loading={deleting}
        onConfirm={handleConfirmDelete}
        onCancel={() => setDeleteTarget(null)}
      />
    </AppLayout>
  );
}
