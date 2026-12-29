import { useEffect, useRef, useState } from "react";
import {
  Archive,
  ArchiveRestore,
  Check,
  Ellipsis,
  FileCode2,
  FileDown,
  FolderInput,
  Pencil,
  Tags,
  Trash2,
} from "lucide-react";
import { Dialog, useApp } from "./core";
import {
  makePack,
  removePack,
  removeQuestions,
  uid,
  type Library,
  type Pack,
} from "./model";
import {
  downloadText,
  movePack,
  packExport,
  placeItems,
  type Item,
} from "./packs";

function Chapters({
  subjectId,
  value,
  onChange,
}: {
  subjectId: string;
  value: string;
  onChange: (value: string) => void;
}) {
  const { d } = useApp();
  return (
    <label>
      目標章節
      <select value={value} onChange={(e) => onChange(e.target.value)}>
        <option value="">未指定章節</option>
        {d.chapters
          .filter((c) => c.subjectId === subjectId)
          .sort((a, b) => a.order - b.order)
          .map((c) => (
            <option value={c.id} key={c.id}>
              {c.name}
            </option>
          ))}
        <option value="+">＋ 新增章節</option>
      </select>
    </label>
  );
}
function useDestination(subjectId: string, initial: string | null) {
  const { d } = useApp();
  const [value, setValue] = useState(initial ?? "");
  const [name, setName] = useState("");
  const chapters = d.chapters.filter((c) => c.subjectId === subjectId);
  const duplicate =
    value === "+" && chapters.some((c) => c.name === name.trim());
  const valid = value !== "+" || (!!name.trim() && !duplicate);
  function resolve(data: Library) {
    if (value !== "+") return value || null;
    const id = uid();
    data.chapters.push({
      id,
      ownerId: "local",
      subjectId,
      name: name.trim(),
      order: chapters.reduce((max, c) => Math.max(max, c.order + 1), 0),
    });
    return id;
  }
  function fields(reset?: () => void) {
    return (
      <>
        <Chapters
          subjectId={subjectId}
          value={value}
          onChange={(c) => {
            setValue(c);
            reset?.();
          }}
        />
        {value === "+" && (
          <label>
            新章節名稱
            <input value={name} onChange={(e) => setName(e.target.value)} />
          </label>
        )}
        {duplicate && <p className="red">已有同名章節，請直接選取。</p>}
      </>
    );
  }
  return { value, setValue, valid, resolve, fields };
}
function PackEdit({
  pack,
  move,
  close,
}: {
  pack: Pack;
  move: boolean;
  close: () => void;
}) {
  const { busy, change } = useApp();
  const [name, setName] = useState(pack.name);
  const [description, setDescription] = useState(pack.description);
  const destination = useDestination(pack.subjectId, pack.chapterId);
  const save = () =>
    change(
      (data) => {
        if (move) movePack(data, pack.id, destination.resolve(data));
        else
          Object.assign(
            data.packs.find((p) => p.id === pack.id)!,
            { name: name.trim(), description: description.trim() },
          );
      },
      move ? "已移動整包內容" : "已更新包資訊",
      close,
    );
  return (
    <Dialog
      title={move ? "移動章節" : "編輯包資訊"}
      onClose={close}
      footer={
        <>
          <button className="btn" onClick={close}>
            取消
          </button>
          <button
            className="btn primary"
            disabled={busy || !name.trim() || !destination.valid}
            onClick={save}
          >
            <Check />
            {move ? "確認移動" : "儲存變更"}
          </button>
        </>
      }
    >
      <div className="fieldStack">
        {move ? (
          <>
            <p className="hint">「{pack.name}」與包內所有內容將一起移動。</p>
            {destination.fields()}
          </>
        ) : (
          <>
            <label>
              包名稱
              <input
                data-focus
                value={name}
                onChange={(e) => setName(e.target.value)}
              />
            </label>
            <label>
              包說明
              <textarea
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="選填"
                rows={3}
              />
            </label>
          </>
        )}
      </div>
    </Dialog>
  );
}

