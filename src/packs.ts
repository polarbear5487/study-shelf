import { latestAttempts } from "./session";
import {
  type Library,
  type Note,
  type Pack,
  type Question,
  types,
  now,
} from "./model";
import { keyOf, answerText } from "./quiz";

export type Item = Note | Question;
export type Status = "all" | "wrong" | "new";
export type SortBy = "latest" | "oldest" | "lowest";

export function attemptsFor(d: Library) {
  const latest = latestAttempts(d.answerHistory);
  const scores = new Map<string, { total: number; correct: number }>();
  for (const a of d.answerHistory) {
    const score = scores.get(a.questionId) ?? { total: 0, correct: 0 };
    score.total++;
    if (a.isCorrect) score.correct++;
    scores.set(a.questionId, score);
  }
  function summarize(items: Item[]) {
    let total = 0,
      correct = 0,
      last = 0;
    const wrong: string[] = [];
    for (const item of items) {
      if (!("question" in item)) {
        last = Math.max(last, Date.parse(item.updatedAt));
        continue;
      }
      const score = scores.get(item.id);
      if (!score) continue;
      total += score.total;
      correct += score.correct;
      const a = latest.get(item.id)!;
      last = Math.max(last, Date.parse(a.answeredAt));
      if (!a.isCorrect) wrong.push(item.id);
    }
    const ratio = total ? correct / total : null;
    return {
      wrong,
      total,
      correct,
      ratio,
      rate: ratio === null ? "—" : Math.round(100 * ratio) + "%",
      last,
    };
  }
  function matchesStatus(item: Item, status: Status) {
    if (!("question" in item) || status === "all") return true;
    const answer = latest.get(item.id);
    return status === "new" ? !answer : answer?.isCorrect === false;
  }
  return { latest, summarize, matchesStatus };
}
export type Progress = ReturnType<ReturnType<typeof attemptsFor>["summarize"]>;
export const compareDate = (
  a: { createdAt: string; id: string },
  b: { createdAt: string; id: string },
  sort: SortBy = "latest",
) =>
  (Date.parse(b.createdAt) - Date.parse(a.createdAt)) *
    (sort === "oldest" ? -1 : 1) || a.id.localeCompare(b.id);
export const compareScore = (a: Progress, b: Progress) =>
  (a.ratio ?? 2) - (b.ratio ?? 2);
export function contentText(item: Item) {
  const text =
    "question" in item
      ? [
          item.question,
          types[item.type],
          ...item.options,
          item.answer,
          item.explanation,
        ]
      : [item.title, item.content];
  return [...text, ...item.tags]
    .join(" ")
    .replace(/data:image\/[^)\s]+/g, "")
    .toLocaleLowerCase();
}
export function placeItems(
  items: Item[],
  target: {
    subjectId: string;
    chapterId: string | null;
    packId: string | null;
  },
) {
  for (const item of items) {
    item.subjectId = target.subjectId;
    item.chapterId = target.chapterId;
    item.packId = target.packId;
  }
}
export function movePack(d: Library, id: string, chapterId: string | null) {
  const pack = d.packs.find((p) => p.id === id)!;
  pack.chapterId = chapterId;
  placeItems(
    (pack.type === "quiz" ? d.questions : d.notes).filter(
      (item) => item.packId === id,
    ),
    { subjectId: pack.subjectId, chapterId, packId: id },
  );
}
export function downloadText(name: string, content: string) {
  const a = document.createElement("a");
  a.download = name.replace(/[\\/:*?"<>|]/g, "-");
  const url = URL.createObjectURL(
    new Blob([content], {
      type: name.endsWith(".json")
        ? "application/json"
        : "text/markdown;charset=utf-8",
    }),
  );
  a.href = url;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 30000);
}
// A shareable pack contains the selected content only, never private answer history.
export function packExport(d: Library, pack: Pack, format: "md" | "json") {
  const subject = d.subjects.find((s) => s.id === pack.subjectId)!;
  const chapter = d.chapters.find((c) => c.id === pack.chapterId);
  const items = (pack.type === "quiz" ? d.questions : d.notes)
    .filter((item) => item.packId === pack.id)
    .sort((a, b) => compareDate(a, b));
  if (format === "json")
    return JSON.stringify(
      {
        format: "StudyShelf-Pack",
        version: 1,
        exportedAt: now(),
        pack: { ...pack, shareCode: null, visibility: "private" },
        subject: subject.name,
        chapter: chapter?.name ?? null,
        items,
      },
      null,
      2,
    );
  const sections = items.map((item, i) => {
    const tags = item.tags.length
      ? "\n\n" + item.tags.map((t) => "#" + t).join(" ")
      : "";
    if ("question" in item)
      return (
        [
          "## 第 " + (i + 1) + " 題 · " + types[item.type],
          item.question,
          ...item.options.map((o, j) => keyOf(j) + ". " + o),
          "**答案**　" + answerText(item),
          "**解析**　" + (item.explanation || "未提供"),
        ].join("\n\n") + tags
      );
    return (
      (item.content.trimStart().startsWith("# " + item.title + "\n")
        ? ""
        : "## " + item.title + "\n\n") +
      item.content +
      tags
    );
  });
  return (
    [
      "# " + pack.name,
      subject.name +
        " / " +
        (chapter?.name ?? "未指定章節") +
        " · " +
        pack.source,
      pack.description,
      ...sections,
    ]
      .filter(Boolean)
      .join("\n\n") + "\n"
  );
}
