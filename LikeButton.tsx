import { useState } from 'react';
import { doc, increment, serverTimestamp, writeBatch } from 'firebase/firestore';
import { Heart } from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { pushNotification } from '../../lib/audit';
import { db } from '../../lib/firebase';
import type { PostItem } from '../../lib/types';

interface LikeButtonProps {
  post: PostItem;
  liked: boolean;
  onToggleLocal: (postId: string, nextLiked: boolean) => void;
  showLabel?: boolean;
}

export function LikeButton({ post, liked, onToggleLocal, showLabel = true }: LikeButtonProps) {
  const { user, profile, can, language, toast } = useApp();
  const [busy, setBusy] = useState(false);

  const label = language === 'fr' ? "J'aime" : language === 'rn' ? 'Ndagikunda' : 'Like';

  const handleToggle = async () => {
    if (!user) {
      toast(
        language === 'fr'
          ? 'Connectez-vous pour aimer cette publication'
          : 'Sign in to like publications',
        'info'
      );
      return;
    }
    if (!can('posts.create')) {
      toast(
        language === 'fr'
          ? 'Une adhésion approuvée est requise pour aimer'
          : 'Approved membership is required to like posts',
        'info'
      );
      return;
    }
    if (busy) return;
    setBusy(true);
    const nextLiked = !liked;
    onToggleLocal(post.id, nextLiked);
    try {
      const batch = writeBatch(db);
      const likeRef = doc(db, 'posts', post.id, 'likes', user.uid);
      const postRef = doc(db, 'posts', post.id);
      if (nextLiked) {
        batch.set(likeRef, { userUid: user.uid, createdAt: serverTimestamp() });
        batch.update(postRef, { likesCount: increment(1), updatedAt: serverTimestamp() });
      } else {
        batch.delete(likeRef);
        batch.update(postRef, { likesCount: increment(-1), updatedAt: serverTimestamp() });
      }
      await batch.commit();
      if (nextLiked && post.authorUid !== user.uid) {
        void pushNotification({
          recipientUid: post.authorUid,
          actorName: profile?.displayName || user.displayName || 'A member',
          type: 'like',
          title: 'New like on your post',
          body: `${profile?.displayName || 'Someone'} liked "${post.content.slice(0, 60)}"`,
          targetView: 'community',
        });
      }
    } catch {
      onToggleLocal(post.id, liked);
      toast('Could not update like. Please try again.', 'error');
    } finally {
      setBusy(false);
    }
  };

  return (
    <button
      type="button"
      onClick={() => void handleToggle()}
      disabled={busy}
      aria-pressed={liked}
      className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-medium transition-colors whitespace-nowrap ${
        liked
          ? 'text-[#C92335] bg-[#C92335]/10'
          : 'text-neutral-600 dark:text-neutral-300 hover:bg-neutral-100 dark:hover:bg-[#191B1E]'
      }`}
    >
      <Heart className={`w-4 h-4 shrink-0 ${liked ? 'fill-[#C92335]' : ''}`} />
      {showLabel && <span>{label}</span>}
      <span className="font-mono tabular-nums opacity-80">{post.likesCount || 0}</span>
    </button>
  );
}
