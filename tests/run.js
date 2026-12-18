'use strict';

/*
 * SeqStudio 核心算法测试。零依赖，直接运行：
 *   node tests/run.js
 *
 * 说明（重要）：
 * 课程任务给出的 Smith-Waterman 检查值写为 8，但该值不是最优解。
 * 对 ACGTACGT / TTACGTAA，a[1..5] = ACGTA 与 b[3..7] = ACGTA 可连续匹配 5 位，
 * 局部得分 = 5 × 2 = 10；仅匹配 4 位的 ACGT 得 8 分，只是次优路径。
 * 按任务要求“若断言本身写错，应在测试文件里注释说明”，这里断言真实的 10 分，
 * 并额外验证 8 分的次优局部片段确实可达。没有为了迎合错误期望值修改算法。
 */

const path = require('path');
const corePath = path.join(__dirname, '..', 'js', 'core');

for (const name of ['seq', 'align', 'msa', 'codon', 'phylo', 'data']) {
  require(path.join(corePath, name + '.js'));
}

const C = globalThis.SeqCore;
const S = C.seq;
const A = C.align;
const M = C.msa;
const K = C.codon;
const P = C.phylo;
const D = C.data;

let passed = 0;
let failed = 0;
let assertions = 0;
const failures = [];

function test(name, fn) {
  try {
    fn();
    passed++;
    console.log('  ok  ' + name);
  } catch (err) {
    failed++;
    failures.push({ name, error: err });
    console.log('  FAIL ' + name);
    console.log('       ' + (err && err.message ? err.message : String(err)));
  }
}

function ok(value, message) {
  assertions++;
  if (!value) throw new Error(message || '断言失败');
}

function eq(actual, expected, message) {
  assertions++;
  if (actual !== expected) {
    throw new Error((message || '值不相等') + '：实际 ' + JSON.stringify(actual) + '，期望 ' + JSON.stringify(expected));
  }
}

function approx(actual, expected, tolerance, message) {
  assertions++;
  if (!Number.isFinite(actual) || Math.abs(actual - expected) > tolerance) {
    throw new Error((message || '数值不在容差内') + '：实际 ' + actual + '，期望 ' + expected + ' ± ' + tolerance);
  }
}

function throws(fn, pattern, message) {
  assertions++;
  let threw = false;
  try {
    fn();
  } catch (err) {
    threw = true;
    if (pattern && !pattern.test(String(err.message || err))) {
      throw new Error((message || '异常信息不匹配') + '：' + err.message);
    }
  }
  if (!threw) throw new Error(message || '应当抛出异常');
}

function stripGaps(seq) {
  return seq.replace(/-/g, '');
}

console.log('SeqStudio 核心算法测试');
console.log('='.repeat(64));

// ---------------------------------------------------------------- FASTA / 序列
console.log('\n[seq] 解析、组成与序列工具');

test('parseFasta 支持多记录、注释、空行与 RNA U→T', function () {
  const records = S.parseFasta([
    '; 这是注释',
    '# 这也是注释',
    '>seq1 first record',
    'atgc',
    '',
    'NN',
    '>seq2 second record',
    'uuac'
  ].join('\n'));
  eq(records.length, 2, '记录数');
  eq(records[0].name, 'seq1', '记录名');
  eq(records[0].desc, 'first record', '描述');
  eq(records[0].seq, 'ATGCNN', '序列大写与 N');
  eq(records[1].seq, 'TTAC', 'RNA U→T');
});

test('parseFasta 空输入返回空数组，缺失标题时报错', function () {
  eq(S.parseFasta('').length, 0, '空输入');
  throws(function () { S.parseFasta('ATGC\n>later'); }, /缺少/, '无标题');
  throws(function () { S.parseFasta('>empty'); }, /没有碱基/, '空序列');
});

test('composition / gcContent 正确计数且忽略 N', function () {
  const comp = S.composition('AATGCNN');
  eq(comp.A, 2);
  eq(comp.T, 1);
  eq(comp.G, 1);
  eq(comp.C, 1);
  eq(comp.N, 2);
  eq(comp.canonical, 5);
  approx(S.gcContent('GGCCATAT'), 50, 1e-12, 'GC 百分数');
  approx(S.gcContent('NNNN'), 0, 1e-12, '全 N 的 GC');
});

