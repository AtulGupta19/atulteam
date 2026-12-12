import type { MatchWeights, Project, StudentProfile, AIRecommendationResult } from '../types';

export const DEFAULT_MATCH_WEIGHTS: MatchWeights = {
  requiredSkills: 40,
  complementarySkills: 25,
  interests: 15,
  availability: 10,
  experience: 10,
};

const normalize = (s: string) => s.trim().toLowerCase();

const EXP_RANK: Record<string, number> = {
  Beginner: 1,
  Intermediate: 2,
  Advanced: 3,
};

export interface DeterministicCandidateScore {
  studentId: string;
  studentName: string;
  college: string;
  academicYear: string;
  avatar: string;
  availability: StudentProfile['availability'];
  experienceLevel: StudentProfile['experienceLevel'];
  compatibilityScore: number;
  matchedSkills: string[];
  complementarySkills: string[];
  missingSkillsCovered: string[];
  unmatchedRequiredSkills: string[];
  suggestedRole: string;
  fallbackExplanation: string;
  isDemo?: boolean;
}

export function computeSkillGap(requiredSkills: string[], existingTeamSkills: string[]) {
  const teamSet = new Set(existingTeamSkills.map(normalize));
  const covered: string[] = [];
  const missing: string[] = [];

  for (const skill of requiredSkills) {
    if (teamSet.has(normalize(skill))) {
      covered.push(skill);
    } else {
      missing.push(skill);
    }
  }
  return { covered, missing };
}

function inferSuggestedRole(
  candidate: StudentProfile,
  openRoles: Project['openRoles'] | undefined,
  matchedSkills: string[]
): string {
  const openList = (openRoles || []).filter((r) => r.status === 'Open');
  if (openList.length > 0) {
    const candSkillsLower = new Set((candidate.skills || []).map(normalize));
    const prefLower = normalize(candidate.preferredRole || '');

    let bestRole = openList[0].title;
    let bestScore = -1;

    for (const role of openList) {
      let score = 0;
      const roleTokens = role.skills
        .split(/[,/&]+/)
        .map(normalize)
        .filter(Boolean);
      for (const tok of roleTokens) {
        if (candSkillsLower.has(tok)) score += 3;
        else if (Array.from(candSkillsLower).some((cs) => cs.includes(tok) || tok.includes(cs))) {
          score += 1.5;
        }
      }
      const titleLower = normalize(role.title);
      if (prefLower && (titleLower.includes(prefLower) || prefLower.includes(titleLower))) {
        score += 4;
      }
      if (score > bestScore) {
        bestScore = score;
        bestRole = role.title;
      }
    }
    if (bestScore > 0) return bestRole;
  }

  if (candidate.preferredRole?.trim()) return candidate.preferredRole.trim();
  if (matchedSkills.length > 0) return `${matchedSkills[0]} Specialist`;
  return 'Core Contributor';
}

