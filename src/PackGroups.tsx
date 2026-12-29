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
import { groupKey, type GroupMatch } from "./librarySearch";
import { PackActions } from "./PackActions";
import { compareDate, type Item, type Progress, type SortBy } from "./packs";
import type { Chapter, Pack, Subject } from "./model";

const practiceTime = new Intl.DateTimeFormat("zh-TW", {
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
  hour: "2-digit",
  minute: "2-digit",
  hourCycle: "h23",
});

interface Listing {
  pack?: Pack;
  items: Item[];
  match?: GroupMatch;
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
      (sort === "lowest" &&
        (a.score.latestRatio ?? 2) - (b.score.latestRatio ?? 2)) ||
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
            {quiz && " · 正確率 " + stats.latestRate}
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
          {sorted.slice(0, limit).map(({ pack, items, score, match }) => {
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
                    {match && (
                      <div className="matches">
                        {match.reason}
                        {match.reason && match.hits > 0 && " · "}
                        {match.hits > 0 && "命中 " + match.hits + unit}
                      </div>
                    )}
                  </div>
                  <div className="packNumbers">
                    <strong>
                      {items.length}
                      <small>{unit}</small>
                    </strong>
                    {quiz && (
                      <span title="每題只採計最近一次作答">
                        {score.answered ? (
                          <>
                            已答 {score.answered} 題中答對{" "}
                            <b>{score.latestRate}</b>
                          </>
                        ) : (
                          "已答 0 題"
                        )}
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
                    {score.last ? (
                      <time dateTime={new Date(score.last).toISOString()}>
                        {quiz ? (
                          <>
                            最近練習{" "}
                            <span>{practiceTime.format(score.last)}</span>
                          </>
                        ) : (
                          "上次更新 " + ago(score.last)
                        )}
                      </time>
                    ) : quiz ? (
                      "尚未練習"
                    ) : (
                      "尚無筆記"
                    )}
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
  matches,
  quiz,
  sort,
  archived,
  summarize,
  query,
}: {
  subjectId: string;
  items: Item[];
  packs: Pack[];
  matches?: Map<string, GroupMatch>;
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
  const buckets = new Map<string, Item[]>();
  const loose = new Set<Item[]>();
  for (const item of items) {
    const key = groupKey(item);
    const list = buckets.get(key) ?? [];
    list.push(item);
    buckets.set(key, list);
    if (!item.packId) loose.add(list);
  }
  function add(rows: Item[], pack?: Pack) {
    const match = matches?.get(groupKey(pack ?? rows[0]));
    if (matches && !match) return;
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
      .listings.push({ pack, items: rows, score: summarize(rows), match });
  }
  for (const pack of packs) add(buckets.get(pack.id) ?? [], pack);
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
