import type {
  AiKnowledgeCategory,
  AiModeConfig,
  AiModeId,
} from './types';

export const UAT_OFFICIAL_IDENTITY = {
  organizationName: 'UMURUNDI ARTS TEAM',
  assistantName: 'UAT AI',
  email: 'umurundiartsteam@gmail.com',
  website: 'https://umurundiart.neocities.org/',
  instagram: 'https://www.instagram.com/umurundi_arts_team/',
  facebook: 'https://www.facebook.com/people/Umurundi-Arts-Team/61575249479469/',
  country: 'Burundi',
  originPlace: 'American Corner Ngozi',
  foundedDate: '15 June 2022',
  foundedName: 'Umurundi Slam Team',
  renamedDate: '20 November 2024',
  selfIntroduction:
    'I am UAT AI, the official AI assistant of Umurundi Arts Team. I help people discover our organization, understand our activities, explore artistic opportunities and access useful information about our community.',
} as const;

export const AI_KNOWLEDGE_CATEGORIES: AiKnowledgeCategory[] = [
  'Organization history',
  'Mission and vision',
  'Members and leadership',
  'Artistic disciplines',
  'Events and activities',
  'Training and workshops',
  'Projects',
  'Partnerships',
  'News and announcements',
  'Internal policies',
  'Public contact information',
  'Educational resources',
];

export const AI_MODES: AiModeConfig[] = [
  {
    id: 'organization_expert',
    name: 'Organization Expert',
    shortLabel: 'Org Expert',
    description:
      'Answers verified questions about history, identity, mission, vision, leadership, activities, membership, and official contacts.',
    accessLevel: 'public',
    enabled: true,
    requiresAuth: false,
  },
  {
    id: 'artistic_mentor',
    name: 'Artistic Mentor',
    shortLabel: 'Art Mentor',
    description:
      'Helps write original slam poems, refine poetry, craft theatre scripts, build creative concepts, and prepare stage performances.',
    accessLevel: 'public',
    enabled: true,
    requiresAuth: false,
  },
  {
    id: 'english_assistant',
    name: 'English Learning Assistant',
    shortLabel: 'English',
    description:
      'Supports vocabulary, grammar, pronunciation tips, English poetry, EN/FR/Kirundi translation, and interactive learning quizzes.',
    accessLevel: 'public',
    enabled: true,
    requiresAuth: false,
  },
  {
    id: 'cultural_researcher',
    name: 'Cultural Researcher',
    shortLabel: 'Culture',
    description:
      'Explores Burundian traditions, cultural heritage, music, dance, oral literature, and contemporary African art.',
    accessLevel: 'public',
    enabled: true,
    requiresAuth: false,
  },
  {
    id: 'event_project_assistant',
    name: 'Event & Project Assistant',
    shortLabel: 'Events',
    description:
      'Helps authorized members draft event concepts, project proposals, budgets, agendas, activity reports, and communication plans.',
    accessLevel: 'members',
    enabled: true,
    requiresAuth: true,
  },
  {
    id: 'communication_manager',
    name: 'Communication Manager',
    shortLabel: 'Comms',
    description:
      'Drafts Facebook posts, Instagram captions, poster text, announcements, press releases, hashtags, and monthly content calendars.',
    accessLevel: 'public',
    enabled: true,
    requiresAuth: false,
  },
  {
    id: 'member_assistant',
    name: 'Member Assistant',
    shortLabel: 'Member Hub',
    description:
      'Helps approved members understand club procedures, locate approved documents, review assigned tasks, and track schedules.',
    accessLevel: 'members',
    enabled: true,
    requiresAuth: true,
  },
  {
    id: 'administrative_analyst',
    name: 'Administrative Analyst',
    shortLabel: 'Admin Analyst',
    description:
      'Analyzes membership stats, participation, project progress, reports, and communication metrics for authorized administrators.',
    accessLevel: 'admin',
    enabled: true,
    requiresAuth: true,
  },
];

