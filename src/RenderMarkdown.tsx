import ReactMarkdown, { defaultUrlTransform } from "react-markdown";
import remarkMath from "remark-math";
import remarkGfm from "remark-gfm";
import rehypeKatex from "rehype-katex";
import "katex/dist/katex.min.css";

export function prepare(s: string) {
  // Convert ChatGPT's math delimiters without changing code examples.
  return s.replace(
    /```[\s\S]*?```|~~~[\s\S]*?~~~|`[^`\n]*`|\\\[([\s\S]*?)\\\]|\\\((.*?)\\\)/g,
    (match, block, inline) =>
      block !== undefined
        ? "\n\n$$\n" + block.trim() + "\n$$\n\n"
        : inline !== undefined
          ? "$" + inline.trim() + "$"
          : match,
  );
}
export default function Markdown({ text }: { text: string }) {
  return (
    <article className="markdown">
      <ReactMarkdown
        remarkPlugins={[remarkGfm, remarkMath]}
        rehypePlugins={[
          [rehypeKatex, { trust: false, throwOnError: false, maxSize: 20 }],
        ]}
        urlTransform={(url, key) =>
          key === "src" &&
          /^data:image\/(png|jpe?g|webp|gif|avif);base64,/i.test(url)
            ? url
            : defaultUrlTransform(url)
        }
        components={{
          a: ({ node: _, ...props }) => (
            <a {...props} target="_blank" rel="noopener noreferrer" />
          ),
          img: ({ node: _, ...props }) => (
            <img
              {...props}
              alt={props.alt || "筆記圖片"}
              loading="lazy"
              referrerPolicy="no-referrer"
            />
          ),
        }}
      >
        {prepare(text)}
      </ReactMarkdown>
    </article>
  );
}
