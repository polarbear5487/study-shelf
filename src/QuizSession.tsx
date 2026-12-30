import { useEffect, useMemo, useRef, useState } from "react";
import {
  ArrowLeft,
  ArrowRight,
  BookOpen,
  Check,
  CheckCircle2,
  Clock3,
  ListOrdered,
  Play,
  Shuffle,
  Timer,
  Trophy,
  XCircle,
} from "lucide-react";
import { Dialog, useApp } from "./core";
import { types, uid, type AnswerHistory, type Question } from "./model";
import { answerText, keyOf } from "./quiz";
import {
  formatDuration,
  gradeExam,
  pickQuestions,
  questionPool,
  recordAnswer,
  setupScopes,
  type QuizOptions,
  type Scope,
} from "./session";
import {
  linkedExam,
  recordAssessment,
  percent,
  type Assessment,
} from "./learning";
import { PathResults } from "./PathResults";
import Markdown from "./Markdown";
import "./session.css";

const scopeLabels: Record<Scope, string> = {
  pack: "這個包",
  chapter: "整個章節",
  subject: "整個科目",
  wrong: "只練答錯",
  unanswered: "只練未作答",
  review: "待複習",
};

type Mode = "practice" | "exam";

export function QuizSetup({
  subjectId,
  chapterId,
  packId,
  scope: initialScope,
  nodeId,
}: QuizOptions) {
  const { d, open } = useApp();
  const initialPack = d.packs.find((p) => p.id === packId && p.type === "quiz");
  const [sid, setSid] = useState(subjectId || initialPack?.subjectId || "");
  const [pid, setPid] = useState(packId);
  const [cid, setCid] = useState(
    chapterId !== undefined ? chapterId : initialPack?.chapterId,
  );
  const [selectedScope, setScope] = useState<Scope>(
    initialScope ?? (initialPack ? "pack" : "subject"),
  );
  const [count, setCount] = useState<"全部" | "10 題" | "20 題" | "自訂">(
    "全部",
  );
  const [custom, setCustom] = useState("");
  const [shuffled, setShuffled] = useState(false);
  const [mode, setMode] = useState<Mode>("practice");

  const subjects = new Map(d.subjects.map((s) => [s.id, s.name]));
  const chapters = d.chapters
    .filter((c) => !sid || c.subjectId === sid)
    .sort((a, b) => a.order - b.order);
  const packs = d.packs
    .filter(
      (p) =>
        p.type === "quiz" &&
        (!sid || p.subjectId === sid) &&
        (!p.archived || p.id === packId),
    )
    .sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt));
  // Available scopes follow the entry point, never the first pack in a list.
  const contextPack = initialPack?.subjectId === sid ? initialPack : undefined;
  const scopes = setupScopes({
    packId: contextPack?.id,
    chapterId: contextPack?.chapterId,
    scope: sid === subjectId ? initialScope : undefined,
  });
  const scope = scopes.includes(selectedScope) ? selectedScope : "subject";
  const byStatus =
    scope === "wrong" || scope === "unanswered" || scope === "review";
  const targetPack =
    scope === "pack"
      ? (pid ?? contextPack?.id)
      : byStatus && contextPack
        ? pid
        : undefined;
  const targetChapter =
    cid === undefined ? (chapterId ?? contextPack?.chapterId ?? null) : cid;
  const pool = useMemo(
    () =>
      questionPool(d, {
        subjectId: sid,
        packId: targetPack,
        chapterId: targetChapter,
        scope,
      }),
    [d, sid, targetPack, targetChapter, scope],
  );
  const size = pool.length;
  const requested =
    count === "全部"
      ? size
      : count === "自訂"
        ? Number(custom)
        : parseInt(count, 10);
  const valid =
    Number.isInteger(requested) && requested > 0 && requested <= size;

  const linked =
    scope === "pack" && targetPack && valid
      ? linkedExam(
          d,
          targetPack,
          pool,
          requested,
          targetPack === packId ? nodeId : undefined,
        )
      : undefined;
  function start() {
    if (!valid) return;
    const ids = pickQuestions(pool, requested, shuffled);
    open({
      kind: "practice",
      mode,
      ids,
      assessment: linked
        ? {
            pathId: linked.pathId,
            diagnostic: false,
            trials: [{ nodeId: linked.id, ids }],
          }
        : undefined,
    });
  }
  const titlePrefix = (id: string) => (sid ? "" : subjects.get(id) + " · ");
  const chapterName = (id: string | null) =>
    chapters.find((c) => c.id === id)?.name || "未指定章節";
  return (
    <Dialog
      wide
      title="測驗設定"
      footer={
        <>
          <span className="sessionCount" aria-live="polite">
            {valid ? "本次 " + requested + " 題" : "可選 " + size + " 題"}
          </span>
          <button className="btn" onClick={() => open(null)}>
            取消
          </button>
          <button className="btn primary" disabled={!valid} onClick={start}>
            <Play />
            開始作答
          </button>
        </>
      }
    >
      <div className="quizSetup">
        <fieldset>
          <legend>測驗範圍</legend>
          <div className="quizChoices quizScopes" data-count={scopes.length}>
            {scopes.map((value) => (
              <button
                className="btn"
                key={value}
                aria-pressed={scope === value}
                onClick={() => {
                  setScope(value);
                  if (value === "pack") {
                    const pack = packs.find((p) => p.id === pid) ?? contextPack;
                    setPid(pack?.id);
                    setCid(pack?.chapterId);
                  } else if (value === "subject" || value === "chapter")
                    setPid(undefined);
                }}
              >
                {scopeLabels[value]}
              </button>
            ))}
          </div>
          <div className="quizTarget">
            <select
              aria-label="測驗科目"
              value={sid}
              onChange={(e) => {
                setSid(e.target.value);
                setPid(undefined);
                setCid(undefined);
                setScope("subject");
              }}
            >
              <option value="">全部科目</option>
              {d.subjects.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name}（{s.category}）
                </option>
              ))}
            </select>
            {scope === "chapter" && (
              <select
                aria-label="測驗章節"
                value={targetChapter ?? ""}
                onChange={(e) => setCid(e.target.value || null)}
              >
                {chapters.map((c) => (
                  <option key={c.id} value={c.id}>
                    {titlePrefix(c.subjectId)}
                    {c.name}
                  </option>
                ))}
                <option value="">未指定章節</option>
              </select>
            )}
            {(scope === "pack" || (byStatus && contextPack)) && (
              <select
                aria-label="測驗包"
                value={targetPack ?? ""}
                onChange={(e) => {
                  const id = e.target.value || undefined;
                  setPid(id);
                  setCid(packs.find((p) => p.id === id)?.chapterId);
                }}
              >
                {byStatus && <option value="">不限測驗包</option>}
                {packs.map((p) => (
                  <option key={p.id} value={p.id}>
                    {titlePrefix(p.subjectId)}
                    {chapterName(p.chapterId)} · {p.name}
                    {p.archived ? "（已封存）" : ""}
                  </option>
                ))}
              </select>
            )}
          </div>
          {linked && (
            <p className="hint">
              完成後計入「{linked.title}」的節點進度，過關門檻{" "}
              {percent(linked.masteryThreshold)}。
            </p>
          )}
          {scope === "review" && size > 0 && (
            <p className="hint">
              複習最近一次答錯的題目。選擇「依序」會優先練習最久沒作答的題目。
            </p>
          )}
          {!size && (
            <p className="hint" role="status">
              {scope === "review"
                ? "目前沒有待複習的題目。"
                : scope === "wrong"
                  ? "目前沒有答錯的題目。"
                  : scope === "unanswered"
                    ? "目前沒有未作答的題目。"
                    : "這個範圍還沒有題目，請選擇其他範圍。"}
            </p>
          )}
        </fieldset>
        <fieldset>
          <legend>
            題數 <small>可選 {size} 題</small>
          </legend>
          <div className="quizChoices quizLength">
            {(["全部", "10 題", "20 題", "自訂"] as const).map((n) => (
              <button
                key={n}
                className="btn"
                aria-pressed={count === n}
                disabled={parseInt(n, 10) > size}
                onClick={() => setCount(n)}
              >
                {n}
              </button>
            ))}
          </div>
          {count === "自訂" && (
            <div className="quizCustom">
              <input
                aria-label="自訂題數"
                type="number"
                inputMode="numeric"
                min={1}
                max={size}
                placeholder="輸入題數"
                value={custom}
                onChange={(e) => setCustom(e.target.value)}
                aria-invalid={!!custom && !valid}
              />
              <span className={custom && !valid ? "red" : "hint"}>
                {size ? "請輸入 1 到 " + size + " 的整數" : "沒有可選題目"}
              </span>
            </div>
          )}
          {size > 0 && !valid && count !== "自訂" && (
            <p className="hint">範圍內題數不足，請重新選擇題數。</p>
          )}
        </fieldset>
        <fieldset>
          <legend>出題順序</legend>
          <div className="quizChoices">
            <button
              className="btn"
              aria-pressed={!shuffled}
              onClick={() => setShuffled(false)}
            >
              <ListOrdered />
              依序
            </button>
            <button
              className="btn"
              aria-pressed={shuffled}
              onClick={() => setShuffled(true)}
            >
              <Shuffle />
              隨機
            </button>
          </div>
        </fieldset>
        <fieldset>
          <legend>測驗模式</legend>
          <div className="quizChoices quizModes">
            <button
              className="btn"
              aria-label="練習模式"
              aria-pressed={mode === "practice"}
              onClick={() => setMode("practice")}
            >
              <BookOpen />
              <span>
                練習模式<small>每題作答後看解析</small>
              </span>
            </button>
            <button
              className="btn"
              aria-label="考試模式"
              aria-pressed={mode === "exam"}
              onClick={() => setMode("exam")}
            >
              <Timer />
              <span>
                考試模式<small>計時，交卷後看解析</small>
              </span>
            </button>
          </div>
        </fieldset>
      </div>
    </Dialog>
  );
}

