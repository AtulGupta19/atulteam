import { useEffect, useRef, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { ArrowLeft, Plus, Trash2, Upload, Loader2, Eye } from 'lucide-react';
import { AppLayout } from '../components/layout/AppLayout';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import {
  createProjectWithTeam,
  getProjectById,
  updateProject,
  uploadProjectCover,
} from '../services/projectService';
import { PROJECT_CATEGORIES, SKILL_CATEGORIES, STITCH_IMAGES } from '../utils/assets';
import type { ExperienceLevel, ProjectRole, ProjectStatus, ProjectVisibility } from '../types';

const ALL_COMMON_SKILLS = Object.values(SKILL_CATEGORIES).flat();

export default function CreateProjectPage() {
  const { projectId } = useParams<{ projectId?: string }>();
  const isEditing = Boolean(projectId);
  const { user, profile } = useAuth();
  const { showToast } = useToast();
  const navigate = useNavigate();
  const fileRef = useRef<HTMLInputElement | null>(null);

  const [loadingProject, setLoadingProject] = useState(isEditing);
  const [submitting, setSubmitting] = useState(false);
  const [uploadingCover, setUploadingCover] = useState(false);
  const [previewOpen, setPreviewOpen] = useState(false);

  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [objectives, setObjectives] = useState('');
  const [expectedOutcome, setExpectedOutcome] = useState('');
  const [category, setCategory] = useState('AI/ML');
  const [coverImage, setCoverImage] = useState(STITCH_IMAGES.projectCoverAi);
  const [requiredSkills, setRequiredSkills] = useState<string[]>(['React', 'Python']);
  const [customSkill, setCustomSkill] = useState('');
  const [experienceLevel, setExperienceLevel] = useState<ExperienceLevel>('Intermediate');
  const [duration, setDuration] = useState('4 Weeks (Hackathon)');
  const [projectType, setProjectType] = useState('Hackathon');
  const [maxTeamSize, setMaxTeamSize] = useState(4);
  const [deadline, setDeadline] = useState(() => {
    const future = new Date(Date.now() + 21 * 24 * 60 * 60 * 1000);
    return future.toISOString().slice(0, 10);
  });
  const [visibility, setVisibility] = useState<ProjectVisibility>('Public');
  const [openRoles, setOpenRoles] = useState<ProjectRole[]>([
    { title: 'Frontend Developer', skills: 'React, Tailwind CSS', status: 'Open' },
    { title: 'Backend Developer', skills: 'Node.js, Firebase', status: 'Open' },
  ]);
  const [newRoleTitle, setNewRoleTitle] = useState('');
  const [newRoleSkills, setNewRoleSkills] = useState('');

  useEffect(() => {
    if (!projectId) return;
    let active = true;
    setLoadingProject(true);
    getProjectById(projectId)
      .then((proj) => {
        if (!active) return;
        if (!proj) {
          showToast('Project not found.', 'error');
          navigate('/my-projects', { replace: true });
          return;
        }
        if (proj.ownerId !== user?.uid) {
          showToast('Only the project owner can edit this project.', 'error');
          navigate(`/projects/${projectId}`, { replace: true });
          return;
        }
        setTitle(proj.title);
        setDescription(proj.description);
        setObjectives(proj.objectives || '');
        setExpectedOutcome(proj.expectedOutcome || '');
        setCategory(proj.category);
        setCoverImage(proj.coverImage || STITCH_IMAGES.projectCoverAi);
        setRequiredSkills(proj.requiredSkills || []);
        setExperienceLevel(proj.experienceLevel);
        setDuration(proj.duration);
        setProjectType(proj.projectType);
        setMaxTeamSize(proj.maxTeamSize);
        setDeadline(proj.deadline);
        setVisibility(proj.visibility);
        setOpenRoles(proj.openRoles || []);
      })
      .finally(() => {
        if (active) setLoadingProject(false);
      });
    return () => {
      active = false;
    };
  }, [projectId, user?.uid, navigate, showToast]);

  const toggleSkill = (skill: string) => {
    setRequiredSkills((prev) =>
      prev.includes(skill) ? prev.filter((s) => s !== skill) : prev.length < 15 ? [...prev, skill] : prev
    );
  };

  const addCustomSkill = () => {
    const trimmed = customSkill.trim();
    if (!trimmed) return;
    if (!requiredSkills.includes(trimmed) && requiredSkills.length < 15) {
      setRequiredSkills((prev) => [...prev, trimmed]);
    }
    setCustomSkill('');
  };

  const addRole = () => {
    if (!newRoleTitle.trim() || openRoles.length >= 10) return;
    setOpenRoles((prev) => [
      ...prev,
      {
        title: newRoleTitle.trim().slice(0, 60),
        skills: newRoleSkills.trim().slice(0, 100) || requiredSkills.slice(0, 3).join(', '),
        status: 'Open',
      },
    ]);
    setNewRoleTitle('');
    setNewRoleSkills('');
  };

  const toggleRoleStatus = (index: number) => {
    setOpenRoles((prev) =>
      prev.map((r, i) =>
        i === index ? { ...r, status: r.status === 'Open' ? 'Filled' : 'Open' } : r
      )
    );
  };

  const removeRole = (index: number) => {
    setOpenRoles((prev) => prev.filter((_, i) => i !== index));
  };

  const handleCoverUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !user) return;
    setUploadingCover(true);
    try {
      const url = await uploadProjectCover(user.uid, projectId || `draft_${Date.now()}`, file);
      setCoverImage(url);
      showToast('Project cover image uploaded!', 'success');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to upload cover image.', 'error');
    } finally {
      setUploadingCover(false);
    }
  };

  const handleSave = async (targetStatus: ProjectStatus) => {
    if (!profile) {
      showToast('Please complete your profile before creating a project.', 'error');
      return;
    }
    if (title.trim().length < 3) {
      showToast('Project title must be at least 3 characters.', 'error');
      return;
    }
    if (description.trim().length < 15) {
      showToast('Please provide a clear description (at least 15 characters).', 'error');
      return;
    }
    if (requiredSkills.length === 0) {
      showToast('Select at least one required skill.', 'error');
      return;
    }

    setSubmitting(true);
    try {
      const payload = {
        title: title.trim(),
        description: description.trim(),
        objectives: objectives.trim(),
        expectedOutcome: expectedOutcome.trim(),
        category,
        coverImage,
        requiredSkills,
        openRoles,
        experienceLevel,
        duration,
        projectType,
        maxTeamSize: Math.max(2, Math.min(10, Number(maxTeamSize) || 4)),
        deadline,
        status: targetStatus,
        visibility,
      };

      if (isEditing && projectId) {
        await updateProject(projectId, payload);
        showToast(
          targetStatus === 'Draft' ? 'Draft updated!' : 'Project changes saved!',
          'success'
        );
        navigate(`/projects/${projectId}`);
      } else {
        const created = await createProjectWithTeam(profile, payload);
        showToast(
          targetStatus === 'Draft'
            ? 'Project saved as draft.'
            : 'Project published! Your team workspace and group chat are ready.',
          'success'
        );
        navigate(targetStatus === 'Draft' ? '/my-projects' : `/projects/${created.projectId}`);
      }
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to save project.', 'error');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <AppLayout
      showSearch={false}
      headerLeft={
        <Link
          to="/my-projects"
          className="inline-flex items-center gap-1.5 text-label-lg text-text-secondary hover:text-on-surface"
        >
          <ArrowLeft className="w-4 h-4" />
          <span>Back to My Projects</span>
        </Link>
      }
    >
      <div className="max-w-4xl w-full mx-auto flex flex-col gap-gutter-lg">
        <div>
          <h1 className="font-headline text-headline-lg-mobile lg:text-headline-md text-on-surface">
            {isEditing ? 'Edit Project' : 'Bring Your Idea to Life'}
          </h1>
          <p className="text-body-md text-text-secondary mt-1">
            {isEditing
              ? 'Update your project details, required skills, and open roles.'
              : 'Create your project and find the right people to build it.'}
          </p>
        </div>

        {loadingProject ? (
          <div className="h-96 rounded-md border border-border bg-surface animate-pulse" />
        ) : (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              handleSave('Published');
            }}
            className="flex flex-col gap-gutter-lg"
          >
            {/* Basic Info */}
            <section className="bg-surface rounded-md border border-border p-gutter-lg shadow-sm flex flex-col gap-gutter-md">
              <h2 className="font-title text-title-lg text-on-surface pb-2 border-b border-border">
                Basic Information
              </h2>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-gutter-md">
                <label className="flex flex-col gap-1.5 sm:col-span-2">
                  <span className="text-label-md text-on-surface">Project Name</span>
                  <input
                    type="text"
                    required
                    maxLength={120}
                    value={title}
                    onChange={(e) => setTitle(e.target.value)}
                    placeholder="e.g. CampusPulse AI"
                    className="rounded border border-border px-3.5 py-2.5 text-body-md focus:border-primary focus:outline-none"
                  />
                </label>

                <label className="flex flex-col gap-1.5 sm:col-span-2">
                  <span className="text-label-md text-on-surface">Project Description</span>
                  <textarea
                    rows={3}
                    required
                    maxLength={2000}
                    value={description}
                    onChange={(e) => setDescription(e.target.value)}
                    placeholder="Explain the problem, tech stack, and what you are building together..."
                    className="rounded border border-border px-3.5 py-2.5 text-body-md focus:border-primary focus:outline-none"
                  />
                </label>

                <label className="flex flex-col gap-1.5">
                  <span className="text-label-md text-on-surface">Project Objectives</span>
                  <textarea
                    rows={2}
                    maxLength={600}
                    value={objectives}
                    onChange={(e) => setObjectives(e.target.value)}
                    placeholder="Key milestones or hackathon deliverables..."
                    className="rounded border border-border px-3.5 py-2 text-body-sm focus:border-primary focus:outline-none"
                  />
                </label>

                <label className="flex flex-col gap-1.5">
                  <span className="text-label-md text-on-surface">Expected Outcome</span>
                  <textarea
                    rows={2}
                    maxLength={600}
                    value={expectedOutcome}
                    onChange={(e) => setExpectedOutcome(e.target.value)}
                    placeholder="Live beta, research paper, open-source repo..."
                    className="rounded border border-border px-3.5 py-2 text-body-sm focus:border-primary focus:outline-none"
                  />
                </label>

                <label className="flex flex-col gap-1.5">
                  <span className="text-label-md text-on-surface">Project Category</span>
                  <select
                    value={category}
                    onChange={(e) => setCategory(e.target.value)}
                    className="rounded border border-border px-3.5 py-2.5 text-body-md bg-surface focus:border-primary focus:outline-none"
                  >
                    {PROJECT_CATEGORIES.map((c) => (
                      <option key={c} value={c}>
                        {c}
                      </option>
                    ))}
                  </select>
                </label>

                <div className="flex flex-col gap-1.5">
                  <span className="text-label-md text-on-surface">Project Cover Image</span>
                  <input
                    ref={fileRef}
                    type="file"
                    accept="image/jpeg,image/png,image/webp"
                    onChange={handleCoverUpload}
                    className="hidden"
                  />
                  <button
                    type="button"
                    disabled={uploadingCover}
                    onClick={() => fileRef.current?.click()}
                    className="rounded border border-dashed border-border-strong bg-background px-3.5 py-2.5 text-body-sm text-text-secondary hover:border-primary flex items-center justify-between"
                  >
                    <span className="truncate flex items-center gap-2">
                      {uploadingCover ? (
                        <Loader2 className="w-4 h-4 animate-spin" />
                      ) : (
                        <Upload className="w-4 h-4" />
                      )}
                      <span>{uploadingCover ? 'Uploading...' : 'Upload cover (JPG/PNG/WebP)'}</span>
                    </span>
                    <span className="text-primary font-semibold shrink-0">Change</span>
                  </button>
                </div>
              </div>
            </section>

            {/* Required Skills */}
            <section className="bg-surface rounded-md border border-border p-gutter-lg shadow-sm flex flex-col gap-gutter-md">
              <div className="flex items-center justify-between pb-2 border-b border-border">
                <h2 className="font-title text-title-lg text-on-surface">Required Skills</h2>
                <span className="text-body-sm text-text-secondary tabular-nums">
                  {requiredSkills.length}/15 selected
                </span>
              </div>
              <div className="flex flex-wrap gap-2">
                {ALL_COMMON_SKILLS.slice(0, 22).map((skill) => {
                  const selected = requiredSkills.includes(skill);
                  return (
                    <button
                      key={skill}
                      type="button"
                      onClick={() => toggleSkill(skill)}
                      className={`px-3 py-1 rounded-full border text-label-md transition-colors ${
                        selected
                          ? 'border-primary bg-primary-container text-on-primary-container'
                          : 'border-border bg-surface text-on-surface hover:border-primary'
                      }`}
                    >
                      {skill}
                    </button>
                  );
                })}
              </div>
              <div className="flex gap-2 max-w-md pt-1">
                <input
                  type="text"
                  value={customSkill}
                  onChange={(e) => setCustomSkill(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      addCustomSkill();
                    }
                  }}
                  placeholder="Add custom skill (e.g. Solidity, ROS2)"
                  className="flex-1 rounded border border-border px-3 py-2 text-body-sm focus:border-primary focus:outline-none"
                />
                <button
                  type="button"
                  onClick={addCustomSkill}
                  className="px-3.5 py-2 rounded border border-border text-label-md text-on-surface hover:bg-surface-subtle"
                >
                  Add
                </button>
              </div>
            </section>

            {/* Requirements & Team */}
            <section className="bg-surface rounded-md border border-border p-gutter-lg shadow-sm flex flex-col gap-gutter-md">
              <h2 className="font-title text-title-lg text-on-surface pb-2 border-b border-border">
                Project Requirements &amp; Team
              </h2>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-gutter-md">
                <label className="flex flex-col gap-1.5">
                  <span className="text-label-md text-on-surface">Preferred Experience</span>
                  <select
                    value={experienceLevel}
                    onChange={(e) => setExperienceLevel(e.target.value as ExperienceLevel)}
                    className="rounded border border-border px-3 py-2 text-body-md bg-surface"
                  >
                    <option value="Beginner">Beginner</option>
                    <option value="Intermediate">Intermediate</option>
                    <option value="Advanced">Advanced</option>
                  </select>
                </label>

                <label className="flex flex-col gap-1.5">
                  <span className="text-label-md text-on-surface">Project Duration</span>
                  <select
                    value={duration}
                    onChange={(e) => setDuration(e.target.value)}
                    className="rounded border border-border px-3 py-2 text-body-md bg-surface"
                  >
                    <option value="4 Weeks (Hackathon)">4 Weeks (Hackathon)</option>
                    <option value="1 Semester">1 Semester</option>
                    <option value="Ongoing Startup">Ongoing Startup</option>
                    <option value="Research Term">Research Term</option>
                  </select>
                </label>

                <label className="flex flex-col gap-1.5">
                  <span className="text-label-md text-on-surface">Project Type</span>
                  <select
                    value={projectType}
                    onChange={(e) => setProjectType(e.target.value)}
                    className="rounded border border-border px-3 py-2 text-body-md bg-surface"
                  >
                    <option value="Hackathon">Hackathon</option>
                    <option value="Startup MVP">Startup MVP</option>
                    <option value="College Project">College Project</option>
                    <option value="Research">Research</option>
                    <option value="Competition">Competition</option>
                  </select>
                </label>

                <label className="flex flex-col gap-1.5">
                  <span className="text-label-md text-on-surface">Total Team Size</span>
                  <input
                    type="number"
                    min={2}
                    max={10}
                    disabled={isEditing}
                    value={maxTeamSize}
                    onChange={(e) => setMaxTeamSize(Number(e.target.value))}
                    className="rounded border border-border px-3 py-2 text-body-md tabular-nums disabled:bg-surface-subtle"
                  />
                </label>

                <label className="flex flex-col gap-1.5">
                  <span className="text-label-md text-on-surface">Visibility</span>
                  <select
                    value={visibility}
                    onChange={(e) => setVisibility(e.target.value as ProjectVisibility)}
                    className="rounded border border-border px-3 py-2 text-body-md bg-surface"
                  >
                    <option value="Public">Public (All Campuses)</option>
                    <option value="CollegeOnly">College Only</option>
                  </select>
                </label>

                <label className="flex flex-col gap-1.5">
                  <span className="text-label-md text-on-surface">Application Deadline</span>
                  <input
                    type="date"
                    value={deadline}
                    onChange={(e) => setDeadline(e.target.value)}
                    className="rounded border border-border px-3 py-2 text-body-md"
                  />
                </label>
              </div>
            </section>

            {/* Open Positions */}
            <section className="bg-surface rounded-md border border-border p-gutter-lg shadow-sm flex flex-col gap-gutter-md">
              <div className="flex items-center justify-between pb-2 border-b border-border">
                <h2 className="font-title text-title-lg text-on-surface">Open Positions</h2>
                <span className="text-body-sm text-text-secondary">
                  Click status badge to toggle Open / Filled
                </span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {openRoles.map((role, idx) => (
                  <div
                    key={`${role.title}-${idx}`}
                    className="p-3 rounded border border-border bg-background flex items-center justify-between gap-2"
                  >
                    <div className="min-w-0">
                      <p className="text-label-lg text-on-surface truncate">{role.title}</p>
                      <p className="text-body-sm text-text-secondary truncate">{role.skills}</p>
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        onClick={() => toggleRoleStatus(idx)}
                        className={`px-2 py-0.5 rounded-full text-label-sm ${
                          role.status === 'Open'
                            ? 'bg-success-container text-on-success-container'
                            : 'bg-surface-subtle text-on-surface-subtle'
                        }`}
                      >
                        {role.status}
                      </button>
                      <button
                        type="button"
                        onClick={() => removeRole(idx)}
                        aria-label={`Remove ${role.title}`}
                        className="p-1 text-text-secondary hover:text-danger"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-12 gap-2 pt-2">
                <input
                  type="text"
                  value={newRoleTitle}
                  onChange={(e) => setNewRoleTitle(e.target.value)}
                  placeholder="Role title (e.g. ML Engineer)"
                  className="sm:col-span-5 rounded border border-border px-3 py-2 text-body-sm focus:border-primary focus:outline-none"
                />
                <input
                  type="text"
                  value={newRoleSkills}
                  onChange={(e) => setNewRoleSkills(e.target.value)}
                  placeholder="Key skills (e.g. Python, PyTorch)"
                  className="sm:col-span-5 rounded border border-border px-3 py-2 text-body-sm focus:border-primary focus:outline-none"
                />
                <button
                  type="button"
                  onClick={addRole}
                  className="sm:col-span-2 inline-flex items-center justify-center gap-1 px-3 py-2 rounded border border-primary text-primary hover:bg-primary-container text-label-lg"
                >
                  <Plus className="w-4 h-4" />
                  <span>Add</span>
                </button>
              </div>
            </section>

            {/* Preview Drawer */}
            {previewOpen && (
              <section className="bg-surface rounded-md border-2 border-primary/40 overflow-hidden shadow-md">
                <img
                  src={coverImage}
                  alt="Project cover preview"
                  className="w-full h-40 object-cover border-b border-border"
                />
                <div className="p-gutter-lg flex flex-col gap-3">
                  <div className="flex items-center gap-2">
                    <span className="px-2.5 py-0.5 rounded-full bg-accent-container text-on-accent-container text-label-md">
                      {category}
                    </span>
                    <span className="text-body-sm text-text-secondary">Preview Mode</span>
                  </div>
                  <h3 className="font-headline text-headline-sm text-on-surface">
                    {title || 'Untitled Project'}
                  </h3>
                  <p className="text-body-md text-text-secondary">
                    {description || 'Project description will appear here.'}
                  </p>
                  <div className="flex flex-wrap gap-1.5">
                    {requiredSkills.map((sk) => (
                      <span
                        key={sk}
                        className="px-2.5 py-0.5 rounded-full bg-primary-container text-on-primary-container text-label-md"
                      >
                        {sk}
                      </span>
                    ))}
                  </div>
                </div>
              </section>
            )}

            {/* Bottom Actions */}
            <div className="flex flex-wrap items-center justify-end gap-3 pt-2">
              <button
                type="button"
                disabled={submitting}
                onClick={() => handleSave('Draft')}
                className="px-gutter-lg py-2.5 rounded border border-border bg-surface text-label-lg text-on-surface hover:bg-surface-subtle disabled:opacity-50"
              >
                Save as Draft
              </button>
              <button
                type="button"
                onClick={() => setPreviewOpen((p) => !p)}
                className="inline-flex items-center gap-1.5 px-gutter-lg py-2.5 rounded border border-border bg-surface text-label-lg text-primary hover:bg-primary-container"
              >
                <Eye className="w-4 h-4" />
                <span>{previewOpen ? 'Hide Preview' : 'Preview Project'}</span>
              </button>
              <button
                type="submit"
                disabled={submitting}
                className="inline-flex items-center gap-2 px-gutter-lg py-2.5 rounded bg-primary text-on-primary hover:bg-primary-hover text-label-lg shadow-sm disabled:opacity-60"
              >
                {submitting && <Loader2 className="w-4 h-4 animate-spin" />}
                <span>
                  {submitting
                    ? 'Saving...'
                    : isEditing
                      ? 'Save & Publish'
                      : 'Publish Project'}
                </span>
              </button>
            </div>
          </form>
        )}
      </div>
    </AppLayout>
  );
}
