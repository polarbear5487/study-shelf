import { useEffect, useRef, useState } from "react";
import {
  ArrowRight,
  BookOpen,
  Check,
  ChevronLeft,
  ChevronRight,
  CircleCheck,
  FileJson,
  Flag,
  ListChecks,
  LockKeyhole,
  Map as MapIcon,
  Pencil,
  Play,
  Plus,
  RotateCcw,
  Route,
  ScanLine,
  Settings2,
  Target,
  Trash2,
  Trophy,
  Upload,
} from "lucide-react";
import { Dialog, Empty, NewSubject, SubjectTabs, useApp } from "./core";
import { Badge } from "./Dashboard";
import {
  removePath,
  type LearningPath,
  type PathNode,
  type Subject,
} from "./model";
import {
  diagnosticExam,
  examIds,
  nodeExam,
  nodePool,
  pathStats,
  recentPathKey,
  percent,
  trialSize,
  targetCount,
} from "./learning";
import { latestAttempts } from "./session";

const statusName = {
  available: "可開始",
  locked: "已鎖定",
  in_progress: "進行中",
  mastered: "已過關",
};
const mapUrl = (id: string, nodeId?: string) =>
  "path/" + id + (nodeId ? "/" + nodeId : "");

function Meter({ done, total }: { done: number; total: number }) {
  return (
    <div
      className="lp-meter"
      role="progressbar"
      aria-label="路徑進度"
      aria-valuemin={0}
      aria-valuemax={total}
      aria-valuenow={done}
    >
      <span style={{ width: percent(total ? done / total : 0) }} />
    </div>
  );
}

function useNodeActions() {
  const { d, go, open, change } = useApp();
  function start(node: PathNode, action: () => void) {
    localStorage.setItem(recentPathKey, node.pathId);
    if (node.status !== "available") {
      action();
      return;
    }
    void change(
      (data) => {
        data.pathNodes.find((n) => n.id === node.id)!.status = "in_progress";
      },
      "",
      action,
    );
  }
  function read(node: PathNode, id: string) {
    start(node, () => go("pack/" + id + "?node=" + node.id));
  }
  function test(node: PathNode) {
    const exam = nodeExam(d, node);
    if (exam)
      start(node, () =>
        open({
          kind: "practice",
          mode: "exam",
          ids: examIds(exam),
          assessment: exam,
        }),
      );
  }
  return { read, test };
}

export function ContinueLearning() {
  const { d } = useApp();
  const { read, test } = useNodeActions();
  const latest = localStorage.getItem(recentPathKey);
  const path =
    d.learningPaths.find((p) => p.id === latest) ??
    d.learningPaths
      .slice()
      .sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt))
      .find((p) => !pathStats(d, p.id).complete) ??
    d.learningPaths[0];
  if (!path)
    return (
      <a className="lp-invite" href="#/paths">
        <Route />
        學習路徑<span>建立第一條路徑</span>
        <ArrowRight />
      </a>
    );
  const { done, current, nodes, complete } = pathStats(d, path.id);
  const subject = d.subjects.find((s) => s.id === path.subjectId)!;
  const noteId =
    current?.notePackIds.find((id) => d.notes.some((n) => n.packId === id)) ??
    current?.notePackIds[0];
  const quiz = current && nodePool(d, current).length > 0;
  const href = "#/" + mapUrl(path.id);
  return (
    <section className="lp-continue" aria-label="繼續學習">
      <a className="lp-resume" href={href}>
        <span className="lp-resume-icon">
          {complete ? <Trophy /> : <Route />}
        </span>
        <div>
          <div className="lp-overline">
            <strong>{complete ? "已完成路徑" : "繼續學習"}</strong>
            <span>
              {subject.name} · {path.name}
            </span>
          </div>
          <h2>
            {current ? current.title : path.name}
            <ChevronRight />
          </h2>
        </div>
      </a>
      <div className="lp-fraction">
        <span>
          已過關{" "}
          <b>
            {done} / {nodes.length}
          </b>
        </span>
        <Meter done={done} total={nodes.length} />
      </div>
      <div className="lp-actions">
        {current && noteId && (
          <button className="btn" onClick={() => read(current, noteId)}>
            <BookOpen />
            讀筆記
          </button>
        )}
        {current && quiz ? (
          <button className="btn primary" onClick={() => test(current)}>
            <Play />
            節點測驗
          </button>
        ) : (
          <a className="btn primary" href={complete ? "#/paths" : href}>
            {complete ? "其他路徑" : "前往節點"}
            <ArrowRight />
          </a>
        )}
      </div>
    </section>
  );
}

