import type { Timestamp } from 'firebase/firestore';

export type SystemRoleSlug =
  | 'super_admin'
  | 'admin'
  | 'president'
  | 'vice_president'
  | 'secretary'
  | 'treasurer'
  | 'communication_manager'
  | 'artistic_manager'
  | 'commission_leader'
  | 'member'
  | 'visitor';

// Allows both built-in system roles and dynamically created custom role slugs
export type UserRole = SystemRoleSlug | (string & {});

export type MemberStatus = 'active' | 'pending' | 'inactive' | 'rejected' | 'suspended';

export type AppView =
  | 'dashboard'
  | 'community'
  | 'activities'
  | 'communications'
  | 'profile'
  | 'members'
  | 'artists'
  | 'departments'
  | 'projects'
  | 'music'
  | 'gallery'
  | 'finances'
  | 'tasks'
  | 'partners'
  | 'documents'
  | 'messages'
  | 'ai'
  | 'about'
  | 'support'
  | 'admin';

export const DEPARTMENTS = [
  'Music',
  'Slam & Poetry',
  'Theatre',
  'Dance',
  'Visual Arts',
  'Digital Content',
  'Communication',
  'Administration',
] as const;

export const DISCIPLINES = [
  'Slam',
  'Poetry',
  'Theatre',
  'Music',
  'Dance',
  'Drawing',
  'Painting',
  'Photography',
  'Video production',
  'Performing arts',
] as const;

export type PermissionAction =
  | 'create'
  | 'read'
  | 'update'
  | 'delete'
  | 'approve'
  | 'publish'
  | 'export'
  | 'manage';

export type PermissionScope = 'own' | 'assigned' | 'commission' | 'all' | 'public';

export interface PermissionDef {
  slug: string;
  name: string;
  module: string;
  action: PermissionAction;
  scope: PermissionScope;
  description: string;
}

