import type { PermissionDef, RoleDefinition } from './types';

export const PERMISSION_CATALOG: PermissionDef[] = [
  // Users & Membership
  { slug: 'users.read', name: 'View Users', module: 'Users', action: 'read', scope: 'all', description: 'View user accounts, statuses, and membership directory.' },
  { slug: 'users.create', name: 'Create Users', module: 'Users', action: 'create', scope: 'all', description: 'Create or invite member accounts.' },
  { slug: 'users.update', name: 'Update Users', module: 'Users', action: 'update', scope: 'all', description: 'Edit member profile details and departments.' },
  { slug: 'users.delete', name: 'Delete Users', module: 'Users', action: 'delete', scope: 'all', description: 'Remove member records.' },
  { slug: 'users.approve', name: 'Approve Memberships', module: 'Users', action: 'approve', scope: 'all', description: 'Approve or reject membership applications.' },
  { slug: 'users.manage_status', name: 'Activate / Suspend Accounts', module: 'Users', action: 'manage', scope: 'all', description: 'Activate or suspend user accounts.' },
  { slug: 'users.manage_roles', name: 'Assign User Roles', module: 'Users', action: 'manage', scope: 'all', description: 'Change user roles and multi-role assignments.' },

  // Roles & Permissions
  { slug: 'roles.read', name: 'View Roles', module: 'Roles', action: 'read', scope: 'all', description: 'Inspect system and custom role definitions.' },
  { slug: 'roles.manage', name: 'Manage Roles & Matrix', module: 'Roles', action: 'manage', scope: 'all', description: 'Create, edit, delete custom roles and modify permission matrix.' },

  // Posts & Community
  { slug: 'posts.read_public', name: 'Read Public Posts', module: 'Posts', action: 'read', scope: 'public', description: 'View public community publications.' },
  { slug: 'posts.read_private', name: 'Read Internal Posts', module: 'Posts', action: 'read', scope: 'all', description: 'View member-only publications.' },
  { slug: 'posts.create', name: 'Create Posts', module: 'Posts', action: 'create', scope: 'own', description: 'Publish new posts in the community feed.' },
  { slug: 'posts.update_own', name: 'Edit Own Posts', module: 'Posts', action: 'update', scope: 'own', description: 'Edit publications authored by the user.' },
  { slug: 'posts.update_any', name: 'Edit Any Post', module: 'Posts', action: 'update', scope: 'all', description: 'Edit any community publication.' },
  { slug: 'posts.delete_own', name: 'Delete Own Posts', module: 'Posts', action: 'delete', scope: 'own', description: 'Delete publications authored by the user.' },
  { slug: 'posts.delete_any', name: 'Delete Any Post', module: 'Posts', action: 'delete', scope: 'all', description: 'Delete any community publication.' },
  { slug: 'posts.publish', name: 'Publish Publicly', module: 'Posts', action: 'publish', scope: 'public', description: 'Publish content visible to all visitors.' },
  { slug: 'posts.moderate', name: 'Moderate Posts', module: 'Posts', action: 'manage', scope: 'all', description: 'Review and moderate community content.' },

  // Comments
  { slug: 'comments.create', name: 'Post Comments', module: 'Comments', action: 'create', scope: 'own', description: 'Comment on community posts.' },
  { slug: 'comments.update_own', name: 'Edit Own Comments', module: 'Comments', action: 'update', scope: 'own', description: 'Edit comments written by the user.' },
  { slug: 'comments.delete_own', name: 'Delete Own Comments', module: 'Comments', action: 'delete', scope: 'own', description: 'Delete comments written by the user.' },
  { slug: 'comments.moderate', name: 'Moderate Comments', module: 'Comments', action: 'manage', scope: 'all', description: 'Remove or moderate any comment.' },

  // Activities & Events
  { slug: 'activities.read', name: 'Read Activities', module: 'Activities', action: 'read', scope: 'public', description: 'View public events, workshops, and meetings.' },
  { slug: 'activities.create', name: 'Create Activities', module: 'Activities', action: 'create', scope: 'all', description: 'Schedule new events, rehearsals, and meetings.' },
  { slug: 'activities.update', name: 'Update Activities', module: 'Activities', action: 'update', scope: 'all', description: 'Edit event details and schedules.' },
  { slug: 'activities.delete', name: 'Delete Activities', module: 'Activities', action: 'delete', scope: 'all', description: 'Delete scheduled events or meetings.' },
  { slug: 'activities.report', name: 'Manage Reports & Attendance', module: 'Activities', action: 'manage', scope: 'all', description: 'Record attendance sheets and post-event outcome reports.' },

  // Finances
  { slug: 'finances.read', name: 'Read Finances', module: 'Finances', action: 'read', scope: 'all', description: 'View FBu financial ledger, donations, and balances.' },
  { slug: 'finances.create', name: 'Create Entries', module: 'Finances', action: 'create', scope: 'all', description: 'Record income, donations, contributions, and expenses.' },
  { slug: 'finances.update', name: 'Update Entries', module: 'Finances', action: 'update', scope: 'all', description: 'Modify financial ledger entries.' },
  { slug: 'finances.delete', name: 'Delete Entries', module: 'Finances', action: 'delete', scope: 'all', description: 'Delete financial ledger entries.' },
  { slug: 'finances.export', name: 'Export Financial Reports', module: 'Finances', action: 'export', scope: 'all', description: 'Export CSV and printable PDF financial reports.' },

  // Communications
  { slug: 'communications.read_public', name: 'Read Public News', module: 'Communications', action: 'read', scope: 'public', description: 'Read public announcements and news.' },
  { slug: 'communications.read_internal', name: 'Read Internal Dispatches', module: 'Communications', action: 'read', scope: 'all', description: 'Read member-only internal announcements.' },
  { slug: 'communications.create', name: 'Create Announcements', module: 'Communications', action: 'create', scope: 'all', description: 'Draft official announcements and articles.' },
  { slug: 'communications.update', name: 'Update Announcements', module: 'Communications', action: 'update', scope: 'all', description: 'Edit official announcements.' },
  { slug: 'communications.delete', name: 'Delete Announcements', module: 'Communications', action: 'delete', scope: 'all', description: 'Delete announcements.' },
  { slug: 'communications.publish', name: 'Publish Official Notices', module: 'Communications', action: 'publish', scope: 'public', description: 'Publish official presidential/urgent dispatches.' },

  // Documents
  { slug: 'documents.read', name: 'Read Documents', module: 'Documents', action: 'read', scope: 'all', description: 'Access organizational archive documents.' },
  { slug: 'documents.upload', name: 'Upload Documents', module: 'Documents', action: 'create', scope: 'all', description: 'Upload minutes, reports, and archive records.' },
  { slug: 'documents.update', name: 'Update Documents', module: 'Documents', action: 'update', scope: 'all', description: 'Edit document metadata.' },
  { slug: 'documents.delete', name: 'Delete Documents', module: 'Documents', action: 'delete', scope: 'all', description: 'Remove archive documents.' },
  { slug: 'documents.export', name: 'Export Documents', module: 'Documents', action: 'export', scope: 'all', description: 'Download or export official documents.' },

  // Artists & Projects
  { slug: 'artists.read', name: 'Read Artist Profiles', module: 'Artists', action: 'read', scope: 'public', description: 'View authorized public artist portfolios.' },
  { slug: 'artists.create', name: 'Create Artist Profiles', module: 'Artists', action: 'create', scope: 'all', description: 'Add artist entries to the talent directory.' },
  { slug: 'artists.update', name: 'Update Artists & Projects', module: 'Artists', action: 'update', scope: 'all', description: 'Edit artist portfolios, projects, and productions.' },
  { slug: 'artists.delete', name: 'Delete Artists', module: 'Artists', action: 'delete', scope: 'all', description: 'Remove artist profiles.' },

  // Gallery, Tasks, Messaging
  { slug: 'gallery.read', name: 'View Public Gallery', module: 'Gallery', action: 'read', scope: 'public', description: 'View public photo and video galleries.' },
  { slug: 'gallery.manage', name: 'Manage Gallery', module: 'Gallery', action: 'manage', scope: 'all', description: 'Upload and curate official photo/video albums.' },
  { slug: 'tasks.manage', name: 'Manage Commission Tasks', module: 'Tasks', action: 'manage', scope: 'commission', description: 'Create, assign, and track commission tasks.' },
  { slug: 'messages.internal', name: 'Internal Messaging', module: 'Messages', action: 'create', scope: 'own', description: 'Join commission channels and send direct messages.' },

  // Governance, Settings & AI
  { slug: 'audit.read', name: 'View Audit Logs', module: 'Governance', action: 'read', scope: 'all', description: 'Inspect immutable audit logs and access history.' },
  { slug: 'settings.manage', name: 'Manage Branding & Settings', module: 'Governance', action: 'manage', scope: 'all', description: 'Update official logo, name, and club settings.' },
  { slug: 'ai.use_public', name: 'Use Public UAT AI', module: 'UAT AI', action: 'read', scope: 'public', description: 'Ask UAT AI about public club information and navigation.' },
  { slug: 'ai.use_internal', name: 'Use Role-Aware UAT AI', module: 'UAT AI', action: 'read', scope: 'own', description: 'Query authorized internal club data via UAT AI.' },
];

