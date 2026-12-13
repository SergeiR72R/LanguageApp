import { Fragment, type ReactNode } from 'react';

const HEB = /[\u05D0-\u05EA]/g;
const LATIN = /[A-Za-z]/g;
/**
 * A line's direction follows its first letter. Explanations are Russian with Hebrew inserts: a line with any
 * Cyrillic is a Russian sentence and must run left-to-right even when it starts with a Hebrew word
 * ("ט и ת — оба «т»"). A Hebrew line that starts with a Latin letter ("A: …") is turned right-to-left.
 * The fix is an invisible direction mark at the start.
 */
export function bidiFix(line: string): string {
  const heb = (line.match(HEB) ?? []).length;
  if (!heb) return line;
  const first = /[A-Za-z\u0400-\u04FF\u05D0-\u05EA]/.exec(line)?.[0];
  if (!first) return line;
  const firstHeb = /[\u05D0-\u05EA]/.test(first);
  if (/[\u0400-\u04FF]/.test(line)) return firstHeb ? `\u200E${line}` : line;
  if (!firstHeb && heb > (line.match(LATIN) ?? []).length) return `\u200F${line}`;
  return line;
}

/** Tiny markdown subset: paragraphs, "- " lists, **bold**, *italic*, `code`. */
function inline(text: string): ReactNode[] {
  const parts = bidiFix(text).split(/(\*\*[^*]+\*\*|\*[^*]+\*|`[^`]+`)/g);
  return parts.map((p, i) => {
    if (p.startsWith('**') && p.endsWith('**')) return <strong key={i}>{p.slice(2, -2)}</strong>;
    if (p.startsWith('*') && p.endsWith('*') && p.length > 2) return <em key={i}>{p.slice(1, -1)}</em>;
    if (p.startsWith('`') && p.endsWith('`')) return <code key={i}>{p.slice(1, -1)}</code>;
    return <Fragment key={i}>{p}</Fragment>;
  });
}

export function Markdown({ text }: { text: string }) {
  const blocks = text.trim().split(/\n\s*\n/);
  return (
    <div className="md">
      {blocks.map((b, i) => {
        const lines = b.split('\n').filter((l) => l.trim());
        if (lines.every((l) => /^\s*[-•*]\s+/.test(l))) {
          return (
            <ul key={i}>
              {lines.map((l, j) => (
                <li key={j}>{inline(l.replace(/^\s*[-•*]\s+/, ''))}</li>
              ))}
            </ul>
          );
        }
        if (lines.every((l) => /^\s*\d+[.)]\s+/.test(l))) {
          return (
            <ol key={i}>
              {lines.map((l, j) => (
                <li key={j}>{inline(l.replace(/^\s*\d+[.)]\s+/, ''))}</li>
              ))}
            </ol>
          );
        }
        return (
          <p key={i}>
            {lines.map((l, j) => (
              <Fragment key={j}>
                {j > 0 && <br />}
                {/^\s*[-•]\s+/.test(l) ? <>• {inline(l.replace(/^\s*[-•]\s+/, ''))}</> : inline(l)}
              </Fragment>
            ))}
          </p>
        );
      })}
    </div>
  );
}

export function Table({ rows }: { rows: string[][] }) {
  if (!rows.length) return null;
  const [head, ...body] = rows;
  return (
    <div className="table-wrap">
      <table>
        <thead>
          <tr>
            {head.map((h, i) => (
              <th key={i}>{h}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {body.map((r, i) => (
            <tr key={i}>
              {r.map((c, j) => (
                <td key={j}>{inline(c)}</td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
