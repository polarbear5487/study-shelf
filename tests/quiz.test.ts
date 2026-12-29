import { expect, test } from "vitest";
import { parseQuiz, grade, example } from "../src/quiz";
import { emptyLibrary, parseBackup, dump } from "../src/model";
test("五題混合題型，允許 CRLF、不同順序與全形數字", () => {
  const { items, errors } = parseQuiz(example.replace(/\n/g, "\r\n"));
  expect(errors).toEqual([]);
  expect(items.map((x) => x.type)).toEqual([
    "single",
    "multiple",
    "truefalse",
    "fill",
    "truefalse",
  ]);
  expect(
    items.map((q, i) => grade(q, ["B", "C,A", "A", " ８ ", "B"][i])),
  ).toEqual([true, true, true, true, false]);
  expect(grade(items[1], "A")).toBe(false);
});
test("逐題提示，選項與答案必須相符", () => {
  const { errors } = parseQuiz(
    example.replace("ANSWER: B", "ANSWER: X").replace("ANSWER: 8", "ANSWER:"),
  );
  expect(errors).toHaveLength(2);
  expect(errors[0]).toMatch("第 1 題");
  expect(errors[1]).toMatch("第 4 題");
});
test("JSON accepts a complete empty library and rejects orphan records", () => {
  const data = emptyLibrary();
  expect(parseBackup(dump(data)).data).toEqual(data);
  data.answerHistory.push({
    id: "id",
    questionId: "missing",
    ownerId: "local",
    sessionId: null,
    userAnswer: "A",
    answeredAt: new Date().toISOString(),
    isCorrect: false,
  });
  expect(() => parseBackup(dump(data))).toThrow(/關聯/);
});

test("多種 True/False 格式及多行解析", () => {
  const parsed = parseQuiz(
    "Q: 測試一\nTrue\nFalse\nANSWER: False\nEXPLAIN: 解一\n解二\n---\nQ: 測試二\nA. True\nB. False\nANSWER: A",
  );
  expect(parsed.errors).toEqual([]);
  expect(parsed.items[0]).toMatchObject({
    type: "truefalse",
    answer: "B",
    explanation: "解一\n解二",
  });
  expect(parsed.items[1]).toMatchObject({ type: "truefalse", answer: "A" });
});
test("拒絕不完整的題目，避免只存一部分", () => {
  for (const bad of [
    "Q: A\nA. x\nB. y",
    "Q: A\nA. x\nC. y\nANSWER: A",
    "Q: A\nANSWER: x\nQ: B\nANSWER: y",
    "Q: \nANSWER: x",
  ]) {
    expect(parseQuiz(bad).errors[0]).toContain("第 1 題");
  }
});
