import { useEffect, useRef, useState } from 'react';
import { ArrowRight, Camera } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { compressImageFile } from '../lib/mediaUpload';
import { DISCIPLINES } from '../lib/types';

interface AuthFormProps {
  initialTab?: 'signin' | 'register' | 'reset';
}

export function AuthForm({ initialTab = 'signin' }: AuthFormProps) {
  const { signInGoogle, signInEmail, signUpEmail, resetPasswordEmail, toast } = useApp();
  const avatarRef = useRef<HTMLInputElement | null>(null);

  const [tab, setTab] = useState<'signin' | 'register' | 'reset'>(initialTab);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [fullName, setFullName] = useState('');
  const [username, setUsername] = useState('');
  const [phone, setPhone] = useState('');
  const [discipline, setDiscipline] = useState<string>(DISCIPLINES[0]);
  const [bio, setBio] = useState('');
  const [photoUrl, setPhotoUrl] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    setTab(initialTab);
  }, [initialTab]);

  const handleAvatar = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const compressed = await compressImageFile(file, 480, 120000);
      setPhotoUrl(compressed);
      toast('Profile photo ready', 'success');
    } catch (err) {
      toast(err instanceof Error ? err.message : 'Unable to process photo', 'error');
    } finally {
      e.target.value = '';
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (busy) return;
    setBusy(true);
    try {
      if (tab === 'signin') {
        await signInEmail(email, password);
      } else if (tab === 'register') {
        if (!fullName.trim() || !username.trim()) {
          toast('Please enter your full name and username', 'info');
          setBusy(false);
          return;
        }
        await signUpEmail({
          fullName,
          username,
          email,
          password,
          phone,
          discipline,
          bio,
          photoUrl,
        });
      } else {
        await resetPasswordEmail(email);
        setTab('signin');
      }
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-4">
      {/* Mode tabs */}
      <div className="grid grid-cols-3 gap-1 p-1 rounded-xl bg-neutral-100 dark:bg-[#17191C]">
        {([
          { id: 'signin', label: 'Sign In' },
          { id: 'register', label: 'Create Account' },
          { id: 'reset', label: 'Reset' },
        ] as const).map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => setTab(t.id)}
            className={`py-2 text-xs font-semibold rounded-lg transition-colors ${
              tab === t.id
                ? 'bg-white dark:bg-[#26292E] text-neutral-900 dark:text-white shadow-xs'
                : 'text-neutral-500 hover:text-neutral-900 dark:hover:text-white'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      <form onSubmit={(e) => void handleSubmit(e)} className="space-y-3">
        {tab === 'register' && (
          <>
            <div className="flex items-center gap-3">
              <div className="w-12 h-12 rounded-full overflow-hidden bg-neutral-200 dark:bg-[#1E2024] border border-neutral-300 dark:border-neutral-700 shrink-0 flex items-center justify-center">
                {photoUrl ? (
                  <img src={photoUrl} alt="Avatar preview" className="w-full h-full object-cover" />
                ) : (
                  <Camera className="w-4 h-4 text-neutral-400" />
                )}
              </div>
              <div>
                <input ref={avatarRef} type="file" accept="image/*" onChange={(e) => void handleAvatar(e)} className="hidden" />
                <button
                  type="button"
                  onClick={() => avatarRef.current?.click()}
                  className="text-xs font-medium text-[#168447] hover:underline"
                >
                  {photoUrl ? 'Change profile photo' : 'Upload profile photo (optional)'}
                </button>
                <p className="text-[11px] text-neutral-500">Compressed automatically for fast mobile loading.</p>
              </div>
            </div>

            <div className="grid sm:grid-cols-2 gap-2.5">
              <input
                type="text"
                required
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                placeholder="Full name"
                className="w-full rounded-lg border border-neutral-300 dark:border-neutral-700 bg-neutral-50 dark:bg-[#191B1E] px-3 py-2 text-sm"
              />
              <input
                type="text"
                required
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                placeholder="@username"
                className="w-full rounded-lg border border-neutral-300 dark:border-neutral-700 bg-neutral-50 dark:bg-[#191B1E] px-3 py-2 text-sm"
              />
            </div>

            <div className="grid sm:grid-cols-2 gap-2.5">
              <input
                type="text"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="Phone (optional, private)"
                className="w-full rounded-lg border border-neutral-300 dark:border-neutral-700 bg-neutral-50 dark:bg-[#191B1E] px-3 py-2 text-sm"
              />
              <select
                value={discipline}
                onChange={(e) => setDiscipline(e.target.value)}
                className="w-full rounded-lg border border-neutral-300 dark:border-neutral-700 bg-neutral-50 dark:bg-[#191B1E] px-3 py-2 text-sm"
              >
                {DISCIPLINES.map((d) => (
                  <option key={d} value={d}>
                    {d}
                  </option>
                ))}
              </select>
            </div>
          </>
        )}

        <input
          type="email"
          required
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          placeholder="Email address"
          className="w-full rounded-lg border border-neutral-300 dark:border-neutral-700 bg-neutral-50 dark:bg-[#191B1E] px-3 py-2.5 text-sm"
        />

        {tab !== 'reset' && (
          <input
            type="password"
            required
            minLength={6}
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            placeholder={tab === 'register' ? 'Create password (min 6 chars)' : 'Password'}
            className="w-full rounded-lg border border-neutral-300 dark:border-neutral-700 bg-neutral-50 dark:bg-[#191B1E] px-3 py-2.5 text-sm"
          />
        )}

        {tab === 'register' && (
          <textarea
            rows={2}
            maxLength={300}
            value={bio}
            onChange={(e) => setBio(e.target.value)}
            placeholder="Short biography (optional)"
            className="w-full rounded-lg border border-neutral-300 dark:border-neutral-700 bg-neutral-50 dark:bg-[#191B1E] p-3 text-sm"
          />
        )}

        <button
          type="submit"
          disabled={busy}
          className="w-full inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-lg text-sm font-semibold bg-[#C92335] hover:bg-[#B51F2C] text-white transition-colors disabled:opacity-50"
        >
          <span>
            {busy
              ? 'Please wait...'
              : tab === 'signin'
                ? 'Sign In'
                : tab === 'register'
                  ? 'Create Account'
                  : 'Send Reset Link'}
          </span>
          <ArrowRight className="w-4 h-4" />
        </button>

        {tab === 'signin' && (
          <button
            type="button"
            onClick={() => setTab('reset')}
            className="w-full text-center text-xs text-neutral-500 hover:text-[#C92335]"
          >
            Forgot your password?
          </button>
        )}
      </form>

      <div className="relative flex items-center py-1">
        <div className="flex-1 border-t border-neutral-200 dark:border-neutral-800" />
        <span className="px-3 text-[11px] text-neutral-400">OR</span>
        <div className="flex-1 border-t border-neutral-200 dark:border-neutral-800" />
      </div>

      <button
        type="button"
        onClick={() => void signInGoogle()}
        className="w-full inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-lg text-sm font-medium border border-neutral-300 dark:border-neutral-700 hover:bg-neutral-100 dark:hover:bg-[#191B1E] transition-colors"
      >
        Continue with Google
      </button>

      {tab === 'register' && (
        <p className="text-[11px] text-neutral-500 text-center leading-relaxed">
          New accounts start as pending visitors until approved by UMURUNDI ART TEAM leadership.
        </p>
      )}
    </div>
  );
}