function ExamTimer({ start }: { start: number }) {
  const [elapsed, setElapsed] = useState(() => Date.now() - start);
  useEffect(() => {
    const tick = window.setInterval(() => setElapsed(Date.now() - start), 1000);
    return () => window.clearInterval(tick);
  }, [start]);
  return (
    <span className="examTimer" role="timer" aria-label="作答時間">
      <Clock3 />
      {formatDuration(elapsed)}
    </span>
  );
}

function AnswerFields({
  q,
  answer,
  locked,
  showAnswer,
  onChange,
  onEnter,
}: {
  q: Question;
  answer: string;
  locked: boolean;
  showAnswer: boolean;
  onChange: (value: string) => void;
  onEnter: () => void;
}) {
  if (q.type === "fill")
    return (
      <input
        aria-label="填空答案"
        value={answer}
        disabled={locked}
        placeholder={showAnswer ? "未作答" : "輸入答案"}
        onChange={(e) => onChange(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === "Enter" && !e.nativeEvent.isComposing) onEnter();
        }}
      />
    );
  const chosen = answer.split(",").filter(Boolean);
  const correct = q.answer.split(",");
  return q.options.map((option, i) => {
    const key = keyOf(i),
      selected = chosen.includes(key);
    const style = showAnswer
      ? correct.includes(key)
        ? "right"
        : selected
          ? "wrong"
          : ""
      : "";
    return (
      <button
        key={key}
        disabled={locked}
        aria-pressed={selected}
        className={"option " + style}
        onClick={() =>
          onChange(
            q.type === "multiple"
              ? (selected ? chosen.filter((k) => k !== key) : [...chosen, key])
                  .sort()
                  .join(",")
              : key,
          )
        }
      >
        <b>{key}</b>
        <Markdown text={option} />
        {selected && <Check />}
      </button>
    );
  });
}

