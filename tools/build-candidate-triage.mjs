#!/usr/bin/env node
/**
 * Build a candidate-triage list for the native reviewers.
 *
 *   node tools/build-candidate-triage.mjs
 *
 * NOT a review list, and the difference matters. The reviewer worklists carry
 * bank entries: both halves sourced, a bridge, authored examples, register and
 * region tags — everything the four gates sign. A candidate is a row in
 * CANDIDATES.md: an expression, a sketched partner, and my assessment. There
 * is no object to approve, so nothing returned here can raise the approved
 * count, and the file says so to the reviewer in those words.
 *
 * What it buys is drafting speed and safety. A sketched partner is my guess
 * until a native says otherwise, and 0320 is what that costs when it is wrong:
 * the candidate row gave the Spanish as 'descubrir el polvorín', which does
 * not verify, and the error was only caught mid-draft. Asking first turns that
 * from rework into a one-line answer.
 *
 * Reads the "Ready — Stage 1 drafting can start now" section and drops rows
 * already drafted, which are marked in place.
 */

import { readFileSync, writeFileSync, mkdirSync, readdirSync } from "node:fs";
import { join, resolve } from "node:path";

const ROOT = resolve(process.env.BANK_ROOT ?? ".");
const txt = readFileSync(join(ROOT, "CANDIDATES.md"), "utf8");

// Literal readings and meanings, written by hand in candidate-glosses.json.
// A candidate row has no lit/meaning/example — those are authored at drafting
// time — so a bare word pair told a reviewer nothing about what concept was
// being asked about, and they could not supply the real expression for it.
// Only 14% of the Note column held a usable gloss, so these are written out
// rather than extracted. They are my claim, not verified: that is the point,
// because a reviewer can only correct a meaning they can see.
let GLOSS = {};
try {
  GLOSS = JSON.parse(readFileSync(join(ROOT, "candidate-glosses.json"), "utf8"));
} catch {
  console.error("  WARN candidate-glosses.json missing — rows will have no meaning line");
}

// Both staged sections, not just "Ready". The "Needs research — still Stage 0"
// heading describes where those rows sit in the pipeline, not what blocks
// them: 76 of its 77 already carry both halves, and its notes are
// assessments ("word-order mirror! strong") rather than open problems.22 of
// them are waiting on nothing but a choice between two sketched partners,
// which is a one-word answer from a native. Reading the heading instead of
// the rows is what kept them out of the first build of this list.
const SECTIONS = [
  /^## (Ready — Stage 1 drafting can start now[^\n]*)$/m,
  /^## (Needs research — still Stage 0[^\n]*)$/m,
];
let body = "";
for (const rx of SECTIONS) {
  const head = rx.exec(txt);
  if (!head) continue;
  const after = txt.slice(head.index + head[0].length);
  const end = /^## /m.exec(after);
  body += after.slice(0, end ? end.index : undefined) + "\n";
}
if (!body.trim()) {
  console.error("Neither staged section found in CANDIDATES.md.");
  process.exit(1);
}

const rows = [];
for (const line of body.split("\n")) {
  if (!line.startsWith("|")) continue;
  const c = line.trim().replace(/^\||\|$/g, "").split("|").map((x) => x.trim());
  if (!c.length || /^[-: ]*$/.test(c.join("")) || c[0] === "#") continue;
  rows.push({ n: c[0], a: c[1] ?? "", b: c[2] ?? "", src: c[3] ?? "", note: c[4] ?? "" });
}
// Two filters, because one is not enough. The DRAFTED marker is written into
// CANDIDATES.md by hand and goes stale the moment a drafting round finishes
// without the file being updated — after 2026-11-24 it had missed five rows
// that were already entries. So also match every row against the bank's own
// expression texts, which cannot drift.
const norm = (s) =>
  s.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "")
   .replace(/[^a-z ]/g, " ").replace(/\s+/g, " ").trim();
const BANKED = new Map();
for (const f of readdirSync(join(ROOT, "bank")).filter((x) => /^\d+\.json$/.test(x))) {
  const e = JSON.parse(readFileSync(join(ROOT, "bank", f), "utf8"));
  for (const t of [e.es.text, e.it.text]) BANKED.set(norm(t), `${e.id} (${e.review.status})`);
}
const banked = (r) =>
  [r.a, r.b].flatMap((x) => x.split(/\s*\/\s*/)).map(norm)
    .filter((k) => k.length >= 6).map((k) => BANKED.get(k)).find(Boolean);

