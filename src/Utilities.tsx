import { useEffect, useMemo, useRef, useState } from "react";
import {
  Search,
  Download,
  FileUp,
  FileText,
  ListChecks,
  ChevronRight,
  TriangleAlert,
  HardDrive,
  Layers3,
  History,
} from "lucide-react";
import { Counts, Dialog, useApp } from "./core";
import { dump, parseBackup } from "./model";

import type { Repository } from "./repository";
import { downloadText } from "./packs";

function Highlight({ text, query }: { text: string; query: string }) {
  const pos = text.toLocaleLowerCase().indexOf(query);
  if (pos < 0) return text;
  return (
    <>
      {text.slice(0, pos)}
      <mark>{text.slice(pos, pos + query.length)}</mark>
      {text.slice(pos + query.length)}
    </>
  );
}
export function SearchDialog() {
  const { d, open, go } = useApp();
  const [text, setText] = useState("");
  const query = text.toLocaleLowerCase().trim();
  const all = useMemo(() => {
    const chapters = new Map(d.chapters.map((c) => [c.id, c.name]));
    return [
      ...d.packs.map((p) => ({
        id: p.id,
        s: p.subjectId,
        title: p.name,
        kind: p.type === "quiz" ? "測驗包" : "筆記包",
        content: p.description,
        chapter:
          (p.archived ? "已封存 · " : "") +
          (chapters.get(p.chapterId || "") || "未指定章節"),
      })),
      ...d.notes.map((n) => ({
        id: n.id,
        s: n.subjectId,
        title: n.title,
        kind: "筆記",
        content:
          n.tags.join(" ") +
          " " +
          n.content.replace(/data:image\/[^)\s]+/g, "[圖片]"),
        chapter: chapters.get(n.chapterId || "") ?? "未指定章節",
      })),
      ...d.questions.map((q) => ({
        id: q.id,
        s: q.subjectId,
        title: q.question,
        kind: "題目",
        content:
          q.tags.join(" ") +
          " " +
          q.options.join(" ") +
          " " +
          q.answer +
          " " +
          q.explanation,
        chapter: chapters.get(q.chapterId || "") ?? "未指定章節",
      })),
      ...d.examRecords.map((r) => ({
        id: r.id,
        s: r.subjectId,
        title: r.title,
        kind: "考古題",
        content: r.note,
        chapter: r.school + " " + r.year,
      })),
    ];
  }, [d]);
  const result = query
    ? all.filter((x) =>
        [x.title, x.chapter, x.content].some((s) =>
          s?.toLocaleLowerCase().includes(query),
        ),
      )
    : [];
  return (
    <Dialog wide title="搜尋學習資料">
      <label className="find">
        <Search />
        <input
          data-focus
          type="search"
          aria-label="搜尋學習資料"
          placeholder="搜尋包、筆記、題目、章節或標籤…"
          value={text}
          onChange={(e) => setText(e.target.value)}
        />
      </label>
      <div className="results">
        {query ? (
          <p className="hint">
            {result.length
              ? "找到 " + result.length + " 筆結果"
              : "找不到符合的內容，試試其他關鍵字。"}
          </p>
        ) : (
          <p className="hint">輸入關鍵字，跨科目搜尋所有內容。</p>
        )}
        {d.subjects.map((s) => {
          const group = result.filter((r) => r.s === s.id);
          if (!group.length) return null;
          return (
            <section key={s.id}>
              <h3>
                <i style={{ background: s.color }} />
                {s.name}
              </h3>
              {group.map((x) => {
                const body = x.content;
                // Keep solutions searchable without leaking them in the result snippet.
                const at =
                  x.kind === "題目" ? -1 : body.toLowerCase().indexOf(query);
                return (
                  <button
                    className="rowMain"
                    key={x.kind + x.id}
                    onClick={() =>
                      x.kind === "題目"
                        ? open({ kind: "preview", id: x.id })
                        : go(
                            (x.kind.endsWith("包")
                              ? "pack/"
                              : x.kind === "筆記"
                                ? "note/"
                                : "exam/") + x.id,
                          )
                    }
                  >
                    {x.kind.endsWith("包") ? (
                      <Layers3 />
                    ) : x.kind === "題目" ? (
                      <ListChecks />
                    ) : (
                      <FileText />
                    )}
                    <div className="rowText">
                      <strong>
                        <Highlight text={x.title} query={query} />
                      </strong>
                      <small>
                        {x.kind} ·{" "}
                        <Highlight
                          text={
                            (x.chapter || "") +
                            (at >= 0
                              ? " · " +
                                body.slice(Math.max(0, at - 15), at + 50)
                              : "")
                          }
                          query={query}
                        />
                      </small>
                    </div>
                    <ChevronRight />
                  </button>
                );
              })}
            </section>
          );
        })}
      </div>
    </Dialog>
  );
}