export function PathList({ subject }: { subject?: Subject }) {
  const { d, open } = useApp();
  const [sid, setSid] = useState(subject?.id ?? "");
  const paths = d.learningPaths
    .filter((p) => !sid || p.subjectId === sid)
    .sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt));
  function create(mode: "import" | "create") {
    if (sid || d.subjects.length === 1)
      open({ kind: "pathBuilder", mode, subjectId: sid || d.subjects[0].id });
    else open({ kind: "pathSubject", mode });
  }
  return (
    <section className="shelf packShelf lp-list">
      <div className="crumb">
        <a href="#/">
          <ChevronLeft />
          科目總覽
        </a>
      </div>
      <div className="heading">
        <div className="subjectHead">
          {subject && <Badge subject={subject} />}
          <div>
            <h1>{subject?.name ?? "學習路徑"}</h1>
            <span className="category">
              {subject?.category ??
                "依序閱讀、測驗，達到門檻就能解鎖下一個節點。"}
            </span>
          </div>
        </div>
        {d.subjects.length > 0 && (
          <div className="actions">
            <button className="btn" onClick={() => create("import")}>
              <FileJson />
              匯入路徑
            </button>
            <button className="btn primary" onClick={() => create("create")}>
              <Plus />
              新增路徑
            </button>
          </div>
        )}
      </div>
      <div className="filterBar">
        {subject ? (
          <SubjectTabs subjectId={subject.id} section="paths" />
        ) : (
          <select
            aria-label="篩選路徑科目"
            value={sid}
            onChange={(e) => setSid(e.target.value)}
          >
            <option value="">全部科目</option>
            {d.subjects.map((s) => (
              <option key={s.id} value={s.id}>
                {s.name}（{s.category}）
              </option>
            ))}
          </select>
        )}
        <span className="hint">共 {paths.length} 條路徑</span>
      </div>
      {paths.length > 0 ? (
        <div className="lp-cards">
          {paths.map((path) => {
            const { current, nodes, done, complete } = pathStats(d, path.id);
            const source = d.subjects.find((s) => s.id === path.subjectId)!;
            return (
              <a
                key={path.id}
                href={"#/" + mapUrl(path.id)}
                className="lp-card"
              >
                <div className="lp-card-top">
                  <Badge subject={source} />
                  <div>
                    <span>{source.name}</span>
                    <h2>{path.name}</h2>
                  </div>
                  <ChevronRight />
                </div>
                {path.description && <p>{path.description}</p>}
                <div className="lp-card-foot">
                  <div className="lp-between">
                    <span>
                      已過關 {done} / {nodes.length} 個節點
                    </span>
                    <b>{percent(nodes.length ? done / nodes.length : 0)}</b>
                  </div>
                  <Meter done={done} total={nodes.length} />
                  <div className="lp-current">
                    {complete ? <Trophy /> : <Flag />}
                    {complete
                      ? "全部過關"
                      : "目前節點 · " + (current?.title ?? "尚未開始")}
                  </div>
                </div>
              </a>
            );
          })}
        </div>
      ) : (
        <Empty>
          <MapIcon />
          <h3>{d.subjects.length ? "還沒有學習路徑" : "先新增科目"}</h3>
          {d.subjects.length ? (
            <p>貼上 AI 整理的路徑 JSON，或手動串起現有的筆記包和測驗包。</p>
          ) : (
            <NewSubject />
          )}
        </Empty>
      )}
    </section>
  );
}

export function ChoosePathSubject({ mode }: { mode: "create" | "import" }) {
  const { d, open } = useApp();
  const [sid, setSid] = useState(d.subjects[0]?.id ?? "");
  return (
    <Dialog
      title="選擇路徑科目"
      footer={
        <button
          className="btn primary"
          disabled={!sid}
          onClick={() => open({ kind: "pathBuilder", subjectId: sid, mode })}
        >
          下一步
          <ArrowRight />
        </button>
      }
    >
      <label>
        科目
        <select data-focus value={sid} onChange={(e) => setSid(e.target.value)}>
          {d.subjects.map((s) => (
            <option value={s.id} key={s.id}>
              {s.name}（{s.category}）
            </option>
          ))}
        </select>
      </label>
    </Dialog>
  );
}

