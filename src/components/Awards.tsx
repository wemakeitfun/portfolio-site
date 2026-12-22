"use client";

import { useState } from "react";
import Link from "next/link";
import type { Award } from "@/lib/about";

/** Highest first; anything not listed sorts after these. */
const LEVELS = [
  "best of show",
  "grand prix",
  "judges' choice",
  "people's voice winner",
  "winner",
  "crème de la crème",
  "best in category",
  "gold",
  "silver",
  "bronze",
  "merit",
  "mobile of the day",
  "honoree",
  "shortlist",
  "finalist",
  "nominee",
];
const rank = (level: string) => {
  const i = LEVELS.indexOf(level.trim().toLowerCase());
  return i === -1 ? LEVELS.length : i;
};

/** Entries with these results aren't awards, so they're listed separately. */
const SERVICE_LEVELS = ["judge", "speaker"];
const isService = (a: Award) => SERVICE_LEVELS.includes(a.level.trim().toLowerCase());

/** How many awards one entry stands for ("9 Gold" is a single entry). */
const countOf = (a: Award) => Math.max(1, parseInt(a.count ?? "", 10) || 1);

/** Rows shown before "Show all". */
const FIRST = 8;
const FIRST_SERVICE = 3;

/** Only links to this site or to https pages are followed. */
const safeLink = (link: string) => (/^(\/(?!\/)|https:\/\/)/.test(link) ? link : null);

const moreClass =
  "mt-8 rounded-full border border-border px-6 py-3 font-mono text-xs uppercase tracking-widest transition-colors hover:border-accent hover:text-accent";

type Group = { key: string; year: string; show: string; items: Award[] };

const newestFirst = (a: { year: string }, b: { year: string }) =>
  (parseInt(b.year, 10) || 0) - (parseInt(a.year, 10) || 0);

/** One group per show per year, newest year first, best result first inside each. */
function group(awards: Award[]): Group[] {
  const map = new Map<string, Group>();
  for (const a of awards) {
    const key = `${a.year}|${a.show}`;
    if (!map.has(key)) map.set(key, { key, year: a.year, show: a.show, items: [] });
    map.get(key)!.items.push(a);
  }
  return [...map.values()]
    .map((g) => ({ ...g, items: [...g.items].sort((a, b) => rank(a.level) - rank(b.level)) }))
    .sort(newestFirst);
}

/** "2 Gold · 12 Silver", or "Silver — Mojo Energy Pouches" when there's only one. */
function summary(items: Award[]) {
  if (items.length === 1 && countOf(items[0]) === 1) {
    return [items[0].level, items[0].work].filter(Boolean).join(" — ");
  }
  const counts = new Map<string, number>();
  for (const a of items) counts.set(a.level, (counts.get(a.level) ?? 0) + countOf(a));
  return [...counts].map(([level, n]) => `${n} ${level}`).join(" · ");
}

/** Entries that only record how many were won have nothing to expand. */
const hasDetail = (items: Award[]) => items.some((a) => a.work || a.category);

function Row({ g }: { g: Group }) {
  const detail = hasDetail(g.items);
  const head = (
    <>
      <span className="w-12 shrink-0 font-mono text-xs text-fg-muted md:w-20">{g.year}</span>
      <span className="flex flex-1 flex-col gap-1 md:flex-row md:items-baseline md:justify-between md:gap-8">
        <span className="font-display text-2xl tracking-wide md:text-3xl">{g.show}</span>
        <span className="font-mono text-xs uppercase tracking-widest text-fg-muted md:text-right">
          {summary(g.items)}
        </span>
      </span>
      <span aria-hidden className="w-4 shrink-0 text-right font-mono text-fg-muted">
        {detail && (
          <>
            <span className="group-open:hidden">+</span>
            <span className="hidden group-open:inline">−</span>
          </>
        )}
      </span>
    </>
  );
  const headClass = "flex items-baseline gap-4 py-5 md:gap-8";

  if (!detail) return <div className={`border-t border-border ${headClass}`}>{head}</div>;

  return (
    <details className="group border-t border-border">
      <summary
        className={`${headClass} cursor-pointer list-none transition-colors hover:text-accent [&::-webkit-details-marker]:hidden`}
      >
        {head}
      </summary>
      <ul className="space-y-3 pb-6 pl-16 md:pl-28">
        {g.items.map((a, i) => {
          const link = safeLink(a.link);
          const n = countOf(a);
          return (
            <li key={i} className="grid gap-x-8 gap-y-1 md:grid-cols-[11rem_1fr]">
              <span className="font-mono text-xs uppercase tracking-widest text-accent">
                {n > 1 ? `${n} × ${a.level}` : a.level}
              </span>
              <span>
                {link ? (
                  <Link href={link} className="underline decoration-border underline-offset-4 hover:text-accent">
                    {a.work}
                  </Link>
                ) : (
                  a.work
                )}
                {a.category && <span className="block text-sm text-fg-muted">{a.category}</span>}
              </span>
            </li>
          );
        })}
      </ul>
    </details>
  );
}

export default function Awards({ awards }: { awards: Award[] }) {
  const [all, setAll] = useState(false);
  const [allService, setAllService] = useState(false);
  const groups = group(awards.filter((a) => !isService(a)));
  const service = awards.filter(isService).sort(newestFirst);

  return (
    <>
      {/* Every row is in the page (so search engines see it); extras are only hidden. */}
      <div className="border-b border-border">
        {groups.map((g, i) => (
          <div key={g.key} hidden={!all && i >= FIRST}>
            <Row g={g} />
          </div>
        ))}
      </div>

      {groups.length > FIRST && (
        <button
          type="button"
          onClick={() => setAll((v) => !v)}
          aria-expanded={all}
          className={moreClass}
        >
          {all ? "Show fewer" : `Show all ${groups.length - FIRST} more`}
        </button>
      )}

      {service.length > 0 && (
        <div className="mt-16">
          <h3 className="font-mono text-xs uppercase tracking-widest text-fg-muted">Judging &amp; speaking</h3>
          <ul className="mt-6 border-b border-border">
            {service.map((a, i) => (
              <li key={i} hidden={!allService && i >= FIRST_SERVICE} className="border-t border-border">
                <div className="flex items-baseline gap-4 py-3 md:gap-8">
                  <span className="w-12 shrink-0 font-mono text-xs text-fg-muted md:w-20">{a.year}</span>
                  <span className="flex-1">
                    {a.show}
                    {a.work && <span className="block text-sm text-fg-muted">{a.work}</span>}
                  </span>
                  <span className="shrink-0 font-mono text-xs uppercase tracking-widest text-fg-muted">
                    {a.level}
                  </span>
                </div>
              </li>
            ))}
          </ul>
          {service.length > FIRST_SERVICE && (
            <button type="button" onClick={() => setAllService((v) => !v)} aria-expanded={allService} className={moreClass}>
              {allService ? "Show fewer" : `Show all ${service.length - FIRST_SERVICE} more`}
            </button>
          )}
        </div>
      )}
    </>
  );
}
