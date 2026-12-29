import { z } from "zod";

const id = z.string().regex(/^[\w-]+$/);
const date = z.iso.datetime({ offset: true });
const nonEmpty = z.string().refine((s) => s.trim().length > 0);
const entity = { id, subjectId: id };
const subject = z.object({
  id,
  name: nonEmpty,
  color: z.string().regex(/^#[0-9a-fA-F]{6}$/),
  icon: nonEmpty,
  category: z.enum(["大學課程", "研究所科目"]),
  createdAt: date,
});
const chapter = z.object({
  ...entity,
  name: nonEmpty,
  order: z.number().int(),
});
const note = z.object({
  ...entity,
  chapterId: id,
  title: nonEmpty,
  content: nonEmpty,
  tags: z.array(z.string()),
  createdAt: date,
  updatedAt: date,
});
export const types = {
  single: "單選題",
  multiple: "多選題",
  truefalse: "是非題",
  fill: "填空題",
};
const question = z
  .object({
    ...entity,
    chapterId: id,
    type: z.enum(["single", "multiple", "truefalse", "fill"]),
    question: nonEmpty,
    options: z.array(nonEmpty).max(26),
    answer: nonEmpty,
    explanation: z.string(),
    source: z.enum(["自製", "AI生成", "考古題"]),
    createdAt: date,
  })
  .refine((q) => {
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
  });
const exam = z.object({
  ...entity,
  year: z.number().int(),
  school: nonEmpty,
  title: nonEmpty,
  status: z.enum(["todo", "done", "wrong"]),
  note: z.string(),
});
const history = z.object({
  id,
  questionId: id,
  userAnswer: z.string(),
  isCorrect: z.boolean(),
  answeredAt: date,
});
const inbox = z.object({ ...entity, rawContent: z.string(), createdAt: date });
const library = z.object({
  subjects: z.array(subject),
  chapters: z.array(chapter),
  notes: z.array(note),
  questions: z.array(question),
  examRecords: z.array(exam),
  answerHistory: z.array(history),
  inboxItems: z.array(inbox),
});
export type Subject = z.infer<typeof subject>;
export type Chapter = z.infer<typeof chapter>;
export type Note = z.infer<typeof note>;
export type Question = z.infer<typeof question>;
export type ExamRecord = z.infer<typeof exam>;
export type AnswerHistory = z.infer<typeof history>;
export type InboxItem = z.infer<typeof inbox>;
export type Library = z.infer<typeof library>;
export const collections = Object.keys(library.shape) as (keyof Library)[];
export const emptyLibrary = (): Library => ({
  subjects: [],
  chapters: [],
  notes: [],
  questions: [],
  examRecords: [],
  answerHistory: [],
  inboxItems: [],
});
export const uid = () => crypto.randomUUID();
export const now = () => new Date().toISOString();
export function removeSubjects(d: Library, ids: string[]) {
  const keep = (x: { subjectId: string }) => !ids.includes(x.subjectId);
  d.subjects = d.subjects.filter((s) => !ids.includes(s.id));
  d.chapters = d.chapters.filter(keep);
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
export function dump(data: Library) {
  return JSON.stringify({ version: 1, exportedAt: now(), data }, null, 2);
}
export function parseBackup(raw: string) {
  let input: unknown;
  try {
    input = JSON.parse(raw);
  } catch {
    throw Error("JSON 語法不正確，請確認檔案完整。");
  }
  const result = z
    .object({ version: z.literal(1), exportedAt: date, data: library })
    .safeParse(input);
  if (!result.success)
    throw Error(
      "備份格式或版本不符，請檢查 " + result.error.issues[0].path.join("."),
    );
  const { data } = result.data;
  for (const k of collections) {
    if (new Set(data[k].map((x) => x.id)).size !== data[k].length)
      throw Error(k + " 有重複的 ID。");
  }
  const subjects = new Set(data.subjects.map((s) => s.id));
  const chapters = new Map(data.chapters.map((c) => [c.id, c.subjectId]));
  const questions = new Set(data.questions.map((q) => q.id));
  if (
    [...data.chapters, ...data.examRecords, ...data.inboxItems].some(
      (x) => !subjects.has(x.subjectId),
    ) ||
    [...data.notes, ...data.questions].some(
      (x) => chapters.get(x.chapterId) !== x.subjectId,
    ) ||
    data.answerHistory.some((x) => !questions.has(x.questionId))
  )
    throw Error("資料關聯不完整，請檢查科目、章節、題目與作答紀錄。");
  return result.data;
}
