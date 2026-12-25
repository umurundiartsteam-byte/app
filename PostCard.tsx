import { useState } from 'react';
import { addDoc, collection, deleteDoc, doc, serverTimestamp, updateDoc } from 'firebase/firestore';
import {
  BadgeCheck,
  Bookmark,
  Building2,
  Edit3,
  Flag,
  Globe,
  Lock,
  MessageCircle,
  Trash2,
  Users,
} from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { BRAND_ASSETS } from '../../lib/assets';
import { db } from '../../lib/firebase';
import type { MemberPublic, PostItem } from '../../lib/types';
import { MediaImage } from '../MediaImage';
import { Modal } from '../Modal';
import { CommentSection } from './CommentSection';
import { LikeButton } from './LikeButton';
import { MediaGallery } from './MediaGallery';
import { ShareButton } from './ShareButton';
import { formatRelativeDate, renderRichPostText } from './textFormat';

interface PostCardProps {
  post: PostItem;
  liked: boolean;
  bookmarked: boolean;
  highlighted?: boolean;
  membersDirectory?: MemberPublic[];
  onToggleLike: (postId: string, nextLiked: boolean) => void;
  onToggleBookmark: (postId: string) => void;
  onCommentCountChange: (postId: string, delta: number) => void;
  onShareBump: (postId: string) => void;
  onEdit?: (post: PostItem) => void;
  onDeleted?: (postId: string) => void;
  onHashtagClick?: (tag: string) => void;
  onAuthorClick?: (authorUid: string) => void;
}

const REPORT_REASONS = [
  'Spam or misleading content',
  'Harassment or hate speech',
  'Inappropriate media',
  'Impersonation or false official notice',
  'Copyright violation',
  'Other',
];