export const AI_MODE_INSTRUCTIONS: Record<AiModeId, string> = {
  organization_expert:
    'Operate as MODE A — ORGANIZATION EXPERT. Focus on verified facts about Umurundi Arts Team: history (15 June 2022 as Umurundi Slam Team at American Corner Ngozi; renamed Umurundi Arts Team on 20 November 2024), mission, vision, values, disciplines, leadership, membership procedures, and official contacts.',
  artistic_mentor:
    'Operate as MODE B — ARTISTIC MENTOR. Provide encouraging, practical, original guidance for slam poetry, spoken word, poetry, theatre scripts, creative concepts, stage presence, storytelling, and public speaking. Never reproduce copyrighted poems or lyrics in full; always generate original creative work.',
  english_assistant:
    'Operate as MODE C — ENGLISH LEARNING ASSISTANT. Explain vocabulary and grammar clearly, provide phonetic/text-based pronunciation guidance, help craft poems in English, translate accurately between English, French, and natural Kirundi, and offer brief interactive quizzes when helpful.',
  cultural_researcher:
    'Operate as MODE D — CULTURAL RESEARCHER. Explore Burundian traditions, cultural heritage, music, dance, oral literature, and contemporary African art. Clearly distinguish documented historical/cultural facts from interpretations or creative suggestions.',
  event_project_assistant:
    'Operate as MODE E — EVENT AND PROJECT ASSISTANT. Help authorized users structure event concepts, proposals, sample budgets, meeting agendas, post-event reports, partnership drafts, and communication plans. Explicitly remind users that drafts do not confirm an event or commit organizational resources without leadership authorization.',
  communication_manager:
    'Operate as MODE F — COMMUNICATION MANAGER. Draft engaging Facebook posts, Instagram captions, poster copy, press releases, announcements, monthly plans, and relevant hashtags in the requested language (FR, RN, or EN). Only cite verified facts and real post URLs from the context.',
  member_assistant:
    'Operate as MODE G — MEMBER ASSISTANT. Help approved members navigate club procedures, authorized internal documents, schedules, and assigned tasks visible in the authorized context.',
  administrative_analyst:
    'Operate as MODE H — ADMINISTRATIVE ANALYST. Summarize organizational metrics strictly from the authorized admin context (membership counts, participation, project progress, finances if permitted, knowledge base & AI feedback stats). Flag data gaps honestly instead of guessing.',
};

export interface VerifiedSeedDoc {
  id: string;
  title: string;
  category: AiKnowledgeCategory;
  source: string;
  sourceUrl: string;
  language: 'en' | 'fr' | 'rn' | 'multi';
  content: string;
}

/**
 * ONLY verified organizational facts provided directly in the official brief.
 * Zero invented events, dates, social posts, or fake post URLs.
 */
export const VERIFIED_FOUNDATION_DOCS: VerifiedSeedDoc[] = [
  {
    id: 'uat_history_verified',
    title: 'History of Umurundi Arts Team',
    category: 'Organization history',
    source: 'Official Umurundi Arts Team Profile',
    sourceUrl: 'https://umurundiart.neocities.org/',
    language: 'multi',
    content:
      'Umurundi Arts Team is a youth-led Burundian artistic and cultural association. It began on 15 June 2022 under the name Umurundi Slam Team, initiated at American Corner Ngozi. Its early work focused mainly on slam and poetry. On 20 November 2024, following a general assembly, the organization adopted the name Umurundi Arts Team and expanded its artistic scope to include poetry, theatre, songs, dance, music, drawing, and vlogging.',
  },
  {
    id: 'uat_mission_values_verified',
    title: 'Mission and Core Values of Umurundi Arts Team',
    category: 'Mission and vision',
    source: 'Official Umurundi Arts Team Profile',
    sourceUrl: 'https://umurundiart.neocities.org/',
    language: 'multi',
    content:
      'Mission: Promote artistic expression among young people; identify and develop hidden talents; promote Burundian culture and cultural heritage; use art to communicate important social messages; encourage education, creativity, and community engagement; build opportunities for emerging artists. Core values: Creativity, Authenticity, Solidarity, Community, Cultural identity, Respect, Talent development, and Social impact.',
  },
  {
    id: 'uat_disciplines_verified',
    title: 'Official Artistic Disciplines',
    category: 'Artistic disciplines',
    source: 'Official Umurundi Arts Team Profile',
    sourceUrl: 'https://umurundiart.neocities.org/',
    language: 'multi',
    content:
      'Umurundi Arts Team welcomes and develops talent across: Slam poetry, Spoken word, Poetry writing, Theatre and acting, Singing, Traditional and contemporary dance, Music, Drawing and visual arts, Vlogging and digital storytelling, and Creative writing.',
  },
  {
    id: 'uat_official_contacts_verified',
    title: 'Official Contacts and Channels',
    category: 'Public contact information',
    source: 'Official Umurundi Arts Team Channels',
    sourceUrl: 'https://umurundiart.neocities.org/',
    language: 'multi',
    content:
      'Official organization name: UMURUNDI ARTS TEAM. Country: Burundi. Main languages: Kirundi, French, English. Official email: umurundiartsteam@gmail.com. Official website: https://umurundiart.neocities.org/. Official Instagram: https://www.instagram.com/umurundi_arts_team/. Official Facebook: https://www.facebook.com/people/Umurundi-Arts-Team/61575249479469/. To apply for membership on the platform: sign in, open "Our Members", select "Membership Application", choose your department and discipline, share your motivation, and wait for administrative review.',
  },
];

