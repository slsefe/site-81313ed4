import type { ReactNode } from "react";

import { normalizeContractText } from "./contract-text";

// The frozen copy writes its inline links in markdown ("[免责声明](/disclaimer/)").
// This renders exactly those; anything else in the string is plain text.
// A relative href renders as-is; an absolute https URL opens in a new tab.
// Every string first passes the contract normalizer: prices render only in
// contract USD ($0/$2.80/$27.80) and the percentile-windows claim matches the
// tool's real, partially-verified state (maker decision, 2026-11-29).
export function Md({ text }: { text: string }) {
  const source = normalizeContractText(text);
  const parts: ReactNode[] = [];
  const pattern = /\[([^\]]{1,120})\]\(([^)\s]{1,300})\)/g;
  let last = 0;
  let match: RegExpExecArray | null;
  let key = 0;
  while ((match = pattern.exec(source)) !== null) {
    if (match.index > last) parts.push(source.slice(last, match.index));
    const [, label, href] = match;
    const external = /^https:\/\//i.test(href);
    parts.push(
      external ? (
        <a key={key++} href={href} target="_blank" rel="noopener noreferrer">
          {label}
        </a>
      ) : (
        <a key={key++} href={href}>
          {label}
        </a>
      ),
    );
    last = match.index + match[0].length;
  }
  if (last < source.length) parts.push(source.slice(last));
  return <>{parts}</>;
}