export interface RoleDefinition {
  id?: string;
  name: string;
  slug: string;
  description: string;
  permissions: string[];
  isSystemRole: boolean;
  isActive: boolean;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface UserRoleAssignment {
  uid: string;
  roleSlugs: string[];
  assignedBy: string;
  assignedAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface AccountStatusHistoryItem {
  id: string;
  targetUid: string;
  targetName: string;
  actorUid: string;
  actorName: string;
  changeType: 'status_change' | 'role_change' | 'permission_change';
  previousValue: string;
  newValue: string;
  reason: string;
  createdAt?: Timestamp;
}

export interface MemberPublic {
  id?: string;
  uid: string;
  displayName: string;
  username?: string;
  memberCode: string;
  role: UserRole;
  roleSlugs?: string[];
  status: MemberStatus;
  department: string;
  discipline: string;
  bio: string;
  photoUrl: string;
  coverPhotoUrl?: string;
  achievements?: string[];
  privacyProfile?: 'public' | 'members';
  followersCount?: number;
  isArtist: boolean;
  isFeatured: boolean;
  joinedDate: string;
  lastLoginAt?: Timestamp;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface MemberPrivate {
  uid: string;
  email: string;
  phone: string;
  address: string;
  updatedAt?: Timestamp;
}

export interface MembershipRequest {
  id: string;
  applicantUid: string;
  fullName: string;
  department: string;
  discipline: string;
  motivation: string;
  status: 'pending' | 'approved' | 'rejected';
  reviewNote: string;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export type PostCategory =
  | 'Slam'
  | 'Poetry'
  | 'Theatre'
  | 'Music'
  | 'Dance'
  | 'Visual Arts'
  | 'Community'
  | 'News'
  | 'Events'
  | 'Announcement'
  | 'Opportunities'
  | 'Official'
  | 'Partnership'
  | 'Creation';

export type PostVisibility = 'public' | 'members' | 'private' | 'department';

export type PostType =
  | 'post'
  | 'photo'
  | 'video'
  | 'audio'
  | 'document'
  | 'event'
  | 'announcement'
  | 'opportunity'
  | 'partnership'
  | 'creation';

export interface PostItem {
  id: string;
  authorUid: string;
  authorName: string;
  authorDiscipline: string;
  authorPhotoUrl: string;
  content: string;
  category: PostCategory;
  visibility: PostVisibility;
  imageUrl: string;
  mediaUrls?: string[];
  videoUrl?: string;
  audioUrl?: string;
  documentUrl?: string;
  documentName?: string;
  mentions?: string[];
  targetDepartment?: string;
  postType?: PostType;
  isOfficial?: boolean;
  approvalStatus?: 'approved' | 'pending' | 'rejected';
  hashtags: string[];
  likesCount: number;
  commentsCount: number;
  sharesCount: number;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface CommentItem {
  id: string;
  authorUid: string;
  authorName: string;
  text: string;
  parentCommentId: string;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface ContentReportItem {
  id: string;
  targetType: 'post' | 'comment';
  postId: string;
  commentId?: string;
  reporterUid: string;
  reporterName: string;
  reason: string;
  details: string;
  targetSnippet: string;
  status: 'open' | 'reviewed' | 'dismissed' | 'action_taken';
  reviewedBy?: string;
  resolutionNote?: string;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface FollowItem {
  id: string;
  followerUid: string;
  followingUid: string;
  createdAt?: Timestamp;
}

export interface EventItem {
  id: string;
  title: string;
  type: 'event' | 'festival' | 'meeting' | 'rehearsal' | 'workshop';
  description: string;
  location: string;
  date: string;
  time: string;
  coverUrl: string;
  organizerName: string;
  budgetFbu: number;
  attendeesCount: number;
  status: 'upcoming' | 'ongoing' | 'completed' | 'cancelled';
  visibility: 'public' | 'members';
  createdBy: string;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface AttendanceRecord {
  id: string;
  userUid: string;
  memberName: string;
  status: 'registered' | 'present' | 'excused' | 'absent';
  method: 'rsvp' | 'qr' | 'manual';
  note: string;
  updatedAt?: Timestamp;
}

export interface ProjectItem {
  id: string;
  title: string;
  category: 'project' | 'music';
  department: string;
  description: string;
  leaderName: string;
  artistName: string;
  budgetFbu: number;
  progress: number;
  deadline: string;
  status: 'planning' | 'in_progress' | 'recording' | 'mixing' | 'review' | 'completed';
  coverUrl: string;
  createdBy: string;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface AnnouncementItem {
  id: string;
  title: string;
  kind: 'announcement' | 'presidential' | 'urgent' | 'meeting' | 'warning' | 'news';
  priority: 'normal' | 'high' | 'urgent';
  body: string;
  coverUrl: string;
  authorUid: string;
  authorName: string;
  audience: 'public' | 'members';
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface FinanceTx {
  id: string;
  type: 'income' | 'expense' | 'donation' | 'contribution';
  amountFbu: number;
  category: string;
  description: string;
  counterparty: string;
  date: string;
  recordedBy: string;
  createdAt?: Timestamp;
}

export interface PartnerItem {
  id: string;
  name: string;
  tier: 'Strategic' | 'Cultural' | 'Sponsor' | 'Community';
  focus: string;
  status: 'active' | 'pending' | 'inactive';
  createdBy: string;
  createdAt?: Timestamp;
}

export interface DocumentItem {
  id: string;
  title: string;
  category: 'Governance' | 'Reports' | 'Contracts' | 'Press' | 'Finance' | 'Artistic';
  summary: string;
  fileType: string;
  fileUrl: string;
  uploadedByName: string;
  uploadedBy: string;
  createdAt?: Timestamp;
}

export interface GalleryItem {
  id: string;
  title: string;
  album: string;
  mediaType: 'photo' | 'video';
  category: string;
  mediaUrl: string;
  caption: string;
  uploadedBy: string;
  createdAt?: Timestamp;
}

export interface TaskItem {
  id: string;
  title: string;
  department: string;
  assigneeName: string;
  assigneeUid: string;
  priority: 'low' | 'medium' | 'high';
  status: 'todo' | 'in_progress' | 'done';
  dueDate: string;
  createdBy: string;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface MessageItem {
  id: string;
  channel: string;
  senderUid: string;
  senderName: string;
  recipientUid: string;
  text: string;
  visibility: 'channel' | 'direct';
  createdAt?: Timestamp;
}

export interface OfflineDraftPost {
  localId: string;
  content: string;
  category: PostCategory;
  visibility: PostVisibility;
  imageUrl: string;
  mediaUrls?: string[];
  videoUrl?: string;
  audioUrl?: string;
  documentUrl?: string;
  documentName?: string;
  targetDepartment?: string;
  postType?: PostType;
  mentions?: string[];
  hashtags: string[];
  createdAtIso: string;
  syncState: 'pending' | 'failed';
}

export interface BrandingSettings {
  orgName: string;
  tagline: string;
  logoUrl: string;
  updatedBy: string;
  updatedAt?: Timestamp;
}

export interface NotificationItem {
  id: string;
  recipientUid: string;
  actorName: string;
  type:
    | 'like'
    | 'comment'
    | 'reply'
    | 'mention'
    | 'follow'
    | 'department'
    | 'message'
    | 'membership'
    | 'event'
    | 'announcement'
    | 'role_change'
    | 'account_status'
    | 'permissions';
  title: string;
  body: string;
  targetView: string;
  isRead: boolean;
  createdAt?: Timestamp;
}

export interface BookmarkItem {
  id: string;
  userUid: string;
  postId: string;
  createdAt?: Timestamp;
}

export interface AuditLogItem {
  id: string;
  actorUid: string;
  actorName: string;
  action: string;
  targetType: string;
  targetLabel: string;
  targetUid?: string;
  previousRole?: string;
  newRole?: string;
  reason?: string;
  createdAt?: Timestamp;
}

export interface EventReport {
  id: string;
  authorUid: string;
  authorName: string;
  summary: string;
  actualAttendance: number;
  actualExpenseFbu: number;
  highlights: string;
  createdAt?: Timestamp;
}

export type AiModeId =
  | 'organization_expert'
  | 'artistic_mentor'
  | 'english_assistant'
  | 'cultural_researcher'
  | 'event_project_assistant'
  | 'communication_manager'
  | 'member_assistant'
  | 'administrative_analyst';

export type AiAccessLevel = 'public' | 'members' | 'officers' | 'admin';

export type AiVerificationStatus = 'pending_review' | 'verified' | 'rejected' | 'indexed';

export type AiKnowledgeCategory =
  | 'Organization history'
  | 'Mission and vision'
  | 'Members and leadership'
  | 'Artistic disciplines'
  | 'Events and activities'
  | 'Training and workshops'
  | 'Projects'
  | 'Partnerships'
  | 'News and announcements'
  | 'Internal policies'
  | 'Public contact information'
  | 'Educational resources';

export interface AiModeConfig {
  id: AiModeId;
  name: string;
  shortLabel: string;
  description: string;
  accessLevel: AiAccessLevel;
  enabled: boolean;
  requiresAuth: boolean;
}

export interface AiKnowledgeDoc {
  id: string;
  title: string;
  content: string;
  category: AiKnowledgeCategory;
  source: string;
  sourceUrl: string;
  publicationDate: string;
  uploadDate: string;
  verificationStatus: AiVerificationStatus;
  language: 'en' | 'fr' | 'rn' | 'multi';
  accessLevel: AiAccessLevel;
  reviewNote: string;
  createdBy: string;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface AiKnowledgeChunk {
  id: string;
  documentId: string;
  title: string;
  category: AiKnowledgeCategory;
  source: string;
  sourceUrl: string;
  content: string;
  accessLevel: AiAccessLevel;
  language: 'en' | 'fr' | 'rn' | 'multi';
  chunkIndex: number;
  embedding?: number[];
  updatedAt?: Timestamp;
}

export interface AiSocialPost {
  id: string;
  platform: 'instagram' | 'facebook';
  postId: string;
  postUrl: string;
  title: string;
  caption: string;
  description: string;
  mediaUrl: string;
  publicationDate: string;
  indexedAt: string;
  verificationStatus: AiVerificationStatus;
  sourceAccount: string;
  tags: string[];
  engagementSummary?: string;
  isAvailable?: boolean;
  createdBy: string;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface AiSourceItem {
  id: string;
  name: string;
  type: 'website' | 'instagram' | 'facebook' | 'documents' | 'database';
  url: string;
  syncStatus: 'ready' | 'syncing' | 'api_unconfigured' | 'error' | 'manual_only';
  lastSyncAt: string;
  indexedCount: number;
  errorMessage: string;
  autoEnabled: boolean;
  updatedAt?: Timestamp;
}

export interface AiSourceSyncLog {
  id: string;
  sourceId: string;
  sourceName: string;
  status: 'success' | 'partial' | 'unconfigured' | 'error';
  itemsProcessed: number;
  message: string;
  actorUid: string;
  actorName: string;
  createdAt?: Timestamp;
}

export interface AiFeedbackItem {
  id: string;
  userUid: string;
  conversationId: string;
  modeId: AiModeId;
  rating: 'helpful' | 'not_helpful';
  comment: string;
  language: 'en' | 'fr' | 'rn';
  createdAt?: Timestamp;
}

export interface AiCitation {
  title: string;
  source: string;
  url: string;
  category?: string;
}

export interface AiSettings {
  enabled: boolean;
  model: 'gemini-helium' | 'gemini-3.5-flash-lite';
  allowPublicAccess: boolean;
  allowInternalAccess: boolean;
  disabledModes: AiModeId[];
  updatedBy: string;
  updatedAt?: Timestamp;
}

export interface AiDocumentReview {
  id: string;
  documentId: string;
  documentType: 'knowledge' | 'social_post';
  reviewerUid: string;
  reviewerName: string;
  decision: 'verified' | 'rejected' | 'indexed';
  note: string;
  createdAt?: Timestamp;
}

export interface AiUsageLogItem {
  id: string;
  userUid: string;
  roleSummary: string;
  language: 'en' | 'fr' | 'rn';
  modeId?: string;
  estimatedInputTokens?: number;
  estimatedOutputTokens?: number;
  estimatedCostUsd?: number;
  unanswered?: boolean;
  queryTopic?: string;
  createdAt?: Timestamp;
}

export interface AiConversation {
  id: string;
  ownerUid: string;
  title: string;
  language: 'en' | 'fr' | 'rn';
  modeId?: AiModeId;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface AiMessage {
  id: string;
  ownerUid: string;
  role: 'user' | 'assistant';
  content: string;
  modeId?: AiModeId;
  citations?: AiCitation[];
  socialPostIds?: string[];
  createdAt?: Timestamp;
}

export type DonationPaymentMethod = 'lumicash' | 'lightning';
export type DonationPaymentStatus = 'pending' | 'verified' | 'rejected' | 'expired' | 'failed';
export type LightningProvider = 'none' | 'blink' | 'btcpay' | 'lnbits';

export interface DonationItem {
  id: string;
  donorName: string;
  donorEmail: string;
  anonymous: boolean;
  showPublicly: boolean;
  paymentMethod: DonationPaymentMethod;
  amount: number;
  currency: 'FBU' | 'SATS';
  amountSats: number;
  amountFbu: number;
  transactionReference: string;
  paymentStatus: DonationPaymentStatus;
  paymentProvider: string;
  paymentInvoice: string;
  paymentHash?: string;
  invoiceExpiration: string;
  proofUrl?: string;
  publicMessage: string;
  statusToken?: string;
  createdByUid?: string;
  verifiedBy?: string;
  reviewNote?: string;
  createdAt?: Timestamp;
  verifiedAt?: Timestamp | null;
}

export interface DonationSettings {
  lumicashEnabled: boolean;
  lumicashNumber: string;
  lumicashMerchantCode: string;
  lumicashAccountName: string;
  lumicashInstructions: string;
  lightningEnabled: boolean;
  lightningProvider: LightningProvider;
  publicDonationMessage: string;
  supportedProjects: string[];
  updatedBy: string;
  updatedAt?: Timestamp;
}

export interface DonationReport {
  id: string;
  reportingPeriod: string;
  totalFbu: number;
  totalSats: number;
  verifiedDonationCount: number;
  summary: string;
  reportDocument: string;
  conversionNote: string;
  publicationStatus: 'draft' | 'published';
  createdBy: string;
  createdAt?: Timestamp;
}

export interface DonationPublicStats {
  totalFbu: number;
  totalSats: number;
  verifiedDonationCount: number;
  verifiedLumicashCount: number;
  verifiedLightningCount: number;
  updatedAt?: Timestamp;
}

export interface DonationPublicSupporter {
  id: string;
  displayName: string;
  paymentMethod: DonationPaymentMethod;
  amountFbu: number;
  amountSats: number;
  publicMessage: string;
  verifiedAt?: Timestamp;
}

export interface DonationErrorLog {
  id: string;
  provider: string;
  stage: string;
  message: string;
  donationId?: string;
  createdAt?: Timestamp;
}
