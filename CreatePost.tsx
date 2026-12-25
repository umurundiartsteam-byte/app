import { useEffect, useRef, useState } from 'react';
import { addDoc, collection, doc, serverTimestamp, updateDoc } from 'firebase/firestore';
import {
  FileText,
  Headphones,
  Image as ImageIcon,
  Save,
  Send,
  Upload,
  Video,
  X,
} from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { MEDIA_PRESETS } from '../../lib/assets';
import { pushNotification } from '../../lib/audit';
import { db } from '../../lib/firebase';
import { compressImageFile } from '../../lib/mediaUpload';
import {
  DEPARTMENTS,
  type MemberPublic,
  type OfflineDraftPost,
  type PostCategory,
  type PostItem,
  type PostType,
  type PostVisibility,
} from '../../lib/types';
import { MediaImage } from '../MediaImage';
import { Modal } from '../Modal';
import { extractHashtags, extractMentions, getSafeExternalUrl } from './textFormat';

export const ALL_POST_CATEGORIES: PostCategory[] = [
  'Slam',
  'Poetry',
  'Theatre',
  'Music',
  'Dance',
  'Visual Arts',
  'Community',
  'News',
  'Events',
  'Announcement',
  'Opportunities',
  'Official',
  'Partnership',
  'Creation',
];

const POST_TYPES: { id: PostType; label: string }[] = [
  { id: 'post', label: 'Update' },
  { id: 'photo', label: 'Photo' },
  { id: 'video', label: 'Video' },
  { id: 'audio', label: 'Audio' },
  { id: 'event', label: 'Event' },
  { id: 'announcement', label: 'Announcement' },
  { id: 'opportunity', label: 'Opportunity' },
  { id: 'partnership', label: 'Partnership' },
  { id: 'creation', label: 'Creation' },
  { id: 'document', label: 'Document' },
];

export interface CreatePostPreset {
  defaultCategory?: PostCategory;
  defaultDepartment?: string;
  defaultPostType?: PostType;
  defaultVisibility?: PostVisibility;
  editingPost?: PostItem | null;
  initialDraft?: OfflineDraftPost | null;
}

interface CreatePostProps {
  open: boolean;
  onClose: () => void;
  preset?: CreatePostPreset | null;
  membersDirectory?: MemberPublic[];
  onSaved?: (postId?: string) => void;
}

