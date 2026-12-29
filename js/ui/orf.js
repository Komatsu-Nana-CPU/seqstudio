(function (root) {
  'use strict';

  var UI = root.SeqUI = root.SeqUI || {};
  var Core = root.SeqCore;
  var S = Core.seq;

  var preferredMin = 20;
  var preferredATG = true;

  function orfKey(orf) {
    return orf.strand + orf.frame + ':' + orf.start + ':' + orf.end;
  }

  function niceStep(length) {
    if (length <= 100) return 10;
    if (length <= 300) return 50;
    if (length <= 1000) return 100;
    if (length <= 3000) return 250;
    if (length <= 8000) return 500;
    return 1000;
  }

  function csvCell(value) {
    var text = String(value == null ? '' : value);
    if (/[",\n]/.test(text)) return '"' + text.replace(/"/g, '""') + '"';
    return text;
  }

  function scanRecord(record, minAa, requireATG) {
    var started = (typeof performance !== 'undefined' && performance.now) ? performance.now() : Date.now();
    var list = S.findOrfs(record.seq, {
      minLen: minAa,
      requireATG: requireATG
    });
    var elapsed = ((typeof performance !== 'undefined' && performance.now) ? performance.now() : Date.now()) - started;
    return { orfs: list, elapsedMs: elapsed };
  }

  function render(container, ctx) {
    var U = UI.util;
    var records = ctx.getRecords();
    var activeIndex = Math.max(0, Math.min(ctx.getActiveIndex(), records.length - 1));
    var active = records[activeIndex];
    var dataset = ctx.getDataset();
    var chart = null;
    var disposed = false;
    var scanState = { orfs: [], elapsedMs: 0, minAa: preferredMin, requireATG: preferredATG, selectedKey: null };

    var sequenceOptions = records.map(function (record, index) {
      return '<option value="' + index + '"' + (index === activeIndex ? ' selected' : '') + '>' +
        U.esc(record.name) + ' · ' + U.fmtInt(record.seq.length) + ' bp</option>';
    }).join('');

    container.innerHTML = [
      '<section class="module module--orf">',
      '<header class="module-head">',
        '<div class="module-head__main">',
          '<div class="eyebrow">模块 03 / 开放阅读框</div>',
          '<h1 class="title">开放阅读框</h1>',
          '<p class="module-desc">六框扫描正负链，按最小氨基酸长度与起始密码子策略过滤。轨道图与结果表共享同一高亮状态。</p>',
        '</div>',
        '<div class="module-head__side">',
          '<div class="module-head__meta">',
            '<span class="chip">六框翻译</span>',
            '<span class="chip">' + U.fmtInt(active.seq.length) + ' bp</span>',
          '</div>',
          '<div class="module-head__hint">' + U.esc(dataset.name) + ' · ' + U.esc(active.name) + '</div>',
        '</div>',
      '</header>',
      '<div class="data-strip"><span class="data-strip__tag">' + (dataset.simulated === false ? '本地' : '模拟') + '</span>' +
        '<div class="data-strip__body"><strong>扫描序列：' + U.esc(active.name) + '</strong> · ' + U.fmtInt(active.seq.length) + ' bp。' +
        '坐标起点为 1；负链 ORF 的起止坐标对应原序列位置，因此起始值大于终止值。</div></div>',
      '<section class="panel orf-controls-panel">',
        '<div class="panel-head"><div class="panel-head__title"><b>扫描条件</b><span>参数</span></div>' +
          '<div class="panel-head__meta">标准遗传密码 · TAA / TAG / TGA 终止</div></div>',
        '<div class="panel-body">',
          '<div class="orf-controls">',
            '<div class="field"><label class="field__label" for="orf-seq">序列</label><select class="select" id="orf-seq">' + sequenceOptions + '</select></div>',
            '<div class="field field--min"><label class="field__label" for="orf-min">最小长度</label>' +
              '<div class="input-group"><input class="input" id="orf-min" type="number" min="0" step="1" value="' + preferredMin + '"><span class="input-suffix">aa</span></div></div>',
            '<label class="checkline" for="orf-atg"><input type="checkbox" id="orf-atg"' + (preferredATG ? ' checked' : '') + '>仅保留 ATG 起始</label>',
            '<div class="orf-controls__actions">',
              '<span class="run-state" id="orf-state">准备扫描</span>',
              '<button type="button" class="btn" id="orf-rescan">重新扫描</button>',
            '</div>',
          '</div>',
          '<p class="control-note" style="margin-top:8px">取消勾选后接受 ATG、GTG、TTG 作为起始密码子。ORF 的 bp 长度包含终止密码子，aa 长度不含终止符。</p>',
        '</div>',
      '</section>',
      '<div id="orf-results" class="module-stack" style="margin-top:16px"></div>',
      '</section>'
    ].join('');

    var resultsHost = container.querySelector('#orf-results');
    var stateNode = container.querySelector('#orf-state');
    var minInput = container.querySelector('#orf-min');
    var atgInput = container.querySelector('#orf-atg');
    var seqSelect = container.querySelector('#orf-seq');
    var rescanButton = container.querySelector('#orf-rescan');

    function setState(text, kind) {
      if (!stateNode) return;
      stateNode.textContent = text;
      stateNode.className = 'run-state' + (kind ? ' is-' + kind : '');
    }

    function destroyChart() {
      if (chart) {
        chart.destroy();
        chart = null;
      }
      U.hideTip();
    }

    function updateReadout(hovered) {
      var node = resultsHost.querySelector('#orf-readout');
      if (!node) return;
      var info = hovered;
      if (!info && scanState.selectedKey) {
        info = scanState.orfs.filter(function (orf) { return orfKey(orf) === scanState.selectedKey; })[0] || null;
      }
      if (!info) {
        node.innerHTML = '悬停 ORF 查看框、坐标与长度 · 点击表格行可在轨道上高亮';
        return;
      }
      node.innerHTML = '<strong>框 ' + info.strand + info.frame + '</strong> · ' +
        U.fmtInt(Math.min(info.start, info.end)) + '–' + U.fmtInt(Math.max(info.start, info.end)) + ' bp · ' +
        U.fmtInt(info.aaLen) + ' aa · ' + U.esc(info.startCodon) + ' → ' + U.esc(info.stopCodon);
    }

    function addOrfRect(ctx2, orf, laneY, geom, state) {
      var plotW = geom.pw;
      var seqLength = geom.seqLength;
      var low = Math.min(orf.start, orf.end);
      var high = Math.max(orf.start, orf.end);
      var x = geom.l + ((low - 1) / seqLength) * plotW;
      var width = Math.max(2.5, (high - low + 1) / seqLength * plotW);
      var h = 10;
      var y = laneY - h / 2;
      var isSelected = state.selected && state.selected === orfKey(orf);
      var isHover = state.hovered && state.hovered === orfKey(orf);
      var accent = orf.strand === '+' ? '#5db9ff' : '#61e2c5';
      var fill = orf.strand === '+' ? 'rgba(79,165,255,.22)' : 'rgba(84,222,192,.18)';
      if (isSelected) fill = 'rgba(255,182,88,.28)';
      else if (isHover) fill = orf.strand === '+' ? 'rgba(79,165,255,.40)' : 'rgba(84,222,192,.34)';
      var stroke = isSelected ? '#ffc16d' : accent;
      var lineWidth = isSelected || isHover ? 1.5 : 1;
      var bodyW = Math.max(1, width - 4);
      ctx2.fillStyle = fill;
      ctx2.strokeStyle = stroke;
      ctx2.lineWidth = lineWidth;
      ctx2.beginPath();
      ctx2.roundRect(x, y, bodyW, h, 3);
      ctx2.fill();
      ctx2.stroke();
      // 方向箭头
      ctx2.fillStyle = stroke;
      ctx2.beginPath();
      if (orf.strand === '+') {
        ctx2.moveTo(x + bodyW, y - 1);
        ctx2.lineTo(x + width, laneY);
        ctx2.lineTo(x + bodyW, y + h + 1);
      } else {
        ctx2.moveTo(x + 4, y - 1);
        ctx2.lineTo(x, laneY);
        ctx2.lineTo(x + 4, y + h + 1);
      }
      ctx2.closePath();
      ctx2.fill();
    }

    function renderResults() {
      destroyChart();
      var orfs = scanState.orfs;
      var plus = orfs.filter(function (orf) { return orf.strand === '+'; });
      var minus = orfs.filter(function (orf) { return orf.strand === '-'; });
      var longest = null;
      orfs.forEach(function (orf) { if (!longest || orf.aaLen > longest.aaLen) longest = orf; });
      var sorted = orfs.slice().sort(function (a, b) {
        if (b.aaLen !== a.aaLen) return b.aaLen - a.aaLen;
        if (a.strand !== b.strand) return a.strand === '+' ? -1 : 1;
        return a.start - b.start;
      });
      var rows = sorted.map(function (orf) {
        var key = orfKey(orf);
        var peptide = orf.protein.slice(0, 30);
        return '<tr data-key="' + U.esc(key) + '" tabindex="0" class="' + (scanState.selectedKey === key ? 'is-active' : '') + '">' +
          '<td><span class="orf-frame' + (orf.strand === '-' ? ' is-minus' : '') + '">' + orf.strand + orf.frame + '</span></td>' +
          '<td class="num orf-coord">' + U.fmtInt(orf.start) + '</td>' +
          '<td class="num orf-coord">' + U.fmtInt(orf.end) + '</td>' +
          '<td class="num orf-length">' + U.fmtInt(orf.len) + ' <span>bp /</span> ' + U.fmtInt(orf.aaLen) + ' aa</td>' +
          '<td><span class="orf-codon">' + U.esc(orf.startCodon) + '</span></td>' +
          '<td><span class="orf-codon">' + U.esc(orf.stopCodon) + '</span></td>' +
          '<td><span class="orf-peptide" title="' + U.esc(orf.protein) + '">' + U.esc(peptide) + (orf.protein.length > 30 ? '<span class="dim">…</span>' : '') + '</span></td>' +
        '</tr>';
      }).join('');

      var tableHtml = orfs.length
        ? '<div class="table-wrap orf-table-scroll"><table class="table table--dense orf-table">' +
            '<thead><tr><th>框</th><th class="num">起始</th><th class="num">终止</th><th class="num">长度</th>' +
            '<th>起始密码子</th><th>终止密码子</th><th>翻译产物前 30 aa</th></tr></thead>' +
            '<tbody>' + rows + '</tbody></table></div>'
        : '<div class="empty orf-no-table"><span class="eyebrow">无 ORF</span><p>当前阈值下没有发现满足条件的 ORF。可减小最小 aa 长度，或取消仅 ATG 起始。</p></div>';

      var stats = '<div class="stat-band stat-band--four">' +
        '<div class="stat"><span class="stat__label">ORF 数</span><span class="stat__value">' + U.fmtInt(orfs.length) + '</span>' +
          '<span class="stat__foot">当前阈值与起始策略</span></div>' +
        '<div class="stat"><span class="stat__label">最长 ORF</span><span class="stat__value">' + (longest ? U.fmtInt(longest.aaLen) : '0') + '</span><span class="stat__unit">aa</span>' +
          '<span class="stat__foot">' + (longest ? ('框 ' + longest.strand + longest.frame + ' · ' + U.fmtInt(longest.len) + ' bp') : '无') + '</span></div>' +
        '<div class="stat"><span class="stat__label">正链 / 负链</span><span class="stat__value">' + plus.length + ' / ' + minus.length + '</span>' +
          '<span class="stat__foot">六框中的分布</span></div>' +
        '<div class="stat"><span class="stat__label">扫描条件</span><span class="stat__value">' + scanState.minAa + '</span><span class="stat__unit">aa</span>' +
          '<span class="stat__foot">' + (scanState.requireATG ? '仅 ATG 起始' : 'ATG / GTG / TTG') + ' · ' + U.fixed(scanState.elapsedMs, 1) + ' ms</span></div>' +
      '</div>';

      resultsHost.innerHTML = stats +
        '<section class="panel orf-track-panel">' +
          '<div class="panel-head"><div class="panel-head__title"><b>六框翻译轨道</b><span>六框视图</span></div>' +
            '<div class="panel-head__meta">' + U.fmtInt(orfs.length) + ' 个 ORF · 箭头表示链方向</div></div>' +
          '<div class="panel-body orf-stage-body">' +
            '<canvas class="orf-canvas" id="orf-canvas" aria-label="六框 ORF 轨道图"></canvas>' +
            '<div class="orf-readout" id="orf-readout"></div>' +
          '</div>' +
          '<div class="panel-note">矩形块按序列长度比例绘制；悬停高亮 ORF，点击表格行会在轨道上保留选中态。</div>' +
        '</section>' +
        '<section class="panel orf-list-panel">' +
          '<div class="panel-head"><div class="panel-head__title"><b>ORF 列表</b><span>按长度排序</span></div>' +
            '<div class="panel-head__meta">按 aa 长度降序</div>' +
            '<div class="panel-head__actions"><button type="button" class="btn btn--sm btn--quiet" id="orf-export">CSV</button></div></div>' +
          tableHtml +
        '</section>';

      var canvas = resultsHost.querySelector('#orf-canvas');
      var hovered = null;
      var geom = null;
      var readout = resultsHost.querySelector('#orf-readout');

      function draw(ctx2, width, height) {
        var P = U.PALETTE;
        var l = 46;
        var t = 14;
        var right = 14;
        var bottom = 40;
        var pw = Math.max(40, width - l - right);
        var ph = Math.max(80, height - t - bottom);
        var laneH = ph / 6;
        var seqLength = Math.max(1, active.seq.length);
        geom = { l: l, t: t, pw: pw, ph: ph, laneH: laneH, seqLength: seqLength };

        ctx2.clearRect(0, 0, width, height);
        ctx2.fillStyle = '#070a10';
        ctx2.fillRect(0, 0, width, height);

        // 轨道背景与分隔
        for (var lane = 0; lane < 6; lane++) {
          var top = t + lane * laneH;
          ctx2.fillStyle = lane % 2 === 0 ? '#080d15' : '#070a10';
          ctx2.fillRect(l, top, pw, laneH);
          ctx2.strokeStyle = 'rgba(255,255,255,.11)';
          ctx2.lineWidth = 1;
          ctx2.beginPath();
          ctx2.moveTo(l, top + laneH + 0.5);
          ctx2.lineTo(l + pw, top + laneH + 0.5);
          ctx2.stroke();
          ctx2.strokeStyle = 'rgba(255,255,255,.055)';
          ctx2.beginPath();
          ctx2.moveTo(l, top + laneH / 2 + 0.5);
          ctx2.lineTo(l + pw, top + laneH / 2 + 0.5);
          ctx2.stroke();
        }
        ctx2.strokeStyle = 'rgba(255,255,255,.19)';
        ctx2.lineWidth = 1;
        ctx2.beginPath();
        ctx2.moveTo(l, t + laneH * 3 + 0.5);
        ctx2.lineTo(l + pw, t + laneH * 3 + 0.5);
        ctx2.stroke();

        var step = niceStep(seqLength);
        ctx2.font = '10px ' + U.MONO;
        var ticks = [];
        for (var pos = 0; pos <= seqLength; pos += step) ticks.push(pos);
        if (ticks[ticks.length - 1] !== seqLength) ticks.push(seqLength);
        ctx2.textAlign = 'center';
        ctx2.textBaseline = 'top';
        ticks.forEach(function (position) {
          var x = l + (position / seqLength) * pw;
          ctx2.strokeStyle = 'rgba(255,255,255,.10)';
          ctx2.setLineDash([2, 3]);
          ctx2.beginPath();
          ctx2.moveTo(x + 0.5, t);
          ctx2.lineTo(x + 0.5, t + ph);
          ctx2.stroke();
          ctx2.setLineDash([]);
          ctx2.fillStyle = 'rgba(245,245,247,.44)';
          var label = position === 0 ? '1' : U.fmtInt(position + 1);
          if (position === seqLength) label = U.fmtInt(seqLength);
          ctx2.fillText(label, Math.min(width - 16, Math.max(l, x)), t + ph + 8);
        });
        ctx2.textAlign = 'right';
        ctx2.fillText('位置 (bp)', width - 2, height - 8);

        // 框标签
        ctx2.textAlign = 'right';
        ctx2.textBaseline = 'middle';
        ctx2.font = '11px ' + U.MONO;
        for (var frame = 0; frame < 6; frame++) {
          var strand = frame < 3 ? '+' : '−';
          var number = (frame % 3) + 1;
          ctx2.fillStyle = frame < 3 ? '#5db9ff' : '#61e2c5';
          ctx2.fillText(strand + number, l - 8, t + frame * laneH + laneH / 2);
        }

        // ORF 矩形：先画普通，再画选中/悬停
        var laneIndex = function (orf) { return orf.strand === '+' ? orf.frame - 1 : 2 + orf.frame; };
        var normal = [];
        var emphasizes = [];
        orfs.forEach(function (orf) {
          var key = orfKey(orf);
          var isSelected = scanState.selectedKey === key;
          var isHover = hovered === key;
          if (isSelected || isHover) emphasizes.push({ orf: orf, key: key, selected: isSelected, hovered: isHover });
          else normal.push({ orf: orf, key: key, selected: false, hovered: false });
        });
        normal.forEach(function (entry) {
          addOrfRect(ctx2, entry.orf, t + laneIndex(entry.orf) * laneH + laneH / 2, geom, entry);
        });
        emphasizes.forEach(function (entry) {
          addOrfRect(ctx2, entry.orf, t + laneIndex(entry.orf) * laneH + laneH / 2, geom, entry);
        });

        if (!orfs.length) {
          ctx2.fillStyle = 'rgba(245,245,247,.42)';
          ctx2.font = '11px ' + U.SANS;
          ctx2.textAlign = 'center';
          ctx2.textBaseline = 'middle';
          ctx2.fillText('当前条件下没有 ORF', l + pw / 2, t + ph / 2);
        }

        ctx2.strokeStyle = 'rgba(255,255,255,.18)';
        ctx2.lineWidth = 1;
        ctx2.strokeRect(l + 0.5, t + 0.5, pw - 1, ph - 1);
      }

      chart = U.mountCanvas(canvas, 360, draw);

      function findAt(event) {
        if (!geom) return null;
        var rect = canvas.getBoundingClientRect();
        var x = event.clientX - rect.left;
        var y = event.clientY - rect.top;
        if (x < geom.l || x > geom.l + geom.pw || y < geom.t || y > geom.t + geom.ph) return null;
        var lane = Math.floor((y - geom.t) / geom.laneH);
        lane = Math.max(0, Math.min(5, lane));
        var bp = Math.round(((x - geom.l) / geom.pw) * geom.seqLength) + 1;
        var candidates = orfs.filter(function (orf) {
          var laneOf = orf.strand === '+' ? orf.frame - 1 : 2 + orf.frame;
          return laneOf === lane && bp >= Math.min(orf.start, orf.end) && bp <= Math.max(orf.start, orf.end);
        });
        if (!candidates.length) return { lane: lane, bp: bp, orf: null };
        candidates.sort(function (a, b) { return a.aaLen - b.aaLen; });
        return { lane: lane, bp: bp, orf: candidates[0] };
      }

      canvas.addEventListener('mousemove', function (event) {
        var hit = findAt(event);
        var nextHover = hit && hit.orf ? orfKey(hit.orf) : null;
        if (nextHover !== hovered) {
          hovered = nextHover;
          chart.redraw();
        }
        if (!hit) {
          U.hideTip();
          updateReadout(null);
          return;
        }
        if (hit.orf) {
          var info = hit.orf;
          updateReadout(info);
          U.tip('框 ' + info.strand + info.frame + '\n' + Math.min(info.start, info.end) + '–' +
            Math.max(info.start, info.end) + ' bp\n' + info.aaLen + ' aa', event.clientX, event.clientY);
        } else {
          var laneLabel = hit.lane < 3 ? '+' + (hit.lane + 1) : '−' + (hit.lane - 2);
          updateReadout(null);
          var node = resultsHost.querySelector('#orf-readout');
          if (node) node.innerHTML = '框 <strong>' + laneLabel + '</strong> · 位置 ' + U.fmtInt(hit.bp) + ' bp · 无 ORF';
          U.tip('框 ' + laneLabel + '\n位置 ' + hit.bp + ' bp', event.clientX, event.clientY);
        }
      });

      canvas.addEventListener('mouseleave', function () {
        hovered = null;
        chart.redraw();
        U.hideTip();
        updateReadout(null);
      });

      canvas.addEventListener('click', function (event) {
        var hit = findAt(event);
        if (!hit || !hit.orf) return;
        selectOrf(orfKey(hit.orf), true);
      });

      function selectOrf(key, scroll) {
        scanState.selectedKey = key;
        chart.redraw();
        var trs = resultsHost.querySelectorAll('tr[data-key]');
        trs.forEach(function (tr, idx) {
          tr.classList.toggle('is-active', tr.getAttribute('data-key') === key);
          if (scroll && tr.getAttribute('data-key') === key) {
            tr.scrollIntoView({ block: 'nearest', behavior: 'auto' });
          }
        });
        updateReadout(null);
      }

      resultsHost.querySelectorAll('tr[data-key]').forEach(function (tr) {
        tr.addEventListener('click', function () { selectOrf(tr.getAttribute('data-key'), false); });
        tr.addEventListener('keydown', function (event) {
          if (event.key === 'Enter' || event.key === ' ') {
            event.preventDefault();
            selectOrf(tr.getAttribute('data-key'), false);
          }
        });
      });

      var exportButton = resultsHost.querySelector('#orf-export');
      if (exportButton) {
        exportButton.addEventListener('click', function () {
          var lines = [
            ['框', '起始', '终止', '长度 bp', '长度 aa', '起始密码子', '终止密码子', '翻译产物']
          ];
          orfs.forEach(function (orf) {
            lines.push([orf.strand + orf.frame, orf.start, orf.end, orf.len, orf.aaLen, orf.startCodon, orf.stopCodon, orf.protein]);
          });
          var csv = '\uFEFF' + lines.map(function (line) {
            return line.map(csvCell).join(',');
          }).join('\r\n');
          U.download(U.safeFilename(active.name) + '_orfs.csv', csv, 'text/csv;charset=utf-8');
          U.toast('已导出 ORF CSV');
        });
      }

      ctx.setExport(function () {
        var lines = [['框', '起始', '终止', '长度 bp', '长度 aa', '起始密码子', '终止密码子', '翻译产物']];
        orfs.forEach(function (orf) {
          lines.push([orf.strand + orf.frame, orf.start, orf.end, orf.len, orf.aaLen, orf.startCodon, orf.stopCodon, orf.protein]);
        });
        var csv = '\uFEFF' + lines.map(function (line) { return line.map(csvCell).join(','); }).join('\r\n');
        U.download(U.safeFilename(active.name) + '_orfs.csv', csv, 'text/csv;charset=utf-8');
        U.toast('已导出 ORF CSV');
      });

      updateReadout(null);
    }

    function scan() {
      if (disposed) return;
      var minAa = Number(minInput.value);
      if (!isFinite(minAa) || minAa < 0) {
        setState('最小长度必须是非负数字', 'error');
        return;
      }
      preferredMin = Math.floor(minAa);
      preferredATG = !!atgInput.checked;
      minInput.value = preferredMin;
      setState('扫描中…', 'busy');
      var result;
      try {
        result = scanRecord(active, preferredMin, preferredATG);
      } catch (err) {
        setState(err.message, 'error');
        return;
      }
      scanState.orfs = result.orfs;
      scanState.elapsedMs = result.elapsedMs;
      scanState.minAa = preferredMin;
      scanState.requireATG = preferredATG;
      if (scanState.selectedKey && !result.orfs.some(function (orf) { return orfKey(orf) === scanState.selectedKey; })) {
        scanState.selectedKey = null;
      }
      renderResults();
      setState('完成 · ' + U.fmtInt(result.orfs.length) + ' 个 ORF');
    }

    seqSelect.addEventListener('change', function () {
      ctx.setActive(Number(seqSelect.value));
    });
    rescanButton.addEventListener('click', scan);
    minInput.addEventListener('input', U.debounce(scan, 350));
    minInput.addEventListener('change', scan);
    atgInput.addEventListener('change', scan);

    scan();

    return {
      destroy: function () {
        disposed = true;
        destroyChart();
      }
    };
  }

  UI.orf = {
    render: render
  };
})(typeof globalThis !== 'undefined' ? globalThis : this);