export function PackActions({
  pack,
  detail = false,
}: {
  pack: Pack;
  detail?: boolean;
}) {
  const { d, change, open, go } = useApp();
  const [menu, setMenu] = useState<{ up: boolean; room: number } | null>(null);
  const anchor = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!menu) return;
    const hide = (e: Event) => {
      if (!anchor.current?.contains(e.target as Node)) setMenu(null);
    };
    const escape = (e: KeyboardEvent) => {
      if (e.key === "Escape") setMenu(null);
    };
    document.addEventListener("pointerdown", hide);
    document.addEventListener("focusin", hide);
    document.addEventListener("keydown", escape);
    return () => {
      document.removeEventListener("pointerdown", hide);
      document.removeEventListener("focusin", hide);
      document.removeEventListener("keydown", escape);
    };
  }, [menu]);
  const [edit, setEdit] = useState<"name" | "move" | null>(null);
  const quiz = pack.type === "quiz";
  const back = "subject/" + pack.subjectId + (quiz ? "/quiz" : "/notes");
  const remove = () => {
    const items = (quiz ? d.questions : d.notes).filter(
      (x) => x.packId === pack.id,
    );
    open({
      kind: "confirm",
      title: "刪除整包",
      detail:
        "確定刪除「" +
        pack.name +
        "」及包內 " +
        items.length +
        (quiz ? " 道題目與作答紀錄" : " 篇筆記") +
        "？此操作無法復原。",
      action: () =>
        change(
          (data) => removePack(data, pack.id),
          "已刪除整包",
          detail ? () => go(back) : undefined,
        ),
    });
  };
  const archive = () =>
    change(
      (data) => {
        data.packs.find((p) => p.id === pack.id)!.archived = !pack.archived;
      },
      pack.archived ? "已取消封存" : "已移至「已封存」",
      detail ? () => go(back) : undefined,
    );
  const download = (ext: "json" | "md") =>
    downloadText(pack.name + "." + ext, packExport(d, pack, ext));
  return (
    <div className="packActions" ref={anchor}>
      <button
        className="icon"
        aria-label={pack.name + "包選單"}
        aria-expanded={!!menu}
        onClick={(e) => {
          const rect = e.currentTarget.getBoundingClientRect();
          const below = window.innerHeight - rect.bottom;
          const up = below < 318 && rect.top > below;
          setMenu(
            menu
              ? null
              : { up, room: Math.max(100, (up ? rect.top : below) - 16) },
          );
        }}
      >
        <Ellipsis />
      </button>
      {menu && (
        <div
          className="menu"
          style={{
            top: menu.up ? "auto" : 40,
            bottom: menu.up ? 40 : "auto",
            maxHeight: menu.room,
          }}
          onClick={() => setMenu(null)}
        >
          <button onClick={() => setEdit("name")}>
            <Pencil />
            重新命名
          </button>
          <button onClick={() => setEdit("move")}>
            <FolderInput />
            移動章節
          </button>
          <button onClick={archive}>
            {pack.archived ? (
              <>
                <ArchiveRestore />
                取消封存
              </>
            ) : (
              <>
                <Archive />
                封存
              </>
            )}
          </button>
          <hr />
          <button onClick={() => download("json")}>
            <FileCode2 />
            匯出 JSON
          </button>
          <button onClick={() => download("md")}>
            <FileDown />
            匯出 Markdown
          </button>
          <hr />
          <button className="red" onClick={remove}>
            <Trash2 />
            刪除整包
          </button>
        </div>
      )}
      {edit && (
        <PackEdit
          pack={pack}
          move={edit === "move"}
          close={() => setEdit(null)}
        />
      )}
    </div>
  );
}
type Operation = "move" | "tags";
function BatchDialog({
  items,
  mode,
  close,
  finish,
}: {
  items: Item[];
  mode: Operation;
  close: () => void;
  finish: () => void;
}) {
  const { d, busy, change } = useApp();
  const quiz = "question" in items[0];
  const [sid, setSid] = useState(items[0].subjectId);
  const [pid, setPid] = useState("");
  const [name, setName] = useState("");
  const [raw, setRaw] = useState("");
  const tags = raw
    .split(/[,，、]/)
    .map((s) => s.trim().replace(/^#/, ""))
    .filter(Boolean);
  const dest = useDestination(sid, items[0].chapterId);
  const packs = d.packs.filter(
    (p) =>
      p.subjectId === sid && p.type === (quiz ? "quiz" : "note") && !p.archived,
  );
  const valid =
    mode === "tags"
      ? tags.length > 0
      : dest.valid && (pid !== "+" || !!name.trim());
  function save() {
    if (!valid) return;
    const ids = new Set(items.map((item) => item.id));
    change(
      (data) => {
        const rows = (quiz ? data.questions : data.notes).filter((item) =>
          ids.has(item.id),
        );
        if (mode === "tags") {
          for (const item of rows)
            item.tags = Array.from(new Set([...item.tags, ...tags]));
        } else {
          const chapterId = dest.resolve(data);
          let packId = pid || null;
          if (pid === "+") {
            const pack = makePack({
              name: name.trim(),
              chapterId,
              subjectId: sid,
              type: quiz ? "quiz" : "note",
            });
            data.packs.push(pack);
            packId = pack.id;
          }
          placeItems(rows, { subjectId: sid, chapterId, packId });
        }
      },
      mode === "tags" ? "已加入標籤" : "已移動 " + items.length + " 筆內容",
      finish,
    );
  }
  return (
    <Dialog
      title={
        (mode === "move" ? "批次移動" : "批次加標籤") +
        " · " +
        items.length +
        " 筆"
      }
      onClose={close}
      footer={
        <>
          <button className="btn" onClick={close}>
            取消
          </button>
          <button
            className="btn primary"
            onClick={save}
            disabled={!valid || busy}
          >
            {mode === "move" ? "確認移動" : "加入標籤"}
          </button>
        </>
      }
    >
      <div className="fieldStack">
        {mode === "tags" ? (
          <label>
            標籤
            <input
              data-focus
              placeholder="以逗號或頓號分隔"
              value={raw}
              onChange={(e) => setRaw(e.target.value)}
            />
          </label>
        ) : (
          <>
            <label>
              目標科目
              <select
                value={sid}
                onChange={(e) => {
                  setSid(e.target.value);
                  setPid("");
                  dest.setValue("");
                }}
              >
                {d.subjects.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name}（{s.category}）
                  </option>
                ))}
              </select>
            </label>
            <label>
              目標包
              <select
                value={pid}
                onChange={(e) => {
                  setPid(e.target.value);
                  const pack = packs.find((p) => p.id === e.target.value);
                  if (pack) dest.setValue(pack.chapterId ?? "");
                }}
              >
                <option value="">未分包（只移動章節）</option>
                <option value="+">＋ 建立新包</option>
                {packs.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name} ·{" "}
                    {d.chapters.find((c) => c.id === p.chapterId)?.name ??
                      "未指定章節"}
                  </option>
                ))}
              </select>
            </label>
            {pid === "+" && (
              <label>
                新包名稱
                <input value={name} onChange={(e) => setName(e.target.value)} />
              </label>
            )}
            {!pid || pid === "+" ? (
              dest.fields()
            ) : (
              <p className="hint">
                所選內容會移至目標包所在的章節，保留標籤和作答紀錄。
              </p>
            )}
          </>
        )}
      </div>
    </Dialog>
  );
}
export function BatchBar({
  items,
  selected,
  finish,
  selectAll,
}: {
  items: Item[];
  selected: Set<string>;
  finish: () => void;
  selectAll: () => void;
}) {
  const { open, change } = useApp();
  const [mode, setMode] = useState<Operation | null>(null);
  const picked = items.filter((x) => selected.has(x.id));
  const count = picked.length;
  const remove = () => {
    const quiz = "question" in picked[0];
    open({
      kind: "confirm",
      title: "批次刪除",
      detail:
        "確定刪除選取的 " +
        count +
        (quiz ? " 道題目與作答紀錄" : " 篇筆記") +
        "？此操作無法復原。",
      action: () =>
        change(
          (data) => {
            if (quiz)
              removeQuestions(
                data,
                picked.map((x) => x.id),
              );
            else data.notes = data.notes.filter((n) => !selected.has(n.id));
          },
          "已刪除 " + count + " 筆內容",
          () => {
            open(null);
            finish();
          },
        ),
    });
  };
  return (
    <section className="batchBar">
      <div>
        <label>
          <input
            type="checkbox"
            checked={!!count && count === items.length}
            onChange={selectAll}
          />
          全選 {items.length} 筆
        </label>
        <span>已選 {count} 筆</span>
      </div>
      <div>
        <button onClick={() => setMode("move")} disabled={!count}>
          <FolderInput />
          移動
        </button>
        <button onClick={() => setMode("tags")} disabled={!count}>
          <Tags />
          加標籤
        </button>
        <button className="red" onClick={remove} disabled={!count}>
          <Trash2 />
          刪除
        </button>
        <button onClick={finish}>取消</button>
      </div>
      {mode && count > 0 && (
        <BatchDialog
          mode={mode}
          items={picked}
          close={() => setMode(null)}
          finish={finish}
        />
      )}
    </section>
  );
}
