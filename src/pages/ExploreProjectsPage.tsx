import { useEffect, useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { Search, Plus, Compass } from 'lucide-react';
import { AppLayout } from '../components/layout/AppLayout';
import { Avatar } from '../components/common/Avatar';
import { ApplyModal } from '../components/common/ApplyModal';
import { useAuth } from '../context/AuthContext';
import { listPublishedProjects } from '../services/projectService';
import { subscribeDemoStore } from '../services/demoDataStore';
import { PROJECT_CATEGORIES, formatShortDate } from '../utils/assets';
import type { Project } from '../types';

const PROJECT_SKILL_FILTERS = [
  'Python',
  'React',
  'Node.js',
  'Machine Learning',
  'UI/UX',
  'IoT',
  'Flutter',
  'Firebase',
  'Arduino',
  'Robotics',
  'Java',
];

export default function ExploreProjectsPage() {
  const { user } = useAuth();
  const [searchParams] = useSearchParams();

  const [projects, setProjects] = useState<Project[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState(searchParams.get('q') || '');
  const [selectedCategory, setSelectedCategory] = useState('All');
  const [selectedSkills, setSelectedSkills] = useState<string[]>([]);
  const [onlyOpen, setOnlyOpen] = useState(false);
  const [applyTarget, setApplyTarget] = useState<Project | null>(null);

  useEffect(() => {
    let active = true;
    const load = () => {
      setLoading(true);
      listPublishedProjects(80)
        .then((list) => {
          if (active) setProjects(list);
        })
        .catch((err) => {
          if (active) setError(err instanceof Error ? err.message : 'Unable to load projects.');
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
  }, []);

  const toggleSkillFilter = (skill: string) => {
    setSelectedSkills((prev) =>
      prev.includes(skill) ? prev.filter((s) => s !== skill) : [...prev, skill]
    );
  };

  const filteredProjects = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return projects.filter((proj) => {
      if (selectedCategory !== 'All' && proj.category !== selectedCategory) return false;
      if (onlyOpen && proj.openPositionsCount <= 0) return false;
      if (selectedSkills.length > 0) {
        const lowerReq = (proj.requiredSkills || []).map((s) => s.toLowerCase());
        const matchesSkill = selectedSkills.some((sel) => lowerReq.includes(sel.toLowerCase()));
        if (!matchesSkill) return false;
      }
      if (q) {
        const hay = [
          proj.title,
          proj.description,
          proj.category,
          proj.ownerName,
          ...(proj.requiredSkills || []),
        ]
          .join(' ')
          .toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [projects, searchQuery, selectedCategory, selectedSkills, onlyOpen]);

  return (
    <AppLayout
      onGlobalSearch={(q) => setSearchQuery(q)}
      headerRight={
        <Link
          to="/projects/create"
          className="hidden sm:inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded bg-primary text-on-primary text-label-lg hover:bg-primary-hover"
        >
          <Plus className="w-4 h-4" />
          <span>New Project</span>
        </Link>
      }
    >
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="font-headline text-headline-lg-mobile lg:text-headline-md text-on-surface">
            Discover Exciting Projects
          </h1>
          <p className="text-body-md text-text-secondary mt-1">
            Find interesting ideas and join teams that match your interests.
          </p>
        </div>
        <label className="inline-flex items-center gap-2 text-body-sm text-on-surface cursor-pointer self-start sm:self-auto">
          <input
            type="checkbox"
            checked={onlyOpen}
            onChange={(e) => setOnlyOpen(e.target.checked)}
            className="rounded border-border text-primary"
          />
          <span>Open positions only</span>
        </label>
      </div>

      {/* Search + Category Chips */}
      <div className="flex flex-col gap-3">
        <div className="relative">
          <Search className="w-5 h-5 text-text-secondary absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="search"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search projects by name, category or required skills..."
            className="w-full rounded border border-border bg-surface pl-11 pr-4 py-3 text-body-md shadow-sm focus:border-primary focus:ring-2 focus:ring-primary-container focus:outline-none"
          />
        </div>
        <div className="flex flex-wrap gap-2">
          {['All', ...PROJECT_CATEGORIES].map((cat) => {
            const active = selectedCategory === cat;
            return (
              <button
                key={cat}
                type="button"
                onClick={() => setSelectedCategory(cat)}
                className={`px-3.5 py-1.5 rounded-full text-label-md transition-colors ${
                  active
                    ? 'bg-primary text-on-primary'
                    : 'bg-surface border border-border text-on-surface hover:border-primary'
                }`}
              >
                {cat}
              </button>
            );
          })}
        </div>
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="text-label-sm text-text-secondary mr-1">Required Skills:</span>
          {PROJECT_SKILL_FILTERS.map((skill) => {
            const active = selectedSkills.includes(skill);
            return (
              <button
                key={skill}
                type="button"
                onClick={() => toggleSkillFilter(skill)}
                className={`px-2.5 py-1 rounded-full text-label-sm transition-colors ${
                  active
                    ? 'bg-primary-container text-on-primary-container border border-primary'
                    : 'bg-surface-subtle text-on-surface-subtle hover:bg-primary-container/60'
                }`}
              >
                {skill}
              </button>
            );
          })}
          {selectedSkills.length > 0 && (
            <button
              type="button"
              onClick={() => setSelectedSkills([])}
              className="text-label-sm text-primary hover:underline ml-1"
            >
              Clear skills
            </button>
          )}
        </div>
      </div>

      {/* Project Cards Grid */}
      {loading ? (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-gutter-lg">
          {[1, 2, 3, 4, 5, 6].map((i) => (
            <div key={i} className="h-64 rounded-md border border-border bg-surface animate-pulse" />
          ))}
        </div>
      ) : error ? (
        <div className="bg-danger-container text-on-danger-container rounded-md p-gutter-lg border border-danger/20">
          {error}
        </div>
      ) : filteredProjects.length === 0 ? (
        <div className="bg-surface rounded-md border border-border p-12 text-center flex flex-col items-center gap-3">
          <div className="w-12 h-12 rounded-full bg-surface-subtle text-text-secondary flex items-center justify-center">
            <Compass className="w-6 h-6" />
          </div>
          <h2 className="font-title text-title-lg text-on-surface">No projects match your filter</h2>
          <p className="text-body-md text-text-secondary max-w-md">
            Try clearing your filters or launch your own project to recruit teammates.
          </p>
          <div className="flex items-center gap-3 mt-1">
            <button
              type="button"
              onClick={() => {
                setSearchQuery('');
                setSelectedCategory('All');
                setSelectedSkills([]);
                setOnlyOpen(false);
              }}
              className="px-gutter-md py-2 rounded border border-border text-label-lg text-on-surface hover:bg-surface-subtle"
            >
              Clear Filters
            </button>
            <Link
              to="/projects/create"
              className="px-gutter-lg py-2 rounded bg-primary text-on-primary hover:bg-primary-hover text-label-lg"
            >
              Create Project
            </Link>
          </div>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-gutter-lg items-stretch">
          {filteredProjects.map((proj) => {
            const isMember = proj.memberIds.includes(user?.uid || '');
            const isFull = proj.openPositionsCount <= 0;
            return (
              <article
                key={proj.projectId}
                className="bg-surface rounded-md border border-border p-gutter-lg shadow-sm flex flex-col justify-between gap-gutter-md h-full"
              >
                <div className="flex flex-col gap-3">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-1.5">
                      <span className="px-2.5 py-0.5 rounded-full bg-accent-container text-on-accent-container text-label-md">
                        {proj.category}
                      </span>
                      {proj.isDemo && (
                        <span className="px-2 py-0.5 rounded bg-surface-subtle text-text-secondary text-[11px] font-medium">
                          Demo
                        </span>
                      )}
                    </div>
                    <span className="text-body-sm text-text-secondary tabular-nums">
                      Due {formatShortDate(proj.deadline)}
                    </span>
                  </div>
                  <h2 className="font-title text-title-lg text-on-surface">{proj.title}</h2>
                  <p className="text-body-md text-text-secondary line-clamp-3">
                    {proj.description}
                  </p>
                  <div className="flex flex-wrap gap-1.5">
                    {(proj.requiredSkills || []).slice(0, 4).map((skill) => (
                      <span
                        key={skill}
                        className="px-2.5 py-0.5 rounded-full bg-surface-subtle text-on-surface-subtle text-label-md"
                      >
                        {skill}
                      </span>
                    ))}
                  </div>
                  <div className="flex items-center justify-between pt-2 text-body-sm text-text-secondary gap-2">
                    <div className="flex items-center gap-2 min-w-0">
                      <Avatar src={proj.ownerAvatar} name={proj.ownerName} size="xs" />
                      <span className="truncate">{proj.ownerName}</span>
                    </div>
                    <span className="tabular-nums shrink-0">
                      {proj.currentMemberCount}/{proj.maxTeamSize} members • {proj.openPositionsCount}{' '}
                      open
                    </span>
                  </div>
                </div>
                <footer className="pt-3 border-t border-border flex items-center gap-2">
                  <Link
                    to={`/projects/${proj.projectId}`}
                    className="flex-1 text-center py-2 rounded border border-border text-label-lg text-on-surface hover:bg-surface-subtle"
                  >
                    View Details
                  </Link>
                  {isMember ? (
                    <Link
                      to="/my-teams"
                      className="flex-1 text-center py-2 rounded bg-primary-container text-on-primary-container text-label-lg"
                    >
                      In Team
                    </Link>
                  ) : (
                    <button
                      type="button"
                      disabled={isFull}
                      onClick={() => setApplyTarget(proj)}
                      className="flex-1 py-2 rounded bg-primary text-on-primary hover:bg-primary-hover text-label-lg disabled:opacity-50"
                    >
                      {isFull ? 'Team Full' : 'Apply to Join'}
                    </button>
                  )}
                </footer>
              </article>
            );
          })}
        </div>
      )}

      <ApplyModal project={applyTarget} onClose={() => setApplyTarget(null)} />
    </AppLayout>
  );
}