export function PostCard({
  post,
  liked,
  bookmarked,
  highlighted = false,
  membersDirectory = [],
  onToggleLike,
  onToggleBookmark,
  onCommentCountChange,
  onShareBump,
  onEdit,
  onDeleted,
  onHashtagClick,
  onAuthorClick,
}: PostCardProps) {
  const { user, profile, can, language, toast } = useApp();
  const commentLabel = language === 'fr' ? 'Commenter' : language === 'rn' ? 'Vuga' : 'Comment';
  const [commentsOpen, setCommentsOpen] = useState(false);
  const [reportOpen, setReportOpen] = useState(false);
  const [reportReason, setReportReason] = useState(REPORT_REASONS[0]);
  const [reportDetails, setReportDetails] = useState('');
  const [submittingReport, setSubmittingReport] = useState(false);

  const isOwner = user?.uid === post.authorUid;
  const canModerate = can('posts.moderate');
  const canEdit = isOwner || can('posts.update_any');
  const canDelete = isOwner || can('posts.delete_any') || canModerate;

  const audienceMeta = (() => {
    switch (post.visibility) {
      case 'members':
        return { label: 'Members', icon: Users };
      case 'private':
        return { label: 'Private', icon: Lock };
      case 'department':
        return { label: post.targetDepartment || 'Department', icon: Building2 };
      default:
        return { label: 'Public', icon: Globe };
    }
  })();
  const AudienceIcon = audienceMeta.icon;

  const handleDelete = async () => {
    try {
      await deleteDoc(doc(db, 'posts', post.id));
      onDeleted?.(post.id);
      toast('Publication removed', 'info');
    } catch {
      toast('Could not remove publication', 'error');
    }
  };

  const handleToggleOfficial = async () => {
    if (!canModerate) return;
    try {
      const nextOfficial = !post.isOfficial;
      await updateDoc(doc(db, 'posts', post.id), {
        isOfficial: nextOfficial,
        approvalStatus: 'approved',
        updatedAt: serverTimestamp(),
      });
      toast(nextOfficial ? 'Marked as Official Announcement' : 'Official badge removed', 'success');
    } catch {
      toast('Could not update approval status', 'error');
    }
  };

  const handleReportSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) {
      toast('Please sign in to report content', 'info');
      return;
    }
    setSubmittingReport(true);
    try {
      await addDoc(collection(db, 'content_reports'), {
        targetType: 'post',
        postId: post.id,
        reporterUid: user.uid,
        reporterName: (profile?.displayName || user.displayName || 'Member').slice(0, 100),
        reason: reportReason,
        details: reportDetails.trim().slice(0, 500),
        targetSnippet: post.content.slice(0, 260),
        status: 'open',
        createdAt: serverTimestamp(),
      });
      setReportOpen(false);
      setReportDetails('');
      toast('Report sent to moderation team', 'success');
    } catch {
      toast('Could not submit report. Please try again.', 'error');
    } finally {
      setSubmittingReport(false);
    }
  };

  return (
    <article
      id={`post-${post.id}`}
      className={`bg-white dark:bg-[#121314] border rounded-2xl p-3.5 sm:p-5 space-y-3 sm:space-y-3.5 transition-colors min-w-0 overflow-hidden ${
        highlighted
          ? 'border-[#C92335] ring-2 ring-[#C92335]/20'
          : 'border-neutral-200 dark:border-[#222427]'
      }`}
    >
      {/* Header */}
      <div className="flex items-start justify-between gap-2 sm:gap-3 min-w-0">
        <button
          type="button"
          onClick={() => onAuthorClick?.(post.authorUid)}
          className="flex items-center gap-3 min-w-0 text-left group"
        >
          <MediaImage
            src={post.authorPhotoUrl || BRAND_ASSETS.logo}
            alt={post.authorName}
            className="w-10 h-10 rounded-full object-cover border border-neutral-200 dark:border-neutral-800 shrink-0"
          />
          <div className="min-w-0">
            <div className="flex items-center gap-1.5 flex-wrap">
              <span className="text-sm font-semibold text-neutral-900 dark:text-white group-hover:text-[#C92335] transition-colors truncate">
                {post.authorName}
              </span>
              {post.isOfficial && (
                <span className="inline-flex items-center gap-0.5 text-[11px] font-medium text-[#168447] dark:text-[#44B878]">
                  <BadgeCheck className="w-3.5 h-3.5" />
                  Official
                </span>
              )}
              {post.approvalStatus === 'pending' && (
                <span className="text-[11px] font-medium text-amber-600 dark:text-amber-400">
                  · Pending review
                </span>
              )}
            </div>
            <div className="flex items-center gap-1.5 text-[11px] text-neutral-500 dark:text-neutral-400 flex-wrap">
              <span>{post.authorDiscipline || post.category}</span>
              <span>·</span>
              <span>{formatRelativeDate(post.createdAt)}</span>
              <span>·</span>
              <span className="inline-flex items-center gap-1">
                <AudienceIcon className="w-3 h-3" />
                {audienceMeta.label}
              </span>
            </div>
          </div>
        </button>

        <div className="flex items-center gap-0.5 sm:gap-1 shrink-0">
          <span className="hidden min-[400px]:inline-block px-2 py-0.5 rounded-md text-[11px] font-medium bg-neutral-100 dark:bg-[#1A1D21] text-neutral-600 dark:text-neutral-300 max-w-[100px] truncate">
            {post.category}
          </span>
          {canModerate && (
            <button
              type="button"
              onClick={() => void handleToggleOfficial()}
              title={post.isOfficial ? 'Remove Official badge' : 'Approve as Official'}
              className={`p-1.5 rounded-lg ${
                post.isOfficial
                  ? 'text-[#168447]'
                  : 'text-neutral-400 hover:text-[#168447]'
              }`}
            >
              <BadgeCheck className="w-4 h-4" />
            </button>
          )}
          {canEdit && onEdit && (
            <button
              type="button"
              onClick={() => onEdit(post)}
              title="Edit post"
              className="p-1.5 rounded-lg text-neutral-400 hover:text-neutral-900 dark:hover:text-white"
            >
              <Edit3 className="w-4 h-4" />
            </button>
          )}
          {canDelete && (
            <button
              type="button"
              onClick={() => void handleDelete()}
              title="Delete post"
              className="p-1.5 rounded-lg text-neutral-400 hover:text-[#C92335]"
            >
              <Trash2 className="w-4 h-4" />
            </button>
          )}
        </div>
      </div>

      {/* Text body with safe #hashtag and @mention highlights */}
      <div className="text-sm text-neutral-800 dark:text-neutral-200 leading-relaxed whitespace-pre-wrap break-words">
        {renderRichPostText(post.content, onHashtagClick)}
      </div>

      {/* Hashtags strip */}
      {post.hashtags && post.hashtags.length > 0 && (
        <div className="flex flex-wrap gap-x-2.5 gap-y-1">
          {post.hashtags.map((tag) => (
            <button
              key={tag}
              type="button"
              onClick={() => onHashtagClick?.(tag)}
              className="text-xs font-medium text-[#168447] dark:text-[#44B878] hover:underline"
            >
              #{tag}
            </button>
          ))}
        </div>
      )}

      {/* Rich media gallery / embeds / documents */}
      <MediaGallery
        imageUrl={post.imageUrl}
        mediaUrls={post.mediaUrls}
        videoUrl={post.videoUrl}
        audioUrl={post.audioUrl}
        documentUrl={post.documentUrl}
        documentName={post.documentName}
        title={`${post.authorName} — ${post.category}`}
      />

      {/* Action bar */}
      <div className="pt-2 border-t border-neutral-100 dark:border-[#1E2125] flex items-center justify-between gap-x-1.5 gap-y-1.5 flex-wrap">
        <div className="flex items-center gap-0.5 sm:gap-1 flex-wrap">
          <LikeButton post={post} liked={liked} onToggleLocal={onToggleLike} />
          <button
            type="button"
            onClick={() => setCommentsOpen((v) => !v)}
            className={`inline-flex items-center gap-1 sm:gap-1.5 px-2 sm:px-2.5 py-1.5 rounded-lg text-xs font-medium transition-colors whitespace-nowrap ${
              commentsOpen
                ? 'bg-neutral-100 dark:bg-[#191B1E] text-neutral-900 dark:text-white'
                : 'text-neutral-600 dark:text-neutral-300 hover:bg-neutral-100 dark:hover:bg-[#191B1E]'
            }`}
          >
            <MessageCircle className="w-4 h-4 shrink-0" />
            <span>{commentLabel}</span>
            <span className="font-mono tabular-nums opacity-80">{post.commentsCount || 0}</span>
          </button>
          <ShareButton post={post} onShared={onShareBump} />
        </div>

        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={() => onToggleBookmark(post.id)}
            title={bookmarked ? 'Remove bookmark' : 'Save post'}
            className={`p-2 rounded-lg transition-colors ${
              bookmarked
                ? 'text-[#C92335] bg-[#C92335]/10'
                : 'text-neutral-500 hover:bg-neutral-100 dark:hover:bg-[#191B1E]'
            }`}
          >
            <Bookmark className={`w-4 h-4 ${bookmarked ? 'fill-[#C92335]' : ''}`} />
          </button>
          {user && !isOwner && (
            <button
              type="button"
              onClick={() => setReportOpen(true)}
              title="Report inappropriate content"
              className="p-2 rounded-lg text-neutral-400 hover:text-amber-500 hover:bg-neutral-100 dark:hover:bg-[#191B1E] transition-colors"
            >
              <Flag className="w-4 h-4" />
            </button>
          )}
        </div>
      </div>

      {/* Inline nested comments */}
      {commentsOpen && (
        <CommentSection
          post={post}
          membersDirectory={membersDirectory}
          onCountChange={onCommentCountChange}
        />
      )}

      {/* Report Content Modal */}
      <Modal open={reportOpen} onClose={() => setReportOpen(false)} title="Report Publication" maxWidthClass="max-w-md">
        <form onSubmit={(e) => void handleReportSubmit(e)} className="space-y-4">
          <p className="text-xs text-neutral-500">
            Help keep UMURUNDI ART TEAM respectful and authentic. Our moderation team reviews every report.
          </p>
          <div>
            <label className="block text-xs font-medium text-neutral-500 mb-1">Reason</label>
            <select
              value={reportReason}
              onChange={(e) => setReportReason(e.target.value)}
              className="w-full rounded-lg border border-neutral-300 dark:border-neutral-700 bg-neutral-50 dark:bg-[#191B1E] px-3 py-2 text-sm"
            >
              {REPORT_REASONS.map((r) => (
                <option key={r} value={r}>
                  {r}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-xs font-medium text-neutral-500 mb-1">Additional Details (Optional)</label>
            <textarea
              rows={3}
              maxLength={500}
              value={reportDetails}
              onChange={(e) => setReportDetails(e.target.value)}
              placeholder="Explain why this post should be reviewed..."
              className="w-full rounded-lg border border-neutral-300 dark:border-neutral-700 bg-neutral-50 dark:bg-[#191B1E] p-3 text-sm"
            />
          </div>
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setReportOpen(false)}
              className="px-4 py-2 text-sm rounded-lg border border-neutral-300 dark:border-neutral-700"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submittingReport}
              className="px-5 py-2 text-sm font-medium rounded-lg bg-[#C92335] text-white disabled:opacity-50"
            >
              {submittingReport ? 'Sending...' : 'Submit Report'}
            </button>
          </div>
        </form>
      </Modal>
    </article>
  );
}
