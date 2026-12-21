/* bench-seq.js —— SeqStudio 核心算法的性能与准确性基准
 * 产出数据直接用于课程论文第 6 章。
 * 运行： node tools/bench-seq.js
 */
'use strict';
const fs = require('fs');
const path = require('path');

const REPO = path.join(__dirname, '..');
['seq', 'align', 'msa', 'codon', 'phylo', 'data'].forEach(f =>
  require(path.join(REPO, 'js', 'core', f + '.js')));
const S = globalThis.SeqCore;
const A = S.align, P = S.phylo, M = S.msa;

/* ---------------- 工具 ---------------- */
function rngFactory(seed) {
  let a = seed >>> 0;
  return function () {
    a = (a + 0x6D2B79F5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
function randSeq(n, rng, gc) {
  gc = gc == null ? 0.5 : gc;
  const out = new Array(n);
  for (let i = 0; i < n; i++) {
    const r = rng();
    if (r < gc / 2) out[i] = 'G';
    else if (r < gc) out[i] = 'C';
    else if (r < gc + (1 - gc) / 2) out[i] = 'A';
    else out[i] = 'T';
  }
  return out.join('');
}
function timeIt(fn, reps) {
  fn();  // 预热：让即时编译器把循环编译到优化层，避免把首次编译开销计入
  const t = [];
  for (let i = 0; i < reps; i++) {
    const a = process.hrtime.bigint();
    fn();
    const b = process.hrtime.bigint();
    t.push(Number(b - a) / 1e6);
  }
  t.sort((x, y) => x - y);
  return t[Math.floor(t.length / 2)];
}

/* 单次调用延迟：预热 3 次后逐次计时 15 轮取中位数。
 * 连跑平均会把每次调用的内存分配与垃圾回收开销累积进来（2000 bp 的比对
 * 每次分配 20 MB），测出来的是吞吐而非一次点击的响应时间。 */
function perCall(fn, n) {
  for (let i = 0; i < 3; i++) fn();
  const t = [];
  for (let i = 0; i < (n > 15 ? 15 : n); i++) {
    const a = process.hrtime.bigint();
    fn();
    const b = process.hrtime.bigint();
    t.push(Number(b - a) / 1e6);
  }
  t.sort((x, y) => x - y);
  return t[Math.floor(t.length / 2)];
}
const median = a => { const b = [...a].sort((x, y) => x - y); const h = b.length >> 1; return b.length % 2 ? b[h] : (b[h - 1] + b[h]) / 2; };

/* ---------------- 1. 性能 ---------------- */
const SCORE = { match: 2, mismatch: -1, gap: -2, gapOpen: -5, gapExtend: -1 };
const perf = { nw: [], sw: [], gotoh: [], mem: [] };
const rng = rngFactory(20261214);

for (const n of [100, 250, 500, 1000, 2000]) {
  const a = randSeq(n, rng, 0.45), b = randSeq(n, rng, 0.45);
  const reps = n <= 500 ? 120 : (n <= 1000 ? 40 : 15);
  if (n <= 2000) {
    const ms = perCall(() => A.needlemanWunsch(a, b, SCORE), reps);
    perf.nw.push({ n: n, ms: +ms.toFixed(3), cells: n * n, mcellPerS: +(n * n / ms / 1000).toFixed(2) });
  }
  if (n <= 1000) {
    perf.sw.push({ n: n, ms: +perCall(() => A.smithWaterman(a, b, SCORE), reps).toFixed(3) });
    perf.gotoh.push({ n: n, ms: +perCall(() => A.gotohAffine(a, b, SCORE), reps).toFixed(3) });
  }
}

/* 内存：2000×2000 的 DP */
if (global.gc) global.gc();
const m0 = process.memoryUsage().heapUsed;
const la = randSeq(2000, rng, 0.45), lb = randSeq(2000, rng, 0.45);
const r2000 = A.needlemanWunsch(la, lb, SCORE);
const m1 = process.memoryUsage().heapUsed;
perf.mem.push({ n: 2000, deltaMB: +((m1 - m0) / 1048576).toFixed(1), score: r2000.score });

/* ---------------- 2. 多序列比对与建树 ---------------- */
const msaPerf = [];
for (const k of [4, 8, 16]) {
  const base = randSeq(500, rng, 0.45);
  const recs = [];
  for (let i = 0; i < k; i++) {
    let s = base.split('');
    for (let j = 0; j < s.length; j++) if (rng() < 0.08) s[j] = 'ACGT'[Math.floor(rng() * 4)];
    recs.push({ name: 's' + i, seq: s.join('') });
  }
  const ms = timeIt(() => M.centerStar(recs, SCORE), k <= 8 ? 3 : 2);
  msaPerf.push({ k: k, len: 500, ms: +ms.toFixed(1) });
}

/* ---------------- 3. 模拟已知树 + 建树准确性 ---------------- */
function randomTree(n, rng) {
  let nodes = [];
  for (let i = 0; i < n; i++) nodes.push({ name: 't' + (i + 1), children: null, len: 0.02 + 0.05 * rng() });
  let id = 0;
  while (nodes.length > 1) {
    const i = Math.floor(rng() * nodes.length);
    const a = nodes.splice(i, 1)[0];
    const j = Math.floor(rng() * nodes.length);
    const b = nodes.splice(j, 1)[0];
    nodes.push({ name: 'n' + (++id), children: [a, b], len: 0.02 + 0.05 * rng() });
  }
  const root = nodes[0];
  root.len = 0;
  return root;
}
function newickOf(node, isRoot) {
  const t = node.children
    ? '(' + node.children.map(c => newickOf(c, false)).join(',') + ')'
    : node.name;
  return isRoot ? t : t + ':' + node.len.toFixed(5);
}
function evolve(root, len, rng) {
  const ancestor = randSeq(len, rng, 0.45);
  const leaves = [];
  (function walk(node, seq) {
    if (!node.children) { leaves.push({ name: node.name, seq: seq }); return; }
    for (const c of node.children) {
      const d = c.len;
      const p = 0.75 * (1 - Math.exp(-4 / 3 * d));
      const arr = seq.split('');
      for (let i = 0; i < arr.length; i++) {
        if (rng() < p) {
          const cur = arr[i];
          let nv;
          do { nv = 'ACGT'[Math.floor(rng() * 4)]; } while (nv === cur);
          arr[i] = nv;
        }
      }
      walk(c, arr.join(''));
    }
  })(root, ancestor);
  return leaves;
}

const accuracy = [];
for (const nLeaf of [8, 16]) {
  const rfs = { nj: [], upgma: [] };
  for (let seed = 1; seed <= 20; seed++) {
    const r2 = rngFactory(seed * 977 + nLeaf);
    const tree = randomTree(nLeaf, r2);
    const leaves = evolve(tree, 800, r2);
    const dm = P.distanceMatrix(leaves, 'jc');
    const nj = P.neighborJoining(dm);
    const up = P.upgma(dm);
    const trueNwk = newickOf(tree, true);
    rfs.nj.push(P.robinsonFoulds(nj.newick || nj, trueNwk));
    rfs.upgma.push(P.robinsonFoulds(up.newick || up, trueNwk));
  }
  accuracy.push({
    leaves: nLeaf,
    nj_rf_mean: +median(rfs.nj).toFixed(1),
    nj_rf_all: rfs.nj,
    upgma_rf_mean: +median(rfs.upgma).toFixed(1),
    upgma_rf_all: rfs.upgma,
    rf_max: 2 * (nLeaf - 3)
  });
}

/* bootstrap 耗时 */
const leaves8 = evolve(randomTree(8, rngFactory(7)), 800, rngFactory(7));
const bootMs = timeIt(() => P.bootstrapNJ(leaves8, { replicates: 100, seed: 11, model: 'jc' }), 3);

/* ---------------- 4. 正确性抽查（写进论文的已知值） ---------------- */
const checks = {
  nwGattaca: A.needlemanWunsch('GATTACA', 'GCATGCU', { match: 1, mismatch: -1, gap: -1 }).score,
  translate: S.seq.translate('ATGGCCATTGTAATGGGCCGCTGAAAGGGTGCCCGATAG'),
  swAcgt: A.smithWaterman('ACGTACGT', 'TTACGTAA', { match: 2, mismatch: -1, gap: -2 }).score,
  rfSelf: P.robinsonFoulds(newickOf(randomTree(8, rngFactory(3)), true),
    newickOf(randomTree(8, rngFactory(3)), true))
};

/* ---------------- 输出 ---------------- */
const out = {
  env: { node: process.version, platform: process.platform, arch: process.arch },
  perf: perf,
  msa: msaPerf,
  tree: { accuracy: accuracy, bootstrap100_ms: +bootMs.toFixed(0) },
  checks: checks
};
fs.mkdirSync(path.join(__dirname, '..', 'data'), { recursive: true });
fs.writeFileSync(path.join(__dirname, '..', 'data', 'seq-bench.json'), JSON.stringify(out, null, 2));
console.log(JSON.stringify(out, null, 2));
