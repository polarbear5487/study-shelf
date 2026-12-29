import { lazy, Suspense } from "react";

const Render = lazy(() => import("./RenderMarkdown"));
export default function Markdown({ text }: { text: string }) {
  return (
    <Suspense fallback={<span className="hint">排版中…</span>}>
      <Render text={text} />
    </Suspense>
  );
}
