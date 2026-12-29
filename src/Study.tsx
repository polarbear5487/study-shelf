import { useMemo, useState } from "react";
import {
  ChevronRight,
  FileText,
  ListChecks,
  Play,
  Plus,
  Pencil,
  Trash2,
  Folder,
  CheckCircle2,
  XCircle,
  ArrowLeft,
  ArrowRight,
  Check,
  Circle,
  ChevronLeft,
  Trophy,
} from "lucide-react";
import { Badge } from "./Dashboard";
import { useApp, displayDate, ImportButton, Dialog, Empty } from "./core";
import {
  uid,
  now,
  types,
  removeQuestions,
  type Question,
  type Subject,
  type Note,
} from "./model";
import { grade, keyOf, answerText } from "./quiz";
import Markdown from "./Markdown";

export function LibraryView({
  subject,
  quiz,
}: {
  subject?: Subject;
  quiz: boolean;
}) {
  const { d, open, change } = useApp();
  const [cid, setCid] = useState("");
  const [filter, setFilter] = useState("");
  const sid = subject?.id || filter;
  const chapters = d.chapters
    .filter((c) => c.subjectId === sid)
    .sort((a, b) => a.order - b.order);
  const latest = useMemo(
    () =>
      new Map(
        [...d.answerHistory]
          .sort((a, b) => a.answeredAt.localeCompare(b.answeredAt))
          .map((a) => [a.questionId, a.isCorrect]),
      ),
    [d.answerHistory],
  );
  const matches = (x: Question | Note) =>
    (!sid || x.subjectId === sid) && (!cid || x.chapterId === cid);
  const notes = d.notes
    .filter(matches)
    .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
  const questions = d.questions
    .filter(matches)
    .sort(
      (a, b) =>
        b.createdAt.localeCompare(a.createdAt) || a.id.localeCompare(b.id),
    );
  const items = quiz ? questions : notes;
  const chapterNames = new Map(d.chapters.map((c) => [c.id, c.name]));
  const label = quiz ? "測驗題庫" : "所有筆記";
  const practice = (ids: string[]) => open({ kind: "practice", ids });
  const actions = (
    <div className="actions">
      <ImportButton
        subjectId={sid}
        chapterId={cid}
        mode={quiz ? "quiz" : "notes"}
      />
      {quiz ? (
        questions.length > 0 && (
          <button
            className="btn primary"
            onClick={() => practice(questions.map((q) => q.id))}
          >
            <Play />
            開始測驗
          </button>
        )
      ) : (
        <button
          className="btn primary"
          onClick={() =>
            open({
              kind: "editor",
              mode: "write",
              subjectId: sid,
              chapterId: cid,
            })
          }
        >
          <Plus />
          新增筆記
        </button>
      )}
    </div>
  );
  const heading = subject ? (
    <div className="subjectHead">
      <Badge subject={subject} />
      <div>
        <h1>{subject.name}</h1>
        <span className="category">{subject.category}</span>
      </div>
    </div>
  ) : (
    <h1>{label}</h1>
  );
  return (
    <div className="shelf">
      <a className="back" href="#/">
        <ChevronLeft />
        科目總覽
      </a>
      <div className="heading">
        {heading}
        {actions}
      </div>
      <div className="filterBar">
        {subject ? (
          <div className="subnav">
            <a
              className={!quiz ? "active" : ""}
              href={"#/subject/" + sid + "/notes"}
            >
              <FileText />
              筆記
            </a>
            <a
              className={quiz ? "active" : ""}
              href={"#/subject/" + sid + "/quiz"}
            >
              <ListChecks />
              測驗
            </a>
          </div>
        ) : (
          <select
            aria-label="篩選科目"
            value={filter}
            onChange={(e) => {
              setFilter(e.target.value);
              setCid("");
            }}
          >
            <option value="">全部科目</option>
            {d.subjects.map((s) => (
              <option key={s.id} value={s.id}>
                {s.name}（{s.category}）
              </option>
            ))}
          </select>
        )}
        <div className="actions">
          {chapters.length > 0 && (
            <select
              aria-label="篩選章節"
              value={cid}
              onChange={(e) => setCid(e.target.value)}
            >
              <option value="">全部章節</option>
              {chapters.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
          )}
          <span className="hint">
            {items.length} {quiz ? "題" : "篇"}
          </span>
        </div>
      </div>
      {items.length ? (
        <div className="rows">
          {items.map((item) => {
            const s = d.subjects.find((x) => x.id === item.subjectId)!;
            const isQ = "question" in item;
            const ok = latest.get(item.id);
            return (
              <div className="row" key={item.id}>
                <button
                  className="rowMain"
                  onClick={() =>
                    isQ
                      ? practice([item.id])
                      : (location.hash = "/note/" + item.id)
                  }
                >
                  {!subject ? (
                    <Badge subject={s} />
                  ) : isQ ? (
                    ok === undefined ? (
                      <Circle />
                    ) : ok ? (
                      <CheckCircle2 className="green" />
                    ) : (
                      <XCircle className="red" />
                    )
                  ) : (
                    <FileText />
                  )}
                  <div className="rowText">
                    <strong>{isQ ? item.question : item.title}</strong>
                    <small>
                      {!subject && s.name + " · "}
                      {chapterNames.get(item.chapterId)} ·{" "}
                      {isQ
                        ? types[item.type] +
                          " · " +
                          (ok === undefined ? "未作答" : ok ? "答對" : "答錯")
                        : displayDate(item.updatedAt)}
                      {!isQ && item.tags.map((t) => " #" + t)}
                    </small>
                  </div>
                  <ChevronRight />
                </button>
                {isQ && (
                  <button
                    className="icon delete"
                    aria-label="刪除題目"
                    onClick={() =>
                      open({
                        kind: "confirm",
                        title: "刪除題目",
                        detail: "將一併刪除此題所有作答紀錄，無法復原。",
                        action: () =>
                          change(
                            (data) => removeQuestions(data, [item.id]),
                            "已刪除題目",
                          ),
                      })
                    }
                  >
                    <Trash2 />
                  </button>
                )}
              </div>
            );
          })}
        </div>
      ) : (
        <Empty>
          <h3>還沒有{quiz ? "測驗題目" : "筆記"}</h3>
          <p>
            使用上方按鈕
            {quiz ? "匯入測驗，開始練習。" : "新增或匯入第一篇筆記。"}
          </p>
        </Empty>
      )}
    </div>
  );
}

export function NoteView({ note }: { note: Note }) {
  const { d, open, change, go } = useApp();
  const subject = d.subjects.find((s) => s.id === note.subjectId)!;
  const chapter = d.chapters.find((c) => c.id === note.chapterId)!;
  const path = "subject/" + subject.id + "/notes";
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
          () => go(path),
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
          {subject.name}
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
          {chapter.name} · 更新於 {displayDate(note.updatedAt)}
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

export function Practice({ ids }: { ids: string[] }) {
  const { d, open, change, busy } = useApp();
  const [i, setIndex] = useState(0);
  const [answer, setAnswer] = useState("");
  const [results, setResults] = useState<boolean[]>([]);
  const [solution, setSolution] = useState(false);
  const lookup = useMemo(
    () => new Map(d.questions.map((q) => [q.id, q])),
    [d.questions],
  );
  const q = lookup.get(ids[i]);
  const score = results.filter(Boolean).length;
  const restart = () => {
    setResults([]);
    setIndex(0);
    setAnswer("");
    setSolution(false);
  };
  if (!q)
    return (
      <Dialog
        title="測驗結果"
        footer={
          <>
            <button className="btn" onClick={restart}>
              再練習一次
            </button>
            <button className="btn primary" onClick={() => open(null)}>
              完成
            </button>
          </>
        }
      >
        <div className="summary">
          <Trophy />
          <h2>
            答對 {score} / {ids.length} 題
          </h2>
          <p>本次正確率 {Math.round((score / ids.length) * 100)}%</p>
        </div>
      </Dialog>
    );
  const subject = d.subjects.find((s) => s.id === q.subjectId)!;
  const chosen = answer.split(",").filter(Boolean);
  const correct = q.answer.split(",");
  const select = (key: string) => {
    if (solution || busy) return;
    setAnswer(
      q.type === "multiple"
        ? (chosen.includes(key)
            ? chosen.filter((k) => k !== key)
            : [...chosen, key]
          )
            .sort()
            .join(",")
        : key,
    );
  };
  const submit = () => {
    if (!answer.trim() || solution || busy) return;
    const ok = grade(q, answer);
    change(
      (data) => {
        data.answerHistory.push({
          id: uid(),
          questionId: q.id,
          userAnswer: answer,
          isCorrect: ok,
          answeredAt: now(),
        });
      },
      "",
      () => {
        setResults([...results, ok]);
        setSolution(true);
      },
    );
  };
  const next = () => {
    setIndex(i + 1);
    setAnswer("");
    setSolution(false);
  };
  return (
    <Dialog
      wide
      title={"測驗練習 · " + (i + 1) + " / " + ids.length}
      footer={
        <>
          <span className="hint score">
            答對 {score} / {results.length}
          </span>
          {solution ? (
            <button className="btn primary" onClick={next}>
              {i === ids.length - 1 ? "查看結果" : "下一題"}
              <ArrowRight />
            </button>
          ) : (
            <button
              className="btn primary"
              disabled={busy || !answer.trim()}
              onClick={submit}
            >
              送出答案
              <Check />
            </button>
          )}
        </>
      }
    >
      <div key={ids[i]} className="practice">
        <div className="trail">
          <span className="pill">{types[q.type]}</span>
          {subject.name} · {d.chapters.find((c) => c.id === q.chapterId)?.name}{" "}
          · {q.source}
        </div>
        <div className="prompt">
          <Markdown text={q.question} />
        </div>
        {q.type === "fill" ? (
          <input
            aria-label="填空答案"
            value={answer}
            disabled={solution || busy}
            placeholder="輸入答案"
            onChange={(e) => setAnswer(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter" && !e.nativeEvent.isComposing) submit();
            }}
          />
        ) : (
          q.options.map((o, j) => {
            const k = keyOf(j),
              selected = chosen.includes(k);
            return (
              <button
                key={k}
                disabled={solution || busy}
                aria-pressed={selected}
                className={
                  "option " +
                  (solution
                    ? correct.includes(k)
                      ? "right"
                      : selected
                        ? "wrong"
                        : ""
                    : "")
                }
                onClick={() => select(k)}
              >
                <b>{k}</b>
                <Markdown text={o} />
                {selected && <Check />}
              </button>
            );
          })
        )}
        {solution && (
          <div
            role="status"
            className={"solution " + (results[i] ? "" : "incorrect")}
            ref={(el) => {
              el?.scrollIntoView({ block: "nearest" });
            }}
          >
            <h3>
              {results[i] ? (
                <>
                  <CheckCircle2 />
                  答對了！
                </>
              ) : (
                <>
                  <XCircle />
                  答錯了
                </>
              )}
            </h3>
            <Markdown text={"正確答案：" + answerText(q)} />
            <h4>解析</h4>
            <Markdown text={q.explanation || "這道題目未提供解析。"} />
          </div>
        )}
      </div>
    </Dialog>
  );
}