export function EditPath({ pathId }: { pathId: string }) {
  const { d, open, busy, change, go } = useApp();
  const path = d.learningPaths.find((p) => p.id === pathId)!;
  const [name, setName] = useState(path.name);
  const [description, setDescription] = useState(path.description);
  function remove() {
    open({
      kind: "confirm",
      title: "刪除學習路徑",
      detail:
        "確定刪除「" +
        path.name +
        "」的節點與進度？所有包、筆記、題目和作答紀錄都會保留。",
      action: () =>
        change(
          (data) => removePath(data, pathId),
          "已刪除路徑",
          () => go("subject/" + path.subjectId + "/paths"),
        ),
    });
  }
  return (
    <Dialog
      title="編輯學習路徑"
      footer={
        <>
          <button className="btn red" onClick={remove}>
            <Trash2 />
            刪除路徑
          </button>
          <button
            className="btn primary"
            disabled={!name.trim() || busy}
            onClick={() =>
              change((data) => {
                Object.assign(
                  data.learningPaths.find((p) => p.id === pathId)!,
                  { name: name.trim(), description: description.trim() },
                );
              }, "路徑已更新")
            }
          >
            儲存變更
          </button>
        </>
      }
    >
      <div className="fieldStack">
        <label>
          路徑名稱
          <input
            data-focus
            value={name}
            onChange={(e) => setName(e.target.value)}
          />
        </label>
        <label>
          路徑說明
          <textarea
            rows={4}
            value={description}
            onChange={(e) => setDescription(e.target.value)}
          />
        </label>
      </div>
    </Dialog>
  );
}

export function Diagnose({ pathId }: { pathId: string }) {
  const { open, d } = useApp();
  const [exam] = useState(() => diagnosticExam(d, pathId));
  const { nodes } = pathStats(d, pathId);
  const ids = examIds(exam);
  return (
    <Dialog
      title="診斷測驗"
      footer={
        <>
          <button className="btn" onClick={() => open(null)}>
            取消
          </button>
          <button
            className="btn primary"
            disabled={!ids.length}
            onClick={() =>
              open({ kind: "practice", mode: "exam", assessment: exam, ids })
            }
          >
            <Play />
            開始診斷
          </button>
        </>
      }
    >
      <div className="lp-diagnose">
        <h3>
          共 {ids.length} 題 · {exam.trials.length} 個節點
        </h3>
        <p>
          每個尚未過關的節點隨機抽最多 3
          題，分開計分。達到該節點的門檻就直接過關，未達標不計入失敗次數。
        </p>
        {nodes.map((node) => {
          const trial = exam.trials.find((t) => t.nodeId === node.id);
          return (
            <div className="lp-between" key={node.id}>
              <b>{node.title}</b>
              <span>
                {trial
                  ? trial.ids.length + " 題 · " + percent(node.masteryThreshold)
                  : node.status === "mastered"
                    ? "已過關"
                    : "尚無題目"}
              </span>
            </div>
          );
        })}
        {!ids.length && (
          <p className="hint">沒有可診斷的題目，請先匯入測驗或調整綁定。</p>
        )}
      </div>
    </Dialog>
  );
}

