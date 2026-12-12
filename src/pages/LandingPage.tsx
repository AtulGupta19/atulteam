import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Users,
  Sparkles,
  UserPlus,
  CheckCircle2,
  Cpu,
  UserCheck,
  Search,
  Rocket,
  ArrowRight,
  Check,
  Github,
  Linkedin,
  Twitter,
  LayoutDashboard,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { fetchRealPlatformStats, type PlatformStats } from '../services/statsService';
import { STITCH_IMAGES } from '../utils/assets';

const FEATURED_STUDENTS = [
  {
    name: 'Priya Sharma',
    college: 'IIT Delhi • 3rd Year',
    avatar: STITCH_IMAGES.avatarPriya,
    status: 'Available' as const,
    skills: ['Python', 'TensorFlow', 'Machine Learning'],
    summary: 'Experience: Advanced • 6 Hackathons',
  },
  {
    name: 'Arjun Mehta',
    college: 'BITS Pilani • 3rd Year',
    avatar: STITCH_IMAGES.avatarArjun,
    status: 'Available' as const,
    skills: ['Figma', 'UI/UX', 'React'],
    summary: 'Experience: Intermediate • Design Lead',
  },
  {
    name: 'Sneha Nair',
    college: 'NIT Surathkal • 4th Year',
    avatar: STITCH_IMAGES.avatarSneha,
    status: 'In a Team' as const,
    skills: ['Node.js', 'PostgreSQL', 'Cloud'],
    summary: 'Experience: Advanced • SIH Winner',
  },
];

const TRENDING_PROJECTS = [
  {
    category: 'AI / ML',
    badgeClass: 'bg-accent-container text-on-accent-container',
    teamText: 'Team 3/4 • 1 Open',
    title: 'CampusPulse AI',
    description:
      'Intelligent campus event discovery and study-group matching powered by Gemini API.',
    skills: ['React', 'Python', 'Gemini API'],
  },
  {
    category: 'IoT & Hardware',
    badgeClass: 'bg-secondary-container text-on-secondary-container',
    teamText: 'Team 2/4 • 2 Open',
    title: 'EcoTrack Campus',
    description:
      'Low-power smart energy and water monitoring sensors for university hostels.',
    skills: ['IoT', 'Arduino', 'Flutter'],
  },
  {
    category: 'Web Development',
    badgeClass: 'bg-primary-container text-on-primary-container',
    teamText: 'Team 3/5 • 2 Open',
    title: 'NoteSync Collaborative',
    description:
      'Real-time markdown lecture notes and peer flashcard generator for STEM majors.',
    skills: ['React', 'Firebase', 'UI/UX'],
  },
];

const POPULAR_SKILLS = [
  'React',
  'Python',
  'Java',
  'UI/UX',
  'Machine Learning',
  'Node.js',
  'Firebase',
  'Flutter',
  'IoT',
  'Robotics',
];