export function Practice({
  ids,
  mode = "practice",
  assessment,
}: {
  ids: string[];
  mode?: Mode;
  assessment?: Assessment;
}) {
  const { d, open, change, busy } = useApp();
  const exam = mode === "exam";
  const [index, setIndex] = useState(0);
  const [responses, setResponses] = useState<string[]>(() => ids.map(() => ""));
  const [results, setResults] = useState<AnswerHistory[]>([]);
  const [stage, setStage] = useState<
    "question" | "confirm" | "result" | "review"
  >("question");
  const [sessionId, setSessionId] = useState(uid);
  const [start, setStart] = useState(Date.now);
  const [elapsed, setElapsed] = useState(0);
  const panel = useRef<HTMLDivElement>(null);
  const questions = useMemo(() => {
    const lookup = new Map(d.questions.map((q) => [q.id, q]));
    return ids.map((id) => lookup.get(id)!);
  }, [d.questions, ids]);
  const q = questions[index];
  const answer = responses[index];
  const completed = responses.filter((a) => a.trim()).length;
  const score = results.filter((r) => r.isCorrect).length;
  const reviewing = stage === "review";
  const resultByQuestion = useMemo(
    () => new Map(results.map((r) => [r.questionId, r])),
    [results],
  );
  const submitted = resultByQuestion.get(q.id);
  const solution = reviewing || (!exam && !!submitted);
  const pending =
    exam && completed > 0 && (stage === "question" || stage === "confirm");
  const last = index === questions.length - 1;

  useEffect(() => {
    if (panel.current?.parentElement) panel.current.parentElement.scrollTop = 0;
  }, [index, stage]);
  useEffect(() => {
    if (!pending) return;
    const warn = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      e.returnValue = true;
    };
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [pending]);
  const close = () => {
    if (
      !pending ||
      window.confirm("尚未交卷，離開會放棄本次作答。確定離開嗎？")
    )
      open(null);
  };
  const restart = () => {
    setIndex(0);
    setResponses(ids.map(() => ""));
    setResults([]);
    setStage("question");
    setSessionId(uid());
    setStart(Date.now());
    setElapsed(0);
  };
  const submit = () => {
    if (!answer.trim() || solution || busy || exam) return;
    const row = recordAnswer(q, answer, sessionId);
    change(
      (data) => {
        data.answerHistory.push(row);
        if (assessment && last)
          recordAssessment(data, assessment, [...results, row]);
      },
      "",
      () => setResults([...results, row]),
    );
  };
  const finish = () => {
    if (busy || !exam || reviewing || stage === "result") return;
    if (completed < questions.length && stage !== "confirm") {
      setStage("confirm");
      return;
    }
    const rows = gradeExam(questions, responses, sessionId);
    const duration = Date.now() - start;
    const showResult = () => {
      setResults(rows);
      setElapsed(duration);
      setStage("result");
    };
    if (rows.length || assessment)
      change(
        (data) => {
          data.answerHistory.push(...rows);
          if (assessment) recordAssessment(data, assessment, rows);
        },
        "",
        showResult,
      );
    else showResult();
  };

  if (stage === "confirm")
    return (
      <Dialog
        title="確認交卷"
        onClose={() => setStage("question")}
        footer={
          <>
            <button
              className="btn"
              onClick={() => setStage("question")}
              disabled={busy}
            >
              繼續作答
            </button>
            <button className="btn primary" disabled={busy} onClick={finish}>
              確認交卷
            </button>
          </>
        }
      >
        <div className="sessionConfirm">
          <ExamTimer start={start} />
          <p>
            還有 {questions.length - completed} 題未作答。空白題目以 0
            分計算，不會新增作答紀錄。
          </p>
          <button
            className="link"
            disabled={busy}
            onClick={() => {
              setIndex(responses.findIndex((a) => !a.trim()));
              setStage("question");
            }}
          >
            前往第一題未作答題目 <ArrowRight />
          </button>
        </div>
      </Dialog>
    );

  if (stage === "result")
    return (
      <Dialog
        title="測驗結果"
        footer={
          <>
            {!assessment?.diagnostic && (
              <button className="btn" onClick={restart}>
                再練習一次
              </button>
            )}
            <button
              className="btn"
              onClick={() => {
                setIndex(0);
                setStage("review");
              }}
            >
              查看解析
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
            答對 {score} / {questions.length} 題
          </h2>
          <p>本次正確率 {percent(score / questions.length)}</p>
          {exam && (
            <p className="sessionTime">
              <Clock3 />
              作答時間 {formatDuration(elapsed)}
              {completed < questions.length &&
                " · 未作答 " + (questions.length - completed) + " 題"}
            </p>
          )}
        </div>
        {assessment && <PathResults exam={assessment} answers={results} />}
      </Dialog>
    );

  const title = reviewing
    ? "答案解析"
    : assessment?.diagnostic
      ? "診斷測驗"
      : assessment
        ? "節點測驗"
        : exam
          ? "考試模式"
          : "測驗練習";
  const subject = d.subjects.find((s) => s.id === q.subjectId);
  const chapter = d.chapters.find((c) => c.id === q.chapterId);
  const previous = (
    <button
      className="btn"
      disabled={busy || index === 0}
      onClick={() => setIndex(index - 1)}
    >
      <ArrowLeft />
      上一題
    </button>
  );
  const next = (
    <button
      className={exam && !reviewing ? "btn" : "btn primary"}
      disabled={busy}
      onClick={() => (last ? setStage("result") : setIndex(index + 1))}
    >
      {last ? "查看結果" : "下一題"}
      <ArrowRight />
    </button>
  );

  return (
    <Dialog
      wide
      title={title + " · " + (index + 1) + " / " + questions.length}
      onClose={close}
      footer={
        reviewing ? (
          <>
            {previous}
            {next}
          </>
        ) : exam ? (
          <>
            {previous}
            {!last && next}
            <button className="btn primary" disabled={busy} onClick={finish}>
              交卷
              <Check />
            </button>
          </>
        ) : (
          <>
            <span className="hint score">
              答對 {score} / {results.length}
            </span>
            {solution ? (
              next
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
        )
      }
    >
      <div ref={panel} className="practice" key={q.id}>
        {(exam || reviewing) && (
          <div className="sessionProgress">
            {!reviewing && <ExamTimer start={start} />}
            <span className="hint">
              {reviewing
                ? "逐題解析"
                : "已作答 " + completed + " / " + questions.length}
            </span>
            <select
              aria-label="前往題目"
              value={index}
              disabled={busy}
              onChange={(e) => setIndex(Number(e.target.value))}
            >
              {questions.map((item, i) => (
                <option key={item.id} value={i}>
                  第 {i + 1} 題 ·{" "}
                  {responses[i].trim()
                    ? reviewing
                      ? resultByQuestion.get(item.id)?.isCorrect
                        ? "答對"
                        : "答錯"
                      : "已作答"
                    : "未作答"}
                </option>
              ))}
            </select>
          </div>
        )}
        <div className="trail">
          <span className="pill">{types[q.type]}</span>
          {subject?.name} · {chapter?.name || "未指定章節"} · {q.source}
        </div>
        <div className="prompt">
          <Markdown text={q.question} />
        </div>
        <AnswerFields
          q={q}
          answer={answer}
          locked={solution || busy}
          showAnswer={solution}
          onChange={(value) =>
            setResponses((prev) =>
              prev.map((old, i) => (index === i ? value : old)),
            )
          }
          onEnter={() => {
            if (!exam) submit();
            else if (!last) setIndex(index + 1);
          }}
        />
        {solution && (
          <div
            role="status"
            className={"solution " + (submitted?.isCorrect ? "" : "incorrect")}
            ref={(el) => {
              if (!reviewing) el?.scrollIntoView({ block: "nearest" });
            }}
          >
            <h3>
              {submitted?.isCorrect ? (
                <>
                  <CheckCircle2 />
                  答對了！
                </>
              ) : (
                <>
                  <XCircle />
                  {submitted ? "答錯了" : "未作答"}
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