function NodeDetail({ node, number }: { node: PathNode; number: number }) {
  const { d, open } = useApp();
  const { test, read } = useNodeActions();
  const path = d.learningPaths.find((p) => p.id === node.pathId)!;
  const progress = d.nodeProgress.find((p) => p.nodeId === node.id);
  const pool = nodePool(d, node);
  const count = trialSize(node, pool.length);
  const latest = latestAttempts(d.answerHistory);
  const wrong = pool
    .filter((q) => latest.get(q.id)?.isCorrect === false)
    .map((q) => q.id);
  const locked = node.status === "locked";
  const mastered = node.status === "mastered";
  const needsHelp = !mastered && (progress?.attempts ?? 0) >= 2;
  const bind = () =>
    open({
      kind: "pathBuilder",
      subjectId: path.subjectId,
      mode: "bind",
      nodeId: node.id,
    });
  const required = d.pathNodes.filter(
    (n) => node.prerequisiteNodeIds.includes(n.id) && n.status !== "mastered",
  );
  function materials(quiz: boolean) {
    const ids = quiz ? node.quizPackIds : node.notePackIds;
    const name = quiz ? "測驗" : "筆記";
    return (
      <div className="lp-material">
        <h3>
          {quiz ? <ListChecks /> : <BookOpen />}
          {name}包
        </h3>
        {!quiz && node.noteTopics.length > 0 && (
          <p className="lp-topics">{node.noteTopics.join("、")}</p>
        )}
        {ids.length === 0 && (
          <button className="link" onClick={bind}>
            <Plus />
            綁定{name}包
          </button>
        )}
        {ids.map((id) => {
          const pack = d.packs.find((p) => p.id === id)!;
          const amount = (quiz ? pool : d.notes).filter(
            (item) => item.packId === id,
          ).length;
          return (
            <div className="lp-pack" key={id}>
              <button className="lp-packLink" onClick={() => read(node, id)}>
                <span>
                  <strong>{pack.name}</strong>
                  <small>
                    {amount} {quiz ? "題" : "篇"}
                    {pack.archived && " · 已封存"}
                  </small>
                </span>
                <ChevronRight />
              </button>
              {!pack.archived && (
                <button
                  className="lp-import"
                  onClick={() =>
                    open({
                      kind: "editor",
                      mode: quiz ? "quiz" : "notes",
                      subjectId: path.subjectId,
                      chapterId: pack.chapterId,
                      packId: id,
                    })
                  }
                >
                  <Upload />
                  匯入{name}
                </button>
              )}
            </div>
          );
        })}
      </div>
    );
  }
  return (
    <article
      className="lp-detail"
      data-status={node.status}
      aria-label="節點內容"
    >
      <div className="lp-between">
        <span className="lp-tag">
          第 {number} 個節點 · {statusName[node.status]}
        </span>
        <button className="lp-mutedBtn" onClick={bind}>
          <Settings2 />
          調整綁定
        </button>
      </div>
      <h2>{node.title}</h2>
      <div className="lp-data">
        <span>
          <Target />
          過關門檻 <b>{percent(node.masteryThreshold)}</b>
        </span>
        <span>
          最佳成績{" "}
          <b>{progress?.attempts ? percent(progress.bestScore) : "—"}</b>
        </span>
        <span>
          已測驗 <b>{progress?.attempts ?? 0} 次</b>
        </span>
      </div>
      {locked && (
        <p className="lp-notice">
          <LockKeyhole />
          {required.length
            ? "請先完成「" +
              required.map((n) => n.title).join("」、「") +
              "」。"
            : "請先完成前面的節點。"}
        </p>
      )}
      {!mastered && progress && progress.bestScore < node.masteryThreshold && (
        <div className="lp-notice">
          <Target />
          <div>
            最佳成績距離過關還差{" "}
            {percent(node.masteryThreshold - progress.bestScore)}。
            {needsHelp && (
              <p>建議先閱讀筆記包，再練習錯題，最後重試節點測驗。</p>
            )}
          </div>
        </div>
      )}
      {mastered && (
        <p className="lp-notice">
          <CircleCheck />
          已過關
          {progress?.masteredAt &&
            " · " + new Date(progress.masteredAt).toLocaleDateString("zh-TW")}
        </p>
      )}
      {materials(false)}
      {materials(true)}
      {!locked && (
        <>
          {count > 0 && (
            <p className="lp-condition">
              本次{count < pool.length ? "隨機抽取 " : "共 "}
              {count} 題，答對 {targetCount(node.masteryThreshold, count)}{" "}
              題即可過關。
              {node.quizCount > pool.length &&
                "目前題數少於設定的 " +
                  node.quizCount +
                  " 題，將使用所有題目。"}
            </p>
          )}
          {!count && (
            <p className="lp-condition">請先匯入題目或綁定已有題目的測驗包。</p>
          )}
          <div className="lp-actions">
            {wrong.length > 0 && (
              <button
                className="btn"
                onClick={() => open({ kind: "practice", ids: wrong })}
              >
                <RotateCcw />
                練習錯題（{wrong.length}）
              </button>
            )}
            <button
              className="btn primary"
              disabled={!count}
              onClick={() => test(node)}
            >
              <Play />
              {mastered ? "再次測驗" : "開始節點測驗"}
            </button>
          </div>
        </>
      )}
    </article>
  );
}

