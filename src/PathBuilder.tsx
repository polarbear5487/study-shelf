import { useEffect, useRef, useState } from "react";
import {
  ArrowDown,
  ArrowLeft,
  ArrowUp,
  Check,
  ChevronDown,
  Eye,
  FileJson,
  Layers,
  NotebookText,
  Plus,
  Trash2,
  TriangleAlert,
} from "lucide-react";
import { Dialog, useApp } from "./core";
import { uid, type Pack } from "./model";
import {
  addLearningPath,
  parsePathJson,
  pathExample,
  updateBindings,
  validatePath,
  type Bindings,
  type PathDefinition,
} from "./pathBuilderData";
import "./pathBuilder.css";

type Props = {
  subjectId: string;
  mode: "create" | "import" | "bind";
  nodeId?: string;
};

function Preview({ path }: { path: PathDefinition }) {
  return (
    <>
      <div className="pbIntro">
        <h3>{path.pathName}</h3>
        {path.description && <p>{path.description}</p>}
        <p>
          共 {path.nodes.length}{" "}
          個節點。每個節點會建立一個空白筆記包和一個空白測驗包。
        </p>
      </div>
      <ol className="pbPreview">
        {path.nodes.map((node, i) => (
          <li key={i}>
            <span className="pbNumber">{i + 1}</span>
            <div>
              <strong>{node.title}</strong>
              <p>{node.noteTopics.join("、") || "尚未指定筆記主題"}</p>
              <small>
                {node.quizCount ? "抽 " + node.quizCount + " 題" : "全部題目"}
                {" · 過關門檻 "}
                {(node.threshold * 100).toLocaleString("zh-TW", {
                  maximumFractionDigits: 4,
                })}
                %
              </small>
            </div>
          </li>
        ))}
      </ol>
      <p className="hint">
        匯入後可在地圖上加入教材。測驗包題數不足時，會使用現有的全部題目。
      </p>
    </>
  );
}

function PackPicker({
  packs,
  type,
  selected,
  onPick,
  editing,
}: {
  packs: Pack[];
  type: Pack["type"];
  selected: string[];
  onPick: (ids: string[]) => void;
  editing: boolean;
}) {
  const { d } = useApp();
  const [expanded, expand] = useState(editing);
  const [query, setQuery] = useState("");
  const name = type === "note" ? "筆記包" : "測驗包";
  const normalized = query.trim().toLowerCase();
  const choices = packs.filter((p) => p.type === type);
  const chapters = new Map(d.chapters.map((c) => [c.id, c.name]));
  const chapter = (p: Pack) => chapters.get(p.chapterId ?? "") ?? "未指定章節";
  const shown = choices.filter((p) =>
    (p.name + " " + chapter(p)).toLowerCase().includes(normalized),
  );
  return (
    <div className="pbPicker">
      <button aria-expanded={expanded} onClick={() => expand(!expanded)}>
        {type === "note" ? <NotebookText /> : <Layers />}
        {name}
        <span>
          {selected.length
            ? "已選 " + selected.length + " 包"
            : editing
              ? "未綁定"
              : "新建空包"}
        </span>
        <ChevronDown />
      </button>
      {expanded && (
        <div className="pbOptions">
          {choices.length > 5 && (
            <input
              type="search"
              aria-label={"搜尋" + name}
              placeholder="搜尋包名或章節"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
            />
          )}
          {shown.map((p) => {
            const checked = selected.includes(p.id);
            return (
              <label key={p.id}>
                <input
                  type="checkbox"
                  checked={checked}
                  onChange={() =>
                    onPick(
                      checked
                        ? selected.filter((id) => id !== p.id)
                        : [...selected, p.id],
                    )
                  }
                />
                <span>
                  {p.name}
                  <small>
                    {chapter(p)}
                    {p.archived && " · 已封存"}
                  </small>
                </span>
              </label>
            );
          })}
          {!shown.length && (
            <p>{choices.length ? "沒有相符的包" : "還沒有可選的" + name}</p>
          )}
        </div>
      )}
    </div>
  );
}

function Pickers({
  subjectId,
  initial,
  links,
  update,
}: {
  subjectId: string;
  initial?: Bindings;
  links: Bindings;
  update: (links: Bindings) => void;
}) {
  const { d } = useApp();
  const packs = d.packs.filter(
    (p) =>
      p.subjectId === subjectId &&
      (!p.archived ||
        initial?.notePackIds.includes(p.id) ||
        initial?.quizPackIds.includes(p.id)),
  );
  return (
    <div className="pbPickers">
      <PackPicker
        packs={packs}
        type="note"
        editing={!!initial}
        selected={links.notePackIds}
        onPick={(notePackIds) => update({ ...links, notePackIds })}
      />
      <PackPicker
        packs={packs}
        type="quiz"
        editing={!!initial}
        selected={links.quizPackIds}
        onPick={(quizPackIds) => update({ ...links, quizPackIds })}
      />
    </div>
  );
}

