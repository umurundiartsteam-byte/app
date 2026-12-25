import { doc, serverTimestamp, writeBatch } from 'firebase/firestore';
import { BRAND_ASSETS } from './assets';
import { db, handleFirestoreError, OperationType } from './firebase';

/**
 * Explicitly invoked by an authorized administrator from the Admin panel
 * to populate realistic Burundian club records once. Never runs on mount.
 */
export async function seedClubSampleData(adminUid: string, adminName: string): Promise<void> {
  try {
    const batch = writeBatch(db);
    const now = serverTimestamp();

    // Sample Public Members (Artists & Leads)
    const sampleMembers = [
      {
        uid: 'member-aline-n',
        displayName: 'Aline Niyonzima',
        memberCode: 'UAT-2026-002',
        role: 'dept_manager',
        status: 'active',
        department: 'Slam & Poetry',
        discipline: 'Slam',
        bio: 'National slam champion and spoken-word mentor inspiring young voices across Bujumbura universities and cultural centers.',
        photoUrl: BRAND_ASSETS.slamPoetry,
        isArtist: true,
        isFeatured: true,
        joinedDate: '2023-04-12',
      },
      {
        uid: 'member-eric-h',
        displayName: 'Eric Habimana',
        memberCode: 'UAT-2026-003',
        role: 'artist',
        status: 'active',
        department: 'Dance',
        discipline: 'Dance',
        bio: 'Choreographer blending traditional Burundian rhythm and contemporary stage storytelling for youth festivals.',
        photoUrl: BRAND_ASSETS.danceTroupe,
        isArtist: true,
        isFeatured: true,
        joinedDate: '2023-09-01',
      },
      {
        uid: 'member-kevine-m',
        displayName: 'Kevine Mugisha',
        memberCode: 'UAT-2026-004',
        role: 'project_manager',
        status: 'active',
        department: 'Music',
        discipline: 'Music',
        bio: 'Vocalist and acoustic producer leading our original studio EP celebrating Burundi heritage.',
        photoUrl: BRAND_ASSETS.musicStudio,
        isArtist: true,
        isFeatured: true,
        joinedDate: '2024-01-18',
      },
      {
        uid: 'member-jean-claude',
        displayName: 'Jean-Claude Bizimana',
        memberCode: 'UAT-2026-005',
        role: 'artist',
        status: 'active',
        department: 'Visual Arts',
        discipline: 'Painting',
        bio: 'Contemporary acrylic painter and exhibition curator guiding community painting workshops.',
        photoUrl: BRAND_ASSETS.artGallery,
        isArtist: true,
        isFeatured: false,
        joinedDate: '2024-06-22',
      },
    ];

    for (const m of sampleMembers) {
      batch.set(doc(db, 'members', m.uid), { ...m, createdAt: now, updatedAt: now });
    }

    // Sample Posts
    const posts = [
      {
        id: 'post-slam-night-2026',
        authorUid: adminUid,
        authorName: adminName,
        authorDiscipline: 'Slam & Poetry',
        authorPhotoUrl: BRAND_ASSETS.slamPoetry,
        content:
          'Incredible evening at our Bujumbura Spoken Word showcase. Over 240 youth gathered to hear new voices speak about peace, identity, and creative ambition. Thank you to every poet and volunteer who made the stage shine.',
        category: 'Slam',
        visibility: 'public',
        imageUrl: BRAND_ASSETS.slamPoetry,
        hashtags: ['UmurundiArtTeam', 'SlamBujumbura', 'BurundiCulture'],
        likesCount: 0,
        commentsCount: 0,
        sharesCount: 0,
      },
      {
        id: 'post-dance-rehearsal',
        authorUid: adminUid,
        authorName: 'Eric Habimana',
        authorDiscipline: 'Dance',
        authorPhotoUrl: BRAND_ASSETS.danceTroupe,
        content:
          'Final stage rehearsals for the Lake Tanganyika Cultural Gala are underway. Combining ancestral drum steps with contemporary choreography.',
        category: 'Dance',
        visibility: 'public',
        imageUrl: BRAND_ASSETS.danceTroupe,
        hashtags: ['DanceBurundi', 'StageArt', 'Rehearsal'],
        likesCount: 0,
        commentsCount: 0,
        sharesCount: 0,
      },
      {
        id: 'post-studio-ep',
        authorUid: adminUid,
        authorName: 'Kevine Mugisha',
        authorDiscipline: 'Music',
        authorPhotoUrl: BRAND_ASSETS.musicStudio,
        content:
          'Day three inside our recording room tracking acoustic vocals and percussion for the collective album "Ijwi ry’Uwaruka" (Voice of Youth).',
        category: 'Music',
        visibility: 'public',
        imageUrl: BRAND_ASSETS.musicStudio,
        hashtags: ['MusicProduction', 'BurundiMusic', 'Ijwi'],
        likesCount: 0,
        commentsCount: 0,
        sharesCount: 0,
      },
    ];
    for (const p of posts) {
      batch.set(doc(db, 'posts', p.id), { ...p, createdAt: now, updatedAt: now });
    }

    // Sample Events & Meetings
    const events = [
      {
        id: 'evt-tanganyika-gala',
        title: 'Tanganyika Youth Arts Festival',
        type: 'festival',
        description:
          'Annual flagship stage celebration featuring slam poetry, contemporary dance, live acoustic music, theatre, and a visual arts promenade along Lake Tanganyika.',
        location: 'Centre Culturel de Bujumbura',
        date: '2027-01-18',
        time: '17:30',
        coverUrl: BRAND_ASSETS.heroStage,
        organizerName: adminName,
        budgetFbu: 2400000,
        attendeesCount: 0,
        status: 'upcoming',
        visibility: 'public',
        createdBy: adminUid,
      },
      {
        id: 'evt-slam-workshop',
        title: 'Voice & Stage Slam Workshop',
        type: 'workshop',
        description:
          'Intensive writing, breath control, and microphone presence coaching open to emerging young poets.',
        location: 'Salle Rohero Studio',
        date: '2027-01-09',
        time: '14:00',
        coverUrl: BRAND_ASSETS.slamPoetry,
        organizerName: 'Aline Niyonzima',
        budgetFbu: 450000,
        attendeesCount: 0,
        status: 'upcoming',
        visibility: 'public',
        createdBy: adminUid,
      },
      {
        id: 'evt-monthly-assembly',
        title: 'General Assembly & Planning Meeting',
        type: 'meeting',
        description:
          'Quarterly strategic review covering commissions, Q1 festival budgets, and new member inductions.',
        location: 'UMURUNDI Headquarters — Rohero',
        date: '2027-01-04',
        time: '09:30',
        coverUrl: BRAND_ASSETS.artGallery,
        organizerName: adminName,
        budgetFbu: 180000,
        attendeesCount: 0,
        status: 'upcoming',
        visibility: 'members',
        createdBy: adminUid,
      },
    ];
    for (const e of events) {
      batch.set(doc(db, 'events', e.id), { ...e, createdAt: now, updatedAt: now });
    }

    // Sample Projects & Music Production
    const projects = [
      {
        id: 'prj-ijwi-album',
        title: 'EP "Ijwi ry’Uwaruka" (Voice of Youth)',
        category: 'music',
        department: 'Music',
        description: 'Six-track acoustic and spoken-word EP recorded with young Burundian vocalists and instrumentalists.',
        leaderName: 'Kevine Mugisha',
        artistName: 'Umurundi Collective',
        budgetFbu: 1800000,
        progress: 68,
        deadline: '2027-02-28',
        status: 'recording',
        coverUrl: BRAND_ASSETS.musicStudio,
        createdBy: adminUid,
      },
      {
        id: 'prj-colors-expo',
        title: 'Colors of Tomorrow Exhibition',
        category: 'project',
        department: 'Visual Arts',
        description: 'Traveling youth painting and photography showcase visiting four provinces across Burundi.',
        leaderName: 'Jean-Claude Bizimana',
        artistName: 'Visual Arts Dept',
        budgetFbu: 1350000,
        progress: 45,
        deadline: '2027-03-15',
        status: 'in_progress',
        coverUrl: BRAND_ASSETS.artGallery,
        createdBy: adminUid,
      },
    ];
    for (const pr of projects) {
      batch.set(doc(db, 'projects', pr.id), { ...pr, createdAt: now, updatedAt: now });
    }

    // Sample Announcements & News
    const announcements = [
      {
        id: 'ann-season-opening',
        title: 'Official Opening of the 2027 Artistic Season',
        kind: 'presidential',
        priority: 'high',
        body: 'The executive committee invites all members, department heads, and partners to prepare for our most ambitious cultural season yet. All commissions should submit quarterly schedules before January 10.',
        coverUrl: BRAND_ASSETS.heroStage,
        authorUid: adminUid,
        authorName: adminName,
        audience: 'public',
      },
      {
        id: 'ann-auditions-2027',
        title: 'Call for New Artists: Theatre, Slam & Dance Auditions',
        kind: 'announcement',
        priority: 'normal',
        body: 'Do you write poetry, sing, dance, act, or paint? Submit your membership application directly inside Umurundi Art Manager to join our upcoming audition cycle.',
        coverUrl: BRAND_ASSETS.danceTroupe,
        authorUid: adminUid,
        authorName: adminName,
        audience: 'public',
      },
    ];
    for (const a of announcements) {
      batch.set(doc(db, 'announcements', a.id), { ...a, createdAt: now, updatedAt: now });
    }

    // Sample Finances (Admin only)
    const finances = [
      {
        id: 'tx-member-dues-q4',
        type: 'contribution',
        amountFbu: 650000,
        category: 'Membership Dues',
        description: 'Q4 annual member contributions collected',
        counterparty: 'Active Members',
        date: '2026-12-10',
        recordedBy: adminUid,
      },
      {
        id: 'tx-cultural-grant',
        type: 'donation',
        amountFbu: 2200000,
        category: 'Cultural Grant',
        description: 'Youth performing arts festival sponsorship',
        counterparty: 'Bujumbura Cultural Foundation',
        date: '2026-12-14',
        recordedBy: adminUid,
      },
      {
        id: 'tx-stage-audio',
        type: 'expense',
        amountFbu: 480000,
        category: 'Equipment & Sound',
        description: 'Condenser microphone & stage monitor rental',
        counterparty: 'Kigali/Bujumbura Sound Hub',
        date: '2026-12-18',
        recordedBy: adminUid,
      },
    ];
    for (const f of finances) {
      batch.set(doc(db, 'finances', f.id), { ...f, createdAt: now });
    }

    // Sample Partners
    const partners = [
      {
        id: 'prt-bujumbura-hub',
        name: 'Bujumbura Cultural Hub',
        tier: 'Strategic',
        focus: 'Main performance venue & exhibition gallery access',
        status: 'active',
        createdBy: adminUid,
      },
      {
        id: 'prt-lake-radio',
        name: 'Lake Tanganyika Youth Radio',
        tier: 'Sponsor',
        focus: 'Festival broadcasting & music EP promotion',
        status: 'active',
        createdBy: adminUid,
      },
    ];
    for (const pt of partners) {
      batch.set(doc(db, 'partners', pt.id), { ...pt, createdAt: now });
    }

    // Sample Gallery Items
    const galleryItems = [
      {
        id: 'gal-stage-night',
        title: 'Opening Night Spotlight',
        album: 'Bujumbura Stage 2026',
        mediaType: 'photo',
        category: 'Theatre',
        mediaUrl: BRAND_ASSETS.heroStage,
        caption: 'Spoken word artist performing live with traditional ingoma drum accompaniment.',
        uploadedBy: adminUid,
      },
      {
        id: 'gal-slam-closeup',
        title: 'Voices of Rohero',
        album: 'Slam Sessions',
        mediaType: 'photo',
        category: 'Slam',
        mediaUrl: BRAND_ASSETS.slamPoetry,
        caption: 'Evening slam recital at our monthly open mic gathering.',
        uploadedBy: adminUid,
      },
      {
        id: 'gal-dance-leap',
        title: 'Rhythm in Motion',
        album: 'Heritage Dance Gala',
        mediaType: 'photo',
        category: 'Dance',
        mediaUrl: BRAND_ASSETS.danceTroupe,
        caption: 'Fusion ensemble rehearsing ahead of the regional festival.',
        uploadedBy: adminUid,
      },
      {
        id: 'gal-studio-track',
        title: 'Tracking "Ijwi"',
        album: 'Studio Diaries',
        mediaType: 'photo',
        category: 'Music',
        mediaUrl: BRAND_ASSETS.musicStudio,
        caption: 'Vocal recording session for our collective youth EP.',
        uploadedBy: adminUid,
      },
      {
        id: 'gal-expo-walk',
        title: 'Gallery Promenade',
        album: 'Colors of Tomorrow',
        mediaType: 'photo',
        category: 'Visual Arts',
        mediaUrl: BRAND_ASSETS.artGallery,
        caption: 'Visitors exploring contemporary Burundian acrylic canvases.',
        uploadedBy: adminUid,
      },
    ];
    for (const g of galleryItems) {
      batch.set(doc(db, 'gallery', g.id), { ...g, createdAt: now });
    }

    // Sample Document
    batch.set(doc(db, 'documents', 'doc-club-charter'), {
      title: 'UMURUNDI ART TEAM Official Charter 2027',
      category: 'Governance',
      summary: 'Core values, membership rules, commission mandates, and artistic code of conduct.',
      fileType: 'PDF',
      fileUrl: '',
      uploadedByName: adminName,
      uploadedBy: adminUid,
      createdAt: now,
    });

    // Sample Task
    batch.set(doc(db, 'tasks', 'tsk-festival-stage'), {
      title: 'Confirm lighting plot for Tanganyika Festival',
      department: 'Digital Content',
      assigneeName: 'Eric Habimana',
      assigneeUid: 'member-eric-h',
      priority: 'high',
      status: 'in_progress',
      dueDate: '2027-01-12',
      createdBy: adminUid,
      createdAt: now,
      updatedAt: now,
    });

    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, 'batch-seed');
  }
}
