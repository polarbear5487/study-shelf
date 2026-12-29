import { types, type Chapter, type Pack } from "./model";
import type { Item } from "./packs";

// Use the same key for the search results and the cards, including loose items.
export function groupKey(row: Item | Pack) {
  if (!("packId" in row)) return row.id;
  return row.packId ?? ":" + row.subjectId + ":" + (row.chapterId ?? "");
}

const normalize = (value: string) =>
  value
    .normalize("NFKC")
    .toLowerCase()
    .replace(/[\s\u200b\u2060]+/gu, "");

function contentText(item: Item) {
  const fields =
    "question" in item
      ? [
          item.question,
          types[item.type],
          ...item.options,
          item.answer,
          item.explanation,
        ]
      : [item.title, item.content];
  // Allow searching a rendered question with Markdown emphasis or inline code.
  if ("question" in item) {
    const plain = item.question.replace(/\*\*|__|`/g, "");
    if (plain !== item.question) fields.push(plain);
  }
  // Keep field boundaries so adjacent options can't accidentally match as a word.
  return [...fields, ...item.tags.map((tag) => "#" + tag)]
    .map((s) => normalize(s.replace(/data:image\/[^)\s]+/gi, "")))
    .join("\n");
}

export type GroupMatch = { reason?: string; hits: number };
interface SearchMatches {
  reasons: Map<string, string>;
  matchesContent: (item: Item) => boolean;
}

export function buildLibraryIndex(
  items: Item[],
  packs: Pack[],
  chapters: Chapter[],
) {
  const names = new Map(chapters.map((c) => [c.id, normalize(c.name)]));
  const groups = new Map<
    string,
    { name: string; chapter: string; info: string }
  >();
  function add(row: Item | Pack) {
    const key = groupKey(row);
    if (groups.has(key)) return;
    groups.set(key, {
      name: "name" in row ? normalize(row.name) : "未分包",
      chapter: names.get(row.chapterId ?? "") ?? "未指定章節",
      info:
        "description" in row
          ? normalize(row.description) + "\n" + normalize(row.source)
          : "",
    });
  }
  for (const pack of packs) add(pack);
  const contents = new Map(
    items.map((item) => {
      if (!item.packId) add(item);
      return [item.id, contentText(item)];
    }),
  );

  return (text: string): SearchMatches => {
    const term = normalize(text);
    const prompt = term.replace(/^q:(?=.)/, "");
    const reasons = new Map<string, string>();
    for (const [key, group] of groups) {
      if (group.name.includes(term)) reasons.set(key, "包名符合");
      else if (group.chapter.includes(term)) reasons.set(key, "章節符合");
      else if (group.info.includes(term)) reasons.set(key, "包資訊符合");
    }
    return {
      reasons,
      matchesContent(item: Item) {
        return contents
          .get(item.id)!
          .includes("question" in item ? prompt : term);
      },
    };
  };
}

// A matching title or chapter includes the whole pack, but only matching rows
// count as content hits. Apply the status filter to both before counting.
export function filterLibrary(
  items: Item[],
  search: SearchMatches | undefined,
  matchesStatus?: (item: Item) => boolean,
) {
  const groups = new Map<string, GroupMatch>();
  if (!search && !matchesStatus) return { rows: items.slice(), groups };
  if (search && !matchesStatus) {
    for (const [key, reason] of search.reasons)
      groups.set(key, { reason, hits: 0 });
  }
  const rows = items.filter((item) => {
    if (matchesStatus && !matchesStatus(item)) return false;
    const key = groupKey(item);
    const reason = search?.reasons.get(key);
    const hit = !search || search.matchesContent(item);
    if (!reason && !hit) return false;
    const group = groups.get(key) ?? { reason, hits: 0 };
    if (hit) group.hits++;
    groups.set(key, group);
    return true;
  });
  return { rows, groups };
}
