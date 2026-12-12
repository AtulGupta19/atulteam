import type { Timestamp } from 'firebase/firestore';

export type AcademicYear = '1st Year' | '2nd Year' | '3rd Year' | '4th Year' | 'Postgraduate';
export type ExperienceLevel = 'Beginner' | 'Intermediate' | 'Advanced';
export type AvailabilityStatus = 'Available' | 'In a Team' | 'Busy';

export interface PortfolioProject {
  title: string;
  description: string;
  skills: string[];
  repoUrl: string;
}

export interface StudentProfile {
  uid: string;
  fullName: string;
  photoURL: string;
  college: string;
  branch: string;
  academicYear: AcademicYear;
  location: string;
  bio: string;
  skills: string[];
  interests: string[];
  experienceLevel: ExperienceLevel;
  preferredRole: string;
  collaborationType: string;
  availability: AvailabilityStatus;
  githubUsername: string;
  linkedinUrl: string;
  portfolioUrl: string;
  achievements: string[];
  portfolioProjects?: PortfolioProject[];
  onboardingCompleted: boolean;
  profileViews: number;
  profileCompletion?: number;
  isDemo?: boolean;
  demoGithubRepos?: GitHubRepo[];
  createdAt?: Timestamp | string | null;
  updatedAt?: Timestamp | string | null;
}

export interface UserPrivateAccount {
  uid: string;
  email: string;
  emailNotifications: boolean;
  inviteNotifications: boolean;
  messageNotifications: boolean;
  updatedAt?: Timestamp | string | null;
}

export type ProjectStatus = 'Draft' | 'Published' | 'Completed' | 'Closed';
export type ProjectVisibility = 'Public' | 'CollegeOnly';

export interface ProjectRole {
  title: string;
  skills: string;
  status: 'Open' | 'Filled';
}

export interface ProjectTimelineItem {
  phase: string;
  status: 'Done' | 'In Progress' | 'Upcoming';
}

export interface Project {
  projectId: string;
  ownerId: string;
  ownerName: string;
  ownerAvatar: string;
  ownerCollege: string;
  title: string;
  description: string;
  objectives: string;
  expectedOutcome: string;
  category: string;
  coverImage: string;
  requiredSkills: string[];
  openRoles: ProjectRole[];
  experienceLevel: ExperienceLevel;
  duration: string;
  projectType: string;
  maxTeamSize: number;
  currentMemberCount: number;
  openPositionsCount: number;
  deadline: string;
  status: ProjectStatus;
  visibility: ProjectVisibility;
  memberIds: string[];
  timeline?: ProjectTimelineItem[];
  isDemo?: boolean;
  createdAt?: Timestamp | string | null;
  updatedAt?: Timestamp | string | null;
}

export interface TeamMember {
  uid: string;
  name: string;
  avatar: string;
  role: string;
  skills: string[];
  joinedAt: string;
}

export interface Team {
  teamId: string;
  projectId: string;
  projectName: string;
  projectCover: string;
  projectDescription: string;
  ownerId: string;
  ownerName: string;
  memberIds: string[];
  members: TeamMember[];
  progress: number;
  milestonesTotal: number;
  completedTasks: number;
  pendingTasks: number;
  status: 'Active' | 'Completed';
  isDemo?: boolean;
  createdAt?: Timestamp | string | null;
  updatedAt?: Timestamp | string | null;
}

export type InvitationStatus = 'Pending' | 'Accepted' | 'Rejected' | 'Cancelled';

export interface Invitation {
  invitationId: string;
  senderId: string;
  senderName: string;
  senderAvatar: string;
  receiverId: string;
  receiverName: string;
  receiverAvatar: string;
  projectId: string;
  projectName: string;
  projectDescription: string;
  proposedRole: string;
  message: string;
  status: InvitationStatus;
  isDemo?: boolean;
  createdAt?: Timestamp | string | null;
  updatedAt?: Timestamp | string | null;
}

export type ApplicationStatus = 'Pending' | 'Accepted' | 'Rejected' | 'Withdrawn';

export interface Application {
  applicationId: string;
  applicantId: string;
  applicantName: string;
  applicantAvatar: string;
  applicantSkills: string[];
  projectId: string;
  projectName: string;
  ownerId: string;
  desiredRole: string;
  message: string;
  status: ApplicationStatus;
  isDemo?: boolean;
  createdAt?: Timestamp | string | null;
  updatedAt?: Timestamp | string | null;
}

export interface ParticipantMeta {
  uid: string;
  name: string;
  avatar: string;
}

export interface Conversation {
  conversationId: string;
  participantIds: string[];
  participantMeta: ParticipantMeta[];
  conversationType: 'direct' | 'project';
  projectId?: string;
  title: string;
  lastMessage: string;
  lastMessageAt?: Timestamp | string | null;
  unreadCount?: number;
  isDemo?: boolean;
  createdAt?: Timestamp | string | null;
  updatedAt?: Timestamp | string | null;
}

export interface ChatMessage {
  messageId: string;
  conversationId: string;
  senderId: string;
  senderName: string;
  senderAvatar: string;
  text: string;
  readBy: string[];
  isDemo?: boolean;
  createdAt?: Timestamp | string | null;
}

export type NotificationType =
  | 'invitation'
  | 'invitation_accepted'
  | 'invitation_rejected'
  | 'application'
  | 'application_accepted'
  | 'application_rejected'
  | 'message'
  | 'project_update';

export interface AppNotification {
  notificationId: string;
  userId: string;
  actorId: string;
  title: string;
  message: string;
  type: NotificationType;
  relatedId: string;
  isRead: boolean;
  isDemo?: boolean;
  createdAt?: Timestamp | string | null;
}

export interface MatchWeights {
  requiredSkills: number;
  complementarySkills: number;
  interests: number;
  availability: number;
  experience: number;
}

export interface AIRecommendationResult {
  studentId: string;
  studentName: string;
  college: string;
  academicYear: string;
  avatar: string;
  availability: AvailabilityStatus;
  experienceLevel: ExperienceLevel;
  compatibilityScore: number;
  matchedSkills: string[];
  complementarySkills: string[];
  missingSkillsCovered: string[];
  unmatchedRequiredSkills?: string[];
  suggestedRole?: string;
  explanation: string;
  isDemo?: boolean;
}

export interface GitHubRepo {
  id: number;
  name: string;
  description: string | null;
  htmlUrl: string;
  language: string | null;
  stargazersCount: number;
  updatedAt: string;
}

export interface GitHubProfileData {
  username: string;
  name: string | null;
  avatarUrl: string;
  htmlUrl: string;
  bio: string | null;
  publicRepos: number;
  followers: number;
  repos: GitHubRepo[];
}
