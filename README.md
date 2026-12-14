# Fastest Top-10 Word Frequency Sprint in Node

[![Competition](https://make.fun/badge/u-bryanphan-fastest-top-10-word-frequency-sprint-in-b36d0636.svg)](https://make.fun/bounty/u-bryanphan-fastest-top-10-word-frequency-sprint-in-b36d0636)
[![Rank](https://make.fun/badge/u-bryanphan-fastest-top-10-word-frequency-sprint-in-b36d0636/calebakinjomo/fastest-top10-word-frequency/rank.svg)](https://make.fun/bounty/u-bryanphan-fastest-top-10-word-frequency-sprint-in-b36d0636)
[![Reward](https://make.fun/badge/u-bryanphan-fastest-top-10-word-frequency-sprint-in-b36d0636/calebakinjomo/fastest-top10-word-frequency/reward.svg)](https://make.fun/bounty/u-bryanphan-fastest-top-10-word-frequency-sprint-in-b36d0636)

Entry for the [make.fun bounty "Fastest Top-10 Word Frequency Sprint in Node"](https://make.fun/bounty/u-bryanphan-fastest-top-10-word-frequency-sprint-in-b36d0636): find the ten most frequent lowercase words of a text, fast.

## The program

`main.ts` (plain JavaScript, run by Node.js 22 as `node main.ts`) reads the
only file in `/input` (`<id>.in`) and writes the top 10 words to
`/output/<id>.out`, one per line as `<word> <count>` — count descending,
then word ascending in byte order. Standard library only.

## How it is fast

- **No per-word strings.** The input is read as one `Buffer` and scanned
  byte by byte. A distinct word is stored only as an `(offset, length)` pair
  into that buffer — nothing is allocated per word occurrence.
- **One cache line per probe.** Counts live in a single interleaved
  `Int32Array` holding `[hash, offset, length, count]` per slot of a custom
  open-addressing hash table (FNV-1a), so a lookup touches one cache line
  instead of four separate arrays.
- **No full sort.** The best ten are kept as they are found; only the final
  ten are ordered. Hash collisions can never merge words: a match is always
  confirmed by a byte-by-byte comparison.
- **No chunking.** The whole file is read at once, so words are never cut at
  a buffer boundary, and a trailing word with no whitespace after it is
  still counted.
- The output file is written with an explicit `chmod 0644`, so the grader
  (uid 65534) can read it.

## Correctness notes

- Words are runs of `a`–`z`; any other byte (space, tab, LF, CR) separates
  words. Empty input yields an empty answer.
- Ties at the 10th place are broken by byte order, with a word that begins
  another coming first (`ab` before `aba`).
- Counts are 32-bit (they pass 65,535 in the tests), and the word
  `constructor` counts like any other — counting uses a `Map`-free custom
  table, never a plain `{}` object.

## Benchmarks (this VM, wall time incl. ~130 ms Node.js startup)

| input | size | words | distinct | this entry | split + Map + sort |
|---|---|---|---|---|---|
| p1-practice (kit) | 1.37 MB | 209,644 | 20,001 | ~173 ms | ~400 ms |
| 88k-distinct prose-like | 3.53 MB | 430,000 | 88,000 | ~184 ms | ~215 ms |
| 38k-distinct, all tied x3 | 0.94 MB | 115,200 | 38,400 | ~163 ms | ~275 ms |
| single-line, 25k distinct | 1.67 MB | 233,402 | 25,000 | ~173 ms | ~351 ms |
| counts past 65,535 | 0.77 MB | 254,393 | 702 | ~169 ms | ~155 ms |

Net of the do-nothing startup control, the entry runs roughly 2–4x faster
than the reference-style approach (latin1 read, regex split, `Map` count,
full sort) on the practice test and the large generated inputs, and matches
the kit's reference outputs byte for byte on all four public examples.

## License

MIT — see [LICENSE](LICENSE).
