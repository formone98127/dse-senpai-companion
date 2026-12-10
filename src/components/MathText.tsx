import { useMemo } from 'react';

function escapeHtml(s: string): string {
  return s
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

/** 渲染中文語文專用輕量標記：**粗體**、==加點字==（還原 DSE 卷一「句中加點字」）、~~刪除線~~（語病修改用） */
export function renderMixed(input: string): string {
  const parts: string[] = [];
  const regex = /\*\*([^*]+)\*\*|==([^=]+)==|~~([^~]+)~~/g;
  let last = 0;
  let m: RegExpExecArray | null;
  while ((m = regex.exec(input)) !== null) {
    parts.push(escapeHtml(input.slice(last, m.index)));
    if (m[1] !== undefined) {
      parts.push(`<strong>${escapeHtml(m[1])}</strong>`);
    } else if (m[2] !== undefined) {
      parts.push(`<mark class="chi-dot-emphasis">${escapeHtml(m[2])}</mark>`);
    } else if (m[3] !== undefined) {
      parts.push(`<del class="chi-strike">${escapeHtml(m[3])}</del>`);
    }
    last = regex.lastIndex;
  }
  parts.push(escapeHtml(input.slice(last)));
  return parts.join('');
}

export default function MathText({ text, className }: { text: string; className?: string }) {
  const html = useMemo(() => renderMixed(text), [text]);
  return <span className={className} dangerouslySetInnerHTML={{ __html: html }} />;
}
