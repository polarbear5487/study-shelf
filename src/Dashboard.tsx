import { useState, useMemo, type CSSProperties } from "react";
import {
  CalendarDays,
  LayoutGrid,
  List,
  ChevronDown,
  Ellipsis,
  Pencil,
  Trash2,
  Clock3,
  ArrowRight,
  Check,
  BookOpen,
  CodeXml,
  Cpu,
  ChartNoAxesCombined,
  Shapes,
  Network,
  Sigma,
  Atom,
  Languages,
  Landmark,
  Notebook,
  Dna,
  Calculator,
  ArrowDownWideNarrow,
} from "lucide-react";
import {
  ago,
  Categories,
  Counts,
  Dialog,
  Empty,
  ImportButton,
  NewSubject,
  useApp,
  useMenu,
} from "./core";
import { now, uid, removeSubjects, type Subject, type Library } from "./model";
import { ContinueLearning } from "./Paths";
import { latestAttempts } from "./session";
import { colors, removableSamples } from "./samples";

const icons = {
  tree: Network,
  sigma: Sigma,
  cpu: Cpu,
  code: CodeXml,
  shapes: Shapes,
  chart: ChartNoAxesCombined,
  atom: Atom,
  language: Languages,
  law: Landmark,
  book: BookOpen,
  dna: Dna,
  calc: Calculator,
};
const categories = ["大學課程", "研究所科目"] as const;
export function Badge({
  subject,
}: {
  subject: Pick<Subject, "icon" | "color">;
}) {
  const Icon = Object.hasOwn(icons, subject.icon)
    ? icons[subject.icon as keyof typeof icons]
    : Notebook;
  return (
    <span
      className="badge"
      style={{ "--accent": subject.color } as CSSProperties}
    >
      <Icon />
    </span>
  );
}

