(function (root) {
  'use strict';

  var UI = root.SeqUI = root.SeqUI || {};
  var Core = root.SeqCore;
  var S = Core.seq;

  var preferredWindow = 50;
  var statsCache = Object.create(null);

  function cachedStats(dataset) {
    if (statsCache[dataset.id] && statsCache[dataset.id].source === dataset.records) {
      return statsCache[dataset.id];
    }
    var rows = [];
    var totalLength = 0;
    var totalCanonical = 0;
    var totalGC = 0;
    var totalN = 0;
    var orfCount = 0;
    var longest = null;

    dataset.records.forEach(function (record, index) {
      var comp = S.composition(record.seq);
      var tm = S.meltingTemp(record.seq);
      var mw = S.molecularWeight(record.seq);
      totalLength += record.seq.length;
      totalCanonical += comp.canonical;
      totalGC += comp.gc;
      totalN += comp.N + comp.other;
      var orfs = S.findOrfs(record.seq, { minLen: 20, requireATG: true });
      orfCount += orfs.length;
      orfs.forEach(function (orf) {
        if (!longest || orf.aaLen > longest.aaLen) {
          longest = {
            name: record.name,
            index: index,
            frame: orf.frame,
            strand: orf.strand,
            start: orf.start,
            end: orf.end,
            aaLen: orf.aaLen,
            len: orf.len,
            protein: orf.protein
          };
        }
      });
      rows.push({
        record: record,
        index: index,
        comp: comp,
        gc: S.gcContent(record.seq),
        tm: tm,
        mw: mw,
        nCount: comp.N + comp.other
      });
    });

    var info = {
      source: dataset.records,
      rows: rows,
      totalLength: totalLength,
      totalCanonical: totalCanonical,
      totalGC: totalGC,
      totalN: totalN,
      gc: totalCanonical ? totalGC / totalCanonical * 100 : 0,
      orfCount: orfCount,
      longest: longest
    };
    statsCache[dataset.id] = info;
    return info;
  }

  function wrapFasta(records) {
    return records.map(function (record) {
      var header = '>' + record.name + (record.desc ? ' ' + record.desc : '');
      var seq = record.seq;
      var lines = [];
      for (var i = 0; i < seq.length; i += 80) lines.push(seq.slice(i, i + 80));
      return header + '\n' + lines.join('\n');
    }).join('\n') + '\n';
  }

  function formatCoord(value) {
    var n = Number(value);
    return isFinite(n) ? String(Math.round(n)) : '—';
  }

  function buildRulerBlocks() {
    var out = [];
    for (var i = 0; i < 60; i += 10) out.push('<span class="browser-block browser-block--ruler">' + (i + 1) + '</span>');
    return out.join('');
  }

  function buildBrowser(seq) {
    var length = seq.length;
    if (!length) {
      return '<div class="empty">当前序列为空，无法显示浏览器。</div>';
    }
    var maxRows = 120;
    var rows = [];
    var rowCount = Math.ceil(length / 60);
    var showRows = Math.min(rowCount, maxRows);
    for (var row = 0; row < showRows; row++) {
      var start = row * 60;
      var end = Math.min(length, start + 60);
      var blocks = [];
      for (var blockStart = 0; blockStart < 60; blockStart += 10) {
        var blockChars = [];
        for (var ch = 0; ch < 10; ch++) {
          var pos = start + blockStart + ch;
          if (pos >= length) {
            blockChars.push('<span class="base-char">&nbsp;</span>');
            continue;
          }
          var base = seq.charAt(pos);
          var cls = 'b-A b-T b-G b-C b-N'.split(' ').indexOf('b-' + base) >= 0 ? 'b-' + base : 'b-other';
          blockChars.push('<span class="base-char ' + cls + '">' + UI.util.esc(base) + '</span>');
        }
        blocks.push('<span class="browser-block">' + blockChars.join('') + '</span>');
      }
      rows.push(
        '<div class="browser-row">' +
          '<span class="browser-gutter"><span class="line-no">' + UI.util.pad(row + 1, 2) + '</span><span class="coord">' + (start + 1) + '</span></span>' +
          '<span class="browser-line">' + blocks.join('') + '</span>' +
          '<span class="browser-end">' + end + '</span>' +
        '</div>'
      );
    }
    if (rowCount > maxRows) {
      rows.push('<div class="browser-truncated">为保持浏览器流畅，显示前 ' + (maxRows * 60) + ' bp；完整序列仍可导出。</div>');
    }
    return rows.join('');
  }

  function render(container, ctx) {
    var U = UI.util;
    var dataset = ctx.getDataset();
    var records = dataset.records;
    var activeIndex = Math.max(0, Math.min(ctx.getActiveIndex(), records.length - 1));
    var active = records[activeIndex];
    var info = cachedStats(dataset);
    var chart = null;

    var kpis = [
      {
        label: '序列数',
        value: records.length,
        unit: '',
        foot: '当前数据集的全部记录'
      },
      {
        label: '总长度',
        value: U.fmtInt(info.totalLength),
        unit: 'bp',
        foot: '平均 ' + U.fmtInt(info.totalLength / Math.max(1, records.length)) + ' bp'
      },
      {
        label: '总 GC 含量',
        value: U.fixed(info.gc, 1),
        unit: '%',
        foot: 'G+C / (A+T+G+C)'
      },
      {
        label: 'ORF 数',
        value: U.fmtInt(info.orfCount),
        unit: '',
        foot: '六框 · ≥20 aa · 仅 ATG'
      },
      {
        label: '最长 ORF',
        value: info.longest ? U.fmtInt(info.longest.aaLen) : '0',
        unit: 'aa',
        foot: info.longest
          ? info.longest.name + ' · ' + (info.longest.strand === '-' ? '-' : '+') + info.longest.frame + ' · ' + U.fmtInt(info.longest.len) + ' bp'
          : '没有达到阈值的 ORF'
      }
    ];

    var activeComp = S.composition(active.seq);
    var activeTotal = active.seq.length || 1;
    var bases = [
      { key: 'A', count: activeComp.A, color: U.PALETTE.baseA, label: 'A' },
      { key: 'T', count: activeComp.T, color: U.PALETTE.baseT, label: 'T' },
      { key: 'G', count: activeComp.G, color: U.PALETTE.baseG, label: 'G' },
      { key: 'C', count: activeComp.C, color: U.PALETTE.baseC, label: 'C' },
      { key: 'N', count: activeComp.N + activeComp.other, color: U.PALETTE.baseN, label: 'N' }
    ];

    var strip = bases.map(function (base) {
      var pct = base.count / activeTotal * 100;
      return '<span style="width:' + pct.toFixed(3) + '%;background:' + base.color + '" title="' + base.label + ' ' + U.fmtInt(base.count) + ' bp"></span>';
    }).join('');

    var compRows = bases.map(function (base) {
      var pct = base.count / activeTotal * 100;
      return '<div class="comp-row">' +
        '<span class="comp-base" style="color:' + base.color + '">' + base.label + '</span>' +
        '<span class="comp-track"><span class="comp-fill" style="width:' + Math.max(0, Math.min(100, pct)).toFixed(2) + '%;background:' + base.color + '"></span></span>' +
        '<span class="comp-value"><b>' + U.fixed(pct, 1) + '%</b><span>' + U.fmtInt(base.count) + '</span></span>' +
        '</div>';
    }).join('');

    var detRows = info.rows.map(function (row) {
      return '<tr data-index="' + row.index + '" tabindex="0"' + (row.index === activeIndex ? ' class="is-active"' : '') + '>' +
        '<td><span class="name-cell">' + U.esc(row.record.name) + '</span>' +
          (row.record.desc ? '<span class="row-sub">' + U.esc(row.record.desc) + '</span>' : '') + '</td>' +
        '<td class="mono num">' + U.fmtInt(row.record.seq.length) + '</td>' +
        '<td class="mono num">' + U.fixed(row.gc, 2) + '</td>' +
        '<td class="mono num">' + U.fmtInt(row.nCount) + '</td>' +
        '<td class="mono num">' + (row.tm.wallaceApplicable
          ? U.fixed(row.tm.wallace, 1)
          : '<span class="dim" title="Wallace 规则仅适用于约 14 bp 以内的短寡核苷酸">不适用</span>') + '</td>' +
        '<td class="mono num">' + U.fixed(row.tm.gc, 1) + '</td>' +
        '<td class="mono num">' + U.fixed(row.mw / 1000, 1) + '</td>' +
      '</tr>';
    }).join('');

    var seqOptions = records.map(function (record, index) {
      return '<option value="' + index + '"' + (index === activeIndex ? ' selected' : '') + '>' +
        U.esc(record.name) + ' · ' + U.fmtInt(record.seq.length) + ' bp</option>';
    }).join('');

    var simLine = dataset.simulated === false
      ? '本地导入数据，未上传至任何服务端。'
      : dataset.note;
    var simBody = dataset.simulated === false
      ? '本地导入数据 · 未上传至任何服务端，全部统计在浏览器内完成。'
      : simLine.replace(/^模拟：/, '');

    var html = [
      '<section class="module module--overview">',
      '<header class="module-head">',
        '<div class="module-head__main">',
          '<div class="eyebrow">模块 01 / 概览</div>',
          '<h1 class="title">序列概览</h1>',
          '<p class="module-desc">从碱基组成、GC 结构到逐条序列细节，检查当前数据集的整体状态。全部指标在当前浏览器内即时计算。</p>',
        '</div>',
        '<div class="module-head__side">',
          '<div class="module-head__meta">',
            '<span class="chip">' + records.length + ' 条记录</span>',
            '<span class="chip chip--accent">' + U.fmtInt(info.totalLength) + ' bp</span>',
          '</div>',
          '<div class="module-head__hint">坐标起点为 1 · 等宽序列视图</div>',
        '</div>',
      '</header>',

      '<div class="data-strip">',
        '<span class="data-strip__tag">' + (dataset.simulated === false ? '本地' : '模拟') + '</span>',
        '<div class="data-strip__body">' + U.esc(simBody) + '</div>',
      '</div>',

      '<div class="module-stack">',
        '<div class="kpi-grid kpi-grid--five">',
          kpis.map(function (kpi) {
            return '<div class="kpi">' +
              '<span class="kpi__label">' + kpi.label + '</span>' +
              '<div class="kpi__value">' + kpi.value + (kpi.unit ? '<span class="kpi__unit">' + kpi.unit + '</span>' : '') + '</div>' +
              '<div class="kpi__foot">' + U.esc(kpi.foot) + '</div>' +
            '</div>';
          }).join(''),
        '</div>',

        '<div class="overview-charts">',
          '<section class="panel gc-panel">',
            '<div class="panel-head">',
              '<div class="panel-head__title"><b>GC 含量与 GC skew</b><span>GC / 偏斜</span></div>',
              '<div class="panel-head__meta">滑窗 · 步长 = 窗口 / 4 · 坐标起点为 1</div>',
            '</div>',
            '<div class="panel-body gc-body">',
              '<div class="chart-toolbar">',
                '<div class="chart-toolbar__left">',
                  '<label class="field field--inline" for="gc-seq">',
                    '<span class="field__label">当前序列</span>',
                    '<select class="select" id="gc-seq">' + seqOptions + '</select>',
                  '</label>',
                '</div>',
                '<div class="chart-toolbar__right">',
                  '<span class="field__label">窗口</span>',
                  '<span class="seg" id="gc-window" role="group" aria-label="GC 窗口长度">',
                    '<button type="button" class="seg__item" data-win="20" aria-pressed="false">20 bp</button>',
                    '<button type="button" class="seg__item" data-win="50" aria-pressed="false">50 bp</button>',
                    '<button type="button" class="seg__item" data-win="100" aria-pressed="false">100 bp</button>',
                  '</span>',
                '</div>',
              '</div>',
              '<div class="chart-shell">',
                '<canvas class="chart-canvas" id="gc-canvas" aria-label="GC 含量与 GC skew 沿序列分布折线图"></canvas>',
              '</div>',
              '<div class="chart-caption">',
                '<span class="legend-inline"><span><i></i>GC 含量（左轴，%）</span><span><i class="swatch--info"></i>GC skew（右轴）</span></span>',
                '<span class="chart-note-line">skew = (G−C)/(G+C) · 悬停查看窗口值</span>',
              '</div>',
            '</div>',
          '</section>',

          '<section class="panel composition-panel">',
            '<div class="panel-head">',
              '<div class="panel-head__title"><b>碱基组成</b><span>组成</span></div>',
              '<div class="panel-head__meta">' + U.esc(active.name) + ' · 随当前序列</div>',
            '</div>',
            '<div class="panel-body basecomp">',
              '<div>',
                '<div class="basecomp__head">',
                  '<span class="basecomp__title">' + U.esc(active.name) + '</span>',
                  '<span class="basecomp__record">' + U.fmtInt(active.seq.length) + ' bp</span>',
                '</div>',
                '<div class="composition-strip">' + strip + '</div>',
                '<div class="comp-list">' + compRows + '</div>',
              '</div>',
              '<div class="basecomp__foot">',
                '<span>G+C / 全部碱基</span>',
                '<span class="basecomp__gc">' + U.fixed(S.gcContent(active.seq), 2) + '%</span>',
              '</div>',
            '</div>',
          '</section>',
        '</div>',

        '<section class="panel table-panel">',
          '<div class="panel-head">',
            '<div class="panel-head__title"><b>序列详情</b><span>逐条序列</span></div>',
            '<div class="panel-head__meta">点击一行切换当前序列</div>',
          '</div>',
          '<div class="table-wrap">',
            '<table class="table table--dense">',
              '<thead><tr>',
                '<th>序列</th>',
                '<th class="num">长度 (bp)</th>',
                '<th class="num">GC (%)</th>',
                '<th class="num">N</th>',
                '<th class="num">Tm Wallace (℃)</th>',
                '<th class="num">Tm GC 法 (℃)</th>',
                '<th class="num">分子量 (kDa)</th>',
              '</tr></thead>',
              '<tbody>' + detRows + '</tbody>',
            '</table>',
          '</div>',
          '<div class="panel-note">Tm 为近似值。Wallace 规则仅适用于约 14 bp 以内的短寡核苷酸，超出适用范围时显示“不适用”；GC 法使用 64.9 + 41×(GC−16.4)/N。分子量为无盐双链 DNA 近似，N 碱基不计入。</div>',
        '</section>',

        '<section class="panel browser-panel">',
          '<div class="panel-head">',
            '<div class="panel-head__title"><b>序列浏览器</b><span>60 列视图</span></div>',
            '<div class="browser-legend" aria-label="碱基颜色图例">',
              '<span><i class="b-A"></i>A</span><span><i class="b-T"></i>T</span>',
              '<span><i class="b-G"></i>G</span><span><i class="b-C"></i>C</span>',
              '<span><i class="b-N"></i>N</span>',
            '</div>',
          '</div>',
          '<div class="browser-toolbar">',
            '<div class="browser-toolbar__record">',
              '<span class="browser-toolbar__name">' + U.esc(active.name) + '</span>',
              '<span class="badge badge--neutral">' + U.fmtInt(active.seq.length) + ' bp</span>',
            '</div>',
            '<span class="mono-xs dim">60 列 / 行 · 显示起点与终点坐标</span>',
          '</div>',
          '<div class="browser-scroll">',
            '<div class="browser-inner">',
              '<div class="browser-row browser-row--ruler">',
                '<span class="browser-gutter"><span class="line-no">行</span><span class="coord">bp</span></span>',
                '<span class="browser-line">' + buildRulerBlocks() + '</span>',
                '<span class="browser-end">60</span>',
              '</div>',
              buildBrowser(active.seq),
            '</div>',
          '</div>',
        '</section>',
      '</div>',
      '</section>'
    ].join('');

    container.innerHTML = html;

    var chartCanvas = container.querySelector('#gc-canvas');
    var activeTrack = S.gcSkewTrack(active.seq, preferredWindow, Math.max(1, Math.floor(preferredWindow / 4)));
    var hoverIndex = -1;
    var chartWidth = 0;

    function drawChart(ctx2, width, height) {
      chartWidth = width;
      var pad = { l: 42, r: 42, t: 28, b: 40 };
      var pw = Math.max(40, width - pad.l - pad.r);
      var ph = Math.max(40, height - pad.t - pad.b);
      var x0 = pad.l;
      var y0 = pad.t;
      var baseY = y0 + ph;
      var P = U.PALETTE;

      ctx2.clearRect(0, 0, width, height);
      ctx2.save();
      ctx2.font = '10px ' + U.MONO;
      ctx2.lineJoin = 'round';
      ctx2.lineCap = 'round';

      function yGC(value) { return y0 + (1 - Math.max(0, Math.min(100, value)) / 100) * ph; }
      function ySkew(value) { return y0 + (1 - (Math.max(-1, Math.min(1, value)) + 1) / 2) * ph; }
      function xAt(fraction) { return x0 + Math.max(0, Math.min(1, fraction)) * pw; }

      ctx2.lineWidth = 1;
      ctx2.strokeStyle = P.line;
      [0, 25, 50, 75, 100].forEach(function (value) {
        var y = yGC(value);
        ctx2.beginPath();
        ctx2.setLineDash(value === 0 || value === 100 ? [] : [2, 3]);
        ctx2.moveTo(x0, y + 0.5);
        ctx2.lineTo(x0 + pw, y + 0.5);
        ctx2.stroke();
      });
      ctx2.setLineDash([]);

      // 右侧 GC skew 零线，与 GC 50% 线重合，使用语义色区分。
      ctx2.strokeStyle = 'rgba(46,116,133,.55)';
      ctx2.setLineDash([2, 3]);
      ctx2.beginPath();
      ctx2.moveTo(x0, ySkew(0) + 0.5);
      ctx2.lineTo(x0 + pw, ySkew(0) + 0.5);
      ctx2.stroke();
      ctx2.setLineDash([]);

      // y 轴标签
      ctx2.fillStyle = P.ink4;
      ctx2.textAlign = 'right';
      ctx2.textBaseline = 'middle';
      [0, 25, 50, 75, 100].forEach(function (value) {
        ctx2.fillText(value + '', x0 - 7, yGC(value));
      });
      ctx2.textAlign = 'left';
      ctx2.fillText('+1', x0 + pw + 7, ySkew(1));
      ctx2.fillText('0', x0 + pw + 7, ySkew(0));
      ctx2.fillText('−1', x0 + pw + 7, ySkew(-1));
      ctx2.fillStyle = P.ink3;
      ctx2.textBaseline = 'alphabetic';
      ctx2.fillText('GC%', 7, 12);
      ctx2.fillText('skew', x0 + pw + 7, 12);

      // x 轴刻度
      var ticks = [0, 0.25, 0.5, 0.75, 1];
      ctx2.strokeStyle = P.line2;
      ctx2.fillStyle = P.ink4;
      ctx2.textBaseline = 'top';
      ticks.forEach(function (fraction) {
        var x = xAt(fraction);
        ctx2.beginPath();
        ctx2.moveTo(x + 0.5, baseY);
        ctx2.lineTo(x + 0.5, baseY + 3);
        ctx2.stroke();
        var label = String(1 + Math.round(fraction * Math.max(0, active.seq.length - 1)));
        ctx2.textAlign = fraction === 0 ? 'left' : (fraction === 1 ? 'right' : 'center');
        ctx2.fillText(label, x, baseY + 7);
      });
      ctx2.textAlign = 'right';
      ctx2.fillText('位置 (bp)', width - 4, height - 10);

      if (!activeTrack.length) {
        ctx2.fillStyle = P.ink3;
        ctx2.textAlign = 'center';
        ctx2.textBaseline = 'middle';
        ctx2.font = '11px ' + U.SANS;
        ctx2.fillText('当前序列没有可计算的窗口', x0 + pw / 2, y0 + ph / 2);
        ctx2.restore();
        return;
      }

      // GC 面积与折线
      var pts = activeTrack.map(function (point) {
        var mid = point.start - 1 + (point.end - point.start + 1) / 2;
        return {
          x: xAt(mid / Math.max(1, active.seq.length)),
          y: yGC(point.gc),
          yS: ySkew(point.skew),
          point: point
        };
      });

      ctx2.beginPath();
      pts.forEach(function (pt, index) {
        if (index === 0) ctx2.moveTo(pt.x, pt.y);
        else ctx2.lineTo(pt.x, pt.y);
      });
      ctx2.lineTo(pts[pts.length - 1].x, baseY);
      ctx2.lineTo(pts[0].x, baseY);
      ctx2.closePath();
      ctx2.fillStyle = 'rgba(0,113,227,.075)';
      ctx2.fill();

      ctx2.beginPath();
      pts.forEach(function (pt, index) {
        if (index === 0) ctx2.moveTo(pt.x, pt.y);
        else ctx2.lineTo(pt.x, pt.y);
      });
      ctx2.strokeStyle = P.accent;
      ctx2.lineWidth = 1.25;
      ctx2.stroke();

      // GC skew 折线
      ctx2.beginPath();
      pts.forEach(function (pt, index) {
        if (index === 0) ctx2.moveTo(pt.x, pt.yS);
        else ctx2.lineTo(pt.x, pt.yS);
      });
      ctx2.strokeStyle = P.info;
      ctx2.lineWidth = 1;
      ctx2.stroke();

      if (hoverIndex >= 0 && hoverIndex < pts.length) {
        var hp = pts[hoverIndex];
      ctx2.strokeStyle = 'rgba(21,26,36,.24)';
        ctx2.lineWidth = 1;
        ctx2.setLineDash([2, 3]);
        ctx2.beginPath();
        ctx2.moveTo(hp.x + 0.5, y0);
        ctx2.lineTo(hp.x + 0.5, baseY);
        ctx2.stroke();
        ctx2.setLineDash([]);
        ctx2.fillStyle = P.paper2;
        ctx2.strokeStyle = P.accent;
        ctx2.lineWidth = 1.25;
        ctx2.beginPath();
        ctx2.arc(hp.x, hp.y, 2.8, 0, Math.PI * 2);
        ctx2.fill();
        ctx2.stroke();
        ctx2.fillStyle = P.paper2;
        ctx2.strokeStyle = P.info;
        ctx2.beginPath();
        ctx2.arc(hp.x, hp.yS, 2.3, 0, Math.PI * 2);
        ctx2.fill();
        ctx2.stroke();
      }
      ctx2.restore();
    }

    if (chartCanvas) {
      chart = U.mountCanvas(chartCanvas, 236, drawChart);
      var moveHandler = function (event) {
        if (!chartCanvas || !activeTrack.length) return;
        var rect = chartCanvas.getBoundingClientRect();
        var x = event.clientX - rect.left;
        var padL = 42;
        var padR = 42;
        var width = chart.width;
        var pw = width - padL - padR;
        if (x < padL || x > padL + pw) {
          hoverIndex = -1;
          chart.redraw();
          U.hideTip();
          return;
        }
        var fraction = (x - padL) / pw;
        var index = Math.max(0, Math.min(activeTrack.length - 1, Math.round(fraction * Math.max(0, activeTrack.length - 1))));
        if (index !== hoverIndex) {
          hoverIndex = index;
          chart.redraw();
        }
        var point = activeTrack[index];
        U.tip(
          '窗口 ' + point.start + '–' + point.end + ' bp\nGC  ' + point.gc.toFixed(1) + '%\nskew ' + (point.skew >= 0 ? '+' : '') + point.skew.toFixed(3),
          event.clientX,
          event.clientY
        );
      };
      var leaveHandler = function () {
        hoverIndex = -1;
        if (chart) chart.redraw();
        U.hideTip();
      };
      chartCanvas.addEventListener('mousemove', moveHandler);
      chartCanvas.addEventListener('mouseleave', leaveHandler);
    }

    var windowButtons = container.querySelectorAll('#gc-window [data-win]');
    function syncWindowButtons() {
      windowButtons.forEach(function (button) {
        button.setAttribute('aria-pressed', Number(button.getAttribute('data-win')) === preferredWindow ? 'true' : 'false');
      });
    }
    syncWindowButtons();
    windowButtons.forEach(function (button) {
      button.addEventListener('click', function () {
        preferredWindow = Number(button.getAttribute('data-win')) || 50;
        activeTrack = S.gcSkewTrack(active.seq, preferredWindow, Math.max(1, Math.floor(preferredWindow / 4)));
        hoverIndex = -1;
        U.hideTip();
        syncWindowButtons();
        if (chart) chart.redraw();
      });
    });

    var seqSelect = container.querySelector('#gc-seq');
    if (seqSelect) {
      seqSelect.addEventListener('change', function () {
        ctx.setActive(Number(seqSelect.value));
      });
    }

    var detailRows = container.querySelectorAll('.table-panel tbody tr[data-index]');
    detailRows.forEach(function (row) {
      row.addEventListener('click', function () {
        ctx.setActive(Number(row.getAttribute('data-index')));
      });
      row.addEventListener('keydown', function (event) {
        if (event.key === 'Enter' || event.key === ' ') {
          event.preventDefault();
          ctx.setActive(Number(row.getAttribute('data-index')));
        }
      });
    });

    ctx.setExport(function () {
      var fasta = wrapFasta(records);
      U.download(U.safeFilename(dataset.id) + '.fasta', fasta, 'text/fasta;charset=utf-8');
      U.toast('已导出当前数据集 FASTA');
    });

    return {
      destroy: function () {
        if (chart) chart.destroy();
        U.hideTip();
      }
    };
  }

  UI.overview = {
    render: render
  };
})(typeof globalThis !== 'undefined' ? globalThis : this);
