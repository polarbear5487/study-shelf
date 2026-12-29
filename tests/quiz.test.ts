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
    userAnswer: "A",
    answeredAt: new Date().toISOString(),
    isCorrect: false,
  });
  expect(() => parseBackup(dump(data))).toThrow(/關聯/);
});
