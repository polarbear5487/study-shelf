import { createRoot } from "react-dom/client";
import { useState, useEffect, useRef, type ReactNode } from "react";
import {
  Moon,
  Sun,
  Search,
  HardDriveDownload,
  LayoutGrid,
  NotebookText,
  ListChecks,
  CircleCheck,
  TriangleAlert,
  X,
} from "lucide-react";
import { produce } from "immer";
import {
  IndexedRepository,
  type Repository,
  type Snapshot,
} from "./repository";
import { sampleLibrary } from "./samples";
import { type Library } from "./model";
import { AppContext, Confirm, Empty, type Modal } from "./core";
import { Dashboard, SubjectEditor } from "./Dashboard";
import { Editor } from "./Editor";
import { Practice, NoteView, LibraryView } from "./Study";
import { Backup, SearchDialog } from "./Utilities";
import Markdown from "./Markdown";
import "@fontsource-variable/nunito";
import "./style.css";

const currentPath = () => location.hash.replace(/^#\/?/, "");
const navigation = [
  ["", "科目總覽", LayoutGrid],
  ["notes", "所有筆記", NotebookText],
  ["quiz", "測驗題庫", ListChecks],
] as const;

function App({ initial, repo }: { initial: Snapshot; repo: Repository }) {
  const [snapshot, setSnapshot] = useState(initial);
  const [busy, setBusy] = useState(false);
  const lock = useRef(false);
  const [modal, open] = useState<Modal | null>(null);
  const [notice, notify] = useState("");
  const [error, setError] = useState("");
  const [navigationId, setNavigationId] = useState(0);
  const [route, setRoute] = useState(currentPath);
  const [dark, setDark] = useState(
    () => localStorage.getItem("study-theme") === "dark",
  );
  const d = snapshot.data;
  const [page, id, section] = route.split("/");
  const subject = d.subjects.find((s) => s.id === id),
    note = d.notes.find((n) => n.id === id),
    exam = d.examRecords.find((e) => e.id === id);
  const active = page === "note" ? "notes" : page === "subject" ? "" : page;
  useEffect(() => {
    document.documentElement.dataset.theme = dark ? "dark" : "light";
    localStorage.setItem("study-theme", dark ? "dark" : "light");
  }, [dark]);
  useEffect(() => {
    const navigate = () => {
      setRoute(currentPath());
      window.scrollTo(0, 0);
    };
    window.addEventListener("hashchange", navigate);
    return () => window.removeEventListener("hashchange", navigate);
  }, []);
  useEffect(() => {
    const search = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        if (!modal) open({ kind: "search" });
      }
    };
    window.addEventListener("keydown", search);
    return () => window.removeEventListener("keydown", search);
  }, [modal]);
  useEffect(() => {
    if (notice) {
      const t = setTimeout(() => notify(""), 2600);
      return () => clearTimeout(t);
    }
  }, [notice]);
  const go = (path: string) => {
    open(null);
    location.hash = "/" + path;
    setRoute(path);
    setNavigationId((x) => x + 1);
    window.scrollTo(0, 0);
  };
  const change = async (
    edit: (data: Library) => void,
    message = "",
    after?: () => void,
  ) => {
    if (lock.current) return false;
    lock.current = true;
    setBusy(true);
    try {
      const next = produce(d, (draft) => {
        edit(draft);
      });
      setSnapshot(await repo.save(snapshot, next));
      if (after) after();
      else open(null);
      notify(message);
      return true;
    } catch (e) {
      setError(
        e instanceof DOMException
          ? "無法寫入本機資料，請確認瀏覽器允許儲存且有足夠空間。"
          : (e as Error).message,
      );
      return false;
    } finally {
      setBusy(false);
      lock.current = false;
    }
  };
  let view: ReactNode = (
    <Empty>
      找不到這份內容。<a href="#/">回到科目總覽</a>
    </Empty>
  );
  if (!page) view = <Dashboard />;
  else if (page === "notes" || page === "quiz")
    view = <LibraryView key={route + navigationId} quiz={page === "quiz"} />;
  else if (page === "subject" && subject)
    view = (
      <LibraryView
        key={route + navigationId}
        subject={subject}
        quiz={section === "quiz"}
      />
    );
  else if (page === "note" && note) view = <NoteView note={note} />;
  else if (page === "exam" && exam)
    view = (
      <div className="paper">
        <a href="#/">科目總覽</a>
        <h1>{exam.title}</h1>
        <p>
          {exam.school} · {exam.year}
        </p>
        <Markdown text={exam.note} />
      </div>
    );
  const toggle = dark ? "切換為淺色模式" : "切換為深色模式";
  return (
    <AppContext.Provider value={{ d, busy, change, go, open }}>
      <header className="top">
        <div className="container navwrap">
          <a className="brand" href="#/">
            <img src="./cat.svg" alt="" />
            StudyShelf
          </a>
          <nav>
            {navigation.map(([path, name, Icon]) => (
              <a
                key={path}
                aria-current={active === path ? "page" : undefined}
                href={"#/" + path}
              >
                <Icon />
                {name}
              </a>
            ))}
          </nav>
          <div className="utilities">
            <button
              className="search"
              aria-label="搜尋"
              onClick={() => open({ kind: "search" })}
            >
              <Search />
              <span>搜尋筆記、題目…</span>
              <kbd>
                {/Mac|iPhone/.test(navigator.platform) ? "⌘" : "Ctrl"} K
              </kbd>
            </button>
            <button
              className="icon"
              aria-label={toggle}
              title={toggle}
              onClick={() => setDark(!dark)}
            >
              {dark ? <Sun /> : <Moon />}
            </button>
            <button
              className="backupBtn"
              aria-label="備份與還原"
              title="備份與還原"
              onClick={() => open({ kind: "backup" })}
            >
              <HardDriveDownload />
              <span>備份</span>
            </button>
          </div>
        </div>
      </header>
      <main className="container">{view}</main>
      {modal?.kind === "subject" && <SubjectEditor subject={modal.subject} />}
      {modal?.kind === "confirm" && <Confirm {...modal} />}
      {modal?.kind === "editor" && <Editor {...modal} />}
      {modal?.kind === "search" && <SearchDialog />}
      {modal?.kind === "backup" && <Backup file={modal.file} />}
      {modal?.kind === "practice" && <Practice ids={modal.ids} />}
      {notice && (
        <div className="toast" role="status">
          <CircleCheck />
          {notice}
        </div>
      )}
      {error && <ErrorDialog message={error} close={() => setError("")} />}
    </AppContext.Provider>
  );
}
function ErrorDialog({
  message,
  close,
}: {
  message: string;
  close: () => void;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    ref.current?.showModal();
  }, []);
  return (
    <dialog className="errorBox" ref={ref} onCancel={close}>
      <TriangleAlert />
      {message}
      <button className="icon" onClick={close} aria-label="關閉錯誤">
        <X />
      </button>
    </dialog>
  );
}
const root = createRoot(document.getElementById("root")!);
async function start(repo: Repository) {
  const initial =
    (await repo.load()) ?? (await repo.save(null, sampleLibrary()));
  root.render(<App repo={repo} initial={initial} />);
}
start(new IndexedRepository()).catch(() =>
  root.render(
    <div className="container empty">
      <h2>無法開啟本機資料庫</h2>
      <p>請允許瀏覽器使用 IndexedDB 並確認儲存空間足夠。</p>
      <button className="btn" onClick={() => location.reload()}>
        再試一次
      </button>
    </div>,
  ),
);