function blankNode() {
  return {
    key: uid(),
    title: "",
    percent: "80",
    count: "",
    links: { notePackIds: [], quizPackIds: [] } as Bindings,
  };
}

export function PathBuilder({ subjectId, mode, nodeId }: Props) {
  const { d, busy, change, go, open } = useApp();
  const subject = d.subjects.find((s) => s.id === subjectId);
  const node = d.pathNodes.find((n) => n.id === nodeId);
  const [links, setLinks] = useState<Bindings>(() => ({
    notePackIds: node?.notePackIds ?? [],
    quizPackIds: node?.quizPackIds ?? [],
  }));
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [nodes, setNodes] = useState(() => [blankNode()]);
  const [raw, setRaw] = useState("");
  const [preview, setPreview] = useState<PathDefinition | null>(null);
  const [error, setError] = useState("");
  const alert = useRef<HTMLDivElement>(null);
  const newNode = useRef<string | null>(null);
  const panel = useRef<HTMLDivElement>(null);
  const importing = mode === "import";
  const editing = mode === "bind";
  const title = editing
    ? "調整綁定"
    : importing
      ? preview
        ? "路徑預覽"
        : "匯入學習路徑"
      : "新增學習路徑";
  useEffect(() => {
    if (error) alert.current?.scrollIntoView({ block: "nearest" });
  }, [error]);
  useEffect(() => {
    panel.current?.parentElement?.scrollTo(0, 0);
  }, [preview]);
  useEffect(() => {
    if (newNode.current) {
      document.getElementById(newNode.current)?.focus();
      newNode.current = null;
    }
  }, [nodes]);

  const editNode = (
    index: number,
    fields: Partial<ReturnType<typeof blankNode>>,
  ) => setNodes(nodes.map((n, i) => (index === i ? { ...n, ...fields } : n)));
  function move(index: number, to: number) {
    const order = [...nodes];
    [order[index], order[to]] = [order[to], order[index]];
    setNodes(order);
  }
  const dirty =
    name ||
    description ||
    raw ||
    nodes.length > 1 ||
    nodes.some(
      (n) =>
        n.title ||
        n.count ||
        n.percent !== "80" ||
        n.links.notePackIds.length ||
        n.links.quizPackIds.length,
    );
  const close = () => {
    if (!dirty || window.confirm("放棄尚未儲存的路徑？")) open(null);
  };
  const submit = () => {
    if (busy) return;
    if (editing && node) {
      change((data) => updateBindings(data, node.id, links), "已更新綁定");
      return;
    }
    try {
      if (importing && !preview) {
        setPreview(parsePathJson(raw));
        return;
      }
      const path =
        preview ??
        validatePath(
          {
            pathName: name,
            description,
            nodes: nodes.map((n) => ({
              title: n.title,
              quizCount: Number(n.count),
              threshold: Number(n.percent) / 100,
            })),
          },
          "manual",
        );
      let id: string;
      change(
        (data) => {
          id = addLearningPath(
            data,
            subjectId,
            path,
            importing ? undefined : nodes.map((n) => n.links),
          );
        },
        importing ? "已匯入學習路徑" : "已建立學習路徑",
        () => go("path/" + id),
      );
    } catch (e) {
      setError((e as Error).message);
    }
  };
  return (
    <Dialog
      wide
      title={title}
      onClose={close}
      footer={
        <>
          <button
            className="btn"
            onClick={preview ? () => setPreview(null) : close}
            disabled={busy}
          >
            {preview ? (
              <>
                <ArrowLeft />
                返回編輯
              </>
            ) : (
              "取消"
            )}
          </button>
          <button
            className="btn primary"
            disabled={busy || !subject || (editing && !node)}
            onClick={submit}
          >
            {importing && !preview ? <Eye /> : <Check />}
            {editing
              ? "儲存綁定"
              : importing
                ? preview
                  ? "確認匯入"
                  : "預覽路徑"
                : "建立路徑"}
          </button>
        </>
      }
    >
      <div
        className="pbBody"
        ref={panel}
        onChange={() => setError("")}
        onClick={() => setError("")}
      >
        <div className="pbSubject">
          <span style={{ background: subject?.color }} />
          {subject?.name}
        </div>
        {editing && node ? (
          <>
            <div className="pbIntro">
              <h3>{node.title}</h3>
              <p>可勾選多個包。取消綁定會保留原本的包、內容與學習進度。</p>
            </div>
            <Pickers
              subjectId={subjectId}
              initial={node}
              links={links}
              update={setLinks}
            />
          </>
        ) : preview ? (
          <Preview path={preview} />
        ) : importing ? (
          <>
            <div>
              <div className="pbHeading">
                <label htmlFor="pathJson">路徑 JSON</label>
                <button
                  className="link"
                  onClick={() => {
                    if (
                      raw.trim() &&
                      raw !== pathExample &&
                      !window.confirm("以範例取代目前的路徑 JSON？")
                    )
                      return;
                    setRaw(pathExample);
                    setError("");
                  }}
                >
                  <FileJson />
                  載入範例
                </button>
              </div>
              <textarea
                data-focus
                id="pathJson"
                value={raw}
                onChange={(e) => setRaw(e.target.value)}
                placeholder={
                  '{\n  "pathName": "學習路徑名稱",\n  "nodes": [\n    {\n      "title": "第一個節點",\n      "noteTopics": ["主題一"],\n      "quizCount": 10,\n      "threshold": 0.8\n    }\n  ]\n}'
                }
                spellCheck={false}
                autoCapitalize="off"
              />
            </div>
            <p className="hint">
              節點會依輸入順序解鎖。省略 threshold 時，過關門檻為 80%。
            </p>
          </>
        ) : (
          <>
            <label>
              路徑名稱
              <input
                data-focus
                placeholder="例如 資料結構考前複習"
                value={name}
                onChange={(e) => setName(e.target.value)}
              />
            </label>
            <label>
              路徑說明
              <input
                placeholder="選填"
                value={description}
                onChange={(e) => setDescription(e.target.value)}
              />
            </label>
            <div className="pbIntro">
              <h3>學習節點</h3>
              <p>
                依序過關後解鎖下一個節點。可綁定多個包，沒選的類別會自動建立一個空包。
              </p>
            </div>
            {nodes.map((n, index) => {
              const number = index + 1;
              const prefix = "第 " + number + " 個節點";
              return (
                <section className="pbNode" key={n.key}>
                  <div className="pbHeading">
                    <strong>節點 {number}</strong>
                    <div>
                      <button
                        className="icon"
                        disabled={!index}
                        onClick={() => move(index, index - 1)}
                        aria-label={"上移" + prefix}
                      >
                        <ArrowUp />
                      </button>
                      <button
                        className="icon"
                        disabled={number === nodes.length}
                        onClick={() => move(index, index + 1)}
                        aria-label={"下移" + prefix}
                      >
                        <ArrowDown />
                      </button>
                      <button
                        className="icon delete"
                        disabled={nodes.length === 1}
                        onClick={() =>
                          setNodes(nodes.filter((row) => row !== n))
                        }
                        aria-label={"移除" + prefix}
                      >
                        <Trash2 />
                      </button>
                    </div>
                  </div>
                  <div className="pbFields">
                    <label>
                      節點名稱
                      <input
                        id={n.key}
                        aria-label={prefix + "名稱"}
                        placeholder="例如 堆疊與佇列"
                        value={n.title}
                        onChange={(e) =>
                          editNode(index, { title: e.target.value })
                        }
                      />
                    </label>
                    <label>
                      測驗題數
                      <input
                        type="number"
                        inputMode="numeric"
                        min={0}
                        placeholder="全部"
                        aria-label={prefix + "測驗題數"}
                        value={n.count}
                        onChange={(e) =>
                          editNode(index, { count: e.target.value })
                        }
                      />
                    </label>
                    <label>
                      過關門檻（%）
                      <input
                        type="number"
                        inputMode="decimal"
                        min={0}
                        max={100}
                        step="any"
                        aria-label={prefix + "過關門檻（%）"}
                        value={n.percent}
                        onChange={(e) =>
                          editNode(index, { percent: e.target.value })
                        }
                      />
                    </label>
                  </div>
                  <Pickers
                    subjectId={subjectId}
                    links={n.links}
                    update={(links) => editNode(index, { links })}
                  />
                </section>
              );
            })}
            <button
              className="btn pbAdd"
              onClick={() => {
                const next = blankNode();
                newNode.current = next.key;
                setNodes([...nodes, next]);
              }}
            >
              <Plus />
              新增節點
            </button>
          </>
        )}
        {error && (
          <div className="warning" role="alert" ref={alert}>
            <TriangleAlert />
            {error}
          </div>
        )}
      </div>
    </Dialog>
  );
}
