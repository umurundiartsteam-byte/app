export const BRAND_ASSETS = {
  logo: '/src/assets/images/umurundi_logo_1798126829742.jpg',
  heroStage: '/src/assets/images/hero_stage_performance_1798126830511.jpg',
  slamPoetry: '/src/assets/images/slam_poetry_event_1798126829925.jpg',
  danceTroupe: '/src/assets/images/burundian_dance_troupe_1798126830520.jpg',
  musicStudio: '/src/assets/images/music_studio_session_1798126831128.jpg',
  artGallery: '/src/assets/images/art_exhibition_gallery_1798126830957.jpg',
} as const;

export const MEDIA_PRESETS = [
  { id: 'hero', label: 'Main Stage Performance', url: BRAND_ASSETS.heroStage },
  { id: 'slam', label: 'Slam Poetry Session', url: BRAND_ASSETS.slamPoetry },
  { id: 'dance', label: 'Traditional & Modern Dance', url: BRAND_ASSETS.danceTroupe },
  { id: 'music', label: 'Music Studio Recording', url: BRAND_ASSETS.musicStudio },
  { id: 'gallery', label: 'Art Exhibition & Workshop', url: BRAND_ASSETS.artGallery },
] as const;

export function formatFbu(amount: number): string {
  return `${new Intl.NumberFormat('en-US').format(Math.round(amount))} FBu`;
}
