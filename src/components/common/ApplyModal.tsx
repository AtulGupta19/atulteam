import React, { useEffect, useState } from 'react';
import { X, Send } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import { submitApplication } from '../../services/applicationService';
import type { Project } from '../../types';

interface ApplyModalProps {
  project: Project | null;
  onClose: () => void;
  onApplied?: () => void;
}

export function ApplyModal({ project, onClose, onApplied }: ApplyModalProps) {
  const { profile } = useAuth();
  const { showToast } = useToast();
  const openRoles = (project?.openRoles || []).filter((r) => r.status === 'Open');
  const [desiredRole, setDesiredRole] = useState(
    openRoles[0]?.title || profile?.preferredRole || 'Developer'
  );
  const [message, setMessage] = useState('');
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (!project) return;
    const availableRoles = (project.openRoles || []).filter((r) => r.status === 'Open');
    setDesiredRole(availableRoles[0]?.title || profile?.preferredRole || 'Developer');
    setMessage('');
  }, [project, profile]);

  if (!project || !profile) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      await submitApplication({
        applicant: profile,
        project,
        desiredRole,
        message,
      });
      showToast(`Application submitted to ${project.title}.`, 'success');
      onApplied?.();
      onClose();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to submit application.', 'error');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      className="fixed inset-0 z-50 bg-on-surface/50 flex items-center justify-center p-gutter-md"
    >
      <div className="bg-surface rounded-md border border-border shadow-lg max-w-lg w-full p-gutter-lg flex flex-col gap-gutter-md">
        <div className="flex items-start justify-between pb-3 border-b border-border">
          <div>
            <h2 className="font-title text-title-lg text-on-surface">Apply to {project.title}</h2>
            <p className="text-body-sm text-text-secondary">
              Led by {project.ownerName} • {project.openPositionsCount} open{' '}
              {project.openPositionsCount === 1 ? 'position' : 'positions'}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close application modal"
            className="p-1.5 rounded text-text-secondary hover:bg-surface-subtle"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="flex flex-col gap-gutter-md">
          <label className="flex flex-col gap-1.5">
            <span className="text-label-md text-on-surface">Desired Role</span>
            {openRoles.length > 0 ? (
              <select
                value={desiredRole}
                onChange={(e) => setDesiredRole(e.target.value)}
                className="rounded border border-border bg-surface px-3.5 py-2.5 text-body-md text-on-surface focus:border-primary focus:outline-none"
              >
                {openRoles.map((r) => (
                  <option key={r.title} value={r.title}>
                    {r.title}
                  </option>
                ))}
                <option value={profile.preferredRole || 'Contributor'}>
                  Other ({profile.preferredRole || 'Contributor'})
                </option>
              </select>
            ) : (
              <input
                type="text"
                value={desiredRole}
                onChange={(e) => setDesiredRole(e.target.value)}
                required
                maxLength={80}
                placeholder="e.g. Frontend Developer"
                className="rounded border border-border bg-surface px-3.5 py-2.5 text-body-md text-on-surface focus:border-primary focus:outline-none"
              />
            )}
          </label>

          <label className="flex flex-col gap-1.5">
            <span className="text-label-md text-on-surface">Introduction (Optional)</span>
            <textarea
              rows={4}
              value={message}
              onChange={(e) => setMessage(e.target.value)}
              maxLength={600}
              placeholder="Tell the project lead about your relevant projects, skills, and availability..."
              className="rounded border border-border bg-surface px-3.5 py-2.5 text-body-md text-on-surface focus:border-primary focus:outline-none"
            />
          </label>

          <div className="flex items-center justify-end gap-2.5 pt-2 border-t border-border">
            <button
              type="button"
              onClick={onClose}
              className="px-gutter-md py-2 rounded border border-border text-label-lg text-on-surface hover:bg-surface-subtle"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="inline-flex items-center gap-2 px-gutter-lg py-2 rounded bg-primary text-on-primary hover:bg-primary-hover text-label-lg shadow-sm disabled:opacity-60"
            >
              <Send className="w-4 h-4" />
              <span>{submitting ? 'Submitting...' : 'Submit Application'}</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
