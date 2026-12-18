(function (root) {
  'use strict';

  var NS = root.SeqCore = root.SeqCore || {};

  var CODON_TABLE = {
    TTT: 'F', TTC: 'F', TTA: 'L', TTG: 'L',
    CTT: 'L', CTC: 'L', CTA: 'L', CTG: 'L',
    ATT: 'I', ATC: 'I', ATA: 'I', ATG: 'M',
    GTT: 'V', GTC: 'V', GTA: 'V', GTG: 'V',
    TCT: 'S', TCC: 'S', TCA: 'S', TCG: 'S',
    CCT: 'P', CCC: 'P', CCA: 'P', CCG: 'P',
    ACT: 'T', ACC: 'T', ACA: 'T', ACG: 'T',
    GCT: 'A', GCC: 'A', GCA: 'A', GCG: 'A',
    TAT: 'Y', TAC: 'Y', TAA: '*', TAG: '*',
    CAT: 'H', CAC: 'H', CAA: 'Q', CAG: 'Q',
    AAT: 'N', AAC: 'N', AAA: 'K', AAG: 'K',
    GAT: 'D', GAC: 'D', GAA: 'E', GAG: 'E',
    TGT: 'C', TGC: 'C', TGA: '*', TGG: 'W',
    CGT: 'R', CGC: 'R', CGA: 'R', CGG: 'R',
    AGT: 'S', AGC: 'S', AGA: 'R', AGG: 'R',
    GGT: 'G', GGC: 'G', GGA: 'G', GGG: 'G'
  };

  var AA_NAMES = {
    A: 'Ala', R: 'Arg', N: 'Asn', D: 'Asp', C: 'Cys',
    Q: 'Gln', E: 'Glu', G: 'Gly', H: 'His', I: 'Ile',
    L: 'Leu', K: 'Lys', M: 'Met', F: 'Phe', P: 'Pro',
    S: 'Ser', T: 'Thr', W: 'Trp', Y: 'Tyr', V: 'Val',
    '*': 'Stop'
  };

  var AA_CN = {
    A: '丙氨酸', R: '精氨酸', N: '天冬酰胺', D: '天冬氨酸', C: '半胱氨酸',
    Q: '谷氨酰胺', E: '谷氨酸', G: '甘氨酸', H: '组氨酸', I: '异亮氨酸',
    L: '亮氨酸', K: '赖氨酸', M: '甲硫氨酸', F: '苯丙氨酸', P: '脯氨酸',
    S: '丝氨酸', T: '苏氨酸', W: '色氨酸', Y: '酪氨酸', V: '缬氨酸',
    '*': '终止'
  };

  var COMPLEMENT = {
    A: 'T', T: 'A', U: 'A', G: 'C', C: 'G',
    R: 'Y', Y: 'R', K: 'M', M: 'K', B: 'V', V: 'B',
    D: 'H', H: 'D', S: 'S', W: 'W', N: 'N'
  };

  var START_CODONS = { ATG: true, GTG: true, TTG: true };
  var STOP_CODONS = { TAA: true, TAG: true, TGA: true };

  function cleanSeq(seq) {
    return String(seq == null ? '' : seq)
      .replace(/[\s\d]/g, '')
      .toUpperCase()
      .replace(/U/g, 'T');
  }

  function isCanonical(ch) {
    return ch === 'A' || ch === 'T' || ch === 'G' || ch === 'C';
  }

  /**
   * 解析 FASTA。支持多记录、; 或 # 注释行、空行、大小写与 RNA(U -> T)。
   * 返回 [{ name, desc, seq }]；若存在非注释内容但不在 header 下则抛出错误。
   */
  function parseFasta(text) {
    var src = String(text == null ? '' : text).replace(/^\uFEFF/, '');
    var lines = src.split(/\r?\n/);
    var records = [];
    var current = null;
    var autoIndex = 0;

    for (var k = 0; k < lines.length; k++) {
      var raw = lines[k];
      var line = raw.trim();
      if (!line) continue;
      if (line.charAt(0) === ';' || line.charAt(0) === '#') continue;

      if (line.charAt(0) === '>') {
        var header = line.slice(1).trim();
        var parts = header.split(/\s+/);
        var name = parts.shift() || ('sequence_' + (++autoIndex));
        current = {
          name: name,
          desc: parts.join(' '),
          seq: ''
        };
        records.push(current);
      } else {
        if (!current) {
          throw new Error('FASTA 格式错误：第 ' + (k + 1) + ' 行缺少 ">" 标题行');
        }
        current.seq += cleanSeq(line).replace(/[^A-Z\-.*?]/g, '');
      }
    }

    for (var r = 0; r < records.length; r++) {
      if (!records[r].seq) {
        throw new Error('FASTA 格式错误：序列 "' + records[r].name + '" 没有碱基内容');
      }
    }
    return records;
  }

  function composition(seq) {
    var s = cleanSeq(seq);
    var c = { A: 0, T: 0, G: 0, C: 0, N: 0, other: 0, total: s.length, length: s.length };
    for (var i = 0; i < s.length; i++) {
      var ch = s.charAt(i);
      if (ch === 'A') c.A++;
      else if (ch === 'T') c.T++;
      else if (ch === 'G') c.G++;
      else if (ch === 'C') c.C++;
      else if (ch === '-') c.other++;
      else c.N++;
    }
    c.canonical = c.A + c.T + c.G + c.C;
    c.gc = c.G + c.C;
    return c;
  }

  /** GC 含量百分数；N 与 gap 不计入分母。 */
  function gcContent(seq) {
    var c = composition(seq);
    if (!c.canonical) return 0;
    return (c.gc / c.canonical) * 100;
  }

  function windows(seq, win, step) {
    var s = cleanSeq(seq);
    var size = Math.max(1, Math.floor(Number(win) || 20));
    var stride = Math.max(1, Math.floor(Number(step) || size));
    var out = [];
    for (var start = 0; start < s.length; start += stride) {
      var end = Math.min(s.length, start + size);
      var sub = s.slice(start, end);
      var c = composition(sub);
      var gcPair = c.G + c.C;
      var atPair = c.A + c.T;
      out.push({
        start: start + 1,
        end: end,
        phase: gcPair ? ((c.G - c.C) / gcPair) : 0,
        gc: c.canonical ? (c.gc / c.canonical) * 100 : 0,
        at: atPair ? ((c.A - c.T) / atPair) : 0
      });
      if (start + size >= s.length) break;
    }
    return out;
  }

  /**
   * 滑窗 GC 轨道，返回 [{start,end,gc,skew,atSkew}]，坐标 1-based。
   * step 省略时窗口互不重叠；UI 使用窗口长度 / 4 的步长绘制更平滑的曲线。
   */
  function gcSkewTrack(seq, win, step) {
    var w = windows(seq, win, step);
    return w.map(function (p) {
      return { start: p.start, end: p.end, gc: p.gc, skew: p.phase, atSkew: p.at };
    });
  }

  function atSkewTrack(seq, win, step) {
    var w = windows(seq, win, step);
    return w.map(function (p) {
      return { start: p.start, end: p.end, skew: p.at };
    });
  }

  /**
   * 两种经典熔点近似：
   * Wallace: 2*(A+T) + 4*(G+C) ℃（仅适用于约 14 bp 以内的短引物）
   * GC 法: 64.9 + 41*(GC - 16.4)/N ℃
   * 超出 Wallace 适用范围时 wallaceApplicable 为 false，界面显示“不适用”，
   * 避免对长片段给出没有意义的数值。
   */
  function meltingTemp(seq) {
    var c = composition(seq);
    var n = c.canonical;
    var wallace = 2 * (c.A + c.T) + 4 * (c.G + c.C);
    var gc = n ? 64.9 + 41 * (c.gc - 16.4) / n : 0;
    return {
      wallace: wallace,
      wallaceApplicable: n > 0 && n <= 14,
      gc: gc,
      gcPercent: n ? (c.gc / n) * 100 : 0,
      length: n
    };
  }

  function revComp(seq) {
    var s = String(seq == null ? '' : seq).toUpperCase().replace(/U/g, 'T');
    var out = [];
    for (var i = s.length - 1; i >= 0; i--) {
      var ch = s.charAt(i);
      out.push(COMPLEMENT[ch] || ch);
    }
    return out.join('');
  }

  /** frame 以 0 为起点（0/1/2），负链请先 revComp。保留终止符 *。 */
  function translate(seq, frame) {
    var s = cleanSeq(seq);
    var f = Number(frame) || 0;
    f = ((Math.floor(f) % 3) + 3) % 3;
    var out = [];
    for (var i = f; i + 3 <= s.length; i += 3) {
      var codon = s.slice(i, i + 3);
      var aa = CODON_TABLE[codon];
      out.push(aa || 'X');
    }
    return out.join('');
  }

  function sortOrfs(a, b) {
    if (a.strand !== b.strand) return a.strand === '+' ? -1 : 1;
    if (a.frame !== b.frame) return a.frame - b.frame;
    if (a.start !== b.start) return a.start - b.start;
    return a.end - b.end;
  }

  /**
   * 六框 ORF 扫描。opts:
   *   minLen / minAa : 最小 ORF 的 aa 长度（不含终止符），默认 0
   *   requireATG     : 仅接受 ATG 起始；false 时接受 ATG/GTG/TTG
   * 返回 [{frame,strand,start,end,len,aaLen,startCodon,stopCodon,protein}]。
   * start/end 为原序列 1-based 坐标；负链 start > end。
   */
  function findOrfs(seq, opts) {
    opts = opts || {};
    var minAa = opts.minAa != null ? Number(opts.minAa) : (opts.minLen != null ? Number(opts.minLen) : 0);
    if (!isFinite(minAa) || minAa < 0) minAa = 0;
    var requireATG = opts.requireATG !== false;
    var source = cleanSeq(seq);
    var orfs = [];
    var strands = [
      { strand: '+', work: source },
      { strand: '-', work: revComp(source) }
    ];

    for (var si = 0; si < strands.length; si++) {
      var strand = strands[si].strand;
      var work = strands[si].work;
      for (var frame = 1; frame <= 3; frame++) {
        var offset = frame - 1;
        for (var p = offset; p + 3 <= work.length; p += 3) {
          var startCodon = work.slice(p, p + 3);
          var eligible = requireATG ? startCodon === 'ATG' : !!START_CODONS[startCodon];
          if (!eligible) continue;

          for (var q = p + 3; q + 3 <= work.length; q += 3) {
            var stopCodon = work.slice(q, q + 3);
            if (!STOP_CODONS[stopCodon]) continue;

            var protein = translate(work.slice(p, q), 0);
            var aaLen = protein.length;
            if (aaLen < minAa) break;

            var start1, end1;
            if (strand === '+') {
              start1 = p + 1;
              end1 = q + 3;
            } else {
              start1 = source.length - p;
              end1 = source.length - (q + 3) + 1;
            }
            orfs.push({
              frame: frame,
              strand: strand,
              start: start1,
              end: end1,
              len: q + 3 - p,
              aaLen: aaLen,
              startCodon: startCodon,
              stopCodon: stopCodon,
              protein: protein
            });
            break;
          }
        }
      }
    }
    orfs.sort(sortOrfs);
    return orfs;
  }

  /** 双链 DNA 分子量近似（Da，无钠盐校正）。N 碱基不参与计算。 */
  function molecularWeight(seq) {
    var c = composition(seq);
    var ss = c.A * 313.21 + c.T * 304.2 + c.G * 329.21 + c.C * 289.18;
    if (!c.canonical) return 0;
    return 2 * ss - 61.96;
  }

  function gc3(seq) {
    var s = cleanSeq(seq);
    var gc = 0;
    var n = 0;
    for (var i = 2; i < s.length; i += 3) {
      var ch = s.charAt(i);
      if (ch === 'A' || ch === 'T' || ch === 'G' || ch === 'C') {
        n++;
        if (ch === 'G' || ch === 'C') gc++;
      }
    }
    return n ? (gc / n) * 100 : 0;
  }

  NS.seq = {
    CODON_TABLE: CODON_TABLE,
    AA_NAMES: AA_NAMES,
    AA_CN: AA_CN,
    START_CODONS: START_CODONS,
    STOP_CODONS: STOP_CODONS,
    cleanSeq: cleanSeq,
    isCanonical: isCanonical,
    parseFasta: parseFasta,
    composition: composition,
    gcContent: gcContent,
    gcSkewTrack: gcSkewTrack,
    atSkewTrack: atSkewTrack,
    meltingTemp: meltingTemp,
    revComp: revComp,
    translate: translate,
    findOrfs: findOrfs,
    molecularWeight: molecularWeight,
    gc3: gc3
  };

  // 便于在 Node 测试与经典脚本中直接取用
  NS.Seq = NS.seq;
})(typeof globalThis !== 'undefined' ? globalThis : this);
