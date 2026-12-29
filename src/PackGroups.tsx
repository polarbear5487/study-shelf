import { useState, type CSSProperties } from "react";
import {
  Archive,
  ChevronDown,
  ChevronRight,
  Clock3,
  FolderOpen,
  FolderClosed,
  Layers,
  NotebookText,
  Play,
  Plus,
  FolderInput,
  CalendarDays,
} from "lucide-react";
import { useApp, ago, displayDate, Empty } from "./core";
import { PackActions } from "./PackActions";
import {
  compareDate,
  compareScore,
  type Item,
  type Progress,
  type SortBy,
} from "./packs";
import type { Chapter, Pack, Subject } from "./model";

interface Listing {
  pack?: Pack;
  items: Item[];
  hits: number;
  score: Progress;
}
interface Group {
  subject: Subject;
  chapter?: Chapter;
  listings: Listing[];
}

function ChapterGroup({
  group,
  quiz,
  global,
  archived,
  query,
  summarize,
  sort,
}: {
  group: Group;
  quiz: boolean;
  global: boolean;
  archived: boolean;
  query: string;
  summarize: (items: Item[]) => Progress;
  sort: SortBy;
}) {
  const { open } = useApp();
  const [closed, toggle] = useState(false);
  const [limit, setLimit] = useState(6);
  const { subject, chapter, listings } = group;
  const title = chapter?.name ?? "未指定章節";
  const chapterId = chapter?.id ?? null;
  const all = listings.flatMap((x) => x.items);
  const stats = summarize(all);
  const packs = listings.filter((x) => x.pack).length;
  const unit = quiz ? " 題" : " 篇";
  const sorted = listings.slice().sort((a, b) => {
    if (!a.pack || !b.pack) return a.pack ? -1 : 1;
    return (
      (sort === "lowest" && compareScore(a.score, b.score)) ||
      compareDate(a.pack, b.pack, sort)
    );
  });
  return (
    <section
      className="chapterGroup"
      style={{ "--accent": subject.color } as CSSProperties}
    >
      <div className="chapterTitle">
        <button aria-expanded={!closed} onClick={() => toggle(!closed)}>
          <ChevronDown />
          {closed ? <FolderClosed /> : <FolderOpen />}
          <strong>
            {global && subject.name + " / "}
            {title}
          </strong>
          <span>
            {packs} 包 · {all.length}
            {unit}
            {quiz && " · 正確率 " + stats.rate}
          </span>
        </button>
        {!archived &&
          (quiz && all.length > 0 ? (
            <button
              className="chAction"
              onClick={() =>
                open({
                  kind: "setup",
                  scope: "chapter",
                  subjectId: subject.id,
                  chapterId,
                })
              }
            >
              <Play />
              章節測驗
            </button>
          ) : (
            <button
              className="chAction"
              onClick={() =>
                open({
                  kind: "editor",
                  mode: quiz ? "quiz" : "write",
                  subjectId: subject.id,
                  chapterId,
                })
              }
            >
              <Plus />
              {quiz ? "匯入測驗" : "寫筆記"}
            </button>
          ))}
      </div>
      {!closed && (
        <>
          {sorted.slice(0, limit).map(({ pack, items, score, hits }) => {
            const href = pack
              ? "#/pack/" + pack.id + query
              : "#/subject/" +
                subject.id +
                (quiz ? "/quiz" : "/notes") +
                (query ? query + "&" : "?") +
                "view=all&loose=" +
                (chapterId ?? "");
            return (
              <article
                className={"packCard" + (!pack ? " loose" : "")}
                key={pack?.id || "loose"}
              >
                <a className="packOpen" href={href}>
                  <span className="packArt">
                    {!pack ? (
                      <FolderInput />
                    ) : archived ? (
                      <Archive />
                    ) : quiz ? (
                      <Layers />
                    ) : (
                      <NotebookText />
                    )}
                  </span>
                  <div className="packInfo">
                    <div className="packTitle">
                      <strong>{pack?.name ?? "未分包"}</strong>
                      {pack && (
                        <span className="sourceLabel">{pack.source}</span>
                      )}
                    </div>
                    <div className="packMeta">
                      <span>{title}</span>
                      {pack && (
                        <>
                          <i />{" "}
                          <span>
                            <CalendarDays />
                            {displayDate(pack.createdAt)} 建立
                          </span>
                        </>
                      )}
                    </div>
                    {pack?.description && <p>{pack.description}</p>}
                    {query && (
                      <div className="matches">
                        {hits} {quiz ? "題" : "篇"}符合篩選
                      </div>
                    )}
                  </div>
                  <div className="packNumbers">
                    <strong>
                      {items.length}
                      <small>{unit}</small>
                    </strong>
                    {quiz && (
                      <span>
                        正確率 <b>{score.rate}</b>
                      </span>
                    )}
                  </div>
                  <div
                    className="lastSession"
                    title={
                      score.last
                        ? new Date(score.last).toLocaleString("zh-TW")
                        : ""
                    }
                  >
                    <Clock3 />
                    {score.last
                      ? (quiz ? "上次練習 " : "上次更新 ") + ago(score.last)
                      : quiz
                        ? "尚未練習"
                        : "尚無筆記"}
                  </div>
                  <ChevronRight />
                </a>
                {pack && <PackActions pack={pack} />}
              </article>
            );
          })}
          {sorted.length > limit && (
            <button className="showMore" onClick={() => setLimit(limit + 6)}>
              顯示更多包（剩 {sorted.length - limit} 包）
              <ChevronDown />
            </button>
          )}
        </>
      )}
    </section>
  );
}

