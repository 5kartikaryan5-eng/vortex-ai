import type { ChatSession } from '../types/chat';
import type { StudyConfig, StudySessionSnapshot } from '../types/study';

export function hasStudySnapshotContent(snapshot?: StudySessionSnapshot | null): boolean {
  if (!snapshot) return false;
  if (Object.keys(snapshot.cache || {}).length > 0) return true;
  if (Object.values(snapshot.flashcardsByKey || {}).some((list) => Array.isArray(list) && list.length > 0)) {
    return true;
  }
  if (Object.values(snapshot.doubtsByKey || {}).some((list) => Array.isArray(list) && list.length > 0)) {
    return true;
  }
  return false;
}

export function deriveStudySessionTitle(
  config: StudyConfig,
  verifiedChapter?: string,
  attachmentName?: string,
  maxLength = 42,
): string {
  const topic = (verifiedChapter || config.topic || attachmentName || '').replace(/\s+/g, ' ').trim();
  const base = topic ? `${config.subject} — ${topic}` : `${config.subject} (${config.grade})`;
  if (base.length <= maxLength) return base;
  return `${base.slice(0, maxLength - 1).trimEnd()}…`;
}

export function getPrimaryVerifiedChapter(snapshot: StudySessionSnapshot): string | undefined {
  const fromCache = Object.values(snapshot.cache || {})
    .map((entry) => entry?.verifiedChapter?.trim())
    .find(Boolean);
  if (fromCache) return fromCache;
  return Object.values(snapshot.verifiedChapters || {})
    .map((v) => v?.trim())
    .find(Boolean);
}

/**
 * Inserts or updates a saved Study Hub session inside the shared Saved Conversations list.
 * Preserves the original creation time and custom renamed title when updating an existing study session.
 */
export function upsertStudySessionInList(
  sessions: readonly ChatSession[],
  input: {
    sessionId: string;
    snapshot: StudySessionSnapshot;
    nowMs?: number;
  },
): ChatSession[] {
  const { sessionId, snapshot, nowMs = Date.now() } = input;
  if (!hasStudySnapshotContent(snapshot)) {
    return [...sessions];
  }

  const verifiedChapter = getPrimaryVerifiedChapter(snapshot);
  const autoTitle = deriveStudySessionTitle(
    snapshot.config,
    verifiedChapter,
    snapshot.attachmentMeta?.name,
  );

  const existing = sessions.find((s) => s.id === sessionId);
  const updated: ChatSession = existing
    ? {
        ...existing,
        kind: 'study',
        title: existing.title || autoTitle,
        updatedAt: nowMs,
        studySnapshot: snapshot,
      }
    : {
        id: sessionId,
        kind: 'study',
        title: autoTitle,
        createdAt: nowMs,
        updatedAt: nowMs,
        messages: [],
        studySnapshot: snapshot,
      };

  return [updated, ...sessions.filter((s) => s.id !== sessionId)];
}
