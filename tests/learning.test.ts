import { describe, expect, it } from "vitest";
import {
  diagnosticExam,
  examIds,
  nodeExam,
  nodePool,
  pathNodes,
  pathStats,
  recordAssessment,
  targetCount,
  trialScores,
} from "../src/learning";
import { sampleLibrary } from "../src/samples";
import { recordAnswer } from "../src/session";
import { dump, parseBackup, type Library } from "../src/model";
import { addLearningPath, parsePathJson } from "../src/pathBuilderData";

function fixture() {
  const d = sampleLibrary();
  const pathId = addLearningPath(
    d,
    "demo-0",
    parsePathJson(
      JSON.stringify({
        pathName: "準備考試",
        nodes: [
          { title: "甲", quizCount: 5 },
          { title: "乙", threshold: 0.5 },
          { title: "丙", quizCount: 1 },
        ],
      }),
    ),
  );
  const nodes = pathNodes(d, pathId);
  nodes.forEach((node, i) => {
    for (let j = 0; j < 6; j++) {
      d.questions.push({
        ...d.questions[0],
        id: "new-" + i + "-" + j,
        subjectId: "demo-0",
        chapterId: null,
        packId: node.quizPackIds[0],
      });
    }
  });
  return { d, pathId, nodes };
}
const correct = (d: Library, ids: string[]) =>
  ids.map((id) => {
    const q = d.questions.find((q) => q.id === id)!;
    return recordAnswer(q, q.answer, "session");
  });
describe("學習路徑判定", () => {
  it("未作答也計入分母，以原始比例比較門檻，重考只保留最佳分數和首次通過時間", () => {
    const { d, nodes, pathId } = fixture();
    const exam = nodeExam(d, nodes[0])!;
    const ids = examIds(exam);
    expect(ids).toHaveLength(5);
    expect(nodeExam(d, nodes[1])).toBeNull();
    expect(trialScores(d, exam, correct(d, ids.slice(0, 3)))[0]).toMatchObject({
      right: 3,
      total: 5,
      gap: 1,
      passed: false,
    });
    recordAssessment(d, exam, []);
    recordAssessment(d, exam, correct(d, ids.slice(0, 3)));
    expect(nodes[0].status).toBe("in_progress");
    expect(d.nodeProgress[0]).toMatchObject({
      attempts: 2,
      bestScore: 0.6,
      masteredAt: null,
    });
    const first = "2026-04-01T12:00:00.000Z";
    const last = "2026-04-02T12:00:00.000Z";
    recordAssessment(d, exam, correct(d, ids.slice(0, 4)), first);
    recordAssessment(d, exam, [], last);
    expect(pathStats(d, pathId).current?.id).toBe(nodes[1].id);
    expect(d.nodeProgress[0]).toMatchObject({
      attempts: 4,
      bestScore: 0.8,
      masteredAt: first,
      lastAttemptAt: last,
    });
    expect(parseBackup(dump(d)).data.nodeProgress).toEqual(d.nodeProgress);
    expect(targetCount(0.56, 100)).toBe(56);
  });
  it("若診斷只通過第二節，第三節須等第一節完成才解鎖", () => {
    const { d, nodes, pathId } = fixture();
    const exam = diagnosticExam(d, pathId);
    expect(exam.trials.map((t) => t.ids.length)).toEqual([3, 3, 1]);
    recordAssessment(d, exam, correct(d, exam.trials[1].ids));
    expect(nodes.map((n) => n.status)).toEqual([
      "available",
      "mastered",
      "locked",
    ]);
    expect(d.nodeProgress).toHaveLength(1);
    expect(diagnosticExam(d, pathId).trials.map((t) => t.nodeId)).not.toContain(
      nodes[1].id,
    );
    const first = nodeExam(d, nodes[0])!;
    recordAssessment(d, first, correct(d, examIds(first)));
    expect(nodes.map((n) => n.status)).toEqual([
      "mastered",
      "mastered",
      "available",
    ]);
    expect(pathStats(d, pathId).current?.id).toBe(nodes[2].id);
    const last = nodeExam(d, nodes[2])!;
    recordAssessment(d, last, correct(d, examIds(last)));
    expect(pathStats(d, pathId)).toMatchObject({
      done: 3,
      complete: true,
      current: undefined,
    });
    expect(diagnosticExam(d, pathId).trials).toHaveLength(0);
  });
  it("空包不給分，多包和重複題目只出題一次，各節點分開計分", () => {
    const { d, nodes, pathId } = fixture();
    nodes[0].quizPackIds.push(nodes[1].quizPackIds[0]);
    expect(nodePool(d, nodes[0])).toHaveLength(12);
    const only = nodes[1].quizPackIds[0];
    nodes[0].quizPackIds = [only];
    d.questions = d.questions.filter(
      (q) => q.packId !== only || q.id === "new-1-0",
    );
    nodes[2].quizPackIds = [];
    const diag = diagnosticExam(d, pathId);
    expect(examIds(diag)).toEqual(["new-1-0"]);
    recordAssessment(d, diag, correct(d, examIds(diag)));
    expect(nodes.map((n) => n.status)).toEqual([
      "mastered",
      "mastered",
      "available",
    ]);
    expect(nodeExam(d, nodes[2])).toBeNull();
  });
});