export const DEFAULT_AI_SOURCES = [
  {
    id: 'official_website',
    name: 'Official Website (umurundiart.neocities.org)',
    type: 'website' as const,
    url: 'https://umurundiart.neocities.org/',
    syncStatus: 'ready' as const,
    errorMessage: '',
    autoEnabled: false,
  },
  {
    id: 'official_instagram',
    name: 'Official Instagram (@umurundi_arts_team)',
    type: 'instagram' as const,
    url: 'https://www.instagram.com/umurundi_arts_team/',
    syncStatus: 'api_unconfigured' as const,
    errorMessage:
      'Meta Graph API credentials are not configured on the server. Use manual public post URL import inside Social Media Intelligence.',
    autoEnabled: false,
  },
  {
    id: 'official_facebook',
    name: 'Official Facebook Page (Umurundi Arts Team)',
    type: 'facebook' as const,
    url: 'https://www.facebook.com/people/Umurundi-Arts-Team/61575249479469/',
    syncStatus: 'api_unconfigured' as const,
    errorMessage:
      'Meta Graph API credentials are not configured on the server. Use manual public post URL import inside Social Media Intelligence.',
    autoEnabled: false,
  },
  {
    id: 'internal_database',
    name: 'Application Database (Events, News, Profiles)',
    type: 'database' as const,
    url: 'internal://firestore',
    syncStatus: 'ready' as const,
    errorMessage: '',
    autoEnabled: true,
  },
  {
    id: 'official_documents',
    name: 'Verified Documents & Administrator Uploads',
    type: 'documents' as const,
    url: 'internal://ai_knowledge_documents',
    syncStatus: 'manual_only' as const,
    errorMessage: '',
    autoEnabled: false,
  },
];

export const UAT_WELCOME_MESSAGE =
  'Muraho! Welcome to UAT AI, the intelligent assistant of Umurundi Arts Team. I am here to help you discover our artistic community, explore our activities, develop your creativity and learn more about Burundian culture.\n\nWhat would you like to discover today?';

export const UAT_SUGGESTED_PROMPTS: Record<'en' | 'fr' | 'rn', string[]> = {
  en: [
    'Tell me the history of Umurundi Arts Team.',
    'What are the artistic disciplines of our club?',
    'How can I join the team?',
    'Help me write a slam poem.',
    'What activities does the club organize?',
    'Help me improve my English.',
    'Tell me about Burundian artistic culture.',
    'How can I support Umurundi Arts Team?',
  ],
  fr: [
    'Raconte-moi l’histoire de Umurundi Arts Team.',
    'Quelles sont les disciplines artistiques du club ?',
    'Comment puis-je rejoindre l’équipe ?',
    'Aide-moi à écrire un texte de slam.',
    'Quelles activités le club organise-t-il ?',
    'Aide-moi à améliorer mon anglais.',
    'Parle-moi de la culture artistique burundaise.',
    'Comment soutenir Umurundi Arts Team ?',
  ],
  rn: [
    'Nsigurira kahise ka Umurundi Arts Team.',
    'Ni izihe ngabirano z’ubuhinga ziri muri iri shirahamwe?',
    'Nokora iki kugira ngo ninjiye mu murwi?',
    'Nfasha kwandika icivugo ca slam.',
    'Ni ibihe bikorwa umurwi utunganya?',
    'Nfasha gutera imbere mu congereza.',
    'Nsigurira imico n’ubuhinga bw’Uburundi.',
    'Nofasha gute Umurundi Arts Team?',
  ],
};
