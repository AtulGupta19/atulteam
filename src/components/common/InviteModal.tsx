import React, { useEffect, useState } from 'react';
import { X, Send } from 'lucide-react';
import { Link } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import { listMyProjects } from '../../services/projectService';
import { sendInvitation } from '../../services/invitationService';
import { PREFERRED_ROLES } from '../../utils/assets';
import { Avatar } from './Avatar';
import type { Project, StudentProfile } from '../../types';

interface InviteModalProps {
  student: StudentProfile | null;
  defaultProjectId?: string;
  onClose: () => void;
  onInvited?: () => void;
}

export function InviteModal({ student, defaultProjectId, onClose, onInvited }: InviteModalProps) {
  const { profile } = useAuth();
  const { showToast } = useToast();
  const [myProjects, setMyProjects] = useState<Project[]>([]);
  const [loadingProjects, setLoadingProjects] = useState(true);
  const [selectedProjectId, setSelectedProjectId] = useState(defaultProjectId || '');
  const [proposedRole, setProposedRole] = useState(student?.preferredRole || PREFERRED_ROLES[0]);
  const [message, setMessage] = useState('');
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (!student || !profile) return;
    setLoadingProjects(true);
    setProposedRole(student.preferredRole || PREFERRED_ROLES[0]);
    setMessage(
      `Hi ${student.fullName.split(' ')[0]}, your skills would be a great fit for our team!`
    );
    listMyProjects(profile.uid)
      .then((projs) => {
        const eligible = projs.filter(
          (p) =>
            p.status === 'Published' &&
            p.openPositionsCount > 0 &&
            !p.memberIds.includes(student.uid)
        );
        setMyProjects(eligible);
        if (defaultProjectId && eligible.some((p) => p.projectId === defaultProjectId)) {
          setSelectedProjectId(defaultProjectId);
        } else if (eligible.length > 0) {
          setSelectedProjectId(eligible[0].projectId);
        } else {
          setSelectedProjectId('');
        }
      })
      .catch(() => setMyProjects([]))
      .finally(() => setLoadingProjects(false));
  }, [student, profile, defaultProjectId]);

  if (!student || !profile) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const project = myProjects.find((p) => p.projectId === selectedProjectId);
    if (!project) {
      showToast('Please select an eligible open project.', 'error');
      return;
    }
    setSubmitting(true);
    try {
      await sendInvitation({
        sender: profile,
        receiver: student,
        project,
        proposedRole,
        message,
      });
      showToast(`Invitation sent to ${student.fullName} for ${project.title}.`, 'success');
      onInvited?.();
      onClose();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to send invitation.', 'error');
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
        <div className="flex items-center justify-between pb-3 border-b border-border">
          <div className="flex items-center gap-3">
            <Avatar src={student.photoURL} name={student.fullName} size="md" />
            <div>
              <h2 className="font-title text-title-lg text-on-surface">Invite {student.fullName}</h2>
              <p className="text-body-sm text-text-secondary">
                {student.college} • {student.academicYear}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close invite modal"
            className="p-1.5 rounded text-text-secondary hover:bg-surface-subtle"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {loadingProjects ? (
          <div className="py-8 text-center text-body-md text-text-secondary">
            Loading your open projects...
          </div>
        ) : myProjects.length === 0 ? (
          <div className="py-6 text-center flex flex-col items-center gap-3">
            <p className="text-body-md text-text-secondary">
              You don&apos;t have any published projects with open positions available for{' '}
              {student.fullName}.
            </p>
            <Link
              to="/projects/create"
              onClick={onClose}
              className="px-gutter-lg py-2 rounded bg-primary text-on-primary hover:bg-primary-hover text-label-lg"
            >
              Create New Project
            </Link>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="flex flex-col gap-gutter-md">
            <label className="flex flex-col gap-1.5">
              <span className="text-label-md text-on-surface">Select Project</span>
              <select
                value={selectedProjectId}
                onChange={(e) => setSelectedProjectId(e.target.value)}
                required
                className="rounded border border-border bg-surface px-3.5 py-2.5 text-body-md text-on-surface focus:border-primary focus:outline-none"
              >
                {myProjects.map((p) => (
                  <option key={p.projectId} value={p.projectId}>
                    {p.title} ({p.openPositionsCount} open)
                  </option>
                ))}
              </select>
            </label>

            <label className="flex flex-col gap-1.5">
              <span className="text-label-md text-on-surface">Proposed Role</span>
              <input
                type="text"
                value={proposedRole}
                onChange={(e) => setProposedRole(e.target.value)}
                required
                maxLength={80}
                placeholder="e.g. Machine Learning Engineer"
                className="rounded border border-border bg-surface px-3.5 py-2.5 text-body-md text-on-surface focus:border-primary focus:outline-none"
              />
            </label>

            <label className="flex flex-col gap-1.5">
              <span className="text-label-md text-on-surface">Invitation Message</span>
              <textarea
                rows={3}
                value={message}
                onChange={(e) => setMessage(e.target.value)}
                maxLength={600}
                placeholder="Share why you'd love to collaborate..."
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
                <span>{submitting ? 'Sending...' : 'Send Invitation'}</span>
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
}
