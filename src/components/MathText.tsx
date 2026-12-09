import { useMemo } from 'react';
import katex from 'katex';

function escapeHtml(s: string): string {
  return s
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

/** 渲染混合文字：$$...$$ 區塊公式、$...$ 行內公式、**粗體**，其餘原样輸出 */
export function renderMixed(input: string): string {
  const parts: string[] = [];
  const regex = /\$\$([\s\S]+?)\$\$|\$([^$\n]+?)\$|\*\*([^*]+)\*\*/g;
  let last = 0;
  let m: RegExpExecArray | null;
  while ((m = regex.exec(input)) !== null) {
    parts.push(escapeHtml(input.slice(last, m.index)));
    if (m[1] !== undefined) {
      parts.push(katex.renderToString(m[1], { displayMode: true, throwOnError: false }));
    } else if (m[2] !== undefined) {
      parts.push(katex.renderToString(m[2], { throwOnError: false }));
    } else if (m[3] !== undefined) {
      parts.push(`<strong>${escapeHtml(m[3])}</strong>`);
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
