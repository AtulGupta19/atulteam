import { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { MailPlus } from 'lucide-react';
import { AppLayout } from '../components/layout/AppLayout';
import { Avatar } from '../components/common/Avatar';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import {
  cancelInvitation,
  listReceivedInvitations,
  listSentInvitations,
  respondToInvitation,
} from '../services/invitationService';
import {
  listIncomingApplications,
  listMyApplications,
  respondToApplication,
  withdrawApplication,
} from '../services/applicationService';
import { subscribeDemoStore } from '../services/demoDataStore';
import { formatRelativeDate } from '../utils/assets';
import type { Application, Invitation } from '../types';

type TabId = 'received' | 'sent' | 'applications' | 'my-applications';

function StatusBadge({ status }: { status: string }) {
  const cls =
    status === 'Accepted'
      ? 'bg-success-container text-on-success-container'
      : status === 'Pending'
        ? 'bg-warning-container text-on-warning-container'
        : 'bg-danger-container text-on-danger-container';
  return <span className={`px-2.5 py-1 rounded-full text-label-md shrink-0 ${cls}`}>{status}</span>;
}

export default function InvitationsPage() {
  const { user, profile, refreshBadges } = useAuth();
  const { showToast } = useToast();
  const [searchParams] = useSearchParams();
  const initialTab = (searchParams.get('tab') as TabId) || 'received';

  const [activeTab, setActiveTab] = useState<TabId>(initialTab);
  const [received, setReceived] = useState<Invitation[]>([]);
  const [sent, setSent] = useState<Invitation[]>([]);
  const [incomingApps, setIncomingApps] = useState<Application[]>([]);
  const [myApps, setMyApps] = useState<Application[]>([]);
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState<string | null>(null);

  const loadAll = async () => {
    if (!user?.uid) return;
    setLoading(true);
    try {
      const [rec, snt, inc, mine] = await Promise.all([
        listReceivedInvitations(user.uid).catch(() => []),
        listSentInvitations(user.uid).catch(() => []),
        listIncomingApplications(user.uid).catch(() => []),
        listMyApplications(user.uid).catch(() => []),
      ]);
      setReceived(rec);
      setSent(snt);
      setIncomingApps(inc);
      setMyApps(mine);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadAll();
    const unsubDemo = subscribeDemoStore(() => {
      loadAll();
    });
    return () => unsubDemo();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user?.uid]);

  const handleRespondInvitation = async (inv: Invitation, decision: 'Accepted' | 'Rejected') => {
    if (!profile) return;
    setBusyId(inv.invitationId);
    try {
      await respondToInvitation(inv, profile, decision);
      setReceived((prev) =>
        prev.map((i) => (i.invitationId === inv.invitationId ? { ...i, status: decision } : i))
      );
      await refreshBadges();
      showToast(
        decision === 'Accepted'
          ? `You joined ${inv.projectName}! Check My Teams and Messages.`
          : `Declined invitation to ${inv.projectName}.`,
        decision === 'Accepted' ? 'success' : 'info'
      );
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Unable to process invitation.', 'error');
    } finally {
      setBusyId(null);
    }
  };

  const handleCancelInvitation = async (inv: Invitation) => {
    setBusyId(inv.invitationId);
    try {
      await cancelInvitation(inv.invitationId);
      setSent((prev) =>
        prev.map((i) => (i.invitationId === inv.invitationId ? { ...i, status: 'Cancelled' } : i))
      );
      showToast('Invitation cancelled.', 'info');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to cancel invitation.', 'error');
    } finally {
      setBusyId(null);
    }
  };

  const handleRespondApplication = async (app: Application, decision: 'Accepted' | 'Rejected') => {
    if (!user?.uid) return;
    setBusyId(app.applicationId);
    try {
      await respondToApplication(app, user.uid, decision);
      setIncomingApps((prev) =>
        prev.map((a) => (a.applicationId === app.applicationId ? { ...a, status: decision } : a))
      );
      showToast(
        decision === 'Accepted'
          ? `${app.applicantName} has been added to ${app.projectName}!`
          : `Application from ${app.applicantName} declined.`,
        decision === 'Accepted' ? 'success' : 'info'
      );
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Unable to process application.', 'error');
    } finally {
      setBusyId(null);
    }
  };

  const handleWithdrawApp = async (app: Application) => {
    setBusyId(app.applicationId);
    try {
      await withdrawApplication(app.applicationId);
      setMyApps((prev) =>
        prev.map((a) => (a.applicationId === app.applicationId ? { ...a, status: 'Withdrawn' } : a))
      );
      showToast('Application withdrawn.', 'info');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Unable to withdraw application.', 'error');
    } finally {
      setBusyId(null);
    }
  };

  const pendingReceivedCount = received.filter((i) => i.status === 'Pending').length;
  const pendingAppsCount = incomingApps.filter((a) => a.status === 'Pending').length;

  return (
    <AppLayout
      showSearch={false}
      headerLeft={
        <h1 className="font-title text-title-lg text-on-surface">
          Invitations &amp; Applications
        </h1>
      }
    >
      <div className="max-w-5xl w-full mx-auto flex flex-col gap-gutter-lg">
        <div role="tablist" className="flex flex-wrap items-center gap-gutter-lg border-b border-border">
          {(
            [
              { id: 'received', label: `Received Invitations (${pendingReceivedCount})` },
              { id: 'sent', label: `Sent Invitations (${sent.length})` },
              { id: 'applications', label: `Project Applications (${pendingAppsCount})` },
              { id: 'my-applications', label: `My Applications (${myApps.length})` },
            ] as const
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={activeTab === tab.id}
              onClick={() => setActiveTab(tab.id)}
              className={`pb-3 border-b-2 text-label-lg transition-colors ${
                activeTab === tab.id
                  ? 'border-primary text-primary'
                  : 'border-transparent text-text-secondary hover:text-on-surface'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        {loading ? (
          <div className="h-44 rounded-md border border-border bg-surface animate-pulse" />
        ) : (
          <>
            {/* Received Invitations */}
            {activeTab === 'received' && (
              <section className="flex flex-col gap-gutter-md">
                {received.length === 0 ? (
                  <div className="bg-surface rounded-md border border-border p-10 text-center flex flex-col items-center gap-2 text-text-secondary">
                    <MailPlus className="w-6 h-6" />
                    <p className="text-body-md">No team invitations received yet.</p>
                  </div>
                ) : (
                  received.map((inv) => (
                    <article
                      key={inv.invitationId}
                      className="bg-surface rounded-md border border-border p-gutter-lg shadow-sm flex flex-col md:flex-row md:items-center justify-between gap-gutter-md"
                    >
                      <div className="flex items-start gap-3.5">
                        <Avatar src={inv.senderAvatar} name={inv.senderName} size="lg" />
                        <div className="flex flex-col gap-1">
                          <div className="flex flex-wrap items-center gap-2">
                            <Link
                              to={`/students/${inv.senderId}`}
                              className="font-title text-title-md text-on-surface hover:text-primary"
                            >
                              {inv.senderName}
                            </Link>
                            <span className="text-body-sm text-text-secondary">invited you to</span>
                            <Link
                              to={`/projects/${inv.projectId}`}
                              className="font-title text-title-md text-primary hover:underline"
                            >
                              {inv.projectName}
                            </Link>
                          </div>
                          {inv.message && (
                            <p className="text-body-sm text-text-secondary">
                              &ldquo;{inv.message}&rdquo;
                            </p>
                          )}
                          <div className="flex flex-wrap items-center gap-3 pt-1 text-body-sm">
                            <span className="px-2.5 py-0.5 rounded-full bg-primary-container text-on-primary-container text-label-md">
                              Role: {inv.proposedRole}
                            </span>
                            {inv.isDemo && (
                              <span className="px-2 py-0.5 rounded bg-accent-container/70 text-on-accent-container text-label-sm">
                                Demo
                              </span>
                            )}
                            <span className="text-text-secondary">
                              {formatRelativeDate(inv.createdAt)}
                            </span>
                          </div>
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center gap-2 shrink-0">
                        <Link
                          to={`/projects/${inv.projectId}`}
                          className="px-3.5 py-2 rounded border border-border text-label-lg text-on-surface hover:bg-surface-subtle"
                        >
                          View Project
                        </Link>
                        {inv.status === 'Pending' ? (
                          <>
                            <button
                              type="button"
                              disabled={busyId === inv.invitationId}
                              onClick={() => handleRespondInvitation(inv, 'Rejected')}
                              className="px-3.5 py-2 rounded border border-border text-label-lg text-danger hover:bg-danger-container disabled:opacity-50"
                            >
                              Reject
                            </button>
                            <button
                              type="button"
                              disabled={busyId === inv.invitationId}
                              onClick={() => handleRespondInvitation(inv, 'Accepted')}
                              className="px-4 py-2 rounded bg-primary text-on-primary hover:bg-primary-hover text-label-lg disabled:opacity-50"
                            >
                              {busyId === inv.invitationId ? 'Joining...' : 'Accept'}
                            </button>
                          </>
                        ) : (
                          <StatusBadge status={inv.status} />
                        )}
                      </div>
                    </article>
                  ))
                )}
              </section>
            )}

            {/* Sent Invitations */}
            {activeTab === 'sent' && (
              <section className="flex flex-col gap-gutter-md">
                {sent.length === 0 ? (
                  <div className="bg-surface rounded-md border border-border p-10 text-center text-body-md text-text-secondary">
                    You haven&apos;t sent any invitations yet. Browse{' '}
                    <Link to="/discover-students" className="text-primary hover:underline">
                      Discover Students
                    </Link>{' '}
                    or{' '}
                    <Link to="/ai-recommendations" className="text-primary hover:underline">
                      AI Recommendations
                    </Link>{' '}
                    to invite teammates.
                  </div>
                ) : (
                  <div className="bg-surface rounded-md border border-border divide-y divide-border shadow-sm">
                    {sent.map((inv) => (
                      <div
                        key={inv.invitationId}
                        className="p-gutter-lg flex flex-wrap items-center justify-between gap-4"
                      >
                        <div className="flex items-center gap-3">
                          <Avatar src={inv.receiverAvatar} name={inv.receiverName} size="md" />
                          <div>
                            <Link
                              to={`/students/${inv.receiverId}`}
                              className="text-label-lg text-on-surface hover:text-primary"
                            >
                              {inv.receiverName}
                            </Link>
                            <p className="text-body-sm text-text-secondary">
                              {inv.projectName} • Role: {inv.proposedRole} • Sent{' '}
                              {formatRelativeDate(inv.createdAt)}
                            </p>
                          </div>
                        </div>
                        <div className="flex items-center gap-2">
                          <StatusBadge status={inv.status} />
                          {inv.status === 'Pending' && (
                            <button
                              type="button"
                              disabled={busyId === inv.invitationId}
                              onClick={() => handleCancelInvitation(inv)}
                              className="px-3 py-1.5 rounded border border-border text-label-md text-text-secondary hover:text-danger hover:bg-danger-container"
                            >
                              Cancel
                            </button>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </section>
            )}

            {/* Incoming Project Applications */}
            {activeTab === 'applications' && (
              <section className="flex flex-col gap-gutter-md">
                {incomingApps.length === 0 ? (
                  <div className="bg-surface rounded-md border border-border p-10 text-center text-body-md text-text-secondary">
                    No applications received for your projects yet.
                  </div>
                ) : (
                  incomingApps.map((app) => (
                    <article
                      key={app.applicationId}
                      className="bg-surface rounded-md border border-border p-gutter-lg shadow-sm flex flex-col sm:flex-row sm:items-center justify-between gap-4"
                    >
                      <div className="flex items-start gap-3">
                        <Avatar src={app.applicantAvatar} name={app.applicantName} size="md" />
                        <div>
                          <p className="font-title text-title-md text-on-surface">
                            <Link
                              to={`/students/${app.applicantId}`}
                              className="hover:text-primary"
                            >
                              {app.applicantName}
                            </Link>{' '}
                            <span className="text-body-sm font-normal text-text-secondary">
                              applied to {app.projectName} ({app.desiredRole})
                            </span>
                          </p>
                          <p className="text-body-sm text-text-secondary mt-1">
                            Skills: {(app.applicantSkills || []).slice(0, 5).join(', ') || 'General'}{' '}
                            • Applied {formatRelativeDate(app.createdAt)}
                          </p>
                          {app.message && (
                            <p className="text-body-sm text-on-surface mt-1.5">
                              &ldquo;{app.message}&rdquo;
                            </p>
                          )}
                        </div>
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        {app.status === 'Pending' ? (
                          <>
                            <button
                              type="button"
                              disabled={busyId === app.applicationId}
                              onClick={() => handleRespondApplication(app, 'Rejected')}
                              className="px-3.5 py-2 rounded border border-border text-label-lg text-danger hover:bg-danger-container disabled:opacity-50"
                            >
                              Reject
                            </button>
                            <button
                              type="button"
                              disabled={busyId === app.applicationId}
                              onClick={() => handleRespondApplication(app, 'Accepted')}
                              className="px-4 py-2 rounded bg-primary text-on-primary hover:bg-primary-hover text-label-lg disabled:opacity-50"
                            >
                              {busyId === app.applicationId ? 'Accepting...' : 'Accept'}
                            </button>
                          </>
                        ) : (
                          <StatusBadge status={app.status} />
                        )}
                      </div>
                    </article>
                  ))
                )}
              </section>
            )}

            {/* My Sent Applications */}
            {activeTab === 'my-applications' && (
              <section className="flex flex-col gap-gutter-md">
                {myApps.length === 0 ? (
                  <div className="bg-surface rounded-md border border-border p-10 text-center text-body-md text-text-secondary">
                    You haven&apos;t applied to any projects yet.{' '}
                    <Link to="/discover-projects" className="text-primary hover:underline">
                      Explore Projects
                    </Link>
                  </div>
                ) : (
                  <div className="bg-surface rounded-md border border-border divide-y divide-border shadow-sm">
                    {myApps.map((app) => (
                      <div
                        key={app.applicationId}
                        className="p-gutter-lg flex flex-wrap items-center justify-between gap-4"
                      >
                        <div>
                          <Link
                            to={`/projects/${app.projectId}`}
                            className="text-label-lg text-on-surface hover:text-primary"
                          >
                            {app.projectName}
                          </Link>
                          <p className="text-body-sm text-text-secondary">
                            Role: {app.desiredRole} • Applied {formatRelativeDate(app.createdAt)}
                          </p>
                        </div>
                        <div className="flex items-center gap-2">
                          <StatusBadge status={app.status} />
                          {app.status === 'Pending' && (
                            <button
                              type="button"
                              disabled={busyId === app.applicationId}
                              onClick={() => handleWithdrawApp(app)}
                              className="px-3 py-1.5 rounded border border-border text-label-md text-text-secondary hover:text-danger"
                            >
                              Withdraw
                            </button>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </section>
            )}
          </>
        )}
      </div>
    </AppLayout>
  );
}
