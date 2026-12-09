/**
 * A deliberately tiny markdown renderer for assistant answers: paragraphs, "- " lists,
 * **bold** and [links](…). It builds React elements (never innerHTML), and only follows
 * links to our own pages ("/…") or https:// addresses, so an answer can never inject code.
 */
import type { ReactNode } from "react";
import { Link } from "react-router-dom";

const INLINE = /\*\*(.+?)\*\*|\[([^\]]+)\]\(([^)\s]+)\)/g;

/** Safe link target, or null (javascript:, data:, http: … are dropped). */
export function safeHref(href: string): string | null {
  if (href.startsWith("/") && !href.startsWith("//")) return href;
  return /^https:\/\/[^\s]+$/.test(href) ? href : null;
}

function inline(text: string, keyPrefix: string): ReactNode[] {
  const out: ReactNode[] = [];
  let last = 0;
  let index = 0;
  for (const match of text.matchAll(INLINE)) {
    if (match.index > last) out.push(text.slice(last, match.index));
    const key = `${keyPrefix}-${index++}`;
    if (match[1] !== undefined) {
      out.push(<strong key={key}>{match[1]}</strong>);
    } else {
      const href = safeHref(match[3] ?? "");
      if (!href) out.push(match[2]);
      else if (href.startsWith("/")) out.push(<Link key={key} to={href} className="font-semibold text-brand underline underline-offset-4">{match[2]}</Link>);
      else out.push(<a key={key} href={href} target="_blank" rel="noopener noreferrer" className="font-semibold text-brand underline underline-offset-4">{match[2]}</a>);
    }
    last = match.index + match[0].length;
  }
  if (last < text.length) out.push(text.slice(last));
  return out;
}

/** Render a short markdown answer. */
export function Markdown({ text }: { text: string }) {
  const blocks = text.trim().split(/\n\s*\n/);
  return (
    <>
      {blocks.map((block, b) => {
        const lines = block.split("\n").map((l) => l.trim()).filter(Boolean);
        if (lines.length > 0 && lines.every((l) => /^[-•*]\s+/.test(l))) {
          return (
            <ul key={b} className="my-1 list-disc ps-5">
              {lines.map((l, i) => <li key={i}>{inline(l.replace(/^[-•*]\s+/, ""), `${b}-${i}`)}</li>)}
            </ul>
          );
        }
        return <p key={b} className="my-1 first:mt-0 last:mb-0">{inline(lines.join(" "), `${b}`)}</p>;
      })}
    </>
  );
}
