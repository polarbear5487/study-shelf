import { expect, test } from "vitest";
import {
  collections,
  dump,
  makePack,
  migrateLegacy,
  now,
  parseBackup,
  removePack,
  removePath,
  removeSubjects,
  type LegacyLibrary,
  type Library,
} from "../src/model";
import { sampleLibrary, removableSamples, addSamplePath } from "../src/samples";

function v1Fixture(): LegacyLibrary {
  const t = now();
  return {
    subjects: ["alpha", "beta"].map((id) => ({
      id,
      name: id,
      color: "#eeddaa",
      icon: "book",
      category: "大學課程",
      createdAt: t,
    })),
    chapters: ["alpha", "beta"].map((subjectId, i) => ({
      subjectId,
      id: "c" + i,
      name: "第一章",
      order: 0,
    })),
    notes: ["alpha", "beta"].map((subjectId, i) => ({
      id: "n" + i,
      subjectId,
      chapterId: "c" + i,
      title: "標題",
      content: "![圖片](data:image/png;base64,AQM=)\n\n$2^3$",
      tags: ["期末"],
      createdAt: t,
      updatedAt: t,
    })),
    questions: [0, 1].map((i) => ({
      id: "q" + i,
      subjectId: "alpha",
      chapterId: "c0",
      type: "fill",
      question: "Q" + i,
      options: [],
      answer: "ans",
      explanation: "解析",
      source: "AI生成",
      createdAt: i ? t : "2020-01-01T00:00:00.000Z",
    })),
    answerHistory: [
      {
        id: "h",
        questionId: "q1",
        userAnswer: "ans",
        isCorrect: true,
        answeredAt: t,
      },
    ],
    examRecords: [
      {
        id: "x",
        subjectId: "alpha",
        year: 2024,
        school: "大學",
        title: "歷屆",
        status: "wrong",
        note: "錯因",
      },
    ],
    inboxItems: [
      { id: "in", subjectId: "beta", rawContent: "備忘", createdAt: t },
    ],
  };
}

test("v1 restores all rows and separates similarly named chapters, subjects and content types", () => {
  const old = v1Fixture();
  const archive = JSON.stringify({ version: 1, exportedAt: now(), data: old });
  const { data } = parseBackup(archive);
  expect(data).toEqual(migrateLegacy(old));
  for (const k of Object.keys(old) as (keyof LegacyLibrary)[])
    expect(data[k]).toMatchObject(old[k]);
  expect(data.packs).toHaveLength(3);
  expect(new Set(data.questions.map((q) => q.packId)).size).toBe(1);
  expect(data.packs.find((p) => p.type === "quiz")).toMatchObject({
    source: "AI生成",
    createdAt: "2020-01-01T00:00:00.000Z",
    archived: false,
    visibility: "private",
    shareCode: null,
  });
  expect(data.questions[0].tags).toEqual([]);
  expect(data.answerHistory[0].sessionId).toBeNull();
  for (const k of collections)
    expect(data[k].every((x) => x.ownerId === "local")).toBe(true);
  expect(parseBackup(dump(data)).data).toEqual(data);
});

test("sample library keeps every original entry in a subject/chapter/type pack", () => {
  const data = sampleLibrary();
  expect(data.subjects).toHaveLength(6);
  expect(data.notes).toHaveLength(27);
  expect(data.questions).toHaveLength(51);
  expect(data.packs).toHaveLength(24);
  expect(data.answerHistory).toHaveLength(24);
  for (const items of [data.notes, data.questions]) {
    for (const x of items)
      expect(data.packs.find((p) => p.id === x.packId)).toMatchObject({
        type: "question" in x ? "quiz" : "note",
        subjectId: x.subjectId,
        chapterId: x.chapterId,
      });
  }
  expect(removableSamples(data)).toHaveLength(6);
  const first = data.packs[0];
  first.archived = true;
  expect(removableSamples(data)).not.toContain(first.subjectId);
  first.archived = false;
  first.name = "個人整理";
  expect(removableSamples(data)).not.toContain(first.subjectId);
  data.questions.at(-1)!.tags.push("考試");
  expect(removableSamples(data)).not.toContain(
    data.questions.at(-1)!.subjectId,
  );
  const p = data.packs.find(
    (p) => p.type === "note" && p.subjectId !== first.subjectId,
  )!;
  data.notes.find((n) => n.packId === p.id)!.packId = null;
  expect(removableSamples(data)).not.toContain(p.subjectId);
});

function packBackup(d: Library) {
  const {
    learningPaths: _paths,
    pathNodes: _nodes,
    nodeProgress: _progress,
    ...data
  } = d;
  return JSON.stringify({ version: 2, exportedAt: now(), data });
}

test("v2 keeps unassigned material, archives, owner, tags, sharing fields and attempt sessions", () => {
  const d = migrateLegacy(v1Fixture());
  d.notes[0].packId = null;
  d.notes[0].chapterId = null;
  d.questions[0].tags = ["重點"];
  d.answerHistory[0].sessionId = "session-1";
  d.packs[0].visibility = "public";
  d.packs[0].shareCode = "code-1";
  d.packs[0].archived = true;
  d.packs.push(
    makePack({
      name: "新包",
      chapterId: null,
      subjectId: "alpha",
      type: "quiz",
    }),
  );
  expect(parseBackup(packBackup(d)).data).toEqual(d);
  expect(parseBackup(dump(d)).data).toEqual(d);
});