export function CreatePost({
  open,
  onClose,
  preset,
  membersDirectory = [],
  onSaved,
}: CreatePostProps) {
  const {
    user,
    profile,
    can,
    branding,
    isOnline,
    language,
    toast,
    saveOfflineDraft,
    removeOfflineDraft,
  } = useApp();
  const isFr = language === 'fr';

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const submittingRef = useRef(false);
  const canModerate = can('posts.moderate');
  const canAttachDoc = can('documents.create') || can('posts.moderate') || can('communications.create');

  const [postType, setPostType] = useState<PostType>('post');
  const [content, setContent] = useState('');
  const [category, setCategory] = useState<PostCategory>('Community');
  const [visibility, setVisibility] = useState<PostVisibility>('public');
  const [targetDepartment, setTargetDepartment] = useState<string>(DEPARTMENTS[0]);
  const [mediaUrls, setMediaUrls] = useState<string[]>([]);
  const [videoUrl, setVideoUrl] = useState('');
  const [audioUrl, setAudioUrl] = useState('');
  const [documentUrl, setDocumentUrl] = useState('');
  const [documentName, setDocumentName] = useState('');
  const [hashtagsRaw, setHashtagsRaw] = useState('UmurundiArtTeam');
  const [showPresets, setShowPresets] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  const editingPost = preset?.editingPost || null;
  const initialDraft = preset?.initialDraft || null;

  useEffect(() => {
    if (!open) return;
    if (editingPost) {
      setPostType(editingPost.postType || 'post');
      setContent(editingPost.content || '');
      setCategory(editingPost.category || 'Community');
      setVisibility(editingPost.visibility || 'public');
      setTargetDepartment(editingPost.targetDepartment || profile?.department || DEPARTMENTS[0]);
      const existingImgs = Array.from(
        new Set(
          [
            ...(Array.isArray(editingPost.mediaUrls) ? editingPost.mediaUrls : []),
            ...(editingPost.imageUrl ? [editingPost.imageUrl] : []),
          ].filter(Boolean)
        )
      );
      setMediaUrls(existingImgs);
      setVideoUrl(editingPost.videoUrl || '');
      setAudioUrl(editingPost.audioUrl || '');
      setDocumentUrl(editingPost.documentUrl || '');
      setDocumentName(editingPost.documentName || '');
      setHashtagsRaw((editingPost.hashtags || []).join(', '));
    } else if (initialDraft) {
      setPostType(initialDraft.postType || 'post');
      setContent(initialDraft.content || '');
      setCategory(initialDraft.category || 'Community');
      setVisibility(initialDraft.visibility || 'public');
      setTargetDepartment(initialDraft.targetDepartment || profile?.department || DEPARTMENTS[0]);
      setMediaUrls(
        initialDraft.mediaUrls?.length
          ? initialDraft.mediaUrls
          : initialDraft.imageUrl
            ? [initialDraft.imageUrl]
            : []
      );
      setVideoUrl(initialDraft.videoUrl || '');
      setAudioUrl(initialDraft.audioUrl || '');
      setDocumentUrl(initialDraft.documentUrl || '');
      setDocumentName(initialDraft.documentName || '');
      setHashtagsRaw((initialDraft.hashtags || []).join(', '));
    } else {
      setPostType(preset?.defaultPostType || 'post');
      setContent('');
      setCategory(preset?.defaultCategory || 'Community');
      setVisibility(preset?.defaultVisibility || (preset?.defaultDepartment ? 'department' : 'public'));
      setTargetDepartment(preset?.defaultDepartment || profile?.department || DEPARTMENTS[0]);
      setMediaUrls([]);
      setVideoUrl('');
      setAudioUrl('');
      setDocumentUrl('');
      setDocumentName('');
      setHashtagsRaw('UmurundiArtTeam, BurundiCulture');
    }
    setShowPresets(false);
  }, [open, editingPost, initialDraft, preset, profile?.department]);

  const handleFiles = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files || []);
    if (!files.length) return;
    const remainingSlots = Math.max(0, 4 - mediaUrls.length);
    if (remainingSlots === 0) {
      toast('Maximum 4 photos per post', 'info');
      e.target.value = '';
      return;
    }
    setUploading(true);
    try {
      const added: string[] = [];
      for (const file of files.slice(0, remainingSlots)) {
        // Compress strictly to stay safely under Firestore 1 MiB document limit even with 4 photos
        const compressed = await compressImageFile(file, 900, 140000);
        added.push(compressed);
      }
      setMediaUrls((prev) => [...prev, ...added].slice(0, 4));
      toast(`${added.length} photo${added.length > 1 ? 's' : ''} added`, 'success');
    } catch (err) {
      toast(err instanceof Error ? err.message : 'Unable to process photo', 'error');
    } finally {
      setUploading(false);
      e.target.value = '';
    }
  };

  const togglePreset = (url: string) => {
    setMediaUrls((prev) => {
      if (prev.includes(url)) return prev.filter((x) => x !== url);
      if (prev.length >= 4) {
        toast('Maximum 4 photos per post', 'info');
        return prev;
      }
      return [...prev, url];
    });
  };

  const handleSaveDraft = () => {
    if (!content.trim()) {
      toast('Write something before saving a draft', 'info');
      return;
    }
    const hashtags = extractHashtags(content, hashtagsRaw);
    saveOfflineDraft({
      content: content.trim().slice(0, 2000),
      category,
      visibility,
      imageUrl: mediaUrls[0] || '',
      mediaUrls,
      videoUrl: getSafeExternalUrl(videoUrl) || '',
      audioUrl: getSafeExternalUrl(audioUrl) || '',
      documentUrl: canAttachDoc ? getSafeExternalUrl(documentUrl) || '' : '',
      documentName: canAttachDoc ? documentName.trim().slice(0, 140) : '',
      targetDepartment: visibility === 'department' ? targetDepartment : '',
      postType,
      mentions: extractMentions(content),
      hashtags,
    });
    onClose();
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submittingRef.current) return;
    if (!user) {
      toast('Please sign in to publish', 'info');
      return;
    }
    const cleanContent = content.trim();
    if (!cleanContent) return;

    if (postType === 'photo' && mediaUrls.length === 0) {
      toast(
        isFr
          ? 'Veuillez importer au moins une photo pour cette publication.'
          : 'Please import at least one photo for this photo post.',
        'error'
      );
      fileInputRef.current?.click();
      return;
    }

    const safeVideo = videoUrl.trim() ? getSafeExternalUrl(videoUrl) : '';
    if (videoUrl.trim() && !safeVideo) {
      toast('Video URL must start with https://', 'error');
      return;
    }
    const safeAudio = audioUrl.trim() ? getSafeExternalUrl(audioUrl) : '';
    if (audioUrl.trim() && !safeAudio) {
      toast('Audio URL must start with https://', 'error');
      return;
    }
    const safeDoc = canAttachDoc && documentUrl.trim() ? getSafeExternalUrl(documentUrl) : '';
    if (canAttachDoc && documentUrl.trim() && !safeDoc) {
      toast('Document URL must start with https://', 'error');
      return;
    }

    const hashtags = extractHashtags(cleanContent, hashtagsRaw);
    const mentions = extractMentions(cleanContent);

    if (!isOnline && !editingPost) {
      handleSaveDraft();
      return;
    }

    submittingRef.current = true;
    setSubmitting(true);
    try {
      const payload = {
        content: cleanContent.slice(0, 2000),
        category,
        visibility,
        imageUrl: mediaUrls[0] || '',
        mediaUrls: mediaUrls.slice(0, 4),
        videoUrl: safeVideo || '',
        audioUrl: safeAudio || '',
        documentUrl: safeDoc || '',
        documentName: safeDoc ? documentName.trim().slice(0, 140) : '',
        mentions,
        targetDepartment: visibility === 'department' ? targetDepartment : '',
        postType,
        hashtags,
        updatedAt: serverTimestamp(),
      };

      if (editingPost) {
        await updateDoc(doc(db, 'posts', editingPost.id), payload);
        toast('Publication updated', 'success');
        onSaved?.(editingPost.id);
      } else {
        const isOfficial = (category === 'Official' || postType === 'announcement') && canModerate;
        const needsApproval =
          (category === 'Official' || category === 'Announcement') && !canModerate;
        const authorName = profile?.displayName || user.displayName || 'Umurundi Member';
        const ref = await addDoc(collection(db, 'posts'), {
          ...payload,
          authorUid: user.uid,
          authorName: authorName.slice(0, 100),
          authorDiscipline: (profile?.discipline || category).slice(0, 60),
          authorPhotoUrl: profile?.photoUrl || branding.logoUrl,
          isOfficial,
          approvalStatus: needsApproval ? 'pending' : 'approved',
          likesCount: 0,
          commentsCount: 0,
          sharesCount: 0,
          createdAt: serverTimestamp(),
        });

        if (initialDraft) {
          removeOfflineDraft(initialDraft.localId);
        }

        // Dispatch mention & department notifications
        if (mentions.length > 0 && membersDirectory.length > 0) {
          const notified = new Set<string>([user.uid]);
          for (const handle of mentions) {
            const match = membersDirectory.find(
              (m) =>
                (m.username && m.username.toLowerCase() === handle) ||
                m.displayName.toLowerCase().replace(/\s+/g, '') === handle
            );
            if (match && !notified.has(match.uid)) {
              notified.add(match.uid);
              void pushNotification({
                recipientUid: match.uid,
                actorName: authorName,
                type: 'mention',
                title: 'You were mentioned in a post',
                body: `${authorName}: ${cleanContent.slice(0, 110)}`,
                targetView: 'community',
              });
            }
          }
        }

        toast(
          needsApproval
            ? 'Submitted! Pending moderation for Official status.'
            : 'Published to News Feed',
          'success'
        );
        onSaved?.(ref.id);
      }
      onClose();
    } catch {
      toast('Failed to publish. Saved or check your permissions.', 'error');
    } finally {
      submittingRef.current = false;
      setSubmitting(false);
    }
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={editingPost ? 'Edit Publication' : 'Create Post'}
      maxWidthClass="max-w-xl"
    >
      <form onSubmit={(e) => void handleSubmit(e)} className="space-y-4">
        {/* Post Type Selector */}
        <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
          {POST_TYPES.filter((pt) => pt.id !== 'document' || canAttachDoc).map((pt) => (
            <button
              key={pt.id}
              type="button"
              onClick={() => {
                setPostType(pt.id);
                if (pt.id === 'event') setCategory('Events');
                if (pt.id === 'announcement') setCategory('Announcement');
                if (pt.id === 'opportunity') setCategory('Opportunities');
                if (pt.id === 'partnership') setCategory('Partnership');
                if (pt.id === 'creation') setCategory('Creation');
                if (pt.id === 'audio') setCategory('Music');
              }}
              className={`px-3 py-1.5 rounded-lg text-xs font-medium whitespace-nowrap shrink-0 transition-colors ${
                postType === pt.id
                  ? 'bg-[#C92335] text-white'
                  : 'bg-neutral-100 dark:bg-[#191B1E] text-neutral-600 dark:text-neutral-300'
              }`}
            >
              {pt.label}
            </button>
          ))}
        </div>

        {/* Main text */}
        <textarea
          required
          rows={4}
          maxLength={2000}
          value={content}
          onChange={(e) => setContent(e.target.value)}
          placeholder="Share an artistic update, announce an event, drop a poem, or @mention a teammate..."
          className="w-full rounded-xl border border-neutral-300 dark:border-neutral-700 bg-neutral-50 dark:bg-[#191B1E] p-3.5 text-sm leading-relaxed"
        />

        {/* Photo Upload & Selected Grid */}
        <div className="space-y-2.5">
          <div className="flex items-center justify-between gap-2 flex-wrap">
            <span className="text-xs font-medium text-neutral-600 dark:text-neutral-300">
              {isFr ? 'Photos' : 'Photos'} ({mediaUrls.length}/4)
              {postType === 'photo' && (
                <span className="ml-1.5 text-[#C92335] font-semibold">
                  * {isFr ? 'Import obligatoire' : 'Required'}
                </span>
              )}
            </span>
            <div className="flex items-center gap-2">
              <input
                ref={fileInputRef}
                type="file"
                accept="image/*"
                multiple
                onChange={(e) => void handleFiles(e)}
                className="hidden"
              />
              <button
                type="button"
                disabled={uploading || mediaUrls.length >= 4}
                onClick={() => fileInputRef.current?.click()}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#168447] hover:bg-[#176B42] text-white text-xs font-medium disabled:opacity-50"
              >
                <Upload className="w-3.5 h-3.5" />
                {uploading
                  ? isFr
                    ? 'Chargement...'
                    : 'Processing...'
                  : isFr
                    ? 'Importer photo'
                    : 'Import Photo'}
              </button>
              <button
                type="button"
                onClick={() => setShowPresets((v) => !v)}
                className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-neutral-300 dark:border-neutral-700 text-xs font-medium hover:bg-neutral-100 dark:hover:bg-[#191B1E]"
              >
                <ImageIcon className="w-3.5 h-3.5" />
                {isFr ? 'Galerie' : 'Gallery Presets'}
              </button>
            </div>
          </div>

          {/* Prominent direct dropzone when empty */}
          {mediaUrls.length === 0 && (
            <button
              type="button"
              disabled={uploading}
              onClick={() => fileInputRef.current?.click()}
              className={`w-full py-5 px-4 rounded-xl border-2 border-dashed flex flex-col items-center justify-center gap-1.5 text-center transition-colors ${
                postType === 'photo'
                  ? 'border-[#C92335]/60 bg-[#C92335]/5 hover:bg-[#C92335]/10 text-[#C92335]'
                  : 'border-neutral-300 dark:border-neutral-700 bg-neutral-50 dark:bg-[#17191C] hover:border-[#168447] text-neutral-500'
              }`}
            >
              <Upload className="w-5 h-5" />
              <span className="text-xs font-semibold">
                {isFr
                  ? 'Cliquez pour importer une photo depuis votre appareil'
                  : 'Click to import a photo from your device'}
              </span>
              <span className="text-[11px] opacity-80">
                {postType === 'photo'
                  ? isFr
                    ? 'Obligatoire pour publier un contenu photo (max 4 photos).'
                    : 'Required to publish a photo post (up to 4 photos).'
                  : isFr
                    ? 'JPEG, PNG ou WebP — compressé automatiquement.'
                    : 'JPEG, PNG, or WebP — auto-compressed for fast loading.'}
              </span>
            </button>
          )}

          {showPresets && (
            <div className="grid grid-cols-5 gap-2">
              {MEDIA_PRESETS.map((p) => (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => togglePreset(p.url)}
                  className={`aspect-square rounded-lg overflow-hidden border-2 ${
                    mediaUrls.includes(p.url) ? 'border-[#C92335]' : 'border-transparent'
                  }`}
                >
                  <img src={p.url} alt={p.label} className="w-full h-full object-cover" />
                </button>
              ))}
            </div>
          )}

          {mediaUrls.length > 0 && (
            <div className="grid grid-cols-4 gap-2">
              {mediaUrls.map((url, idx) => (
                <div key={idx} className="relative aspect-square rounded-lg overflow-hidden bg-black">
                  <MediaImage src={url} alt={`Upload ${idx + 1}`} className="w-full h-full object-cover" />
                  <button
                    type="button"
                    onClick={() => setMediaUrls((prev) => prev.filter((_, i) => i !== idx))}
                    aria-label="Remove photo"
                    className="absolute top-1 right-1 w-5 h-5 rounded-full bg-black/70 text-white flex items-center justify-center"
                  >
                    <X className="w-3 h-3" />
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Optional Video / Audio / Document URLs */}
        <div className="space-y-2.5 pt-2 border-t border-neutral-200 dark:border-[#222427]">
          <div className="flex items-center gap-2">
            <Video className="w-4 h-4 text-[#C92335] shrink-0" />
            <input
              type="url"
              value={videoUrl}
              onChange={(e) => setVideoUrl(e.target.value)}
              placeholder="Optional YouTube or video URL (https://...)"
              className="flex-1 rounded-lg border border-neutral-300 dark:border-neutral-700 bg-neutral-50 dark:bg-[#191B1E] px-3 py-2 text-xs"
            />
          </div>
          <div className="flex items-center gap-2">
            <Headphones className="w-4 h-4 text-[#168447] shrink-0" />
            <input
              type="url"
              value={audioUrl}
              onChange={(e) => setAudioUrl(e.target.value)}
              placeholder="Optional audio / music track URL (https://...)"
              className="flex-1 rounded-lg border border-neutral-300 dark:border-neutral-700 bg-neutral-50 dark:bg-[#191B1E] px-3 py-2 text-xs"
            />
          </div>
          {canAttachDoc && (
            <div className="grid sm:grid-cols-2 gap-2">
              <div className="flex items-center gap-2">
                <FileText className="w-4 h-4 text-neutral-500 shrink-0" />
                <input
                  type="url"
                  value={documentUrl}
                  onChange={(e) => setDocumentUrl(e.target.value)}
                  placeholder="Document URL (https://...)"
                  className="flex-1 rounded-lg border border-neutral-300 dark:border-neutral-700 bg-neutral-50 dark:bg-[#191B1E] px-3 py-2 text-xs"
                />
              </div>
              <input
                type="text"
                value={documentName}
                onChange={(e) => setDocumentName(e.target.value)}
                placeholder="Document title (optional)"
                maxLength={140}
                className="rounded-lg border border-neutral-300 dark:border-neutral-700 bg-neutral-50 dark:bg-[#191B1E] px-3 py-2 text-xs"
              />
            </div>
          )}
        </div>

        {/* Category, Audience, Department, Hashtags */}
        <div className="grid sm:grid-cols-2 gap-3">
          <div>
            <label className="block text-[11px] font-medium text-neutral-500 mb-1">Category</label>
            <select
              value={category}
              onChange={(e) => setCategory(e.target.value as PostCategory)}
              className="w-full rounded-lg border border-neutral-300 dark:border-neutral-700 bg-neutral-50 dark:bg-[#191B1E] px-3 py-2 text-xs"
            >
              {ALL_POST_CATEGORIES.map((cat) => (
                <option key={cat} value={cat}>
                  {cat}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-[11px] font-medium text-neutral-500 mb-1">Audience</label>
            <select
              value={visibility}
              onChange={(e) => setVisibility(e.target.value as PostVisibility)}
              className="w-full rounded-lg border border-neutral-300 dark:border-neutral-700 bg-neutral-50 dark:bg-[#191B1E] px-3 py-2 text-xs"
            >
              <option value="public">Public (Everyone)</option>
              <option value="members">Members Only</option>
              <option value="department">Specific Department</option>
              <option value="private">Private (Only Me)</option>
            </select>
          </div>
        </div>

        {visibility === 'department' && (
          <div>
            <label className="block text-[11px] font-medium text-neutral-500 mb-1">Target Department</label>
            <select
              value={targetDepartment}
              onChange={(e) => setTargetDepartment(e.target.value)}
              className="w-full rounded-lg border border-neutral-300 dark:border-neutral-700 bg-neutral-50 dark:bg-[#191B1E] px-3 py-2 text-xs"
            >
              {DEPARTMENTS.map((dept) => (
                <option key={dept} value={dept}>
                  {dept}
                </option>
              ))}
            </select>
          </div>
        )}

        <div>
          <label className="block text-[11px] font-medium text-neutral-500 mb-1">
            Hashtags (comma separated — #tags in text are added automatically)
          </label>
          <input
            type="text"
            value={hashtagsRaw}
            onChange={(e) => setHashtagsRaw(e.target.value)}
            placeholder="UmurundiArtTeam, SlamBurundi, Ngozi"
            className="w-full rounded-lg border border-neutral-300 dark:border-neutral-700 bg-neutral-50 dark:bg-[#191B1E] px-3 py-2 text-xs"
          />
        </div>

        {/* Footer */}
        <div className="flex items-center justify-between gap-2 pt-2 border-t border-neutral-200 dark:border-[#222427]">
          {!editingPost ? (
            <button
              type="button"
              onClick={handleSaveDraft}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-medium border border-neutral-300 dark:border-neutral-700 hover:bg-neutral-100 dark:hover:bg-[#191B1E]"
            >
              <Save className="w-3.5 h-3.5" />
              Save Draft
            </button>
          ) : (
            <span />
          )}

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 text-xs font-medium rounded-lg border border-neutral-300 dark:border-neutral-700"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={!content.trim() || submitting || uploading}
              className="inline-flex items-center gap-1.5 px-5 py-2 rounded-lg text-xs font-semibold bg-[#C92335] hover:bg-[#B51F2C] text-white disabled:opacity-50"
            >
              <Send className="w-3.5 h-3.5" />
              {submitting ? 'Publishing...' : editingPost ? 'Save Changes' : 'Publish'}
            </button>
          </div>
        </div>
      </form>
    </Modal>
  );
}
