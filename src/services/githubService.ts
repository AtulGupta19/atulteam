import type { GitHubProfileData } from '../types';

export async function fetchGitHubProfile(username: string): Promise<GitHubProfileData> {
  const clean = username.trim().replace(/^@/, '');
  if (!clean) {
    throw new Error('GitHub username is empty.');
  }
  const res = await fetch(`/api/github/${encodeURIComponent(clean)}`);
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data.error || 'Could not load GitHub profile.');
  }
  return data as GitHubProfileData;
}
