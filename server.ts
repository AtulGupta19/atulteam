import 'dotenv/config';
import express, { type Request, type Response, type NextFunction } from 'express';
import path from 'path';
import { fileURLToPath } from 'url';
import { GoogleGenAI, Type, ThinkingLevel } from '@google/genai';
import { initializeApp, getApps, getApp } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';
import { z } from 'zod';
import {
  calculateDeterministicMatches,
  computeSkillGap,
  DEFAULT_MATCH_WEIGHTS,
} from './src/utils/matching.ts';
import type { StudentProfile } from './src/types/index.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// Target the user's Firebase project for server-side ID token verification (no IAM required)
const firebaseProjectId = process.env.FIREBASE_PROJECT_ID || 'team-finder-40b40';

if (firebaseProjectId) {
  if (!getApps().length) {
    initializeApp({ projectId: firebaseProjectId });
  } else {
    getApp();
  }
}

const aiClient = process.env.GEMINI_API_KEY
  ? new GoogleGenAI({
      apiKey: process.env.GEMINI_API_KEY,
      httpOptions: {
        headers: {
          'User-Agent': 'aistudio-build',
        },
      },
    })
  : null;

interface AuthenticatedRequest extends Request {
  uid?: string;
}

async function requireFirebaseAuth(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): Promise<void> {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    res.status(401).json({ error: 'Authentication required. Missing Bearer token.' });
    return;
  }
  const token = authHeader.slice('Bearer '.length).trim();
  if (!token || !firebaseProjectId) {
    res.status(401).json({ error: 'Invalid authentication token.' });
    return;
  }
  try {
    const decoded = await getAuth().verifyIdToken(token);
    req.uid = decoded.uid;
    next();
  } catch (err) {
    console.warn('Firebase token verification failed:', err instanceof Error ? err.message : err);
    res.status(401).json({ error: 'Invalid or expired authentication token.' });
  }
}

const recommendationRequestSchema = z.object({
  project: z.object({
    projectId: z.string().min(1).max(128),
    title: z.string().min(1).max(140),
    description: z.string().max(2000),
    category: z.string().max(80),
    requiredSkills: z.array(z.string().max(60)).max(20),
    openRoles: z
      .array(
        z.object({
          title: z.string().max(80),
          skills: z.string().max(200),
          status: z.enum(['Open', 'Filled']),
        })
      )
      .max(10)
      .optional(),
    experienceLevel: z.enum(['Beginner', 'Intermediate', 'Advanced']),
    memberIds: z.array(z.string().max(128)).max(20),
  }),
  existingTeamSkills: z.array(z.string().max(60)).max(40),
  candidates: z
    .array(
      z.object({
        uid: z.string().min(1).max(128),
        fullName: z.string().min(1).max(100),
        photoURL: z.string().max(1000).optional().default(''),
        college: z.string().max(120).optional().default(''),
        branch: z.string().max(120).optional().default(''),
        academicYear: z.enum(['1st Year', '2nd Year', '3rd Year', '4th Year', 'Postgraduate']).optional().default('3rd Year'),
        location: z.string().max(120).optional().default(''),
        bio: z.string().max(600).optional().default(''),
        skills: z.array(z.string().max(60)).max(25).optional().default([]),
        interests: z.array(z.string().max(60)).max(15).optional().default([]),
        experienceLevel: z.enum(['Beginner', 'Intermediate', 'Advanced']).optional().default('Intermediate'),
        preferredRole: z.string().max(80).optional().default(''),
        collaborationType: z.string().max(80).optional().default(''),
        availability: z.enum(['Available', 'In a Team', 'Busy']).optional().default('Available'),
        githubUsername: z.string().max(60).optional().default(''),
        linkedinUrl: z.string().max(300).optional().default(''),
        portfolioUrl: z.string().max(300).optional().default(''),
        achievements: z.array(z.string().max(200)).max(10).optional().default([]),
        onboardingCompleted: z.boolean().optional().default(true),
        profileViews: z.number().optional().default(0),
        isDemo: z.boolean().optional().default(false),
      })
    )
    .max(40),
  weights: z
    .object({
      requiredSkills: z.number().min(0).max(100),
      complementarySkills: z.number().min(0).max(100),
      interests: z.number().min(0).max(100),
      availability: z.number().min(0).max(100),
      experience: z.number().min(0).max(100),
    })
    .optional(),
});

