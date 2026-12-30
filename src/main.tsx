import { createRoot } from "react-dom/client";
import { useState, useEffect, useRef, type ReactNode } from "react";
import {
  Moon,
  Sun,
  Search,
  HardDriveDownload,
  LayoutGrid,
  Route,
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
import { Practice, QuizSetup } from "./QuizSession";
import { NoteView, LibraryView, QuestionDialog, ScrollTop } from "./Study";
import { Backup, MigrationBackup, SearchDialog } from "./Utilities";
import { PathBuilder } from "./PathBuilder";
import {
  PathList,
  PathMap,
  EditPath,
  ChoosePathSubject,
  Diagnose,
} from "./Paths";
import Markdown from "./Markdown";
import "@fontsource-variable/nunito";
import "./style.css";
import "./packs.css";
import "./paths.css";

const currentPath = () => location.hash.replace(/^#\/?/, "");
const navigation = [
  ["", "科目總覽", LayoutGrid],
  ["notes", "所有筆記", NotebookText],
  ["quiz", "測驗題庫", ListChecks],
  ["paths", "學習路徑", Route],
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
  const [path, query] = route.split("?");
  const [page, id, section] = path.split("/");
  const pack = page === "pack" ? d.packs.find((p) => p.id === id) : undefined;
  const subject = d.subjects.find((s) => s.id === (pack?.subjectId ?? id)),
    note = d.notes.find((n) => n.id === id),
    exam = d.examRecords.find((e) => e.id === id);
  const quiz = pack ? pack.type === "quiz" : section === "quiz";
  const pathEntry =
    page === "path" ? d.learningPaths.find((p) => p.id === id) : undefined;
  const pathList =
    page === "paths" || (page === "subject" && section === "paths");
  const active =
    pathList || pathEntry
      ? "paths"
      : page === "subject" || pack
        ? quiz
          ? "quiz"
          : "notes"
        : page === "note"
          ? "notes"
          : page;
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
        if (!modal && !document.querySelector("dialog[open]"))
          open({ kind: "search" });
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
  else if (pathList && (page === "paths" || subject))
    view = <PathList subject={subject} key={route} />;
  else if (pathEntry)
    view = (
      <PathMap
        path={pathEntry}
        selectedId={section}
        key={route + navigationId}
      />
    );
  else if (page === "notes" || page === "quiz")
    view = (
      <LibraryView
        key={route + navigationId}
        quiz={page === "quiz"}
        query={query}
      />
    );
  else if ((page === "subject" || pack) && subject)
    view = (
      <LibraryView
        key={route + navigationId}
        subject={subject}
        pack={pack}
        query={query}
        quiz={quiz}
      />
    );
  else if (page === "note" && note)
    view = <NoteView note={note} query={query} />;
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
      <ScrollTop />
      {modal?.kind === "subject" && <SubjectEditor subject={modal.subject} />}
      {modal?.kind === "confirm" && <Confirm {...modal} />}
      {modal?.kind === "editor" && <Editor {...modal} />}
      {modal?.kind === "search" && <SearchDialog />}
      {modal?.kind === "pathBuilder" && <PathBuilder {...modal} />}
      {modal?.kind === "diagnose" && <Diagnose pathId={modal.pathId} />}
      {modal?.kind === "pathEdit" && <EditPath pathId={modal.pathId} />}
      {modal?.kind === "pathSubject" && <ChoosePathSubject mode={modal.mode} />}
      {modal?.kind === "backup" && <Backup repo={repo} file={modal.file} />}
      {modal?.kind === "practice" && <Practice {...modal} />}
      {modal?.kind === "setup" && <QuizSetup {...modal} />}
      {modal?.kind === "preview" && <QuestionDialog id={modal.id} />}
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
const repository = new IndexedRepository(() =>
  root.render(
    <div className="container empty">
      <h2>正在升級學習資料</h2>
      <p>請關閉其他仍開著 StudyShelf 的舊版分頁，系統會自動繼續升級。</p>
    </div>,
  ),
);
start(repository).catch((err: unknown) => {
  console.error(err);
  root.render(
    <div className="container empty">
      <h2>無法開啟本機資料庫</h2>
      <p>
        請勿清除瀏覽資料。請確認瀏覽器允許 IndexedDB
        且儲存空間足夠，再重新整理。
      </p>
      <MigrationBackup repo={repository} />
      <button className="btn" onClick={() => location.reload()}>
        再試一次
      </button>
    </div>,
  );
});
