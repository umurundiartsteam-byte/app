import { BRAND_ASSETS } from '../lib/assets';
import { useApp } from '../context/AppContext';

export function AboutView() {
  const { setActiveView } = useApp();

  return (
    <div className="space-y-8 max-w-5xl mx-auto">
      <section className="relative rounded-2xl overflow-hidden min-h-[280px] flex items-end border border-neutral-200 dark:border-[#222427]">
        <img src={BRAND_ASSETS.heroStage} alt="UMURUNDI ART TEAM" className="absolute inset-0 w-full h-full object-cover" />
        <div className="absolute inset-0 bg-gradient-to-t from-black/90 via-black/45 to-transparent" />
        <div className="relative z-10 p-6 lg:p-10 flex items-end gap-5">
          <img src={BRAND_ASSETS.logo} alt="Logo" className="w-16 h-16 lg:w-20 lg:h-20 rounded-xl border border-white/20 object-cover shrink-0" />
          <div className="text-white">
            <p className="text-xs text-neutral-300 mb-1">Ngozi, Burundi · Performance Artists</p>
            <h1 className="font-display text-3xl lg:text-4xl font-bold tracking-tight">UMURUNDI ART TEAM</h1>
            <p className="text-sm text-neutral-200 mt-1">
              Empowering Young Talents Through Art, Creativity and Culture.
            </p>
          </div>
        </div>
      </section>

      <div className="grid md:grid-cols-2 gap-6">
        <div className="p-6 rounded-xl bg-white dark:bg-[#121314] border border-neutral-200 dark:border-[#222427] space-y-3">
          <h2 className="font-display text-xl font-semibold">Our Mission</h2>
          <p className="text-sm text-neutral-600 dark:text-neutral-300 leading-relaxed">
            UMURUNDI ART TEAM is a youth-centered Burundian cultural collective uniting poets, slam performers, musicians, traditional and contemporary dancers, theatre actors, filmmakers, and visual artists under one structured creative ecosystem.
          </p>
          <p className="text-sm text-neutral-600 dark:text-neutral-300 leading-relaxed">
            We believe creative expression builds civic leadership, preserves heritage, and opens sustainable pathways for emerging artists across Burundi and East Africa.
          </p>
        </div>
        <div className="p-6 rounded-xl bg-white dark:bg-[#121314] border border-neutral-200 dark:border-[#222427] space-y-3">
          <h2 className="font-display text-xl font-semibold">Core Philosophy</h2>
          <ul className="space-y-2 text-sm text-neutral-700 dark:text-neutral-300">
            <li><strong>Art</strong> — Craftsmanship across stage, sound, and visual media.</li>
            <li><strong>Culture</strong> — Honoring Burundian heritage with modern voice.</li>
            <li><strong>Community</strong> — Mutual mentorship and inclusive belonging.</li>
            <li><strong>Innovation</strong> — Digital tools and bold storytelling formats.</li>
            <li><strong>Excellence</strong> — Disciplined rehearsal, governance, and impact.</li>
          </ul>
        </div>
      </div>

      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        {[
          { label: 'Slam & Spoken Word', img: BRAND_ASSETS.slamPoetry },
          { label: 'Heritage Dance', img: BRAND_ASSETS.danceTroupe },
          { label: 'Music Production', img: BRAND_ASSETS.musicStudio },
          { label: 'Visual Exhibitions', img: BRAND_ASSETS.artGallery },
        ].map((item) => (
          <button
            key={item.label}
            type="button"
            onClick={() => setActiveView('gallery')}
            className="relative aspect-[4/3] rounded-xl overflow-hidden text-left group"
          >
            <img src={item.img} alt={item.label} className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-200" />
            <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-transparent to-transparent" />
            <span className="absolute bottom-3 left-3 text-xs font-medium text-white">{item.label}</span>
          </button>
        ))}
      </div>

      <div className="pt-4 border-t border-neutral-200 dark:border-[#222427] flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs text-neutral-500">
        <span>Official Digital Platform · UMURUNDI ART MANAGER</span>
        <span>Software engineered by PEKDEV</span>
      </div>
    </div>
  );
}
