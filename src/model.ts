import { z } from "zod";

const id = z.string().regex(/^[\w-]+$/);
const date = z.iso.datetime({ offset: true });
const nonEmpty = z.string().refine((s) => s.trim().length > 0);
const entity = { id, subjectId: id };
const owner = { ownerId: z.literal("local").default("local") };
const tags = z.array(z.string());

export const types = {
  single: "單選題",
  multiple: "多選題",
  truefalse: "是非題",
  fill: "填空題",
};

// Preserve the original shape separately so importing v1 JSON and upgrading
// a v1 browser use precisely the same validation and grouping rules.
const oldSubject = z.object({
  id,
  name: nonEmpty,
  color: z.string().regex(/^#[0-9a-fA-F]{6}$/),
  icon: nonEmpty,
  category: z.enum(["大學課程", "研究所科目"]),
  createdAt: date,
});
const oldChapter = z.object({
  ...entity,
  name: nonEmpty,
  order: z.number().int(),
});
const oldNote = z.object({
  ...entity,
  chapterId: id,
  title: nonEmpty,
  content: nonEmpty,
  tags,
  createdAt: date,
  updatedAt: date,
});
const oldQuestionFields = z.object({
  ...entity,
  chapterId: id,
  type: z.enum(["single", "multiple", "truefalse", "fill"]),
  question: nonEmpty,
  options: z.array(nonEmpty).max(26),
  answer: nonEmpty,
  explanation: z.string(),
  source: z.enum(["自製", "AI生成", "考古題"]),
  createdAt: date,
});
function validAnswer(
  q: Pick<z.infer<typeof oldQuestionFields>, "type" | "options" | "answer">,
) {
  if (q.type === "fill") return !q.options.length;
  if (q.type === "truefalse" && q.options.join(",") !== "True,False")
    return false;
  const keys = q.answer.split(",");
  return (
    q.options.length >= 2 &&
    (q.type === "multiple" ? keys.length > 1 : keys.length === 1) &&
    keys.every(
      (k, i) =>
        /^[A-Z]$/.test(k) &&
        k.charCodeAt(0) - 65 < q.options.length &&
        (!i || k > keys[i - 1]),
    )
  );
}
const oldQuestion = oldQuestionFields.refine(validAnswer);
const oldExam = z.object({
  ...entity,
  year: z.number().int(),
  school: nonEmpty,
  title: nonEmpty,
  status: z.enum(["todo", "done", "wrong"]),
  note: z.string(),
});
const oldHistory = z.object({
  id,
  questionId: id,
  userAnswer: z.string(),
  isCorrect: z.boolean(),
  answeredAt: date,
});
const oldInbox = z.object({
  ...entity,
  rawContent: z.string(),
  createdAt: date,
});
const legacy = z.object({
  subjects: z.array(oldSubject),
  chapters: z.array(oldChapter),
  notes: z.array(oldNote),
  questions: z.array(oldQuestion),
  examRecords: z.array(oldExam),
  answerHistory: z.array(oldHistory),
  inboxItems: z.array(oldInbox),
});
const pack = z.object({
  ...entity,
  ...owner,
  chapterId: id.nullable(),
  name: nonEmpty,
  type: z.enum(["quiz", "note"]),
  source: z.enum(["手動", "AI生成", "考古題"]),
  createdAt: date,
  description: z.string(),
  archived: z.boolean(),
  visibility: z.enum(["private", "public"]),
  shareCode: z.string().nullable(),
});
const membership = {
  ...owner,
  chapterId: id.nullable(),
  packId: id.nullable(),
};
const packLibrary = z.object({
  subjects: z.array(oldSubject.extend(owner)),
  chapters: z.array(oldChapter.extend(owner)),
  packs: z.array(pack),
  notes: z.array(oldNote.extend(membership)),
  questions: z.array(
    oldQuestionFields.extend({ ...membership, tags }).refine(validAnswer),
  ),
  examRecords: z.array(oldExam.extend(owner)),
  answerHistory: z.array(
    oldHistory.extend({ ...owner, sessionId: id.nullable() }),
  ),
  inboxItems: z.array(oldInbox.extend(owner)),
});
const learningPath = z.object({
  ...entity,
  ...owner,
  name: nonEmpty,
  description: z.string(),
  createdAt: date,
});
const links = z.array(id).refine((ids) => new Set(ids).size === ids.length);
const pathNode = z.object({
  id,
  ...owner,
  pathId: id,
  title: nonEmpty,
  order: z.number().int().nonnegative(),
  prerequisiteNodeIds: links,
  notePackIds: links,
  quizPackIds: links,
  noteTopics: z.array(nonEmpty).default([]),
  quizCount: z.number().int().nonnegative().default(0),
  masteryThreshold: z.number().positive().max(1).default(0.8),
  status: z.enum(["locked", "available", "in_progress", "mastered"]),
});
const nodeProgress = z.object({
  id,
  ...owner,
  nodeId: id,
  bestScore: z.number().min(0).max(1),
  attempts: z.number().int().nonnegative(),
  masteredAt: date.nullable(),
  lastAttemptAt: date.nullable(),
});
const library = packLibrary.extend({
  learningPaths: z.array(learningPath),
  pathNodes: z.array(pathNode),
  nodeProgress: z.array(nodeProgress),
});
export type Library = z.infer<typeof library>;
export type LearningPath = Library["learningPaths"][number];
export type PathNode = Library["pathNodes"][number];
export type NodeProgress = Library["nodeProgress"][number];
export type Subject = Library["subjects"][number];
export type Chapter = Library["chapters"][number];
export type Pack = Library["packs"][number];
export type Note = Library["notes"][number];
export type Question = Library["questions"][number];
export type ExamRecord = Library["examRecords"][number];
export type AnswerHistory = Library["answerHistory"][number];
export type InboxItem = Library["inboxItems"][number];
export type LegacyLibrary = z.infer<typeof legacy>;

export const collections = Object.keys(library.shape) as (keyof Library)[];
export const legacyCollections = Object.keys(
  legacy.shape,
) as (keyof LegacyLibrary)[];
export const emptyLibrary = (): Library => ({
  learningPaths: [],
  pathNodes: [],
  nodeProgress: [],
  subjects: [],
  chapters: [],
  packs: [],
  notes: [],
  questions: [],
  examRecords: [],
  answerHistory: [],
  inboxItems: [],
});
export const uid = () => crypto.randomUUID();
export const now = () => new Date().toISOString();
export function makePack(
  fields: Pick<Pack, "subjectId" | "chapterId" | "name" | "type"> &
    Partial<Pack>,
): Pack {
  return {
    id: fields.id ?? uid(),
    source: "手動",
    description: "",
    createdAt: now(),
    archived: false,
    visibility: "private",
    shareCode: null,
    ...fields,
    ownerId: "local",
  };
}
export function removePath(d: Library, pathId: string) {
  const nodeIds = new Set(
    d.pathNodes.filter((n) => n.pathId === pathId).map((n) => n.id),
  );
  d.learningPaths = d.learningPaths.filter((p) => p.id !== pathId);
  d.pathNodes = d.pathNodes.filter((n) => n.pathId !== pathId);
  d.nodeProgress = d.nodeProgress.filter((p) => !nodeIds.has(p.nodeId));
}
export function removeSubjects(d: Library, ids: string[]) {
  const keep = (x: { subjectId: string }) => !ids.includes(x.subjectId);
  for (const path of d.learningPaths) if (!keep(path)) removePath(d, path.id);
  d.subjects = d.subjects.filter((s) => !ids.includes(s.id));
  d.chapters = d.chapters.filter(keep);
  d.packs = d.packs.filter(keep);
  d.notes = d.notes.filter(keep);
  d.examRecords = d.examRecords.filter(keep);
  d.inboxItems = d.inboxItems.filter(keep);
  removeQuestions(
    d,
    d.questions.filter((q) => !keep(q)).map((q) => q.id),
  );
}
export function removeQuestions(d: Library, ids: string[]) {
  const trash = new Set(ids);
  d.questions = d.questions.filter((q) => !trash.has(q.id));
  d.answerHistory = d.answerHistory.filter((a) => !trash.has(a.questionId));
}
export function removePack(d: Library, packId: string) {
  for (const node of d.pathNodes) {
    if (node.notePackIds.includes(packId))
      node.notePackIds = node.notePackIds.filter((id) => id !== packId);
    if (node.quizPackIds.includes(packId))
      node.quizPackIds = node.quizPackIds.filter((id) => id !== packId);
  }
  d.packs = d.packs.filter((p) => p.id !== packId);
  d.notes = d.notes.filter((n) => n.packId !== packId);
  removeQuestions(
    d,
    d.questions.filter((q) => q.packId === packId).map((q) => q.id),
  );
}

function validateLinks(data: Library) {
  for (const k of collections) {
    if (new Set(data[k].map((x) => x.id)).size !== data[k].length)
      throw Error(k + " 有重複的 ID。");
  }
  const subjects = new Set(data.subjects.map((s) => s.id));
  const chapters = new Map(data.chapters.map((c) => [c.id, c.subjectId]));
  const packs = new Map(data.packs.map((p) => [p.id, p]));
  const questions = new Set(data.questions.map((q) => q.id));
  const hasChapter = (x: Pack | Note | Question) =>
    subjects.has(x.subjectId) &&
    (x.chapterId === null || chapters.get(x.chapterId) === x.subjectId);
  const validMembership = (x: Note | Question, type: Pack["type"]) => {
    if (!hasChapter(x)) return false;
    if (x.packId === null) return true;
    const p = packs.get(x.packId);
    return (
      p?.type === type &&
      p.subjectId === x.subjectId &&
      p.chapterId === x.chapterId
    );
  };
  if (
    [...data.chapters, ...data.examRecords, ...data.inboxItems].some(
      (x) => !subjects.has(x.subjectId),
    ) ||
    data.packs.some((p) => !hasChapter(p)) ||
    data.notes.some((n) => !validMembership(n, "note")) ||
    data.questions.some((q) => !validMembership(q, "quiz")) ||
    data.answerHistory.some((x) => !questions.has(x.questionId))
  )
    throw Error("資料關聯不完整，請檢查科目、章節、包、題目與作答紀錄。");

  const paths = new Map(data.learningPaths.map((p) => [p.id, p.subjectId]));
  const nodes = new Map(data.pathNodes.map((n) => [n.id, n]));
  const orders = new Set<string>();
  if (data.learningPaths.some((p) => !subjects.has(p.subjectId)))
    throw Error("學習路徑找不到所屬科目。");
  for (const node of data.pathNodes) {
    const subjectId = paths.get(node.pathId);
    const key = node.pathId + ":" + node.order;
    if (!subjectId || orders.has(key))
      throw Error("節點所屬的路徑不存在，或同一路徑內的節點順序重複。");
    orders.add(key);
    // Requiring a strictly earlier prerequisite also rules out cycles.
    for (const id of node.prerequisiteNodeIds) {
      const prerequisite = nodes.get(id);
      if (
        prerequisite?.pathId !== node.pathId ||
        prerequisite.order >= node.order
      )
        throw Error("先修節點必須位於同一條學習路徑的前面。");
    }
    const bound = (id: string, type: Pack["type"]) => {
      const pack = packs.get(id);
      return pack?.subjectId === subjectId && pack.type === type;
    };
    if (
      node.notePackIds.some((id) => !bound(id, "note")) ||
      node.quizPackIds.some((id) => !bound(id, "quiz"))
    )
      throw Error("節點綁定的包不存在、類型不符或屬於其他科目。");
  }
  const progressNodes = new Set(data.nodeProgress.map((p) => p.nodeId));
  if (
    progressNodes.size !== data.nodeProgress.length ||
    data.nodeProgress.some((p) => !nodes.has(p.nodeId))
  )
    throw Error("學習進度重複或找不到對應節點。");
}

export function migrateLegacy(old: LegacyLibrary): Library {
  const chapters = new Map(old.chapters.map((c) => [c.id, c]));
  const groups = new Map<string, Pack>();
  // Chapter IDs were globally unique in v1, even between subjects with
  // identically named chapters. Use stable IDs so retried upgrades agree.
  function packFor(
    item: LegacyLibrary["notes" | "questions"][number],
    type: Pack["type"],
  ) {
    const { subjectId, chapterId, createdAt } = item;
    const chapter = chapters.get(chapterId);
    if (!chapter || chapter.subjectId !== subjectId)
      throw Error("章節與科目關聯不符。");
    const packId = "legacy-" + type + "-" + chapterId;
    const source =
      "source" in item && item.source !== "自製" ? item.source : "手動";
    const group = groups.get(packId);
    if (!group) {
      groups.set(
        packId,
        makePack({
          id: packId,
          type,
          subjectId,
          chapterId,
          createdAt,
          source,
          name: chapter.name + (type === "quiz" ? "測驗" : "筆記"),
        }),
      );
    } else {
      if (Date.parse(createdAt) < Date.parse(group.createdAt))
        group.createdAt = createdAt;
      // Mixed sources retain their own labels on the original questions.
      if (group.source !== source) group.source = "手動";
    }
    return packId;
  }
  const owned = <T extends object>(item: T) => ({
    ...item,
    ownerId: "local" as const,
  });
  const notes = old.notes.map((n) => ({
    ...owned(n),
    packId: packFor(n, "note"),
  }));
  const questions = old.questions.map((q) => ({
    ...owned(q),
    tags: [],
    packId: packFor(q, "quiz"),
  }));
  const data: Library = {
    learningPaths: [],
    pathNodes: [],
    nodeProgress: [],
    subjects: old.subjects.map(owned),
    chapters: old.chapters.map(owned),
    notes,
    questions,
    packs: [...groups.values()],
    examRecords: old.examRecords.map(owned),
    inboxItems: old.inboxItems.map(owned),
    answerHistory: old.answerHistory.map((a) => ({
      ...owned(a),
      sessionId: null,
    })),
  };
  validateLinks(data);
  return data;
}

export function dump(data: Library) {
  return JSON.stringify({ version: 3, exportedAt: now(), data }, null, 2);
}
const backup = z.discriminatedUnion("version", [
  z.object({ version: z.literal(1), exportedAt: date, data: legacy }),
  z.object({ version: z.literal(2), exportedAt: date, data: packLibrary }),
  z.object({ version: z.literal(3), exportedAt: date, data: library }),
]);
export function parseBackup(raw: string) {
  let input: unknown;
  try {
    input = JSON.parse(raw);
  } catch {
    throw Error("JSON 語法不正確，請確認檔案完整。");
  }
  const result = backup.safeParse(input);
  if (!result.success)
    throw Error(
      "備份格式或版本不符，請檢查 " + result.error.issues[0].path.join("."),
    );
  const { version, exportedAt } = result.data;
  const data: Library =
    result.data.version === 1
      ? migrateLegacy(result.data.data)
      : result.data.version === 2
        ? {
            ...result.data.data,
            learningPaths: [],
            pathNodes: [],
            nodeProgress: [],
          }
        : result.data.data;
  if (version !== 1) validateLinks(data);
  return { version, exportedAt, data };
}
