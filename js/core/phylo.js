(function (root) {
  'use strict';

  var NS = root.SeqCore = root.SeqCore || {};

  function canonical(ch) {
    return ch === 'A' || ch === 'T' || ch === 'G' || ch === 'C';
  }

  function clean(seq) {
    return String(seq == null ? '' : seq)
      .replace(/\s/g, '')
      .toUpperCase()
      .replace(/U/g, 'T');
  }

  /** p-distance：仅比较双方均为 A/C/G/T 的列，gap 与模糊碱基跳过。 */
  function pDistance(a, b) {
    a = clean(a);
    b = clean(b);
    if (a.length !== b.length) {
      throw new Error('p-distance 要求两条等比序列等长（' + a.length + ' vs ' + b.length + '）');
    }
    var diff = 0;
    var valid = 0;
    for (var i = 0; i < a.length; i++) {
      var ca = a.charAt(i);
      var cb = b.charAt(i);
      if (!canonical(ca) || !canonical(cb)) continue;
      valid++;
      if (ca !== cb) diff++;
    }
    return valid ? diff / valid : 0;
  }

  /** Jukes-Cantor 校正距离。可传两条序列，或直接传 p（0..1）。 */
  function jcDistance(a, b) {
    var p = typeof a === 'number' ? a : pDistance(a, b);
    if (!(p >= 0) || !isFinite(p)) throw new Error('无效的 p-distance');
    if (p === 0) return 0;
    if (p >= 0.75) return Infinity;
    return -0.75 * Math.log(1 - (4 / 3) * p);
  }

  function normalizeModel(model) {
    var m = String(model || 'p').toLowerCase();
    if (m === 'jc' || m === 'jukes-cantor' || m === 'jukes cantor' || m === 'jukescantor') return 'jc';
    if (m === 'p' || m === 'p-distance' || m === 'pdistance') return 'p';
    throw new Error('未知距离模型：' + model);
  }

  function nameOf(item, index) {
    if (item && typeof item === 'object' && item.name) return String(item.name);
    return 'taxon_' + String(index + 1).padStart(2, '0');
  }

  function seqOf(item) {
    if (typeof item === 'string') return clean(item);
    return clean(item && item.seq);
  }

  /**
   * 距离矩阵。支持 distanceMatrix(records, model) 或
   * distanceMatrix(sequences, names, model)。返回 {names,matrix,model}。
   */
  function distanceMatrix(input, arg2, arg3) {
    var list = Array.isArray(input) ? input : [];
    var names = [];
    var seqs = [];
    var i;
    if (list.length && typeof list[0] === 'string') {
      seqs = list.map(clean);
      var provided = Array.isArray(arg2) ? arg2 : null;
      names = seqs.map(function (_, idx) {
        return provided && provided[idx] != null ? String(provided[idx]) : 'taxon_' + String(idx + 1).padStart(2, '0');
      });
    } else {
      seqs = list.map(seqOf);
      names = list.map(nameOf);
    }
    var model = normalizeModel(typeof arg2 === 'string' ? arg2 : (arg3 || 'p'));
    var n = seqs.length;
    var matrix = new Array(n);
    for (i = 0; i < n; i++) matrix[i] = new Array(n);
    for (i = 0; i < n; i++) {
      matrix[i][i] = 0;
      for (var j = i + 1; j < n; j++) {
        var p = pDistance(seqs[i], seqs[j]);
        var d = model === 'jc' ? jcDistance(p) : p;
        matrix[i][j] = d;
        matrix[j][i] = d;
      }
    }
    return { names: names, matrix: matrix, model: model, sequences: seqs };
  }

  function assertFiniteMatrix(matrix) {
    for (var i = 0; i < matrix.length; i++) {
      for (var j = 0; j < matrix.length; j++) {
        if (!isFinite(matrix[i][j])) {
          throw new Error('距离矩阵中存在未定义值（Jukes-Cantor 饱和）；请减少差异位点或改用 p-distance');
        }
      }
    }
  }

  function makeLeaf(name, index) {
    return {
      id: 'L' + (index + 1),
      name: name,
      children: [],
      length: 0,
      height: 0,
      support: null
    };
  }

  function makeInternal(children, id, height) {
    return {
      id: id,
      name: null,
      children: children,
      length: 0,
      height: height || 0,
      support: null
    };
  }

  function flatten(root) {
    var out = [];
    (function walk(node) {
      out.push(node);
      if (node.children) node.children.forEach(walk);
    })(root);
    return out;
  }

  function formatLength(value) {
    if (!isFinite(value)) return '0';
    var rounded = Math.round(value * 1000000) / 1000000;
    return String(rounded);
  }

  function escapeName(name) {
    var text = String(name == null ? '' : name);
    if (!text) return '';
    if (/^[A-Za-z0-9_.-]+$/.test(text)) return text;
    return "'" + text.replace(/'/g, "''") + "'";
  }

  function serialize(node, isRoot, options) {
    var text;
    if (node.children && node.children.length) {
      text = '(' + node.children.map(function (child) {
        return serialize(child, false, options);
      }).join(',') + ')';
      if (options.support && node.support != null) {
        text += String(Math.round(node.support));
      }
    } else {
      text = escapeName(node.name);
    }
    if (!isRoot && options.length) {
      text += ':' + formatLength(node.length || 0);
    }
    return text;
  }

  function toNewick(tree, options) {
    var rootNode = tree && tree.tree ? tree.tree : tree;
    if (!rootNode) return '';
    options = options || {};
    var opts = {
      length: options.length !== false,
      support: options.support === true
    };
    return serialize(rootNode, true, opts) + ';';
  }

  /**
   * 邻接法。返回 {newick,nodes,tree}。nodes 是扁平节点列表，tree 是根节点。
   * 展示与导出时负枝长按 0 处理。
   */
  function neighborJoining(matrixInput, namesInput) {
    var matrix = matrixInput;
    var names = namesInput;
    if (matrixInput && !Array.isArray(matrixInput) && matrixInput.matrix) {
      matrix = matrixInput.matrix;
      names = matrixInput.names;
    }
    if (!Array.isArray(matrix) || !matrix.length) {
      throw new Error('邻接法需要距离矩阵');
    }
    assertFiniteMatrix(matrix);
    names = names || matrix.map(function (_, i) { return 'taxon_' + (i + 1); });
    var n = matrix.length;
    if (names.length !== n) throw new Error('序列名数量与距离矩阵不一致');

    var active = [];
    var nodes = [];
    for (var i0 = 0; i0 < n; i0++) {
      var leaf = makeLeaf(String(names[i0]), i0);
      active.push(leaf);
      nodes.push(leaf);
    }
    if (n === 1) {
      var only = active[0];
      only.length = 0;
      return { newick: toNewick(only), nodes: nodes, tree: only };
    }

    var d = matrix.map(function (row) { return row.map(Number); });
    var nextId = 1;

    while (active.length > 2) {
      var size = active.length;
      var rowSums = new Array(size).fill(0);
      for (var r = 0; r < size; r++) {
        for (var c = 0; c < size; c++) rowSums[r] += d[r][c];
      }
      var bestI = 0;
      var bestJ = 1;
      var bestQ = Infinity;
      for (var ii = 0; ii < size; ii++) {
        for (var jj = ii + 1; jj < size; jj++) {
          var q = (size - 2) * d[ii][jj] - rowSums[ii] - rowSums[jj];
          if (q < bestQ - 1e-12) {
            bestQ = q;
            bestI = ii;
            bestJ = jj;
          }
        }
      }

      var dij = d[bestI][bestJ];
      var limbI = dij / 2 + (rowSums[bestI] - rowSums[bestJ]) / (2 * (size - 2));
      var limbJ = dij - limbI;
      active[bestI].length = Math.max(0, limbI);
      active[bestJ].length = Math.max(0, limbJ);

      var joined = makeInternal([active[bestI], active[bestJ]], 'N' + nextId++, Math.max(active[bestI].height || 0, active[bestJ].height || 0));
      nodes.push(joined);

      var keepActive = [];
      var keepIndices = [];
      for (var k = 0; k < size; k++) {
        if (k === bestI || k === bestJ) continue;
        keepActive.push(active[k]);
        keepIndices.push(k);
      }
      var keepCount = keepActive.length;
      var keepD = new Array(keepCount + 1);
      for (var a = 0; a < keepCount; a++) {
        keepD[a] = new Array(keepCount + 1).fill(0);
        for (var b = 0; b < keepCount; b++) {
          keepD[a][b] = d[keepIndices[a]][keepIndices[b]];
        }
      }
      keepD[keepCount] = new Array(keepCount + 1).fill(0);
      // 新节点 u 到其余簇的距离：d(u,k) = (d(i,k) + d(j,k) - d(i,j)) / 2。
      for (var u = 0; u < keepCount; u++) {
        var du = (d[keepIndices[u]][bestI] + d[keepIndices[u]][bestJ] - dij) / 2;
        du = Math.max(0, du);
        keepD[u][keepCount] = du;
        keepD[keepCount][u] = du;
      }
      keepActive.push(joined);
      active = keepActive;
      d = keepD;
    }

    var root;
    if (active.length === 2) {
      var half = d[0][1] / 2;
      active[0].length = Math.max(0, half);
      active[1].length = Math.max(0, d[0][1] - half);
      root = makeInternal([active[0], active[1]], 'ROOT', 0);
      root.length = 0;
      nodes.push(root);
    } else {
      root = active[0];
      root.length = 0;
    }
    return { newick: toNewick(root), nodes: nodes, tree: root };
  }

  /** UPGMA 层次聚类，返回与 NJ 相同结构。 */
  function upgma(matrixInput, namesInput) {
    var matrix = matrixInput;
    var names = namesInput;
    if (matrixInput && !Array.isArray(matrixInput) && matrixInput.matrix) {
      matrix = matrixInput.matrix;
      names = matrixInput.names;
    }
    if (!Array.isArray(matrix) || !matrix.length) {
      throw new Error('UPGMA 需要距离矩阵');
    }
    assertFiniteMatrix(matrix);
    names = names || matrix.map(function (_, i) { return 'taxon_' + (i + 1); });
    var n = matrix.length;
    var nodes = [];
    var active = [];
    for (var i = 0; i < n; i++) {
      var leaf = makeLeaf(String(names[i]), i);
      active.push({ node: leaf, height: 0, size: 1 });
      nodes.push(leaf);
    }
    if (n === 1) {
      return { newick: toNewick(active[0].node), nodes: nodes, tree: active[0].node };
    }

    var d = matrix.map(function (row) { return row.map(Number); });
    var nextId = 1;
    while (active.length > 1) {
      var size = active.length;
      var bestI = 0;
      var bestJ = 1;
      var best = Infinity;
      for (var ii = 0; ii < size; ii++) {
        for (var jj = ii + 1; jj < size; jj++) {
          if (d[ii][jj] < best - 1e-12) {
            best = d[ii][jj];
            bestI = ii;
            bestJ = jj;
          }
        }
      }
      var height = best / 2;
      active[bestI].node.length = Math.max(0, height - active[bestI].height);
      active[bestJ].node.length = Math.max(0, height - active[bestJ].height);
      var merged = {
        node: makeInternal([active[bestI].node, active[bestJ].node], 'U' + nextId++, height),
        height: height,
        size: active[bestI].size + active[bestJ].size
      };
      nodes.push(merged.node);

      var keep = [];
      for (var k = 0; k < size; k++) {
        if (k !== bestI && k !== bestJ) keep.push(k);
      }
      var keepActive = keep.map(function (idx) { return active[idx]; });
      var last = keep.length;
      var keepD = new Array(last + 1);
      for (var a = 0; a < last; a++) {
        keepD[a] = new Array(last + 1).fill(0);
        for (var b = 0; b < last; b++) {
          keepD[a][b] = d[keep[a]][keep[b]];
        }
      }
      keepD[last] = new Array(last + 1).fill(0);
      // UPGMA：按两簇所含叶数加权，计算新簇到其余簇的平均距离。
      for (var u = 0; u < last; u++) {
        var orig = keep[u];
        var du = (active[bestI].size * d[bestI][orig] + active[bestJ].size * d[bestJ][orig]) /
          (active[bestI].size + active[bestJ].size);
        keepD[u][last] = du;
        keepD[last][u] = du;
      }
      keepActive.push(merged);
      active = keepActive;
      d = keepD;
    }
    var rootNode = active[0].node;
    rootNode.length = 0;
    return { newick: toNewick(rootNode), nodes: nodes, tree: rootNode };
  }

  // ---------------- Newick 解析 / RF ----------------

  function parseNewick(text) {
    var str = String(text == null ? '' : text).trim();
    if (!str) throw new Error('Newick 为空');
    str = str.replace(/^\s*\[[^\]]*\]/, '').trim();
    if (str.charAt(str.length - 1) === ';') str = str.slice(0, -1);
    var pos = 0;
    var autoId = 0;

    function skipWs() {
      while (pos < str.length && /\s/.test(str.charAt(pos))) pos++;
    }

    function readName() {
      skipWs();
      if (str.charAt(pos) === "'") {
        pos++;
        var chunk = '';
        while (pos < str.length) {
          var c = str.charAt(pos);
          if (c === "'") {
            if (str.charAt(pos + 1) === "'") {
              chunk += "'";
              pos += 2;
              continue;
            }
            pos++;
            break;
          }
          chunk += c;
          pos++;
        }
        return chunk.trim();
      }
      var start = pos;
      while (pos < str.length && !/[(),:;]/.test(str.charAt(pos))) pos++;
      return str.slice(start, pos).trim();
    }

    function readNumber() {
      skipWs();
      var match = /^[+-]?(?:\d+\.?\d*|\.\d+)(?:[eE][+-]?\d+)?/.exec(str.slice(pos));
      if (!match) return 0;
      pos += match[0].length;
      return Number(match[0]);
    }

    function parseNode() {
      skipWs();
      var node = { id: 'P' + (++autoId), name: null, children: [], length: 0, support: null };
      if (str.charAt(pos) === '(') {
        pos++;
        while (true) {
          node.children.push(parseNode());
          skipWs();
          if (str.charAt(pos) === ',') { pos++; continue; }
          break;
        }
        if (str.charAt(pos) !== ')') throw new Error('Newick 括号不匹配');
        pos++;
        var label = readName();
        if (label) {
          var asNumber = Number(label);
          if (isFinite(asNumber) && label !== '') node.support = asNumber;
          else node.name = label;
        }
      } else {
        var leafName = readName();
        if (!leafName) throw new Error('Newick 叶节点缺少名称');
        node.name = leafName;
      }
      skipWs();
      if (str.charAt(pos) === ':') {
        pos++;
        node.length = readNumber();
      }
      return node;
    }

    var rootNode = parseNode();
    skipWs();
    if (pos < str.length && str.charAt(pos) !== ';') {
      throw new Error('Newick 尾部存在无法解析的内容');
    }
    rootNode.length = 0;
    if (!rootNode.id) rootNode.id = 'ROOT';
    return rootNode;
  }

  function collectLeafNames(tree) {
    var names = [];
    var seen = Object.create(null);
    if (!tree) return names;
    (function walk(node) {
      if (!node) return;
      if (node.children && node.children.length) {
        node.children.forEach(walk);
      } else if (node.name != null && !seen[node.name]) {
        seen[node.name] = true;
        names.push(node.name);
      }
    })(tree);
    return names;
  }

  function splitKey(set, allNames) {
    var all = Object.create(null);
    allNames.forEach(function (n) { all[n] = true; });
    var inside = [];
    var outside = [];
    allNames.forEach(function (n) {
      if (set[n]) inside.push(n);
      else outside.push(n);
    });
    var a = inside.slice().sort();
    var b = outside.slice().sort();
    var ka = a.join('\u0001');
    var kb = b.join('\u0001');
    if (a.length < b.length) return ka;
    if (b.length < a.length) return kb;
    return ka < kb ? ka : kb;
  }

  function collectSplits(tree, allowedNames) {
    var names = allowedNames || collectLeafNames(tree);
    var allowed = Object.create(null);
    names.forEach(function (n) { allowed[n] = true; });
    var splitNodes = Object.create(null);
    var keys = Object.create(null);
    (function walk(node) {
      if (!node) return {};
      var desc = {};
      if (node.children && node.children.length) {
        node.children.forEach(function (child) {
          var sub = walk(child);
          Object.keys(sub).forEach(function (key) { desc[key] = true; });
        });
      } else if (node.name != null && allowed[node.name]) {
        desc[node.name] = true;
      }
      var count = Object.keys(desc).length;
      if (count >= 2 && count <= names.length - 2) {
        var key = splitKey(desc, names);
        keys[key] = true;
        if (!splitNodes[key] && node !== tree) splitNodes[key] = node;
      }
      return desc;
    })(tree);
    return { keys: keys, splitNodes: splitNodes, names: names };
  }

  /** Robinson-Foulds 距离（非归一化；只比较两树共享叶集合上的非平凡分裂）。 */
  function robinsonFoulds(treeA, treeB) {
    var a = typeof treeA === 'string' ? parseNewick(treeA) : treeA;
    var b = typeof treeB === 'string' ? parseNewick(treeB) : treeB;
    if (!a || !b) throw new Error('RF 距离需要两棵树');
    var namesA = collectLeafNames(a);
    var namesB = collectLeafNames(b);
    var setB = Object.create(null);
    namesB.forEach(function (name) { setB[name] = true; });
    var shared = namesA.filter(function (name, index) {
      return setB[name] && namesA.indexOf(name) === index;
    });
    if (shared.length < 4) return 0;
    var splitsA = collectSplits(a, shared).keys;
    var splitsB = collectSplits(b, shared).keys;
    var diff = 0;
    Object.keys(splitsA).forEach(function (key) {
      if (!splitsB[key]) diff++;
    });
    Object.keys(splitsB).forEach(function (key) {
      if (!splitsA[key]) diff++;
    });
    return diff;
  }

  function rfMax(n) {
    return Math.max(0, 2 * (n - 3));
  }

  // ---------------- Bootstrap ----------------

  function mulberry32(seed) {
    var a = seed >>> 0;
    return function () {
      a = (a + 0x6D2B79F5) | 0;
      var t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  function normalizeRecords(records) {
    var list = Array.isArray(records) ? records : [];
    return {
      names: list.map(nameOf),
      seqs: list.map(seqOf)
    };
  }

  /**
   * 对位点做 100 次有放回重采样，返回带 support 的 NJ 树。
   * 仅 NJ；返回 {tree,newick,matrix,names,replicates,supportMap}。
   */
  function bootstrapNJ(records, options) {
    options = options || {};
    var replicates = Math.max(1, Math.floor(options.replicates != null ? options.replicates : 100));
    var seed = options.seed != null ? options.seed : 20241214;
    var model = normalizeModel(options.model || 'p');
    var data = normalizeRecords(records);
    if (data.names.length < 3) throw new Error('Bootstrap NJ 至少需要 3 条序列');
    var length = data.seqs[0].length;
    for (var s = 0; s < data.seqs.length; s++) {
      if (data.seqs[s].length !== length) {
        throw new Error('Bootstrap 需要等长序列，请先进行多序列比对或裁切');
      }
    }
    var dm = distanceMatrix(data.seqs, data.names, model);
    var base = neighborJoining(dm.matrix, dm.names);
    var splitInfo = collectSplits(base.tree, dm.names);
    var keys = Object.keys(splitInfo.keys);
    var counts = Object.create(null);
    keys.forEach(function (key) { counts[key] = 0; });

    var rng = mulberry32(seed);
    var valid = 0;
    for (var rep = 0; rep < replicates; rep++) {
      var indices = new Array(length);
      for (var idx = 0; idx < length; idx++) {
        indices[idx] = Math.floor(rng() * length);
      }
      var m = new Array(dm.names.length);
      var failed = false;
      for (var i = 0; i < dm.names.length; i++) m[i] = new Array(dm.names.length);
      for (var a = 0; a < dm.names.length; a++) {
        m[a][a] = 0;
        for (var b = a + 1; b < dm.names.length; b++) {
          var diff = 0;
          var comparisons = 0;
          for (var k = 0; k < indices.length; k++) {
            var ca = data.seqs[a].charAt(indices[k]);
            var cb = data.seqs[b].charAt(indices[k]);
            if (!canonical(ca) || !canonical(cb)) continue;
            comparisons++;
            if (ca !== cb) diff++;
          }
          var p = comparisons ? diff / comparisons : 0;
          var d = model === 'jc' ? jcDistance(p) : p;
          if (!isFinite(d)) { failed = true; break; }
          m[a][b] = d;
          m[b][a] = d;
        }
        if (failed) break;
      }
      if (failed) continue;
      var tree;
      try {
        tree = neighborJoining(m, dm.names).tree;
      } catch (err) {
        continue;
      }
      valid++;
      var repSplits = collectSplits(tree, dm.names).keys;
      for (var keyI = 0; keyI < keys.length; keyI++) {
        if (repSplits[keys[keyI]]) counts[keys[keyI]]++;
      }
    }

    var supportMap = Object.create(null);
    keys.forEach(function (key) {
      var pct = valid ? (counts[key] / valid) * 100 : 0;
      supportMap[key] = pct;
      var node = splitInfo.splitNodes[key];
      if (node) node.support = pct;
    });
    base.tree.support = null;

    return {
      tree: base.tree,
      newick: toNewick(base.tree, { support: true }),
      matrix: dm.matrix,
      names: dm.names,
      replicates: valid,
      requestedReplicates: replicates,
      supportMap: supportMap,
      seed: seed,
      model: model
    };
  }

  NS.phylo = {
    pDistance: pDistance,
    jcDistance: jcDistance,
    distanceMatrix: distanceMatrix,
    neighborJoining: neighborJoining,
    upgma: upgma,
    bootstrapNJ: bootstrapNJ,
    robinsonFoulds: robinsonFoulds,
    rfMax: rfMax,
    parseNewick: parseNewick,
    toNewick: toNewick,
    collectLeafNames: collectLeafNames,
    collectSplits: collectSplits,
    formatLength: formatLength,
    mulberry32: mulberry32
  };
})(typeof globalThis !== 'undefined' ? globalThis : this);
