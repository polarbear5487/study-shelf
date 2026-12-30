import {
  now,
  uid,
  type Library,
  type AnswerHistory,
  type Question,
} from "./model";
import { grade } from "./quiz";

export type Scope =
  "pack" | "chapter" | "subject" | "wrong" | "unanswered" | "review";
export interface QuizOptions {
  scope?: Scope;
  subjectId?: string;
  chapterId?: string | null;
  packId?: string;
  nodeId?: string;
}

export function setupScopes({
  packId,
  chapterId,
  scope,
}: QuizOptions): Scope[] {
  const available: Scope[] = [];
  if (packId) available.push("pack");
  if (scope === "chapter" || (packId && chapterId)) available.push("chapter");
  return [...available, "subject", "wrong", "unanswered", "review"];
}

export function latestAttempts(history: AnswerHistory[]) {
  const attempts = new Map<string, AnswerHistory>();
  for (const attempt of history) {
    const old = attempts.get(attempt.questionId);
    if (!old || Date.parse(attempt.answeredAt) >= Date.parse(old.answeredAt))
      attempts.set(attempt.questionId, attempt);
  }
  return attempts;
}

// Chapter and subject scopes must not leak archived questions just because
// setup was launched from a single archived pack.
export function questionPool(
  d: Library,
  { subjectId, chapterId, packId, scope = "subject" }: QuizOptions,
) {
  const archived = new Set(d.packs.filter((p) => p.archived).map((p) => p.id));
  const byStatus =
    scope === "wrong" || scope === "unanswered" || scope === "review";
  const attempts = byStatus ? latestAttempts(d.answerHistory) : null;
  return d.questions
    .filter((q) => {
      if (subjectId && q.subjectId !== subjectId) return false;
      if (scope === "pack" || (byStatus && packId)) {
        if (!packId || q.packId !== packId) return false;
      } else if (q.packId && archived.has(q.packId)) return false;
      if (scope === "chapter" && q.chapterId !== chapterId) return false;
      if (attempts) {
        const attempt = attempts.get(q.id);
        return scope === "unanswered" ? !attempt : attempt?.isCorrect === false;
      }
      return true;
    })
    .sort((a, b) => {
      if (scope === "review" && attempts) {
        const ageOrder =
          Date.parse(attempts.get(a.id)!.answeredAt) -
          Date.parse(attempts.get(b.id)!.answeredAt);
        if (ageOrder) return ageOrder;
      }
      return (
        Date.parse(b.createdAt) - Date.parse(a.createdAt) ||
        a.id.localeCompare(b.id)
      );
    });
}

export function pickQuestions(
  pool: Question[],
  count: number,
  random: boolean,
) {
  if (!Number.isInteger(count) || count < 1 || count > pool.length) return [];
  const ids = pool.map((q) => q.id);
  if (random) {
    for (let i = 0; i < count; i++) {
      const j = i + Math.floor(Math.random() * (ids.length - i));
      [ids[i], ids[j]] = [ids[j], ids[i]];
    }
  }
  return ids.slice(0, count);
}

export function recordAnswer(
  q: Question,
  userAnswer: string,
  sessionId: string,
): AnswerHistory {
  return {
    id: uid(),
    ownerId: "local",
    sessionId,
    questionId: q.id,
    userAnswer,
    isCorrect: grade(q, userAnswer),
    answeredAt: now(),
  };
}

// Skipped questions receive no points but leave prior history unchanged.
export function gradeExam(
  questions: Question[],
  responses: string[],
  sessionId: string,
) {
  return questions.flatMap((q, i) =>
    responses[i]?.trim() ? [recordAnswer(q, responses[i], sessionId)] : [],
  );
}

export function formatDuration(milliseconds: number) {
  const seconds = Math.max(0, Math.floor(milliseconds / 1000));
  const parts = [Math.floor(seconds / 60) % 60, seconds % 60];
  if (seconds >= 3600) parts.unshift(Math.floor(seconds / 3600));
  return parts.map((n) => String(n).padStart(2, "0")).join(":");
}
