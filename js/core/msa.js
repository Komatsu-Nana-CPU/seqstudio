(function (root) {
  'use strict';

  var NS = root.SeqCore = root.SeqCore || {};

  function clean(seq) {
    return String(seq == null ? '' : seq)
      .replace(/\s/g, '')
      .toUpperCase()
      .replace(/U/g, 'T');
  }

  function normalizeRecords(records) {
    var list = Array.isArray(records) ? records : [];
    return list.map(function (record, index) {
      if (typeof record === 'string') {
        return { name: 'sequence_' + (index + 1), seq: clean(record) };
      }
      return {
        name: record && record.name ? String(record.name) : 'sequence_' + (index + 1),
        seq: clean(record && record.seq)
      };
    });
  }

  function pairScore(a, b, score) {
    var result = NS.align.needlemanWunsch(a, b, score);
    return result.score;
  }

  /**
   * 中心星多序列比对。
   * 返回 { centerName, centerIndex, aligned:[{name,seq}], length }。
   * 所有 aligned[i].seq 等长；对齐是分别对中心序列做全局比对后合并 gap 列的结果。
   */
  function centerStar(records, score) {
    var recs = normalizeRecords(records);
    if (!recs.length) {
      return { centerName: null, centerIndex: -1, aligned: [], length: 0 };
    }
    if (recs.length === 1) {
      return {
        centerName: recs[0].name,
        centerIndex: 0,
        aligned: [{ name: recs[0].name, seq: recs[0].seq }],
        length: recs[0].seq.length
      };
    }

    var pair = [];
    var totals = new Array(recs.length);
    for (var i = 0; i < recs.length; i++) {
      pair[i] = [];
      totals[i] = 0;
    }
    for (var a = 0; a < recs.length; a++) {
      pair[a][a] = 0;
      for (var b = a + 1; b < recs.length; b++) {
        var s = pairScore(recs[a].seq, recs[b].seq, score);
        pair[a][b] = s;
        pair[b][a] = s;
        totals[a] += s;
        totals[b] += s;
      }
    }

    var center = 0;
    for (var c = 1; c < recs.length; c++) {
      if (totals[c] > totals[center]) center = c;
    }
    var centerSeq = recs[center].seq;

    // 每条序列相对中心序列的插入片段，按中心序列边界 0..L 存放。
    // rows 保持输入顺序，中心序列只是带特殊标记的一行。
    var rows = new Array(recs.length);
    rows[center] = {
      name: recs[center].name,
      inserts: new Array(centerSeq.length + 1).fill(''),
      bases: centerSeq.split('')
    };

    for (var r = 0; r < recs.length; r++) {
      if (r === center) continue;
      var pairwise = NS.align.needlemanWunsch(centerSeq, recs[r].seq, score);
      var alignedCenter = pairwise.alignedA;
      var alignedOther = pairwise.alignedB;
      var inserts = new Array(centerSeq.length + 1).fill('');
      var bases = new Array(centerSeq.length).fill('-');
      var boundary = 0;
      for (var col = 0; col < alignedCenter.length; col++) {
        if (alignedCenter.charAt(col) === '-') {
          var otherChar = alignedOther.charAt(col);
          if (otherChar !== '-') inserts[boundary] += otherChar;
        } else {
          bases[boundary] = alignedOther.charAt(col);
          boundary++;
        }
      }
      rows[r] = { name: recs[r].name, inserts: inserts, bases: bases };
    }

    var rendered = rows.map(function () { return ''; });
    for (var pos = 0; pos <= centerSeq.length; pos++) {
      var maxInsert = 0;
      for (var q = 0; q < rows.length; q++) {
        if (rows[q].inserts[pos].length > maxInsert) maxInsert = rows[q].inserts[pos].length;
      }
      if (maxInsert) {
        for (var q2 = 0; q2 < rows.length; q2++) {
          rendered[q2] += rows[q2].inserts[pos] + '-'.repeat(maxInsert - rows[q2].inserts[pos].length);
        }
      }
      if (pos < centerSeq.length) {
        for (var q3 = 0; q3 < rows.length; q3++) {
          rendered[q3] += rows[q3].bases[pos] || '-';
        }
      }
    }

    return {
      centerName: recs[center].name,
      centerIndex: center,
      aligned: rows.map(function (row, index) {
        return { name: row.name, seq: rendered[index] };
      }),
      length: rendered[0].length
    };
  }

  NS.msa = {
    centerStar: centerStar
  };
})(typeof globalThis !== 'undefined' ? globalThis : this);
