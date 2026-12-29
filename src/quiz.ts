import type { Question } from "./model";
export type Parsed = Pick<
  Question,
  "question" | "type" | "options" | "answer" | "explanation"
>;
export const keyOf = (i: number) => String.fromCharCode(65 + i);

export const example = `---
Q: 哪一種資料結構採用先進先出（FIFO）？
A. 堆疊
B. 佇列
C. 樹
D. 圖
ANSWER: B
EXPLAIN: 佇列從尾端加入元素，從前端取出。
---
Q: 下列哪些是線性資料結構？
A. 陣列
B. 二元樹
C. 鏈結串列
ANSWER: A, C
EXPLAIN: 陣列與鏈結串列將資料排列成一個序列。
---
Q: 堆疊使用後進先出（LIFO）的順序。
A. True
B. False
ANSWER: True
EXPLAIN: 最後放入堆疊的元素會最先被取出。
---
Q: 一個位元組（byte）通常有幾個位元？請填阿拉伯數字。
ANSWER: 8
EXPLAIN: 一個 byte 通常包含 8 個 bits。
---
Q: 二分搜尋需要資料先排序。
True/False
ANSWER: True
EXPLAIN: 依賴有序性才能每次排除一半的搜尋範圍。
---`;

function parseBlock(block: string): Parsed {
  const lines = block.split("\n").map((s) => s.trimEnd());
  if (!/^Q\s*[:：]/i.test(lines[0])) throw Error("請以 Q: 開始題目。");
  if (lines.slice(1).some((l) => /^\s*Q\s*[:：]/i.test(l)))
    throw Error("發現第二個 Q:，題目之間需要用 --- 分隔。");
  const ai = lines.findIndex((l) => /^\s*ANSWER\s*[:：]/i.test(l));
  if (ai === -1) throw Error("缺少 ANSWER: 正確答案。");
  const ei = lines.findIndex((l) => /^\s*EXPLAIN\s*[:：]/i.test(l));
  if (ei !== -1 && ei < ai) throw Error("請把 EXPLAIN: 放在 ANSWER: 後面。");
  if (lines.slice(ai + 1, ei < 0 ? undefined : ei).some((l) => l.trim()))
    throw Error("ANSWER: 後有多餘內容，請以 EXPLAIN: 開始解析。");
  const text = lines[ai].replace(/^\s*ANSWER\s*[:：]/i, "").trim();
  if (!text) throw Error("ANSWER: 不可空白。");
  const explanation =
    ei < 0
      ? ""
      : lines
          .slice(ei)
          .join("\n")
          .replace(/^\s*EXPLAIN\s*[:：]/i, "")
          .trim();
  const prompt = [lines[0].replace(/^Q\s*[:：]/i, "").trim()];
  let options: string[] = [];
  for (const line of lines.slice(1, ai)) {
    const match = line.match(/^\s*([A-Z])[.．、)]\s*(.*)$/i);
    if (match) {
      if (match[1].toUpperCase() !== keyOf(options.length))
        throw Error(
          "選項需從 A. 依序排列，預期 " + keyOf(options.length) + ".",
        );
      if (!match[2].trim()) throw Error(match[1] + " 選項不可空白。");
      options.push(match[2].trim());
    } else if (
      /^true\s*[/／,，]\s*false$/i.test(line.trim()) &&
      !options.length
    )
      options = ["True", "False"];
    else if (/^(true|false)$/i.test(line.trim()) && options.length < 2)
      options.push(line.trim());
    else if (/^\s*[A-Z][:：]\s*/.test(line))
      throw Error("選項請使用 A.、B. 的格式。");
    else if (options.length) options[options.length - 1] += "\n" + line;
    else prompt.push(line);
  }
  options = options.map((x) => x.trim());
  const question = prompt.join("\n").trim();
  if (!question) throw Error("Q: 題目不可空白。");
  if (!options.length) {
    if (/^(true|false)$/i.test(text)) options = ["True", "False"];
    else return { type: "fill", question, options, answer: text, explanation };
  }
  if (options.length < 2) throw Error("選擇題至少需要兩個選項。");
  const tf =
    options.length === 2 && options.join("/").toLowerCase() === "true/false";
  const value = tf
    ? text.replace(/^true$/i, "A").replace(/^false$/i, "B")
    : text;
  const keys = value
    .toUpperCase()
    .split(/[\s,，、;/；]+/)
    .sort();
  if (
    keys.some(
      (k) => !/^[A-Z]$/.test(k) || k.charCodeAt(0) - 65 >= options.length,
    )
  )
    throw Error("ANSWER: 請填現有的選項字母，多選請用逗號分隔。");
  if (new Set(keys).size !== keys.length || (tf && keys.length !== 1))
    throw Error("答案重複或是非題有多個答案。");
  return {
    question,
    options: tf ? ["True", "False"] : options,
    type: tf ? "truefalse" : keys.length > 1 ? "multiple" : "single",
    answer: keys.join(","),
    explanation,
  };
}

export function parseQuiz(raw: string) {
  const items: Parsed[] = [],
    errors: string[] = [];
  raw
    .replace(/\r\n?/g, "\n")
    .split(/^[ \t]*---[ \t]*$/m)
    .map((s) => s.trim())
    .filter(Boolean)
    .forEach((block, i) => {
      try {
        items.push(parseBlock(block));
      } catch (e) {
        errors.push(`第 ${i + 1} 題：${(e as Error).message}`);
      }
    });
  if (!items.length && !errors.length)
    errors.push("尚未找到題目，請貼上 Q: 開始的內容。");
  return { items, errors };
}
export function grade(q: Parsed, value: string) {
  const normalize = (s: string) =>
    s.normalize("NFKC").trim().replace(/\s+/g, " ").toLowerCase();
  return q.type === "fill"
    ? normalize(q.answer) === normalize(value)
    : q.answer === value.split(",").sort().join(",");
}
export function answerText(q: Parsed) {
  return q.type === "fill"
    ? q.answer
    : q.answer
        .split(",")
        .map((k) => k + ". " + q.options[k.charCodeAt(0) - 65])
        .join("、");
}