export function PathMap({
  path,
  selectedId,
}: {
  path: LearningPath;
  selectedId?: string;
}) {
  const { d, open } = useApp();
  const { nodes, current, complete, done } = pathStats(d, path.id);
  const subject = d.subjects.find((s) => s.id === path.subjectId)!;
  const [selection, setSelection] = useState(selectedId);
  const active =
    nodes.find((n) => n.id === selection) ?? current ?? nodes.at(-1);
  const detail = useRef<HTMLDivElement>(null);
  const steps = useRef<HTMLOListElement>(null);
  // Keep the active stop visible on long, scrollable mobile maps.
  useEffect(() => {
    const list = steps.current;
    const selected = list?.querySelector('[aria-current="step"]');
    if (!list || !selected || list.scrollHeight <= list.clientHeight) return;
    const row = selected.getBoundingClientRect();
    const area = list.getBoundingClientRect();
    if (row.top < area.top || row.bottom > area.bottom)
      list.scrollTop += row.top - area.top - (area.height - row.height) / 2;
  }, [active?.id]);
  useEffect(() => {
    localStorage.setItem(recentPathKey, path.id);
  }, [path.id]);
  function choose(id: string) {
    setSelection(id);
    if (window.matchMedia("(max-width: 760px)").matches)
      requestAnimationFrame(() =>
        detail.current?.scrollIntoView({ block: "start" }),
      );
  }
  return (
    <section className="lp-map">
      <div className="crumb">
        <a href={"#/subject/" + subject.id + "/paths"}>
          <ChevronLeft />
          {subject.name} · 學習路徑
        </a>
        <ChevronRight />
        路徑地圖
      </div>
      <div className="lp-hero">
        <div className="lp-intro">
          <div className="lp-title">
            <h1>{path.name}</h1>
            <button
              className="icon"
              aria-label="編輯路徑"
              onClick={() => open({ kind: "pathEdit", pathId: path.id })}
            >
              <Pencil />
            </button>
          </div>
          {path.description && <p>{path.description}</p>}
          <div className="lp-completion">
            <Meter done={done} total={nodes.length} />
            <span>
              {complete ? (
                <>
                  <Trophy />
                  全部過關
                </>
              ) : (
                "已過關"
              )}{" "}
              {done} / {nodes.length}
            </span>
          </div>
        </div>
        <img src="./trail.svg" alt="" />
      </div>
      <div className="lp-columns">
        <div className="lp-timeline">
          <div className="lp-between">
            <h2>學習節點</h2>
            {!complete && (
              <button
                className="btn"
                onClick={() => open({ kind: "diagnose", pathId: path.id })}
              >
                <ScanLine />
                診斷測驗
              </button>
            )}
          </div>
          <ol ref={steps}>
            {nodes.map((node, i) => (
              <li key={node.id} data-status={node.status}>
                <button
                  className="lp-step"
                  aria-current={active === node ? "step" : undefined}
                  onClick={() => choose(node.id)}
                >
                  <span className="lp-dot">
                    {node.status === "locked" ? (
                      <LockKeyhole />
                    ) : node.status === "mastered" ? (
                      <Check />
                    ) : (
                      i + 1
                    )}
                  </span>
                  <span className="lp-stepText">
                    <span>
                      第 {i + 1} 關 · <b>{statusName[node.status]}</b>
                    </span>
                    <strong>{node.title}</strong>
                  </span>
                  <ChevronRight />
                </button>
              </li>
            ))}
          </ol>
          {current && active !== current && (
            <button className="link" onClick={() => choose(current.id)}>
              <Flag />
              回到目前節點
            </button>
          )}
        </div>
        <div ref={detail} className="lp-focus">
          {active && (
            <NodeDetail node={active} number={nodes.indexOf(active) + 1} />
          )}
        </div>
      </div>
    </section>
  );
}
