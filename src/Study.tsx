import {
  useState,
  useMemo,
  useEffect,
  useDeferredValue,
  type ReactNode,
} from "react";
import {
  Archive,
  ArrowLeft,
  ArrowUp,
  ArrowUpDown,
  CheckCircle2,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Eye,
  EyeOff,
  FileText,
  Folder,
  Layers,
  List,
  ListChecks,
  Pencil,
  Play,
  Plus,
  RotateCcw,
  Search,
  SquareCheckBig,
  Target,
  Trash2,
  Upload,
  Route,
  X,
} from "lucide-react";
import {
  useApp,
  displayDate,
  ImportButton,
  Dialog,
  Empty,
  SubjectTabs,
} from "./core";
import {
  types,
  removeQuestions,
  type Note,
  type Pack,
  type Question,
  type Subject,
} from "./model";
import { Badge } from "./Dashboard";
import { buildLibraryIndex, filterLibrary } from "./librarySearch";
import { PackGroups } from "./PackGroups";
import { BatchBar, PackActions } from "./PackActions";
import {
  attemptsFor,
  compareDate,
  compareScore,
  type Item,
  type Status,
  type SortBy,
} from "./packs";
import { answerText, keyOf } from "./quiz";
import Markdown from "./Markdown";

export function ScrollTop() {
  const [visible, set] = useState(false);
  useEffect(() => {
    const onScroll = () => set(window.scrollY > 280);
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);
  return visible ? (
    <button
      title="回到頂部"
      aria-label="回到頂部"
      className="toTop"
      onClick={() =>
        window.scrollTo({
          top: 0,
          behavior: matchMedia("(prefers-reduced-motion: reduce)").matches
            ? "auto"
            : "smooth",
        })
      }
    >
      <ArrowUp />
    </button>
  ) : null;
}

function QuestionPreview({ q }: { q: Question }) {
  const { open } = useApp();
  const [revealed, setRevealed] = useState(false);
  return (
    <div className="questionPreview">
      <div className="trail">
        <span className="pill">{types[q.type]}</span>
        {q.source}
        {q.tags.map((t) => (
          <span key={t}>#{t}</span>
        ))}
      </div>
      <Markdown text={q.question} />
      {q.options.map((o, i) => (
        <Markdown key={i} text={keyOf(i) + ". " + o} />
      ))}
      <div className="previewActions">
        <button
          className="btn"
          aria-expanded={revealed}
          onClick={() => setRevealed(!revealed)}
        >
          {revealed ? <EyeOff /> : <Eye />}
          {revealed ? "隱藏答案" : "顯示答案"}
        </button>
        <button
          className="btn primary"
          onClick={() => {
            setRevealed(false);
            open({ kind: "practice", ids: [q.id] });
          }}
        >
          <Play />
          練習這題
        </button>
      </div>
      {revealed && (
        <div className="solution">
          <Markdown text={"**正確答案**　" + answerText(q)} />
          <h4>解析</h4>
          <Markdown text={q.explanation || "未提供解析"} />
        </div>
      )}
    </div>
  );
}
export function QuestionDialog({ id }: { id: string }) {
  const { d } = useApp();
  const q = d.questions.find((x) => x.id === id);
  return (
    <Dialog title="題目預覽" wide>
      {q && <QuestionPreview key={id} q={q} />}
    </Dialog>
  );
}

const size = 12;
function ItemList({
  rows,
  quiz,
  pack,
  global,
  attempts,
  nodeId,
}: {
  rows: Item[];
  quiz: boolean;
  pack?: Pack;
  global: boolean;
  attempts: ReturnType<typeof attemptsFor>;
  nodeId?: string;
}) {
  const { d, open, change, go } = useApp();
  const [expand, setExpand] = useState("");
  const [page, setPage] = useState(1);
  const [selected, select] = useState<Set<string> | null>(null);
  const packs = new Map(d.packs.map((p) => [p.id, p.name]));
  const subjects = new Map(d.subjects.map((s) => [s.id, s.name]));
  const chapters = new Map(d.chapters.map((c) => [c.id, c.name]));
  const max = Math.ceil(rows.length / size);
  const current = Math.min(max, page);
  const jump = (n: number) => {
    setPage(n);
    setExpand("");
    window.scrollTo(0, 0);
  };
  function check(id: string) {
    const next = new Set(selected);
    if (next.has(id)) next.delete(id);
    else next.add(id);
    select(next);
  }
  const remove = (id: string) =>
    open({
      kind: "confirm",
      title: "刪除題目",
      detail: "將一併刪除此題所有作答紀錄，無法復原。",
      action: () => change((data) => removeQuestions(data, [id]), "已刪除題目"),
    });
  if (!rows.length)
    return (
      <Empty>
        <h3>沒有{quiz ? "題目" : "筆記"}</h3>
        <p>請檢查篩選條件，或匯入新的學習資料。</p>
      </Empty>
    );
  return (
    <>
      {selected ? (
        <BatchBar
          selected={selected}
          items={rows}
          finish={() => select(null)}
          selectAll={() =>
            select(
              selected.size === rows.length
                ? new Set()
                : new Set(rows.map((item) => item.id)),
            )
          }
        />
      ) : (
        <div className="rowControls">
          <span>
            共 {rows.length} {quiz ? "題" : "篇"}
            {max > 1 && " · 第 " + current + " / " + max + " 頁"}
          </span>
          <button onClick={() => select(new Set())}>
            <SquareCheckBig />
            批次操作
          </button>
        </div>
      )}
      <div className="rows itemList">
        {rows.slice((current - 1) * size, current * size).map((item) => {
          const isQ = "question" in item;
          const ok = attempts.latest.get(item.id)?.isCorrect;
          const label = isQ ? item.question : item.title;
          const summary = attempts.summarize([item]);
          const meta = [
            isQ && ok !== undefined && "正確率 " + summary.rate,
            global && subjects.get(item.subjectId),
            !pack && (packs.get(item.packId || "") || "未分包"),
            !pack && (chapters.get(item.chapterId || "") || "未指定章節"),
            isQ ? types[item.type] : displayDate(item.updatedAt),
            ...item.tags.map((t) => "#" + t),
          ]
            .filter(Boolean)
            .join(" · ");
          const show = !selected && expand === item.id;
          return (
            <div className={"entry" + (show ? " expanded" : "")} key={item.id}>
              <div className="row">
                {selected && (
                  <input
                    type="checkbox"
                    aria-label={"選取 " + label}
                    checked={selected.has(item.id)}
                    onChange={() => check(item.id)}
                  />
                )}
                <button
                  className="rowMain"
                  aria-expanded={!selected && isQ ? !!show : undefined}
                  onClick={() =>
                    selected
                      ? check(item.id)
                      : isQ
                        ? setExpand(show ? "" : item.id)
                        : go(
                            "note/" +
                              item.id +
                              (nodeId ? "?node=" + nodeId : ""),
                          )
                  }
                >
                  {!selected && !isQ && <FileText />}
                  <div className="rowText">
                    <strong>{label}</strong>
                    <small>
                      {isQ && (
                        <span
                          className={
                            ok === undefined ? "" : ok ? "green" : "red"
                          }
                        >
                          {ok === undefined ? "未作答" : ok ? "答對" : "答錯"}
                          {" · "}
                        </span>
                      )}
                      {meta}
                    </small>
                  </div>
                  {!selected && (isQ ? <ChevronDown /> : <ChevronRight />)}
                </button>
                {!selected && isQ && (
                  <button
                    className="icon delete"
                    aria-label="刪除題目"
                    onClick={() => remove(item.id)}
                  >
                    <Trash2 />
                  </button>
                )}
              </div>
              {show && isQ && <QuestionPreview q={item} />}
            </div>
          );
        })}
      </div>
      {max > 1 && (
        <div className="pagination">
          <button
            className="btn"
            disabled={current <= 1}
            onClick={() => jump(current - 1)}
          >
            <ChevronLeft />
            上一頁
          </button>
          <select
            aria-label="跳至頁碼"
            value={current}
            onChange={(e) => jump(Number(e.target.value))}
          >
            {Array.from({ length: max }, (_, i) => (
              <option key={i} value={i + 1}>
                第 {i + 1} / {max} 頁
              </option>
            ))}
          </select>
          <button
            className="btn"
            disabled={current >= max}
            onClick={() => jump(current + 1)}
          >
            下一頁
            <ChevronRight />
          </button>
        </div>
      )}
    </>
  );
}

function SummaryCell({
  icon,
  value,
  label,
  action,
  unit = "",
  title,
}: {
  icon: ReactNode;
  label: string;
  value: string | number;
  unit?: string;
  action?: () => void;
  title?: string;
}) {
  const body = (
    <>
      <span>{icon}</span>
      <div>
        {label}
        <strong>
          {value}
          <small>{unit}</small>
        </strong>
      </div>
    </>
  );
  return action ? (
    <button className="summaryCell" onClick={action} title={title}>
      {body}
      <ChevronRight />
    </button>
  ) : (
    <div className="summaryCell" title={title}>
      {body}
    </div>
  );
}

type View = "packs" | "all" | "archive";
export function LibraryView({
  subject,
  quiz,
  pack,
  query = "",
}: {
  subject?: Subject;
  quiz: boolean;
  pack?: Pack;
  query?: string;
}) {
  const { d, open, go } = useApp();
  const params = new URLSearchParams(query);
  const [filter, setFilter] = useState("");
  const sid = subject?.id || filter;
  const [view, show] = useState<View>(() =>
    pack || params.get("view") === "all"
      ? "all"
      : params.get("view") === "archive"
        ? "archive"
        : subject
          ? "packs"
          : "all",
  );
  const [loose, setLoose] = useState<string | null>(params.get("loose"));
  const [status, setStatus] = useState<Status>(
    params.get("status") === "wrong"
      ? "wrong"
      : params.get("status") === "new"
        ? "new"
        : "all",
  );
  const [sort, setSort] = useState<SortBy>("latest");
  const [text, setText] = useState(params.get("q") || "");
  const search = useDeferredValue(text.trim());
  const fromNode =
    pack &&
    d.pathNodes.find(
      (n) =>
        n.id === params.get("node") &&
        (quiz ? n.quizPackIds : n.notePackIds).includes(pack.id),
    );
  const base = subject
    ? "subject/" + sid + (quiz ? "/quiz" : "/notes")
    : quiz
      ? "quiz"
      : "notes";
  const chapter = pack && d.chapters.find((c) => c.id === pack.chapterId);
  const isArchive = pack ? pack.archived : view === "archive";
  const mode = quiz ? "quiz" : "note";
  const packs = useMemo(
    () =>
      d.packs.filter(
        (p) =>
          p.type === mode &&
          (!sid || p.subjectId === sid) &&
          p.archived === isArchive,
      ),
    [d.packs, mode, sid, isArchive],
  );
  const attempts = useMemo(() => attemptsFor(d), [d.answerHistory]);
  const items = useMemo(() => {
    const active = new Set(packs.map((p) => p.id));
    return (quiz ? d.questions : d.notes).filter((x) => {
      if (pack) return x.packId === pack.id;
      if (sid && x.subjectId !== sid) return false;
      if (loose !== null) return !x.packId && (x.chapterId ?? "") === loose;
      return x.packId ? active.has(x.packId) : !isArchive;
    });
  }, [pack, quiz, d.notes, d.questions, packs, sid, isArchive, loose]);
  const summary = useMemo(() => attempts.summarize(items), [items, attempts]);
  const indexing = !!search;
  const index = useMemo(
    () => (indexing ? buildLibraryIndex(items, packs, d.chapters) : undefined),
    [items, d.chapters, packs, indexing],
  );
  const { rows: visible, groups } = useMemo(() => {
    const result = filterLibrary(
      items,
      index?.(search),
      status === "all"
        ? undefined
        : (item) => attempts.matchesStatus(item, status),
    );
    if (view !== "all") return result;
    const matching = result.rows;
    const scores =
      sort === "lowest"
        ? new Map(matching.map((item) => [item.id, attempts.summarize([item])]))
        : null;
    matching.sort(
      (a, b) =>
        (scores && compareScore(scores.get(a.id)!, scores.get(b.id)!)) ||
        compareDate(a, b, sort),
    );
    return result;
  }, [items, search, index, status, sort, attempts, view]);
  const filters = new URLSearchParams();
  if (status !== "all") filters.set("status", status);
  if (search) filters.set("q", search);
  const queryLink = filters.toString() ? "?" + filters.toString() : "";
  const switchView = (next: View) => {
    if (params.has("view") || params.has("loose")) {
      go(base + (next === "packs" ? "" : "?view=" + next));
      return;
    }
    show(next);
    setLoose(null);
    if (next === "archive" || view === "archive") {
      setStatus("all");
      setText("");
    }
  };
  const packName = quiz ? "測驗包" : "筆記包";
  const title = pack?.name || subject?.name || (quiz ? "測驗題庫" : "所有筆記");
  const entriesName = quiz ? "全部題目" : "全部筆記";
  const label = quiz ? "測驗" : "筆記";
  const scope = pack ? "pack" : "subject";
  const start = () =>
    open({
      kind: "setup",
      scope,
      subjectId: sid || undefined,
      packId: pack?.id,
      nodeId: fromNode?.id,
      chapterId: pack?.chapterId,
    });
  const wrong = summary.wrong;
  const actions = (
    <div className="actions">
      {pack && <PackActions pack={pack} detail />}
      {pack && !pack.archived && (
        <button
          className="btn"
          onClick={() =>
            open({
              kind: "editor",
              subjectId: sid,
              chapterId: pack.chapterId,
              packId: pack.id,
              mode: quiz ? "quiz" : "notes",
            })
          }
        >
          <Upload />
          {quiz ? "匯入測驗" : "匯入筆記"}
        </button>
      )}
      {!pack && <ImportButton subjectId={sid} mode={quiz ? "quiz" : "notes"} />}
      {quiz ? (
        <button
          className="btn primary"
          disabled={items.length === 0 || (isArchive && !pack)}
          onClick={start}
        >
          <Play />
          開始測驗
        </button>
      ) : (
        !pack?.archived && (
          <button
            className="btn primary"
            onClick={() =>
              open({
                kind: "editor",
                subjectId: sid,
                chapterId: pack?.chapterId,
                packId: pack?.id,
                mode: "write",
              })
            }
          >
            <Plus />
            新增筆記
          </button>
        )
      )}
    </div>
  );
  return (
    <section className="shelf packShelf">
      <div className="crumb">
        <a className="back" href="#/">
          <ChevronLeft />
          科目總覽
        </a>
        {fromNode && (
          <>
            <ChevronRight />
            <a href={"#/path/" + fromNode.pathId + "/" + fromNode.id}>
              <Route />
              回到學習路徑
            </a>
          </>
        )}
        {pack && !fromNode && (
          <>
            <ChevronRight />
            <a href={"#/" + base + (pack.archived ? "?view=archive" : "")}>
              {subject?.name} · {packName}
            </a>
          </>
        )}
      </div>
      <div className="heading">
        <div className="subjectHead">
          {subject && <Badge subject={subject} />}
          <div>
            <h1>{title}</h1>
            {pack ? (
              <span className="category">
                {pack.archived && "已封存 · "}
                {chapter?.name ?? "未指定章節"} · {pack.source} ·{" "}
                {displayDate(pack.createdAt)} 建立
              </span>
            ) : (
              subject && <span className="category">{subject.category}</span>
            )}
          </div>
        </div>
        {actions}
      </div>
      {pack?.description && (
        <p className="packDescription">{pack.description}</p>
      )}
      {!pack && (
        <div className="filterBar">
          {subject ? (
            <SubjectTabs subjectId={sid} section={quiz ? "quiz" : "notes"} />
          ) : (
            <select
              value={filter}
              aria-label="篩選科目"
              onChange={(e) => setFilter(e.target.value)}
            >
              <option value="">全部科目</option>
              {d.subjects.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name}（{s.category}）
                </option>
              ))}
            </select>
          )}
          <div className="viewSwitch">
            <button
              aria-pressed={view === "packs"}
              onClick={() => switchView("packs")}
            >
              <Layers />
              {packName}
            </button>
            <button
              aria-pressed={view === "all"}
              onClick={() => switchView("all")}
            >
              <List />
              {entriesName}
            </button>
            <button
              aria-pressed={view === "archive"}
              onClick={() => switchView("archive")}
            >
              <Archive />
              已封存
            </button>
          </div>
        </div>
      )}
      {quiz && (
        <div className="studyStats">
          {pack ? (
            <SummaryCell
              label="已作答"
              icon={<CheckCircle2 />}
              value={summary.answered}
              unit="題"
            />
          ) : (
            <SummaryCell
              label={isArchive ? "封存包" : "測驗包"}
              icon={<Layers />}
              value={packs.length}
              unit="包"
            />
          )}
          <SummaryCell
            label="題目總數"
            icon={<ListChecks />}
            value={items.length}
            unit="題"
          />
          <SummaryCell
            label="正確率"
            icon={<Target />}
            value={pack ? summary.latestRate : summary.rate}
            title={
              pack
                ? "依已作答的 " + summary.answered + " 題各自最後一次作答計算"
                : summary.correct + " / " + summary.total + " 次答對"
            }
          />
          <SummaryCell
            label="待複習"
            icon={<RotateCcw />}
            value={wrong.length}
            unit="題"
            action={
              wrong.length
                ? () => open({ kind: "practice", ids: wrong })
                : undefined
            }
            title="直接練習最近一次答錯的題目"
          />
        </div>
      )}
      <div className="libraryTools">
        <label className="inSearch">
          <Search />
          <input
            type="search"
            aria-label="區內搜尋"
            placeholder={
              "搜尋" +
              (pack ? "" : "包名、章節、") +
              (quiz ? "題目" : "筆記") +
              "或標籤…"
            }
            value={text}
            onChange={(e) => setText(e.target.value)}
          />
        </label>
        {quiz && (
          <div className="statusTabs">
            {(
              [
                ["all", "全部"],
                ["wrong", "答錯"],
                ["new", "未作答"],
              ] as const
            ).map(([key, name]) => (
              <button
                key={key}
                aria-pressed={status === key}
                onClick={() => setStatus(key)}
              >
                {name}
              </button>
            ))}
          </div>
        )}
        <label className="sortBox">
          <ArrowUpDown />
          <select
            value={sort}
            aria-label="排序"
            onChange={(e) => setSort(e.target.value as SortBy)}
          >
            <option value="latest">最新</option>
            <option value="oldest">最舊</option>
            {quiz && <option value="lowest">正確率最低</option>}
          </select>
        </label>
      </div>
      {(queryLink || loose !== null) && (
        <div className="activeFilters">
          <span aria-live="polite">
            {loose !== null &&
              (d.chapters.find((c) => c.id === loose)?.name ?? "未指定章節") +
                " · 未分包 · "}
            {view === "all" ? (
              <>
                符合條件的{label}共 {visible.length} {quiz ? "題" : "篇"}
              </>
            ) : (
              <>
                找到 {groups.size} 組{label}結果
              </>
            )}
          </span>
          <button
            onClick={() => {
              setText("");
              setStatus("all");
              setLoose(null);
            }}
          >
            <X />
            清除篩選
          </button>
        </div>
      )}
      {view === "all" ? (
        <ItemList
          key={JSON.stringify([sid, status, search, sort, loose])}
          rows={visible}
          pack={pack}
          quiz={quiz}
          global={!sid}
          attempts={attempts}
          nodeId={fromNode?.id}
        />
      ) : (
        <PackGroups
          subjectId={sid}
          quiz={quiz}
          items={items}
          matches={queryLink ? groups : undefined}
          packs={packs}
          archived={isArchive}
          sort={sort}
          summarize={attempts.summarize}
          query={queryLink}
        />
      )}
    </section>
  );
}

