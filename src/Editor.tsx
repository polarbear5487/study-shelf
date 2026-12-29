import {
  useEffect,
  useMemo,
  useState,
  useRef,
  type ClipboardEvent,
} from "react";
import {
  FileUp,
  Eye,
  ImagePlus,
  FileText,
  ListChecks,
  ArrowLeft,
  Check,
  BookOpen,
  Play,
} from "lucide-react";
import { example, parseQuiz, answerText } from "./quiz";
import { now, uid, types, type Note, type Question } from "./model";
import { useApp, Dialog, type Modal } from "./core";
import { ImageDraft } from "./images";
import Markdown from "./Markdown";

const autoTitle = (s: string) =>
  s.match(/^\s*#{1,6}\s+(.+)$/m)?.[1].trim() ||
  s
    .trim()
    .split("\n")[0]
    ?.replace(/[*#_`>]/g, "")
    .trim()
    .slice(0, 60) ||
  "未命名筆記";
const tagsOf = (s: string) =>
  Array.from(
    new Set(
      s
        .split(/[,，、]/)
        .map((t) => t.trim())
        .filter(Boolean),
    ),
  );
export function Editor({
  mode,
  subjectId,
  chapterId,
  note,
}: Extract<Modal, { kind: "editor" }>) {
  const { d, open, go, busy, change } = useApp();
  const [quiz, setQuiz] = useState(mode === "quiz");
  const importing = mode !== "write";
  const [sid, setSid] = useState(note?.subjectId || subjectId || "");
  const subject = d.subjects.find((s) => s.id === sid);
  const chapters = d.chapters
    .filter((c) => c.subjectId === sid)
    .sort((a, b) => a.order - b.order);
  const [cid, setCid] = useState(note?.chapterId || chapterId || "");
  const [name, setName] = useState("");
  const [newSubject, setNewSubject] = useState("");
  const [category, setCategory] = useState<"大學課程" | "研究所科目">(
    "大學課程",
  );
  const [source, setSource] = useState<Question["source"]>("AI生成");
  const [title, setTitle] = useState(note?.title || "");
  const [tags, setTags] = useState(note?.tags.join("、") || "");
  const [{ images, initial }] = useState(() => {
    const images = new ImageDraft();
    return { images, initial: images.compact(note?.content || "") };
  });
  const [raw, setRaw] = useState(initial);
  const [preview, setPreview] = useState(false);
  const [error, setError] = useState("");
  const [reading, setReading] = useState(false);
  const textarea = useRef<HTMLTextAreaElement>(null);
  const uploader = useRef<HTMLInputElement>(null),
    image = useRef<HTMLInputElement>(null);
  const parsed = useMemo(
    () =>
      preview && quiz
        ? parseQuiz(images.expand(raw))
        : { items: [], errors: [] },
    [preview, quiz, images, raw],
  );
  const newChapter = cid === "+" || chapters.length === 0;
  const selected = newChapter
    ? undefined
    : chapters.find((c) => c.id === cid) || chapters[0];
  const chapterName = selected?.name || name.trim() || "未分類";
  const valid =
    !!raw.trim() &&
    (!!subject || (sid === "+" && !!newSubject.trim())) &&
    !busy &&
    !reading;
  const titleText =
    title.trim() ||
    autoTitle(raw.replace(/!\[[^\]]*\]\(shelf-image:[\da-f-]+\)/g, ""));
  const dirty =
    raw !== initial ||
    title !== (note?.title || "") ||
    tags !== (note?.tags.join("、") || "");
  useEffect(() => {
    if (!dirty) return;
    const warn = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      e.returnValue = true;
    };
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [dirty]);
  const close = () => {
    if (!dirty || window.confirm("放棄尚未儲存的內容？")) open(null);
  };
  const fileInput = async (file: File) => {
    if (file.name.toLowerCase().endsWith(".json")) {
      if (!dirty || window.confirm("切換至備份還原並放棄目前的內容？"))
        open({ kind: "backup", file });
      return;
    }
    if (!/\.(md|txt)$/i.test(file.name)) {
      setError("請選擇 .md、.txt 或 StudyShelf 的 .json 備份。");
      return;
    }
    if (raw.trim() && !window.confirm("以檔案取代輸入框中的內容？")) return;
    setReading(true);
    try {
      const text = await file.text();
      setRaw(images.compact(text));
      setError(text.trim() ? "" : "檔案內容是空的。");
      if (importing)
        setQuiz(
          /^\s*Q\s*[:：]/im.test(text) && /^\s*ANSWER\s*[:：]/im.test(text),
        );
    } catch {
      setError("無法讀取檔案，請重試。");
    } finally {
      setReading(false);
    }
  };
  const addImage = (file: File) => {
    if (!/^image\/(png|jpeg|gif|webp|avif)$/.test(file.type)) {
      setError("請使用 PNG、JPEG、GIF、WebP 或 AVIF 圖片。");
      return;
    }
    const area = textarea.current!;
    const start = area.selectionStart,
      end = area.selectionEnd;
    const reader = new FileReader();
    setReading(true);
    reader.onerror = () => {
      setError("圖片讀取失敗。");
      setReading(false);
    };
    reader.onload = () => {
      const md = "\n![圖片](" + images.add(String(reader.result)) + ")\n";
      setRaw((old) => old.slice(0, start) + md + old.slice(end));
      setReading(false);
      setError("");
      requestAnimationFrame(() => {
        area.focus();
        area.setSelectionRange(start + md.length, start + md.length);
      });
    };
    reader.readAsDataURL(file);
  };
  const paste = (e: ClipboardEvent) => {
    const pic = Array.from(e.clipboardData.files).find((file) =>
      file.type.startsWith("image/"),
    );
    if (pic) {
      e.preventDefault();
      addImage(pic);
    }
  };
  const validate = () => {
    if (/shelf-image:/.test(images.expand(raw))) {
      setError("有圖片連結不完整，請移除後重新貼上。");
      return false;
    }
    if (!valid) {
      setError("請選擇科目並輸入內容。");
      return false;
    }
    if (
      !subject &&
      d.subjects.some(
        (s) => s.category === category && s.name === newSubject.trim(),
      )
    ) {
      setError("同分類已有相同科目，請直接選取。");
      return false;
    }
    if (newChapter && chapters.some((c) => c.name === chapterName)) {
      setError("已有相同章節，請直接選取。");
      return false;
    }
    setError("");
    return true;
  };
  const save = (practice = false) => {
    if (!validate() || (importing && !preview) || parsed.errors.length) return;
    const time = now(),
      subjectId = subject?.id || uid(),
      chapterId = selected?.id || uid(),
      id = note?.id || uid();
    const batch = uid();
    const questions = parsed.items.map((q, i) => ({
      ...q,
      id: batch + "-" + String(i).padStart(7, "0"),
      subjectId,
      chapterId,
      source,
      createdAt: time,
    }));
    change(
      (data) => {
        if (!subject)
          data.subjects.push({
            id: subjectId,
            name: newSubject.trim(),
            createdAt: time,
            category,
            icon: "book",
            color: "#8772d5",
          });
        if (!selected)
          data.chapters.push({
            id: chapterId,
            name: chapterName,
            order: chapters.length,
            subjectId,
          });
        if (quiz) data.questions.push(...questions);
        else {
          const item: Note = {
            id,
            subjectId,
            chapterId,
            title: titleText,
            content: images.expand(raw),
            tags: tagsOf(tags),
            createdAt: note?.createdAt || time,
            updatedAt: time,
          };
          if (note) data.notes[data.notes.findIndex((n) => n.id === id)] = item;
          else data.notes.push(item);
        }
      },
      quiz
        ? "已匯入 " + questions.length + " 道題目"
        : importing
          ? "已匯入筆記"
          : "已儲存筆記",
      () => {
        go(quiz ? "subject/" + subjectId + "/quiz" : "note/" + id);
        if (practice)
          open({ kind: "practice", ids: questions.map((q) => q.id) });
      },
    );
  };
  return (
    <Dialog
      wide
      title={importing ? "匯入資料" : note ? "編輯筆記" : "新增筆記"}
      onClose={close}
      footer={
        <>
          {preview ? (
            <button className="btn" onClick={() => setPreview(false)}>
              <ArrowLeft />
              返回編輯
            </button>
          ) : (
            <button className="btn cancel" onClick={close}>
              取消
            </button>
          )}
          {!preview && (
            <button
              className={importing ? "btn primary" : "btn"}
              disabled={reading}
              onClick={() => {
                if (validate()) setPreview(true);
              }}
            >
              <Eye />
              {quiz ? "預覽解析" : "預覽筆記"}
            </button>
          )}
          {(!importing || preview) && !parsed.errors.length && (
            <>
              {quiz && (
                <button
                  className="btn playNow"
                  onClick={() => save(true)}
                  disabled={!valid}
                >
                  <Play />
                  匯入並作答
                </button>
              )}
              <button
                className="btn primary"
                onClick={() => save()}
                disabled={!valid}
              >
                <Check />
                {importing
                  ? quiz
                    ? "確認匯入 " + parsed.items.length + " 題"
                    : "確認匯入"
                  : "儲存筆記"}
              </button>
            </>
          )}
        </>
      }
    >
      {!preview ? (
        <div className="fieldStack editor">
          {importing && (
            <div className="editorMode">
              <div className="choices">
                <button
                  className="btn"
                  aria-pressed={!quiz}
                  onClick={() => setQuiz(false)}
                >
                  <FileText />
                  筆記
                </button>
                <button
                  className="btn"
                  aria-pressed={quiz}
                  onClick={() => setQuiz(true)}
                >
                  <ListChecks />
                  測驗
                </button>
              </div>
              <input
                hidden
                ref={uploader}
                type="file"
                accept=".md,.txt,.json"
                onChange={(e) => {
                  const f = e.target.files?.[0];
                  if (f) fileInput(f);
                  e.target.value = "";
                }}
              />
              <button
                className="btn"
                disabled={reading}
                onClick={() => uploader.current?.click()}
              >
                <FileUp />
                選擇檔案
              </button>
            </div>
          )}
          <div className="fields">
            <label>
              科目
              <select
                value={sid}
                onChange={(e) => {
                  setSid(e.target.value);
                  setCid("");
                  setName("");
                }}
              >
                <option value="" disabled>
                  請選擇科目
                </option>
                {d.subjects.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name}（{s.category}）
                  </option>
                ))}
                <option value="+">＋ 新增科目</option>
              </select>
            </label>
            {sid === "+" && (
              <>
                <label>
                  科目名稱
                  <input
                    value={newSubject}
                    onChange={(e) => setNewSubject(e.target.value)}
                  />
                </label>
                <label>
                  分類
                  <select
                    value={category}
                    onChange={(e) =>
                      setCategory(e.target.value as typeof category)
                    }
                  >
                    <option>大學課程</option>
                    <option>研究所科目</option>
                  </select>
                </label>
              </>
            )}
            {chapters.length > 0 && (
              <label>
                章節
                <select
                  value={selected?.id || "+"}
                  onChange={(e) => setCid(e.target.value)}
                >
                  {chapters.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
                  <option value="+">＋ 新增章節</option>
                </select>
              </label>
            )}
            {newChapter && (
              <label>
                新章節名稱
                <input
                  placeholder="未分類"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                />
              </label>
            )}
            {quiz && (
              <label>
                來源
                <select
                  value={source}
                  onChange={(e) =>
                    setSource(e.target.value as Question["source"])
                  }
                >
                  <option>AI生成</option>
                  <option>自製</option>
                  <option>考古題</option>
                </select>
              </label>
            )}
          </div>
          {!quiz && (
            <div className="fields">
              <label>
                筆記標題
                <input
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="留白會從內容自動取得"
                />
              </label>
              <label>
                標籤
                <input
                  value={tags}
                  onChange={(e) => setTags(e.target.value)}
                  placeholder="以逗號或頓號分隔"
                />
              </label>
            </div>
          )}
          <div>
            <div className="editorBar">
              <label htmlFor="raw">{quiz ? "測驗內容" : "Markdown 內容"}</label>
              {quiz ? (
                <button
                  className="link"
                  onClick={() => {
                    if (
                      !raw.trim() ||
                      window.confirm("以範例取代目前的測驗文字？")
                    )
                      setRaw(example);
                  }}
                >
                  載入 5 題範例
                </button>
              ) : (
                <>
                  <input
                    ref={image}
                    hidden
                    type="file"
                    accept="image/png,image/jpeg,image/webp,image/gif,image/avif"
                    onChange={(e) => {
                      const file = e.target.files?.[0];
                      if (file) addImage(file);
                      e.target.value = "";
                    }}
                  />
                  <button
                    className="link"
                    disabled={reading}
                    onClick={() => image.current?.click()}
                  >
                    <ImagePlus />
                    插入圖片
                  </button>
                </>
              )}
            </div>
            <textarea
              id="raw"
              ref={textarea}
              readOnly={reading}
              onPaste={paste}
              spellCheck={false}
              value={raw}
              onChange={(e) => setRaw(e.target.value)}
              placeholder={
                quiz
                  ? example
                  : "貼上 ChatGPT 或 Gemini 生成的 Markdown，或直接撰寫筆記…"
              }
            />
            <p className="hint">
              {quiz
                ? "每題以 --- 分隔。多選用 A, C，是非用 True/False，填空省略選項。"
                : "支援公式、程式碼與直接貼上圖片。"}
              {importing && " 可載入 .md、.txt 或 .json 備份。"}
            </p>
          </div>
        </div>
      ) : (
        <div
          className="preview"
          key="preview"
          ref={(el) => {
            if (el?.parentElement) el.parentElement.scrollTop = 0;
          }}
        >
          <div className="hint trail">
            <BookOpen />
            {subject?.name || newSubject} / {chapterName} /{" "}
            {quiz ? "測驗預覽" : "筆記預覽"}
          </div>
          {quiz ? (
            <>
              {parsed.errors.length ? (
                <div className="warning" role="alert">
                  <div>
                    <b>請修正後再匯入</b>
                    {parsed.errors.map((e) => (
                      <p key={e}>{e}</p>
                    ))}
                  </div>
                </div>
              ) : (
                <h3>成功解析 {parsed.items.length} 道題目</h3>
              )}
              {parsed.items.map((q, i) => (
                <section className="parsed" key={i}>
                  <span className="pill">{types[q.type]}</span>{" "}
                  {!parsed.errors.length && "第 " + (i + 1) + " 題"}
                  <Markdown text={q.question} />
                  {q.options.map((o, j) => (
                    <Markdown
                      key={j}
                      text={String.fromCharCode(65 + j) + ". " + o}
                    />
                  ))}
                  <div className="solution">
                    <Markdown text={"正確答案：" + answerText(q)} />
                    <Markdown text={"解析：" + (q.explanation || "未提供")} />
                  </div>
                </section>
              ))}
            </>
          ) : (
            <>
              {!raw.trim().startsWith("# " + titleText) && <h2>{titleText}</h2>}
              <Markdown text={images.expand(raw)} />
            </>
          )}
        </div>
      )}
      {error && (
        <p
          className="warning"
          role="alert"
          ref={(el) => {
            el?.scrollIntoView({ block: "nearest" });
          }}
        >
          {error}
        </p>
      )}
    </Dialog>
  );
}
