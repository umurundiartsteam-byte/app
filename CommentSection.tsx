import { useEffect, useMemo, useState } from 'react';
import {
  addDoc,
  collection,
  deleteDoc,
  doc,
  increment,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  updateDoc,
} from 'firebase/firestore';
import { CornerDownRight, Edit3, Flag, Send, Trash2, X } from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { pushNotification } from '../../lib/audit';
import { db } from '../../lib/firebase';
import type { CommentItem, MemberPublic, PostItem } from '../../lib/types';
import { extractMentions, formatRelativeDate, renderRichPostText } from './textFormat';

interface CommentSectionProps {
  post: PostItem;
  membersDirectory?: MemberPublic[];
  onCountChange?: (postId: string, delta: number) => void;
}

export function CommentSection({ post, membersDirectory = [], onCountChange }: CommentSectionProps) {
  const { user, profile, can, toast } = useApp();
  const canComment = can('comments.create');
  const canModerate = can('posts.moderate');

  const [comments, setComments] = useState<CommentItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [text, setText] = useState('');
  const [replyTo, setReplyTo] = useState<CommentItem | null>(null);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editingText, setEditingText] = useState('');
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    const q = query(collection(db, 'posts', post.id, 'comments'), orderBy('createdAt', 'asc'));
    const unsub = onSnapshot(
      q,
      (snap) => {
        setComments(
          snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<CommentItem, 'id'>) }))
        );
        setLoading(false);
      },
      () => setLoading(false)
    );
    return unsub;
  }, [post.id]);

  const { roots, repliesByParent } = useMemo(() => {
    const map = new Map<string, CommentItem[]>();
    const top: CommentItem[] = [];
    for (const c of comments) {
      if (c.parentCommentId) {
        const list = map.get(c.parentCommentId) || [];
        list.push(c);
        map.set(c.parentCommentId, list);
      } else {
        top.push(c);
      }
    }
    return { roots: top, repliesByParent: map };
  }, [comments]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user || !canComment) {
      toast('Approved membership is required to comment', 'info');
      return;
    }
    const clean = text.trim();
    if (!clean || submitting) return;
    setSubmitting(true);
    try {
      const parentId = replyTo ? (replyTo.parentCommentId || replyTo.id) : '';
      const authorName = profile?.displayName || user.displayName || 'Member';
      await addDoc(collection(db, 'posts', post.id, 'comments'), {
        authorUid: user.uid,
        authorName: authorName.slice(0, 100),
        text: clean.slice(0, 800),
        parentCommentId: parentId,
        createdAt: serverTimestamp(),
      });
      await updateDoc(doc(db, 'posts', post.id), {
        commentsCount: increment(1),
        updatedAt: serverTimestamp(),
      });
      onCountChange?.(post.id, 1);

      if (replyTo && replyTo.authorUid !== user.uid) {
        void pushNotification({
          recipientUid: replyTo.authorUid,
          actorName: authorName,
          type: 'reply',
          title: 'New reply to your comment',
          body: clean.slice(0, 120),
          targetView: 'community',
        });
      } else if (post.authorUid !== user.uid) {
        void pushNotification({
          recipientUid: post.authorUid,
          actorName: authorName,
          type: 'comment',
          title: 'New comment on your post',
          body: `${authorName}: ${clean.slice(0, 110)}`,
          targetView: 'community',
        });
      }

      const mentions = extractMentions(clean);
      if (mentions.length > 0 && membersDirectory.length > 0) {
        const notified = new Set<string>([user.uid, post.authorUid, replyTo?.authorUid || '']);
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
              title: 'You were mentioned in a comment',
              body: `${authorName}: ${clean.slice(0, 110)}`,
              targetView: 'community',
            });
          }
        }
      }

      setText('');
      setReplyTo(null);
    } catch {
      toast('Could not post comment. Please try again.', 'error');
    } finally {
      setSubmitting(false);
    }
  };

  const handleSaveEdit = async (comment: CommentItem) => {
    const clean = editingText.trim();
    if (!clean) return;
    try {
      await updateDoc(doc(db, 'posts', post.id, 'comments', comment.id), {
        text: clean.slice(0, 800),
        updatedAt: serverTimestamp(),
      });
      setEditingId(null);
      setEditingText('');
      toast('Comment updated', 'success');
    } catch {
      toast('Unable to update comment', 'error');
    }
  };

  const handleDelete = async (comment: CommentItem) => {
    try {
      await deleteDoc(doc(db, 'posts', post.id, 'comments', comment.id));
      await updateDoc(doc(db, 'posts', post.id), {
        commentsCount: increment(-1),
        updatedAt: serverTimestamp(),
      }).catch(() => {});
      onCountChange?.(post.id, -1);
      toast('Comment deleted', 'info');
    } catch {
      toast('Unable to delete comment', 'error');
    }
  };

  const handleReportComment = async (comment: CommentItem) => {
    if (!user) {
      toast('Sign in to report inappropriate content', 'info');
      return;
    }
    try {
      await addDoc(collection(db, 'content_reports'), {
        targetType: 'comment',
        postId: post.id,
        commentId: comment.id,
        reporterUid: user.uid,
        reporterName: (profile?.displayName || user.displayName || 'Member').slice(0, 100),
        reason: 'Inappropriate comment',
        details: `Reported comment by ${comment.authorName}`,
        targetSnippet: comment.text.slice(0, 260),
        status: 'open',
        createdAt: serverTimestamp(),
      });
      toast('Comment reported for moderation', 'success');
    } catch {
      toast('Could not submit report', 'error');
    }
  };

  const renderComment = (c: CommentItem, isReply = false) => {
    const isOwner = user?.uid === c.authorUid;
    const isEditing = editingId === c.id;
    return (
      <div
        key={c.id}
        className={`rounded-xl p-3 bg-neutral-50 dark:bg-[#17191C] border border-neutral-200/70 dark:border-[#24272B] ${
          isReply ? 'ml-7' : ''
        }`}
      >
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <span className="text-xs font-semibold text-neutral-900 dark:text-white truncate">
              {c.authorName}
            </span>
            <span className="text-[11px] text-neutral-500 shrink-0">
              {formatRelativeDate(c.createdAt)}
              {c.updatedAt ? ' · edited' : ''}
            </span>
          </div>
          <div className="flex items-center gap-1 shrink-0">
            {user && !isOwner && (
              <button
                type="button"
                onClick={() => void handleReportComment(c)}
                title="Report comment"
                className="p-1 text-neutral-400 hover:text-amber-500"
              >
                <Flag className="w-3.5 h-3.5" />
              </button>
            )}
            {(isOwner || canModerate) && !isEditing && (
              <>
                {isOwner && (
                  <button
                    type="button"
                    onClick={() => {
                      setEditingId(c.id);
                      setEditingText(c.text);
                    }}
                    title="Edit comment"
                    className="p-1 text-neutral-400 hover:text-neutral-900 dark:hover:text-white"
                  >
                    <Edit3 className="w-3.5 h-3.5" />
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => void handleDelete(c)}
                  title="Delete comment"
                  className="p-1 text-neutral-400 hover:text-[#C92335]"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </>
            )}
          </div>
        </div>

        {isEditing ? (
          <div className="mt-2 space-y-2">
            <input
              type="text"
              value={editingText}
              onChange={(e) => setEditingText(e.target.value)}
              maxLength={800}
              className="w-full rounded-lg border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-[#121314] px-3 py-1.5 text-xs"
            />
            <div className="flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setEditingId(null)}
                className="px-2.5 py-1 text-[11px] rounded border border-neutral-300 dark:border-neutral-700"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => void handleSaveEdit(c)}
                className="px-2.5 py-1 text-[11px] font-medium rounded bg-[#168447] text-white"
              >
                Save
              </button>
            </div>
          </div>
        ) : (
          <p className="text-xs text-neutral-700 dark:text-neutral-200 mt-1.5 leading-relaxed whitespace-pre-wrap">
            {renderRichPostText(c.text)}
          </p>
        )}

        {canComment && !isEditing && (
          <button
            type="button"
            onClick={() => {
              setReplyTo(c);
              setText(`@${c.authorName.replace(/\s+/g, '')} `);
            }}
            className="mt-2 inline-flex items-center gap-1 text-[11px] font-medium text-neutral-500 hover:text-[#168447]"
          >
            <CornerDownRight className="w-3 h-3" />
            Reply
          </button>
        )}
      </div>
    );
  };

  return (
    <div className="pt-3 border-t border-neutral-200 dark:border-[#222427] space-y-3">
      {loading ? (
        <p className="text-xs text-neutral-500 py-2">Loading comments...</p>
      ) : roots.length === 0 ? (
        <p className="text-xs text-neutral-500 py-1">No comments yet. Start the conversation!</p>
      ) : (
        <div className="space-y-2.5 max-h-[360px] overflow-y-auto pr-1">
          {roots.map((root) => (
            <div key={root.id} className="space-y-2">
              {renderComment(root, false)}
              {(repliesByParent.get(root.id) || []).map((reply) => renderComment(reply, true))}
            </div>
          ))}
        </div>
      )}

      {user && canComment ? (
        <form onSubmit={(e) => void handleSubmit(e)} className="space-y-2">
          {replyTo && (
            <div className="flex items-center justify-between px-3 py-1.5 rounded-lg bg-[#168447]/10 text-[11px] text-[#168447] dark:text-[#44B878]">
              <span>Replying to {replyTo.authorName}</span>
              <button type="button" onClick={() => setReplyTo(null)} aria-label="Cancel reply">
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          )}
          <div className="flex items-center gap-2">
            <input
              type="text"
              value={text}
              onChange={(e) => setText(e.target.value)}
              maxLength={800}
              placeholder={replyTo ? `Reply to ${replyTo.authorName}...` : 'Write a comment or @mention...'}
              className="flex-1 rounded-lg border border-neutral-300 dark:border-neutral-700 bg-neutral-50 dark:bg-[#191B1E] px-3 py-2 text-xs"
            />
            <button
              type="submit"
              disabled={!text.trim() || submitting}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-medium bg-[#168447] hover:bg-[#176B42] text-white disabled:opacity-40"
            >
              <Send className="w-3.5 h-3.5" />
              Send
            </button>
          </div>
        </form>
      ) : (
        <p className="text-[11px] text-neutral-500">
          {user
            ? 'Approved members can comment and reply.'
            : 'Sign in as an approved member to join the discussion.'}
        </p>
      )}
    </div>
  );
}
