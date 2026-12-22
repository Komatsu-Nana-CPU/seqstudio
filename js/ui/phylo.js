(function (root) {
  'use strict';

  var UI = root.SeqUI = root.SeqUI || {};
  var Core = root.SeqCore;
  var P = Core.phylo;

  var preferredMethod = 'nj';
  var preferredModel = 'jc';
  var preferredLayout = 'rect';

  function methodLabel(method) {
    return method === 'upgma' ? 'UPGMA' : 'NJ';
  }

  function modelLabel(model) {
    return model === 'jc' ? 'Jukes-Cantor' : 'p-distance';
  }

  function cleanName(name) {
    var text = String(name == null ? '' : name);
    return text.length > 24 ? text.slice(0, 23) + '…' : text;
  }

  function niceScale(maxDepth, plotWidth) {
    if (!(maxDepth > 0) || !(plotWidth > 0)) return null;
    var raw = maxDepth * 80 / plotWidth;
    var magnitude = Math.pow(10, Math.floor(Math.log10(raw)));
    var candidates = [1, 2, 5, 10];
    for (var i = 0; i < candidates.length; i++) {
      var value = candidates[i] * magnitude;
      var px = value / maxDepth * plotWidth;
      if (px >= 42 && px <= 128) return { value: value, px: px };
    }
    var fallback = 10 * magnitude;
    return { value: fallback, px: fallback / maxDepth * plotWidth };
  }

  function scaleText(value) {
    if (value >= 0.01) return String(Number(value.toPrecision(3)));
    return String(Number(value.toPrecision(2)));
  }

  function buildTreeSvg(tree, layout, showSupport, U) {
    if (!tree) return '';
    var leaves = P.collectLeafNames(tree);
    var leafCount = leaves.length;
    var width = 760;
    var height = Math.max(330, leafCount * 42 + 90);
    var left = 18;
    var right = 178;
    var top = 28;
    var bottom = 58;
    var plotW = width - left - right;
    var availableH = height - top - bottom;
    var spacing = leafCount > 1 ? availableH / (leafCount - 1) : 0;
    var index = 0;
    var maxDepth = 0;

    function assign(node, depth) {
      node._depth = depth;
      var children = node.children || [];
      if (!children.length) {
        node._y = top + index * spacing;
        index++;
        if (depth > maxDepth) maxDepth = depth;
      } else {
        children.forEach(function (child) {
          assign(child, depth + Math.max(0, Number(child.length) || 0));
        });
        node._y = (children[0]._y + children[children.length - 1]._y) / 2;
      }
    }
    assign(tree, 0);
    if (maxDepth <= 0) maxDepth = 1;

    function setX(node) {
      node._x = left + (node._depth / maxDepth) * plotW;
      (node.children || []).forEach(setX);
    }
    setX(tree);

    var d = [];
    if (layout === 'slant') {
      (function walk(node) {
        (node.children || []).forEach(function (child) {
          d.push('M' + node._x.toFixed(2) + ',' + node._y.toFixed(2) + 'L' + child._x.toFixed(2) + ',' + child._y.toFixed(2));
          walk(child);
        });
      })(tree);
    } else {
      (function walk(node) {
        var children = node.children || [];
        if (children.length) {
          d.push('M' + node._x.toFixed(2) + ',' + children[0]._y.toFixed(2) + 'V' + children[children.length - 1]._y.toFixed(2));
          children.forEach(function (child) {
            d.push('M' + node._x.toFixed(2) + ',' + child._y.toFixed(2) + 'H' + child._x.toFixed(2));
            walk(child);
          });
        }
      })(tree);
    }

    var parts = [];
    parts.push('<svg class="tree-svg" viewBox="0 0 ' + width + ' ' + height + '" role="img" aria-label="系统发育树，' + leafCount + ' 个叶节点">');
    parts.push('<title>系统发育树 · ' + leafCount + ' 个叶节点</title>');
    parts.push('<path class="tree-branch" d="' + d.join(' ') + '"></path>');

    (function labels(node) {
      var children = node.children || [];
      if (!children.length) {
        var leafText = cleanName(node.name);
        parts.push('<g class="tree-leaf"><title>' + U.esc(node.name) + '</title>' +
          '<circle class="tree-node" cx="' + node._x.toFixed(2) + '" cy="' + node._y.toFixed(2) + '" r="2.6"></circle>' +
          '<text class="tree-label" x="' + (node._x + 8).toFixed(2) + '" y="' + node._y.toFixed(2) + '" dominant-baseline="middle">' + U.esc(leafText) + '</text></g>');
      } else {
        if (showSupport && node !== tree && node.support != null && Number(node.support) >= 50) {
          parts.push('<text class="tree-support" x="' + (node._x + 4).toFixed(2) + '" y="' + (node._y - 5).toFixed(2) + '">' + Math.round(Number(node.support)) + '</text>');
        }
        children.forEach(labels);
      }
    })(tree);

    var scale = niceScale(maxDepth, plotW);
    if (scale) {
      var sx = left;
      var sy = height - 22;
      parts.push('<path class="tree-scale" d="M' + sx + ',' + sy + 'h' + scale.px.toFixed(2) + 'M' + sx + ',' + (sy - 3) + 'v6M' +
        (sx + scale.px).toFixed(2) + ',' + (sy - 3) + 'v6"></path>');
      parts.push('<text class="tree-scale-text" x="' + sx + '" y="' + (sy - 8) + '">' + scaleText(scale.value) + ' 替换 / 位点</text>');
    }
    parts.push('</svg>');
    return parts.join('');
  }

  function render(container, ctx) {
    var U = UI.util;
    var dataset = ctx.getDataset();
    var selected = ctx.getSelectedRecords();

    if (selected.length < 3) {
      container.innerHTML = '<section class="module">' +
        '<header class="module-head"><div class="module-head__main"><div class="eyebrow">模块 05 / 系统发育</div>' +
        '<h1 class="title">系统发育</h1><p class="module-desc">基于成对距离构建 NJ 或 UPGMA 树，手写 SVG 绘制拓扑，并与已知真实树计算 Robinson-Foulds 距离。</p></div></header>' +
        '<div class="empty"><span class="eyebrow">至少三条序列</span><p>建树至少需要 3 条序列，当前分析集只有 ' + selected.length + ' 条。</p>' +
        '<div class="row"><button type="button" class="btn btn--solid" id="phylo-select-all">全选序列</button>' +
        '<button type="button" class="btn" id="phylo-demo-btn">载入 demo-phylo</button></div></div></section>';
      var all = container.querySelector('#phylo-select-all');
      if (all) all.addEventListener('click', function () { ctx.selectAll(); });
      var demoBtn = container.querySelector('#phylo-demo-btn');
      if (demoBtn) demoBtn.addEventListener('click', function () { ctx.loadDataset('demo-phylo'); });
      return { destroy: function () { U.hideTip(); } };
    }

    var prepared;
    var alignApplied = false;
    var msaTime = 0;
    try {
      var lengths = Array.from(new Set(selected.map(function (record) { return record.seq.length; })));
      if (lengths.length === 1) {
        prepared = selected.map(function (record) {
          return { name: record.name, seq: record.seq };
        });
      } else {
        var started = (typeof performance !== 'undefined' && performance.now) ? performance.now() : Date.now();
        var msa = Core.msa.centerStar(selected, { match: 2, mismatch: -1, gap: -2 });
        msaTime = ((typeof performance !== 'undefined' && performance.now) ? performance.now() : Date.now()) - started;
        prepared = msa.aligned.map(function (row) {
          return { name: row.name, seq: row.seq };
        });
        alignApplied = true;
      }
    } catch (err) {
      container.innerHTML = '<section class="module">' +
        '<header class="module-head"><div class="module-head__main"><div class="eyebrow">模块 05 / 系统发育</div>' +
        '<h1 class="title">系统发育</h1><p class="module-desc">基于成对距离构建 NJ 或 UPGMA 树，并计算与真实树的拓扑距离。</p></div></header>' +
        '<div class="empty"><span class="eyebrow">数据准备失败</span><p>' + U.esc(err.message || String(err)) + '</p>' +
        '<button type="button" class="btn" id="phylo-load-demo">载入 demo-phylo</button></div></section>';
      var loadDemo = container.querySelector('#phylo-load-demo');
      if (loadDemo) loadDemo.addEventListener('click', function () { ctx.loadDataset('demo-phylo'); });
      return { destroy: function () { U.hideTip(); } };
    }

    var state = {
      method: preferredMethod,
      model: preferredModel,
      layout: preferredLayout,
      dm: null,
      tree: null,
      newick: '',
      bootstrap: null,
      prepared: prepared,
      alignApplied: alignApplied,
      msaTime: msaTime
    };
    var disposed = false;
    var building = false;
    var resultsHost = null;
    var buildState = null;
    var bootstrapState = null;
    var buildButton = null;
    var bootstrapButton = null;

    var dataText = dataset.simulated === false
      ? '本地导入数据 · 树由当前选中的 ' + selected.length + ' 条序列构建，不上传任何序列。'
      : U.esc(dataset.note.replace(/^模拟：/, ''));

    container.innerHTML = [
      '<section class="module module--phylo">',
      '<header class="module-head">',
        '<div class="module-head__main">',
          '<div class="eyebrow">模块 05 / 系统发育</div>',
          '<h1 class="title">系统发育</h1>',
          '<p class="module-desc">以邻接法或 UPGMA 构建树，SVG 按枝长比例绘制。对内置已知拓扑的数据集，计算 Robinson-Foulds 距离评估拓扑恢复情况。</p>',
        '</div>',
        '<div class="module-head__side">',
          '<div class="module-head__meta">',
            '<span class="chip">' + selected.length + ' 个叶节点</span>',
            (dataset.trueTree ? '<span class="chip chip--accent">参考树可用</span>' : '<span class="chip">无参考树</span>'),
            (alignApplied ? '<span class="chip">中心星 MSA</span>' : '<span class="chip">等长序列</span>'),
          '</div>',
          '<div class="module-head__hint">' + (dataset.trueTree ? 'RF 距离可计算' : '载入 demo-phylo 可计算 RF') + '</div>',
        '</div>',
      '</header>',
      '<div class="data-strip"><span class="data-strip__tag">' + (dataset.simulated === false ? '本地' : '模拟') + '</span>' +
        '<div class="data-strip__body">' + dataText + '</div></div>',

      '<section class="panel phylo-controls-panel">',
        '<div class="panel-head"><div class="panel-head__title"><b>建树参数</b><span>参数</span></div>' +
          '<div class="panel-head__meta">树由当前左栏分析集构建</div></div>',
        '<div class="panel-body">',
          '<div class="phylo-controls">',
            '<div class="field field--method"><span class="field__label">方法</span>' +
              '<div class="seg" id="phylo-method" role="group" aria-label="建树方法">' +
                '<button type="button" class="seg__item" data-method="nj" aria-pressed="' + (state.method === 'nj' ? 'true' : 'false') + '">NJ 邻接法</button>' +
                '<button type="button" class="seg__item" data-method="upgma" aria-pressed="' + (state.method === 'upgma' ? 'true' : 'false') + '">UPGMA</button>' +
              '</div>',
            '</div>',
            '<div class="field field--model"><label class="field__label" for="phylo-model">距离模型</label>' +
              '<select class="select" id="phylo-model">' +
                '<option value="p"' + (state.model === 'p' ? ' selected' : '') + '>p-distance</option>' +
                '<option value="jc"' + (state.model === 'jc' ? ' selected' : '') + '>Jukes-Cantor</option>' +
              '</select></div>',
            '<div class="phylo-controls__actions">',
              '<span class="run-state phylo-controls__status" id="phylo-state">准备构建</span>',
              '<button type="button" class="btn" id="phylo-build">运行建树</button>',
              '<button type="button" class="btn" id="phylo-bootstrap">Bootstrap 100</button>',
            '</div>',
          '</div>',
          '<div class="bootstrap-state" id="bootstrap-state">Bootstrap 仅适用于 NJ；支持率 ≥50% 才在树中显示。</div>',
          '<p class="control-note" style="margin-top:6px">' + (alignApplied
            ? '选中序列长度不一致，已使用中心星多序列比对补齐长度（' + U.fixed(msaTime, 1) + ' ms）。距离计算会跳过空位与 N。'
            : '选中序列等长，直接计算成对距离；空位与 N 不计入可比位点。') + '</p>',
        '</div>',
      '</section>',

      '<div id="phylo-results" class="module-stack" style="margin-top:16px"></div>',
      '</section>'
    ].join('');

    resultsHost = container.querySelector('#phylo-results');
    buildState = container.querySelector('#phylo-state');
    bootstrapState = container.querySelector('#bootstrap-state');
    buildButton = container.querySelector('#phylo-build');
    bootstrapButton = container.querySelector('#phylo-bootstrap');
    var modelSelect = container.querySelector('#phylo-model');
    var methodButtons = container.querySelectorAll('#phylo-method [data-method]');

    function syncMethodUI() {
      methodButtons.forEach(function (button) {
        button.setAttribute('aria-pressed', button.getAttribute('data-method') === state.method ? 'true' : 'false');
      });
      bootstrapButton.disabled = state.method !== 'nj' || building;
      bootstrapButton.title = state.method === 'nj' ? '对位点做 100 次有放回重采样' : '仅 NJ 提供 Bootstrap 支持率';
      buildButton.disabled = building;
    }

    function setBuildState(text, kind) {
      if (!buildState) return;
      buildState.textContent = text;
      buildState.className = 'run-state phylo-controls__status' + (kind ? ' is-' + kind : '');
    }

    function currentTrueInfo() {
      if (!dataset.trueTree) return null;
      try {
        var trueTree = P.parseNewick(dataset.trueTree);
        var trueLeaves = P.collectLeafNames(trueTree);
        var currentLeaves = P.collectLeafNames(state.tree);
        var set = Object.create(null);
        trueLeaves.forEach(function (name) { set[name] = true; });
        var shared = currentLeaves.filter(function (name) { return set[name]; });
        var result = {
          trueTree: trueTree,
          trueLeaves: trueLeaves,
          shared: shared.length,
          rf: null,
          max: P.rfMax(shared.length),
          normalized: null
        };
        if (shared.length >= 4) {
          result.rf = P.robinsonFoulds(state.tree, trueTree);
          result.max = P.rfMax(shared.length);
          result.normalized = result.max > 0 ? result.rf / result.max : 0;
        }
        return result;
      } catch (err) {
        return { error: err.message || String(err) };
      }
    }

    function renderTreeStage() {
      var stage = resultsHost.querySelector('#tree-stage');
      if (!stage) return;
      stage.innerHTML = buildTreeSvg(state.tree, state.layout, state.method === 'nj' && !!state.bootstrap, U);
      var layoutButtons = resultsHost.querySelectorAll('#tree-layout [data-layout]');
      layoutButtons.forEach(function (button) {
        button.setAttribute('aria-pressed', button.getAttribute('data-layout') === state.layout ? 'true' : 'false');
      });
    }

    function renderResults() {
      var tree = state.tree;
      var dm = state.dm;
      var rfInfo = currentTrueInfo();
      var supportOn = state.method === 'nj' && !!state.bootstrap;
      var treeSvg = buildTreeSvg(tree, state.layout, supportOn, U);
      var rfBody;

      if (!dataset.trueTree) {
        rfBody = '<div class="rf-head"><div><span class="rf-label">RF 距离</span><div class="rf-value">—<small>无参考树</small></div></div>' +
          '<span class="badge badge--neutral">待比较</span></div>' +
          '<p class="rf-desc">当前数据集没有内置已知拓扑，无法计算 RF 距离。载入 demo-phylo 可比较 NJ 树与真实 8 叶树。</p>' +
          '<div class="rf-empty"><button type="button" class="btn btn--sm" id="phylo-load-demo">载入 demo-phylo</button></div>' +
          '<p class="rf-note">RF 距离是非平凡分裂集合的对称差；数值越小，拓扑越接近参考树。</p>';
      } else if (rfInfo && rfInfo.error) {
        rfBody = '<div class="rf-head"><div><span class="rf-label">RF 距离</span><div class="rf-value">—<small>参考树解析失败</small></div></div></div>' +
          '<p class="rf-desc">' + U.esc(rfInfo.error) + '</p>';
      } else if (rfInfo && rfInfo.shared >= 4) {
        var rf = rfInfo.rf;
        var max = rfInfo.max;
        var ratio = max ? rf / max : 0;
        var bars = Math.max(1, Math.min(10, max));
        var filled = max ? Math.round((rf / max) * bars) : 0;
        if (rf > 0 && filled === 0) filled = 1;
        var meters = '';
        for (var b = 0; b < bars; b++) meters += '<i class="' + (b < filled ? 'is-on' : '') + '"></i>';
        rfBody = '<div class="rf-head"><div><span class="rf-label">RF 距离</span>' +
          '<div class="rf-value">' + rf + '<small>/ ' + max + ' 最大</small></div></div>' +
          '<span class="badge ' + (rf === 0 ? 'badge--ok' : 'badge--warn') + '">' + (rf === 0 ? '拓扑一致' : '存在差异') + '</span></div>' +
          '<div class="rf-meter">' + meters + '</div>' +
          '<p class="rf-desc">当前 ' + methodLabel(state.method) + ' 树与内置真实树的 RF 对称差为 ' + rf + '，归一化 ' + U.fixed(ratio * 100, 1) + '%。</p>' +
          '<p class="rf-note">共享叶 ' + rfInfo.shared + ' / ' + rfInfo.trueLeaves.length +
            (rfInfo.shared < rfInfo.trueLeaves.length ? '（仅比较共享叶集合）' : '') +
            ' · 最大 RF = 2 × (n−3) = ' + max + '。</p>' +
          (dataset.trueTreeNote ? '<p class="rf-note">' + U.esc(dataset.trueTreeNote) + '</p>' : '');
      } else {
        rfBody = '<div class="rf-head"><div><span class="rf-label">RF 距离</span><div class="rf-value">—<small>共享叶不足</small></div></div>' +
          '<span class="badge badge--neutral">不可区分</span></div>' +
          '<p class="rf-desc">共享叶少于 4 个时，两棵树的非平凡分裂为空，RF 距离没有区分力。请选择更多序列。</p>' +
          '<p class="rf-note">共享叶 ' + (rfInfo ? rfInfo.shared : 0) + ' / ' + (rfInfo ? rfInfo.trueLeaves.length : 0) + '。</p>';
      }

      var supportText = state.method === 'nj'
        ? (state.bootstrap
          ? 'Bootstrap · 有效重采样 ' + state.bootstrap.replicates + ' / ' + state.bootstrap.requested + ' · 内部节点显示 ≥50% 支持率'
          : 'NJ 树 · 尚未运行 Bootstrap')
        : 'UPGMA 树 · 不提供支持率';

      var matrixHtml = '';
      var maxDistance = 0;
      dm.matrix.forEach(function (row) {
        row.forEach(function (value) {
          if (isFinite(value) && value > maxDistance) maxDistance = value;
        });
      });
      var headerCells = dm.names.map(function (name) {
        return '<th scope="col" title="' + U.esc(name) + '">' + U.esc(cleanName(name)) + '</th>';
      }).join('');
      var bodyRows = dm.matrix.map(function (row, i) {
        var cells = row.map(function (value, j) {
          if (j > i) return '<td class="upper"></td>';
          if (j === i) return '<td class="diag">0.0000</td>';
          var text = isFinite(value) ? U.fixed(value, 4) : '∞';
          var alpha = maxDistance ? 0.02 + Math.min(1, value / maxDistance) * 0.09 : 0.02;
    return '<td class="lower-heat" style="background:rgba(77,91,199,' + alpha.toFixed(3) + ')">' + text + '</td>';
        }).join('');
        return '<tr><th class="row-head" scope="row" title="' + U.esc(dm.names[i]) + '">' + U.esc(cleanName(dm.names[i])) + '</th>' + cells + '</tr>';
      }).join('');

      matrixHtml = '<section class="panel matrix-panel">' +
        '<div class="panel-head"><div class="panel-head__title"><b>距离矩阵 · 下三角</b><span>成对距离</span></div>' +
          '<div class="panel-head__meta">' + modelLabel(state.model) + ' · ' + dm.names.length + ' × ' + dm.names.length + ' · 替换 / 位点</div></div>' +
        '<div class="distance-wrap"><table class="distance-table">' +
          '<thead><tr><th>分类单元</th>' + headerCells + '</tr></thead>' +
          '<tbody>' + bodyRows + '</tbody>' +
        '</table></div>' +
        '<div class="phylo-methods-note">' +
          '<span>p-distance = 差异位点 / 可比位点。JC 校正：d = −3/4 · ln(1 − 4p/3)，p ≥ 0.75 时无定义。</span>' +
          '<span>距离计算跳过空位与 N；NJ 以 Q 准则逐步合并，UPGMA 按簇大小加权平均。</span>' +
        '</div>' +
      '</section>';

      resultsHost.innerHTML = '<div class="phylo-top">' +
        '<section class="panel tree-panel">' +
          '<div class="panel-head"><div class="panel-head__title"><b>进化树</b><span>' + methodLabel(state.method) + ' / ' + modelLabel(state.model) + '</span></div>' +
            '<div class="panel-head__actions"><div class="seg" id="tree-layout" role="group" aria-label="树形布局">' +
              '<button type="button" class="seg__item" data-layout="rect" aria-pressed="' + (state.layout === 'rect' ? 'true' : 'false') + '">矩形树</button>' +
              '<button type="button" class="seg__item" data-layout="slant" aria-pressed="' + (state.layout === 'slant' ? 'true' : 'false') + '">斜线树</button>' +
            '</div></div></div>' +
          '<div class="tree-stage" id="tree-stage">' + treeSvg + '</div>' +
          '<div class="tree-footer"><span>枝长按替换率比例 · ' + supportText + '</span>' +
            '<span>' + (alignApplied ? '中心星 MSA 补齐长度' : '等长输入') + ' · ' + selected.length + ' 个叶节点' +
            (state.method === 'nj' ? ' · 无根树展示' : '') + '</span></div>' +
        '</section>' +
        '<div class="phylo-side">' +
          '<section class="panel rf-panel">' +
            '<div class="panel-head"><div class="panel-head__title"><b>与真实树的拓扑一致性</b><span>拓扑对称差</span></div>' +
              '<div class="panel-head__meta">RF 距离</div></div>' +
            '<div class="rf-body">' + rfBody + '</div>' +
          '</section>' +
          '<section class="panel newick-panel">' +
            '<div class="panel-head"><div class="panel-head__title"><b>Newick</b><span>树字符串</span></div>' +
              '<div class="panel-head__actions">' +
                '<button type="button" class="btn btn--sm btn--quiet" id="phylo-copy-newick">复制</button>' +
                '<button type="button" class="btn btn--sm btn--quiet" id="phylo-download-newick">下载</button>' +
              '</div></div>' +
            '<div class="newick-body"><pre class="newick-text" id="phylo-newick" tabindex="0">' + U.esc(state.newick) + '</pre>' +
              '<div class="newick-actions"><span class="hint">' +
                (supportOn ? '包含枝长与 Bootstrap 支持率（内部节点整数）。' : '包含枝长，可直接导入 Newick 解析器。') +
              '</span></div></div>' +
          '</section>' +
        '</div>' +
      '</div>' + matrixHtml;

      renderTreeStage();
      var layoutButtons = resultsHost.querySelectorAll('#tree-layout [data-layout]');
      layoutButtons.forEach(function (button) {
        button.addEventListener('click', function () {
          state.layout = button.getAttribute('data-layout');
          preferredLayout = state.layout;
          renderTreeStage();
        });
      });
      var copyButton = resultsHost.querySelector('#phylo-copy-newick');
      if (copyButton) copyButton.addEventListener('click', function () {
        U.copyText(state.newick, '已复制 Newick');
      });
      var downloadButton = resultsHost.querySelector('#phylo-download-newick');
      if (downloadButton) downloadButton.addEventListener('click', function () {
        U.download('seqstudio_tree.nwk', state.newick + '\n', 'text/plain;charset=utf-8');
        U.toast('已导出 Newick');
      });
      var loadDemo = resultsHost.querySelector('#phylo-load-demo');
      if (loadDemo) loadDemo.addEventListener('click', function () { ctx.loadDataset('demo-phylo'); });

      ctx.setExport(function () {
        U.download('seqstudio_tree.nwk', state.newick + '\n', 'text/plain;charset=utf-8');
        U.toast('已导出 Newick');
      });
    }

    function computeTree() {
      if (disposed) return;
      building = true;
      syncMethodUI();
      setBuildState('计算中…', 'busy');
      var started = (typeof performance !== 'undefined' && performance.now) ? performance.now() : Date.now();
      try {
        var dm = P.distanceMatrix(state.prepared, state.model);
        var result = state.method === 'upgma'
          ? P.upgma(dm.matrix, dm.names)
          : P.neighborJoining(dm.matrix, dm.names);
        state.dm = dm;
        state.tree = result.tree;
        state.newick = result.newick;
        state.bootstrap = null;
        building = false;
        syncMethodUI();
        var took = ((typeof performance !== 'undefined' && performance.now) ? performance.now() : Date.now()) - started;
        setBuildState('完成 · ' + selected.length + ' 叶 · ' + U.fixed(took, 1) + ' ms');
        bootstrapState.textContent = state.method === 'nj'
          ? 'Bootstrap 仅适用于 NJ；支持率 ≥50% 才在树中显示。'
          : 'UPGMA 不提供 Bootstrap 支持率；切换到 NJ 后可运行。';
        renderResults();
      } catch (err) {
        building = false;
        syncMethodUI();
        setBuildState(err.message || String(err), 'error');
        ctx.setExport(null);
        resultsHost.innerHTML = '<div class="empty phylo-error"><span class="eyebrow">建树失败</span><p>' + U.esc(err.message || String(err)) + '</p>' +
          '<div class="row">' +
            '<button type="button" class="btn btn--solid" id="phylo-use-p">改用 p-distance</button>' +
            '<button type="button" class="btn" id="phylo-error-demo">载入 demo-phylo</button>' +
          '</div></div>';
        var useP = resultsHost.querySelector('#phylo-use-p');
        if (useP) useP.addEventListener('click', function () {
          state.model = 'p';
          preferredModel = 'p';
          modelSelect.value = 'p';
          computeTree();
        });
        var errorDemo = resultsHost.querySelector('#phylo-error-demo');
        if (errorDemo) errorDemo.addEventListener('click', function () { ctx.loadDataset('demo-phylo'); });
      }
    }

    methodButtons.forEach(function (button) {
      button.addEventListener('click', function () {
        if (building) return;
        var next = button.getAttribute('data-method');
        if (next === state.method) return;
        state.method = next;
        preferredMethod = next;
        state.bootstrap = null;
        bootstrapState.textContent = state.method === 'nj'
          ? 'Bootstrap 仅适用于 NJ；支持率 ≥50% 才在树中显示。'
          : 'UPGMA 不提供 Bootstrap 支持率；切换到 NJ 后可运行。';
        syncMethodUI();
        computeTree();
      });
    });
    modelSelect.addEventListener('change', function () {
      if (building) return;
      state.model = modelSelect.value;
      preferredModel = state.model;
      state.bootstrap = null;
      computeTree();
    });
    buildButton.addEventListener('click', function () {
      if (building) return;
      state.bootstrap = null;
      computeTree();
    });

    bootstrapButton.addEventListener('click', function () {
      if (building || state.method !== 'nj') return;
      if (!state.prepared || state.prepared.length < 3) return;
      building = true;
      syncMethodUI();
      bootstrapButton.textContent = '重采样中…';
      bootstrapState.textContent = 'Bootstrap 100 次有放回重采样 · 固定种子 20241214';
      setBuildState('Bootstrap 运行中…', 'busy');
      window.setTimeout(function () {
        if (disposed) return;
        try {
          var result = P.bootstrapNJ(state.prepared, {
            replicates: 100,
            model: state.model,
            seed: 20241214
          });
          state.tree = result.tree;
          state.newick = result.newick;
          state.bootstrap = {
            replicates: result.replicates,
            requested: result.requestedReplicates
          };
          state.dm = P.distanceMatrix(state.prepared, state.model);
          renderResults();
          bootstrapState.textContent = 'Bootstrap 完成 · 有效重采样 ' + result.replicates + ' / ' + result.requestedReplicates +
            ' · 低于 50% 的支持率不显示，但保留在 Newick 中';
          setBuildState('Bootstrap 完成');
        } catch (err) {
          bootstrapState.textContent = 'Bootstrap 失败：' + (err.message || String(err));
          setBuildState('Bootstrap 失败', 'error');
        } finally {
          building = false;
          bootstrapButton.textContent = 'Bootstrap 100';
          syncMethodUI();
        }
      }, 24);
    });

    syncMethodUI();
    computeTree();

    return {
      destroy: function () {
        disposed = true;
        U.hideTip();
      }
    };
  }

  UI.phylo = {
    render: render
  };
})(typeof globalThis !== 'undefined' ? globalThis : this);
