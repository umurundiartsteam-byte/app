import { addDoc, collection, serverTimestamp } from 'firebase/firestore';
import { db } from './firebase';
import type { NotificationItem } from './types';

export async function logAdminAction(
  actorUid: string,
  actorName: string,
  action: string,
  targetType: string,
  targetLabel: string,
  extra?: {
    targetUid?: string;
    previousRole?: string;
    newRole?: string;
    reason?: string;
  }
): Promise<void> {
  try {
    const payload: Record<string, unknown> = {
      actorUid,
      actorName: actorName.slice(0, 100),
      action: action.slice(0, 120),
      targetType: targetType.slice(0, 60),
      targetLabel: targetLabel.slice(0, 160),
      createdAt: serverTimestamp(),
    };
    if (extra?.targetUid) payload.targetUid = extra.targetUid.slice(0, 128);
    if (extra?.previousRole) payload.previousRole = extra.previousRole.slice(0, 160);
    if (extra?.newRole) payload.newRole = extra.newRole.slice(0, 160);
    if (extra?.reason) payload.reason = extra.reason.slice(0, 300);
    await addDoc(collection(db, 'auditLogs'), payload);
  } catch (err) {
    console.warn('Audit log skipped:', err);
  }
}

export async function logAccountStatusHistory(payload: {
  targetUid: string;
  targetName: string;
  actorUid: string;
  actorName: string;
  changeType: 'status_change' | 'role_change' | 'permission_change';
  previousValue: string;
  newValue: string;
  reason: string;
}): Promise<void> {
  try {
    await addDoc(collection(db, 'account_status_history'), {
      targetUid: payload.targetUid.slice(0, 128),
      targetName: payload.targetName.slice(0, 100),
      actorUid: payload.actorUid.slice(0, 128),
      actorName: payload.actorName.slice(0, 100),
      changeType: payload.changeType,
      previousValue: payload.previousValue.slice(0, 200),
      newValue: payload.newValue.slice(0, 200),
      reason: payload.reason.slice(0, 300),
      createdAt: serverTimestamp(),
    });
  } catch (err) {
    console.warn('Account status history skipped:', err);
  }
}

export async function pushNotification(payload: {
  recipientUid: string;
  actorName: string;
  type: NotificationItem['type'];
  title: string;
  body: string;
  targetView: string;
}): Promise<void> {
  if (!payload.recipientUid) return;
  try {
    await addDoc(collection(db, 'notifications'), {
      recipientUid: payload.recipientUid,
      actorName: payload.actorName.slice(0, 100),
      type: payload.type,
      title: payload.title.slice(0, 140),
      body: payload.body.slice(0, 300),
      targetView: payload.targetView.slice(0, 40),
      isRead: false,
      createdAt: serverTimestamp(),
    });
  } catch (err) {
    console.warn('Notification dispatch skipped:', err);
  }
}
