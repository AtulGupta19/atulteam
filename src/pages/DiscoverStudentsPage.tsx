import { useEffect, useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { Search, Github, Linkedin, UserSearch } from 'lucide-react';
import { AppLayout } from '../components/layout/AppLayout';
import { Avatar } from '../components/common/Avatar';
import { InviteModal } from '../components/common/InviteModal';
import { useAuth } from '../context/AuthContext';
import { listStudents } from '../services/userService';
import { subscribeDemoStore } from '../services/demoDataStore';
import { PREFERRED_ROLES, sanitizeExternalUrl } from '../utils/assets';
import type { StudentProfile } from '../types';

const QUICK_SKILLS = ['Python', 'React', 'Figma', 'Node.js', 'IoT', 'Machine Learning', 'TypeScript', 'Firebase'];
const PAGE_SIZE = 9;

export default function DiscoverStudentsPage() {
  const { user, profile, refreshBadges } = useAuth();
  const [searchParams] = useSearchParams();
  const initialSkill = searchParams.get('skill') || '';

  const [students, setStudents] = useState<StudentProfile[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [searchQuery, setSearchQuery] = useState(searchParams.get('q') || '');
  const [selectedSkills, setSelectedSkills] = useState<string[]>(initialSkill ? [initialSkill] : []);
  const [collegeFilter, setCollegeFilter] = useState('All');
  const [branchFilter, setBranchFilter] = useState('All');
  const [yearFilter, setYearFilter] = useState('All');
  const [levelFilter, setLevelFilter] = useState('All');
  const [roleFilter, setRoleFilter] = useState('All');
  const [availableOnly, setAvailableOnly] = useState(false);
  const [sortBy, setSortBy] = useState<'compatibility' | 'relevance' | 'recent'>('compatibility');
  const [page, setPage] = useState(1);
  const [inviteTarget, setInviteTarget] = useState<StudentProfile | null>(null);

  useEffect(() => {
    let active = true;
    const load = () => {
      setLoading(true);
      setError(null);
      listStudents(100)
        .then((list) => {
          if (active) setStudents(list.filter((s) => s.uid !== user?.uid));
        })
        .catch((err) => {
          if (active) setError(err instanceof Error ? err.message : 'Unable to load students.');
        })
        .finally(() => {
          if (active) setLoading(false);
        });
    };
    load();
    const unsubDemo = subscribeDemoStore(load);
    return () => {
      active = false;
      unsubDemo();
    };
  }, [user?.uid]);

  const uniqueColleges = useMemo(() => {
    const set = new Set<string>();
    students.forEach((s) => {
      if (s.college?.trim()) set.add(s.college.trim());
    });
    return Array.from(set).sort();
  }, [students]);

  const uniqueBranches = useMemo(() => {
    const set = new Set<string>();
    students.forEach((s) => {
      if (s.branch?.trim()) set.add(s.branch.trim());
    });
    return Array.from(set).sort();
  }, [students]);

  const toggleSkill = (skill: string) => {
    setPage(1);
    setSelectedSkills((prev) =>
      prev.includes(skill) ? prev.filter((s) => s !== skill) : [...prev, skill]
    );
  };

  const resetFilters = () => {
    setSearchQuery('');
    setSelectedSkills([]);
    setCollegeFilter('All');
    setBranchFilter('All');
    setYearFilter('All');
    setLevelFilter('All');
    setRoleFilter('All');
    setAvailableOnly(false);
    setPage(1);
  };

  const filteredStudents = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const mySkills = new Set((profile?.skills || []).map((s) => s.toLowerCase()));

    const matches = students.filter((s) => {
      if (availableOnly && s.availability !== 'Available') return false;
      if (collegeFilter !== 'All' && s.college !== collegeFilter) return false;
      if (branchFilter !== 'All' && s.branch !== branchFilter) return false;
      if (yearFilter !== 'All' && s.academicYear !== yearFilter) return false;
      if (levelFilter !== 'All' && s.experienceLevel !== levelFilter) return false;
      if (roleFilter !== 'All' && s.preferredRole !== roleFilter) return false;
      if (selectedSkills.length > 0) {
        const lowerSkills = (s.skills || []).map((sk) => sk.toLowerCase());
        const hasAny = selectedSkills.some((sel) => lowerSkills.includes(sel.toLowerCase()));
        if (!hasAny) return false;
      }
      if (q) {
        const haystack = [
          s.fullName,
          s.college,
          s.branch,
          s.bio,
          s.preferredRole,
          ...(s.skills || []),
          ...(s.interests || []),
        ]
          .join(' ')
          .toLowerCase();
        if (!haystack.includes(q)) return false;
      }
      return true;
    });

    return matches.sort((a, b) => {
      if (sortBy === 'compatibility') {
        // Favor complementary skills + availability
        const score = (st: StudentProfile) => {
          const comp = (st.skills || []).filter((sk) => !mySkills.has(sk.toLowerCase())).length;
          const avail = st.availability === 'Available' ? 4 : 0;
          return comp + avail;
        };
        return score(b) - score(a);
      }
      if (sortBy === 'recent') {
        return (b.profileViews || 0) - (a.profileViews || 0);
      }
      return a.fullName.localeCompare(b.fullName);
    });
  }, [
    students,
    searchQuery,
    selectedSkills,
    collegeFilter,
    branchFilter,
    yearFilter,
    levelFilter,
    roleFilter,
    availableOnly,
    sortBy,
    profile?.skills,
  ]);

  const totalPages = Math.max(1, Math.ceil(filteredStudents.length / PAGE_SIZE));
  const currentPage = Math.min(page, totalPages);
  const paginated = filteredStudents.slice((currentPage - 1) * PAGE_SIZE, currentPage * PAGE_SIZE);

  return (
    <AppLayout onGlobalSearch={(q) => setSearchQuery(q)}>
      {/* Page Header + Large Search */}
      <section className="flex flex-col gap-gutter-md">
        <div>
          <h1 className="font-headline text-headline-lg-mobile lg:text-headline-md text-on-surface">
            Discover Talented Students
          </h1>
          <p className="text-body-md text-text-secondary mt-1">
            Find people who share your interests and complement your skills.
          </p>
        </div>

        <div className="flex flex-col sm:flex-row gap-3">
          <div className="relative flex-1">
            <Search className="w-5 h-5 text-text-secondary absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => {
                setSearchQuery(e.target.value);
                setPage(1);
              }}
              placeholder="Search by name, skill, college or interest..."
              className="w-full rounded border border-border bg-surface pl-11 pr-4 py-3 text-body-md text-on-surface placeholder:text-text-secondary focus:border-primary focus:ring-2 focus:ring-primary-container focus:outline-none shadow-sm"
            />
          </div>
          <select
            value={sortBy}
            onChange={(e) => setSortBy(e.target.value as 'compatibility' | 'relevance' | 'recent')}
            className="rounded border border-border bg-surface px-4 py-3 text-body-md text-on-surface focus:border-primary focus:outline-none shadow-sm"
          >
            <option value="compatibility">Sort by: Compatibility</option>
            <option value="relevance">Sort by: Alphabetical</option>
            <option value="recent">Sort by: Popular</option>
          </select>
        </div>
      </section>

      {/* Filter Sidebar + 3-Column Student Grid */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-gutter-lg items-start">
        {/* Filter Sidebar */}
        <aside className="lg:col-span-3 bg-surface rounded-md border border-border p-gutter-lg flex flex-col gap-gutter-md">
          <div className="flex items-center justify-between pb-3 border-b border-border">
            <h2 className="font-title text-title-md text-on-surface">Filters</h2>
            <button
              type="button"
              onClick={resetFilters}
              className="text-label-md text-primary hover:underline"
            >
              Reset
            </button>
          </div>

          <div className="flex flex-col gap-2">
            <p className="text-label-md text-on-surface">Technical Skills</p>
            <div className="flex flex-wrap gap-1.5">
              {QUICK_SKILLS.map((skill) => {
                const active = selectedSkills.includes(skill);
                return (
                  <button
                    key={skill}
                    type="button"
                    onClick={() => toggleSkill(skill)}
                    className={`px-2.5 py-1 rounded-full text-label-md transition-colors ${
                      active
                        ? 'bg-primary-container text-on-primary-container border border-primary'
                        : 'bg-surface-subtle text-on-surface-subtle hover:bg-primary-container/60'
                    }`}
                  >
                    {skill}
                  </button>
                );
              })}
            </div>
          </div>

          <label className="flex flex-col gap-1.5">
            <span className="text-label-md text-on-surface">College</span>
            <select
              value={collegeFilter}
              onChange={(e) => {
                setCollegeFilter(e.target.value);
                setPage(1);
              }}
              className="rounded border border-border bg-surface px-3 py-2 text-body-sm"
            >
              <option value="All">All Colleges</option>
              {uniqueColleges.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
          </label>

          <label className="flex flex-col gap-1.5">
            <span className="text-label-md text-on-surface">Branch / Department</span>
            <select
              value={branchFilter}
              onChange={(e) => {
                setBranchFilter(e.target.value);
                setPage(1);
              }}
              className="rounded border border-border bg-surface px-3 py-2 text-body-sm"
            >
              <option value="All">All Branches</option>
              {uniqueBranches.map((b) => (
                <option key={b} value={b}>
                  {b}
                </option>
              ))}
            </select>
          </label>

          <label className="flex flex-col gap-1.5">
            <span className="text-label-md text-on-surface">Academic Year</span>
            <select
              value={yearFilter}
              onChange={(e) => {
                setYearFilter(e.target.value);
                setPage(1);
              }}
              className="rounded border border-border bg-surface px-3 py-2 text-body-sm"
            >
              <option value="All">All Years</option>
              <option value="1st Year">1st Year</option>
              <option value="2nd Year">2nd Year</option>
              <option value="3rd Year">3rd Year</option>
              <option value="4th Year">4th Year</option>
              <option value="Postgraduate">Postgraduate</option>
            </select>
          </label>

          <label className="flex flex-col gap-1.5">
            <span className="text-label-md text-on-surface">Experience Level</span>
            <select
              value={levelFilter}
              onChange={(e) => {
                setLevelFilter(e.target.value);
                setPage(1);
              }}
              className="rounded border border-border bg-surface px-3 py-2 text-body-sm"
            >
              <option value="All">Any Level</option>
              <option value="Beginner">Beginner</option>
              <option value="Intermediate">Intermediate</option>
              <option value="Advanced">Advanced</option>
            </select>
          </label>

          <label className="flex flex-col gap-1.5">
            <span className="text-label-md text-on-surface">Preferred Role</span>
            <select
              value={roleFilter}
              onChange={(e) => {
                setRoleFilter(e.target.value);
                setPage(1);
              }}
              className="rounded border border-border bg-surface px-3 py-2 text-body-sm"
            >
              <option value="All">Any Role</option>
              {PREFERRED_ROLES.map((r) => (
                <option key={r} value={r}>
                  {r}
                </option>
              ))}
            </select>
          </label>

          <label className="flex items-center gap-2 text-body-sm text-on-surface cursor-pointer pt-1">
            <input
              type="checkbox"
              checked={availableOnly}
              onChange={(e) => {
                setAvailableOnly(e.target.checked);
                setPage(1);
              }}
              className="rounded border-border text-primary"
            />
            <span>Available for projects only</span>
          </label>
        </aside>

        {/* 3-Column Student Cards */}
        <div className="lg:col-span-9 flex flex-col gap-gutter-lg">
          {loading ? (
            <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-gutter-md">
              {[1, 2, 3, 4, 5, 6].map((i) => (
                <div
                  key={i}
                  className="h-60 rounded-md border border-border bg-surface animate-pulse"
                />
              ))}
            </div>
          ) : error ? (
            <div className="bg-danger-container text-on-danger-container rounded-md p-gutter-lg border border-danger/20">
              {error}
            </div>
          ) : paginated.length === 0 ? (
            <div className="bg-surface rounded-md border border-border p-12 text-center flex flex-col items-center gap-3">
              <div className="w-12 h-12 rounded-full bg-surface-subtle text-text-secondary flex items-center justify-center">
                <UserSearch className="w-6 h-6" />
              </div>
              <h2 className="font-title text-title-lg text-on-surface">No matching students found</h2>
              <p className="text-body-md text-text-secondary max-w-md">
                Try adjusting your filters or clearing your search query to see more campus builders.
              </p>
              <button
                type="button"
                onClick={resetFilters}
                className="px-gutter-lg py-2 rounded bg-primary text-on-primary hover:bg-primary-hover text-label-lg"
              >
                Reset Filters
              </button>
            </div>
          ) : (
            <>
              <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-gutter-md items-stretch">
                {paginated.map((student) => {
                  const githubLink = student.githubUsername
                    ? `https://github.com/${encodeURIComponent(student.githubUsername)}`
                    : null;
                  const linkedinLink = sanitizeExternalUrl(student.linkedinUrl);

                  return (
                    <article
                      key={student.uid}
                      className="bg-surface rounded-md border border-border p-gutter-lg shadow-sm flex flex-col justify-between gap-gutter-md h-full"
                    >
                      <div className="flex flex-col gap-3">
                        <div className="flex items-start justify-between gap-2">
                          <div className="flex items-center gap-3 min-w-0">
                            <Avatar src={student.photoURL} name={student.fullName} size="lg" />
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
                                {student.college || 'Campus'} • {student.branch || student.academicYear}
                              </p>
                            </div>
                          </div>
                          <span
                            className={`px-2 py-0.5 rounded-full text-label-md shrink-0 ${
                              student.availability === 'Available'
                                ? 'bg-success-container text-on-success-container'
                                : student.availability === 'In a Team'
                                  ? 'bg-warning-container text-on-warning-container'
                                  : 'bg-surface-subtle text-on-surface-subtle'
                            }`}
                          >
                            {student.availability}
                          </span>
                        </div>
                        <p className="text-body-sm text-text-secondary line-clamp-2">
                          {student.bio ||
                            `${student.preferredRole} focusing on ${(student.interests || []).slice(0, 2).join(' & ') || 'student projects'}.`}
                        </p>
                        <div className="flex flex-wrap gap-1.5">
                          {(student.skills || []).slice(0, 4).map((skill) => (
                            <span
                              key={skill}
                              className="px-2 py-0.5 rounded-full bg-surface-subtle text-on-surface-subtle text-label-md"
                            >
                              {skill}
                            </span>
                          ))}
                        </div>
                        <div className="flex items-center justify-between text-body-sm text-text-secondary pt-1">
                          <span>Level: {student.experienceLevel}</span>
                          <div className="flex items-center gap-2">
                            {githubLink && (
                              <a
                                href={githubLink}
                                target="_blank"
                                rel="noopener noreferrer"
                                aria-label="GitHub"
                                className="hover:text-on-surface"
                              >
                                <Github className="w-4 h-4" />
                              </a>
                            )}
                            {linkedinLink && (
                              <a
                                href={linkedinLink}
                                target="_blank"
                                rel="noopener noreferrer"
                                aria-label="LinkedIn"
                                className="hover:text-on-surface"
                              >
                                <Linkedin className="w-4 h-4" />
                              </a>
                            )}
                          </div>
                        </div>
                      </div>
                      <footer className="pt-3 border-t border-border flex items-center gap-2">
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
                          Invite to Team
                        </button>
                      </footer>
                    </article>
                  );
                })}
              </div>

              {/* Pagination */}
              <div className="flex flex-wrap items-center justify-between gap-3 bg-surface rounded-md border border-border px-gutter-lg py-3">
                <span className="text-body-sm text-text-secondary tabular-nums">
                  Showing {(currentPage - 1) * PAGE_SIZE + 1}–
                  {Math.min(currentPage * PAGE_SIZE, filteredStudents.length)} of{' '}
                  {filteredStudents.length} students
                </span>
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    disabled={currentPage <= 1}
                    onClick={() => setPage((p) => Math.max(1, p - 1))}
                    className="px-3 py-1.5 rounded border border-border text-label-md text-text-secondary hover:bg-surface-subtle disabled:opacity-40"
                  >
                    Prev
                  </button>
                  {Array.from({ length: totalPages }, (_, i) => i + 1).map((pNum) => (
                    <button
                      key={pNum}
                      type="button"
                      onClick={() => setPage(pNum)}
                      className={`px-3 py-1.5 rounded text-label-md ${
                        pNum === currentPage
                          ? 'bg-primary text-on-primary'
                          : 'border border-border text-on-surface hover:bg-surface-subtle'
                      }`}
                    >
                      {pNum}
                    </button>
                  ))}
                  <button
                    type="button"
                    disabled={currentPage >= totalPages}
                    onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                    className="px-3 py-1.5 rounded border border-border text-label-md text-on-surface hover:bg-surface-subtle disabled:opacity-40"
                  >
                    Next
                  </button>
                </div>
              </div>
            </>
          )}
        </div>
      </section>

      <InviteModal
        student={inviteTarget}
        onClose={() => setInviteTarget(null)}
        onInvited={refreshBadges}
      />
    </AppLayout>
  );
}