export const ALL_PERMISSION_SLUGS = PERMISSION_CATALOG.map((p) => p.slug);

export const DEFAULT_SYSTEM_ROLES: RoleDefinition[] = [
  {
    name: 'Super Administrator',
    slug: 'super_admin',
    description: 'Complete unrestricted control over roles, permissions, users, finances, branding, and system governance.',
    permissions: [...ALL_PERMISSION_SLUGS],
    isSystemRole: true,
    isActive: true,
  },
  {
    name: 'Administrator',
    slug: 'admin',
    description: 'Operational administrator managing members, content moderation, events, communications, and reports.',
    permissions: [
      'users.read', 'users.create', 'users.update', 'users.approve', 'users.manage_status',
      'roles.read',
      'posts.read_public', 'posts.read_private', 'posts.create', 'posts.update_own', 'posts.update_any', 'posts.delete_own', 'posts.delete_any', 'posts.publish', 'posts.moderate',
      'comments.create', 'comments.update_own', 'comments.delete_own', 'comments.moderate',
      'activities.read', 'activities.create', 'activities.update', 'activities.delete', 'activities.report',
      'communications.read_public', 'communications.read_internal', 'communications.create', 'communications.update', 'communications.delete', 'communications.publish',
      'documents.read', 'documents.upload', 'documents.update', 'documents.export',
      'artists.read', 'artists.create', 'artists.update',
      'gallery.read', 'gallery.manage', 'tasks.manage', 'messages.internal',
      'audit.read', 'settings.manage', 'ai.use_public', 'ai.use_internal',
    ],
    isSystemRole: true,
    isActive: true,
  },
  {
    name: 'President',
    slug: 'president',
    description: 'Organizational leadership overseeing communications, activities, strategic reports, and governance.',
    permissions: [
      'users.read', 'users.approve',
      'roles.read',
      'posts.read_public', 'posts.read_private', 'posts.create', 'posts.update_own', 'posts.delete_own', 'posts.publish', 'posts.moderate',
      'comments.create', 'comments.update_own', 'comments.delete_own', 'comments.moderate',
      'activities.read', 'activities.create', 'activities.update', 'activities.report',
      'finances.read', 'finances.export',
      'communications.read_public', 'communications.read_internal', 'communications.create', 'communications.update', 'communications.publish',
      'documents.read', 'documents.upload', 'documents.export',
      'artists.read', 'gallery.read', 'tasks.manage', 'messages.internal',
      'audit.read', 'ai.use_public', 'ai.use_internal',
    ],
    isSystemRole: true,
    isActive: true,
  },
  {
    name: 'Vice President',
    slug: 'vice_president',
    description: 'Supports presidential leadership across operations, activities, and communications.',
    permissions: [
      'users.read',
      'posts.read_public', 'posts.read_private', 'posts.create', 'posts.update_own', 'posts.delete_own', 'posts.publish',
      'comments.create', 'comments.update_own', 'comments.delete_own',
      'activities.read', 'activities.create', 'activities.update', 'activities.report',
      'communications.read_public', 'communications.read_internal', 'communications.create', 'communications.publish',
      'documents.read', 'documents.upload', 'documents.export',
      'artists.read', 'gallery.read', 'tasks.manage', 'messages.internal',
      'ai.use_public', 'ai.use_internal',
    ],
    isSystemRole: true,
    isActive: true,
  },
  {
    name: 'Secretary',
    slug: 'secretary',
    description: 'Manages meetings, attendance tracking, official minutes, and administrative documents.',
    permissions: [
      'users.read',
      'posts.read_public', 'posts.read_private', 'posts.create', 'posts.update_own', 'posts.delete_own',
      'comments.create', 'comments.update_own', 'comments.delete_own',
      'activities.read', 'activities.create', 'activities.update', 'activities.report',
      'communications.read_public', 'communications.read_internal', 'communications.create',
      'documents.read', 'documents.upload', 'documents.update', 'documents.delete', 'documents.export',
      'artists.read', 'gallery.read', 'messages.internal',
      'ai.use_public', 'ai.use_internal',
    ],
    isSystemRole: true,
    isActive: true,
  },
  {
    name: 'Treasurer',
    slug: 'treasurer',
    description: 'Manages financial ledger, contributions, donations, expenses, and financial reporting.',
    permissions: [
      'posts.read_public', 'posts.read_private', 'posts.create', 'posts.update_own', 'posts.delete_own',
      'comments.create', 'comments.update_own', 'comments.delete_own',
      'activities.read',
      'finances.read', 'finances.create', 'finances.update', 'finances.delete', 'finances.export',
      'communications.read_public', 'communications.read_internal',
      'documents.read', 'documents.upload', 'documents.export',
      'artists.read', 'gallery.read', 'messages.internal',
      'ai.use_public', 'ai.use_internal',
    ],
    isSystemRole: true,
    isActive: true,
  },
  {
    name: 'Communication Manager',
    slug: 'communication_manager',
    description: 'Manages news, official articles, galleries, public publications, and social moderation.',
    permissions: [
      'posts.read_public', 'posts.read_private', 'posts.create', 'posts.update_own', 'posts.update_any', 'posts.delete_own', 'posts.delete_any', 'posts.publish', 'posts.moderate',
      'comments.create', 'comments.update_own', 'comments.delete_own', 'comments.moderate',
      'activities.read',
      'communications.read_public', 'communications.read_internal', 'communications.create', 'communications.update', 'communications.delete', 'communications.publish',
      'documents.read',
      'artists.read', 'gallery.read', 'gallery.manage', 'messages.internal',
      'ai.use_public', 'ai.use_internal',
    ],
    isSystemRole: true,
    isActive: true,
  },
  {
    name: 'Artistic Manager',
    slug: 'artistic_manager',
    description: 'Coordinates artists, portfolios, artistic productions, rehearsals, and creative activities.',
    permissions: [
      'users.read',
      'posts.read_public', 'posts.read_private', 'posts.create', 'posts.update_own', 'posts.delete_own', 'posts.publish',
      'comments.create', 'comments.update_own', 'comments.delete_own',
      'activities.read', 'activities.create', 'activities.update', 'activities.report',
      'communications.read_public', 'communications.read_internal',
      'documents.read', 'documents.upload',
      'artists.read', 'artists.create', 'artists.update', 'artists.delete',
      'gallery.read', 'gallery.manage', 'tasks.manage', 'messages.internal',
      'ai.use_public', 'ai.use_internal',
    ],
    isSystemRole: true,
    isActive: true,
  },
  {
    name: 'Commission Leader',
    slug: 'commission_leader',
    description: 'Leads assigned artistic commission tasks, members, rehearsals, and commission reports.',
    permissions: [
      'users.read',
      'posts.read_public', 'posts.read_private', 'posts.create', 'posts.update_own', 'posts.delete_own',
      'comments.create', 'comments.update_own', 'comments.delete_own',
      'activities.read', 'activities.create', 'activities.report',
      'communications.read_public', 'communications.read_internal',
      'documents.read', 'documents.upload',
      'artists.read', 'gallery.read', 'tasks.manage', 'messages.internal',
      'ai.use_public', 'ai.use_internal',
    ],
    isSystemRole: true,
    isActive: true,
  },
  {
    name: 'Member',
    slug: 'member',
    description: 'Approved club member with community participation, messaging, and internal access.',
    permissions: [
      'posts.read_public', 'posts.read_private', 'posts.create', 'posts.update_own', 'posts.delete_own', 'posts.publish',
      'comments.create', 'comments.update_own', 'comments.delete_own',
      'activities.read',
      'communications.read_public', 'communications.read_internal',
      'documents.read',
      'artists.read', 'gallery.read', 'messages.internal',
      'ai.use_public', 'ai.use_internal',
    ],
    isSystemRole: true,
    isActive: true,
  },
  {
    name: 'Visitor',
    slug: 'visitor',
    description: 'Read-only public visitor who can browse public showcases and use public UAT AI.',
    permissions: [
      'posts.read_public',
      'activities.read',
      'communications.read_public',
      'artists.read',
      'gallery.read',
      'ai.use_public',
    ],
    isSystemRole: true,
    isActive: true,
  },
];

