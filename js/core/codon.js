(function (root) {
  'use strict';

  var NS = root.SeqCore = root.SeqCore || {};
  var seqAPI = NS.seq || {};

  var GROUP_ORDER = ['F', 'L', 'I', 'M', 'V', 'S', 'P', 'T', 'A', 'Y', '*', 'H', 'Q', 'N', 'K', 'D', 'E', 'C', 'W', 'R', 'G'];

  var GROUP_CODONS = {
    F: ['TTT', 'TTC'],
    L: ['TTA', 'TTG', 'CTT', 'CTC', 'CTA', 'CTG'],
    I: ['ATT', 'ATC', 'ATA'],
    M: ['ATG'],
    V: ['GTT', 'GTC', 'GTA', 'GTG'],
    S: ['TCT', 'TCC', 'TCA', 'TCG', 'AGT', 'AGC'],
    P: ['CCT', 'CCC', 'CCA', 'CCG'],
    T: ['ACT', 'ACC', 'ACA', 'ACG'],
    A: ['GCT', 'GCC', 'GCA', 'GCG'],
    Y: ['TAT', 'TAC'],
    '*': ['TAA', 'TAG', 'TGA'],
    H: ['CAT', 'CAC'],
    Q: ['CAA', 'CAG'],
    N: ['AAT', 'AAC'],
    K: ['AAA', 'AAG'],
    D: ['GAT', 'GAC'],
    E: ['GAA', 'GAG'],
    C: ['TGT', 'TGC'],
    W: ['TGG'],
    R: ['CGT', 'CGC', 'CGA', 'CGG', 'AGA', 'AGG'],
    G: ['GGT', 'GGC', 'GGA', 'GGG']
  };

  var CODON_GROUPS = GROUP_ORDER.map(function (aa, index) {
    return {
      aa: aa,
      aaName: (seqAPI.AA_NAMES && seqAPI.AA_NAMES[aa]) || aa,
      aaCn: (seqAPI.AA_CN && seqAPI.AA_CN[aa]) || '',
      degeneracy: GROUP_CODONS[aa].length,
      codons: GROUP_CODONS[aa].slice(),
      index: index
    };
  });

  var ALL_CODONS = [];
  var CODON_META = {};
  CODON_GROUPS.forEach(function (group) {
    group.codons.forEach(function (codon) {
      ALL_CODONS.push(codon);
      CODON_META[codon] = {
        codon: codon,
        aa: group.aa,
        aaName: group.aaName,
        groupIndex: group.index,
        degeneracy: group.degeneracy
      };
    });
  });

  function getSeq(item) {
    if (typeof item === 'string') return item;
    if (item && typeof item.seq === 'string') return item.seq;
    return '';
  }

  function getName(item, index) {
    if (item && typeof item === 'object' && item.name) return String(item.name);
    return 'CDS_' + String(index + 1).padStart(2, '0');
  }

  function normalizedCdS(cdsList) {
    var list = Array.isArray(cdsList) ? cdsList : (cdsList == null ? [] : [cdsList]);
    return list.map(function (item, index) {
      // 保留 N 与其他字母：含 N 的密码子会被跳过，而不会导致后续密码子移码。
      var raw = getSeq(item)
        .replace(/\s/g, '')
        .toUpperCase()
        .replace(/U/g, 'T')
        .replace(/[^A-Z]/g, '');
      var complete = raw.slice(0, raw.length - (raw.length % 3));
      return { name: getName(item, index), seq: complete };
    });
  }

  function collectCounts(cdsList) {
    var genes = normalizedCdS(cdsList);
    var counts = {};
    ALL_CODONS.forEach(function (codon) { counts[codon] = 0; });
    var total = 0;
    genes.forEach(function (gene) {
      for (var i = 0; i + 3 <= gene.seq.length; i += 3) {
        var codon = gene.seq.slice(i, i + 3);
        if (CODON_META[codon]) {
          counts[codon]++;
          total++;
        }
      }
    });
    return { genes: genes, counts: counts, total: total };
  }

  function rscu(cdsList) {
    var data = collectCounts(cdsList);
    var out = [];
    CODON_GROUPS.forEach(function (group) {
      var groupTotal = 0;
      group.codons.forEach(function (codon) { groupTotal += data.counts[codon]; });
      group.codons.forEach(function (codon) {
        var count = data.counts[codon];
        out.push({
          codon: codon,
          aa: group.aa,
          aaName: group.aaName,
          aaCn: group.aaCn,
          groupIndex: group.index,
          degeneracy: group.degeneracy,
          count: count,
          frequency: data.total ? count / data.total : 0,
          percent: data.total ? (count / data.total) * 100 : 0,
          rscu: groupTotal ? (count * group.degeneracy) / groupTotal : 0
        });
      });
    });
    return out;
  }

  function safeLog(v) {
    return Math.log(Math.max(v, 1e-9));
  }

  /** 每条 CDS 的 CAI（几何平均相对适应度；排除 Met、Trp 与终止密码子）。 */
  function cai(cdsList) {
    var data = collectCounts(cdsList);
    var usage = rscu(cdsList);
    var byCodon = {};
    usage.forEach(function (row) { byCodon[row.codon] = row; });

    var maxRscu = {};
    CODON_GROUPS.forEach(function (group) {
      var max = 0;
      group.codons.forEach(function (codon) {
        if (byCodon[codon].rscu > max) max = byCodon[codon].rscu;
      });
      maxRscu[group.aa] = max;
    });

    return data.genes.map(function (gene) {
      var logs = [];
      var codonCount = 0;
      for (var i = 0; i + 3 <= gene.seq.length; i += 3) {
        var codon = gene.seq.slice(i, i + 3);
        var meta = CODON_META[codon];
        if (!meta) continue;
        codonCount++;
        if (meta.aa === '*' || meta.aa === 'M' || meta.aa === 'W') continue;
        var groupMax = maxRscu[meta.aa] || 0;
        var weight = groupMax > 0 ? byCodon[codon].rscu / groupMax : 0;
        logs.push(safeLog(weight));
      }
      return {
        name: gene.name,
        cai: logs.length ? Math.exp(logs.reduce(function (a, b) { return a + b; }, 0) / logs.length) : 0,
        codons: codonCount,
        gc3s: gc3s([gene])
      };
    });
  }

  /** Wright 的有效密码子数 ENC（越接近 61 表示同义密码子使用越平均）。 */
  function enc(cdsList) {
    var data = collectCounts(cdsList);
    if (!data.total) return 0;
    var fSum = { 2: 0, 3: 0, 4: 0, 6: 0 };
    var fCount = { 2: 0, 3: 0, 4: 0, 6: 0 };

    CODON_GROUPS.forEach(function (group) {
      if (group.degeneracy === 1 || group.aa === '*') return;
      var n = 0;
      group.codons.forEach(function (codon) { n += data.counts[codon]; });
      if (n <= 1) return;
      var sumSq = 0;
      group.codons.forEach(function (codon) {
        var p = data.counts[codon] / n;
        sumSq += p * p;
      });
      var F = (n * sumSq - 1) / (n - 1);
      if (F < 0) F = 0;
      if (fSum[group.degeneracy] == null) {
        fSum[group.degeneracy] = 0;
        fCount[group.degeneracy] = 0;
      }
      fSum[group.degeneracy] += F;
      fCount[group.degeneracy]++;
    });

    var value = 2;
    var weights = { 2: 9, 3: 1, 4: 5, 6: 3 };
    var keys = [2, 3, 4, 6];
    for (var i = 0; i < keys.length; i++) {
      var k = keys[i];
      if (!fCount[k]) continue;
      var avgF = fSum[k] / fCount[k];
      if (avgF <= 1e-12) return 61;
      value += weights[k] / avgF;
    }
    // Wright 的理论取值范围为 [20, 61]；对于极短或组成偏斜的 CDS，
    // 平均 F 会导致公式越界，这里按理论刻度收束，避免 UI 刻度尺失真。
    return Math.max(20, Math.min(61, value));
  }

  /** GC3s：同义第三位中 G/C 的比例，终止密码子不计。 */
  function gc3s(cdsList) {
    var genes = normalizedCdS(cdsList);
    var gc = 0;
    var total = 0;
    genes.forEach(function (gene) {
      for (var i = 0; i + 3 <= gene.seq.length; i += 3) {
        var codon = gene.seq.slice(i, i + 3);
        var meta = CODON_META[codon];
        if (!meta || meta.aa === '*') continue;
        total++;
        if (codon.charAt(2) === 'G' || codon.charAt(2) === 'C') gc++;
      }
    });
    return total ? gc / total : 0;
  }

  /** Wright 的 ENC 期望曲线（用户给定公式）：2 + s + 29/(s^2 + (1-s)^2)。 */
  function encExpected(gc3sValue) {
    var s = Math.max(0, Math.min(1, Number(gc3sValue) || 0));
    var denom = s * s + (1 - s) * (1 - s);
    if (denom <= 0) return 61;
    return 2 + s + 29 / denom;
  }

  function analyze(cdsList) {
    var usage = rscu(cdsList);
    var data = collectCounts(cdsList);
    var perCds = data.genes.map(function (gene) {
      return {
        name: gene.name,
        length: gene.seq.length,
        codonCount: gene.seq.length / 3,
        enc: enc([gene]),
        gc3s: gc3s([gene])
      };
    });
    return {
      cdsCount: data.genes.length,
      codonCount: data.total,
      rscu: usage,
      enc: enc(cdsList),
      gc3s: gc3s(cdsList),
      cai: cai(cdsList),
      perCds: perCds
    };
  }

  NS.codon = {
    CODON_GROUPS: CODON_GROUPS,
    ALL_CODONS: ALL_CODONS,
    rscu: rscu,
    cai: cai,
    enc: enc,
    gc3s: gc3s,
    encExpected: encExpected,
    analyze: analyze,
    countCodons: function (list) {
      var d = collectCounts(list);
      return { counts: d.counts, total: d.total, genes: d.genes };
    },
    normalizeCds: normalizedCdS
  };
})(typeof globalThis !== 'undefined' ? globalThis : this);