test('gcSkewTrack 使用 (G-C)/(G+C) 且窗口坐标正确', function () {
  const track = S.gcSkewTrack('GGGGCCCC', 4);
  eq(track.length, 2);
  eq(track[0].start, 1);
  eq(track[0].end, 4);
  approx(track[0].skew, 1, 1e-12, '首窗 GC skew');
  approx(track[1].skew, -1, 1e-12, '次窗 GC skew');
  approx(track[0].gc, 100, 1e-12, '首窗 GC%');
});

test('atSkewTrack 单独返回 A/T 偏斜', function () {
  const track = S.atSkewTrack('AAAATTTT', 4);
  eq(track.length, 2);
  approx(track[0].skew, 1, 1e-12);
  approx(track[1].skew, -1, 1e-12);
});

test('meltingTemp 同时给出 Wallace 与 GC 公式', function () {
  const tm = S.meltingTemp('GCGCGCGC');
  eq(tm.wallace, 32, 'Wallace');
  approx(tm.gc, 21.85, 1e-9, 'GC 法');
  approx(tm.gcPercent, 100, 1e-12, 'GC%');
  eq(tm.length, 8);
  eq(tm.wallaceApplicable, true, '短片段 Wallace 适用');
  const long = S.meltingTemp('A'.repeat(100));
  eq(long.wallaceApplicable, false, '超长片段 Wallace 不适用');
});

test('revComp 支持 U、N 与反向互补', function () {
  eq(S.revComp('ATGCU'), 'AGCAT');
  eq(S.revComp('AACCGGTT'), 'AACCGGTT');
  eq(S.revComp('NNNN'), 'NNNN');
});

test('translate 用标准遗传密码翻译已知序列', function () {
  eq(S.translate('ATGGCCATTGTAATGGGCCGCTGAAAGGGTGCCCGATAG'), 'MAIVMGR*KGAR*');
  eq(S.translate('atggcc', 0), 'MA');
  eq(S.translate('ATGGCC', 1), 'W');
  eq(S.translate('ATGGCC', 2), 'G');
});

test('findOrfs 返回正链 ORF 的正确字段', function () {
  const orfs = S.findOrfs('ATGAAATAA', { minLen: 2, requireATG: true });
  eq(orfs.length, 1, 'ORF 数');
  eq(orfs[0].frame, 1);
  eq(orfs[0].strand, '+');
  eq(orfs[0].start, 1);
  eq(orfs[0].end, 9);
  eq(orfs[0].len, 9, '含终止子的 bp 长度');
  eq(orfs[0].aaLen, 2);
  eq(orfs[0].startCodon, 'ATG');
  eq(orfs[0].stopCodon, 'TAA');
  eq(orfs[0].protein, 'MK');
});

test('findOrfs 负链坐标按原序列 1-based 给出', function () {
  const sequence = S.revComp('ATGAAATAA');
  const orfs = S.findOrfs(sequence, { minLen: 2, requireATG: true });
  eq(orfs.length, 1, '负链 ORF 数');
  eq(orfs[0].strand, '-');
  eq(orfs[0].start, 9);
  eq(orfs[0].end, 1);
  eq(orfs[0].protein, 'MK');
});

test('findOrfs 可关闭仅 ATG 起始，并过滤最小长度', function () {
  const alt = S.findOrfs('GTGAAATAA', { minLen: 2, requireATG: false });
  eq(alt.length, 1);
  eq(alt[0].startCodon, 'GTG');
  eq(S.findOrfs('ATGAAATAA', { minLen: 3, requireATG: true }).length, 0);
});

test('molecularWeight 返回合理的 dsDNA 近似值', function () {
  const mw = S.molecularWeight('ATGC'.repeat(250));
  ok(mw > 500000 && mw < 700000, '1 kb dsDNA 分子量应约为 6e5 Da');
  eq(S.molecularWeight('NNNN'), 0);
});

// ---------------------------------------------------------------- 比对
console.log('\n[align] Needleman-Wunsch / Smith-Waterman / Gotoh');