// Rows whose Spanish is marked Peninsular. The product carries both varieties
// (decided 2026-11-27), so these are valid — but the Spanish list goes to the
// MX reviewer, who would correctly report that Mexico does not say them. Left
// unmarked that reads as a rejection; marked, it routes to native-es-02, who
// is in reviewers.json with full rights and has never been used.
// Rows retired on sensitivity grounds (decided 2026-11-27): expressions whose
// imagery targets a group — disability or illness, women, class, or a
// neighbouring town. Filtered here rather than deleted from CANDIDATES.md so
// the reasoning stays on the record and the rows cannot quietly return.
//
// Mild vulgarity is NOT in scope and deliberately still ships: a euphemism
// standing in for a coarse word (rompere le scatole, vete a hacer puñetas,
// non capirci un tubo) targets nobody, and naming that mechanism is the
// euphemism decision taken the same day.
const SENSITIVE =
  /\benano\b|\bnaco\b|mandil[óo]n|botte piena|vestir santos|zitella|moglie e il melone|gallina vecchia|sclerare|\bPisa\b|gelsi/i;

const already = [];
const dropped = [];
const todo = rows.filter((r) => {
  if (/DRAFTED/.test(r.b + r.note)) return false;
  if (SENSITIVE.test(`${r.a} ${r.b} ${r.note}`)) { dropped.push(r.a); return false; }
  const hit = banked(r);
  if (hit) { already.push(`${r.a} → ${hit}`); return false; }
  return true;
});

// Which half is Spanish and which Italian. The columns are not consistently
// ordered — the source decides, and the source column usually says. Where it
// does not, fall back to orthography that only one language has. Anything
// still unresolved is shown unlabelled rather than guessed, because a wrong
// label sends the question to the wrong person.
// Which half is Spanish and which Italian. The columns are not consistently
// ordered, so the Source column decides wherever it says; only where it is
// silent does orthography break the tie. Measured against the 122 rows the
// source column already settles, the scorer agrees 96% of the time — good
// enough as a fallback, not good enough to override a stated source. Seven
// rows resolve to neither and are shown with both halves rather than guessed
// into the wrong reviewer's file.
function langScore(t) {
  let s = 0;
  if (/[ñ¿¡]/.test(t)) s += 3;
  if (/[áíóú]/.test(t)) s += 3;                     // Spanish-only accents
  if (/[àèìòù]/.test(t)) s -= 3;                    // Italian-only accents
  if (/gli|gn|sci|cch|ggi|zz/.test(t)) s -= 2;
  if (/\b(el|los|las|del|al|por|para|con|que|se|lo|le|su)\b/i.test(t)) s += 1;
  if (/\b(il|lo|la|i|gli|le|uno|della|dei|nel|che|si|ci|ne|chi)\b/i.test(t)) s -= 1;
  if (/\b(ser|estar|tener|hacer|dar|poner|quedar|echar|salir|meter)\w*/i.test(t)) s += 2;
  if (/\b(essere|avere|fare|stare|prendere|mettere|andare|venire|uscire)\w*/i.test(t)) s -= 2;
  if (/(ción|dad|ado|ido|illo|ito)\b/.test(t)) s += 1;
  if (/(zione|tà|uto|ata|etto|ino|accia)\b/.test(t)) s -= 1;
  if (/\bqu[eéi]/.test(t)) s += 1;
  return s;
}
function split(r) {
  const s = r.src.toLowerCase();
  if (/^es\b|spanish|idioms book/.test(s)) return { es: r.a, it: r.b };
  if (/^it\b|italian|europass/.test(s)) return { it: r.a, es: r.b };
  const d = langScore(r.a) - langScore(r.b);
  if (d > 0) return { es: r.a, it: r.b };
  if (d < 0) return { it: r.a, es: r.b };
  return { es: null, it: null, a: r.a, b: r.b };
}

const PENINSULAR = /peninsular|spain-only|castilian|\bES-ES\b|\(ES\)/i;

