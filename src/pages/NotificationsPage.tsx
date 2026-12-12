import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Bell, CheckCheck, MailPlus, MessageSquare, CheckCircle2, Rocket } from 'lucide-react';
import { AppLayout } from '../components/layout/AppLayout';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { markAllNotificationsRead, markNotificationRead } from '../services/notificationService';
import { formatRelativeDate } from '../utils/assets';
import type { AppNotification } from '../types';

function getNotificationLink(n: AppNotification): string {
  switch (n.type) {
    case 'invitation':
    case 'invitation_accepted':
    case 'invitation_rejected':
      return '/invitations';
    case 'application':
    case 'application_accepted':
    case 'application_rejected':
      return '/invitations?tab=applications';
    case 'message':
      return n.relatedId ? `/messages/${n.relatedId}` : '/messages';
    default:
      return n.relatedId ? `/projects/${n.relatedId}` : '/dashboard';
  }
}

export default function NotificationsPage() {
  const { user, notifications, unreadNotificationsCount } = useAuth();
  const { showToast } = useToast();
  const [filter, setFilter] = useState<'all' | 'unread'>('all');
  const [markingAll, setMarkingAll] = useState(false);

  const visible =
    filter === 'unread' ? notifications.filter((n) => !n.isRead) : notifications;

  const handleMarkAllRead = async () => {
    if (!user?.uid) return;
    setMarkingAll(true);
    try {
      await markAllNotificationsRead(user.uid);
      showToast('All notifications marked as read.', 'success');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Unable to mark notifications.', 'error');
    } finally {
      setMarkingAll(false);
    }
  };

  const handleMarkOne = async (n: AppNotification) => {
    if (n.isRead) return;
    try {
      await markNotificationRead(n.notificationId);
    } catch {
      // Non-blocking
    }
  };

  return (
    <AppLayout
      showSearch={false}
      headerLeft={<h1 className="font-title text-title-lg text-on-surface">Notifications</h1>}
    >
      <div className="max-w-4xl w-full mx-auto flex flex-col gap-gutter-lg">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setFilter('all')}
              className={`px-3.5 py-1.5 rounded-full text-label-md ${
                filter === 'all'
                  ? 'bg-primary text-on-primary'
                  : 'bg-surface border border-border text-on-surface'
              }`}
            >
              All ({notifications.length})
            </button>
            <button
              type="button"
              onClick={() => setFilter('unread')}
              className={`px-3.5 py-1.5 rounded-full text-label-md ${
                filter === 'unread'
                  ? 'bg-primary text-on-primary'
                  : 'bg-surface border border-border text-on-surface'
              }`}
            >
              Unread ({unreadNotificationsCount})
            </button>
          </div>

          {unreadNotificationsCount > 0 && (
            <button
              type="button"
              disabled={markingAll}
              onClick={handleMarkAllRead}
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded border border-border bg-surface text-label-md text-on-surface hover:bg-surface-subtle disabled:opacity-50"
            >
              <CheckCheck className="w-4 h-4 text-primary" />
              <span>Mark all as read</span>
            </button>
          )}
        </div>

        {visible.length === 0 ? (
          <div className="bg-surface rounded-md border border-border p-12 text-center flex flex-col items-center gap-2 text-text-secondary">
            <Bell className="w-6 h-6" />
            <p className="text-body-md">
              {filter === 'unread' ? 'You are all caught up!' : 'No notifications yet.'}
            </p>
          </div>
        ) : (
          <div className="bg-surface rounded-md border border-border divide-y divide-border shadow-sm">
            {visible.map((n) => (
              <Link
                key={n.notificationId}
                to={getNotificationLink(n)}
                onClick={() => handleMarkOne(n)}
                className={`p-gutter-lg flex items-start gap-3.5 hover:bg-surface-subtle/60 transition-colors ${
                  !n.isRead ? 'bg-primary-container/25' : ''
                }`}
              >
                <div
                  className={`w-9 h-9 rounded-full flex items-center justify-center shrink-0 ${
                    n.type.includes('accepted')
                      ? 'bg-success-container text-on-success-container'
                      : n.type === 'message'
                        ? 'bg-secondary-container text-on-secondary-container'
                        : n.type === 'project_update'
                          ? 'bg-accent-container text-on-accent-container'
                          : 'bg-primary-container text-on-primary-container'
                  }`}
                >
                  {n.type.includes('accepted') ? (
                    <CheckCircle2 className="w-4 h-4" />
                  ) : n.type === 'message' ? (
                    <MessageSquare className="w-4 h-4" />
                  ) : n.type === 'project_update' ? (
                    <Rocket className="w-4 h-4" />
                  ) : (
                    <MailPlus className="w-4 h-4" />
                  )}
                </div>
                <div className="flex-1 min-w-0">
                  <div className="flex items-center justify-between gap-2">
                    <p className="text-label-lg text-on-surface">{n.title}</p>
                    <span className="text-label-sm text-text-secondary shrink-0">
                      {formatRelativeDate(n.createdAt)}
                    </span>
                  </div>
                  <p className="text-body-sm text-text-secondary mt-0.5">{n.message}</p>
                </div>
                {!n.isRead && <span className="w-2.5 h-2.5 rounded-full bg-primary mt-2 shrink-0" />}
              </Link>
            ))}
          </div>
        )}
      </div>
    </AppLayout>
  );
}