export function calculateDeterministicMatches(
  project: Pick<Project, 'title' | 'category' | 'requiredSkills' | 'experienceLevel' | 'memberIds'> & {
    openRoles?: Project['openRoles'];
  },
  existingTeamSkills: string[],
  candidates: StudentProfile[],
  weights: MatchWeights = DEFAULT_MATCH_WEIGHTS
): DeterministicCandidateScore[] {
  const totalWeight =
    weights.requiredSkills +
    weights.complementarySkills +
    weights.interests +
    weights.availability +
    weights.experience || 100;

  const reqNorm = project.requiredSkills.map(normalize);
  const teamNorm = new Set(existingTeamSkills.map(normalize));
  const missingSkills = project.requiredSkills.filter((s) => !teamNorm.has(normalize(s)));
  const missingNorm = missingSkills.map(normalize);
  const projectCategoryNorm = normalize(project.category);

  const memberSet = new Set(project.memberIds || []);

  return candidates
    .filter((c) => !memberSet.has(c.uid))
    .map((candidate) => {
      const candSkills = candidate.skills || [];
      const candSkillMap = new Map(candSkills.map((s) => [normalize(s), s]));
      const candInterests = (candidate.interests || []).map(normalize);

      // 1. Required skill match
      const matchedSkills: string[] = [];
      const unmatchedRequiredSkills: string[] = [];
      for (let i = 0; i < reqNorm.length; i++) {
        const hit = candSkillMap.get(reqNorm[i]);
        if (hit) matchedSkills.push(hit);
        else unmatchedRequiredSkills.push(project.requiredSkills[i]);
      }
      const reqRatio = reqNorm.length > 0 ? matchedSkills.length / reqNorm.length : 0.5;

      // 2. Complementary skills (covers missing project skills OR brings skills not currently on team)
      const missingSkillsCovered: string[] = [];
      for (let i = 0; i < missingNorm.length; i++) {
        const hit = candSkillMap.get(missingNorm[i]);
        if (hit) missingSkillsCovered.push(hit);
      }

      const complementarySkills = candSkills.filter((s) => !teamNorm.has(normalize(s))).slice(0, 4);
      const compRatio =
        missingNorm.length > 0
          ? Math.min(1, missingSkillsCovered.length / missingNorm.length)
          : complementarySkills.length > 0
            ? 0.75
            : 0.3;

      // 3. Interest compatibility
      const interestMatch = candInterests.some(
        (int) =>
          int.includes(projectCategoryNorm) ||
          projectCategoryNorm.includes(int) ||
          (projectCategoryNorm.includes('ai') && int.includes('artificial intelligence'))
      );
      const interestRatio = interestMatch ? 1 : candInterests.length > 0 ? 0.45 : 0.3;

      // 4. Availability
      const availRatio =
        candidate.availability === 'Available'
          ? 1
          : candidate.availability === 'In a Team'
            ? 0.45
            : 0.15;

      // 5. Experience compatibility
      const projExp = EXP_RANK[project.experienceLevel] ?? 2;
      const candExp = EXP_RANK[candidate.experienceLevel] ?? 2;
      const expDiff = Math.abs(projExp - candExp);
      const expRatio = candExp >= projExp ? 1 : expDiff === 1 ? 0.7 : 0.4;

      const rawScore =
        (reqRatio * weights.requiredSkills +
          compRatio * weights.complementarySkills +
          interestRatio * weights.interests +
          availRatio * weights.availability +
          expRatio * weights.experience) /
        totalWeight;

      const compatibilityScore = Math.max(25, Math.min(99, Math.round(rawScore * 100)));
      const suggestedRole = inferSuggestedRole(candidate, project.openRoles, matchedSkills);

      const fallbackExplanation =
        missingSkillsCovered.length > 0
          ? `${candidate.fullName.split(' ')[0]} directly fills your team's ${missingSkillsCovered.join(' & ')} gap and fits the ${suggestedRole} role.`
          : matchedSkills.length > 0
            ? `${candidate.fullName.split(' ')[0]} aligns with your ${matchedSkills.join(', ')} stack and adds ${complementarySkills.slice(0, 2).join(', ') || candidate.preferredRole} depth.`
            : `${candidate.fullName.split(' ')[0]} brings complementary ${complementarySkills.slice(0, 2).join(', ') || 'cross-functional'} skills as ${suggestedRole} for ${project.title}.`;

      return {
        studentId: candidate.uid,
        studentName: candidate.fullName,
        college: candidate.college,
        academicYear: candidate.academicYear,
        avatar: candidate.photoURL,
        availability: candidate.availability,
        experienceLevel: candidate.experienceLevel,
        compatibilityScore,
        matchedSkills: matchedSkills.slice(0, 4),
        complementarySkills: (missingSkillsCovered.length > 0 ? missingSkillsCovered : complementarySkills).slice(0, 4),
        missingSkillsCovered,
        unmatchedRequiredSkills: unmatchedRequiredSkills.slice(0, 4),
        suggestedRole,
        fallbackExplanation,
        isDemo: Boolean(candidate.isDemo),
      };
    })
    .sort((a, b) => b.compatibilityScore - a.compatibilityScore);
}

export function toFallbackRecommendations(
  scored: DeterministicCandidateScore[]
): AIRecommendationResult[] {
  return scored.map((item) => ({
    studentId: item.studentId,
    studentName: item.studentName,
    college: item.college,
    academicYear: item.academicYear,
    avatar: item.avatar,
    availability: item.availability,
    experienceLevel: item.experienceLevel,
    compatibilityScore: item.compatibilityScore,
    matchedSkills: item.matchedSkills,
    complementarySkills: item.complementarySkills,
    missingSkillsCovered: item.missingSkillsCovered,
    unmatchedRequiredSkills: item.unmatchedRequiredSkills,
    suggestedRole: item.suggestedRole,
    explanation: item.fallbackExplanation,
    isDemo: item.isDemo,
  }));
}
