import { z } from "zod";
import {
  makePack,
  now,
  uid,
  type LearningPath,
  type Library,
  type Pack,
  type PathNode,
} from "./model";

const text = z.string().trim().min(1);
const definition = z.object({
  pathName: text,
  description: z.string().trim().default(""),
  nodes: z
    .array(
      z.object({
        title: text,
        noteTopics: z.array(text).default([]),
        quizCount: z.number().int().nonnegative().default(0),
        threshold: z.number().positive().max(1).default(0.8),
      }),
    )
    .min(1),
});

export type PathDefinition = z.infer<typeof definition>;
export type Bindings = Pick<PathNode, "notePackIds" | "quizPackIds">;

export const pathExample = JSON.stringify(
  {
    pathName: "線性代數基礎",
    nodes: [
      {
        title: "向量與內積",
        noteTopics: ["向量運算", "正交性"],
        quizCount: 5,
        threshold: 0.8,
      },
      {
        title: "矩陣運算",
        noteTopics: ["矩陣乘法", "反矩陣"],
        quizCount: 10,
        threshold: 0.8,
      },
      {
        title: "線性變換",
        noteTopics: ["核與像", "秩與零度"],
        quizCount: 10,
        threshold: 0.9,
      },
    ],
  },
  null,
  2,
);

export function validatePath(
  input: unknown,
  source: "json" | "manual" = "json",
): PathDefinition {
  const parsed = definition.safeParse(input);
  if (parsed.success) return parsed.data;
  const [field, index, property] = parsed.error.issues[0].path;
  const manual = source === "manual";
  if (field === "pathName")
    throw Error(manual ? "請填寫路徑名稱。" : "請填寫路徑名稱（pathName）。");
  if (field === "description")
    throw Error("路徑說明（description）必須是文字。");
  if (field !== "nodes" || typeof index !== "number")
    throw Error("請提供節點清單（nodes），至少需要一個節點。");
  const prefix = "第 " + (index + 1) + " 個節點";
  if (manual) {
    if (property === "threshold")
      throw Error(prefix + "的過關門檻須大於 0% 且不超過 100%。");
    if (property === "quizCount")
      throw Error(prefix + "的測驗題數須為非負整數，留空表示全部。");
    throw Error("請填寫" + prefix + "的名稱。");
  }
  if (property === "threshold")
    throw Error(
      prefix + "的過關門檻（threshold）須大於 0 且不超過 1，例如 0.8。",
    );
  if (property === "quizCount")
    throw Error(prefix + "的題數（quizCount）須為非負整數，0 表示全部。");
  if (property === "noteTopics")
    throw Error(
      prefix + "的筆記主題（noteTopics）須為文字陣列，主題不可空白。",
    );
  throw Error(prefix + "缺少名稱，請填寫 title。");
}

// The imported format cannot supply IDs, unrelated pack links or progress.
export function parsePathJson(raw: string): PathDefinition {
  const trimmed = raw.trim();
  if (!trimmed) throw Error("請貼上路徑 JSON，或先載入範例。");
  const fenced = trimmed.match(/^```(?:json)?\s*([\s\S]*?)\s*```$/i);
  let value: unknown;
  try {
    value = JSON.parse(fenced?.[1] ?? trimmed);
  } catch (e) {
    const location = /line (\d+) column (\d+)/.exec(String(e));
    const at = location
      ? "第 " + location[1] + " 行第 " + location[2] + " 欄附近的"
      : "";
    throw Error("JSON 格式有誤，請檢查" + at + "雙引號、逗號和括號。");
  }
  return validatePath(value);
}

function validateBindings(d: Library, subjectId: string, links: Bindings[]) {
  const available = new Map(
    d.packs.filter((p) => p.subjectId === subjectId).map((p) => [p.id, p.type]),
  );
  for (const link of links) {
    if (
      link.notePackIds.some((id) => available.get(id) !== "note") ||
      link.quizPackIds.some((id) => available.get(id) !== "quiz")
    )
      throw Error("請選取同一科目、類型相符的包。");
  }
}

export function updateBindings(d: Library, nodeId: string, links: Bindings) {
  const node = d.pathNodes.find((n) => n.id === nodeId);
  const path = d.learningPaths.find((p) => p.id === node?.pathId);
  if (!node || !path) throw Error("找不到要調整的節點。");
  validateBindings(d, path.subjectId, [links]);
  node.notePackIds = [...new Set(links.notePackIds)];
  node.quizPackIds = [...new Set(links.quizPackIds)];
}

// The node order is the only source of prerequisites for linear paths.
// An explicit selection reuses packs. Otherwise create one per missing type.
export function addLearningPath(
  d: Library,
  subjectId: string,
  definition: PathDefinition,
  bindings?: Bindings[],
) {
  if (!d.subjects.some((subject) => subject.id === subjectId))
    throw Error("找不到這個科目。");
  if (bindings && bindings.length !== definition.nodes.length)
    throw Error("節點和包的數量不符，請重新選取。");
  if (bindings) validateBindings(d, subjectId, bindings);
  const path: LearningPath = {
    id: uid(),
    subjectId,
    name: definition.pathName,
    description: definition.description,
    ownerId: "local",
    createdAt: now(),
  };
  const ids = definition.nodes.map(() => uid());
  const nodes = definition.nodes.map((node, order): PathNode => {
    const link = bindings?.[order];
    function packsFor(type: Pack["type"]) {
      const note = type === "note";
      const selected = note ? link?.notePackIds : link?.quizPackIds;
      if (selected?.length) return [...new Set(selected)];
      const pack = makePack({
        subjectId,
        chapterId: null,
        type,
        name:
          path.name +
          " · " +
          (order + 1) +
          ". " +
          node.title +
          (note ? " 筆記" : " 測驗"),
        description: note ? node.noteTopics.join("、") : "",
        source: bindings ? "手動" : "AI生成",
        createdAt: path.createdAt,
      });
      d.packs.push(pack);
      return [pack.id];
    }
    return {
      id: ids[order],
      ownerId: "local",
      pathId: path.id,
      title: node.title,
      order,
      prerequisiteNodeIds: order ? [ids[order - 1]] : [],
      notePackIds: packsFor("note"),
      quizPackIds: packsFor("quiz"),
      noteTopics: node.noteTopics,
      quizCount: node.quizCount,
      masteryThreshold: node.threshold,
      status: order ? "locked" : "available",
    };
  });
  d.learningPaths.push(path);
  for (const node of nodes) d.pathNodes.push(node);
  return path.id;
}