export function resolveEffectivePermissions(
  roleSlugs: string[],
  roles: RoleDefinition[],
  isSuspended: boolean
): Set<string> {
  if (isSuspended) {
    return new Set<string>();
  }
  const activeRoles = roleSlugs.length > 0 ? roleSlugs : ['visitor'];
  const permSet = new Set<string>();
  for (const slug of activeRoles) {
    const def = roles.find((r) => r.slug === slug && r.isActive);
    if (def) {
      for (const p of def.permissions) {
        permSet.add(p);
      }
    } else {
      const fallback = DEFAULT_SYSTEM_ROLES.find((r) => r.slug === slug);
      if (fallback) {
        for (const p of fallback.permissions) {
          permSet.add(p);
        }
      }
    }
  }
  return permSet;
}

export function slugifyRoleName(name: string): string {
  return name
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 48);
}

export function getRoleDisplayName(slug: string, roles: RoleDefinition[]): string {
  const found = roles.find((r) => r.slug === slug);
  if (found) return found.name;
  const fallback = DEFAULT_SYSTEM_ROLES.find((r) => r.slug === slug);
  if (fallback) return fallback.name;
  return slug.replace(/_/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase());
}

export function groupPermissionsByModule(
  perms: PermissionDef[] = PERMISSION_CATALOG
): Record<string, PermissionDef[]> {
  return perms.reduce<Record<string, PermissionDef[]>>((acc, perm) => {
    if (!acc[perm.module]) acc[perm.module] = [];
    acc[perm.module].push(perm);
    return acc;
  }, {});
}