// Simple in-memory cache for GitHub public API to respect rate limits
const githubCache = new Map<string, { expiresAt: number; payload: unknown }>();
const GITHUB_CACHE_TTL_MS = 5 * 60 * 1000;

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '1mb' }));

  // Health Check
  app.get('/api/health', (_req, res) => {
    res.json({
      status: 'ok',
      timestamp: new Date().toISOString(),
      aiConfigured: Boolean(aiClient),
      firebaseConfigured: Boolean(firebaseProjectId),
    });
  });

  // Public GitHub Profile Proxy (strict username validation, no SSRF)
  app.get('/api/github/:username', async (req, res) => {
    const rawUsername = String(req.params.username || '').trim();
    if (!/^[a-zA-Z0-9](?:[a-zA-Z0-9-]{0,37}[a-zA-Z0-9])?$/.test(rawUsername)) {
      res.status(400).json({ error: 'Invalid GitHub username format.' });
      return;
    }

    const cacheKey = rawUsername.toLowerCase();
    const cached = githubCache.get(cacheKey);
    if (cached && cached.expiresAt > Date.now()) {
      res.json(cached.payload);
      return;
    }

    try {
      const headers: Record<string, string> = {
        Accept: 'application/vnd.github+json',
        'User-Agent': 'TeamFinder-Student-Platform',
      };

      const [userResp, reposResp] = await Promise.all([
        fetch(`https://api.github.com/users/${encodeURIComponent(rawUsername)}`, { headers }),
        fetch(
          `https://api.github.com/users/${encodeURIComponent(rawUsername)}/repos?sort=updated&per_page=6`,
          { headers }
        ),
      ]);

      if (userResp.status === 404) {
        res.status(404).json({ error: `GitHub user "${rawUsername}" was not found.` });
        return;
      }
      if (userResp.status === 403 || reposResp.status === 403) {
        res.status(429).json({
          error: 'GitHub public API rate limit reached. Please try again in a few minutes.',
        });
        return;
      }
      if (!userResp.ok) {
        res.status(502).json({ error: 'Unable to fetch public GitHub profile right now.' });
        return;
      }

      const userJson = (await userResp.json()) as {
        login: string;
        name: string | null;
        avatar_url: string;
        html_url: string;
        bio: string | null;
        public_repos: number;
        followers: number;
      };
      const reposJson = reposResp.ok
        ? ((await reposResp.json()) as Array<{
            id: number;
            name: string;
            description: string | null;
            html_url: string;
            language: string | null;
            stargazers_count: number;
            updated_at: string;
          }>)
        : [];

      const payload = {
        username: userJson.login,
        name: userJson.name,
        avatarUrl: userJson.avatar_url,
        htmlUrl: userJson.html_url,
        bio: userJson.bio,
        publicRepos: userJson.public_repos,
        followers: userJson.followers,
        repos: Array.isArray(reposJson)
          ? reposJson.map((r) => ({
              id: r.id,
              name: r.name,
              description: r.description,
              htmlUrl: r.html_url,
              language: r.language,
              stargazersCount: r.stargazers_count,
              updatedAt: r.updated_at,
            }))
          : [],
      };

      githubCache.set(cacheKey, {
        expiresAt: Date.now() + GITHUB_CACHE_TTL_MS,
        payload,
      });

      res.json(payload);
    } catch (err) {
      console.error('GitHub proxy error:', err);
      res.status(502).json({ error: 'Network error while contacting GitHub API.' });
    }
  });

  // Protected Gemini AI Teammate Recommendation Endpoint
  app.post('/api/ai/recommendations', requireFirebaseAuth, async (req: AuthenticatedRequest, res) => {
    const parsed = recommendationRequestSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid recommendation request payload.', details: parsed.error.flatten() });
      return;
    }

    const { project, existingTeamSkills, candidates, weights } = parsed.data;
    const activeWeights = weights || DEFAULT_MATCH_WEIGHTS;
    const skillGap = computeSkillGap(project.requiredSkills, existingTeamSkills);

    // Deterministic backend scoring strictly from verified database records
    const scored = calculateDeterministicMatches(
      project,
      existingTeamSkills,
      candidates as StudentProfile[],
      activeWeights
    );

    const topScored = scored.slice(0, 9);

    if (topScored.length === 0) {
      res.json({
        aiStatus: 'deterministic_fallback',
        skillGap,
        recommendations: [],
      });
      return;
    }

    if (!aiClient) {
      res.json({
        aiStatus: 'deterministic_fallback',
        notice: 'Gemini API key is not configured on the server; displaying deterministic skill-gap rankings.',
        skillGap,
        recommendations: topScored.map((c) => ({
          ...c,
          explanation: c.fallbackExplanation,
        })),
      });
      return;
    }

    try {
      const candidateContext = topScored.map((c) => ({
        studentId: c.studentId,
        studentName: c.studentName,
        college: c.college,
        experienceLevel: c.experienceLevel,
        availability: c.availability,
        compatibilityScore: c.compatibilityScore,
        matchedSkills: c.matchedSkills,
        missingSkillsCovered: c.missingSkillsCovered,
        complementarySkills: c.complementarySkills,
      }));

      const prompt = [
        `You are an AI teammate advisor for a student collaboration platform.`,
        `Project: "${project.title}" (${project.category}).`,
        `Project description: ${project.description}`,
        `Required skills: ${project.requiredSkills.join(', ')}.`,
        `Existing team skills: ${existingTeamSkills.join(', ') || 'None specified'}.`,
        `Missing skills needed: ${skillGap.missing.join(', ') || 'None'}.`,
        `Candidates with pre-calculated deterministic compatibility scores (DO NOT change scores or invent any skills/facts):`,
        JSON.stringify(candidateContext),
        `For each candidate, write one crisp, specific 1-sentence explanation (max 24 words) explaining why their actual listed skills complement the project team.`,
      ].join('\n');

      const response = await aiClient.models.generateContent({
        model: 'gemini-4-hydrogen',
        contents: prompt,
        config: {
          thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.ARRAY,
            items: {
              type: Type.OBJECT,
              properties: {
                studentId: { type: Type.STRING },
                explanation: { type: Type.STRING },
              },
              required: ['studentId', 'explanation'],
            },
          },
        },
      });

      const rawText = (response.text ?? '[]').trim();
      const parsedExplanations = JSON.parse(rawText) as Array<{
        studentId: string;
        explanation: string;
      }>;
      const explanationMap = new Map<string, string>();
      if (Array.isArray(parsedExplanations)) {
        for (const item of parsedExplanations) {
          if (item?.studentId && typeof item.explanation === 'string' && item.explanation.trim()) {
            explanationMap.set(item.studentId, item.explanation.trim().slice(0, 260));
          }
        }
      }

      res.json({
        aiStatus: 'gemini',
        skillGap,
        recommendations: topScored.map((c) => ({
          studentId: c.studentId,
          studentName: c.studentName,
          college: c.college,
          academicYear: c.academicYear,
          avatar: c.avatar,
          availability: c.availability,
          experienceLevel: c.experienceLevel,
          compatibilityScore: c.compatibilityScore,
          matchedSkills: c.matchedSkills,
          complementarySkills: c.complementarySkills,
          missingSkillsCovered: c.missingSkillsCovered,
          unmatchedRequiredSkills: c.unmatchedRequiredSkills,
          suggestedRole: c.suggestedRole,
          explanation: explanationMap.get(c.studentId) || c.fallbackExplanation,
          isDemo: c.isDemo,
        })),
      });
    } catch (err) {
      console.error('Gemini recommendation error:', err);
      res.json({
        aiStatus: 'deterministic_fallback',
        notice: 'Gemini explanation service is temporarily unavailable; displaying deterministic compatibility rankings.',
        skillGap,
        recommendations: topScored.map((c) => ({
          studentId: c.studentId,
          studentName: c.studentName,
          college: c.college,
          academicYear: c.academicYear,
          avatar: c.avatar,
          availability: c.availability,
          experienceLevel: c.experienceLevel,
          compatibilityScore: c.compatibilityScore,
          matchedSkills: c.matchedSkills,
          complementarySkills: c.complementarySkills,
          missingSkillsCovered: c.missingSkillsCovered,
          unmatchedRequiredSkills: c.unmatchedRequiredSkills,
          suggestedRole: c.suggestedRole,
          explanation: c.fallbackExplanation,
          isDemo: c.isDemo,
        })),
      });
    }
  });

  // Vite dev middleware or static dist serving
  const isProd = process.env.NODE_ENV === 'production';
  if (!isProd) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  const PORT = 3000;
  app.listen(PORT, '0.0.0.0', () => {
    console.log(`TeamFinder server running on http://0.0.0.0:${PORT}`);
  });
}

startServer();
