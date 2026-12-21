/* bench-msa.js —— 中心星多序列比对的实测质量评估
 *
 * 用"只有替换、没有插入删除"的模拟数据构造真值比对：此时真实 MSA 是
 * 完全无空位的堆叠，列数等于祖先序列长度。中心星比对若引入空位列，
 * 说明它把同源位点错开了，这一偏差可以用列数膨胀与空位占比直接量化。
 * 同时给出 SP 得分相对"两两最优比对得分之和"的比值作为上界参照。
 */
'use strict';
const fs = require('fs');
const path = require('path');
const REPO = path.join(__dirname, '..');
['seq', 'align', 'msa'].forEach(f => require(path.join(REPO, 'js', 'core', f + '.js')));
const S = globalThis.SeqCore;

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
function randSeq(n, rng) {
  let s = '';
  for (let i = 0; i < n; i++) s += 'ACGT'[Math.floor(rng() * 4)];
  return s;
}
function mutate(seq, p, rng) {
  const a = seq.split('');
  for (let i = 0; i < a.length; i++) {
    if (rng() < p) {
      let c;
      do { c = 'ACGT'[Math.floor(rng() * 4)]; } while (c === a[i]);
      a[i] = c;
    }
  }
  return a.join('');
}
function spScore(rows, match, mismatch, gap) {
  let total = 0;
  for (let i = 0; i < rows.length; i++) {
    for (let j = i + 1; j < rows.length; j++) {
      for (let c = 0; c < rows[i].length; c++) {
        const a = rows[i][c], b = rows[j][c];
        if (a === '-' || b === '-') total += gap;
        else total += (a === b ? match : mismatch);
      }
    }
  }
  return total;
}

const SCORE = { match: 2, mismatch: -1, gap: -2 };
const L = 500;
const out = { params: { length: L, score: SCORE, seeds: 6 }, grid: [] };

for (const div of [0.05, 0.10, 0.15, 0.20, 0.30]) {
  for (const k of [4, 8, 16]) {
    const cols = [], gapFrac = [], spRatio = [];
    for (let seed = 1; seed <= out.params.seeds; seed++) {
      const rng = rngFactory(seed * 7919 + k * 31 + Math.round(div * 100));
      const ancestor = randSeq(L, rng);
      const recs = [];
      for (let i = 0; i < k; i++) {
        recs.push({ name: 's' + i, seq: mutate(ancestor, div, rng) });
      }
      const aln = S.msa.centerStar(recs, SCORE);
      const rows = aln.aligned.map(a => a.seq);
      const width = aln.length;
      cols.push(width);
      let g = 0, tot = 0;
      for (const r of rows) for (const ch of r) { tot++; if (ch === '-') g++; }
      gapFrac.push(g / tot);
      const sp = spScore(rows, SCORE.match, SCORE.mismatch, -2);
      // 上界：所有两两最优全局比对得分之和
      let pair = 0;
      for (let i = 0; i < k; i++) {
        for (let j = i + 1; j < k; j++) {
          pair += S.align.needlemanWunsch(recs[i].seq, recs[j].seq, SCORE).score;
        }
      }
      spRatio.push(pair ? sp / pair : 1);
    }
    const med = a => { const b = [...a].sort((x, y) => x - y); const h = b.length >> 1; return b.length % 2 ? b[h] : (b[h - 1] + b[h]) / 2; };
    out.grid.push({
      divergence: div, k: k,
      columns: +med(cols).toFixed(1),
      columnInflation: +(med(cols) / L).toFixed(3),
      gapFraction: +med(gapFrac).toFixed(4),
      spRatio: +med(spRatio).toFixed(4)
    });
  }
}

fs.mkdirSync(path.join(__dirname, '..', 'data'), { recursive: true });
fs.writeFileSync(path.join(__dirname, '..', 'data', 'msa-bench.json'), JSON.stringify(out, null, 2));
console.table(out.grid);
