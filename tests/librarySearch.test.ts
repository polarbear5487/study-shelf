import { describe, expect, it } from "vitest";
import {
  buildLibraryIndex,
  filterLibrary,
  groupKey,
} from "../src/librarySearch";
import { sampleLibrary } from "../src/samples";

describe("包列表搜尋", () => {
  const { questions, packs, chapters } = sampleLibrary();
  const pack = packs.find((p) => p.type === "quiz")!;
  const base = questions.find((q) => q.packId === pack.id)!;
  const first = {
    ...base,
    question: "哪個結構具有 **FIFO**\n特性？",
    options: ["佇列", "堆疊"],
    explanation: "FIFO 是先進先出",
    tags: ["FIFO"],
  };
  const second = {
    ...base,
    id: "second",
    question: "排序的時間複雜度？",
    options: ["線性", "平方"],
    explanation: "平方時間",
    tags: ["重點"],
  };
  const empty = { ...pack, id: "empty", name: "未開始的包", chapterId: null };
  const loose = { ...second, id: "loose", packId: null, chapterId: null };
  const items = [first, second, loose];
  const index = buildLibraryIndex(
    items,
    [{ ...pack, name: "FIFO 練習" }, empty],
    chapters,
  );
  it("包名與內容各自命中，題目、標籤與解析重複出現同一個字只算一題", () => {
    const result = filterLibrary(items, index("ＦＩＦＯ"));
    expect(result.groups.get(pack.id)).toEqual({ reason: "包名符合", hits: 1 });
    expect(result.rows).toEqual([first, second]);
    expect(
      filterLibrary(items, index("Q: 哪個結構具有fifo特性?")).rows,
    ).toEqual([first]);
    expect(filterLibrary(items, index("佇列堆疊")).rows).toEqual([]);
  });
  it("空包、未分包與未指定章節可分別找到，套用狀態後只保留符合的項目", () => {
    const result = filterLibrary(items, index("未指定章節"));
    expect(result.groups.get(empty.id)).toEqual({
      reason: "章節符合",
      hits: 0,
    });
    expect(result.groups.get(groupKey(loose))).toEqual({
      reason: "章節符合",
      hits: 0,
    });
    expect(
      filterLibrary(items, index("未指定章節"), () => false).groups.size,
    ).toBe(0);
    expect(
      filterLibrary(items, index("#重點"), (item) => item === loose).rows,
    ).toEqual([loose]);
    expect(filterLibrary(items, index("未分包")).rows).toEqual([loose]);
  });
});
