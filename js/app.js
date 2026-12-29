(function (root) {
  'use strict';

  var Core = root.SeqCore;
  var UI = root.SeqUI = root.SeqUI || {};
  var DATA = Core.data;
  var S = Core.seq;

  // ------------------------------------------------------------------
  // 通用 UI 工具。UI 模块在 render 时通过 SeqUI.util 取用。
  // ------------------------------------------------------------------
  var U = UI.util = {};

  U.PALETTE = {
    paper: '#ffffff',
    paper2: '#ffffff',
    paper3: '#f5f5f7',
    ink: '#1d1d1f',
    ink2: '#2c2c2e',
    ink3: '#6e6e73',
    ink4: '#7a7a81',
    line: '#dedee3',
    line2: '#c7c7cc',
    accent: '#0071e3',
    accent2: '#0062c4',
    accentSoft: '#eaf4ff',
    bad: '#bf3045',
    warn: '#a15f08',
    info: '#d96a1e',
    baseA: '#1777d8',
    baseT: '#9850c5',
    baseG: '#178a58',
    baseC: '#bf6c14',
    baseN: '#777885'
  };

  U.MONO = '"SF Mono", "Cascadia Mono", "Cascadia Code", "JetBrains Mono", Consolas, ui-monospace, monospace';
  U.SANS = '"Inter Variable", -apple-system, BlinkMacSystemFont, "SF Pro Display", "SF Pro Text", "PingFang SC", "Microsoft YaHei UI", "Microsoft YaHei", "Segoe UI", sans-serif';
  U.SERIF = U.SANS;

  U.esc = function (value) {
    return String(value == null ? '' : value)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  };

  U.fmtInt = function (value) {
    var n = Number(value);
    if (!isFinite(n)) return '—';
    return Math.round(n).toString().replace(/\B(?=(\d{3})+(?!\d))/g, ',');
  };

  U.fixed = function (value, digits) {
    var n = Number(value);
    if (!isFinite(n)) return '—';
    return n.toFixed(digits == null ? 1 : digits);
  };

  U.pct = function (value, digits) {
    return U.fixed(value, digits == null ? 1 : digits) + '%';
  };

  U.pad = function (value, width) {
    return String(value).padStart(width, '0');
  };

  U.safeFilename = function (value) {
    var text = String(value == null ? '' : value)
      .replace(/[\\/:*?"<>|\u0000-\u001f]/g, '_')
      .replace(/\s+/g, '_')
      .replace(/^_+|_+$/g, '')
      .slice(0, 64);
    return text || 'seqstudio';
  };

  U.debounce = function (fn, delay) {
    var timer = null;
    return function () {
      var args = arguments;
      var self = this;
      clearTimeout(timer);
      timer = setTimeout(function () { fn.apply(self, args); }, delay);
    };
  };

  U.download = function (filename, text, mime) {
    var blob = new Blob([text], { type: mime || 'text/plain;charset=utf-8' });
    var url = URL.createObjectURL(blob);
    var a = document.createElement('a');
    a.href = url;
    a.download = filename;
    a.style.display = 'none';
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(function () { URL.revokeObjectURL(url); }, 1200);
  };

  U.copyText = function (text, message) {
    function fallback() {
      var area = document.createElement('textarea');
      area.value = text;
      area.setAttribute('aria-hidden', 'true');
      area.style.position = 'fixed';
      area.style.opacity = '0';
      area.style.left = '-9999px';
      document.body.appendChild(area);
      var copied = false;
      try {
        if (area.focus) area.focus();
        area.select();
        copied = !!(document.execCommand && document.execCommand('copy'));
      } catch (err) {
        copied = false;
      }
      if (area.remove) area.remove();
      else if (area.parentNode) area.parentNode.removeChild(area);
      if (copied) U.toast(message || '已复制到剪贴板');
      else U.toast('复制失败，请手动选择文本');
    }

    if (navigator.clipboard && navigator.clipboard.writeText && window.isSecureContext) {
      navigator.clipboard.writeText(text).then(function () {
        U.toast(message || '已复制到剪贴板');
      }).catch(fallback);
    } else {
      fallback();
    }
  };

  var toastTimer = null;
  U.toast = function (message) {
    var node = document.getElementById('toast');
    if (!node) return;
    node.textContent = message;
    node.classList.add('is-on');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { node.classList.remove('is-on'); }, 2800);
  };

  U.tip = function (text, clientX, clientY) {
    var node = document.getElementById('tip');
    if (!node) return;
    node.textContent = text;
    node.classList.add('is-on');
    var width = node.offsetWidth;
    var height = node.offsetHeight;
    var x = clientX + 14;
    var y = clientY + 14;
    if (x + width > window.innerWidth - 8) x = clientX - width - 12;
    if (y + height > window.innerHeight - 8) y = clientY - height - 12;
    node.style.left = Math.max(8, x) + 'px';
    node.style.top = Math.max(8, y) + 'px';
  };

  U.hideTip = function () {
    var node = document.getElementById('tip');
    if (node) node.classList.remove('is-on');
  };

  U.setExport = function (fn) {
    if (UI.app && UI.app.setExport) UI.app.setExport(fn);
  };

  /**
   * 统一设置 Canvas 的 DPR、响应式尺寸和重绘逻辑。
   * draw(ctx, width, height, meta) 在尺寸变化或 redraw() 时执行。
   */
  U.mountCanvas = function (canvas, height, draw) {
    var ctx = canvas.getContext('2d');
    var observer = null;
    var state = { width: 0, height: 0, dpr: 1 };
    var scheduled = false;

    function size() {
      var parent = canvas.parentElement;
      var width = Math.max(160, parent ? parent.clientWidth : canvas.clientWidth || 640);
      var dpr = Math.min(2, window.devicePixelRatio || 1);
      var h = typeof height === 'function' ? height() : height;
      canvas.width = Math.round(width * dpr);
      canvas.height = Math.round(h * dpr);
      canvas.style.width = '100%';
      canvas.style.height = h + 'px';
      state.width = width;
      state.height = h;
      state.dpr = dpr;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, width, h);
    }

    function render() {
      size();
      ctx.setTransform(state.dpr, 0, 0, state.dpr, 0, 0);
      draw(ctx, state.width, state.height, state);
    }

    function onResize() {
      if (scheduled) return;
      scheduled = true;
      window.requestAnimationFrame(function () {
        scheduled = false;
        render();
      });
    }

    if (window.ResizeObserver) {
      observer = new ResizeObserver(onResize);
      observer.observe(canvas.parentElement || canvas);
    } else {
      window.addEventListener('resize', onResize);
    }
    render();

    return {
      redraw: render,
      notifyResize: onResize,
      get ctx() { return ctx; },
      get width() { return state.width; },
      get height() { return state.height; },
      destroy: function () {
        if (observer) observer.disconnect();
        else window.removeEventListener('resize', onResize);
      }
    };
  };

  U.baseColor = function (base) {
    var map = {
      A: U.PALETTE.baseA,
      T: U.PALETTE.baseT,
      G: U.PALETTE.baseG,
      C: U.PALETTE.baseC,
      N: U.PALETTE.baseN
    };
    return map[base] || U.PALETTE.ink4;
  };

  U.drawText = function (ctx, text, x, y, options) {
    options = options || {};
    ctx.save();
    ctx.font = (options.font || '10px ' + U.MONO);
    ctx.fillStyle = options.color || U.PALETTE.ink3;
    ctx.textAlign = options.align || 'left';
    ctx.textBaseline = options.baseline || 'alphabetic';
    ctx.fillText(String(text), x, y);
    ctx.restore();
  };

  U.downloadIcon = '<svg viewBox="0 0 16 16" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.25"><path d="M8 2v8.2M5 7.4l3 3 3-3M3 12.8h10"/></svg>';
  U.uploadIcon = '<svg viewBox="0 0 16 16" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.25"><path d="M8 13V4.8M5 7.8l3-3 3 3M3 3h10"/></svg>';
  U.searchIcon = '<svg viewBox="0 0 16 16" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.25"><circle cx="7" cy="7" r="4.1"/><path d="M10 10l3.3 3.3"/></svg>';
  U.checkIcon = '<svg viewBox="0 0 12 12" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.25"><path d="M2.2 6.2l2.5 2.4 5-5.1"/></svg>';

  // ------------------------------------------------------------------
  // 应用状态与骨架
  // ------------------------------------------------------------------
  var state = {
    datasetId: 'demo-basic',
    selected: new Set(),
    active: 0,
    module: 'overview',
    filter: '',
    customDatasets: []
  };

  var moduleOrder = ['overview', 'align', 'orf', 'codon', 'phylo'];
  var currentHandle = null;
  var exportHandler = null;
  var mainEl = null;
  var lastScroll = 0;

  function allDatasets() {
    return DATA.datasets.concat(state.customDatasets);
  }

  function dataset() {
    var list = allDatasets();
    for (var i = 0; i < list.length; i++) {
      if (list[i].id === state.datasetId) return list[i];
    }
    return list[0];
  }

  function records() {
    return dataset().records;
  }

  function activeRecord() {
    var recs = records();
    return recs[Math.max(0, Math.min(state.active, recs.length - 1))];
  }

  function selectedIndices() {
    return Array.from(state.selected).filter(function (i) {
      return i >= 0 && i < records().length;
    }).sort(function (a, b) { return a - b; });
  }

  function selectedRecords() {
    var recs = records();
    return selectedIndices().map(function (i) {
      return { index: i, name: recs[i].name, seq: recs[i].seq, desc: recs[i].desc };
    });
  }

  function defaultSelection() {
    var recs = records();
    var selected = new Set();
    recs.forEach(function (_, index) { selected.add(index); });
    return selected;
  }

  function setDataset(id, moduleOverride) {
    var list = allDatasets();
    var found = null;
    for (var i = 0; i < list.length; i++) if (list[i].id === id) found = list[i];
    if (!found) return;
    state.datasetId = id;
    state.selected = defaultSelection();
    state.active = 0;
    state.filter = '';
    if (moduleOverride) state.module = moduleOverride;
    U.hideTip();
    syncChrome();
    buildSidebar();
    renderModule(false);
  }

  function ensureActiveSelected() {
    if (!state.selected.has(state.active)) {
      var idx = selectedIndices();
      state.active = idx.length ? idx[0] : 0;
    }
  }

  function syncChrome() {
    var ds = dataset();
    var tabs = document.querySelectorAll('.tab[data-module]');
    tabs.forEach(function (tab) {
      tab.setAttribute('aria-selected', tab.getAttribute('data-module') === state.module ? 'true' : 'false');
    });

    var chipName = document.getElementById('dataset-chip-name');
    var chipCount = document.getElementById('dataset-chip-count');
    var sim = document.getElementById('dataset-chip-kind');
    if (chipName) chipName.textContent = ds.name;
    if (chipCount) chipCount.textContent = ds.records.length + ' 条';
    if (sim) {
      sim.textContent = ds.simulated === false ? '本地数据' : '模拟数据';
      sim.className = 'badge ' + (ds.simulated === false ? 'badge--neutral' : 'badge--warn');
    }
    var chip = document.getElementById('dataset-chip');
    if (chip) chip.title = ds.note;

    var select = document.getElementById('dataset-select');
    if (select) {
      select.innerHTML = allDatasets().map(function (d) {
        return '<option value="' + U.esc(d.id) + '">' + U.esc(d.name) + ' · ' + d.records.length + ' 条</option>';
      }).join('');
      select.value = state.datasetId;
    }

    var exportBtn = document.getElementById('export-btn');
    if (exportBtn) {
      exportBtn.disabled = !exportHandler;
      exportBtn.title = exportHandler ? '导出当前视图结果' : '当前视图没有可导出的结果';
    }
  }

  function buildSidebar() {
    var list = document.getElementById('seq-list');
    if (!list) return;
    var ds = dataset();
    var recs = ds.records;
    var filter = state.filter.trim().toLowerCase();
    var visible = [];
    recs.forEach(function (record, index) {
      if (filter && record.name.toLowerCase().indexOf(filter) < 0) return;
      visible.push({ record: record, index: index });
    });

    document.getElementById('seq-count').innerHTML = '<b>' + state.selected.size + '</b><span class="dim"> / ' + recs.length + '</span>';
    document.getElementById('seq-scope').textContent = ds.name;

    var itemHtml = recs.map(function (record, index) {
      var selected = state.selected.has(index);
      var current = index === state.active;
      var gc = S.gcContent(record.seq);
      var hidden = filter && record.name.toLowerCase().indexOf(filter) < 0;
      return [
        '<div class="item seq-item' + (current ? ' is-current' : '') + '" role="option" tabindex="0"',
        hidden ? ' style="display:none"' : '',
        ' aria-selected="' + (selected ? 'true' : 'false') + '" data-index="' + index + '">',
        '<span class="seq-item__idx num">' + U.pad(index + 1, 2) + '</span>',
        '<span class="item__main">',
        '<span class="item__name">' + U.esc(record.name) + '</span>',
        '<span class="item__meta">' + (current ? '<span class="current-mark">当前</span> · ' : '') +
          U.fmtInt(record.seq.length) + ' bp · GC ' + U.fixed(gc, 1) + '%</span>',
        '<span class="seq-item__meter" aria-hidden="true"><i style="width:' + Math.max(0, Math.min(100, gc)).toFixed(1) + '%"></i></span>',
        '</span>',
        '<button type="button" class="seq-toggle" aria-pressed="' + (selected ? 'true' : 'false') + '"',
        ' aria-label="' + (selected ? '从分析集移除 ' : '加入分析集 ') + U.esc(record.name) + '" data-toggle="' + index + '">' +
          (selected ? U.checkIcon : '') + '</button>',
        '</div>'
      ].join('');
    }).join('');
    list.innerHTML = itemHtml +
      '<div class="list-empty" id="filter-empty"' + (visible.length ? ' hidden' : '') + '><span class="eyebrow">无匹配</span>' +
      '<p>没有匹配的序列名</p><button type="button" class="btn btn--sm btn--quiet" data-act="clear-filter">清除筛选</button></div>';

    var selectAll = document.getElementById('select-all');
    var invert = document.getElementById('invert');
    if (selectAll) selectAll.disabled = !recs.length;
    if (invert) invert.disabled = !recs.length;

    var note = document.getElementById('sidebar-data-note');
    if (note) {
      note.textContent = ds.simulated === false
        ? '本地导入数据，全部计算在浏览器内完成。'
        : DATA.simulatedNote;
    }
    var filterInput = document.getElementById('seq-filter');
    if (filterInput && filterInput.value !== state.filter) filterInput.value = state.filter;
    syncChrome();
  }

  function filterRows() {
    var list = document.getElementById('seq-list');
    if (!list) return;
    var filter = state.filter.trim().toLowerCase();
    var items = list.querySelectorAll('.seq-item');
    var shown = 0;
    items.forEach(function (item) {
      var name = item.querySelector('.item__name');
      var match = !filter || (name && name.textContent.toLowerCase().indexOf(filter) >= 0);
      item.style.display = match ? '' : 'none';
      if (match) shown++;
    });
    var empty = document.getElementById('filter-empty');
    if (empty) empty.hidden = shown > 0;
  }

  function setExport(fn) {
    exportHandler = typeof fn === 'function' ? fn : null;
    syncChrome();
  }

  function renderModule(preserveScroll) {
    if (!mainEl) return;
    var scrollTop = preserveScroll ? mainEl.scrollTop : 0;
    U.hideTip();
    if (currentHandle && typeof currentHandle.destroy === 'function') {
      try { currentHandle.destroy(); } catch (err) { /* 清理失败不阻塞界面 */ }
    }
    currentHandle = null;
    setExport(null);
    mainEl.innerHTML = '';
    var module = UI[state.module] || UI.overview;
    var ctx = makeContext();
    try {
      currentHandle = module.render(mainEl, ctx) || {};
    } catch (err) {
      console.error(err);
      mainEl.innerHTML = '<section class="module"><header class="module-head"><div><div class="eyebrow">模块异常</div>' +
        '<h1 class="title">无法渲染当前模块</h1><p class="module-desc">核心脚本或数据出现异常，页面其余部分仍可使用。</p></div></header>' +
        '<div class="empty"><span class="eyebrow">错误</span><p>' + U.esc(err.message || String(err)) + '</p>' +
        '<button type="button" class="btn" data-ctx-action="overview">返回概览</button></div></section>';
      mainEl.querySelectorAll('[data-ctx-action]').forEach(function (btn) {
        btn.addEventListener('click', function () { go(btn.getAttribute('data-ctx-action')); });
      });
    }
    syncChrome();
    if (preserveScroll) {
      window.requestAnimationFrame(function () {
        if (mainEl) mainEl.scrollTop = scrollTop;
      });
    }
    if (window.SeqMotion) window.SeqMotion.afterRender(mainEl, state.module, !!preserveScroll);
  }

  function makeContext() {
    return {
      getState: function () { return state; },
      getDataset: function () { return dataset(); },
      getRecords: function () { return records(); },
      getSelectedRecords: function () { return selectedRecords(); },
      getSelectedIndices: function () { return selectedIndices(); },
      getActiveIndex: function () { return state.active; },
      getActiveRecord: function () { return activeRecord(); },
      setActive: function (index) {
        var recs = records();
        if (index < 0 || index >= recs.length) return;
        state.active = index;
        state.selected.add(index);
        buildSidebar();
        renderModule(true);
      },
      go: function (name) { go(name); },
      loadDataset: function (id) { setDataset(id); },
      selectAll: function () {
        state.selected = defaultSelection();
        ensureActiveSelected();
        buildSidebar();
        renderModule(true);
      },
      toast: U.toast,
      setExport: setExport,
      renderSidebar: function () { buildSidebar(); }
    };
  }

  var moduleScrollSerial = 0;
  function scrollWithModule() {
    if (!window.SeqMotion) return;
    var serial = ++moduleScrollSerial;
    window.SeqMotion.scrollToModule();
    // Modules such as align render their first result on a timer. Retry after
    // that content has joined the document so the scroll can use its height.
    window.setTimeout(function () {
      if (serial === moduleScrollSerial) window.SeqMotion.scrollToModule();
    }, 90);
    window.setTimeout(function () {
      if (serial === moduleScrollSerial) window.SeqMotion.scrollToModule();
    }, 320);
  }

  function go(name) {
    if (moduleOrder.indexOf(name) < 0) name = 'overview';
    if (state.module === name) {
      renderModule(false);
      scrollWithModule();
      return;
    }
    state.module = name;
    lastScroll = mainEl ? mainEl.scrollTop : 0;
    syncChrome();
    renderModule(false);
    scrollWithModule();
  }

  // ------------------------------------------------------------------
  // 导入 FASTA
  // ------------------------------------------------------------------
  var importReturnFocus = null;
  var importFileName = '';

  function openImport() {
    var modal = document.getElementById('import-modal');
    if (!modal) return;
    importReturnFocus = document.activeElement;
    modal.hidden = false;
    document.body.classList.add('is-modal');
    document.getElementById('import-error').textContent = '';
    document.getElementById('import-file-label').textContent = '未选择文件';
    document.getElementById('fasta-file').value = '';
    document.getElementById('fasta-input').value = '';
    importFileName = '';
    setTimeout(function () { document.getElementById('fasta-input').focus(); }, 20);
  }

  function closeImport() {
    var modal = document.getElementById('import-modal');
    if (!modal) return;
    modal.hidden = true;
    document.body.classList.remove('is-modal');
    if (importReturnFocus && importReturnFocus.focus) importReturnFocus.focus();
  }

  function showImportError(message) {
    var node = document.getElementById('import-error');
    if (node) node.textContent = message;
  }

  function submitImport() {
    var text = document.getElementById('fasta-input').value;
    if (!text.trim()) {
      showImportError('请粘贴 FASTA 内容，或选择一个 FASTA 文件。');
      return;
    }
    var parsed;
    try {
      parsed = S.parseFasta(text);
    } catch (err) {
      showImportError(err.message || String(err));
      return;
    }
    if (!parsed.length) {
      showImportError('没有解析到序列记录。');
      return;
    }
    var total = parsed.reduce(function (sum, record) { return sum + record.seq.length; }, 0);
    var name = importFileName ? '导入 · ' + importFileName.replace(/\.[^.]+$/, '') : '导入序列';
    var imported = {
      id: 'imported-' + Date.now(),
      name: name.slice(0, 32),
      note: '用户导入的本地数据 · ' + parsed.length + ' 条记录 · ' + U.fmtInt(total) + ' bp。数据不出本机。',
      simulated: false,
      records: parsed.map(function (record) {
        return { name: record.name, desc: record.desc || '用户导入的 FASTA 记录', seq: record.seq };
      })
    };
    state.customDatasets.push(imported);
    closeImport();
    state.module = 'overview';
    setDataset(imported.id);
    U.toast('已导入 ' + parsed.length + ' 条序列 · ' + U.fmtInt(total) + ' bp');
  }

  // ------------------------------------------------------------------
  // 事件绑定与启动
  // ------------------------------------------------------------------
  function bindChrome() {
    document.querySelectorAll('.tab[data-module]').forEach(function (tab) {
      tab.addEventListener('click', function () { go(tab.getAttribute('data-module')); });
    });

    var select = document.getElementById('dataset-select');
    if (select) {
      select.addEventListener('change', function () { setDataset(select.value); });
    }

    var exportBtn = document.getElementById('export-btn');
    if (exportBtn) {
      exportBtn.addEventListener('click', function () {
        if (exportHandler) {
          try { exportHandler(); } catch (err) {
            console.error(err);
            U.toast('导出失败：' + (err.message || '未知错误'));
          }
        } else {
          U.toast('当前视图没有可导出的结果');
        }
      });
    }

    var importBtn = document.getElementById('import-btn');
    if (importBtn) importBtn.addEventListener('click', openImport);
    var importClose = document.getElementById('import-close');
    if (importClose) importClose.addEventListener('click', closeImport);
    var importCancel = document.getElementById('import-cancel');
    if (importCancel) importCancel.addEventListener('click', closeImport);
    var importSubmit = document.getElementById('import-submit');
    if (importSubmit) importSubmit.addEventListener('click', submitImport);
    var importBackdrop = document.getElementById('import-backdrop');
    if (importBackdrop) importBackdrop.addEventListener('click', closeImport);

    var fileInput = document.getElementById('fasta-file');
    if (fileInput) {
      fileInput.addEventListener('change', function () {
        var file = fileInput.files && fileInput.files[0];
        if (!file) return;
        importFileName = file.name;
        document.getElementById('import-file-label').textContent = file.name;
        var reader = new FileReader();
        reader.onload = function () {
          document.getElementById('fasta-input').value = String(reader.result || '');
          showImportError('');
        };
        reader.onerror = function () { showImportError('读取文件失败。'); };
        reader.readAsText(file, 'utf-8');
      });
    }

    var pickFile = document.getElementById('pick-file');
    if (pickFile) {
      pickFile.addEventListener('click', function () { document.getElementById('fasta-file').click(); });
    }

    document.addEventListener('keydown', function (event) {
      if (event.key === 'Escape') {
        var modal = document.getElementById('import-modal');
        if (modal && !modal.hidden) closeImport();
        U.hideTip();
      }
      if ((event.ctrlKey || event.metaKey) && event.key === 'Enter') {
        var modal2 = document.getElementById('import-modal');
        if (modal2 && !modal2.hidden) submitImport();
      }
    });

    var list = document.getElementById('seq-list');
    list.addEventListener('click', function (event) {
      var toggle = event.target.closest('.seq-toggle');
      if (toggle) {
        event.stopPropagation();
        var index = Number(toggle.getAttribute('data-toggle'));
        if (state.selected.has(index)) {
          if (state.selected.size <= 1) {
            U.toast('至少保留一条序列');
            return;
          }
          state.selected.delete(index);
          if (state.active === index) {
            state.active = selectedIndices()[0];
          }
        } else {
          state.selected.add(index);
        }
        ensureActiveSelected();
        buildSidebar();
        renderModule(true);
        return;
      }
      var clear = event.target.closest('[data-act="clear-filter"]');
      if (clear) {
        state.filter = '';
        document.getElementById('seq-filter').value = '';
        buildSidebar();
        return;
      }
      var item = event.target.closest('.seq-item');
      if (item) {
        var idx = Number(item.getAttribute('data-index'));
        state.active = idx;
        state.selected.add(idx);
        U.hideTip();
        buildSidebar();
        renderModule(true);
      }
    });

    list.addEventListener('keydown', function (event) {
      if (event.key !== 'Enter' && event.key !== ' ') return;
      if (event.target.closest('button')) return;
      var item = event.target.closest('.seq-item');
      if (!item) return;
      event.preventDefault();
      state.active = Number(item.getAttribute('data-index'));
      state.selected.add(state.active);
      buildSidebar();
      renderModule(true);
    });

    var filter = document.getElementById('seq-filter');
    if (filter) {
      filter.addEventListener('input', function () {
        state.filter = filter.value;
        filterRows();
      });
    }

    var selectAll = document.getElementById('select-all');
    if (selectAll) {
      selectAll.addEventListener('click', function () {
        state.selected = defaultSelection();
        ensureActiveSelected();
        buildSidebar();
        renderModule(true);
      });
    }

    var invert = document.getElementById('invert');
    if (invert) {
      invert.addEventListener('click', function () {
        var recs = records();
        var next = new Set();
        for (var i = 0; i < recs.length; i++) {
          if (!state.selected.has(i)) next.add(i);
        }
        if (!next.size) {
          U.toast('反选后至少保留一条序列');
          return;
        }
        state.selected = next;
        ensureActiveSelected();
        buildSidebar();
        renderModule(true);
      });
    }
  }

  function boot() {
    mainEl = document.getElementById('main');
    state.datasetId = DATA.datasets[0].id;
    state.selected = defaultSelection();
    state.active = 0;
    state.module = 'overview';
    bindChrome();
    buildSidebar();
    renderModule(false);
  }

  UI.app = {
    setExport: setExport,
    boot: boot,
    getState: function () { return state; }
  };

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', boot);
  } else {
    boot();
  }
})(typeof globalThis !== 'undefined' ? globalThis : this);