function buildStats(d: Library) {
  const stats = new Map(
    d.subjects.map((s) => [
      s.id,
      {
        notes: 0,
        questions: 0,
        attempts: 0,
        correct: 0,
        last: 0,
        wrong: [] as string[],
      },
    ]),
  );
  const subjectFor = new Map(d.questions.map((q) => [q.id, q.subjectId]));
  for (const n of d.notes) {
    const row = stats.get(n.subjectId)!;
    row.notes++;
    row.last = Math.max(Date.parse(n.updatedAt), row.last);
  }
  const last = latestAttempts(d.answerHistory);
  const archived = new Set(d.packs.filter((p) => p.archived).map((p) => p.id));
  for (const q of d.questions) {
    const row = stats.get(q.subjectId)!;
    row.questions++;
    if (
      last.get(q.id)?.isCorrect === false &&
      !(q.packId && archived.has(q.packId))
    )
      row.wrong.push(q.id);
    row.last = Math.max(row.last, Date.parse(q.createdAt));
  }
  for (const a of d.answerHistory) {
    const row = stats.get(subjectFor.get(a.questionId)!)!;
    row.attempts++;
    if (a.isCorrect) row.correct++;
    row.last = Math.max(row.last, Date.parse(a.answeredAt));
  }
  return stats;
}
export function Dashboard() {
  const { d, open, change } = useApp();
  const [cat, setCat] = useState("全部");
  const [sort, setSort] = useState("最近學習");
  const [list, setList] = useState(false);
  const { menu, setMenu } = useMenu();
  const stats = useMemo(() => buildStats(d), [d]);
  const samples = removableSamples(d);
  const date = new Date();
  const subjects = d.subjects
    .filter((s) => cat === "全部" || s.category === cat)
    .sort((a, b) => {
      if (sort === "科目名稱") return a.name.localeCompare(b.name, "zh-TW");
      if (sort === "最近學習") {
        const diff = stats.get(b.id)!.last - stats.get(a.id)!.last;
        if (diff) return diff;
      }
      return Date.parse(b.createdAt) - Date.parse(a.createdAt);
    });
  function remove(s: Subject) {
    open({
      kind: "confirm",
      title: "刪除科目",
      detail: `確定刪除「${s.name}」？這會一併刪除所有章節、筆記、題目與作答紀錄，無法復原。`,
      action: () =>
        change((data) => removeSubjects(data, [s.id]), "科目已刪除"),
    });
  }
  return (
    <>
      <section className="hero">
        <div className="heroText">
          <div className="date">
            <CalendarDays />
            {date.getFullYear()} 年 {date.getMonth() + 1} 月 {date.getDate()} 日
            <span>{date.toLocaleDateString("zh-TW", { weekday: "long" })}</span>
          </div>
          <h1>
            我的學習空間
            <svg
              className="rays"
              viewBox="0 0 32 32"
              fill="none"
              stroke="#ff9942"
              strokeWidth="4.2"
              strokeLinecap="round"
            >
              <path d="m4 13 4-10m5 15 10-10m-5 19 11-3" />
            </svg>
          </h1>
          <Counts d={d} />
        </div>
        <img src="./study.svg" className="heroImage" alt="" />
      </section>
      <ContinueLearning />
      <div className="heading">
        <h2>我的科目</h2>
        <div className="actions">
          <ImportButton />
          <NewSubject />
        </div>
      </div>
      <div className="tools">
        <Categories
          value={cat}
          options={["全部", ...categories]}
          onChange={setCat}
        />
        <div className="sorts">
          <label className="sort">
            <ArrowDownWideNarrow />
            <span>{sort}</span>
            <ChevronDown />
            <select
              value={sort}
              aria-label="排序"
              onChange={(e) => setSort(e.target.value)}
            >
              {["最近學習", "最新建立", "科目名稱"].map((s) => (
                <option key={s}>{s}</option>
              ))}
            </select>
          </label>
          <div className="toggle">
            {[LayoutGrid, List].map((Icon, i) => (
              <button
                key={i}
                className="icon"
                aria-label={i ? "清單檢視" : "格狀檢視"}
                aria-pressed={!!i === list}
                onClick={() => setList(!!i)}
              >
                <Icon />
              </button>
            ))}
          </div>
        </div>
      </div>
      {subjects.length ? (
        <div className={list ? "subjects isList" : "subjects"}>
          {subjects.map((s) => {
            const row = stats.get(s.id)!;
            const accuracy = row.attempts
              ? Math.round((100 * row.correct) / row.attempts) + "%"
              : "—";
            return (
              <article className="card" key={s.id}>
                <div className="subjectHead">
                  <Badge subject={s} />
                  <div>
                    <h3>
                      <a href={"#/subject/" + s.id + "/notes"}>{s.name}</a>
                    </h3>
                    <span className="category">{s.category}</span>
                  </div>
                </div>
                <button
                  aria-label={s.name + "選單"}
                  aria-expanded={menu === s.id}
                  className="icon more"
                  onClick={(e) => {
                    e.stopPropagation();
                    setMenu(menu === s.id ? "" : s.id);
                  }}
                >
                  <Ellipsis />
                </button>
                {menu === s.id && (
                  <div className="menu">
                    <button
                      onClick={() => open({ kind: "subject", subject: s })}
                    >
                      <Pencil />
                      編輯科目
                    </button>
                    <button className="red" onClick={() => remove(s)}>
                      <Trash2 />
                      刪除科目
                    </button>
                  </div>
                )}
                <div className="stats">
                  <div>
                    <a
                      className="statLink"
                      href={"#/subject/" + s.id + "/notes"}
                    >
                      <b>{row.notes}</b>筆記
                    </a>
                  </div>
                  <div>
                    <a
                      className="statLink"
                      href={"#/subject/" + s.id + "/quiz"}
                    >
                      <b>{row.questions}</b>測驗題
                    </a>
                  </div>
                  <div title={row.correct + " / " + row.attempts + " 次答對"}>
                    <b>{accuracy}</b>正確率
                  </div>
                </div>
                <div className="last">
                  <Clock3 />
                  {row.last ? "上次學習 · " : ""}
                  {ago(row.last)}
                  {row.wrong.length ? (
                    <button
                      className="dashReview"
                      aria-label={s.name + "待複習 " + row.wrong.length + " 題"}
                      onClick={() => open({ kind: "practice", ids: row.wrong })}
                    >
                      待複習 {row.wrong.length}
                      <ArrowRight />
                    </button>
                  ) : (
                    <ArrowRight />
                  )}
                </div>
              </article>
            );
          })}
        </div>
      ) : (
        <Empty>
          <h3>還沒有{cat === "全部" ? "科目" : cat}</h3>
          <NewSubject />
        </Empty>
      )}
      <footer className="local">
        {d.subjects.some((s) => s.id.startsWith("demo-"))
          ? "內含範例科目與示範作答紀錄。"
          : ""}
        資料儲存在此瀏覽器，請定期匯出備份。
        {samples.length > 0 && (
          <button
            onClick={() =>
              open({
                kind: "confirm",
                title: "清除範例科目",
                detail:
                  "將刪除 " +
                  samples.length +
                  " 個範例科目與相關作答紀錄。已新增內容或編輯筆記的科目會保留。",
                action: () =>
                  change((data) => removeSubjects(data, samples), "範例已清除"),
              })
            }
          >
            清除範例資料
          </button>
        )}
      </footer>
    </>
  );
}

