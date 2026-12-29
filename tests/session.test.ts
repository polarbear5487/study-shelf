import { describe, expect, it } from "vitest";
import { emptyLibrary, makePack, type Question } from "../src/model";
import {
  formatDuration,
  gradeExam,
  latestAttempts,
  pickQuestions,
  questionPool,
  recordAnswer,
  setupScopes,
} from "../src/session";

function fixture() {
  const data = emptyLibrary();
  data.packs = ["a", "b", "c", "d", "e"].map((id) =>
    makePack({
      id,
      name: id,
      subjectId: id === "e" ? "other" : "subject",
      chapterId: id === "c" ? "chapter2" : "chapter1",
      type: "quiz",
      archived: id === "d",
    }),
  );
  data.questions = data.packs.flatMap((p) =>
    [2, 1].map((num): Question => ({
      ownerId: "local",
      id: p.id + num,
      subjectId: p.subjectId,
      chapterId: p.chapterId,
      packId: p.id,
      type: "single",
      question: "test",
      options: ["first", "second"],
      answer: "A",
      explanation: "first is correct",
      tags: [],
      source: "AI生成",
      createdAt: "2025-01-01T10:00:00.000Z",
    })),
  );
  data.questions.push({
    ...data.questions[0],
    id: "unassigned",
    packId: null,
    chapterId: null,
  });
  const answered = (id: string, correct: boolean, when: string) => ({
    ...recordAnswer(
      data.questions.find((q) => q.id === id)!,
      correct ? "A" : "B",
      "session-old",
    ),
    answeredAt: when,
  });
  data.answerHistory = [
    answered("a1", false, "2026-01-01T00:00:00Z"),
    answered("b1", false, "2026-01-02T01:00:00Z"),
    answered("a2", true, "2026-01-01T01:00:00Z"),
    answered("a2", false, "2026-01-01T08:00:00+08:00"),
    answered("d2", false, "2026-01-01T11:00:00Z"),
  ];
  return data;
}

describe("測驗範圍", () => {
  const d = fixture();
  const subjectId = "subject";
  it("依入口限制範圍，科目與全域不預先選包或章節", () => {
    const primary = ["subject", "wrong", "unanswered", "review"];
    expect(setupScopes({})).toEqual(primary);
    expect(setupScopes({ subjectId })).toEqual(primary);
    expect(
      setupScopes({ subjectId, scope: "chapter", chapterId: "chapter1" }),
    ).toEqual(["chapter", ...primary]);
    expect(setupScopes({ subjectId, packId: "a", chapterId: null })).toEqual([
      "pack",
      ...primary,
    ]);
    expect(
      setupScopes({ subjectId, packId: "a", chapterId: "chapter1" }),
    ).toEqual(["pack", "chapter", ...primary]);
  });
  it("整章或整個科目排除封存與其他科目，未分包題目保留", () => {
    expect(questionPool(d, { subjectId, scope: "subject" })).toHaveLength(7);
    expect(
      questionPool(d, {
        subjectId,
        scope: "chapter",
        chapterId: "chapter1",
        packId: "d",
      }).map((q) => q.id),
    ).toEqual(["a1", "a2", "b1", "b2"]);
    expect(
      questionPool(d, { subjectId, scope: "chapter", chapterId: null }).map(
        (q) => q.id,
      ),
    ).toEqual(["unassigned"]);
    expect(
      questionPool(d, { subjectId, scope: "pack", packId: "d" }).map(
        (q) => q.id,
      ),
    ).toEqual(["d1", "d2"]);
  });
  it("錯題與未作答依最後作答，支援整科或限單包", () => {
    expect(latestAttempts(d.answerHistory).get("a2")?.isCorrect).toBe(true);
    expect(
      questionPool(d, { subjectId, scope: "wrong" }).map((q) => q.id),
    ).toEqual(["a1", "b1"]);
    expect(
      questionPool(d, { subjectId, scope: "wrong", packId: "a" }).map(
        (q) => q.id,
      ),
    ).toEqual(["a1"]);
    expect(
      questionPool(d, { subjectId, scope: "unanswered", packId: "a" }),
    ).toHaveLength(0);
    expect(
      questionPool(d, { subjectId, scope: "unanswered" }).map((q) => q.id),
    ).toEqual(["b2", "c1", "c2", "unassigned"]);
  });
  it("待複習依最近一次作答篩選錯題，優先練習最久未作答者", () => {
    const library = fixture();
    library.answerHistory.push({
      ...recordAnswer(
        library.questions.find((q) => q.id === "a1")!,
        "B",
        "new",
      ),
      answeredAt: "2026-01-03T01:00:00Z",
    });
    expect(
      questionPool(library, { subjectId, scope: "wrong" }).map((q) => q.id),
    ).toEqual(["a1", "b1"]);
    expect(
      questionPool(library, { subjectId, scope: "review" }).map((q) => q.id),
    ).toEqual(["b1", "a1"]);
    expect(
      questionPool(library, { subjectId, scope: "review", packId: "a" }).map(
        (q) => q.id,
      ),
    ).toEqual(["a1"]);
    expect(
      questionPool(library, { subjectId, scope: "review", packId: "d" }).map(
        (q) => q.id,
      ),
    ).toEqual(["d2"]);
  });
  it("依序保留匯入順序，隨機抽樣不重複也不改寫題庫", () => {
    const pool = questionPool(d, { scope: "subject" });
    const ids = pool.map((q) => q.id);
    expect(pickQuestions(pool, 3, false)).toEqual(["a1", "a2", "b1"]);
    const random = pickQuestions(pool, 6, true);
    expect(new Set(random).size).toBe(6);
    expect(random.every((id) => ids.includes(id))).toBe(true);
    expect(pool.map((q) => q.id)).toEqual(ids);
    for (const size of [0, 0.5, -1, NaN, pool.length + 1])
      expect(pickQuestions(pool, size, true)).toEqual([]);
  });
});

describe("考試交卷", () => {
  it("只計入已作答題目的最後答案，所有紀錄綁定同一場次", () => {
    const d = fixture();
    const rows = gradeExam(
      d.questions.slice(0, 3),
      ["A", "   ", "B"],
      "session-new",
    );
    expect(rows.map((r) => r.isCorrect)).toEqual([true, false]);
    expect(rows.map((r) => r.questionId)).toEqual([
      d.questions[0].id,
      d.questions[2].id,
    ]);
    expect(
      rows.every((r) => r.ownerId === "local" && r.sessionId === "session-new"),
    ).toBe(true);
    expect(new Set(rows.map((r) => r.id)).size).toBe(2);
    expect(d.answerHistory).toHaveLength(5);
  });
  it("保留秒、分與小時，時鐘向後調整避免負值", () => {
    expect(formatDuration(-1)).toEqual("00:00");
    expect(formatDuration(90333)).toEqual("01:30");
    expect(formatDuration(3600000)).toEqual("01:00:00");
  });
});
