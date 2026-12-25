import { Globe, Moon, Sun } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { useApp } from '../context/AppContext';
import { BRAND_ASSETS } from '../lib/assets';
import { AuthForm } from './AuthForm';

export function AuthGate() {
  const { t } = useTranslation();
  const {
    language,
    changeLanguage,
    theme,
    toggleTheme,
    setPublicPreviewMode,
  } = useApp();

  return (
    <div className="min-h-screen flex flex-col bg-[#F6F6F5] dark:bg-[#080909] text-[#111213] dark:text-white">
      {/* Clean 3-Zone Top Bar */}
      <header className="h-16 px-5 lg:px-10 flex items-center justify-between gap-6 border-b border-neutral-200 dark:border-[#1E2023] shrink-0">
        <span className="font-display text-lg font-bold tracking-tight whitespace-nowrap shrink-0">
          UMURUNDI ART TEAM
        </span>
        <div className="flex items-center gap-3 shrink-0">
          <div className="flex items-center gap-1 bg-neutral-200/70 dark:bg-[#16181A] rounded-md p-0.5">
            {(['en', 'fr', 'rn'] as const).map((lng) => (
              <button
                key={lng}
                type="button"
                onClick={() => changeLanguage(lng)}
                className={`px-2.5 py-1 text-xs font-medium rounded uppercase transition-colors ${
                  language === lng
                    ? 'bg-white dark:bg-[#2A2D32] text-neutral-900 dark:text-white'
                    : 'text-neutral-600 dark:text-neutral-400 hover:text-neutral-900 dark:hover:text-white'
                }`}
              >
                {lng}
              </button>
            ))}
          </div>
          <button
            type="button"
            onClick={toggleTheme}
            aria-label="Toggle theme"
            className="w-9 h-9 flex items-center justify-center rounded-lg border border-neutral-300 dark:border-neutral-800 text-neutral-700 dark:text-neutral-200 hover:bg-neutral-200/60 dark:hover:bg-neutral-800 transition-colors"
          >
            {theme === 'dark' ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
          </button>
        </div>
      </header>

      {/* Main Split Editorial Hero */}
      <main className="flex-1 grid lg:grid-cols-12 items-stretch">
        <div className="lg:col-span-5 flex flex-col justify-center px-6 py-10 lg:px-12 lg:py-12">
          <img
            src={BRAND_ASSETS.logo}
            alt="Official UMURUNDI ART TEAM Crest"
            className="w-14 h-14 rounded-xl object-cover border border-neutral-300 dark:border-neutral-800 mb-5"
          />
          <p className="text-xs font-medium text-[#C92335] dark:text-[#E54B5C] mb-2">
            Ngozi, Burundi · {t('brand.tagline')}
          </p>
          <h1 className="font-display text-3xl sm:text-4xl font-bold tracking-tight leading-[1.1] mb-3">
            {t('brand.app')}
          </h1>
          <p className="text-sm text-neutral-600 dark:text-neutral-300 leading-relaxed max-w-md mb-6">
            {t('brand.slogan')}
          </p>

          <div className="max-w-md bg-white dark:bg-[#121314] border border-neutral-200 dark:border-[#222427] rounded-2xl p-5 shadow-xs">
            <AuthForm />
          </div>

          <button
            type="button"
            onClick={() => setPublicPreviewMode(true)}
            className="mt-4 max-w-md inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-lg text-sm font-medium border border-neutral-300 dark:border-neutral-700 hover:bg-neutral-200/60 dark:hover:bg-neutral-900 transition-colors"
          >
            <Globe className="w-4 h-4" />
            <span>Explore Public Showcase</span>
          </button>

          <div className="mt-6 pt-5 border-t border-neutral-200 dark:border-[#1E2023] max-w-md space-y-1 text-xs text-neutral-500 dark:text-neutral-400">
            <p>{t('brand.philosophy')}</p>
            <p>{t('brand.credit')}</p>
          </div>
        </div>

        <div className="lg:col-span-7 relative min-h-[340px] lg:min-h-0 overflow-hidden bg-[#080909]">
          <img
            src={BRAND_ASSETS.heroStage}
            alt="Umurundi Art Team live stage performance in Bujumbura"
            className="w-full h-full object-cover"
          />
          <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-black/20 to-transparent" />
          <div className="absolute bottom-6 left-6 right-6 grid grid-cols-3 gap-3 max-w-xl">
            {[
              { label: 'Slam & Poetry', img: BRAND_ASSETS.slamPoetry },
              { label: 'Dance Fusion', img: BRAND_ASSETS.danceTroupe },
              { label: 'Studio Music', img: BRAND_ASSETS.musicStudio },
            ].map((item) => (
              <div
                key={item.label}
                className="relative aspect-[4/3] rounded-lg overflow-hidden border border-white/15"
              >
                <img
                  src={item.img}
                  alt={item.label}
                  className="w-full h-full object-cover"
                />
                <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-transparent to-transparent" />
                <span className="absolute bottom-2 left-2.5 text-[11px] font-medium text-white">
                  {item.label}
                </span>
              </div>
            ))}
          </div>
        </div>
      </main>
    </div>
  );
}
