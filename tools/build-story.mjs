#!/usr/bin/env node
/**
 * A stacked two-language story card — one line of Spanish over one line of
 * Italian, for a standalone post rather than a bank entry.
 *
 * The carousel stacks nothing: its two languages sit either side of a vertical
 * seam. Stacked, that seam has nowhere to run, so it becomes a short vertical
 * accent BETWEEN the blocks instead of beside them. The signature is kept —
 * the two languages still meet at a rule — but the rule turns ninety degrees.
 *
 *   node tools/build-story.mjs --es "..." --it "..." --out luz
 *   node tools/build-story.mjs --es "..." --it "..." --size square
 *
 * --size story (default, 1080x1920) | square (1080x1080)
 */
import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { join, resolve } from "node:path";
import { Resvg } from "@resvg/resvg-js";

const argv = process.argv;
const arg = (n, d) => { const i = argv.indexOf(n); return i >= 0 ? argv[i+1] : d; };

const ROOT    = resolve(process.env.BANK_ROOT ?? ".");
const FONTS   = resolve(arg("--fonts", "/tmp/cardfonts"));
const BRAND   = JSON.parse(readFileSync(join(ROOT, "brand.json"), "utf8"));
const METRICS = JSON.parse(readFileSync(join(ROOT, "tools", "font-metrics.json"), "utf8"));
const C = BRAND.color;
const fontFiles = ["Newsreader.ttf","NewsreaderItalic.ttf","PlexMono.ttf","PlexSans.ttf"]
  .map(f => join(FONTS, f));

const ES   = arg("--es", "");
const IT   = arg("--it", "");
const SIZE = arg("--size", "story");
const OUT  = arg("--out", "story");
if (!ES || !IT) { console.error("Need --es and --it."); process.exit(1); }