export default function LandingPage() {
  const { user, authReady } = useAuth();
  const [stats, setStats] = useState<PlatformStats | null>(null);
  const [loadingStats, setLoadingStats] = useState(true);

  useEffect(() => {
    if (!authReady) return;
    let active = true;
    setLoadingStats(true);
    fetchRealPlatformStats(user?.uid)
      .then((result) => {
        if (active) setStats(result);
      })
      .finally(() => {
        if (active) setLoadingStats(false);
      });
    return () => {
      active = false;
    };
  }, [authReady, user?.uid]);

  const formatStat = (value: number) => new Intl.NumberFormat().format(value);

  return (
    <div className="min-h-screen flex flex-col bg-background text-on-background">
      {/* Public Top Navigation */}
      <header className="sticky top-0 z-30 bg-surface border-b border-border">
        <div className="max-w-7xl mx-auto px-gutter-md sm:px-gutter-lg lg:px-gutter-xl h-16 flex items-center justify-between gap-gutter-md">
          <Link to="/" className="flex items-center gap-2.5 shrink-0">
            <div className="w-9 h-9 rounded bg-primary text-on-primary flex items-center justify-center shadow-sm">
              <Users className="w-5 h-5" />
            </div>
            <span className="font-headline text-title-lg text-on-surface">TeamFinder</span>
          </Link>

          <nav className="hidden lg:flex items-center gap-gutter-lg" aria-label="Primary">
            <a href="#top" className="text-label-lg text-primary">
              Home
            </a>
            <a
              href="#featured-students"
              className="text-label-lg text-text-secondary hover:text-on-surface transition-colors duration-state-change"
            >
              Explore Students
            </a>
            <a
              href="#trending-projects"
              className="text-label-lg text-text-secondary hover:text-on-surface transition-colors duration-state-change"
            >
              Explore Projects
            </a>
            <a
              href="#how-it-works"
              className="text-label-lg text-text-secondary hover:text-on-surface transition-colors duration-state-change"
            >
              How It Works
            </a>
            <a
              href="#ai-matching"
              className="text-label-lg text-text-secondary hover:text-on-surface transition-colors duration-state-change"
            >
              About Us
            </a>
          </nav>

          <div className="flex items-center gap-gutter-sm">
            {user ? (
              <Link
                to="/dashboard"
                className="inline-flex items-center justify-center gap-2 px-gutter-md py-2 rounded bg-primary text-on-primary hover:bg-primary-hover transition-colors duration-state-change shadow-sm text-label-lg"
              >
                <LayoutDashboard className="w-4 h-4" />
                <span>Go to Dashboard</span>
              </Link>
            ) : (
              <>
                <Link
                  to="/login"
                  className="hidden sm:inline-flex px-gutter-md py-2 rounded text-label-lg text-on-surface hover:bg-surface-subtle transition-colors duration-state-change"
                >
                  Login
                </Link>
                <Link
                  to="/register"
                  className="inline-flex items-center justify-center px-gutter-md py-2 rounded bg-primary text-on-primary hover:bg-primary-hover transition-colors duration-state-change shadow-sm text-label-lg"
                >
                  Get Started
                </Link>
              </>
            )}
          </div>
        </div>
      </header>

      <main id="top" className="flex-1">
        {/* Hero Section */}
        <section className="bg-surface border-b border-border py-12 lg:py-20">
          <div className="max-w-7xl mx-auto px-gutter-md sm:px-gutter-lg lg:px-gutter-xl grid grid-cols-1 lg:grid-cols-12 gap-gutter-xl items-center">
            <div className="lg:col-span-6 flex flex-col gap-gutter-lg">
              <div className="inline-flex items-center gap-2 self-start px-3 py-1 rounded-full bg-primary-container text-on-primary-container">
                <Sparkles className="w-4 h-4" />
                <span className="text-label-md">Find Your People. Build Your Future.</span>
              </div>
              <h1 className="font-display text-display-lg-mobile lg:text-display-lg text-on-surface text-balance">
                Find Your Perfect Team. Build Something Amazing.
              </h1>
              <p className="text-body-lg text-text-secondary max-w-prose text-pretty">
                Stop searching for teammates randomly. Discover talented students, connect with
                innovators, and build winning teams for your next big idea.
              </p>
              <div className="flex flex-wrap items-center gap-gutter-md pt-2">
                <Link
                  to={user ? '/discover-students' : '/register'}
                  className="inline-flex items-center justify-center gap-gutter-sm px-gutter-lg py-3 rounded bg-primary text-on-primary hover:bg-primary-hover transition-colors duration-state-change shadow-sm text-label-lg"
                >
                  <UserPlus className="w-4 h-4" aria-hidden="true" />
                  <span>Find Your Teammates</span>
                </Link>
                <Link
                  to={user ? '/discover-projects' : '/login'}
                  className="inline-flex items-center justify-center gap-gutter-sm px-gutter-lg py-3 rounded bg-surface text-on-surface border border-border hover:bg-surface-subtle transition-colors duration-state-change text-label-lg"
                >
                  <span>Explore Projects</span>
                </Link>
              </div>
              <div className="flex flex-wrap items-center gap-gutter-lg pt-2 text-body-sm text-text-secondary">
                <div className="flex items-center gap-2">
                  <CheckCircle2 className="w-4 h-4 text-on-success-container" />
                  <span>Verified .edu &amp; college emails</span>
                </div>
                <div className="flex items-center gap-2">
                  <Cpu className="w-4 h-4 text-accent" />
                  <span>AI skill-gap matching</span>
                </div>
              </div>
            </div>

            <div className="lg:col-span-6 relative">
              <div className="rounded-lg border border-border bg-background p-gutter-md shadow-md">
                <img
                  src={STITCH_IMAGES.heroCollaboration}
                  alt="College students collaborating on software and hardware projects"
                  className="w-full aspect-video object-cover rounded-md"
                />
              </div>

              {/* Floating AI Match Card */}
              <div className="hidden sm:flex items-center gap-3 bg-surface border border-border rounded-md p-3.5 shadow-md absolute -top-4 -right-2 lg:-right-4">
                <div className="w-10 h-10 rounded-full bg-accent-container text-on-accent-container flex items-center justify-center shrink-0">
                  <Sparkles className="w-5 h-5" />
                </div>
                <div>
                  <p className="font-title text-title-md text-on-surface tabular-nums">
                    92% Team Compatibility
                  </p>
                  <p className="text-body-sm text-text-secondary">ML + React skill match</p>
                </div>
              </div>

              {/* Floating Notification Card */}
              <div className="hidden sm:flex items-center gap-3 bg-surface border border-border rounded-md p-3.5 shadow-md absolute -bottom-5 -left-2 lg:-left-4">
                <img
                  src={STITCH_IMAGES.avatarPriya}
                  alt="Priya Sharma"
                  className="w-10 h-10 rounded-full object-cover border border-border shrink-0"
                />
                <div>
                  <p className="text-label-lg text-on-surface">Priya accepted your invitation.</p>
                  <p className="text-body-sm text-on-success-container">Joined CampusPulse AI</p>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* Stats Section (Live Firestore Data) */}
        <section className="py-12 border-b border-border bg-background">
          <div className="max-w-7xl mx-auto px-gutter-md sm:px-gutter-lg lg:px-gutter-xl">
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-gutter-lg">
              <div className="bg-surface rounded-md border border-border p-gutter-lg text-center">
                {loadingStats ? (
                  <div className="h-9 w-20 mx-auto rounded bg-surface-subtle animate-pulse" />
                ) : (
                  <p className="font-headline text-headline-lg-mobile lg:text-headline-lg text-primary tabular-nums">
                    {stats && stats.source !== 'restricted'
                      ? formatStat(stats.studentsRegistered)
                      : '—'}
                  </p>
                )}
                <p className="text-body-md text-text-secondary mt-1">Students Registered</p>
              </div>
              <div className="bg-surface rounded-md border border-border p-gutter-lg text-center">
                {loadingStats ? (
                  <div className="h-9 w-20 mx-auto rounded bg-surface-subtle animate-pulse" />
                ) : (
                  <p className="font-headline text-headline-lg-mobile lg:text-headline-lg text-secondary tabular-nums">
                    {stats && stats.source !== 'restricted'
                      ? formatStat(stats.projectsCreated)
                      : '—'}
                  </p>
                )}
                <p className="text-body-md text-text-secondary mt-1">Projects Created</p>
              </div>
              <div className="bg-surface rounded-md border border-border p-gutter-lg text-center">
                {loadingStats ? (
                  <div className="h-9 w-20 mx-auto rounded bg-surface-subtle animate-pulse" />
                ) : (
                  <p className="font-headline text-headline-lg-mobile lg:text-headline-lg text-accent tabular-nums">
                    {stats && stats.source !== 'restricted'
                      ? formatStat(stats.teamsFormed)
                      : '—'}
                  </p>
                )}
                <p className="text-body-md text-text-secondary mt-1">Teams Formed</p>
              </div>
              <div className="bg-surface rounded-md border border-border p-gutter-lg text-center">
                {loadingStats ? (
                  <div className="h-9 w-20 mx-auto rounded bg-surface-subtle animate-pulse" />
                ) : (
                  <p className="font-headline text-headline-lg-mobile lg:text-headline-lg text-on-surface tabular-nums">
                    {stats && stats.source !== 'restricted'
                      ? formatStat(stats.collegesConnected)
                      : '—'}
                  </p>
                )}
                <p className="text-body-md text-text-secondary mt-1">Colleges Connected</p>
              </div>
            </div>
            {!loadingStats && stats?.source === 'restricted' && !user && (
              <p className="text-center text-body-sm text-text-secondary mt-4">
                <Link to="/login" className="text-primary hover:underline">
                  Sign in
                </Link>{' '}
                to view live community statistics from Firestore.
              </p>
            )}
          </div>
        </section>

        {/* How It Works */}
        <section id="how-it-works" className="py-16 bg-surface border-b border-border">
          <div className="max-w-7xl mx-auto px-gutter-md sm:px-gutter-lg lg:px-gutter-xl">
            <div className="text-center max-w-2xl mx-auto mb-12">
              <h2 className="font-headline text-headline-lg-mobile lg:text-headline-lg text-on-surface">
                How TeamFinder Works
              </h2>
              <p className="text-body-lg text-text-secondary mt-2">
                Go from solo idea to a balanced, hackathon-ready team in four simple steps.
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-gutter-lg items-stretch">
              <div className="bg-background rounded-md border border-border p-gutter-lg flex flex-col gap-3 h-full">
                <div className="w-10 h-10 rounded bg-primary-container text-on-primary-container flex items-center justify-center">
                  <UserCheck className="w-5 h-5" />
                </div>
                <h3 className="font-title text-title-lg text-on-surface">Create Your Profile</h3>
                <p className="text-body-md text-text-secondary">
                  Showcase your stack, past hackathons, GitHub projects, and preferred team roles.
                </p>
              </div>
              <div className="bg-background rounded-md border border-border p-gutter-lg flex flex-col gap-3 h-full">
                <div className="w-10 h-10 rounded bg-secondary-container text-on-secondary-container flex items-center justify-center">
                  <Search className="w-5 h-5" />
                </div>
                <h3 className="font-title text-title-lg text-on-surface">Discover Students</h3>
                <p className="text-body-md text-text-secondary">
                  Filter peers by programming language, design skills, college, and availability.
                </p>
              </div>
              <div className="bg-background rounded-md border border-border p-gutter-lg flex flex-col gap-3 h-full">
                <div className="w-10 h-10 rounded bg-accent-container text-on-accent-container flex items-center justify-center">
                  <Rocket className="w-5 h-5" />
                </div>
                <h3 className="font-title text-title-lg text-on-surface">Find Your Project</h3>
                <p className="text-body-md text-text-secondary">
                  Browse open hackathon ideas, startup MVPs, and research teams looking for your
                  role.
                </p>
              </div>
              <div className="bg-background rounded-md border border-border p-gutter-lg flex flex-col gap-3 h-full">
                <div className="w-10 h-10 rounded bg-success-container text-on-success-container flex items-center justify-center">
                  <Users className="w-5 h-5" />
                </div>
                <h3 className="font-title text-title-lg text-on-surface">Build Your Dream Team</h3>
                <p className="text-body-md text-text-secondary">
                  Send invitations, collaborate in real-time channels, and ship winning projects
                  together.
                </p>
              </div>
            </div>
          </div>
        </section>

        {/* Featured Students */}
        <section id="featured-students" className="py-16 bg-background border-b border-border">
          <div className="max-w-7xl mx-auto px-gutter-md sm:px-gutter-lg lg:px-gutter-xl">
            <div className="flex flex-wrap items-end justify-between gap-gutter-md mb-10">
              <div>
                <h2 className="font-headline text-headline-lg-mobile lg:text-headline-lg text-on-surface">
                  Featured Students
                </h2>
                <p className="text-body-lg text-text-secondary mt-1">
                  Verified developers, designers, and researchers ready to collaborate.
                </p>
              </div>
              <Link
                to={user ? '/discover-students' : '/register'}
                className="inline-flex items-center gap-1.5 text-label-lg text-primary hover:text-primary-hover"
              >
                <span>Browse all students</span>
                <ArrowRight className="w-4 h-4" />
              </Link>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-gutter-lg items-stretch">
              {FEATURED_STUDENTS.map((student) => (
                <article
                  key={student.name}
                  className="bg-surface rounded-md border border-border p-gutter-lg shadow-sm flex flex-col justify-between gap-gutter-md h-full"
                >
                  <div className="flex flex-col gap-gutter-md">
                    <div className="flex items-start justify-between gap-3">
                      <div className="flex items-center gap-3">
                        <img
                          src={student.avatar}
                          alt={student.name}
                          className="w-12 h-12 rounded-full object-cover border border-border"
                        />
                        <div>
                          <h3 className="font-title text-title-md text-on-surface">
                            {student.name}
                          </h3>
                          <p className="text-body-sm text-text-secondary">{student.college}</p>
                        </div>
                      </div>
                      <span
                        className={`px-2.5 py-0.5 rounded-full text-label-md shrink-0 ${
                          student.status === 'Available'
                            ? 'bg-success-container text-on-success-container'
                            : 'bg-warning-container text-on-warning-container'
                        }`}
                      >
                        {student.status}
                      </span>
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      {student.skills.map((skill) => (
                        <span
                          key={skill}
                          className="px-2.5 py-1 rounded-full bg-surface-subtle text-on-surface-subtle text-label-md"
                        >
                          {skill}
                        </span>
                      ))}
                    </div>
                    <p className="text-body-sm text-text-secondary">{student.summary}</p>
                  </div>
                  <footer className="pt-gutter-md border-t border-border">
                    <Link
                      to={user ? '/discover-students' : '/register'}
                      className="w-full inline-flex items-center justify-center px-gutter-md py-2 rounded border border-border text-on-surface hover:bg-surface-subtle transition-colors duration-state-change text-label-lg"
                    >
                      View Profile
                    </Link>
                  </footer>
                </article>
              ))}
            </div>
          </div>
        </section>

        {/* Trending Projects */}
        <section id="trending-projects" className="py-16 bg-surface border-b border-border">
          <div className="max-w-7xl mx-auto px-gutter-md sm:px-gutter-lg lg:px-gutter-xl">
            <div className="flex flex-wrap items-end justify-between gap-gutter-md mb-10">
              <div>
                <h2 className="font-headline text-headline-lg-mobile lg:text-headline-lg text-on-surface">
                  Trending Projects
                </h2>
                <p className="text-body-lg text-text-secondary mt-1">
                  Active student teams looking for complementary builders right now.
                </p>
              </div>
              <Link
                to={user ? '/discover-projects' : '/register'}
                className="inline-flex items-center gap-1.5 text-label-lg text-primary hover:text-primary-hover"
              >
                <span>Explore all projects</span>
                <ArrowRight className="w-4 h-4" />
              </Link>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-gutter-lg items-stretch">
              {TRENDING_PROJECTS.map((project) => (
                <article
                  key={project.title}
                  className="bg-background rounded-md border border-border p-gutter-lg flex flex-col justify-between gap-gutter-md h-full"
                >
                  <div className="flex flex-col gap-3">
                    <div className="flex items-center justify-between gap-2">
                      <span
                        className={`px-2.5 py-0.5 rounded-full text-label-md ${project.badgeClass}`}
                      >
                        {project.category}
                      </span>
                      <span className="text-body-sm text-text-secondary tabular-nums">
                        {project.teamText}
                      </span>
                    </div>
                    <h3 className="font-title text-title-lg text-on-surface">{project.title}</h3>
                    <p className="text-body-md text-text-secondary">{project.description}</p>
                    <div className="flex flex-wrap gap-1.5 pt-1">
                      {project.skills.map((skill) => (
                        <span
                          key={skill}
                          className="px-2.5 py-1 rounded-full bg-surface border border-border text-on-surface-subtle text-label-md"
                        >
                          {skill}
                        </span>
                      ))}
                    </div>
                  </div>
                  <footer className="pt-gutter-md border-t border-border">
                    <Link
                      to={user ? '/discover-projects' : '/register'}
                      className="w-full inline-flex items-center justify-center px-gutter-md py-2 rounded bg-primary text-on-primary hover:bg-primary-hover transition-colors duration-state-change text-label-lg"
                    >
                      Explore Project
                    </Link>
                  </footer>
                </article>
              ))}
            </div>
          </div>
        </section>

        {/* AI Matching Section */}
        <section id="ai-matching" className="py-16 bg-background border-b border-border">
          <div className="max-w-7xl mx-auto px-gutter-md sm:px-gutter-lg lg:px-gutter-xl grid grid-cols-1 lg:grid-cols-12 gap-gutter-xl items-center">
            <div className="lg:col-span-6 flex flex-col gap-gutter-md">
              <div className="inline-flex items-center gap-2 self-start px-3 py-1 rounded-full bg-accent-container text-on-accent-container">
                <Sparkles className="w-4 h-4" />
                <span className="text-label-md">Intelligent Team Formation</span>
              </div>
              <h2 className="font-headline text-headline-lg-mobile lg:text-headline-lg text-on-surface">
                Meet Your Perfect Project Partner.
              </h2>
              <p className="text-body-lg text-text-secondary">
                Our AI analyzes your project&apos;s required stack against your current team&apos;s
                skills, spots missing roles, and recommends students whose strengths complement
                yours.
              </p>
              <ul className="flex flex-col gap-3 pt-2">
                <li className="flex items-center gap-3 text-body-md text-on-surface">
                  <Check className="w-5 h-5 text-accent shrink-0" />
                  <span>
                    Automatic skill-gap detection across Frontend, Backend, ML, and Design
                  </span>
                </li>
                <li className="flex items-center gap-3 text-body-md text-on-surface">
                  <Check className="w-5 h-5 text-accent shrink-0" />
                  <span>Transparent compatibility score with plain-English match reasoning</span>
                </li>
              </ul>
            </div>

            <div className="lg:col-span-6">
              <div className="bg-surface rounded-md border border-border p-gutter-lg shadow-md flex flex-col gap-gutter-md">
                <div className="flex items-center justify-between gap-4">
                  <div className="flex items-center gap-3">
                    <img
                      src={STITCH_IMAGES.avatarPriya}
                      alt="Priya Sharma"
                      className="w-14 h-14 rounded-full object-cover border border-border"
                    />
                    <div>
                      <h3 className="font-title text-title-lg text-on-surface">Priya Sharma</h3>
                      <p className="text-body-sm text-text-secondary">
                        IIT Delhi • B.Tech AI &amp; Data Science
                      </p>
                    </div>
                  </div>
                  <span className="px-3 py-1.5 rounded-full bg-accent-container text-on-accent-container font-mono text-mono-md tabular-nums">
                    92% Match
                  </span>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 bg-background rounded border border-border p-gutter-md">
                  <div>
                    <p className="text-label-md text-text-secondary mb-1.5">Matched Skills</p>
                    <div className="flex flex-wrap gap-1.5">
                      <span className="px-2 py-0.5 rounded-full bg-primary-container text-on-primary-container text-label-md">
                        Python
                      </span>
                      <span className="px-2 py-0.5 rounded-full bg-primary-container text-on-primary-container text-label-md">
                        TensorFlow
                      </span>
                    </div>
                  </div>
                  <div>
                    <p className="text-label-md text-text-secondary mb-1.5">
                      Complementary Skills
                    </p>
                    <div className="flex flex-wrap gap-1.5">
                      <span className="px-2 py-0.5 rounded-full bg-accent-container text-on-accent-container text-label-md">
                        Machine Learning
                      </span>
                      <span className="px-2 py-0.5 rounded-full bg-accent-container text-on-accent-container text-label-md">
                        Data Science
                      </span>
                    </div>
                  </div>
                </div>
                <p className="text-body-md text-text-secondary">
                  &ldquo;Priya&apos;s machine learning background complements your team&apos;s
                  existing frontend and backend capabilities.&rdquo;
                </p>
              </div>
            </div>
          </div>
        </section>

        {/* Popular Skills */}
        <section className="py-16 bg-surface border-b border-border">
          <div className="max-w-7xl mx-auto px-gutter-md sm:px-gutter-lg lg:px-gutter-xl text-center">
            <h2 className="font-headline text-headline-md text-on-surface mb-3">
              Popular Skills on TeamFinder
            </h2>
            <p className="text-body-md text-text-secondary mb-8">
              Explore builders across the most in-demand hackathon and startup technologies.
            </p>
            <div className="flex flex-wrap items-center justify-center gap-3 max-w-3xl mx-auto">
              {POPULAR_SKILLS.map((skill) => (
                <Link
                  key={skill}
                  to={
                    user
                      ? `/discover-students?skill=${encodeURIComponent(skill)}`
                      : '/register'
                  }
                  className="px-4 py-2 rounded-full bg-background border border-border text-label-lg text-on-surface hover:border-primary hover:bg-primary-container hover:text-on-primary-container transition-colors"
                >
                  {skill}
                </Link>
              ))}
            </div>
          </div>
        </section>

        {/* Final CTA */}
        <section className="py-16 bg-primary text-on-primary">
          <div className="max-w-4xl mx-auto px-gutter-md sm:px-gutter-lg text-center flex flex-col items-center gap-gutter-lg">
            <h2 className="font-headline text-headline-lg-mobile lg:text-headline-lg text-on-primary text-balance">
              Your Next Big Project Starts With The Right Team.
            </h2>
            <Link
              to={user ? '/dashboard' : '/register'}
              className="inline-flex items-center justify-center gap-2 px-gutter-xl py-3.5 rounded bg-surface text-primary hover:bg-primary-container transition-colors duration-state-change shadow-md text-label-lg"
            >
              <span>{user ? 'Open Your Dashboard' : 'Join TeamFinder Today'}</span>
              <ArrowRight className="w-4 h-4" />
            </Link>
          </div>
        </section>
      </main>

      {/* Footer */}
      <footer className="bg-surface border-t border-border py-10">
        <div className="max-w-7xl mx-auto px-gutter-md sm:px-gutter-lg lg:px-gutter-xl flex flex-col md:flex-row items-center justify-between gap-gutter-lg">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded bg-primary text-on-primary flex items-center justify-center">
              <Users className="w-4 h-4" />
            </div>
            <span className="font-title text-title-md text-on-surface">TeamFinder</span>
          </div>
          <div className="flex flex-wrap items-center justify-center gap-gutter-lg text-body-sm text-text-secondary">
            <a href="#ai-matching" className="hover:text-on-surface">
              About TeamFinder
            </a>
            <Link to={user ? '/discover-students' : '/register'} className="hover:text-on-surface">
              Explore Students
            </Link>
            <Link to={user ? '/discover-projects' : '/register'} className="hover:text-on-surface">
              Explore Projects
            </Link>
            <a href="#how-it-works" className="hover:text-on-surface">
              How It Works
            </a>
            <Link to="/login" className="hover:text-on-surface">
              Sign In
            </Link>
          </div>
          <div className="flex items-center gap-3 text-text-secondary">
            <a
              href="https://github.com"
              target="_blank"
              rel="noopener noreferrer"
              aria-label="GitHub"
              className="p-2 rounded hover:bg-surface-subtle hover:text-on-surface"
            >
              <Github className="w-4 h-4" />
            </a>
            <a
              href="https://linkedin.com"
              target="_blank"
              rel="noopener noreferrer"
              aria-label="LinkedIn"
              className="p-2 rounded hover:bg-surface-subtle hover:text-on-surface"
            >
              <Linkedin className="w-4 h-4" />
            </a>
            <a
              href="https://twitter.com"
              target="_blank"
              rel="noopener noreferrer"
              aria-label="Twitter"
              className="p-2 rounded hover:bg-surface-subtle hover:text-on-surface"
            >
              <Twitter className="w-4 h-4" />
            </a>
          </div>
        </div>
      </footer>
    </div>
  );
}
