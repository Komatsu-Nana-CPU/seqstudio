(function (root) {
  'use strict';

  var NS = root.SeqCore = root.SeqCore || {};
  var MAX_LEN = 2000;
  var NEG = -1000000000;
  var clock = (typeof performance !== 'undefined' && performance.now)
    ? function () { return performance.now(); }
    : function () { return Date.now(); };

  function normalize(seq) {
    return String(seq == null ? '' : seq)
      .replace(/\s/g, '')
      .toUpperCase()
      .replace(/U/g, 'T');
  }

  function validate(a, b) {
    if (a.length > MAX_LEN || b.length > MAX_LEN) {
      throw new Error('序列长度超过 ' + MAX_LEN + ' bp 上限，无法构建完整动态规划矩阵');
    }
  }

  function scoreOptions(score) {
    score = score || {};
    return {
      match: num(score.match, 1),
      mismatch: num(score.mismatch, -1),
      gap: num(score.gap, -1)
    };
  }

  function num(value, fallback) {
    var n = Number(value);
    return isFinite(n) ? n : fallback;
  }

  function elapsed(start) {
    return Math.round((clock() - start) * 100) / 100;
  }

  function previousCell(i, j) {
    return { i: i, j: j };
  }

  /** 全局比对 Needleman-Wunsch，返回完整打分矩阵与 traceback 方向。 */
  function needlemanWunsch(a, b, score) {
    a = normalize(a);
    b = normalize(b);
    validate(a, b);
    var started = clock();
    var s = scoreOptions(score);
    var n = a.length;
    var m = b.length;
    var stride = m + 1;
    var size = (n + 1) * stride;
    var matrix = new Int32Array(size);
    var dirs = new Uint8Array(size); // 1 对角, 2 上, 3 左
    var i, j, idx;

    for (j = 1; j <= m; j++) {
      matrix[j] = matrix[j - 1] + s.gap;
      dirs[j] = 3;
    }
    for (i = 1; i <= n; i++) {
      matrix[i * stride] = matrix[(i - 1) * stride] + s.gap;
      dirs[i * stride] = 2;
    }

    for (i = 1; i <= n; i++) {
      var ca = a.charAt(i - 1);
      for (j = 1; j <= m; j++) {
        idx = i * stride + j;
        var diag = matrix[idx - stride - 1] + (ca === b.charAt(j - 1) ? s.match : s.mismatch);
        var up = matrix[idx - stride] + s.gap;
        var left = matrix[idx - 1] + s.gap;
        var best = diag;
        var dir = 1; // 平手时优先对角，结果更稳定
        if (up > best) { best = up; dir = 2; }
        if (left > best) { best = left; dir = 3; }
        matrix[idx] = best;
        dirs[idx] = dir;
      }
    }

    var i2 = n;
    var j2 = m;
    var revA = [];
    var revB = [];
    var revPath = [{ i: i2, j: j2 }];
    while (i2 > 0 || j2 > 0) {
      idx = i2 * stride + j2;
      var dir2 = dirs[idx];
      if (i2 > 0 && j2 > 0 && dir2 === 1) {
        revA.push(a.charAt(i2 - 1));
        revB.push(b.charAt(j2 - 1));
        i2--; j2--;
      } else if (i2 > 0 && (j2 === 0 || dir2 === 2)) {
        revA.push(a.charAt(i2 - 1));
        revB.push('-');
        i2--;
      } else {
        revA.push('-');
        revB.push(b.charAt(j2 - 1));
        j2--;
      }
      revPath.push({ i: i2, j: j2 });
    }
    revA.reverse();
    revB.reverse();
    revPath.reverse();

    return {
      method: 'needlemanWunsch',
      score: matrix[n * stride + m],
      alignedA: revA.join(''),
      alignedB: revB.join(''),
      path: revPath,
      matrix: matrix,
      directions: dirs,
      rows: n + 1,
      cols: m + 1,
      elapsedMs: elapsed(started)
    };
  }

  /** 局部比对 Smith-Waterman；matrix 中保留了所有局部得分。 */
  function smithWaterman(a, b, score) {
    a = normalize(a);
    b = normalize(b);
    validate(a, b);
    var started = clock();
    var s = scoreOptions(score);
    var n = a.length;
    var m = b.length;
    var stride = m + 1;
    var size = (n + 1) * stride;
    var matrix = new Int32Array(size);
    var dirs = new Uint8Array(size);
    var bestScore = 0;
    var bestI = 0;
    var bestJ = 0;

    for (var i = 1; i <= n; i++) {
      var ca = a.charAt(i - 1);
      for (var j = 1; j <= m; j++) {
        var idx = i * stride + j;
        var diag = matrix[idx - stride - 1] + (ca === b.charAt(j - 1) ? s.match : s.mismatch);
        var up = matrix[idx - stride] + s.gap;
        var left = matrix[idx - 1] + s.gap;
        var best = 0;
        var dir = 0;
        if (diag > best) { best = diag; dir = 1; }
        if (up > best) { best = up; dir = 2; }
        if (left > best) { best = left; dir = 3; }
        matrix[idx] = best;
        dirs[idx] = dir;
        if (best > bestScore) {
          bestScore = best;
          bestI = i;
          bestJ = j;
        }
      }
    }

    var i2 = bestI;
    var j2 = bestJ;
    var revA = [];
    var revB = [];
    var revPath = [{ i: i2, j: j2 }];
    while (i2 > 0 && j2 > 0) {
      var idx2 = i2 * stride + j2;
      if (matrix[idx2] <= 0) break;
      var d = dirs[idx2];
      if (d === 1) {
        revA.push(a.charAt(i2 - 1));
        revB.push(b.charAt(j2 - 1));
        i2--; j2--;
      } else if (d === 2) {
        revA.push(a.charAt(i2 - 1));
        revB.push('-');
        i2--;
      } else if (d === 3) {
        revA.push('-');
        revB.push(b.charAt(j2 - 1));
        j2--;
      } else {
        break;
      }
      revPath.push({ i: i2, j: j2 });
    }
    revA.reverse();
    revB.reverse();
    revPath.reverse();

    return {
      method: 'smithWaterman',
      score: bestScore,
      alignedA: revA.join(''),
      alignedB: revB.join(''),
      path: revPath,
      matrix: matrix,
      directions: dirs,
      rows: n + 1,
      cols: m + 1,
      start: { i: i2, j: j2 },
      end: { i: bestI, j: bestJ },
      elapsedMs: elapsed(started)
    };
  }

  /**
   * Gotoh 仿射空位比对。gapOpen/gapExtend 为负值罚分；
   * 长度 k 的空位总代价为 gapOpen + (k - 1) * gapExtend。
   * matrix 存每个格点三个状态中的最高分。
   */
  function gotohAffine(a, b, score) {
    a = normalize(a);
    b = normalize(b);
    validate(a, b);
    var started = clock();
    score = score || {};
    var s = {
      match: num(score.match, 1),
      mismatch: num(score.mismatch, -1),
      open: num(score.gapOpen != null ? score.gapOpen : score.open, -3),
      extend: num(score.gapExtend != null ? score.gapExtend : score.extend, -1)
    };
    var n = a.length;
    var m = b.length;
    var stride = m + 1;
    var size = (n + 1) * stride;
    var matrix = new Int32Array(size);
    var traces = new Uint8Array(size); // 2-bit: M前驱 | X前驱 | Y前驱

    function pack(mCode, xCode, yCode) {
      return (mCode & 3) | ((xCode & 3) << 2) | ((yCode & 3) << 4);
    }

    // 第 0 行：M(0,0)=0，其余 M 为不可达；Y 为开头的空位。
    var prevM = new Int32Array(m + 1);
    var prevX = new Int32Array(m + 1);
    var prevY = new Int32Array(m + 1);
    prevM.fill(NEG);
    prevX.fill(NEG);
    prevY.fill(NEG);
    prevM[0] = 0;
    matrix[0] = 0;
    for (var j = 1; j <= m; j++) {
      prevY[j] = s.open + (j - 1) * s.extend;
      matrix[j] = prevY[j];
      traces[j] = pack(0, 0, j === 1 ? 1 : 3);
    }

    for (var i = 1; i <= n; i++) {
      var curM = new Int32Array(m + 1);
      var curX = new Int32Array(m + 1);
      var curY = new Int32Array(m + 1);
      curM.fill(NEG);
      curX.fill(NEG);
      curY.fill(NEG);

      // 第 0 列：只能由 X 状态构成。
      if (i === 1) {
        curX[0] = s.open;
        traces[i * stride] = pack(0, 1, 0);
      } else {
        curX[0] = prevX[0] + s.extend;
        traces[i * stride] = pack(0, 2, 0);
      }
      matrix[i * stride] = curX[0];

      var ca = a.charAt(i - 1);
      for (var j2 = 1; j2 <= m; j2++) {
        var idx = i * stride + j2;
        var subst = ca === b.charAt(j2 - 1) ? s.match : s.mismatch;

        var fromM = prevM[j2 - 1];
        var fromX = prevX[j2 - 1];
        var fromY = prevY[j2 - 1];
        var bestPrev = fromM;
        var mCode = 1;
        if (fromX > bestPrev) { bestPrev = fromX; mCode = 2; }
        if (fromY > bestPrev) { bestPrev = fromY; mCode = 3; }
        curM[j2] = bestPrev <= NEG / 2 ? NEG : bestPrev + subst;

        var openX = prevM[j2] <= NEG / 2 ? NEG : prevM[j2] + s.open;
        var extX = prevX[j2] <= NEG / 2 ? NEG : prevX[j2] + s.extend;
        var xCode;
        if (openX >= extX) {
          curX[j2] = openX; xCode = 1;
        } else {
          curX[j2] = extX; xCode = 2;
        }

        var openY = curM[j2 - 1] <= NEG / 2 ? NEG : curM[j2 - 1] + s.open;
        var extY = curY[j2 - 1] <= NEG / 2 ? NEG : curY[j2 - 1] + s.extend;
        var yCode;
        if (openY >= extY) {
          curY[j2] = openY; yCode = 1;
        } else {
          curY[j2] = extY; yCode = 3;
        }

        var best = curM[j2];
        if (curX[j2] > best) best = curX[j2];
        if (curY[j2] > best) best = curY[j2];
        matrix[idx] = best;
        traces[idx] = pack(mCode, xCode, yCode);
      }

      prevM = curM;
      prevX = curX;
      prevY = curY;
    }

    var finalM = prevM[m];
    var finalX = prevX[m];
    var finalY = prevY[m];
    var finalScore = finalM;
    var finalState = 1;
    if (finalX > finalScore) { finalScore = finalX; finalState = 2; }
    if (finalY > finalScore) { finalScore = finalY; finalState = 3; }
    var state = finalState;

    var i3 = n;
    var j3 = m;
    var revA = [];
    var revB = [];
    var revPath = [{ i: i3, j: j3 }];
    while (i3 > 0 || j3 > 0) {
      if (i3 === 0) {
        revA.push('-');
        revB.push(b.charAt(j3 - 1));
        j3--;
        revPath.push({ i: 0, j: j3 });
        continue;
      }
      if (j3 === 0) {
        revA.push(a.charAt(i3 - 1));
        revB.push('-');
        i3--;
        revPath.push({ i: i3, j: 0 });
        continue;
      }
      var idx3 = i3 * stride + j3;
      var packed = traces[idx3];
      if (state === 1) {
        revA.push(a.charAt(i3 - 1));
        revB.push(b.charAt(j3 - 1));
        state = packed & 3;
        i3--; j3--;
      } else if (state === 2) {
        revA.push(a.charAt(i3 - 1));
        revB.push('-');
        state = (packed >> 2) & 3;
        i3--;
      } else {
        revA.push('-');
        revB.push(b.charAt(j3 - 1));
        state = (packed >> 4) & 3;
        j3--;
      }
      if (state < 1 || state > 3) state = 1;
      revPath.push({ i: i3, j: j3 });
    }
    revA.reverse();
    revB.reverse();
    revPath.reverse();

    return {
      method: 'gotohAffine',
      score: finalScore,
      alignedA: revA.join(''),
      alignedB: revB.join(''),
      path: revPath,
      matrix: matrix,
      traces: traces,
      rows: n + 1,
      cols: m + 1,
      endState: finalState,
      gapOpen: s.open,
      gapExtend: s.extend,
      elapsedMs: elapsed(started)
    };
  }

  /** 比对结果统计，UI 与导出共用。 */
  function summarizeAlignment(result) {
    if (!result) return null;
    var a = result.alignedA || '';
    var b = result.alignedB || '';
    var matches = 0;
    var gaps = 0;
    for (var i = 0; i < Math.max(a.length, b.length); i++) {
      var ca = a.charAt(i);
      var cb = b.charAt(i);
      if (ca === '-' || cb === '-') gaps++;
      else if (ca === cb) matches++;
    }
    return {
      score: result.score,
      identity: a.length ? (matches / a.length) * 100 : 0,
      alignedLength: a.length,
      gaps: gaps,
      elapsedMs: result.elapsedMs
    };
  }

  NS.align = {
    MAX_LEN: MAX_LEN,
    needlemanWunsch: needlemanWunsch,
    smithWaterman: smithWaterman,
    gotohAffine: gotohAffine,
    summarizeAlignment: summarizeAlignment
  };
  NS.align.NW = needlemanWunsch;
  NS.align.SW = smithWaterman;
  NS.align.Gotoh = gotohAffine;
})(typeof globalThis !== 'undefined' ? globalThis : this);
