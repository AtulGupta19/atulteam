import React, { useState } from 'react';
import { Link, NavLink, useNavigate } from 'react-router-dom';
import {
  Users,
  Home,
  LayoutDashboard,
  UserSearch,
  Compass,
  FolderKanban,
  UsersRound,
  MailPlus,
  MessageSquare,
  Sparkles,
  UserCircle,
  Settings,
  LogOut,
  PanelLeft,
  Search,
  Bell,
  HelpCircle,
  MailCheck,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import { logoutUser, resendVerificationEmail } from '../../services/authService';
import { Avatar } from '../common/Avatar';

interface AppLayoutProps {
  children: React.ReactNode;
  headerLeft?: React.ReactNode;
  headerRight?: React.ReactNode;
  showSearch?: boolean;
  searchPlaceholder?: string;
  onGlobalSearch?: (query: string) => void;
  fullBleed?: boolean;
}

export function AppLayout({
  children,
  headerLeft,
  headerRight,
  showSearch = true,
  searchPlaceholder = 'Search everything...',
  onGlobalSearch,
  fullBleed = false,
}: AppLayoutProps) {
  const {
    user,
    emailVerified,
    profile,
    unreadNotificationsCount,
    pendingInvitationsCount,
    refreshProfile,
  } = useAuth();
  const { showToast } = useToast();
  const navigate = useNavigate();
  const [collapsed, setCollapsed] = useState(false);
  const [searchValue, setSearchValue] = useState('');
  const [resendingEmail, setResendingEmail] = useState(false);
  const [checkingVerification, setCheckingVerification] = useState(false);
  const [resendCooldown, setResendCooldown] = useState(0);

  React.useEffect(() => {
    if (resendCooldown <= 0) return;
    const timer = window.setInterval(() => {
      setResendCooldown((prev) => (prev <= 1 ? 0 : prev - 1));
    }, 1000);
    return () => window.clearInterval(timer);
  }, [resendCooldown]);

  const handleLogout = async () => {
    await logoutUser();
    showToast('Signed out of TeamFinder.', 'info');
    navigate('/login');
  };

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (onGlobalSearch) {
      onGlobalSearch(searchValue);
    } else if (searchValue.trim()) {
      navigate(`/discover-projects?q=${encodeURIComponent(searchValue.trim())}`);
    }
  };

  const handleResendVerification = async () => {
    if (resendCooldown > 0) return;
    setResendingEmail(true);
    try {
      await resendVerificationEmail();
      const verifiedNow = await refreshProfile();
      if (verifiedNow) {
        showToast('Your email is already verified! Full access is unlocked.', 'success');
      } else {
        setResendCooldown(60);
        showToast('Verification email sent! Check your inbox and spam folder.', 'success');
      }
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Could not send verification email.', 'error');
    } finally {
      setResendingEmail(false);
    }
  };

  const handleCheckVerification = async () => {
    setCheckingVerification(true);
    try {
      const verified = await refreshProfile();
      if (verified) {
        showToast('Email verified! Your TeamFinder account is now fully active.', 'success');
      } else {
        showToast(
          'Email not verified yet. Click the verification link in your inbox, then try again.',
          'info'
        );
      }
    } finally {
      setCheckingVerification(false);
    }
  };

  const displayName = profile?.fullName || user?.displayName || 'Student';
  const displayCollege = profile?.college || 'Campus Member';
  const displayAvatar = profile?.photoURL || user?.photoURL || '';

  const navLinkClass = ({ isActive }: { isActive: boolean }) =>
    `flex items-center gap-3 px-3 py-2.5 rounded transition-colors ${
      isActive
        ? 'bg-primary-container text-on-primary-container'
        : 'text-text-secondary hover:bg-surface-subtle hover:text-on-surface'
    }`;

  const aiNavLinkClass = ({ isActive }: { isActive: boolean }) =>
    `flex items-center gap-3 px-3 py-2.5 rounded transition-colors ${
      isActive
        ? 'bg-accent-container text-on-accent-container'
        : 'text-text-secondary hover:bg-surface-subtle hover:text-on-surface'
    }`;

  return (
    <div className="min-h-screen flex bg-background text-on-background">
      {/* Left Sidebar matching Stitch Dashboard design */}
      <aside
        className={`hidden md:flex shrink-0 bg-surface border-r border-border flex-col justify-between min-h-screen sticky top-0 h-screen transition-all duration-150 ${
          collapsed ? 'md:w-20' : 'md:w-64'
        }`}
      >
        <div className="flex flex-col overflow-y-auto">
          <div className="h-16 px-gutter-lg flex items-center justify-between border-b border-border shrink-0">
            <Link
              to="/"
              title="Go to Home Page"
              className="flex items-center gap-2.5 min-w-0 hover:opacity-90 transition-opacity"
            >
              <div className="w-8 h-8 rounded bg-primary text-on-primary flex items-center justify-center shrink-0">
                <Users className="w-4 h-4" />
              </div>
              {!collapsed && (
                <span className="font-headline text-title-md text-on-surface whitespace-nowrap">
                  TeamFinder
                </span>
              )}
            </Link>
          </div>

          <nav className="p-gutter-md flex flex-col gap-1" aria-label="Dashboard navigation">
            <NavLink to="/" end className={navLinkClass}>
              <Home className="w-4 h-4 shrink-0" />
              {!collapsed && <span className="text-label-lg whitespace-nowrap">Home</span>}
            </NavLink>
            <NavLink to="/dashboard" className={navLinkClass}>
              <LayoutDashboard className="w-4 h-4 shrink-0" />
              {!collapsed && <span className="text-label-lg whitespace-nowrap">Dashboard</span>}
            </NavLink>
            <NavLink to="/discover-students" className={navLinkClass}>
              <UserSearch className="w-4 h-4 shrink-0" />
              {!collapsed && <span className="text-label-lg whitespace-nowrap">Discover Students</span>}
            </NavLink>
            <NavLink to="/discover-projects" className={navLinkClass}>
              <Compass className="w-4 h-4 shrink-0" />
              {!collapsed && <span className="text-label-lg whitespace-nowrap">Explore Projects</span>}
            </NavLink>
            <NavLink to="/my-projects" className={navLinkClass}>
              <FolderKanban className="w-4 h-4 shrink-0" />
              {!collapsed && <span className="text-label-lg whitespace-nowrap">My Projects</span>}
            </NavLink>
            <NavLink to="/my-teams" className={navLinkClass}>
              <UsersRound className="w-4 h-4 shrink-0" />
              {!collapsed && <span className="text-label-lg whitespace-nowrap">My Teams</span>}
            </NavLink>
            <NavLink
              to="/invitations"
              className={({ isActive }) =>
                `flex items-center justify-between gap-2 px-3 py-2.5 rounded transition-colors ${
                  isActive
                    ? 'bg-primary-container text-on-primary-container'
                    : 'text-text-secondary hover:bg-surface-subtle hover:text-on-surface'
                }`
              }
            >
              <span className="flex items-center gap-3 min-w-0">
                <MailPlus className="w-4 h-4 shrink-0" />
                {!collapsed && <span className="text-label-lg whitespace-nowrap">Invitations</span>}
              </span>
              {!collapsed && pendingInvitationsCount > 0 && (
                <span className="px-2 py-0.5 rounded-full bg-primary text-on-primary text-label-sm tabular-nums">
                  {pendingInvitationsCount}
                </span>
              )}
            </NavLink>
            <NavLink
              to="/messages"
              className={({ isActive }) =>
                `flex items-center justify-between gap-2 px-3 py-2.5 rounded transition-colors ${
                  isActive
                    ? 'bg-primary-container text-on-primary-container'
                    : 'text-text-secondary hover:bg-surface-subtle hover:text-on-surface'
                }`
              }
            >
              <span className="flex items-center gap-3 min-w-0">
                <MessageSquare className="w-4 h-4 shrink-0" />
                {!collapsed && <span className="text-label-lg whitespace-nowrap">Messages</span>}
              </span>
            </NavLink>
            <NavLink to="/ai-recommendations" className={aiNavLinkClass}>
              <Sparkles className="w-4 h-4 shrink-0 text-accent" />
              {!collapsed && <span className="text-label-lg whitespace-nowrap">AI Recommendations</span>}
            </NavLink>
            <NavLink to="/profile" end className={navLinkClass}>
              <UserCircle className="w-4 h-4 shrink-0" />
              {!collapsed && <span className="text-label-lg whitespace-nowrap">My Profile</span>}
            </NavLink>
            <NavLink to="/settings" className={navLinkClass}>
              <Settings className="w-4 h-4 shrink-0" />
              {!collapsed && <span className="text-label-lg whitespace-nowrap">Settings</span>}
            </NavLink>
          </nav>
        </div>

        {/* Bottom User Card */}
        <div className="p-gutter-md border-t border-border flex items-center justify-between gap-2 shrink-0">
          <Link to="/profile" className="flex items-center gap-2.5 min-w-0">
            <Avatar src={displayAvatar} name={displayName} size="sm" />
            {!collapsed && (
              <div className="min-w-0">
                <p className="text-label-lg text-on-surface truncate">{displayName}</p>
                <p className="text-body-sm text-text-secondary truncate">{displayCollege}</p>
              </div>
            )}
          </Link>
          <button
            type="button"
            onClick={handleLogout}
            aria-label="Logout"
            className="p-2 rounded text-text-secondary hover:bg-surface-subtle hover:text-danger transition-colors shrink-0"
          >
            <LogOut className="w-4 h-4" />
          </button>
        </div>
      </aside>

      {/* Main Column */}
      <div className="flex-1 flex flex-col min-w-0 pb-16 md:pb-0">
        {/* Top Header */}
        <header className="sticky top-0 z-20 h-16 bg-surface border-b border-border px-gutter-md lg:px-gutter-lg flex items-center justify-between gap-gutter-md shrink-0">
          <div className="flex items-center gap-3 flex-1 max-w-xl min-w-0">
            <Link
              to="/"
              title="Go to Home Page"
              aria-label="TeamFinder Home"
              className="md:hidden inline-flex items-center gap-2 shrink-0"
            >
              <div className="w-8 h-8 rounded bg-primary text-on-primary flex items-center justify-center shrink-0">
                <Users className="w-4 h-4" />
              </div>
            </Link>
            <button
              type="button"
              onClick={() => setCollapsed((c) => !c)}
              aria-label="Toggle navigation"
              className="hidden md:inline-flex p-2 rounded border border-border text-text-secondary hover:text-on-surface hover:bg-surface-subtle shrink-0"
            >
              <PanelLeft className="w-4 h-4" />
            </button>
            {headerLeft ? (
              headerLeft
            ) : showSearch ? (
              <form onSubmit={handleSearchSubmit} className="relative flex-1 min-w-0">
                <Search className="w-4 h-4 text-text-secondary absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="search"
                  value={searchValue}
                  onChange={(e) => {
                    setSearchValue(e.target.value);
                    if (onGlobalSearch) onGlobalSearch(e.target.value);
                  }}
                  placeholder={searchPlaceholder}
                  className="w-full rounded border border-border bg-background pl-9 pr-3 py-1.5 text-body-md text-on-surface placeholder:text-text-secondary focus:border-primary focus:ring-2 focus:ring-primary-container focus:outline-none"
                />
              </form>
            ) : null}
          </div>

          <div className="flex items-center gap-2.5 shrink-0">
            {headerRight}
            <Link
              to="/"
              title="Go to Home Page"
              aria-label="Home Page"
              className="inline-flex items-center gap-1.5 px-2.5 py-2 rounded border border-border bg-surface text-text-secondary hover:text-on-surface hover:bg-surface-subtle text-label-md transition-colors"
            >
              <Home className="w-4 h-4 shrink-0" />
              <span className="hidden sm:inline">Home</span>
            </Link>
            <Link
              to="/notifications"
              aria-label="Notifications"
              className="relative p-2 rounded border border-border bg-surface text-text-secondary hover:text-on-surface hover:bg-surface-subtle"
            >
              <Bell className="w-4 h-4" />
              {unreadNotificationsCount > 0 && (
                <span className="absolute -top-1 -right-1 min-w-[18px] h-[18px] px-1 rounded-full bg-danger text-on-danger text-[10px] font-semibold flex items-center justify-center tabular-nums">
                  {unreadNotificationsCount > 9 ? '9+' : unreadNotificationsCount}
                </span>
              )}
            </Link>
            <Link
              to="/settings"
              aria-label="Help & Settings"
              className="hidden sm:inline-flex p-2 rounded border border-border bg-surface text-text-secondary hover:text-on-surface hover:bg-surface-subtle"
            >
              <HelpCircle className="w-4 h-4" />
            </Link>
            <Link to="/profile" className="shrink-0">
              <Avatar src={displayAvatar} name={displayName} size="sm" />
            </Link>
          </div>
        </header>

        {/* Clean On-Brand Email Verification Strip (shown only for unverified email/password accounts) */}
        {user && !emailVerified && (
          <div className="bg-primary-container/70 border-b border-border px-gutter-md lg:px-gutter-lg py-2.5 flex flex-wrap items-center justify-between gap-2 text-body-sm text-on-primary-container">
            <div className="flex items-center gap-2">
              <MailCheck className="w-4 h-4 text-primary shrink-0" />
              <span>
                Verify your email address (<strong>{user.email}</strong>) to create projects, send invitations, and message teammates.
              </span>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                disabled={resendingEmail || resendCooldown > 0}
                onClick={handleResendVerification}
                className="px-3 py-1 rounded bg-surface border border-border text-label-md text-on-surface hover:bg-surface-subtle disabled:opacity-60"
              >
                {resendingEmail
                  ? 'Sending...'
                  : resendCooldown > 0
                    ? `Resend in ${resendCooldown}s`
                    : 'Resend Email'}
              </button>
              <button
                type="button"
                disabled={checkingVerification}
                onClick={handleCheckVerification}
                className="px-3 py-1 rounded bg-primary text-on-primary text-label-md hover:bg-primary-hover disabled:opacity-60"
              >
                {checkingVerification ? 'Checking...' : "I've Verified"}
              </button>
            </div>
          </div>
        )}

        {/* Main Viewport */}
        {fullBleed ? (
          <div className="flex-1 flex flex-col min-h-0">{children}</div>
        ) : (
          <main className="flex-1 p-gutter-md lg:p-gutter-xl max-w-7xl w-full mx-auto flex flex-col gap-gutter-lg">
            {children}
          </main>
        )}
      </div>

      {/* Mobile Bottom Navigation */}
      <nav
        aria-label="Mobile navigation"
        className="md:hidden fixed bottom-0 inset-x-0 z-30 bg-surface border-t border-border h-16 px-2 grid grid-cols-5 items-center text-center"
      >
        <NavLink
          to="/dashboard"
          className={({ isActive }) =>
            `flex flex-col items-center gap-0.5 ${isActive ? 'text-primary' : 'text-text-secondary'}`
          }
        >
          <LayoutDashboard className="w-5 h-5" />
          <span className="text-label-sm">Dashboard</span>
        </NavLink>
        <NavLink
          to="/discover-students"
          className={({ isActive }) =>
            `flex flex-col items-center gap-0.5 ${isActive ? 'text-primary' : 'text-text-secondary'}`
          }
        >
          <UserSearch className="w-5 h-5" />
          <span className="text-label-sm">Students</span>
        </NavLink>
        <NavLink
          to="/discover-projects"
          className={({ isActive }) =>
            `flex flex-col items-center gap-0.5 ${isActive ? 'text-primary' : 'text-text-secondary'}`
          }
        >
          <Compass className="w-5 h-5" />
          <span className="text-label-sm">Projects</span>
        </NavLink>
        <NavLink
          to="/ai-recommendations"
          className={({ isActive }) =>
            `flex flex-col items-center gap-0.5 ${isActive ? 'text-accent' : 'text-text-secondary'}`
          }
        >
          <Sparkles className="w-5 h-5" />
          <span className="text-label-sm">AI Match</span>
        </NavLink>
        <NavLink
          to="/messages"
          className={({ isActive }) =>
            `flex flex-col items-center gap-0.5 ${isActive ? 'text-primary' : 'text-text-secondary'}`
          }
        >
          <MessageSquare className="w-5 h-5" />
          <span className="text-label-sm">Chat</span>
        </NavLink>
      </nav>
    </div>
  );
}
