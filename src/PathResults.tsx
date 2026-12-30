import { useEffect } from "react";
import {
  CheckCircle2,
  ArrowRight,
  BookOpen,
  RotateCcw,
  Target,
} from "lucide-react";
import { useApp } from "./core";
import {
  pathStats,
  recentPathKey,
  percent,
  trialScores,
  type Assessment,
} from "./learning";
import type { AnswerHistory } from "./model";

export function PathResults({
  exam,
  answers,
}: {
  exam: Assessment;
  answers: AnswerHistory[];
}) {
  const { d, go } = useApp();
  useEffect(
    () => localStorage.setItem(recentPathKey, exam.pathId),
    [exam.pathId],
  );
  const scores = trialScores(d, exam, answers);
  const { current, done, nodes, complete } = pathStats(d, exam.pathId);
  const first = scores[0];
  const retry =
    !exam.diagnostic && !first.passed && first.node.status !== "mastered";
  const attempts =
    d.nodeProgress.find((p) => p.nodeId === first.node.id)?.attempts ?? 0;
  return (
    <section className="lp-result">
      <strong>
        {exam.diagnostic ? "診斷結果" : "節點成績"} · 已過關 {done} /{" "}
        {nodes.length}
      </strong>
      {scores.map(({ node, score, right, total, gap, passed }) => (
        <div className="lp-result-row" key={node.id}>
          <div>
            <b>{node.title}</b>
            <span className={passed ? "green" : ""}>
              {passed ? <CheckCircle2 /> : <Target />}
              {passed ? "已過關" : "未達門檻"}
            </span>
          </div>
          <p>
            {right} / {total} 題 · {percent(score)}　門檻{" "}
            {percent(node.masteryThreshold)}
          </p>
          {!passed && !exam.diagnostic && (
            <p>
              {node.status === "mastered" ? (
                "仍保留過關紀錄。"
              ) : (
                <>
                  還差 {gap} 題，距門檻{" "}
                  {Number(((node.masteryThreshold - score) * 100).toFixed(2))}{" "}
                  個百分點。
                </>
              )}
            </p>
          )}
        </div>
      ))}
      {retry && attempts >= 2 && (
        <p className="lp-help">
          <BookOpen />
          建議先閱讀筆記包，再練習錯題，最後重試節點測驗。
        </p>
      )}
      {exam.diagnostic && <p>未達門檻的節點保留原進度，不計入失敗次數。</p>}
      <button
        className="link"
        onClick={() =>
          go("path/" + exam.pathId + (retry ? "/" + first.node.id : ""))
        }
      >
        {retry ? (
          <>
            <RotateCcw />
            回節點複習
          </>
        ) : (
          <>
            {complete
              ? "全路徑已完成"
              : current
                ? "繼續學習 · " + current.title
                : "返回路徑地圖"}
            <ArrowRight />
          </>
        )}
      </button>
    </section>
  );
}
