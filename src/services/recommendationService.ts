import { auth } from '../config/firebase';
import type { AIRecommendationResult, MatchWeights, Project, StudentProfile } from '../types';
import { calculateDeterministicMatches, computeSkillGap, DEFAULT_MATCH_WEIGHTS, toFallbackRecommendations } from '../utils/matching';

export interface RecommendationResponse {
  aiStatus: 'gemini' | 'deterministic_fallback';
  notice?: string;
  skillGap: { covered: string[]; missing: string[] };
  recommendations: AIRecommendationResult[];
}

export async function fetchAIRecommendations(params: {
  project: Project;
  existingTeamSkills: string[];
  candidates: StudentProfile[];
  weights?: MatchWeights;
}): Promise<RecommendationResponse> {
  const { project, existingTeamSkills, candidates, weights = DEFAULT_MATCH_WEIGHTS } = params;

  const user = auth.currentUser;
  if (!user) {
    throw new Error('You must be signed in to request AI recommendations.');
  }

  try {
    const idToken = await user.getIdToken();
    const res = await fetch('/api/ai/recommendations', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${idToken}`,
      },
      body: JSON.stringify({
        project: {
          projectId: project.projectId,
          title: project.title,
          description: project.description,
          category: project.category,
          requiredSkills: project.requiredSkills,
          openRoles: project.openRoles,
          experienceLevel: project.experienceLevel,
          memberIds: project.memberIds,
        },
        existingTeamSkills,
        candidates,
        weights,
      }),
    });

    if (!res.ok) {
      const errBody = await res.json().catch(() => ({}));
      throw new Error(errBody.error || `Recommendation API failed (${res.status})`);
    }

    return (await res.json()) as RecommendationResponse;
  } catch (err) {
    // Graceful client fallback to deterministic scoring if backend network is unreachable
    const scored = calculateDeterministicMatches(project, existingTeamSkills, candidates, weights);
    return {
      aiStatus: 'deterministic_fallback',
      notice:
        err instanceof Error
          ? `${err.message} Showing deterministic skill-gap rankings.`
          : 'Showing deterministic skill-gap rankings.',
      skillGap: computeSkillGap(project.requiredSkills, existingTeamSkills),
      recommendations: toFallbackRecommendations(scored.slice(0, 9)),
    };
  }
}
