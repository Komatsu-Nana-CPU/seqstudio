(function (root) {
  'use strict';

  var UI = root.SeqUI = root.SeqUI || {};
  var Core = root.SeqCore;
  var K = Core.codon;

  function isCdsSet(records) {
    if (!records || !records.length) return false;
    return records.every(function (record) {
      var seq = record.seq;
      return seq.length >= 6 && seq.length % 3 === 0 &&
        seq.slice(0, 3) === 'ATG' &&
        /^(TAA|TAG|TGA)$/.test(seq.slice(-3));
    });
  }

  function csvCell(value) {
    var text = String(value == null ? '' : value);
    if (/[",\n]/.test(text)) return '"' + text.replace(/"/g, '""') + '"';
    return text;
  }

  function meanCai(list) {
    var values = list.map(function (item) { return item.cai; }).filter(function (value) { return value > 0; });
    if (!values.length) return 0;
    return values.reduce(function (a, b) { return a + b; }, 0) / values.length;
  }

  function render(container, ctx) {
    var U = UI.util;
    var currentDataset = ctx.getDataset();
    var fallback = currentDataset.id !== 'demo-cds' && !isCdsSet(currentDataset.records);
    var sourceDataset = fallback ? Core.data.getDataset('demo-cds') : currentDataset;
    var records = sourceDataset.records;
    var analysis = K.analyze(records);
    var charts = [];
    var mean = meanCai(analysis.cai);
    var maxRscu = analysis.rscu.reduce(function (max, row) { return Math.max(max, row.rscu); }, 0);
    var maxRscuAxis = Math.max(1, Math.ceil(maxRscu));
    var avgLength = records.reduce(function (sum, record) { return sum + record.seq.length; }, 0) / Math.max(1, records.length);

    var kpis = [
      { label: 'CDS 数', value: records.length, unit: '', foot: '参与合并统计的全部 CDS' },
      { label: '总密码子', value: U.fmtInt(analysis.codonCount), unit: '', foot: '含终止密码子' },
      { label: 'GC3s', value: U.fixed(analysis.gc3s * 100, 1), unit: '%', foot: '同义第三位 G+C 比例' },
      { label: 'ENC', value: U.fixed(analysis.enc, 1), unit: '', foot: '理论范围 20–61' },
      { label: '平均 CAI', value: U.fixed(mean, 3), unit: '', foot: '排除 Met / Trp / 终止' }
    ];

    var encPercent = ((analysis.enc - 20) / 41) * 100;
    encPercent = Math.max(0, Math.min(100, encPercent));

    var caiSorted = analysis.cai.slice().sort(function (a, b) { return b.cai - a.cai; });
    var caiRows = caiSorted.map(function (item) {
      return '<div class="cai-row">' +
        '<span class="cai-name" title="' + U.esc(item.name) + '">' + U.esc(item.name) + '</span>' +
        '<span class="cai-track"><span class="cai-fill" style="width:' + (item.cai * 100).toFixed(2) + '%"></span></span>' +
        '<span class="cai-value">' + U.fixed(item.cai, 3) + '</span>' +
      '</div>';
    }).join('');

    var tableRows = '';
    var prevGroup = -1;
    analysis.rscu.forEach(function (row) {
      var groupStart = row.groupIndex !== prevGroup;
      prevGroup = row.groupIndex;
      var aaLabel = row.aa === '*' ? '终止' : (row.aaName + ' · ' + row.aaCn);
      tableRows += '<tr class="' + (groupStart ? 'group-start ' : '') + (row.aa === '*' ? 'is-stop' : '') + '">' +
        '<td class="codon-cell">' + row.codon + '</td>' +
        '<td class="aa-cell"><span class="aa-letter">' + (row.aa === '*' ? '*' : row.aa) + '</span>' + aaLabel + '</td>' +
        '<td class="num mono">' + U.fmtInt(row.count) + '</td>' +
        '<td class="num mono">' + U.fixed(row.percent, 2) + '</td>' +
        '<td class="num mono rscu-cell">' + U.fixed(row.rscu, 3) +
          '<span class="rscu-bar"><span style="width:' + (maxRscu ? Math.min(100, row.rscu / maxRscu * 100) : 0).toFixed(2) + '%"></span></span></td>' +
      '</tr>';
    });

    var sourceText = fallback
      ? '<strong>数据源已切换</strong> · 当前数据集不是完整 CDS 集，密码子统计使用内置 demo-cds 的 ' + records.length + ' 条模拟 CDS。'
      : '<strong>' + (sourceDataset.simulated === false ? '本地 CDS 集' : '当前 CDS 集') + '</strong> · 使用当前数据集的 ' + records.length + ' 条 CDS 计算。' +
        (sourceDataset.simulated === false ? '' : ' 序列均为模拟数据，不对应真实基因。');
    var sourceAction = fallback
      ? '<button type="button" class="btn btn--sm data-strip__action" id="codon-load-cds">载入 CDS 集</button>'
      : '';
    var sourceTag = fallback ? '来源' : (sourceDataset.simulated === false ? '本地' : '模拟');

    container.innerHTML = [
      '<section class="module module--codon">',
      '<header class="module-head">',
        '<div class="module-head__main">',
      '<div class="eyebrow">模块 04 / 密码子偏好性</div>',
      '<h1 class="title">密码子偏好性</h1>',
          '<p class="module-desc">基于一组 CDS 计算 RSCU、CAI、ENC 与 GC3s。条形图与散点均使用合并后的密码子计数，统计在当前浏览器内完成。</p>',
        '</div>',
        '<div class="module-head__side">',
          '<div class="module-head__meta">',
            '<span class="chip">' + records.length + ' 条 CDS</span>',
            '<span class="chip">64 个密码子</span>',
          '</div>',
          '<div class="module-head__hint">数据源：' + U.esc(sourceDataset.name) + '</div>',
        '</div>',
      '</header>',

      '<div class="data-strip' + (fallback ? ' data-strip--warn' : '') + '">',
        '<span class="data-strip__tag">' + sourceTag + '</span>',
        '<div class="data-strip__body">' + sourceText + (fallback ? ' 所有序列均为可复现的模拟数据，不代表真实物种。' : '') + '</div>',
        sourceAction,
      '</div>',

      '<div class="module-stack">',
        '<div class="kpi-grid kpi-grid--five codon-kpis">',
          kpis.map(function (kpi) {
            return '<div class="kpi"><span class="kpi__label">' + kpi.label + '</span>' +
              '<div class="kpi__value">' + kpi.value + (kpi.unit ? '<span class="kpi__unit">' + kpi.unit + '</span>' : '') + '</div>' +
              '<div class="kpi__foot">' + U.esc(kpi.foot) + '</div></div>';
          }).join(''),
        '</div>',

        '<section class="panel codon-chart-panel">',
          '<div class="panel-head">',
            '<div class="panel-head__title"><b>RSCU · 相对同义密码子使用度</b><span>64 个密码子</span></div>',
            '<div class="panel-head__meta">按氨基酸分组 · 1 表示无偏好</div>',
          '</div>',
          '<div class="rscu-body">',
            '<canvas class="rscu-canvas" id="rscu-canvas" aria-label="64 个密码子的 RSCU 条形图"></canvas>',
            '<div class="rscu-legend">',
              '<div class="rscu-legend__items">',
              '<span><i style="background:#0071e3"></i>RSCU &gt; 1 · 使用偏多</span>',
              '<span><i style="background:#8bc9ff"></i>RSCU &lt; 1 · 使用偏少</span>',
              '<span><i style="background:#a7b0bf"></i>终止密码子</span>',
              '</div>',
              '<span>RSCU &gt; 1 表示该密码子使用频率高于同义密码子均值</span>',
            '</div>',
          '</div>',
        '</section>',

        '<div class="codon-lower">',
          '<section class="panel scatter-panel">',
            '<div class="panel-head">',
              '<div class="panel-head__title"><b>GC3s – ENC 散点</b><span>偏好分布</span></div>',
              '<div class="panel-head__meta">每条 CDS 一个点</div>',
            '</div>',
            '<div class="panel-body scatter-body"><canvas class="scatter-canvas" id="scatter-canvas" aria-label="GC3s 与 ENC 散点图及期望曲线"></canvas></div>',
            '<div class="scatter-note">',
              '<span class="legend-inline"><span><i class="dot"></i>观测 CDS</span><span><i class="line-ddd"></i>Wright 期望曲线</span></span>',
              '<span>ENC<sub>exp</sub> = 2 + s + 29 / (s² + (1−s)²)，s = GC3s</span>',
            '</div>',
          '</section>',

          '<aside class="codon-insights">',
            '<div class="panel-head"><div class="panel-head__title"><b>偏好指标</b><span>偏好摘要</span></div>' +
              '<div class="panel-head__meta">CDS 合并统计</div></div>',
            '<div class="enc-section">',
              '<div class="enc-head"><div><div class="enc-head__label">有效密码子数 ENC</div>' +
                '<div class="enc-value">' + U.fixed(analysis.enc, 1) + '<small>/ 61</small></div></div>' +
                '<span class="badge ' + (analysis.enc >= 50 ? 'badge--ok' : (analysis.enc < 35 ? 'badge--warn' : 'badge--neutral')) + '">' +
                (analysis.enc >= 50 ? '使用较均衡' : (analysis.enc < 35 ? '偏倚较强' : '中等偏倚')) + '</span></div>',
              '<div class="enc-gauge">',
                '<div class="enc-gauge__track"><span class="enc-gauge__fill" style="width:' + encPercent.toFixed(2) + '%"></span>' +
                  '<span class="enc-gauge__marker" style="left:calc(' + encPercent.toFixed(2) + '% - 1px)"></span></div>',
                '<div class="enc-gauge__ticks"><span>20</span><span>30</span><span>40</span><span>50</span><span>61</span></div>',
              '</div>',
              '<p class="enc-caption">越接近 61，同义密码子使用越均衡；越接近 20，偏倚越强。统计不含终止密码子与单一同义密码子。</p>',
            '</div>',
            '<div class="cai-section">',
              '<div class="cai-head"><span class="cai-head__label">CAI · 每条 CDS</span><span class="mono-xs dim">0 → 1</span></div>',
              '<div class="cai-list">' + caiRows + '</div>',
              '<p class="enc-caption">CAI 为同义密码子相对适应度的几何平均；排除 Met、Trp 与终止密码子。</p>',
            '</div>',
          '</aside>',
        '</div>',

        '<section class="panel codon-table-panel">',
          '<div class="panel-head">',
            '<div class="panel-head__title"><b>密码子统计表</b><span>统计明细</span></div>',
            '<div class="panel-head__meta">频率 = 计数 / 全部有效密码子</div>',
            '<div class="panel-head__actions"><button type="button" class="btn btn--sm btn--quiet" id="codon-export">CSV</button></div>',
          '</div>',
          '<div class="table-wrap table-wrap--bordered codon-table-wrap">',
            '<table class="table table--dense codon-table">',
              '<thead><tr><th>密码子</th><th>氨基酸</th><th class="num">计数</th><th class="num">频率 (%)</th><th class="num">RSCU</th></tr></thead>',
              '<tbody>' + tableRows + '</tbody>',
            '</table>',
          '</div>',
          '<div class="codon-formula-strip">',
            '<span><strong>RSCU</strong> = 观测数 × 同义密码子数 / 该氨基酸总观测数</span>',
            '<span><strong>ENC</strong> = Wright 有效密码子数，理论范围 20–61</span>',
            '<span><strong>GC3s</strong> = 同义第三位 G+C 比例</span>',
            '<span>终止密码子单列；CAI、ENC 不使用终止与单一同义密码子组</span>',
          '</div>',
        '</section>',
      '</div>',
      '</section>'
    ].join('');

    var rscuCanvas = container.querySelector('#rscu-canvas');
    var scatterCanvas = container.querySelector('#scatter-canvas');
    var rscuHover = -1;
    var scatterHover = -1;

    if (rscuCanvas) {
      var groupCenters = [];
      var cursor = 0;
      K.CODON_GROUPS.forEach(function (group) {
        groupCenters.push({
          aa: group.aa,
          start: cursor,
          count: group.codons.length,
          center: cursor + group.codons.length / 2
        });
        cursor += group.codons.length;
      });

      var drawRscu = function (ctx2, width, height) {
        var P = U.PALETTE;
        var l = 38;
        var r = 10;
        var t = 27;
        var b = 82;
        var pw = Math.max(100, width - l - r);
        var ph = Math.max(80, height - t - b);
        var n = analysis.rscu.length;
        var slot = pw / n;
        var barW = Math.max(3, slot * 0.64);
        var baseY = t + ph;
        var maxY = maxRscuAxis;
        var rscuHigh = ctx2.createLinearGradient(0, baseY, 0, t);
        rscuHigh.addColorStop(0, '#0067d7');
        rscuHigh.addColorStop(1, '#55adff');
        var rscuLow = ctx2.createLinearGradient(0, baseY, 0, t);
        rscuLow.addColorStop(0, '#7fb7e7');
        rscuLow.addColorStop(1, '#c7e6ff');
        var px = function (index) { return l + slot * index + slot / 2; };
        var py = function (value) { return baseY - (value / maxY) * ph; };

        ctx2.clearRect(0, 0, width, height);
        ctx2.font = '10px ' + U.MONO;
        ctx2.fillStyle = P.ink4;
        ctx2.textAlign = 'right';
        ctx2.textBaseline = 'middle';
        for (var tick = 0; tick <= maxY; tick++) {
          var y = py(tick);
          ctx2.strokeStyle = P.line;
          ctx2.lineWidth = 1;
          ctx2.setLineDash(tick === 0 ? [] : [2, 3]);
          ctx2.beginPath();
          ctx2.moveTo(l, y + 0.5);
          ctx2.lineTo(l + pw, y + 0.5);
          ctx2.stroke();
          ctx2.setLineDash([]);
          ctx2.fillStyle = P.ink4;
          ctx2.fillText(String(tick), l - 6, y);
        }

        // 分组分隔线与组名
        groupCenters.forEach(function (group, gi) {
          if (gi > 0) {
            var gx = l + group.start * slot;
            ctx2.strokeStyle = P.line2;
            ctx2.lineWidth = 1;
            ctx2.setLineDash([2, 3]);
            ctx2.beginPath();
            ctx2.moveTo(gx + 0.5, t);
            ctx2.lineTo(gx + 0.5, baseY);
            ctx2.stroke();
            ctx2.setLineDash([]);
          }
          ctx2.fillStyle = group.aa === '*' ? P.ink4 : P.ink3;
          ctx2.font = '10px ' + U.MONO;
          ctx2.textAlign = 'center';
          ctx2.textBaseline = 'alphabetic';
          ctx2.fillText(group.aa, l + group.center * slot, t - 8);
        });

        analysis.rscu.forEach(function (row, index) {
          var x = px(index) - barW / 2;
          var h = row.rscu / maxY * ph;
          var fill;
          if (row.aa === '*') fill = index % 2 ? '#c0c8d5' : '#a7b0bf';
          else fill = row.rscu > 1 ? rscuHigh : rscuLow;
          if (rscuHover === index) fill = row.aa === '*' ? P.ink3 : P.accent2;
          ctx2.fillStyle = fill;
          if (h > 0) {
            ctx2.beginPath();
            ctx2.roundRect(x, baseY - h, barW, h, [Math.min(3, barW / 2), Math.min(3, barW / 2), 0, 0]);
            ctx2.fill();
          }
          if (rscuHover === index && h > 0) {
            ctx2.strokeStyle = P.ink;
            ctx2.lineWidth = 1;
            ctx2.beginPath();
            ctx2.roundRect(x + 0.5, baseY - h + 0.5, barW - 1, h - 1, 2);
            ctx2.stroke();
          }
        });

        ctx2.strokeStyle = P.ink4;
        ctx2.lineWidth = 1;
        ctx2.beginPath();
        ctx2.moveTo(l, baseY + 0.5);
        ctx2.lineTo(l + pw, baseY + 0.5);
        ctx2.stroke();

        // 横轴密码子标签
        ctx2.fillStyle = P.ink4;
        ctx2.font = '10px ' + U.MONO;
        analysis.rscu.forEach(function (row, index) {
          ctx2.save();
          ctx2.translate(px(index), baseY + 12);
          ctx2.rotate(-Math.PI / 3);
          ctx2.textAlign = 'right';
          ctx2.textBaseline = 'middle';
          ctx2.fillStyle = rscuHover === index ? P.ink : P.ink3;
          ctx2.fillText(row.codon, 0, 0);
          ctx2.restore();
        });
        ctx2.fillStyle = P.ink4;
        ctx2.font = '10px ' + U.MONO;
        ctx2.textAlign = 'right';
        ctx2.fillText('密码子', width - r, height - 5);
        ctx2.textAlign = 'left';
        ctx2.fillText('RSCU', 3, t - 12);
      };

      var rscuChart = U.mountCanvas(rscuCanvas, 350, drawRscu);
      charts.push(rscuChart);
      rscuCanvas.addEventListener('mousemove', function (event) {
        var rect = rscuCanvas.getBoundingClientRect();
        var x = event.clientX - rect.left;
        var y = event.clientY - rect.top;
        var l = 38;
        var r = 10;
        var t = 27;
        var b = 82;
        var pw = Math.max(100, rscuChart.width - l - r);
        var ph = Math.max(80, rscuChart.height - t - b);
        if (x < l || x > l + pw || y < t || y > t + ph) {
          if (rscuHover !== -1) {
            rscuHover = -1;
            rscuChart.redraw();
          }
          U.hideTip();
          return;
        }
        var n = analysis.rscu.length;
        var index = Math.floor((x - l) / (pw / n));
        index = Math.max(0, Math.min(n - 1, index));
        if (index !== rscuHover) {
          rscuHover = index;
          rscuChart.redraw();
        }
        var row = analysis.rscu[index];
        U.tip(row.codon + ' · ' + (row.aa === '*' ? '终止' : row.aaName) + '\n计数 ' + row.count +
          ' · 频率 ' + row.percent.toFixed(2) + '%\nRSCU ' + row.rscu.toFixed(3), event.clientX, event.clientY);
      });
      rscuCanvas.addEventListener('mouseleave', function () {
        rscuHover = -1;
        rscuChart.redraw();
        U.hideTip();
      });
    }

    if (scatterCanvas) {
      var points = analysis.perCds.map(function (item, index) {
        var cai = analysis.cai[index];
        return {
          name: item.name,
          gc3s: item.gc3s,
          enc: item.enc,
          cai: cai ? cai.cai : 0,
          x: 0,
          y: 0
        };
      });
      var drawScatter = function (ctx2, width, height) {
        var P = U.PALETTE;
        var l = 42;
        var r = 16;
        var t = 17;
        var b = 38;
        var pw = Math.max(80, width - l - r);
        var ph = Math.max(80, height - t - b);
        var baseY = t + ph;
        var mx = function (v) { return l + Math.max(0, Math.min(1, v)) * pw; };
        var my = function (v) { return baseY - ((Math.max(20, Math.min(61, v)) - 20) / 41) * ph; };
        ctx2.clearRect(0, 0, width, height);
        ctx2.font = '10px ' + U.MONO;
        ctx2.lineWidth = 1;
        var xticks = [0, 0.25, 0.5, 0.75, 1];
        xticks.forEach(function (value) {
          var x = mx(value);
          ctx2.strokeStyle = P.line;
          ctx2.setLineDash([2, 3]);
          ctx2.beginPath();
          ctx2.moveTo(x + 0.5, t);
          ctx2.lineTo(x + 0.5, baseY);
          ctx2.stroke();
          ctx2.setLineDash([]);
          ctx2.fillStyle = P.ink4;
          ctx2.textAlign = value === 0 ? 'left' : (value === 1 ? 'right' : 'center');
          ctx2.textBaseline = 'top';
          ctx2.fillText(value.toFixed(2).replace(/0$/, '').replace(/\.$/, ''), x, baseY + 7);
        });
        [20, 30, 40, 50, 60].forEach(function (value) {
          var y = my(value);
          ctx2.strokeStyle = value === 20 ? P.line2 : P.line;
          ctx2.setLineDash(value === 20 ? [] : [2, 3]);
          ctx2.beginPath();
          ctx2.moveTo(l, y + 0.5);
          ctx2.lineTo(l + pw, y + 0.5);
          ctx2.stroke();
          ctx2.setLineDash([]);
          ctx2.fillStyle = P.ink4;
          ctx2.textAlign = 'right';
          ctx2.textBaseline = 'middle';
          ctx2.fillText(String(value), l - 7, y);
        });
        ctx2.strokeStyle = P.ink4;
        ctx2.setLineDash([]);
        ctx2.beginPath();
        ctx2.moveTo(l, baseY + 0.5);
        ctx2.lineTo(l + pw, baseY + 0.5);
        ctx2.stroke();

        // Wright 期望曲线
        ctx2.beginPath();
        var started = false;
        for (var i = 0; i <= 100; i++) {
          var s = i / 100;
          var expected = Math.min(61, K.encExpected(s));
          var px = mx(s);
          var py = my(expected);
          if (!started) {
            ctx2.moveTo(px, py);
            started = true;
          } else {
            ctx2.lineTo(px, py);
          }
        }
        ctx2.strokeStyle = P.info;
        ctx2.lineWidth = 1.25;
        ctx2.setLineDash([3, 3]);
        ctx2.stroke();
        ctx2.setLineDash([]);

        var mesh = [];
        points.forEach(function (point, index) {
          point.x = mx(point.gc3s);
          point.y = my(point.enc);
          mesh.push({ point: point, index: index });
          ctx2.beginPath();
          ctx2.arc(point.x, point.y, scatterHover === index ? 4 : 3, 0, Math.PI * 2);
          ctx2.fillStyle = scatterHover === index ? P.bad : P.accent;
          ctx2.fill();
          ctx2.strokeStyle = P.paper2;
          ctx2.lineWidth = 1;
          ctx2.stroke();
        });

        ctx2.fillStyle = P.ink3;
        ctx2.textAlign = 'right';
        ctx2.textBaseline = 'alphabetic';
        ctx2.fillText('GC3s', width - r, height - 8);
        ctx2.textAlign = 'left';
        ctx2.fillText('ENC', 4, 12);
        if (!points.length) {
          ctx2.fillStyle = P.ink3;
          ctx2.textAlign = 'center';
          ctx2.fillText('没有可绘制的 CDS', l + pw / 2, t + ph / 2);
        }
      };

      var scatterChart = U.mountCanvas(scatterCanvas, 280, drawScatter);
      charts.push(scatterChart);
      scatterCanvas.addEventListener('mousemove', function (event) {
        var rect = scatterCanvas.getBoundingClientRect();
        var x = event.clientX - rect.left;
        var y = event.clientY - rect.top;
        var nearest = -1;
        var best = 12;
        points.forEach(function (point, index) {
          var dist = Math.sqrt(Math.pow(point.x - x, 2) + Math.pow(point.y - y, 2));
          if (dist < best) {
            best = dist;
            nearest = index;
          }
        });
        if (nearest !== scatterHover) {
          scatterHover = nearest;
          scatterChart.redraw();
        }
        if (nearest >= 0) {
          var item = points[nearest];
          U.tip(item.name + '\nGC3s ' + item.gc3s.toFixed(3) + '\nENC ' + item.enc.toFixed(1) + '\nCAI ' + item.cai.toFixed(3), event.clientX, event.clientY);
        } else {
          U.hideTip();
        }
      });
      scatterCanvas.addEventListener('mouseleave', function () {
        scatterHover = -1;
        scatterChart.redraw();
        U.hideTip();
      });
    }

    function exportCsv() {
      var lines = [['密码子', '氨基酸', '计数', '频率', 'RSCU']];
      analysis.rscu.forEach(function (row) {
        lines.push([row.codon, row.aa === '*' ? '终止' : row.aaName, row.count, row.frequency, row.rscu]);
      });
      var csv = '\uFEFF' + lines.map(function (line) {
        return line.map(csvCell).join(',');
      }).join('\r\n');
      U.download('seqstudio_codon_usage.csv', csv, 'text/csv;charset=utf-8');
      U.toast('已导出密码子统计 CSV');
    }

    var exportButton = container.querySelector('#codon-export');
    if (exportButton) exportButton.addEventListener('click', exportCsv);

    var loadCds = container.querySelector('#codon-load-cds');
    if (loadCds) {
      loadCds.addEventListener('click', function () {
        ctx.loadDataset('demo-cds');
      });
    }

    ctx.setExport(exportCsv);

    return {
      destroy: function () {
        charts.forEach(function (item) {
          try { item.destroy(); } catch (err) { /* ignore */ }
        });
        charts = [];
        U.hideTip();
      }
    };
  }

  UI.codon = {
    render: render
  };
})(typeof globalThis !== 'undefined' ? globalThis : this);