test("rejects malformed v2 relations and duplicate records before replacing the library", () => {
  const invalid: Array<(d: Library) => void> = [
    (d) => {
      d.notes[0].packId = d.questions[0].packId;
    },
    (d) => {
      d.notes[0].packId = d.notes[1].packId;
    },
    (d) => {
      d.questions[0].chapterId = null;
    },
    (d) => {
      d.packs[0].subjectId = "missing";
    },
    (d) => {
      d.packs.push(d.packs[0]);
    },
    (d) => {
      d.answerHistory[0].questionId = "bad";
    },
    (d) => {
      d.notes[0].chapterId = "missing";
    },
  ];
  for (const corrupt of invalid) {
    const data = migrateLegacy(v1Fixture());
    corrupt(data);
    expect(() => parseBackup(packBackup(data))).toThrow();
    expect(() => parseBackup(dump(data))).toThrow();
  }
});

test("cascading deletion is scoped to the pack or subject and keeps other histories", () => {
  const data = sampleLibrary();
  const id = data.questions[0].packId!;
  const ids = data.questions.filter((q) => q.packId === id).map((q) => q.id);
  const previous = data.answerHistory.filter(
    (a) => !ids.includes(a.questionId),
  );
  removePack(data, id);
  expect(data.questions.some((q) => q.packId === id)).toBe(false);
  expect(data.notes).toHaveLength(27);
  expect(data.answerHistory).toEqual(previous);
  removeSubjects(data, ["demo-2"]);
  expect(data.packs.some((p) => p.subjectId === "demo-2")).toBe(false);
  expect(parseBackup(dump(data)).data).toEqual(data);
});

function progressedLibrary() {
  const d = sampleLibrary();
  const [first, second] = d.pathNodes;
  first.status = "mastered";
  second.status = "available";
  const date = now();
  d.nodeProgress.push({
    id: "first-attempt",
    ownerId: "local",
    nodeId: first.id,
    attempts: 2,
    bestScore: 0.8,
    masteredAt: date,
    lastAttemptAt: date,
  });
  return d;
}

test("v3 saves the path, prerequisites and progress, protecting studied or custom paths when cleaning samples", () => {
  const data = progressedLibrary();
  const { version, data: restored } = parseBackup(dump(data));
  expect(version).toBe(3);
  expect(restored).toEqual(data);
  expect(removableSamples(restored)).not.toContain("demo-0");
  const custom = sampleLibrary();
  custom.learningPaths.push({
    ...data.learningPaths[0],
    id: "own",
    name: "自建路徑",
    subjectId: "demo-2",
  });
  expect(removableSamples(custom)).not.toContain("demo-2");
  expect(removableSamples(custom)).toContain("demo-0");
});

test("v3 refuses invalid links, cycles, duplicate progress and scores outside 0 to 1", () => {
  const mutations: ((data: Library) => void)[] = [
    (d) => {
      d.learningPaths[0].subjectId = "no-subject";
    },
    (d) => {
      d.pathNodes[0].pathId = "no-path";
    },
    (d) => {
      d.pathNodes[1].order = d.pathNodes[0].order;
    },
    (d) => {
      d.pathNodes[0].prerequisiteNodeIds = [d.pathNodes[1].id];
    },
    (d) => {
      d.pathNodes[1].prerequisiteNodeIds = ["missing"];
    },
    (d) => {
      d.pathNodes[1].quizPackIds = d.pathNodes[0].notePackIds;
    },
    (d) => {
      d.pathNodes[1].notePackIds = ["legacy-note-demo-1-c0"];
    },
    (d) => {
      d.pathNodes[0].masteryThreshold = 0;
    },
    (d) => {
      d.nodeProgress[0].nodeId = "absent";
    },
    (d) => {
      d.nodeProgress.push({ ...d.nodeProgress[0], id: "duplicate" });
    },
    (d) => {
      d.nodeProgress[0].bestScore = 1.1;
    },
  ];
  for (const mutate of mutations) {
    const d = progressedLibrary();
    mutate(d);
    expect(() => parseBackup(dump(d))).toThrow();
  }
});

test("unlink deleted packs, keep material on path deletion, and remove all path records on subject deletion", () => {
  const d = progressedLibrary();
  const first = d.pathNodes[0];
  removePack(d, first.quizPackIds[0]);
  removePack(d, first.notePackIds[0]);
  expect(first.quizPackIds).toEqual([]);
  expect(first.notePackIds).toEqual([]);
  expect(d.nodeProgress).toHaveLength(1);
  expect(parseBackup(dump(d)).data).toEqual(d);
  const remainingPacks = structuredClone(d.packs);
  removePath(d, first.pathId);
  expect(d.packs).toEqual(remainingPacks);
  expect(d.learningPaths).toEqual([]);
  expect(d.nodeProgress).toEqual([]);
  expect(d.pathNodes).toEqual([]);
  addSamplePath(d);
  expect(d.learningPaths).toEqual([]);

  const complete = progressedLibrary();
  removeSubjects(complete, ["demo-0"]);
  expect(complete.learningPaths).toEqual([]);
  expect(complete.nodeProgress).toEqual([]);
  expect(complete.pathNodes).toEqual([]);
  expect(parseBackup(dump(complete)).data).toEqual(complete);
});
