import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { KeyRound, LogOut, UserCog, Sparkles, Save, RotateCcw, Database } from 'lucide-react';
import { AppLayout } from '../components/layout/AppLayout';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { logoutUser, requestPasswordReset } from '../services/authService';
import { updatePrivateAccountSettings } from '../services/userService';
import {
  getDemoSummaryStats,
  isDemoModeEnabled,
  resetDemoState,
  setDemoModeEnabled,
  subscribeDemoStore,
} from '../services/demoDataStore';

export default function SettingsPage() {
  const { user, emailVerified, privateAccount, refreshProfile, refreshBadges } = useAuth();
  const { showToast } = useToast();
  const navigate = useNavigate();

  const [emailNotifications, setEmailNotifications] = useState(true);
  const [inviteNotifications, setInviteNotifications] = useState(true);
  const [messageNotifications, setMessageNotifications] = useState(true);
  const [saving, setSaving] = useState(false);
  const [sendingReset, setSendingReset] = useState(false);
  const [demoEnabled, setDemoEnabled] = useState(() => isDemoModeEnabled());
  const [demoStats, setDemoStats] = useState(() => getDemoSummaryStats(user?.uid));

  useEffect(() => {
    const syncDemo = () => {
      setDemoEnabled(isDemoModeEnabled());
      setDemoStats(getDemoSummaryStats(user?.uid));
    };
    syncDemo();
    return subscribeDemoStore(syncDemo);
  }, [user?.uid]);

  useEffect(() => {
    if (privateAccount) {
      setEmailNotifications(privateAccount.emailNotifications);
      setInviteNotifications(privateAccount.inviteNotifications);
      setMessageNotifications(privateAccount.messageNotifications);
    }
  }, [privateAccount]);

  const handleSavePrefs = async () => {
    if (!user?.uid) return;
    setSaving(true);
    try {
      await updatePrivateAccountSettings(user.uid, {
        emailNotifications,
        inviteNotifications,
        messageNotifications,
      });
      await refreshProfile();
      showToast('Notification preferences saved.', 'success');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Unable to save preferences.', 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleResetPassword = async () => {
    if (!user?.email) return;
    setSendingReset(true);
    try {
      await requestPasswordReset(user.email);
      showToast(`Password reset link sent to ${user.email}.`, 'success');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Could not send reset email.', 'error');
    } finally {
      setSendingReset(false);
    }
  };

  const handleLogout = async () => {
    await logoutUser();
    showToast('Signed out.', 'info');
    navigate('/login');
  };

  return (
    <AppLayout
      showSearch={false}
      headerLeft={<h1 className="font-title text-title-lg text-on-surface">Settings</h1>}
    >
      <div className="max-w-3xl w-full mx-auto flex flex-col gap-gutter-lg">
        {/* Account Overview */}
        <section className="bg-surface rounded-md border border-border p-gutter-lg shadow-sm flex flex-col gap-4">
          <h2 className="font-title text-title-lg text-on-surface pb-2 border-b border-border">
            Account &amp; Profile
          </h2>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <p className="text-label-md text-text-secondary">Signed-in Email</p>
              <p className="text-body-md text-on-surface font-medium">
                {user?.email || privateAccount?.email || 'No email linked'}
              </p>
            </div>
            <span
              className={`px-2.5 py-0.5 rounded-full text-label-md ${
                emailVerified
                  ? 'bg-success-container text-on-success-container'
                  : 'bg-primary-container text-on-primary-container'
              }`}
            >
              {emailVerified ? 'Verified' : 'Pending Verification'}
            </span>
          </div>

          <div className="flex flex-wrap gap-2.5 pt-2">
            <Link
              to="/profile"
              className="inline-flex items-center gap-2 px-4 py-2 rounded border border-border text-label-lg text-on-surface hover:bg-surface-subtle"
            >
              <UserCog className="w-4 h-4" />
              <span>Edit Student Profile</span>
            </Link>
            <Link
              to="/onboarding"
              className="inline-flex items-center gap-2 px-4 py-2 rounded border border-border text-label-lg text-on-surface hover:bg-surface-subtle"
            >
              <Sparkles className="w-4 h-4 text-accent" />
              <span>Re-run Onboarding Wizard</span>
            </Link>
          </div>
        </section>

        {/* Notification Preferences */}
        <section className="bg-surface rounded-md border border-border p-gutter-lg shadow-sm flex flex-col gap-4">
          <h2 className="font-title text-title-lg text-on-surface pb-2 border-b border-border">
            Notification Preferences
          </h2>

          <label className="flex items-center justify-between gap-4 p-3.5 rounded bg-background border border-border cursor-pointer">
            <div>
              <p className="text-label-lg text-on-surface">Team Invitation Alerts</p>
              <p className="text-body-sm text-text-secondary">
                Notify me when project leads invite me or respond to applications
              </p>
            </div>
            <input
              type="checkbox"
              checked={inviteNotifications}
              onChange={(e) => setInviteNotifications(e.target.checked)}
              className="rounded border-border text-primary w-5 h-5"
            />
          </label>

          <label className="flex items-center justify-between gap-4 p-3.5 rounded bg-background border border-border cursor-pointer">
            <div>
              <p className="text-label-lg text-on-surface">Direct &amp; Team Chat Messages</p>
              <p className="text-body-sm text-text-secondary">
                Show in-app alerts when teammates post in channels or DMs
              </p>
            </div>
            <input
              type="checkbox"
              checked={messageNotifications}
              onChange={(e) => setMessageNotifications(e.target.checked)}
              className="rounded border-border text-primary w-5 h-5"
            />
          </label>

          <label className="flex items-center justify-between gap-4 p-3.5 rounded bg-background border border-border cursor-pointer">
            <div>
              <p className="text-label-lg text-on-surface">Weekly Digest Updates</p>
              <p className="text-body-sm text-text-secondary">
                Receive summaries of matching projects and hackathon deadlines
              </p>
            </div>
            <input
              type="checkbox"
              checked={emailNotifications}
              onChange={(e) => setEmailNotifications(e.target.checked)}
              className="rounded border-border text-primary w-5 h-5"
            />
          </label>

          <div className="flex justify-end">
            <button
              type="button"
              disabled={saving}
              onClick={handleSavePrefs}
              className="inline-flex items-center gap-2 px-gutter-lg py-2 rounded bg-primary text-on-primary hover:bg-primary-hover text-label-lg disabled:opacity-50"
            >
              <Save className="w-4 h-4" />
              <span>{saving ? 'Saving...' : 'Save Preferences'}</span>
            </button>
          </div>
        </section>

        {/* Demo Environment Controls */}
        <section className="bg-surface rounded-md border border-border p-gutter-lg shadow-sm flex flex-col gap-4">
          <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-border">
            <div className="flex items-center gap-2">
              <Database className="w-5 h-5 text-accent" />
              <h2 className="font-title text-title-lg text-on-surface">Demo Testing Environment</h2>
            </div>
            <span
              className={`px-2.5 py-0.5 rounded-full text-label-md ${
                demoEnabled
                  ? 'bg-accent-container text-on-accent-container'
                  : 'bg-surface-subtle text-text-secondary'
              }`}
            >
              {demoEnabled ? 'Demo Data Active' : 'Demo Data Off'}
            </span>
          </div>

          <p className="text-body-sm text-text-secondary">
            Sample students, projects, invitations, applications, notifications, and simulated chats
            stay isolated in your browser and never modify or delete your real Firebase account data.
          </p>

          <label className="flex items-center justify-between gap-4 p-3.5 rounded bg-background border border-border cursor-pointer">
            <div>
              <p className="text-label-lg text-on-surface">Show Realistic Demo Data</p>
              <p className="text-body-sm text-text-secondary">
                {demoStats.students} sample students • {demoStats.projects} projects •{' '}
                {demoStats.invitations} invitations • {demoStats.applications} applications •{' '}
                {demoStats.conversations} simulated chats
              </p>
            </div>
            <input
              type="checkbox"
              checked={demoEnabled}
              onChange={(e) => {
                const next = e.target.checked;
                setDemoModeEnabled(next);
                setDemoEnabled(next);
                refreshBadges();
                showToast(
                  next
                    ? 'Demo Mode enabled with sample students, projects, and chats.'
                    : 'Demo Mode disabled — showing only live Firebase records.',
                  'info'
                );
              }}
              className="rounded border-border text-primary w-5 h-5"
            />
          </label>

          <div className="flex flex-wrap items-center justify-between gap-3">
            <span className="text-body-sm text-text-secondary">
              Need a clean slate? Reset restores the default demo invitations, applications, teams, and chats.
            </span>
            <button
              type="button"
              onClick={() => {
                resetDemoState(user?.uid);
                setDemoStats(getDemoSummaryStats(user?.uid));
                refreshBadges();
                showToast('Demo data reset to clean defaults. Your real account data was untouched.', 'success');
              }}
              className="inline-flex items-center gap-2 px-4 py-2 rounded border border-border text-label-lg text-on-surface hover:bg-surface-subtle"
            >
              <RotateCcw className="w-4 h-4 text-accent" />
              <span>Reset Demo Data</span>
            </button>
          </div>
        </section>

        {/* Security & Sign Out */}
        <section className="bg-surface rounded-md border border-border p-gutter-lg shadow-sm flex flex-col gap-4">
          <h2 className="font-title text-title-lg text-on-surface pb-2 border-b border-border">
            Security &amp; Session
          </h2>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <button
              type="button"
              disabled={sendingReset || !user?.email}
              onClick={handleResetPassword}
              className="inline-flex items-center gap-2 px-4 py-2 rounded border border-border text-label-lg text-on-surface hover:bg-surface-subtle disabled:opacity-50"
            >
              <KeyRound className="w-4 h-4" />
              <span>{sendingReset ? 'Sending...' : 'Send Password Reset Email'}</span>
            </button>
            <button
              type="button"
              onClick={handleLogout}
              className="inline-flex items-center gap-2 px-4 py-2 rounded border border-danger/30 text-danger hover:bg-danger-container text-label-lg"
            >
              <LogOut className="w-4 h-4" />
              <span>Sign Out</span>
            </button>
          </div>
        </section>
      </div>
    </AppLayout>
  );
}
