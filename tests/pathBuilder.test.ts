import { expect, test } from "vitest";
import { dump, parseBackup } from "../src/model";
import { sampleLibrary } from "../src/samples";
import {
  addLearningPath,
  parsePathJson,
  pathExample,
  updateBindings,
  validatePath,
} from "../src/pathBuilderData";

test("匯入接受 AI 產出的 JSON 區塊並自行決定 ID、狀態與包", () => {
  const d = sampleLibrary();
  const before = structuredClone(d);
  const parsed = parsePathJson(
    '```json\n{"pathName":"  期末複習 ","nodes":[{"title":"前置","quizPackIds":["untrusted"],"status":"mastered"},{"title":"深入","threshold":0.9,"quizCount":10,"noteTopics":["應用","延伸"]}]}\n```',
  );
  expect(d).toEqual(before);
  const pathId = addLearningPath(d, "demo-0", parsed);
  expect(d.learningPaths.at(-1)).toMatchObject({
    id: pathId,
    name: "期末複習",
    ownerId: "local",
    subjectId: "demo-0",
  });
  const [a, b] = d.pathNodes.filter((n) => n.pathId === pathId);
  expect(a).toMatchObject({
    order: 0,
    title: "前置",
    status: "available",
    masteryThreshold: 0.8,
    prerequisiteNodeIds: [],
    quizCount: 0,
  });
  expect(b).toMatchObject({
    order: 1,
    title: "深入",
    status: "locked",
    masteryThreshold: 0.9,
    prerequisiteNodeIds: [a.id],
    noteTopics: ["應用", "延伸"],
    quizCount: 10,
  });
  const added = d.packs.slice(before.packs.length);
  expect(added).toHaveLength(4);
  for (const node of [a, b]) {
    expect(node.quizPackIds).toHaveLength(1);
    expect(node.notePackIds).toHaveLength(1);
    for (const type of ["note", "quiz"]) {
      const [id] = type === "note" ? node.notePackIds : node.quizPackIds;
      const pack = added.find((p) => p.id === id);
      expect(pack).toMatchObject({
        subjectId: "demo-0",
        ownerId: "local",
        type,
        chapterId: null,
        source: "AI生成",
      });
      expect(pack!.name).toContain(node.title);
    }
  }
  expect(added.find((p) => p.id === b.notePackIds[0])?.description).toBe(
    "應用、延伸",
  );
  expect(d.notes).toEqual(before.notes);
  expect(d.questions).toEqual(before.questions);
  expect(d.packs.slice(0, before.packs.length)).toEqual(before.packs);
  expect(parseBackup(dump(d)).data).toEqual(d);
});

test("格式錯誤指出節點和欄位，題數為 0 代表全部", () => {
  expect(parsePathJson(pathExample).nodes).toHaveLength(3);
  expect(() => parsePathJson("{")).toThrow("JSON 格式有誤");
  expect(() => validatePath({ pathName: "空路徑", nodes: [] })).toThrow(
    "至少需要一個節點",
  );
  const input = (fields: object) => ({
    pathName: "練習",
    nodes: [{ title: "一" }, { title: "二", ...fields }],
  });
  expect(
    validatePath(input({ quizCount: 0, threshold: 1 })).nodes[1].quizCount,
  ).toBe(0);
  for (const [key, value] of Object.entries({
    noteTopics: [""],
    quizCount: 2.5,
    title: "  ",
    threshold: 0,
  })) {
    expect(() => validatePath(input({ [key]: value }))).toThrow(
      new RegExp("第 2 個節點.*" + key),
    );
  }
  expect(() => validatePath(input({ threshold: 80 }))).toThrow("threshold");
});

test("多選既有包只補缺少的類別，解除綁定時保留進度和包", () => {
  const d = sampleLibrary();
  const before = d.packs.length;
  const own = d.packs.filter((p) => p.subjectId === "demo-0");
  const quizPackIds = own.filter((p) => p.type === "quiz").map((p) => p.id);
  const notePackIds = own.filter((p) => p.type === "note").map((p) => p.id);
  const def = validatePath({
    pathName: "手動",
    nodes: [{ title: "一" }, { title: "二" }],
  });
  const id = addLearningPath(d, "demo-0", def, [
    { notePackIds, quizPackIds },
    { notePackIds, quizPackIds: [] },
  ]);
  const nodes = d.pathNodes.filter((n) => n.pathId === id);
  expect(d.packs).toHaveLength(before + 1);
  expect(nodes[0]).toMatchObject({ notePackIds, quizPackIds });
  expect(nodes[1].quizPackIds).toEqual([d.packs.at(-1)?.id]);
  nodes[0].status = "in_progress";
  d.nodeProgress.push({
    id: "progress",
    ownerId: "local",
    nodeId: nodes[0].id,
    bestScore: 0.5,
    attempts: 1,
    masteredAt: null,
    lastAttemptAt: new Date().toISOString(),
  });
  const snapshot = structuredClone(d);
  updateBindings(d, nodes[0].id, {
    notePackIds: [],
    quizPackIds: [quizPackIds[1]],
  });
  expect(nodes[0]).toMatchObject({
    status: "in_progress",
    notePackIds: [],
    quizPackIds: [quizPackIds[1]],
  });
  expect(d.packs).toEqual(snapshot.packs);
  expect(d.nodeProgress).toEqual(snapshot.nodeProgress);
  expect(() =>
    updateBindings(d, nodes[0].id, { notePackIds, quizPackIds: notePackIds }),
  ).toThrow("同一科目");
  expect(() =>
    updateBindings(d, nodes[0].id, {
      notePackIds,
      quizPackIds: [
        d.packs.find((p) => p.subjectId === "demo-1" && p.type === "quiz")!.id,
      ],
    }),
  ).toThrow("同一科目");
  expect(parseBackup(dump(d)).data).toEqual(d);
});