export function PackGroups({
  subjectId,
  items,
  packs,
  visible,
  quiz,
  sort,
  archived,
  summarize,
  query,
}: {
  subjectId: string;
  items: Item[];
  packs: Pack[];
  visible: Item[];
  quiz: boolean;
  sort: SortBy;
  archived: boolean;
  summarize: (items: Item[]) => Progress;
  query: string;
}) {
  const { d } = useApp();
  const subjectMap = new Map(d.subjects.map((s) => [s.id, s]));
  const chapterMap = new Map(d.chapters.map((c) => [c.id, c]));
  const groups = new Map<string, Group>();
  const filter = new URLSearchParams(query);
  const picked = new Set(visible.map((x) => x.id));
  const buckets = new Map<string, Item[]>();
  function bucket(
    row: { subjectId: string; chapterId: string | null },
    packId: string | null,
  ) {
    const key = packId ?? ":" + row.subjectId + ":" + (row.chapterId ?? "");
    if (!buckets.has(key)) buckets.set(key, []);
    return buckets.get(key)!;
  }
  const loose = new Set<Item[]>();
  for (const item of items) {
    const list = bucket(item, item.packId);
    list.push(item);
    if (!item.packId) loose.add(list);
  }
  function add(rows: Item[], pack?: Pack) {
    const hits = query
      ? rows.filter((r) => picked.has(r.id)).length
      : rows.length;
    if (query && !hits) {
      const emptyMatch =
        pack &&
        !rows.length &&
        !filter.has("status") &&
        [
          pack.name,
          pack.description,
          pack.source,
          chapterMap.get(pack.chapterId ?? "")?.name,
        ]
          .join(" ")
          .toLocaleLowerCase()
          .includes(filter.get("q") || "");
      if (!emptyMatch) return;
    }
    const { subjectId: sid, chapterId } = pack ?? rows[0];
    const id = sid + ":" + (chapterId ?? "");
    if (!groups.has(id))
      groups.set(id, {
        subject: subjectMap.get(sid)!,
        chapter: chapterMap.get(chapterId ?? ""),
        listings: [],
      });
    groups
      .get(id)!
      .listings.push({ pack, items: rows, score: summarize(rows), hits });
  }
  for (const pack of packs) add(bucket(pack, pack.id), pack);
  if (!archived) for (const rows of loose) add(rows);
  const ordered = [...groups.entries()].sort(
    ([, a], [, b]) =>
      a.subject.name.localeCompare(b.subject.name, "zh-TW") ||
      (a.chapter?.order ?? Infinity) - (b.chapter?.order ?? Infinity),
  );
  return ordered.length ? (
    <div className="packGroups">
      {ordered.map(([key, group]) => (
        <ChapterGroup
          key={key + query + archived}
          group={group}
          quiz={quiz}
          sort={sort}
          global={!subjectId}
          archived={archived}
          summarize={summarize}
          query={query}
        />
      ))}
    </div>
  ) : (
    <Empty>
      <h3>
        {query
          ? "沒有符合篩選的內容"
          : archived
            ? "這裡還沒有封存的包"
            : quiz
              ? "還沒有測驗包"
              : "還沒有筆記包"}
      </h3>
      <p>
        {query
          ? "試試其他關鍵字或清除篩選。"
          : archived
            ? "從包選單封存後，可在這裡找回。"
            : "匯入" +
              (quiz ? "測驗" : "筆記") +
              "後，每一批內容都會自動建立一個包。"}
      </p>
    </Empty>
  );
}
