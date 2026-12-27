import assert from 'node:assert/strict';
import test from 'node:test';
import type { ChatSession } from '../types/chat.ts';
import type { StudySessionSnapshot } from '../types/study.ts';
import {
  deriveStudySessionTitle,
  hasStudySnapshotContent,
  upsertStudySessionInList,
} from './studySession.ts';

function makeSnapshot(overrides: Partial<StudySessionSnapshot> = {}): StudySessionSnapshot {
  return {
    config: {
      board: 'CBSE',
      grade: 'Class 10',
      subject: 'Physics',
      topic: 'Light Reflection',
      language: 'English',
    },
    activeTab: 'explainer',
    cache: {},
    verifiedChapters: {},
    flashcardsByKey: {},
    doubtsByKey: {},
    ...overrides,
  };
}

test('hasStudySnapshotContent detects empty vs populated Study Hub snapshots', () => {
  assert.equal(hasStudySnapshotContent(null), false);
  assert.equal(hasStudySnapshotContent(makeSnapshot()), false);

  assert.equal(
    hasStudySnapshotContent(
      makeSnapshot({
        cache: {
          k1: { content: 'Reflection follows angle i = angle r.', generatedAt: 100 },
        },
      }),
    ),
    true,
  );

  assert.equal(
    hasStudySnapshotContent(
      makeSnapshot({
        doubtsByKey: {
          ch1: [{ id: 'd1', question: 'What is focal length?', answer: 'R/2', createdAt: 120 }],
        },
      }),
    ),
    true,
  );
});

test('deriveStudySessionTitle formats concise titles and truncates cleanly', () => {
  const shortTitle = deriveStudySessionTitle({
    board: 'CBSE',
    grade: 'Class 10',
    subject: 'Physics',
    topic: 'Ohm Law',
    language: 'English',
  });
  assert.equal(shortTitle, 'Physics — Ohm Law');

  const fallbackTitle = deriveStudySessionTitle({
    board: 'CBSE',
    grade: 'Class 9',
    subject: 'Mathematics',
    topic: '',
    language: 'English',
  });
  assert.equal(fallbackTitle, 'Mathematics (Class 9)');

  const longTitle = deriveStudySessionTitle({
    board: 'CBSE',
    grade: 'Class 12',
    subject: 'Chemistry',
    topic: 'Electrophilic Aromatic Substitution Mechanisms and Named Reactions',
    language: 'English',
  });
  assert.equal(longTitle.length <= 42, true);
  assert.equal(longTitle.endsWith('…'), true);
});

test('upsertStudySessionInList adds new study session at top and updates existing without losing chat sessions', () => {
  const existingChat: ChatSession = {
    id: 'chat-1',
    title: 'Solar System Facts',
    createdAt: 1000,
    updatedAt: 1500,
    messages: [],
  };

  // Empty study snapshot should NOT clutter Saved Conversations
  const unchanged = upsertStudySessionInList([existingChat], {
    sessionId: 'study-1',
    snapshot: makeSnapshot(),
    nowMs: 2000,
  });
  assert.equal(unchanged.length, 1);

  const firstSnapshot = makeSnapshot({
    cache: {
      explainer: {
        content: 'Laws of reflection explained clearly.',
        verifiedChapter: 'Light — Reflection and Refraction',
        generatedAt: 2000,
      },
    },
  });

  const added = upsertStudySessionInList([existingChat], {
    sessionId: 'study-1',
    snapshot: firstSnapshot,
    nowMs: 2000,
  });
  assert.equal(added.length, 2);
  assert.equal(added[0].id, 'study-1');
  assert.equal(added[0].kind, 'study');
  assert.equal(added[0].createdAt, 2000);
  assert.equal(added[1].id, 'chat-1');

  // Updating with quiz & follow-up Q&A preserves id and createdAt and keeps study at top
  const secondSnapshot = makeSnapshot({
    activeTab: 'practice',
    cache: {
      ...firstSnapshot.cache,
      practice: {
        content: 'Quiz ready',
        quiz: [
          {
            question: 'Focal length of plane mirror?',
            options: ['Zero', 'Infinity', '10 cm', '1 m'],
            correctIndex: 1,
            explanation: 'A plane mirror has infinite radius of curvature.',
          },
        ],
        generatedAt: 3000,
      },
    },
  });

  const updated = upsertStudySessionInList(added, {
    sessionId: 'study-1',
    snapshot: secondSnapshot,
    nowMs: 3000,
  });
  assert.equal(updated.length, 2);
  assert.equal(updated[0].id, 'study-1');
  assert.equal(updated[0].createdAt, 2000);
  assert.equal(updated[0].updatedAt, 3000);
  assert.equal(updated[0].studySnapshot?.activeTab, 'practice');
  assert.equal(updated[0].studySnapshot?.cache.practice.quiz?.length, 1);
});