export function NoteView({ note, query }: { note: Note; query?: string }) {
  const { d, open, change, go } = useApp();
  const subject = d.subjects.find((s) => s.id === note.subjectId)!;
  const chapter = d.chapters.find((c) => c.id === note.chapterId)!;
  const fromNode = d.pathNodes.find(
    (n) =>
      n.id === new URLSearchParams(query).get("node") &&
      n.notePackIds.includes(note.packId || ""),
  );
  const path = fromNode
    ? "path/" + fromNode.pathId + "/" + fromNode.id
    : "subject/" + subject.id + "/notes";
  const pack = d.packs.find((p) => p.id === note.packId);
  const remove = () =>
    open({
      kind: "confirm",
      title: "刪除筆記",
      detail: "確定刪除「" + note.title + "」？這個動作無法復原。",
      action: () =>
        change(
          (data) => {
            data.notes = data.notes.filter((n) => n.id !== note.id);
          },
          "已刪除筆記",
          () => go(pack ? "pack/" + pack.id : path),
        ),
    });
  const content =
    note.content.trim().startsWith("# " + note.title + "\n") ||
    note.content.trim() === "# " + note.title
      ? note.content
          .trim()
          .slice(note.title.length + 2)
          .trim()
      : note.content;
  return (
    <div className="reading">
      <div className="heading">
        <a className="back" href={"#/" + path}>
          <ArrowLeft />
          {fromNode ? "回到學習路徑" : subject.name}
        </a>
        <div className="actions">
          <button
            className="btn"
            onClick={() => open({ kind: "editor", mode: "write", note })}
          >
            <Pencil />
            編輯筆記
          </button>
          <button
            className="icon delete"
            aria-label="刪除筆記"
            onClick={remove}
          >
            <Trash2 />
          </button>
        </div>
      </div>
      <div className="paper">
        <div className="trail">
          <Folder />
          {chapter?.name ?? "未指定章節"}{" "}
          {pack && (
            <>
              {" "}
              /{" "}
              <a
                className="link"
                href={
                  "#/pack/" + pack.id + (fromNode ? "?node=" + fromNode.id : "")
                }
              >
                {pack.name}
              </a>
            </>
          )}{" "}
          · 更新於 {displayDate(note.updatedAt)}
        </div>
        <h1>{note.title}</h1>
        {note.tags.length > 0 && (
          <div className="tags">
            {note.tags.map((t) => (
              <span className="pill" key={t}>
                #{t}
              </span>
            ))}
          </div>
        )}
        <Markdown text={content} />
      </div>
    </div>
  );
}
