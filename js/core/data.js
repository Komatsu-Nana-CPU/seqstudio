(function (root) {
  'use strict';

  var NS = root.SeqCore = root.SeqCore || {};

  var SEED = 20241214;
  var SIM_NOTE = '内置数据为可复现的模拟数据，用于演示与算法验证。';

  /** mulberry32：小型、快速、可复现的 32 位种子 PRNG。 */
  function mulberry32(seed) {
    var a = seed >>> 0;
    return function () {
      a = (a + 0x6D2B79F5) | 0;
      var t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  function clamp(v, lo, hi) {
    return Math.max(lo, Math.min(hi, v));
  }

  function chooseBase(rng, gc, skewG, skewA) {
    var g = clamp(gc, 0.05, 0.95);
    var wA = (1 - g) / 2 * (1 - skewA);
    var wT = (1 - g) / 2 * (1 + skewA);
    var wG = g / 2 * (1 + skewG);
    var wC = g / 2 * (1 - skewG);
    var total = wA + wT + wG + wC;
    var r = rng() * total;
    if (r < wA) return 'A';
    r -= wA;
    if (r < wT) return 'T';
    r -= wT;
    if (r < wG) return 'G';
    return 'C';
  }

  function makeFragment(seed, length, gc, phase) {
    var rng = mulberry32(seed);
    var out = [];
    for (var i = 0; i < length; i++) {
      var localGC = clamp(gc + 0.12 * Math.sin(i / 61 + phase) + 0.045 * Math.sin(i / 17 + phase * 1.7), 0.18, 0.82);
      var skewG = 0.16 * Math.sin(i / 93 + phase * 0.6);
      var skewA = 0.10 * Math.sin(i / 71 + phase * 1.2);
      out.push(chooseBase(rng, localGC, skewG, skewA));
    }
    return out;
  }

  function makeBasicDataset() {
    var specs = [
      { name: 'contig_A', seed: 11001, length: 842, gc: 0.38, phase: 0.3, desc: '模拟基因组片段 A' },
      { name: 'contig_B', seed: 11002, length: 633, gc: 0.53, phase: 1.7, desc: '模拟基因组片段 B' },
      { name: 'contig_C', seed: 11003, length: 497, gc: 0.63, phase: 2.9, desc: '模拟基因组片段 C' }
    ];
    var records = specs.map(function (spec, index) {
      var arr = makeFragment(spec.seed, spec.length, spec.gc, spec.phase);
      // 两个确定的 N 区，模拟组装缺口。
      var nStart1 = Math.floor(spec.length * (0.19 + index * 0.04));
      var nLen1 = 12 + index * 3;
      var nStart2 = Math.floor(spec.length * (0.67 - index * 0.02));
      var nLen2 = 5 + index;
      for (var n = 0; n < nLen1 && nStart1 + n < arr.length; n++) arr[nStart1 + n] = 'N';
      for (var m = 0; m < nLen2 && nStart2 + m < arr.length; m++) arr[nStart2 + m] = 'N';
      // 一段低复杂度重复区，模拟基因组重复片段。
      var repeatLen = 44 + index * 9;
      var src = 40 + index * 11;
      var dst = Math.floor(spec.length * 0.55);
      for (var r = 0; r < repeatLen; r++) {
        if (dst + r < arr.length) arr[dst + r] = arr[src + (r % 17)];
      }
      return {
        name: spec.name,
        desc: spec.desc + ' · 含 N 缺口与重复区',
        seq: arr.join('')
      };
    });
    return {
      id: 'demo-basic',
      name: '基因组片段',
      note: '模拟：3 条长度 400–900 bp 的基因组片段，含确定的 N 缺口与一段低复杂度重复区。' + SIM_NOTE,
      records: records
    };
  }

  var BASES = ['A', 'C', 'G', 'T'];

  function substitute(seq, positions, rng) {
    var chars = seq.split('');
    positions.forEach(function (pos) {
      if (pos < 0 || pos >= chars.length) return;
      var old = chars[pos];
      var options = BASES.filter(function (b) { return b !== old; });
      chars[pos] = options[Math.floor(rng() * options.length)];
    });
    return chars.join('');
  }

  function applyEdits(seq, edits) {
    var chars = seq.split('');
    edits.slice().sort(function (a, b) { return b.pos - a.pos; }).forEach(function (edit) {
      if (edit.type === 'sub') {
        if (edit.pos >= 0 && edit.pos < chars.length) chars[edit.pos] = edit.base;
      } else if (edit.type === 'del') {
        chars.splice(edit.pos, edit.len);
      } else if (edit.type === 'ins') {
        var chunk = edit.seq.split('');
        chars.splice.apply(chars, [edit.pos, 0].concat(chunk));
      }
    });
    return chars.join('');
  }

  function levenshtein(a, b) {
    var m = b.length;
    var prev = new Uint16Array(m + 1);
    var cur = new Uint16Array(m + 1);
    for (var j = 0; j <= m; j++) prev[j] = j;
    for (var i = 1; i <= a.length; i++) {
      cur[0] = i;
      var ca = a.charAt(i - 1);
      for (var k = 1; k <= m; k++) {
        var cost = ca === b.charAt(k - 1) ? 0 : 1;
        var del = prev[k] + 1;
        var ins = cur[k - 1] + 1;
        var sub = prev[k - 1] + cost;
        cur[k] = Math.min(del, ins, sub);
      }
      var tmp = prev;
      prev = cur;
      cur = tmp;
    }
    return prev[m];
  }

  function makeAlignDataset() {
    var rng = mulberry32(22017);
    var ancestor = makeFragment(22017, 320, 0.47, 0.85).join('');
    var subsA = [24, 57, 101, 145, 188, 232, 274, 303];
    var editsA = subsA.map(function (pos) {
      var old = ancestor.charAt(pos);
      var options = BASES.filter(function (b) { return b !== old; });
      return { type: 'sub', pos: pos, base: options[Math.floor(rng() * options.length)] };
    });
    editsA.push({ type: 'del', pos: 221, len: 3 });
    editsA.push({ type: 'ins', pos: 132, seq: 'GATTAC' });
    var hapA = applyEdits(ancestor, editsA);

    var editsB = [40, 90, 160, 230, 276, 300].map(function (pos) {
      var old = hapA.charAt(pos);
      var options = BASES.filter(function (b) { return b !== old; });
      return { type: 'sub', pos: pos, base: options[Math.floor(rng() * options.length)] };
    });
    editsB.push({ type: 'del', pos: 290, len: 4 });
    editsB.push({ type: 'ins', pos: 20, seq: 'TGA' });
    var hapB = applyEdits(hapA, editsB);
    var editDistance = levenshtein(hapA, hapB);

    return {
      id: 'demo-align',
      name: '同源序列对',
      note: '模拟：两条同源序列源自同一条 320 bp 祖先序列；二者间已知编辑距离为 ' + editDistance +
        '（构造脚本：6 替换、3 bp 插入、4 bp 缺失）。' + SIM_NOTE,
      records: [
        { name: 'hap_A', desc: '由模拟祖先编辑得到的单倍型 A', seq: hapA },
        { name: 'hap_B', desc: '由模拟祖先编辑得到的单倍型 B', seq: hapB }
      ],
      truth: {
        ancestor: ancestor,
        editDistance: editDistance,
        events: { substitutions: 6, insertedBases: 3, deletedBases: 4 },
        from: 'hap_A',
        to: 'hap_B'
      }
    };
  }

  function mutateJC(seq, branchLength, rng) {
    var p = 0.75 * (1 - Math.exp(-4 * branchLength / 3));
    var chars = seq.split('');
    for (var i = 0; i < chars.length; i++) {
      if (rng() < p) {
        var old = chars[i];
        var choices = BASES.filter(function (b) { return b !== old; });
        chars[i] = choices[Math.floor(rng() * 3)];
      }
    }
    return chars.join('');
  }

  function phyloTree() {
    return {
      children: [
        {
          length: 0.03,
          children: [
            {
              length: 0.05,
              children: [
                { name: 'T01', length: 0.06 },
                { name: 'T02', length: 0.08 }
              ]
            },
            { name: 'T03', length: 0.10 }
          ]
        },
        {
          length: 0.02,
          children: [
            {
              length: 0.04,
              children: [
                { name: 'T04', length: 0.07 },
                { name: 'T05', length: 0.09 }
              ]
            },
            {
              length: 0.06,
              children: [
                { name: 'T06', length: 0.05 },
                {
                  length: 0.04,
                  children: [
                    { name: 'T07', length: 0.10 },
                    { name: 'T08', length: 0.12 }
                  ]
                }
              ]
            }
          ]
        }
      ]
    };
  }

  function newickOf(node) {
    if (!node.children) return node.name + ':' + node.length;
    return '(' + node.children.map(newickOf).join(',') + '):' + node.length;
  }

  function makePhyloDataset() {
    var rng = mulberry32(33001);
    var rootSeq = makeFragment(33002, 800, 0.5, 0.4).join('');
    var treeDef = phyloTree();
    var rootTree = { length: 0, children: treeDef.children };
    var records = [];

    (function evolve(node, seq) {
      node.seq = seq;
      if (node.children) {
        node.children.forEach(function (child) {
          evolve(child, mutateJC(seq, child.length, rng));
        });
      } else {
        records.push({
          name: node.name,
          desc: '由已知 8 叶树模拟的终端序列',
          seq: seq
        });
      }
    })(rootTree, rootSeq);

    records.sort(function (a, b) { return a.name.localeCompare(b.name); });
    var trueTree = '(' + treeDef.children.map(newickOf).join(',') + ');';

    return {
      id: 'demo-phylo',
      name: '系统发育模拟',
      note: '模拟：8 条 800 bp 序列沿一棵已知拓扑与枝长的 8 叶树，在 Jukes-Cantor 模型下演化生成。真实树用于计算 Robinson-Foulds 距离。' + SIM_NOTE,
      records: records,
      trueTree: trueTree,
      trueTreeNote: '已知真实拓扑：((T01,T02),T03) 与 ((T04,T05),(T06,(T07,T08)))'
    };
  }

  var CODON_TABLE = {
    TTT: 'F', TTC: 'F', TTA: 'L', TTG: 'L', CTT: 'L', CTC: 'L', CTA: 'L', CTG: 'L',
    ATT: 'I', ATC: 'I', ATA: 'I', ATG: 'M', GTT: 'V', GTC: 'V', GTA: 'V', GTG: 'V',
    TCT: 'S', TCC: 'S', TCA: 'S', TCG: 'S', CCT: 'P', CCC: 'P', CCA: 'P', CCG: 'P',
    ACT: 'T', ACC: 'T', ACA: 'T', ACG: 'T', GCT: 'A', GCC: 'A', GCA: 'A', GCG: 'A',
    TAT: 'Y', TAC: 'Y', TAA: '*', TAG: '*', CAT: 'H', CAC: 'H', CAA: 'Q', CAG: 'Q',
    AAT: 'N', AAC: 'N', AAA: 'K', AAG: 'K', GAT: 'D', GAC: 'D', GAA: 'E', GAG: 'E',
    TGT: 'C', TGC: 'C', TGA: '*', TGG: 'W', CGT: 'R', CGC: 'R', CGA: 'R', CGG: 'R',
    AGT: 'S', AGC: 'S', AGA: 'R', AGG: 'R', GGT: 'G', GGC: 'G', GGA: 'G', GGG: 'G'
  };

  var AA_ORDER = ['A', 'C', 'D', 'E', 'F', 'G', 'H', 'I', 'K', 'L', 'M', 'N', 'P', 'Q', 'R', 'S', 'T', 'V', 'W', 'Y'];
  var AA_CODONS = {};
  AA_ORDER.forEach(function (aa) { AA_CODONS[aa] = []; });
  Object.keys(CODON_TABLE).forEach(function (codon) {
    var aa = CODON_TABLE[codon];
    if (aa !== '*') AA_CODONS[aa].push(codon);
  });
  AA_ORDER.forEach(function (aa) { AA_CODONS[aa].sort(); });

  function chooseCodon(aa, gc3Target, rng) {
    var options = AA_CODONS[aa];
    if (options.length === 1) return options[0];
    var weights = options.map(function (codon) {
      var gc3 = codon.charAt(2) === 'G' || codon.charAt(2) === 'C';
      return gc3 ? gc3Target : (1 - gc3Target);
    });
    var total = weights.reduce(function (a, b) { return a + b; }, 0);
    var r = rng() * total;
    for (var i = 0; i < options.length; i++) {
      r -= weights[i];
      if (r <= 0) return options[i];
    }
    return options[options.length - 1];
  }

  function makeCdsDataset() {
    var lengths = [312, 369, 420, 450, 528, 570, 603, 639, 675, 741, 807, 864, 897, 384];
    var targets = [0.18, 0.23, 0.29, 0.34, 0.40, 0.45, 0.50, 0.55, 0.60, 0.66, 0.72, 0.78, 0.84, 0.63];
    var stops = ['TAA', 'TAG', 'TGA'];
    var records = lengths.map(function (length, index) {
      var rng = mulberry32(44000 + index * 37);
      var codons = Math.floor(length / 3);
      var target = targets[index];
      var out = ['ATG'];
      for (var i = 1; i < codons - 1; i++) {
        var aa = AA_ORDER[Math.floor(rng() * AA_ORDER.length)];
        out.push(chooseCodon(aa, target, rng));
      }
      out.push(stops[Math.floor(rng() * stops.length)]);
      var seq = out.join('');
      var actualGC3 = 0;
      var thirdCount = 0;
      for (var k = 0; k < codons; k++) {
        var codon = seq.slice(k * 3, k * 3 + 3);
        if (CODON_TABLE[codon] === '*') continue;
        thirdCount++;
        if (codon.charAt(2) === 'G' || codon.charAt(2) === 'C') actualGC3++;
      }
      return {
        name: 'sim_cds_' + String(index + 1).padStart(2, '0'),
        desc: '模拟 CDS · GC3s 偏好 ' + (actualGC3 / thirdCount).toFixed(2),
        seq: seq
      };
    });
    return {
      id: 'demo-cds',
      name: 'CDS 密码子集',
      note: '模拟：14 条长度 300–900 bp 的 CDS，以不同的 GC3s 偏好从标准遗传密码生成，用于 RSCU、CAI 与 ENC 演示。' + SIM_NOTE,
      records: records
    };
  }

  var datasets = [
    makeBasicDataset(),
    makeAlignDataset(),
    makePhyloDataset(),
    makeCdsDataset()
  ];

  function getDataset(id) {
    for (var i = 0; i < datasets.length; i++) {
      if (datasets[i].id === id) return datasets[i];
    }
    return null;
  }

  NS.data = {
    seed: SEED,
    simulatedNote: SIM_NOTE,
    datasets: datasets,
    getDataset: getDataset,
    mulberry32: mulberry32
  };
})(typeof globalThis !== 'undefined' ? globalThis : this);
