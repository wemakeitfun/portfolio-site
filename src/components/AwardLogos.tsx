import Image from "next/image";

/**
 * Award shows, in one row. Each file is white on transparent, and its pixel size
 * was chosen so the marks carry similar visual weight; flex-grow by width keeps that
 * balance at any screen size. Below desktop width they wrap so small type stays readable.
 */
const LOGOS = [
  { file: "cannes-lions", name: "Cannes Lions", w: 283, h: 127 },
  { file: "one-show", name: "The One Show", w: 220, h: 164 },
  { file: "webby-awards", name: "Webby Awards", w: 252, h: 143 },
  { file: "clio", name: "Clio Awards", w: 290, h: 125 },
  { file: "effie", name: "Effie Awards", w: 320, h: 113 },
  { file: "radio-mercury", name: "Radio Mercury Awards", w: 254, h: 142 },
  { file: "aicp", name: "AICP", w: 360, h: 100 },
  { file: "american-advertising-awards", name: "American Advertising Awards", w: 239, h: 151 },
  { file: "epica", name: "Epica Awards", w: 173, h: 208 },
  { file: "cresta", name: "Cresta Awards", w: 271, h: 133 },
  { file: "gerety", name: "Gerety Awards", w: 295, h: 122 },
  { file: "creativepool", name: "Creativepool", w: 380, h: 86 },
  { file: "fwa", name: "FWA", w: 380, h: 88 },
];

export default function AwardLogos() {
  return (
    <ul
      aria-label="Award shows"
      className="mx-auto mb-14 flex max-w-[1400px] flex-wrap items-center justify-center gap-x-8 gap-y-6 lg:flex-nowrap"
    >
      {LOGOS.map((l) => (
        <li
          key={l.file}
          // Smaller screens: a fixed share of natural size. Desktop: split the row in proportion to width.
          style={{ "--w": `${Math.round(l.w / 3.4)}px`, "--g": l.w } as React.CSSProperties}
          className="w-(--w) opacity-70 transition-opacity hover:opacity-100 lg:w-0 lg:min-w-0 lg:[flex-grow:var(--g)]"
        >
          <Image src={`/awards/${l.file}.png`} alt={l.name} width={l.w} height={l.h} unoptimized className="h-auto w-full" />
        </li>
      ))}
    </ul>
  );
}