test('NW 已知得分 GATTACA vs GCATGCU = 0', function () {
  const result = A.needlemanWunsch('GATTACA', 'GCATGCU', { match: 1, mismatch: -1, gap: -1 });
  eq(result.score, 0);
  ok(result.matrix instanceof Int32Array, 'matrix 必须是 Int32Array');
  eq(result.matrix.length, 8 * 8, '完整矩阵维度');
  eq(result.alignedA.length, result.alignedB.length, '比对后等长');
});

test('NW 回溯路径从 (0,0) 到 (n,m) 且单向移动', function () {
  const result = A.needlemanWunsch('GATTACA', 'GCATGCU', { match: 1, mismatch: -1, gap: -1 });
  eq(result.path[0].i, 0);
  eq(result.path[0].j, 0);
  eq(result.path[result.path.length - 1].i, 7);
  eq(result.path[result.path.length - 1].j, 7);
  for (let i = 1; i < result.path.length; i++) {
    const di = result.path[i].i - result.path[i - 1].i;
    const dj = result.path[i].j - result.path[i - 1].j;
    ok((di === 0 || di === 1) && (dj === 0 || dj === 1) && (di + dj > 0), '路径必须单向');
  }
});

test('SW 正确最优值 10（题面 8 为低估，详见文件顶部注释）', function () {
  const result = A.smithWaterman('ACGTACGT', 'TTACGTAA', { match: 2, mismatch: -1, gap: -2 });
  eq(result.score, 10, '真实最优局部得分');
  eq(result.alignedA, 'ACGTA');
  eq(result.alignedB, 'ACGTA');
  ok(result.score > 8, '8 分不是最优');
});

test('SW 的次优四碱基局部片段确实为 8 分', function () {
  eq(A.smithWaterman('ACGT', 'ACGT', { match: 2, mismatch: -1, gap: -2 }).score, 8);
});

test('SW 输出局部坐标与完整矩阵', function () {
  const result = A.smithWaterman('TTACGTAA', 'ACGT', { match: 2, mismatch: -2, gap: -3 });
  eq(result.score, 8);
  eq(result.alignedA, 'ACGT');
  eq(result.matrix.length, 9 * 5);
  eq(result.start.i, 2);
  eq(result.end.i, 6);
});

test('Gotoh 仿射空位单 gap 得分与路径正确', function () {
  const result = A.gotohAffine('ACGT', 'AGT', { match: 1, mismatch: -1, gapOpen: -3, gapExtend: -1 });
  eq(result.score, 0);
  eq(result.alignedA, 'ACGT');
  eq(result.alignedB, 'A-GT');
  eq(result.matrix.length, 5 * 4);
  eq(result.endState, 1);
});

test('Gotoh 空位长度 k 的代价为 open+(k-1)*extend', function () {
  const result = A.gotohAffine('AAAA', 'A', { match: 1, mismatch: -1, gapOpen: -2, gapExtend: -1 });
  eq(result.score, -3, '1 个匹配 + 3 bp 空位 (-4)');
});

test('NW 处理空序列并仍给出完整路径', function () {
  const result = A.needlemanWunsch('', 'AC', { match: 1, mismatch: -1, gap: -1 });
  eq(result.score, -2);
  eq(result.alignedA, '--');
  eq(result.alignedB, 'AC');
});

test('比对长度超过 2000 时明确报错', function () {
  throws(function () {
    A.needlemanWunsch('A'.repeat(2001), 'A', { match: 1, mismatch: -1, gap: -1 });
  }, /2000/, '超长序列');
});

test('summarizeAlignment 统计 identity 与 gap 数', function () {
  const summary = A.summarizeAlignment({
    score: 1,
    alignedA: 'ACGT',
    alignedB: 'A-GT',
    elapsedMs: 0.2
  });
  eq(summary.alignedLength, 4);
  eq(summary.gaps, 1);
  approx(summary.identity, 75, 1e-12);
});

// ---------------------------------------------------------------- MSA
console.log('\n[msa] 中心星比对');

