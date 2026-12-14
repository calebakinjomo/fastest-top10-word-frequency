const fs = require('node:fs');

// Fastest Top-10 Word Frequency Sprint — main.ts (plain JavaScript, Node 22).
// Contract (kit RULES.txt): run as `node main.ts`; read the only file in
// /input (named <id>.in) and write the top 10 most frequent words to
// /output/<id>.out, one per line as `<word> <count>`, sorted by count
// descending then word ascending in byte order. Standard library only.
// argv[2]/argv[3] optionally override the input/output dirs (local testing
// only — the grader runs with no arguments, so the defaults below apply).

const inDir = process.argv[2] || '/input';
const outDir = process.argv[3] || '/output';
const inName = fs.readdirSync(inDir)[0];
const id = inName.endsWith('.in') ? inName.slice(0, -3) : inName;
const buf = fs.readFileSync(inDir + '/' + inName);
const n = buf.length;

// Custom open-addressing hash table over the input buffer itself. One
// interleaved Int32Array holds [hash, offset, length, count] per slot, so a
// probe touches a single cache line. A distinct word is stored only as
// (offset, length) into `buf` — no per-word string is ever allocated — and
// equality is checked byte-by-byte on hash matches, so hash-collision word
// pairs (FNV, djb2, sdbm, MurmurHash3, ...) can never be merged. Counts live
// in the table (counts pass 65,535, so no 16-bit storage anywhere).
let cap = 1 << 18;
let mask = cap - 1;
let tab = new Int32Array(cap * 4).fill(-1); // offset -1 = empty slot
let used = 0;
let growAt = (cap * 7) >> 3; // grow past 87.5% load; recomputed on grow()

function grow() {
  const ncap = cap << 1;
  const nmask = ncap - 1;
  const ntab = new Int32Array(ncap * 4).fill(-1);
  for (let s = 0; s < cap; s++) {
    const b = s << 2;
    if (tab[b + 1] === -1) continue;
    let j = (tab[b] & nmask) << 2;
    while (ntab[j + 1] !== -1) j = (((j >> 2) + 1) & nmask) << 2;
    ntab[j] = tab[b];
    ntab[j + 1] = tab[b + 1];
    ntab[j + 2] = tab[b + 2];
    ntab[j + 3] = tab[b + 3];
  }
  cap = ncap;
  mask = nmask;
  tab = ntab;
  growAt = (ncap * 7) >> 3;
}

// Scan the bytes directly. A byte is a letter iff 97 <= b <= 122; anything
// else (space, tab, LF, CR) is a separator. buf[i] past the end is
// `undefined`, which fails both letter tests, so no bounds check is needed.
let i = 0;
while (i < n) {
  let c = buf[i];
  if (c < 97 || c > 122) {
    i++;
    continue;
  }
  const start = i;
  let h = 2166136261; // FNV-1a offset basis
  do {
    h ^= c;
    h = Math.imul(h, 16777619); // FNV-1a prime
    c = buf[++i];
  } while (c >= 97 && c <= 122);
  const len = i - start;

  let s = h & mask;
  for (;;) {
    const b = s << 2;
    if (tab[b + 1] === -1) {
      if (used >= growAt) {
        grow();
        s = h & mask;
        let b2 = s << 2;
        while (tab[b2 + 1] !== -1) {
          s = (s + 1) & mask;
          b2 = s << 2;
        }
        tab[b2] = h;
        tab[b2 + 1] = start;
        tab[b2 + 2] = len;
        tab[b2 + 3] = 1;
        used++;
        break;
      }
      tab[b] = h;
      tab[b + 1] = start;
      tab[b + 2] = len;
      tab[b + 3] = 1;
      used++;
      break;
    }
    if (tab[b] === h && tab[b + 2] === len) {
      // Same hash and length: compare the bytes to rule out a collision.
      const o = tab[b + 1];
      let k = 0;
      while (k < len && buf[o + k] === buf[start + k]) k++;
      if (k === len) {
        tab[b + 3]++;
        break;
      }
    }
    s = (s + 1) & mask;
  }
}

// Keep the best 10 distinct words, best-first, as table slot indices —
// no object is allocated per distinct word, so the pass over the table
// costs no garbage collection. `slotBetter(a, b)` is true when the word in
// slot a ranks before the word in slot b: higher count wins; on a tie the
// word that comes first in byte order wins (a word that begins another
// comes first).
function wordLess(oa, la, ob, lb) {
  const m = la < lb ? la : lb;
  for (let k = 0; k < m; k++) {
    const d = buf[oa + k] - buf[ob + k];
    if (d !== 0) return d < 0;
  }
  return la < lb;
}

function slotBetter(sa, sb) {
  const ba = sa << 2, bb = sb << 2;
  if (tab[ba + 3] !== tab[bb + 3]) return tab[ba + 3] > tab[bb + 3];
  return wordLess(tab[ba + 1], tab[ba + 2], tab[bb + 1], tab[bb + 2]);
}

const top = [];
for (let s = 0; s < cap; s++) {
  const b = s << 2;
  if (tab[b + 1] === -1) continue;
  if (top.length < 10) {
    let p = top.length;
    while (p > 0 && slotBetter(s, top[p - 1])) {
      top[p] = top[p - 1];
      p--;
    }
    top[p] = s;
  } else if (slotBetter(s, top[9])) {
    let p = 9;
    while (p > 0 && slotBetter(s, top[p - 1])) {
      top[p] = top[p - 1];
      p--;
    }
    top[p] = s;
  }
}

let out = '';
for (let t = 0; t < top.length; t++) {
  const b = top[t] << 2;
  out += buf.toString('latin1', tab[b + 1], tab[b + 1] + tab[b + 2]) + ' ' + tab[b + 3] + '\n';
}
const outPath = outDir + '/' + id + '.out';
fs.writeFileSync(outPath, out);
fs.chmodSync(outPath, 0o644); // grader reads as uid 65534: mode must be 0644