const esc    = s => String(s).replace(/&/g,"&amp;").replace(/</g,"&lt;").replace(/>/g,"&gt;").replace(/"/g,"&quot;");
const spaced = s => s.replace(/ /g, "  ");   // widen word gaps under letter-spacing

const tw   = (s,f,z) => { const m = METRICS[f] ?? METRICS.Newsreader; let w=0;
                          for (const c of String(s)) w += (m[c] ?? m.n ?? 50); return w*z/100; };
const wrap = (s,f,z,mx) => { const L=[]; let c="";
  for (const w of String(s).split(" ")) { const t = c ? c+" "+w : w;
    if (tw(t,f,z) > mx && c) { L.push(c); c = w; } else c = t; }
  if (c) L.push(c); return L; };

/* ---------------------------------------------------------------- geometry */
const STORY = SIZE === "story";
const W = 1080;
const H = STORY ? 1920 : 1080;
const MID = W/2;
const FRAME = STORY ? 48 : 40;
const TEXTW = W - 2*(FRAME + 72);          // the measure the lines wrap to

/* Instagram covers roughly the top and bottom 250px of a story with its own
 * chrome — the profile row above, the reply bar below. The frame may run to
 * the edges, since losing part of a rule costs nothing, but the masthead and
 * the handle are type: they sit inside that safe zone or they get clipped. */
const SAFE     = STORY ? 250 : 0;
const MAST_Z   = STORY ? 26 : 24;
const FOOT_Z   = STORY ? 25 : 23;
const MAST_Y   = SAFE + (STORY ? 64 : FRAME + 92);
const FOOT_Y   = H - SAFE - (STORY ? 52 : FRAME + 70);
/* The air above the stack and the air below it have to be measured the same
 * way or they only look equal in the arithmetic. The masthead is caps, so its
 * baseline IS its ink bottom; the handle's caps stand above its baseline, so
 * its cap height comes off before the same padding is applied. */
const PAD_BAND = STORY ? 150 : 115;
const BAND_TOP = MAST_Y + PAD_BAND;
const BAND_BOT = FOOT_Y - FOOT_Z*0.72 - PAD_BAND;

/* Label baseline -> first line baseline. Scales with the type: a fixed gap
 * that suits two-line text leaves big single-line type crowding its label. */
const LABEL_GAP_FOR = z => Math.max(STORY ? 86 : 70, Math.round(z*0.72) + (STORY ? 38 : 30));
const SEAM_GAP  = STORY ? 72 : 52;   // block -> seam, and seam -> block
const SEAM_LEN  = STORY ? 96 : 68;
const LABEL_Z   = STORY ? 27 : 24;
const LINE_R    = 1.26;              // line height as a multiple of font size
const DESC      = 0.22;              // serif descender, as a multiple of font size
const LABEL_CAP = LABEL_Z * 0.72;    // cap height of the mono label above its baseline

/* A "|" in the input forces a line break there. Auto-wrap breaks on width
 * alone, which on a sentence this shape orphans the conjunction — "...de la
 * esperanza y" / "de la fe". Sense breaks are the whole reason the cadence
 * reads, and no width rule can find them, so the caller supplies them. */
const split = (s, z) => s.includes("|")
  ? s.split("|").map(p => p.trim()).filter(Boolean)
  : wrap(s, "Newsreader", z, TEXTW);

/* Both languages are set at ONE size — the size the longer of the two can
 * hold. Sizing each block independently would make the shorter line bigger
 * and read as emphasis the text does not carry. */
function layout() {
  for (let z = STORY ? 96 : 72; z >= 30; z -= 1) {
    const le = split(ES, z);
    const li = split(IT, z);
    if (Math.max(...[...le, ...li].map(l => tw(l, "Newsreader", z))) > TEXTW) continue;
    const lh = Math.round(z * LINE_R);
    /* Only charge a descender to a block whose LAST line actually has one.
     * "y de la fe" drops below the baseline and "e della fede" does not, so a
     * flat allowance overstates the Italian block and pushes the whole stack
     * off centre. */
    const desc = l => /[gjpqy\u00a1\u00bf,;]/.test(l[l.length-1]) ? z*DESC : 0;   // ¡ and ¿ drop below the line too
    const LABEL_GAP = LABEL_GAP_FOR(z);
    const hE = LABEL_GAP + (le.length-1)*lh + desc(le);
    const hI = LABEL_GAP + (li.length-1)*lh + desc(li);
    /* Gaps are measured between INK, not between baselines. A label's caps
     * stand LABEL_CAP above its own baseline, so a gap placed against the
     * baseline renders that much tighter than one placed against a descender
     * — which is what made the seam sit closer to the Italian than to the
     * Spanish. Counting the cap on both labels keeps the two gaps equal. */
    const total = LABEL_CAP + hE + SEAM_GAP + SEAM_LEN + SEAM_GAP + LABEL_CAP + hI;
    if (total <= BAND_BOT - BAND_TOP) return { z, lh, le, li, hE, hI, total, LABEL_GAP };
  }
  throw new Error("could not fit the text");
}
const { z, lh, le, li, hE, hI, total, LABEL_GAP } = layout();

/* Centre the whole stack in the band rather than hanging it from the top, so
 * the air above and below the pair matches. */
let y = BAND_TOP + (BAND_BOT - BAND_TOP - total)/2 + LABEL_CAP;

const block = (label, lines, color) => {
  let o = `<text x="${MID}" y="${y}" text-anchor="middle" font-family="IBM Plex Mono" `
        + `font-size="${LABEL_Z}" letter-spacing="5" fill="${color}">${esc(spaced(label))}</text>`;
  let ty = y + LABEL_GAP;
  o += lines.map((l,i) =>
      `<text x="${MID}" y="${ty + i*lh}" text-anchor="middle" font-family="Newsreader" `
    + `font-size="${z}" fill="${color}">${esc(l)}</text>`).join("");
  return o;
};

let body = block("ESPAÑOL", le, C.es);
y += hE + SEAM_GAP;
const seamTop = y;
body += `<line x1="${MID}" y1="${seamTop}" x2="${MID}" y2="${seamTop + SEAM_LEN}" `
      + `stroke="${C.rule}" stroke-width="2"/>`;
y += SEAM_LEN + SEAM_GAP + LABEL_CAP;
body += block("ITALIANO", li, C.it);

const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}">
  <rect width="${W}" height="${H}" fill="${C.paper}"/>
  <rect x="${FRAME}" y="${FRAME}" width="${W-2*FRAME}" height="${H-2*FRAME}"
        fill="${C.card}" stroke="${C.rule}" stroke-width="2"/>
  <text x="${MID}" y="${MAST_Y}" text-anchor="middle" font-family="IBM Plex Mono"
        font-size="${MAST_Z}" letter-spacing="6" fill="${C.ink3}">${esc(spaced(BRAND.name.toUpperCase()))}</text>
  ${body}
  <text x="${MID}" y="${FOOT_Y}" text-anchor="middle" font-family="IBM Plex Mono"
        font-size="${FOOT_Z}" letter-spacing="4" fill="${C.ink3}">${esc(spaced("@"+BRAND.social.handles.instagram))}</text>
</svg>`;

mkdirSync(join(ROOT, "landing", "social"), { recursive: true });
const path = join(ROOT, "landing", "social", `${OUT}.png`);
writeFileSync(path, new Resvg(svg, {
  fitTo: { mode: "width", value: W },
  font: { fontFiles, loadSystemFonts: false, defaultFontFamily: "Newsreader" }
}).render().asPng());
console.log(`${path}  ${W}x${H}  type ${z}px, ES ${le.length} line(s), IT ${li.length} line(s)`);