test('centerStar 输出等长行且中心序列正确', function () {
  const result = M.centerStar([
    { name: 'a', seq: 'ACGTACGT' },
    { name: 'b', seq: 'ACGACGT' },
    { name: 'c', seq: 'ACGTTCGT' }
  ], { match: 1, mismatch: -1, gap: -1 });
  eq(result.centerName, 'a');
  eq(result.aligned.length, 3);
  const lengths = result.aligned.map(function (row) { return row.seq.length; });
  ok(lengths[0] === lengths[1] && lengths[1] === lengths[2], '所有行必须等长');
  eq(result.length, lengths[0]);
});

test('centerStar 去除 gap 后还原原始序列', function () {
  const input = [
    { name: 'a', seq: 'ACGTACGT' },
    { name: 'b', seq: 'ACGACGT' },
    { name: 'c', seq: 'ACGTTCGT' }
  ];
  const result = M.centerStar(input, { match: 1, mismatch: -1, gap: -1 });
  result.aligned.forEach(function (row, i) {
    eq(stripGaps(row.seq), input[i].seq, 'row ' + i);
  });
});

test('centerStar 支持单条序列', function () {
  const result = M.centerStar([{ name: 'solo', seq: 'ATGC' }]);
  eq(result.centerName, 'solo');
  eq(result.length, 4);
  eq(result.aligned[0].seq, 'ATGC');
});

// ---------------------------------------------------------------- 密码子
console.log('\n[codon] RSCU / CAI / ENC / GC3s');

test('rscu 返回 64 个密码子并满足同义组归一', function () {
  const rows = K.rscu(D.getDataset('demo-cds').records);
  eq(rows.length, 64);
  const f = rows.filter(function (row) { return row.aa === 'F'; });
  approx(f.reduce(function (sum, row) { return sum + row.rscu; }, 0), 2, 1e-12, 'Phe 组 RSCU 和');
  const table = {};
  rows.forEach(function (row) { table[row.codon] = row; });
  eq(table.ATG.count > 0, true);
  eq(table.TGA.aa, '*');
});

test('rscu 简单计数与频率正确', function () {
  const rows = K.rscu(['TTTTTTTTT']);
  const table = {};
  rows.forEach(function (row) { table[row.codon] = row; });
  eq(table.TTT.count, 3);
  approx(table.TTT.rscu, 2, 1e-12, '3/1 同义使用');
  approx(table.TTT.percent, 100, 1e-12, 'TTT 占比');
});

test('CAI 为每条 CDS 返回 0–1 的值', function () {
  const values = K.cai(D.getDataset('demo-cds').records);
  eq(values.length, 14);
  values.forEach(function (row) {
    ok(row.cai >= 0 && row.cai <= 1, row.name + ' CAI 超界');
    ok(row.gc3s >= 0 && row.gc3s <= 1, row.name + ' GC3s 超界');
  });
});

test('ENC 位于理论刻度 20–61，GC3s 位于 [0,1]', function () {
  const records = D.getDataset('demo-cds').records;
  const value = K.enc(records);
  ok(value >= 20 && value <= 61, 'ENC 刻度：' + value);
  const s = K.gc3s(records);
  ok(s >= 0 && s <= 1, 'GC3s 比例');
});

test('GC3s 只统计第三位且排除终止密码子', function () {
  eq(K.gc3s(['GCTGCTGCT']), 0);
  eq(K.gc3s(['GCGGCGGCG']), 1);
  approx(K.gc3s(['GCTGCTTAA']), 0, 1e-12, '末尾终止子不计数');
});

test('Wright ENC 期望曲线公式', function () {
  approx(K.encExpected(0.5), 60.5, 1e-12);
  approx(K.encExpected(0), 31, 1e-12);
  approx(K.encExpected(1), 32, 1e-12);
});

// ---------------------------------------------------------------- 系统发育
console.log('\n[phylo] 距离、NJ、UPGMA、Bootstrap、RF');

test('p-distance 已知值与 gap/模糊位点跳过', function () {
  eq(P.pDistance('ACGT', 'ACGA'), 0.25);
  eq(P.pDistance('ACGT', 'ACGT'), 0);
  eq(P.pDistance('A-GT', 'ATGT'), 0);
  eq(P.pDistance('ACGN', 'ACGT'), 0);
});