export function MigrationBackup({ repo }: { repo: Repository }) {
  const [problem, setProblem] = useState("");

  const [hasOld, showOld] = useState(false);
  useEffect(() => {
    repo
      .hasMigrationBackup()
      .then(showOld)
      .catch(() => setProblem("無法檢查升級前備份。"));
  }, [repo]);
  async function oldBackup() {
    try {
      const raw = await repo.migrationBackup();
      if (raw) downloadText("StudyShelf-升級前備份-v1.json", raw);
      else setProblem("此瀏覽器沒有升級前備份。");
    } catch {
      setProblem("無法讀取升級前備份，請再試一次。");
    }
  }

  return (
    <>
      {problem && (
        <p className="red" role="alert">
          {problem}
        </p>
      )}
      {hasOld && (
        <button className="btn" onClick={oldBackup}>
          <History />
          下載升級前自動備份
        </button>
      )}
    </>
  );
}
export function Backup({ file, repo }: { file?: File; repo: Repository }) {
  const { d, change, go, busy } = useApp();
  const [ready, setReady] = useState<ReturnType<typeof parseBackup>>();
  const [problem, setProblem] = useState("");
  const [reading, setReading] = useState(false);
  const [checked, setChecked] = useState(false);
  const input = useRef<HTMLInputElement>(null);
  async function read(f: File) {
    setReady(undefined);
    setChecked(false);
    setReading(true);
    setProblem("");
    try {
      setReady(parseBackup(await f.text()));
    } catch (e) {
      setProblem((e as Error).message);
    } finally {
      setReading(false);
    }
  }
  useEffect(() => {
    if (file) read(file);
  }, [file]);
  const download = () =>
    downloadText(
      "StudyShelf-" + new Date().toISOString().slice(0, 10) + ".json",
      dump(d),
    );
  return (
    <Dialog title="備份與還原" wide>
      <div className="backup">
        <h3>
          <HardDrive />
          目前的本機資料
        </h3>
        <Counts d={d} />
        <p className="hint">
          {d.learningPaths.length} 條學習路徑、{d.pathNodes.length}{" "}
          個節點與學習進度會一併備份。
        </p>
        <p className="hint">
          僅儲存在此裝置的瀏覽器中。換裝置、網址或清除瀏覽資料前，請先備份。
        </p>
        <button className="btn primary" onClick={download}>
          <Download />
          匯出 JSON 備份
        </button>
        <MigrationBackup repo={repo} />
        <hr />
        <h3>從備份還原</h3>
        <input
          ref={input}
          hidden
          type="file"
          accept=".json"
          onChange={(e) => {
            const f = e.target.files?.[0];
            if (f) read(f);
            e.target.value = "";
          }}
        />
        <button
          className="btn"
          disabled={reading}
          onClick={() => input.current?.click()}
        >
          <FileUp />
          {reading ? "讀取中…" : "選擇 JSON 備份檔"}
        </button>
        {problem && (
          <p className="warning" role="alert">
            {problem}
          </p>
        )}
        {ready && (
          <>
            <div className="backupPreview">
              <strong>
                備份預覽 ·{" "}
                {ready.version === 1 ? "舊版資料，還原時會自動分包 · " : ""}
                {new Date(ready.exportedAt).toLocaleString("zh-TW")}
              </strong>
              <Counts d={ready.data} />
              <p className="hint">
                {ready.data.learningPaths.length} 條學習路徑、
                {ready.data.pathNodes.length} 個節點、
                {ready.data.nodeProgress.length} 筆節點進度。
                {ready.version < 3 &&
                  "舊版備份未包含學習路徑，還原後會移除現有路徑與進度。"}
              </p>
              <p className="hint">
                另含 {ready.data.packs.length} 個包、
                {ready.data.chapters.length} 個章節、
                {ready.data.answerHistory.length} 次作答、
                {ready.data.examRecords.length} 份考古題及{" "}
                {ready.data.inboxItems.length} 筆收件匣資料。
              </p>
            </div>
            <p className="warning">
              <TriangleAlert />
              還原會完整取代目前的學習資料。建議先匯出備份。
            </p>
            <label className="ack">
              <input
                type="checkbox"
                checked={checked}
                onChange={(e) => setChecked(e.target.checked)}
              />
              我同意以這份備份覆蓋本機資料
            </label>
            <button
              className="btn danger"
              disabled={!checked || busy}
              onClick={() =>
                change(
                  (data) => {
                    Object.assign(data, ready.data);
                  },
                  "備份還原完成",
                  () => go(""),
                )
              }
            >
              確認還原
            </button>
          </>
        )}
      </div>
    </Dialog>
  );
}