const clean = (s) =>
  s
    .replace(/⚑/g, "")
    .replace(/\*\*(.+?)\*\*/g, "$1")
    .replace(/\*(.+?)\*/g, "$1")
    .replace(/`/g, "")
    // Parenthetical shorthand I wrote for myself — "(tentative, weak source)",
    // "(unverified)", "(check)". It is a note about my confidence, not part of
    // the expression, and printing it next to the words makes the reviewer
    // think it is.
    .replace(/\s*\((?:[^)]*\b(?:tentative|weak|unverified|unconfirmed|sketch|guess|check|my own|not sure)\b[^)]*)\)/gi, "")
    .trim();

let unresolved = 0;
function fileFor(lang) {
  const other = lang === "es" ? "it" : "es";
  const L = lang === "es" ? "Spanish" : "Italian";
  const O = lang === "es" ? "Italian" : "Spanish";

  const items = todo.map((r, i) => {
    const s = split(r);
    const mine = s[lang];
    const theirs = s[other];
    if (!mine) unresolved++;
    const head = mine
      ? `### ${i + 1}. ${clean(mine)}`
      : `### ${i + 1}. ${clean(r.a)}  /  ${clean(r.b)}`;
    // The per-row ask is in the header; repeating it 59 times is noise. Use
    // the same field/checklist shapes the PDF renderer already knows.
    // Where my sketch offers two partners, a yes/no box cannot answer it —
    // the question is which one. Ask that instead.
    const alts = (theirs ?? "").split(/\s*\/\s*/).map(clean).filter((x) => x && x !== "—");
    const pen = lang === "es" && PENINSULAR.test(`${r.a} ${r.b} ${r.src} ${r.note}`);
    // Both files ask the same two things, because a Spanish native cannot
    // judge the Italian half and vice versa. Asking them to confirm the
    // PAIRING asks for something they do not have. Asking what the expression
    // means in their own words gives the pairing check back to me, where it
    // belongs, and is the one thing only they can supply.
    //
    // The sketched counterpart is shown for context, clearly marked as mine,
    // so they can flag an obvious mismatch without being asked to rule on it.
    // Same shape as a bank entry so a reviewer reads one format, not two:
    // the expression, what it literally says, what it is meant to mean, then
    // the boxes. The counterpart is shown as context and marked as mine.
    const g = GLOSS[r.a] ?? {};
    const mineIsA = mine === r.a;
    const litMine = mineIsA ? g.lit_a : g.lit_b;
    const litTheirs = mineIsA ? g.lit_b : g.lit_a;
    // `theirs` is null on the handful of rows whose language split could not
    // be called, and clean() takes a string.
    const sketch = alts.length > 1 ? alts.join("  /  ") : clean(theirs ?? "");

    const body = mine
      ? [
          ``,
          ...(litMine ? [`- **lit.** "${litMine}"`] : []),
          ...(g.meaning ? [`- **meaning:** ${g.meaning}`] : []),
          `- **my sketch of the ${O}:** ${sketch || "— nothing yet"}${
            litTheirs ? ` — *"${litTheirs}"*` : ""
          } · *context only, not yours to judge*`,
          ``,
          `> [ ] the ${L} is real and natural, and the meaning above is right`,
          `> [ ] not something we say   [ ] not used here, may be fine elsewhere`,
          `>`,
          `> if the meaning is wrong, or a different ${L} expression says it better: ____`,
        ]
      : [
          ``,
          ...(g.meaning ? [`- **meaning:** ${g.meaning}`] : []),
          `- **note:** I could not tell which half is ${L} — answer for whichever one is.`,
          ``,
          `> [ ] real and natural, meaning right   [ ] not something we say`,
          `>`,
          `> if the meaning is wrong, or a better expression says it: ____`,
        ];
    const flag = pen
      ? `\n\n- ⚑ **REGION:** logged as Peninsular. If this is simply not said in Mexico, tick "not used here" rather than "wrong" — we carry both varieties and it will go to the Spain reviewer.`
      : "";
    return head + body.join("\n") + flag;
  });

  return `# ${L} — candidate pairings, not entries

**${todo.length} rows. These are NOT cards and nothing here can be approved.**
They are expressions I am about to turn into entries, and I would rather find
out now than after the work. Separate from the review packet — that one has the
finished entries.

### What I am asking

Each row gives you an expression in ${L}, what it literally says, and the
meaning I believe it carries. Two things back:

1. **Is the ${L} expression real and natural, and is my meaning right?**
2. **If not — what is the real expression for that meaning?** That line is
   worth more than everything else in this file.

These are not cards yet. They have no examples, no register tags and no
sources, so there is nothing here to approve. They are expressions I am about
to turn into entries, and I would rather be corrected now than after the work.

**The meanings are mine and unverified.** I wrote them so you would have
something to correct. If one is off, say so — a wrong meaning means I would
have built the whole entry around the wrong idea.

The ${O} under each row is my own sketch of the counterpart, shown only for
context. It may be in a language you do not read; it is not yours to rule on.

Generated ${new Date().toISOString().slice(0, 10)}.

---

${items.join("\n\n")}
`;
}

mkdirSync(join(ROOT, "reviewers"), { recursive: true });
for (const lang of ["es", "it"]) {
  const p = join(ROOT, "reviewers", `CANDIDATES-${lang.toUpperCase()}.md`);
  writeFileSync(p, fileFor(lang));
  console.log(`${p} ← ${todo.length} candidate rows`);
}
console.log(
  `  ${rows.length} rows in the Ready section; ${rows.length - todo.length} already in the bank`
);
if (already.length) {
  console.log(`  ${already.length} caught by the bank check, not by a DRAFTED marker:`);
  for (const a of already) console.log(`    ${a}`);
}
if (dropped.length) {
  console.log(`  ${dropped.length} row(s) dropped on sensitivity grounds:`);
  for (const d of dropped) console.log(`    ${d}`);
}
if (unresolved) console.log(`  ${unresolved / 2} row(s) whose language split could not be called`);
