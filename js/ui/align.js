(function (root) {
  'use strict';

  var UI = root.SeqUI = root.SeqUI || {};
  var Core = root.SeqCore;
  var A = Core.align;

    var HEAT = ['#070b12', '#09111f', '#0b182c', '#0e223e', '#122f53', '#183f6c', '#225389', '#2e6ba6', '#4c9bd6'];
  var METHOD_LABELS = {
    nw: 'Needleman-Wunsch · 全局',
    sw: 'Smith-Waterman · 局部',
    gotoh: 'Gotoh · 仿射空位'
  };

  function alignmentBlocks(result, nameA, nameB) {
    var aa = result.alignedA;
    var bb = result.alignedB;
    var total = aa.length;
    var offsetA = result.start ? result.start.i : 0;
    var offsetB = result.start ? result.start.j : 0;
    var blocks = [];
    var usedA = 0;
    var usedB = 0;

    for (var start = 0; start < total; start += 60) {
      var end = Math.min(total, start + 60);
      var countA = 0;
      var countB = 0;
      var mismatches = 0;
      var matchCount = 0;
      var charsA = [];
      var charsB = [];
      var consensus = [];

      for (var k = start; k < end; k++) {
        var ca = aa.charAt(k);
        var cb = bb.charAt(k);
        var cls = '';
        if (ca === '-' || cb === '-') cls = ' gap';
        else if (ca !== cb) cls = ' mismatch';
        if (ca !== '-') countA++;
        if (cb !== '-') countB++;
        if (ca !== '-' && cb !== '-') {
          if (ca === cb) { matchCount++; consensus.push('<span class="cons-ch same">|</span>'); }
          else { mismatches++; consensus.push('<span class="cons-ch diff">·</span>'); }
        } else {
          consensus.push('<span class="cons-ch gapmark">&nbsp;</span>');
        }
        charsA.push('<span class="aln-ch' + cls + '">' + UI.util.esc(ca) + '</span>');
        charsB.push('<span class="aln-ch' + cls + '">' + UI.util.esc(cb) + '</span>');
      }

      var startA = usedA + 1;
      var endA = usedA + countA;
      var startB = usedB + 1;
      var endB = usedB + countB;
      usedA += countA;
      usedB += countB;

      var seqRangeA = countA ? (offsetA + startA) + '–' + (offsetA + endA) : '—';
      var seqRangeB = countB ? (offsetB + startB) + '–' + (offsetB + endB) : '—';

      blocks.push(
        '<div class="aln-block">' +
          '<div class="aln-block__head"><strong>比对列 ' + (start + 1) + '–' + end + '</strong>' +
            '<span>一致 ' + matchCount + ' · 错配 ' + mismatches + '</span></div>' +
          '<div class="aln-row">' +
            '<span class="aln-name" title="' + UI.util.esc(nameA) + '">' + UI.util.esc(nameA) + '</span>' +
            '<span class="aln-seq-chars">' + charsA.join('') + '</span>' +
            '<span class="aln-range" title="原序列残基坐标">' + seqRangeA + '</span>' +
          '</div>' +
          '<div class="aln-row aln-row--consensus">' +
            '<span></span><span class="aln-consensus">' + consensus.join('') + '</span><span></span>' +
          '</div>' +
          '<div class="aln-row">' +
            '<span class="aln-name" title="' + UI.util.esc(nameB) + '">' + UI.util.esc(nameB) + '</span>' +
            '<span class="aln-seq-chars">' + charsB.join('') + '</span>' +
            '<span class="aln-range" title="原序列残基坐标">' + seqRangeB + '</span>' +
          '</div>' +
        '</div>'
      );
    }
    return blocks.join('');
  }

  function plainText(result, nameA, nameB, method) {
    var lines = [];
    lines.push('SeqStudio 双序列比对');
    lines.push('方法: ' + method);
    lines.push('序列 A: ' + nameA);
    lines.push('序列 B: ' + nameB);
    lines.push('得分: ' + result.score);
    lines.push('');
    var a = result.alignedA;
    var b = result.alignedB;
    for (var start = 0; start < a.length; start += 60) {
      var end = Math.min(a.length, start + 60);
      var blockA = a.slice(start, end);
      var blockB = b.slice(start, end);
      var cons = '';
      for (var k = 0; k < blockA.length; k++) {
        var ca = blockA.charAt(k);
        var cb = blockB.charAt(k);
        cons += (ca === '-' || cb === '-') ? ' ' : (ca === cb ? '|' : '·');
      }
      lines.push(nameA + '  ' + blockA);
      lines.push('          ' + cons);
      lines.push(nameB + '  ' + blockB);
      if (end < a.length) lines.push('');
    }
    return lines.join('\n') + '\n';
  }

  function fasta(result, nameA, nameB, method) {
    function wrap(seq) {
      var out = [];
      for (var i = 0; i < seq.length; i += 60) out.push(seq.slice(i, i + 60));
      return out.join('\n');
    }
    return '>' + nameA + ' 比对结果 | 方法=' + method + ' 得分=' + result.score + '\n' + wrap(result.alignedA) + '\n' +
      '>' + nameB + ' 比对结果 | 方法=' + method + ' 得分=' + result.score + '\n' + wrap(result.alignedB) + '\n';
  }

  function render(container, ctx) {
    var U = UI.util;
    var pool = ctx.getSelectedRecords();
    var dataset = ctx.getDataset();

    if (pool.length < 2) {
      container.innerHTML = '<section class="module">' +
        '<header class="module-head"><div class="module-head__main"><div class="eyebrow">模块 02 / 双序列比对</div>' +
        '<h1 class="title">双序列比对</h1><p class="module-desc">全局、局部与仿射空位比对，含完整动态规划矩阵与回溯路径。</p></div>' +
        '<div class="module-head__side"><div class="module-head__meta"><span class="chip">分析集 ' + pool.length + ' 条</span></div></div></header>' +
        '<div class="empty"><span class="eyebrow">至少两条序列</span><p>至少需要在序列长廊中选择两条序列，才能构建比对。' +
        '当前分析集只有 ' + pool.length + ' 条。</p><button type="button" class="btn btn--solid" id="align-select-all">全选序列</button></div></section>';
      var btnAll = container.querySelector('#align-select-all');
      if (btnAll) btnAll.addEventListener('click', function () { ctx.selectAll(); });
      return {
        destroy: function () { U.hideTip(); }
      };
    }

    var initialA = 0;
    var initialB = pool.length > 1 ? 1 : 0;
    var mode = 'nw';
    var currentResult = null;
    var chart = null;
    var disposed = false;
    var runToken = 0;

    var optionsA = pool.map(function (record, i) {
      return '<option value="' + i + '"' + (i === initialA ? ' selected' : '') + '>' + U.esc(record.name) + ' · ' + U.fmtInt(record.seq.length) + ' bp</option>';
    }).join('');
    var optionsB = pool.map(function (record, i) {
      return '<option value="' + i + '"' + (i === initialB ? ' selected' : '') + '>' + U.esc(record.name) + ' · ' + U.fmtInt(record.seq.length) + ' bp</option>';
    }).join('');

    var truthLine = '';
    if (dataset.truth && dataset.truth.editDistance != null) {
      truthLine = '<div class="data-strip">' +
        '<span class="data-strip__tag">参照</span>' +
        '<div class="data-strip__body"><strong>模拟对照：已知编辑距离 ' + dataset.truth.editDistance + '</strong> · ' +
        '两条序列由同一条 320 bp 祖先经编辑得到（6 替换、3 bp 插入、4 bp 缺失）。比对得分取决于当前打分方案，不等同于最小编辑距离。</div>' +
        '</div>';
    }

    container.innerHTML = [
      '<section class="module module--align">',
      '<header class="module-head">',
        '<div class="module-head__main">',
          '<div class="eyebrow">模块 02 / 双序列比对</div>',
          '<h1 class="title">双序列比对</h1>',
          '<p class="module-desc">Needleman-Wunsch 全局、Smith-Waterman 局部与 Gotoh 仿射空位。完整矩阵同时用于打分热力图与回溯路径。</p>',
        '</div>',
        '<div class="module-head__side">',
          '<div class="module-head__meta">',
            '<span class="chip">' + pool.length + ' 条候选</span>',
            '<span class="chip">矩阵上限 2000 bp</span>',
          '</div>',
          '<div class="module-head__hint">坐标起点为 1 · 完整 DP 回溯</div>',
        '</div>',
      '</header>',
      truthLine,
      '<section class="panel align-params-panel">',
        '<div class="panel-head">',
          '<div class="panel-head__title"><b>比对参数</b><span>参数</span></div>',
          '<div class="panel-head__meta">运行后自动更新矩阵与结果</div>',
        '</div>',
        '<div class="panel-body">',
          '<div class="align-params">',
            '<div class="align-params__primary">',
              '<div class="field"><label class="field__label" for="aln-a">序列 A</label><select class="select" id="aln-a">' + optionsA + '</select></div>',
              '<div class="field"><label class="field__label" for="aln-b">序列 B</label><select class="select" id="aln-b">' + optionsB + '</select></div>',
              '<div class="field field--mode"><span class="field__label">算法</span>',
                '<div class="seg" id="aln-mode" role="group" aria-label="比对算法">',
                  '<button type="button" class="seg__item" data-mode="nw" aria-pressed="true">全局 NW</button>',
                  '<button type="button" class="seg__item" data-mode="sw" aria-pressed="false">局部 SW</button>',
                  '<button type="button" class="seg__item" data-mode="gotoh" aria-pressed="false">仿射 Gotoh</button>',
                '</div>',
              '</div>',
              '<button type="button" class="btn btn--solid btn--run" id="aln-run">运行比对</button>',
            '</div>',
            '<div class="align-params__secondary">',
              '<div class="field"><label class="field__label" for="aln-match">匹配得分</label><input class="input" id="aln-match" type="number" step="1" value="2"></div>',
              '<div class="field"><label class="field__label" for="aln-mismatch">错配罚分</label><input class="input" id="aln-mismatch" type="number" step="1" value="-1"></div>',
              '<div class="field"><label class="field__label" for="aln-open">空位开放</label><input class="input" id="aln-open" type="number" step="1" value="-2"></div>',
              '<div class="field"><label class="field__label" for="aln-extend">空位延伸</label><input class="input" id="aln-extend" type="number" step="1" value="-1" disabled></div>',
              '<span class="control-note">罚分使用负值；空位延伸仅在 Gotoh 中生效。序列长度上限 2000 bp。</span>',
              '<span class="run-state" id="aln-state">准备运行</span>',
            '</div>',
          '</div>',
        '</div>',
      '</section>',
      '<div id="aln-results" class="align-results"></div>',
      '</section>'
    ].join('');

    var resultsHost = container.querySelector('#aln-results');
    var runButton = container.querySelector('#aln-run');
    var stateNode = container.querySelector('#aln-state');
    var seqA = container.querySelector('#aln-a');
    var seqB = container.querySelector('#aln-b');
    var matchInput = container.querySelector('#aln-match');
    var mismatchInput = container.querySelector('#aln-mismatch');
    var openInput = container.querySelector('#aln-open');
    var extendInput = container.querySelector('#aln-extend');
    var modeButtons = container.querySelectorAll('#aln-mode [data-mode]');

    function setState(text, kind) {
      if (!stateNode) return;
      stateNode.textContent = text;
      stateNode.className = 'run-state' + (kind ? ' is-' + kind : '');
    }

    function markDirty() {
      if (!currentResult) return;
      setState('参数已修改 · 点击运行');
    }

    function syncMode() {
      modeButtons.forEach(function (button) {
        button.setAttribute('aria-pressed', button.getAttribute('data-mode') === mode ? 'true' : 'false');
      });
      extendInput.disabled = mode !== 'gotoh';
      openInput.disabled = false;
    }

    function readScore() {
      var match = Number(matchInput.value);
      var mismatch = Number(mismatchInput.value);
      var open = Number(openInput.value);
      var extend = Number(extendInput.value);
      if (![match, mismatch, open, extend].every(Number.isFinite)) {
        throw new Error('打分参数必须是数字。');
      }
      if (open > 0 || extend > 0) {
        throw new Error('空位罚分应为负值。');
      }
      return { match: match, mismatch: mismatch, open: open, extend: extend };
    }

    function destroyChart() {
      if (chart) {
        chart.destroy();
        chart = null;
      }
      U.hideTip();
    }

    function paintMatrix(result) {
      var canvas = resultsHost.querySelector('#dp-canvas');
      var readout = resultsHost.querySelector('#matrix-readout');
      if (!canvas) return;
      var hoverCell = null;
      var base = null;
      var baseKey = '';
      var geometry = null;
      var stride = result.cols;
      var rows = result.rows;
      var cols = result.cols;
      var values = result.matrix;
      var min = Infinity;
      var max = -Infinity;
      for (var m = 0; m < values.length; m++) {
        var v = values[m];
        if (v > -1e8) {
          if (v < min) min = v;
          if (v > max) max = v;
        }
      }
      if (!isFinite(min)) { min = 0; max = 1; }
      if (max <= min) max = min + 1;

      function heatLegend() {
        return '<span class="heat-legend"><span class="heat-legend__label">低</span>' +
          HEAT.map(function (color) { return '<i style="background:' + color + '"></i>'; }).join('') +
          '<span class="heat-legend__label">高</span><span class="heat-legend__label mono">' +
          U.fixed(min, 1) + '—' + U.fixed(max, 1) + '</span></span>';
      }

      function drawBase(ctx, width, height, dpr) {
        var l = 36;
        var t = 12;
        var pw = Math.max(20, width - l - 10);
        var ph = Math.max(20, height - t - 26);
        geometry = { l: l, t: t, pw: pw, ph: ph };
        ctx.clearRect(0, 0, width, height);
        ctx.fillStyle = '#070a10';
        ctx.fillRect(0, 0, width, height);

        var dispCols = Math.min(cols, 256);
        var dispRows = Math.min(rows, 256);
        var heatRgb = HEAT.map(function (hex) {
          return [parseInt(hex.slice(1, 3), 16), parseInt(hex.slice(3, 5), 16), parseInt(hex.slice(5, 7), 16)];
        });
        var bitmap = document.createElement('canvas');
        bitmap.width = dispCols;
        bitmap.height = dispRows;
        var bitmapCtx = bitmap.getContext('2d');
        var pixels = bitmapCtx.createImageData(dispCols, dispRows);

        var groupW = cols / dispCols;
        var groupH = rows / dispRows;
        for (var dr = 0; dr < dispRows; dr++) {
          var r0 = Math.floor(dr * groupH);
          var r1 = Math.max(r0 + 1, Math.floor((dr + 1) * groupH));
          for (var dc = 0; dc < dispCols; dc++) {
            var c0 = Math.floor(dc * groupW);
            var c1 = Math.max(c0 + 1, Math.floor((dc + 1) * groupW));
            var sum = 0;
            var count = 0;
            for (var rr = r0; rr < r1; rr++) {
              var baseIndex = rr * stride;
              for (var cc = c0; cc < c1; cc++) {
                var val = values[baseIndex + cc];
                if (val > -1e8) {
                  sum += val;
                  count++;
                }
              }
            }
            var avg = count ? sum / count : -1e8;
            var color = avg <= -1e8 ? heatRgb[0] : heatRgb[Math.floor(Math.max(0, Math.min(0.9999, (avg - min) / (max - min))) * HEAT.length)];
            var px = (dr * dispCols + dc) * 4;
            pixels.data[px] = color[0];
            pixels.data[px + 1] = color[1];
            pixels.data[px + 2] = color[2];
            pixels.data[px + 3] = 255;
          }
        }
        bitmapCtx.putImageData(pixels, 0, 0);
        ctx.imageSmoothingEnabled = true;
        ctx.imageSmoothingQuality = 'high';
        ctx.drawImage(bitmap, l, t, pw, ph);

        ctx.strokeStyle = 'rgba(255,255,255,.14)';
        ctx.lineWidth = 1;
        ctx.strokeRect(l + 0.5, t + 0.5, pw - 1, ph - 1);

        ctx.font = '10px ' + U.MONO;
        ctx.fillStyle = 'rgba(245,245,247,.46)';
        ctx.textBaseline = 'middle';
        ctx.textAlign = 'right';
        [0, Math.floor((rows - 1) / 2), rows - 1].forEach(function (rowValue) {
          var y = t + (rowValue / Math.max(1, rows - 1)) * ph;
          ctx.fillText(String(rowValue), l - 6, y);
        });
        ctx.textBaseline = 'top';
        ctx.textAlign = 'center';
        [0, Math.floor((cols - 1) / 2), cols - 1].forEach(function (colValue) {
          var x = l + (colValue / Math.max(1, cols - 1)) * pw;
          ctx.fillText(String(colValue), x, t + ph + 7);
        });
      }

      function drawOverlay(ctx, width, height, dpr) {
        if (!geometry) return;
        ctx.save();
        ctx.beginPath();
        ctx.rect(geometry.l, geometry.t, geometry.pw, geometry.ph);
        ctx.clip();
        var path = result.path || [];
        if (path.length > 1) {
          ctx.beginPath();
          for (var p = 0; p < path.length; p++) {
            var x = geometry.l + ((path[p].j + 0.5) / cols) * geometry.pw;
            var y = geometry.t + ((path[p].i + 0.5) / rows) * geometry.ph;
            if (p === 0) ctx.moveTo(x, y);
            else ctx.lineTo(x, y);
          }
          ctx.strokeStyle = 'rgba(2,9,17,.88)';
          ctx.lineWidth = 4.2;
          ctx.lineJoin = 'round';
          ctx.lineCap = 'round';
          ctx.stroke();
          ctx.strokeStyle = 'rgba(222,249,255,.98)';
          ctx.lineWidth = 1.65;
          ctx.stroke();
          var last = path[path.length - 1];
          ctx.fillStyle = '#e4fbff';
          ctx.beginPath();
          ctx.arc(geometry.l + ((last.j + 0.5) / cols) * geometry.pw, geometry.t + ((last.i + 0.5) / rows) * geometry.ph, 2, 0, Math.PI * 2);
          ctx.fill();
        }
        if (hoverCell) {
          var hx = geometry.l + (hoverCell.col / cols) * geometry.pw;
          var hy = geometry.t + (hoverCell.row / rows) * geometry.ph;
          var cellW = Math.max(2, geometry.pw / cols);
          var cellH = Math.max(2, geometry.ph / rows);
          ctx.strokeStyle = 'rgba(255,255,255,.86)';
          ctx.lineWidth = 1;
          ctx.strokeRect(hx + 0.5, hy + 0.5, cellW - 1, cellH - 1);
        }
        ctx.restore();
      }

      function draw(ctx, width, height, meta) {
        var dpr = meta.dpr;
        var key = width + 'x' + height + '@' + dpr;
        if (!base || key !== baseKey) {
          base = document.createElement('canvas');
          base.width = Math.round(width * dpr);
          base.height = Math.round(height * dpr);
          var bctx = base.getContext('2d');
          bctx.setTransform(dpr, 0, 0, dpr, 0, 0);
          drawBase(bctx, width, height, dpr);
          baseKey = key;
          // 图例文本在矩阵面板以 DOM 渲染，避免 Canvas 内文字拥挤。
          var legendHost = resultsHost.querySelector('#matrix-legend');
          if (legendHost) legendHost.innerHTML = heatLegend();
        }
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
        ctx.clearRect(0, 0, width, height);
        ctx.drawImage(base, 0, 0, width, height);
        drawOverlay(ctx, width, height, dpr);
      }

      chart = U.mountCanvas(canvas, 356, draw);

      function nearest(event) {
        var rect = canvas.getBoundingClientRect();
        var x = event.clientX - rect.left;
        var y = event.clientY - rect.top;
        if (!geometry) return null;
        if (x < geometry.l || x > geometry.l + geometry.pw || y < geometry.t || y > geometry.t + geometry.ph) return null;
        var col = Math.floor((x - geometry.l) / geometry.pw * cols);
        var row = Math.floor((y - geometry.t) / geometry.ph * rows);
        col = Math.max(0, Math.min(cols - 1, col));
        row = Math.max(0, Math.min(rows - 1, row));
        return { row: row, col: col };
      }

      canvas.addEventListener('mousemove', function (event) {
        var cell = nearest(event);
        if (!cell) {
          if (hoverCell) {
            hoverCell = null;
            chart.redraw();
          }
    if (readout) readout.innerHTML = '悬停矩阵查看 (i, j) 与分数 · 亮线为回溯路径';
          U.hideTip();
          return;
        }
        hoverCell = cell;
        chart.redraw();
        var idx = cell.row * stride + cell.col;
        var value = result.matrix[idx];
        var charA = cell.row > 0 ? seqChar(seqA).charAt(cell.row - 1) : '0';
        var charB = cell.col > 0 ? seqChar(seqB).charAt(cell.col - 1) : '0';
        if (readout) {
          readout.innerHTML = 'i = <strong>' + cell.row + '</strong> · j = <strong>' + cell.col + '</strong>' +
            ' · 分数 <strong>' + value + '</strong>';
        }
        U.tip('(i=' + cell.row + ', j=' + cell.col + ')\nA: ' + (cell.row ? charA : '起点') +
          '  ·  B: ' + (cell.col ? charB : '起点') + '\n分数: ' + value, event.clientX, event.clientY);
      });

      canvas.addEventListener('mouseleave', function () {
        hoverCell = null;
        if (chart) chart.redraw();
    if (readout) readout.innerHTML = '悬停矩阵查看 (i, j) 与分数 · 亮线为回溯路径';
        U.hideTip();
      });
    }

    function seqChar(select) {
      var index = Number(select.value);
      var record = pool[index] || pool[0];
      return record.seq;
    }

    function renderResults(result, meta) {
      destroyChart();
      var summary = A.summarizeAlignment(result);
      var labels = ['得分', '一致度', '比对长度', '空位数', '耗时'];
      var units = ['', '%', '列', '', 'ms'];
      var values = [
        String(result.score),
        U.fixed(summary.identity, 1),
        U.fmtInt(summary.alignedLength),
        U.fmtInt(summary.gaps),
        U.fixed(result.elapsedMs, 1)
      ];
      var foots = [
        meta.label,
        '一致位点 / 比对列',
        '含空位列',
        '两条序列空位总数',
        '完整矩阵 + 回溯'
      ];
      var statsHtml = '<div class="stat-band align-stats">' + labels.map(function (label, i) {
        return '<div class="stat"><span class="stat__label">' + label + '</span>' +
          '<span class="stat__value">' + values[i] + '</span>' +
          (units[i] ? '<span class="stat__unit">' + units[i] + '</span>' : '') +
          '<span class="stat__foot">' + foots[i] + '</span></div>';
      }).join('') + '</div>';

      var matrixTitle = '打分矩阵';
      var matrixSub = result.rows + ' × ' + result.cols;
      var pathNote = '回溯路径';
      var method = METHOD_LABELS[mode] || METHOD_LABELS.nw;
      var html = statsHtml +
        '<div class="align-results__grid">' +
          '<section class="panel matrix-panel">' +
            '<div class="panel-head">' +
              '<div class="panel-head__title"><b>' + matrixTitle + '</b><span>DP 矩阵</span></div>' +
              '<div class="panel-head__meta">' + matrixSub + ' · 显示上限 256 × 256</div>' +
            '</div>' +
            '<div class="panel-body">' +
              '<div class="matrix-wrap"><canvas class="matrix-canvas" id="dp-canvas" aria-label="动态规划打分矩阵热力图"></canvas></div>' +
        '<div class="matrix-readout" id="matrix-readout">悬停矩阵查看 (i, j) 与分数 · 亮线为回溯路径</div>' +
              '<div class="matrix-footer">' +
                '<span id="matrix-legend"></span>' +
                '<span class="matrix-caption">横轴：序列 B 的位点 j；纵轴：序列 A 的位点 i</span>' +
              '</div>' +
            '</div>' +
          '</section>' +
          '<section class="panel alignment-panel">' +
            '<div class="panel-head">' +
              '<div class="panel-head__title"><b>比对结果</b><span>' + U.esc(mode === 'gotoh' ? '仿射空位' : (mode === 'sw' ? '局部' : '全局')) + '</span></div>' +
              '<div class="panel-head__actions">' +
                '<button type="button" class="btn btn--sm btn--quiet" id="aln-export-fasta">FASTA</button>' +
                '<button type="button" class="btn btn--sm btn--quiet" id="aln-export-text">文本</button>' +
              '</div>' +
            '</div>' +
            '<div class="alignment-scroll" id="alignment-scroll">' +
              (result.alignedA.length
                ? alignmentBlocks(result, pool[Number(seqA.value)].name, pool[Number(seqB.value)].name)
                : '<div class="empty" style="margin:12px"><span class="eyebrow">无局部比对</span><p>当前打分方案下没有正分的局部比对。可提高匹配得分，或降低错配与空位罚分。</p></div>') +
            '</div>' +
            '<div class="aln-legend">' +
              '<span><i class="i-match"></i>一致</span>' +
              '<span><i class="i-mismatch"></i>错配</span>' +
              '<span><i class="i-gap"></i>空位</span>' +
              '<span class="dim-line">每 60 列分块 · 右侧为原序列残基坐标</span>' +
            '</div>' +
          '</section>' +
        '</div>';

      resultsHost.innerHTML = html;
      paintMatrix(result);
      var exportFastaBtn = resultsHost.querySelector('#aln-export-fasta');
      var exportTextBtn = resultsHost.querySelector('#aln-export-text');
      var exportFasta = function () {
        U.download('alignment_' + U.safeFilename(pool[Number(seqA.value)].name) + '_' + U.safeFilename(pool[Number(seqB.value)].name) + '.fasta',
          fasta(result, pool[Number(seqA.value)].name, pool[Number(seqB.value)].name, method),
          'text/fasta;charset=utf-8');
        U.toast('已导出比对 FASTA');
      };
      var exportText = function () {
        U.download('alignment_' + U.safeFilename(pool[Number(seqA.value)].name) + '_' + U.safeFilename(pool[Number(seqB.value)].name) + '.txt',
          plainText(result, pool[Number(seqA.value)].name, pool[Number(seqB.value)].name, method),
          'text/plain;charset=utf-8');
        U.toast('已导出比对文本');
      };
      if (exportFastaBtn) exportFastaBtn.addEventListener('click', exportFasta);
      if (exportTextBtn) exportTextBtn.addEventListener('click', exportText);
      ctx.setExport(exportFasta);
      currentResult = result;
    }

    function run() {
      if (disposed) return;
      syncMode();
      var values;
      try {
        values = readScore();
      } catch (err) {
        setState(err.message, 'error');
        U.toast(err.message);
        return;
      }
      var idxA = Number(seqA.value);
      var idxB = Number(seqB.value);
      var recA = pool[idxA];
      var recB = pool[idxB];
      if (!recA || !recB) return;
      if (recA.seq.length > A.MAX_LEN || recB.seq.length > A.MAX_LEN) {
        destroyChart();
        setState('超过 2000 bp 上限', 'error');
        resultsHost.innerHTML = '<div class="result-placeholder">序列长度超过 2000 bp 上限，无法构建完整 DP 矩阵。请选择较短序列。</div>';
        ctx.setExport(null);
        return;
      }
      runButton.disabled = true;
      setState('运行中…', 'busy');
      var token = ++runToken;
      var score = {
        match: values.match,
        mismatch: values.mismatch,
        gap: values.open,
        gapOpen: values.open,
        gapExtend: values.extend
      };
      var method = METHOD_LABELS[mode];
      window.setTimeout(function () {
        if (disposed || token !== runToken) return;
        var result;
        try {
          if (mode === 'sw') result = A.smithWaterman(recA.seq, recB.seq, score);
          else if (mode === 'gotoh') result = A.gotohAffine(recA.seq, recB.seq, score);
          else result = A.needlemanWunsch(recA.seq, recB.seq, score);
          renderResults(result, { label: method, indexA: idxA, indexB: idxB });
          runButton.disabled = false;
          setState('完成 · ' + U.fixed(result.elapsedMs, 1) + ' ms');
        } catch (err) {
          runButton.disabled = false;
          setState(err.message, 'error');
          U.toast(err.message);
          ctx.setExport(null);
        }
      }, 12);
    }

    modeButtons.forEach(function (button) {
      button.addEventListener('click', function () {
        mode = button.getAttribute('data-mode');
        syncMode();
        run();
      });
    });
    [seqA, seqB].forEach(function (select) {
      select.addEventListener('change', function () { run(); });
    });
    [matchInput, mismatchInput, openInput, extendInput].forEach(function (input) {
      input.addEventListener('input', markDirty);
      input.addEventListener('change', markDirty);
    });
    runButton.addEventListener('click', run);

    syncMode();
    run();

    return {
      destroy: function () {
        disposed = true;
        runToken++;
        destroyChart();
      }
    };
  }

  UI.align = {
    render: render
  };
})(typeof globalThis !== 'undefined' ? globalThis : this);
