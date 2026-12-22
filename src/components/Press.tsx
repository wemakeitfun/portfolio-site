"use client";

import { useState } from "react";
import type { PressItem } from "@/lib/about";
import ArrowUpRightIcon from "@/components/ArrowUpRightIcon";

/** The first few saved in the admin are the picks shown before "Show all". */
const FIRST = 8;

/** Coverage lives on other sites, so only https links are followed. */
const safeLink = (link: string) => (/^https:\/\//.test(link.trim()) ? link.trim() : null);

function Row({ item }: { item: PressItem }) {
  const link = safeLink(item.link);
  const body = (
    <>
      <span className="w-12 shrink-0 font-mono text-xs text-fg-muted md:w-20">{item.year}</span>
      <span className="flex min-w-0 flex-1 flex-col gap-1 md:grid md:grid-cols-[minmax(0,2fr)_minmax(0,3fr)_7rem] md:items-baseline md:gap-8">
        <span className="font-display text-2xl tracking-wide md:text-3xl">{item.outlet}</span>
        <span className="text-fg-muted">{item.title}</span>
        <span className="font-mono text-xs uppercase tracking-widest text-fg-muted md:text-right">
          {item.kind}
        </span>
      </span>
      <span aria-hidden className="w-4 shrink-0">
        {link && (
          <ArrowUpRightIcon className="h-4 w-4 text-fg-muted transition-[transform,color] duration-300 group-hover:-translate-y-0.5 group-hover:translate-x-0.5 group-hover:text-accent" />
        )}
      </span>
    </>
  );
  const rowClass = "flex items-baseline gap-4 border-t border-border py-5 md:gap-8";

  if (!link) return <div className={rowClass}>{body}</div>;

  return (
    <a
      href={link}
      target="_blank"
      rel="noopener noreferrer"
      className={`group ${rowClass} transition-colors hover:text-accent`}
    >
      {body}
      <span className="sr-only">(opens in a new tab)</span>
    </a>
  );
}

/** Interviews, podcasts, and articles, newest first; admin order only decides which are picks. */
export default function Press({ items }: { items: PressItem[] }) {
  const [all, setAll] = useState(false);
  const rows = items
    .map((item, i) => ({ item, pick: i < FIRST }))
    .sort((a, b) => (parseInt(b.item.year, 10) || 0) - (parseInt(a.item.year, 10) || 0));

  return (
    <>
      {/* Every row is in the page (so search engines see it); extras are only hidden. */}
      <ul className="border-b border-border">
        {rows.map(({ item, pick }, i) => (
          <li key={i} hidden={!all && !pick}>
            <Row item={item} />
          </li>
        ))}
      </ul>

      {items.length > FIRST && (
        <button
          type="button"
          onClick={() => setAll((v) => !v)}
          aria-expanded={all}
          className="mt-8 rounded-full border border-border px-6 py-3 font-mono text-xs uppercase tracking-widest transition-colors hover:border-accent hover:text-accent"
        >
          {all ? "Show fewer" : `Show all ${items.length - FIRST} more`}
        </button>
      )}
    </>
  );
}