test('Jukes-Cantor 回归值一：p=0.05', function () {
  approx(P.jcDistance(0.05), 0.051744653615213576, 1e-12);
});

test('Jukes-Cantor 回归值二：p=0.10', function () {
  approx(P.jcDistance(0.1), 0.10732563273050497, 1e-12);
});

test('Jukes-Cantor 回归值三：序列比较 10/100 差异', function () {
  const a = 'A'.repeat(100);
  const b = 'C'.repeat(10) + 'A'.repeat(90);
  eq(P.pDistance(a, b), 0.1);
  approx(P.jcDistance(a, b), 0.10732563273050497, 1e-12);
});

test('Jukes-Cantor 的 p=0 与饱和情形', function () {
  eq(P.jcDistance(0), 0);
  eq(P.jcDistance(0.75), Infinity);
  eq(P.jcDistance('A', 'C'), Infinity);
});

test('distanceMatrix 对称、对角线为零且名称齐全', function () {
  const dm = P.distanceMatrix(D.getDataset('demo-phylo').records, 'jc');
  eq(dm.names.length, 8);
  eq(dm.matrix.length, 8);
  eq(dm.matrix[0][0], 0);
  for (let i = 0; i < 8; i++) {
    for (let j = 0; j < 8; j++) {
      approx(dm.matrix[i][j], dm.matrix[j][i], 1e-12, '矩阵对称');
    }
  }
});

test('NJ 在四叶距离矩阵上恢复正确拓扑', function () {
  const dm = [
    [0, 2, 4, 4],
    [2, 0, 4, 4],
    [4, 4, 0, 2],
    [4, 4, 2, 0]
  ];
  const tree = P.neighborJoining(dm, ['A', 'B', 'C', 'D']);
  const expected = P.parseNewick('((A:1,B:1):1,(C:1,D:1):1);');
  eq(P.robinsonFoulds(tree.tree, expected), 0, 'NJ 拓扑');
  eq(P.collectLeafNames(tree.tree).length, 4);
});

test('UPGMA 在四叶矩阵上恢复正确拓扑', function () {
  const dm = [
    [0, 2, 4, 4],
    [2, 0, 4, 4],
    [4, 4, 0, 2],
    [4, 4, 2, 0]
  ];
  const tree = P.upgma(dm, ['A', 'B', 'C', 'D']);
  const expected = P.parseNewick('((A:1,B:1):1,(C:1,D:1):1);');
  eq(P.robinsonFoulds(tree.tree, expected), 0, 'UPGMA 拓扑');
  eq(P.collectLeafNames(tree.tree).length, 4);
});

test('Newick 序列化与解析可往返', function () {
  const tree = P.neighborJoining([
    [0, 2, 4, 4],
    [2, 0, 4, 4],
    [4, 4, 0, 2],
    [4, 4, 2, 0]
  ], ['A', 'B', 'C', 'D']);
  const parsed = P.parseNewick(tree.newick);
  eq(P.collectLeafNames(parsed).sort().join(','), 'A,B,C,D');
  eq(P.robinsonFoulds(parsed, tree.tree), 0);
});

test('RF 距离自反性为 0，不同四叶拓扑距离为 2', function () {
  const t1 = P.parseNewick('((A:1,B:1):1,(C:1,D:1):1);');
  const t2 = P.parseNewick('((A:1,C:1):1,(B:1,D:1):1);');
  eq(P.robinsonFoulds(t1, t1), 0);
  eq(P.robinsonFoulds(t1, t2), 2);
  eq(P.rfMax(8), 10);
});

test('在模拟 phylo 数据上 NJ 与真实树 RF 距离为 0', function () {
  const dataset = D.getDataset('demo-phylo');
  const dm = P.distanceMatrix(dataset.records, 'jc');
  const tree = P.neighborJoining(dm.matrix, dm.names);
  eq(P.robinsonFoulds(tree.tree, dataset.trueTree), 0);
});

