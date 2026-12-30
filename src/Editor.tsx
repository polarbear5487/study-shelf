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
  Layers3,
  ChevronLeft,
  ChevronRight,
  Play,
} from "lucide-react";
import { example, parseQuiz, answerText } from "./quiz";
import {
  makePack,
  now,
  uid,
  types,
  type Note,
  type Pack,
  type Question,
} from "./model";
import { useApp, Dialog, type Modal } from "./core";
import { ImageDraft } from "./images";
import Markdown from "./Markdown";
import "./editor.css";

const previewSize = 10;

function localDate() {
  const date = new Date();
  const pad = (n: number) => String(n).padStart(2, "0");
  return [
    date.getFullYear(),
    pad(date.getMonth() + 1),
    pad(date.getDate()),
  ].join("-");
}

function suggestedName(base: string, existing: Pack[]) {
  const names = new Set(existing.map((pack) => pack.name));
  if (!names.has(base)) return base;
  let i = 2;
  while (names.has(base + "（" + i + "）")) i++;
  return base + "（" + i + "）";
}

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
  packId,
  note,
}: Extract<Modal, { kind: "editor" }>) {
  const { d, open, go, busy, change } = useApp();
  const [quiz, setQuiz] = useState(mode === "quiz");
  const importing = mode !== "write";
  const targeted = importing && !!packId;
  const initialPack =
    packId && !note
      ? d.packs.find(
          (p) =>
            p.id === packId &&
            p.type === (mode === "quiz" ? "quiz" : "note") &&
            !p.archived &&
            (!subjectId || p.subjectId === subjectId),
        )
      : undefined;
  const [sid, setSid] = useState(
    note?.subjectId || initialPack?.subjectId || subjectId || "",
  );
  const subject = d.subjects.find((s) => s.id === sid);
  const chapters = d.chapters
    .filter((c) => c.subjectId === sid)
    .sort((a, b) => a.order - b.order);
  const [cid, setCid] = useState(
    note ? note.chapterId : initialPack ? initialPack.chapterId : chapterId,
  );
  const [name, setName] = useState("");
  const [newSubject, setNewSubject] = useState("");
  const [category, setCategory] = useState<"大學課程" | "研究所科目">(
    "大學課程",
  );
  const [source, setSource] = useState<Pack["source"]>(
    importing ? "AI生成" : "手動",
  );
  const [pid, setPid] = useState(
    note?.packId || initialPack?.id || (importing ? "+" : ""),
  );
  const resetDestination = () => {
    if (pid !== "+") setPid(importing ? "+" : "");
  };
  const switchType = (nextQuiz: boolean) => {
    if (nextQuiz === quiz) return;
    setQuiz(nextQuiz);
    setPid("+");
  };
  const [today] = useState(localDate);
  const [packName, setPackName] = useState<string>();
  const [description, setDescription] = useState("");
  const [showDescription, setShowDescription] = useState(false);
  const [title, setTitle] = useState(note?.title || "");
  const [tags, setTags] = useState(note?.tags.join("、") || "");
  const [{ images, initial }] = useState(() => {
    const images = new ImageDraft();
    return { images, initial: images.compact(note?.content || "") };
  });
  const [raw, setRaw] = useState(initial);
  const [preview, setPreview] = useState(false);
  const [offset, setOffset] = useState(0);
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
  const pager = parsed.items.length > previewSize && (
    <div className="editorPager">
      <button
        className="btn"
        disabled={offset === 0}
        onClick={() => setOffset(offset - previewSize)}
      >
        <ChevronLeft />
        上一頁
      </button>
      <span aria-live="polite">
        {offset + 1}–{Math.min(offset + previewSize, parsed.items.length)} /{" "}
        {parsed.items.length}
      </span>
      <button
        className="btn"
        disabled={offset + previewSize >= parsed.items.length}
        onClick={() => setOffset(offset + previewSize)}
      >
        下一頁
        <ChevronRight />
      </button>
    </div>
  );
  const newChapter = cid === "+" || (!chapters.length && !!name.trim());
  const selected =
    cid === null || newChapter
      ? undefined
      : chapters.find((c) => c.id === cid) || chapters[0];
  const chapterName = newChapter ? name.trim() : selected?.name || "未指定章節";
  const type = quiz ? "quiz" : "note";
  const packs = d.packs.filter((p) => p.subjectId === sid && p.type === type);
  const currentPacks = packs.filter(
    (p) =>
      !newChapter &&
      p.chapterId === (selected?.id ?? null) &&
      (!p.archived || p.id === note?.packId),
  );
  const selectedPack = currentPacks.find((p) => p.id === pid);
  const createPack = pid === "+";
  // List all destinations in the subject. Choosing a pack also chooses its
  // chapter, including the unassigned chapter used by imported paths.
  const destinations = new Map<string | null, Pack[]>();
  if (importing && !targeted) {
    for (const pack of packs) {
      if (pack.archived) continue;
      const group = destinations.get(pack.chapterId) ?? [];
      group.push(pack);
      destinations.set(pack.chapterId, group);
    }
  }
  const defaultName = suggestedName(
    today + (importing ? " 匯入的" : " 的") + (quiz ? "測驗" : "筆記"),
    packs,
  );
  const effectiveName = packName?.trim() || defaultName;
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
    tags !== (note?.tags.join("、") || "") ||
    (createPack && (!!description.trim() || effectiveName !== defaultName)) ||
    !!name.trim() ||
    !!newSubject.trim() ||
    (!!note &&
      (note.subjectId !== sid ||
        note.chapterId !== cid ||
        (note.packId ?? "") !== pid));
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
      if (targeted) {
        setError("請選擇 .md 或 .txt，完整備份請從「備份與還原」載入。");
        return;
      }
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
      if (importing && !targeted && !selectedPack)
        switchType(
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
    if (newChapter && !chapterName) {
      setError("請輸入新章節名稱，或選擇未指定章節。");
      return false;
    }
    if (newChapter && chapters.some((c) => c.name === chapterName)) {
      setError("已有相同章節，請直接選取。");
      return false;
    }
    if (!createPack && (importing || pid) && !selectedPack) {
      setError("找不到符合科目與章節的包，請重新選擇。");
      return false;
    }
    setError("");
    return true;
  };
  const save = (practice = false) => {
    if (!validate() || (importing && !preview) || parsed.errors.length) return;
    const time = now(),
      subjectId = subject?.id || uid(),
      chapterId = newChapter ? uid() : (selected?.id ?? null),
      id = note?.id || uid();
    const newPack = createPack
      ? makePack({
          subjectId,
          chapterId,
          name: effectiveName,
          type,
          source,
          description: description.trim(),
          createdAt: time,
        })
      : undefined;
    const packId = newPack?.id ?? selectedPack?.id ?? null;
    const batch = uid();
    const questions = parsed.items.map<Question>((q, i) => ({
      ...q,
      id: batch + "-" + String(i).padStart(7, "0"),
      ownerId: "local",
      subjectId,
      chapterId,
      packId,
      tags: [],
      source: source === "手動" ? "自製" : source,
      createdAt: time,
    }));
    change(
      (data) => {
        if (!subject)
          data.subjects.push({
            id: subjectId,
            ownerId: "local",
            name: newSubject.trim(),
            createdAt: time,
            category,
            icon: "book",
            color: "#8772d5",
          });
        if (newChapter && chapterId)
          data.chapters.push({
            id: chapterId,
            ownerId: "local",
            name: chapterName,
            order: (chapters.at(-1)?.order ?? -1) + 1,
            subjectId,
          });
        if (newPack) data.packs.push(newPack);
        if (quiz) data.questions.push(...questions);
        else {
          const item: Note = {
            id,
            ownerId: "local",
            subjectId,
            chapterId,
            packId,
            title: titleText,
            content: images.expand(raw),
            tags:
              note && note.tags.join("、") === tags ? note.tags : tagsOf(tags),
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
        if (targeted) {
          open(null);
          return;
        }
        go(quiz ? "subject/" + subjectId + "/quiz" : "note/" + id);
        if (practice && packId)
          open({ kind: "setup", subjectId, chapterId, packId, scope: "pack" });
      },
    );
  };
  if (targeted && !selectedPack)
    return (
      <Dialog title="無法匯入">
        找不到可用的目標包，請確認該包尚未刪除或封存。
      </Dialog>
    );
  const packLabel = quiz ? "測驗包" : "筆記包";
  const sourcePicker = (
    <label>
      {createPack ? "來源" : "題目來源"}
      <select
        aria-label={createPack ? "來源" : "題目來源"}
        value={source}
        onChange={(e) => setSource(e.target.value as Pack["source"])}
      >
        <option>AI生成</option>
        <option>手動</option>
        <option>考古題</option>
      </select>
    </label>
  );
  const destinationSummary = importing && selectedPack && (
    <div className="editorPackSummary">
      <Layers3 />
      <div>
        <span>將加入既有{packLabel}</span>
        <strong>{selectedPack.name}</strong>
        {selectedPack.description && <p>{selectedPack.description}</p>}
      </div>
    </div>
  );
  return (
    <Dialog
      wide
      title={
        targeted
          ? quiz
            ? "匯入測驗"
            : "匯入筆記"
          : importing
            ? "匯入資料"
            : note
              ? "編輯筆記"
              : "新增筆記"
      }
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
                if (validate()) {
                  setOffset(0);
                  setPreview(true);
                }
              }}
            >
              <Eye />
              {quiz ? "預覽解析" : "預覽筆記"}
            </button>
          )}
          {(!importing || preview) && !parsed.errors.length && (
            <>
              {quiz && !targeted && (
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
        <div
          className={
            importing && !quiz
              ? "fieldStack editor noteImport"
              : "fieldStack editor"
          }
        >
          {importing && (
            <div className="editorMode">
              {targeted ? (
                <div className="hint trail">
                  {subject?.name} / {chapterName}
                </div>
              ) : (
                <div className="choices">
                  <button
                    className="btn"
                    aria-pressed={!quiz}
                    onClick={() => switchType(false)}
                  >
                    <FileText />
                    筆記
                  </button>
                  <button
                    className="btn"
                    aria-pressed={quiz}
                    onClick={() => switchType(true)}
                  >
                    <ListChecks />
                    測驗
                  </button>
                </div>
              )}
              <input
                hidden
                ref={uploader}
                type="file"
                accept={targeted ? ".md,.txt" : ".md,.txt,.json"}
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
          {!targeted && (
            <div className="fields">
              <label>
                科目
                <select
                  aria-label="科目"
                  value={sid}
                  onChange={(e) => {
                    setSid(e.target.value);
                    setCid(undefined);
                    resetDestination();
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
                      aria-label="分類"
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
                    aria-label="章節"
                    value={newChapter ? "+" : (selected?.id ?? "")}
                    disabled={importing && !!selectedPack}
                    onChange={(e) => {
                      setCid(e.target.value || null);
                      resetDestination();
                      setName("");
                    }}
                  >
                    <option value="">未指定章節</option>
                    {chapters.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name}
                      </option>
                    ))}
                    <option value="+">＋ 新增章節</option>
                  </select>
                </label>
              )}
              {(!importing || !selectedPack) &&
                (newChapter || !chapters.length) && (
                  <label>
                    新章節名稱
                    <input
                      placeholder={
                        chapters.length ? "請輸入名稱" : "選填，可留白"
                      }
                      value={name}
                      onChange={(e) => {
                        if (e.target.value.trim()) resetDestination();
                        setName(e.target.value);
                      }}
                    />
                  </label>
                )}
              {destinations.size > 0 && (
                <label>
                  匯入至
                  <select
                    aria-label="匯入至"
                    value={pid}
                    onChange={(e) => {
                      const id = e.target.value;
                      const pack = packs.find((p) => p.id === id);
                      if (pack) {
                        setCid(pack.chapterId);
                        setName("");
                      }
                      setPid(id);
                    }}
                  >
                    <option value="+">＋ 新增{packLabel}</option>
                    {[...chapters, { id: null, name: "未指定章節" }].map(
                      (chapter) => {
                        const list = destinations.get(chapter.id);
                        return (
                          list && (
                            <optgroup
                              key={chapter.id ?? ""}
                              label={chapter.name}
                            >
                              {list.map((pack) => (
                                <option key={pack.id} value={pack.id}>
                                  {pack.name}
                                </option>
                              ))}
                            </optgroup>
                          )
                        );
                      },
                    )}
                  </select>
                </label>
              )}
              {!importing && (
                <label>
                  筆記包
                  <select
                    aria-label="筆記包"
                    value={pid}
                    onChange={(e) => setPid(e.target.value)}
                  >
                    <option value="">未分包</option>
                    {currentPacks.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.name}
                        {p.archived ? "（已封存）" : ""}
                      </option>
                    ))}
                    <option value="+">＋ 新增筆記包</option>
                  </select>
                </label>
              )}
            </div>
          )}
          {destinationSummary && (
            <div className={quiz ? "editorPack" : undefined}>
              {destinationSummary}
              {quiz && sourcePicker}
            </div>
          )}
          {createPack && (
            <div className="editorPack">
              <div>
                <div className="packNameHeading">
                  <label htmlFor="editorPackName">
                    <Layers3 />
                    包名稱
                  </label>
                  <button
                    type="button"
                    className="link"
                    aria-expanded={showDescription}
                    onClick={() => setShowDescription(!showDescription)}
                  >
                    {showDescription
                      ? "收起說明"
                      : description.trim()
                        ? "編輯說明"
                        : "＋ 說明"}
                  </button>
                </div>
                <input
                  id="editorPackName"
                  placeholder={defaultName}
                  value={packName ?? defaultName}
                  onChange={(e) => setPackName(e.target.value)}
                />
              </div>
              {sourcePicker}
              {showDescription && (
                <label className="editorPackDescription">
                  包說明
                  <input
                    value={description}
                    onChange={(e) => setDescription(e.target.value)}
                    placeholder="選填，例如考試範圍或資料出處"
                  />
                </label>
              )}
            </div>
          )}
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
              {targeted
                ? " 可載入 .md 或 .txt。"
                : importing && " 可載入 .md、.txt 或 .json 備份。"}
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
            {importing || createPack
              ? quiz
                ? "測驗預覽"
                : "筆記預覽"
              : selectedPack?.name || "未分包"}
          </div>
          {destinationSummary}
          {createPack && (
            <div className="editorPackSummary">
              <Layers3 />
              <div>
                <span>
                  將建立{quiz ? "測驗" : "筆記"}包 · {source}
                </span>
                <strong>{effectiveName}</strong>
                {description.trim() && <p>{description.trim()}</p>}
              </div>
            </div>
          )}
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
              {pager}
              {parsed.items.slice(offset, offset + previewSize).map((q, i) => (
                <section className="parsed" key={offset + i}>
                  <span className="pill">{types[q.type]}</span>{" "}
                  {!parsed.errors.length && "第 " + (offset + i + 1) + " 題"}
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
              {pager}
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