export function SubjectEditor({ subject }: { subject?: Subject }) {
  const { open, d, change, busy, go } = useApp();
  const [name, setName] = useState(subject?.name || "");
  const [color, setColor] = useState(
    subject?.color || colors[d.subjects.length % colors.length],
  );
  const [icon, setIcon] = useState(subject?.icon || "book");
  const [category, setCategory] = useState<Subject["category"]>(
    subject?.category || categories[0],
  );
  const duplicate = d.subjects.some(
    (s) =>
      s.id !== subject?.id && s.name === name.trim() && category === s.category,
  );
  const save = () => {
    if (!name.trim() || duplicate || busy) return;
    const item: Subject = {
      ownerId: "local",
      id: subject?.id || uid(),
      createdAt: subject?.createdAt || now(),
      name: name.trim(),
      color,
      icon,
      category,
    };
    change(
      (data) => {
        if (subject)
          data.subjects[data.subjects.findIndex((s) => s.id === subject.id)] =
            item;
        else data.subjects.push(item);
      },
      subject ? "科目已更新" : "已新增「" + name.trim() + "」",
      () => (subject ? open(null) : go("subject/" + item.id + "/notes")),
    );
  };

  return (
    <Dialog
      title={subject ? "編輯科目" : "新增科目"}
      footer={
        <>
          <button className="btn" onClick={() => open(null)}>
            取消
          </button>
          <button
            className="btn primary"
            disabled={busy || duplicate || !name.trim()}
            onClick={save}
          >
            {subject ? "儲存變更" : "建立科目"}
          </button>
        </>
      }
    >
      <div className="fieldStack">
        <div className="editTitle">
          <Badge subject={{ icon, color }} />
          <label>
            科目名稱
            <input
              data-focus
              value={name}
              placeholder="例如：資料結構"
              maxLength={60}
              onChange={(e) => setName(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter" && !e.nativeEvent.isComposing) save();
              }}
            />
          </label>
        </div>
        {duplicate && <p className="red">此分類已有同名科目。</p>}
        <div>
          分類
          <div className="choices">
            {categories.map((c) => (
              <button
                key={c}
                className="btn"
                aria-pressed={category === c}
                onClick={() => setCategory(c)}
              >
                {c}
              </button>
            ))}
          </div>
        </div>
        <div>
          顏色
          <div className="palette">
            {colors.map((c, i) => (
              <button
                key={c}
                style={{ background: c }}
                aria-label={
                  [
                    "紫色",
                    "藍色",
                    "橘色",
                    "綠色",
                    "粉色",
                    "青色",
                    "棕色",
                    "灰色",
                  ][i]
                }
                aria-pressed={c === color}
                onClick={() => setColor(c)}
              >
                {color === c && <Check />}
              </button>
            ))}
          </div>
        </div>
        <div>
          圖示
          <div className="icons">
            {Object.entries(icons).map(([id, Icon], i) => (
              <button
                key={id}
                className="btn"
                onClick={() => setIcon(id)}
                aria-pressed={icon === id}
                aria-label={
                  [
                    "樹狀圖",
                    "加總",
                    "晶片",
                    "程式",
                    "幾何",
                    "圖表",
                    "原子",
                    "語言",
                    "建築",
                    "書本",
                    "基因",
                    "計算機",
                  ][i]
                }
              >
                <Icon />
              </button>
            ))}
          </div>
        </div>
      </div>
    </Dialog>
  );
}
