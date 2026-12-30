import {
  now,
  uid,
  type AnswerHistory,
  type Library,
  type PathNode,
  type Question,
} from "./model";
import { compareDate } from "./packs";
import { pickQuestions } from "./session";

export const recentPathKey = "study-recent-path";

export const pathNodes = (d: Library, pathId: string) =>
  d.pathNodes
    .filter((n) => n.pathId === pathId)
    .sort((a, b) => a.order - b.order);

export function pathStats(d: Library, pathId: string) {
  const nodes = pathNodes(d, pathId);
  const done = nodes.filter((n) => n.status === "mastered").length;
  const current =
    nodes.find((n) => n.status === "in_progress") ??
    nodes.find((n) => n.status === "available");
  return {
    nodes,
    done,
    current,
    complete: nodes.length > 0 && done === nodes.length,
  };
}

export function nodePool(d: Library, node: PathNode) {
  const packs = new Set(node.quizPackIds);
  return d.questions
    .filter((q) => q.packId && packs.has(q.packId))
    .sort((a, b) => compareDate(a, b));
}
export const trialSize = (node: PathNode, size: number) =>
  Math.min(size, node.quizCount || size);
export const percent = (ratio: number) =>
  Number((ratio * 100).toFixed(2)) + "%";
export const targetCount = (threshold: number, total: number) =>
  Math.ceil(Number((threshold * total).toFixed(10)));

interface Trial {
  nodeId: string;
  ids: string[];
}
export interface Assessment {
  pathId: string;
  diagnostic: boolean;
  trials: Trial[];
}
export function nodeExam(d: Library, node: PathNode): Assessment | null {
  if (node.status === "locked") return null;
  const pool = nodePool(d, node);
  const size = trialSize(node, pool.length);
  if (!size) return null;
  const ids = pickQuestions(pool, size, size < pool.length);
  return {
    pathId: node.pathId,
    diagnostic: false,
    trials: [{ nodeId: node.id, ids }],
  };
}

// Keep the sampled ids per node. Shared questions are presented once, but
// count for each node that sampled them, never for untested nodes.
export function diagnosticExam(d: Library, pathId: string): Assessment {
  const trials: Trial[] = [];
  for (const node of pathNodes(d, pathId)) {
    if (node.status === "mastered") continue;
    const pool = nodePool(d, node);
    const count = Math.min(3, trialSize(node, pool.length));
    if (count)
      trials.push({ nodeId: node.id, ids: pickQuestions(pool, count, true) });
  }
  return { pathId, diagnostic: true, trials };
}

export const examIds = (exam: Assessment) => [
  ...new Set(exam.trials.flatMap((t) => t.ids)),
];

// Only a complete, unambiguous pack attempt can substitute for a node exam.
// Short practice sets, individual previews and cross-pack quizzes are excluded.
export function linkedExam(
  d: Library,
  packId: string,
  pool: Question[],
  count: number,
  nodeId?: string,
) {
  const candidates = d.pathNodes.filter(
    (n) =>
      (!nodeId || n.id === nodeId) &&
      (n.status === "available" || n.status === "in_progress") &&
      n.quizPackIds.length === 1 &&
      n.quizPackIds[0] === packId &&
      pool.length > 0 &&
      count >= trialSize(n, pool.length) &&
      count <= pool.length,
  );
  return candidates.length === 1 ? candidates[0] : undefined;
}

export function trialScores(
  d: Library,
  exam: Assessment,
  answers: AnswerHistory[],
) {
  const correct = new Set(
    answers.filter((a) => a.isCorrect).map((a) => a.questionId),
  );
  return exam.trials.map(({ nodeId, ids }) => {
    const node = d.pathNodes.find(
      (n) => n.id === nodeId && n.pathId === exam.pathId,
    );
    if (!node || !ids.length || (!exam.diagnostic && node.status === "locked"))
      throw Error("節點已變動，請重新開啟路徑。");
    const total = ids.length;
    const right = ids.filter((id) => correct.has(id)).length;
    const score = right / total;
    const gap = Math.max(0, targetCount(node.masteryThreshold, total) - right);
    return {
      node,
      total,
      right,
      score,
      gap,
      passed: score >= node.masteryThreshold,
    };
  });
}

// A diagnosis can master a later node early. Its successors must still wait
// for any missing ancestors, even if their immediate prerequisite passed.
function unlock(d: Library, pathId: string) {
  const cleared = new Set<string>();
  for (const node of pathNodes(d, pathId)) {
    if (!node.prerequisiteNodeIds.every((id) => cleared.has(id))) continue;
    if (node.status === "mastered") cleared.add(node.id);
    else if (node.status === "locked") node.status = "available";
  }
}

export function recordAssessment(
  d: Library,
  exam: Assessment,
  answers: AnswerHistory[],
  at = now(),
) {
  for (const { node, score, passed } of trialScores(d, exam, answers)) {
    // An unsuccessful placement check isn't a failed learning attempt.
    if (exam.diagnostic && !passed) continue;
    let progress = d.nodeProgress.find((p) => p.nodeId === node.id);
    if (!progress) {
      progress = {
        id: uid(),
        ownerId: "local",
        nodeId: node.id,
        bestScore: 0,
        attempts: 0,
        masteredAt: null,
        lastAttemptAt: null,
      };
      d.nodeProgress.push(progress);
    }
    progress.bestScore = Math.max(score, progress.bestScore);
    progress.lastAttemptAt = at;
    progress.attempts++;
    if (passed) {
      progress.masteredAt ??= at;
      node.status = "mastered";
    } else if (node.status !== "mastered") node.status = "in_progress";
  }
  unlock(d, exam.pathId);
}