test('Bootstrap NJ 返回 100% 范围内的支持率且可复现', function () {
  const dataset = D.getDataset('demo-phylo');
  const first = P.bootstrapNJ(dataset.records, { replicates: 12, model: 'jc', seed: 7 });
  eq(first.replicates, 12);
  eq(P.collectLeafNames(first.tree).length, 8);
  const supports = [];
  (function walk(node) {
    if (node.support != null) supports.push(node.support);
    if (node.children) node.children.forEach(walk);
  })(first.tree);
  ok(supports.length > 0, '应至少有一个内部节点支持率');
  supports.forEach(function (value) { ok(value >= 0 && value <= 100, '支持率范围'); });
  const second = P.bootstrapNJ(dataset.records, { replicates: 12, model: 'jc', seed: 7 });
  eq(first.newick, second.newick, '相同种子应可复现');
});

// ---------------------------------------------------------------- 数据
console.log('\n[data] 内置模拟数据与可复现性');

test('四个内置数据集结构完整', function () {
  eq(D.datasets.length, 4);
  eq(D.datasets.map(function (d) { return d.id; }).join(','), 'demo-basic,demo-align,demo-phylo,demo-cds');
  D.datasets.forEach(function (dataset) {
    ok(dataset.records.length > 0, dataset.id + ' 无记录');
    ok(/模拟/.test(dataset.note), dataset.id + ' 缺少模拟数据声明');
    dataset.records.forEach(function (record) {
      ok(record.name && record.seq, dataset.id + ' 记录不完整');
    });
  });
});

test('demo-basic 序列长度、N 与种子确定性', function () {
  const dataset = D.getDataset('demo-basic');
  eq(dataset.records.map(function (r) { return r.seq.length; }).join(','), '842,633,497');
  const first = dataset.records[0].seq;
  eq(first.slice(0, 24), 'TCATTTCCCGTATCGCCTAACGAC');
  ok(first.indexOf('N') >= 0, '应包含 N 缺口');
});

test('demo-align 已知编辑距离与两条记录', function () {
  const dataset = D.getDataset('demo-align');
  eq(dataset.records.length, 2);
  eq(dataset.truth.editDistance, 13);
  eq(dataset.truth.ancestor.length, 320);
  ok(dataset.note.indexOf('已知编辑距离') >= 0, 'note 应标注已知编辑距离');
});

test('demo-phylo 8 条等长序列与合法 trueTree', function () {
  const dataset = D.getDataset('demo-phylo');
  eq(dataset.records.length, 8);
  dataset.records.forEach(function (record) { eq(record.seq.length, 800); });
  const trueTree = P.parseNewick(dataset.trueTree);
  eq(P.collectLeafNames(trueTree).sort().join(','), dataset.records.map(function (r) { return r.name; }).sort().join(','));
});

test('demo-cds 14 条有效 CDS，长度 300–900 且为标准起止', function () {
  const dataset = D.getDataset('demo-cds');
  eq(dataset.records.length, 14);
  dataset.records.forEach(function (record) {
    ok(record.seq.length >= 300 && record.seq.length <= 900, '长度范围');
    eq(record.seq.length % 3, 0, '密码子长度');
    eq(record.seq.slice(0, 3), 'ATG');
    ok(['TAA', 'TAG', 'TGA'].indexOf(record.seq.slice(-3)) >= 0, '终止密码子');
  });
});

test('mulberry32 同种子可复现且序列不同', function () {
  const first = D.mulberry32(12345);
  const second = D.mulberry32(12345);
  const a = [first(), first(), first()];
  const b = [second(), second(), second()];
  eq(a.join(','), b.join(','));
  ok(a[0] !== a[1], '随机数不应恒定');
});

console.log('\n' + '='.repeat(64));
if (failures.length) {
  console.log('失败详情：');
  failures.forEach(function (failure) {
    console.log('- ' + failure.name + ': ' + (failure.error && failure.error.stack || failure.error));
  });
}
console.log('用例：' + (passed + failed) + ' 个，通过 ' + passed + ' 个，失败 ' + failed + ' 个');
console.log('断言：' + assertions + ' 条');
console.log(failed === 0 ? '结果：全部通过' : '结果：存在失败');

process.exitCode = failed === 0 ? 0 : 1;
