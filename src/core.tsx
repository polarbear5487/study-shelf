import {
  createContext,
  useContext,
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from "react";
import {
  X,
  TriangleAlert,
  Plus,
  BookOpen,
  FileText,
  ListChecks,
  Route,
} from "lucide-react";
import type { Library, Subject, Note } from "./model";

import type { Assessment } from "./learning";
import type { QuizOptions } from "./session";

export type Modal =
  | { kind: "subject"; subject?: Subject }
  | {
      kind: "editor";
      subjectId?: string;
      chapterId?: string | null;
      packId?: string;
      note?: Note;
      mode: "write" | "notes" | "quiz";
    }
  | { kind: "backup"; file?: File }
  | { kind: "search" }
  | {
      kind: "pathBuilder";
      subjectId: string;
      mode: "import" | "create" | "bind";
      nodeId?: string;
    }
  | { kind: "diagnose"; pathId: string }
  | { kind: "pathEdit"; pathId: string }
  | { kind: "pathSubject"; mode: "create" | "import" }
  | ({ kind: "setup" } & QuizOptions)
  | {
      kind: "practice";
      ids: string[];
      mode?: "practice" | "exam";
      assessment?: Assessment;
    }
  | { kind: "preview"; id: string }
  | { kind: "confirm"; title: string; detail: string; action: () => void };

interface Context {
  d: Library;
  open: (m: Modal | null) => void;
  change: (
    edit: (data: Library) => void,
    message?: string,
    after?: () => void,
  ) => Promise<boolean>;
  busy: boolean;
  go: (path: string) => void;
}
export const AppContext = createContext<Context | null>(null);
export const useApp = () => useContext(AppContext)!;

export function Dialog({
  title,
  children,
  footer,
  wide = false,
  onClose,
}: {
  title: string;
  children: ReactNode;
  footer?: ReactNode;
  wide?: boolean;
  onClose?: () => void;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const { busy, open } = useApp();
  useEffect(() => {
    const el = ref.current!;
    el.showModal();
    const focus = el.querySelector<HTMLElement>("[data-focus]");
    focus?.focus();
    return () => el.close();
  }, []);
  const close = () => {
    if (!busy) onClose ? onClose() : open(null);
  };
  return (
    <dialog
      ref={ref}
      aria-label={title}
      className={wide ? "wide" : ""}
      onCancel={(e) => {
        e.preventDefault();
        close();
      }}
      onClick={(e) => {
        if (e.target === ref.current) {
          const b = ref.current.getBoundingClientRect();
          if (
            e.clientX < b.left ||
            e.clientX > b.right ||
            e.clientY < b.top ||
            e.clientY > b.bottom
          )
            close();
        }
      }}
    >
      <header className="dialogHead">
        <h2>{title}</h2>
        <button
          type="button"
          aria-label="關閉"
          className="icon"
          onClick={close}
        >
          <X />
        </button>
      </header>
      <div className="dialogBody">{children}</div>
      {footer && <footer className="dialogFoot">{footer}</footer>}
    </dialog>
  );
}
export function Confirm({
  title,
  detail,
  action,
}: Extract<Modal, { kind: "confirm" }>) {
  const { open, busy } = useApp();
  return (
    <Dialog
      title={title}
      footer={
        <>
          <button className="btn" onClick={() => open(null)}>
            取消
          </button>
          <button className="btn danger" disabled={busy} onClick={action}>
            確認刪除
          </button>
        </>
      }
    >
      <div className="warning">
        <TriangleAlert />
        {detail}
      </div>
    </Dialog>
  );
}
export function Empty({ children }: { children: ReactNode }) {
  return (
    <section className="empty">
      <BookOpen />
      {children}
    </section>
  );
}
export function Categories({
  value,
  onChange,
  options,
}: {
  value: string;
  onChange: (value: string) => void;
  options: string[];
}) {
  return (
    <div className="tabs">
      {options.map((label) => (
        <button
          key={label}
          aria-pressed={label === value}
          onClick={() => onChange(label)}
        >
          {label}
        </button>
      ))}
    </div>
  );
}
export function NewSubject() {
  const { open } = useApp();
  return (
    <button className="btn primary" onClick={() => open({ kind: "subject" })}>
      <Plus />
      新增科目
    </button>
  );
}
export function ImportButton({
  subjectId,
  chapterId,
  mode = "notes",
}: {
  subjectId?: string;
  chapterId?: string | null;
  mode?: "notes" | "quiz";
}) {
  const { open } = useApp();
  return (
    <button
      className="btn import"
      onClick={() => open({ kind: "editor", mode, subjectId, chapterId })}
    >
      <svg
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.9"
        strokeLinecap="round"
        strokeLinejoin="round"
      >
        <path d="M4 15v4a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-4M12 15V3m-5 5 5-5 5 5" />
      </svg>
      匯入
      {subjectId || mode === "quiz"
        ? mode === "quiz"
          ? "測驗"
          : "筆記"
        : "資料"}
    </button>
  );
}
export function Counts({ d }: { d: Library }) {
  return (
    <div className="counts">
      {(
        [
          [BookOpen, d.subjects.length, "個科目"],
          [FileText, d.notes.length, "篇筆記"],
          [ListChecks, d.questions.length, "道題目"],
        ] as const
      ).map(([Icon, num, unit]) => (
        <span key={String(unit)}>
          <Icon />
          <b>{num}</b>
          {unit}
        </span>
      ))}
    </div>
  );
}
export function useMenu() {
  const [menu, setMenu] = useState("");
  useEffect(() => {
    const close = () => setMenu("");
    const escape = (e: KeyboardEvent) => {
      if (e.key === "Escape") close();
    };
    document.addEventListener("click", close);
    document.addEventListener("keydown", escape);
    return () => {
      document.removeEventListener("click", close);
      document.removeEventListener("keydown", escape);
    };
  }, []);
  return { menu, setMenu };
}
export const displayDate = (date: string) =>
  new Date(date).toLocaleDateString("zh-TW");
export function ago(time: number) {
  if (!time) return "尚未學習";
  const mins = Math.max(0, Math.floor((Date.now() - time) / 60000));
  return mins < 1
    ? "剛剛"
    : mins < 60
      ? mins + " 分鐘前"
      : mins < 1440
        ? Math.floor(mins / 60) + " 小時前"
        : mins < 43200
          ? Math.floor(mins / 1440) + " 天前"
          : displayDate(new Date(time).toISOString());
}

export function SubjectTabs({
  subjectId,
  section,
}: {
  subjectId: string;
  section: "notes" | "quiz" | "paths";
}) {
  return (
    <div className="subnav">
      {(
        [
          ["notes", "筆記", FileText],
          ["quiz", "測驗", ListChecks],
          ["paths", "學習路徑", Route],
        ] as const
      ).map(([key, title, Icon]) => (
        <a
          key={key}
          className={section === key ? "active" : ""}
          aria-current={section === key ? "page" : undefined}
          href={"#/subject/" + subjectId + "/" + key}
        >
          <Icon />
          {title}
        </a>
      ))}
    </div>
  );
}
