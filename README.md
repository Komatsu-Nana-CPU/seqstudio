# SeqStudio

> **在线体验：** [https://komatsu-nana-cpu.github.io/seqstudio/](https://komatsu-nana-cpu.github.io/seqstudio/)
>
> 无需下载、安装依赖或配置环境，直接通过浏览器即可使用。

## 项目简介

SeqStudio 是一个零依赖、可完全离线的浏览器端序列与基因组分析工作台，用于解决轻量生物信息学分析中环境安装重、依赖链长、原始序列不便离开本机的问题。所有计算由原生 DOM、Canvas 2D 和手写 SVG 在本地完成，不使用框架、外部字体、CDN、图表库或服务端接口。

面向生物信息学课程作业与算法演示。内置数据全部是可复现的模拟数据，不代表任何真实物种。

## 界面设计

当前版本在保留全部算法与交互功能的基础上完成系统性界面重设计：采用冷白与浅灰蓝的科研工作台底色，以低饱和靛蓝作为唯一强调色；品牌栏与工作区更紧凑，五大分析模块改为左侧纵向导航，数据集选择上移，序列列表、搜索、多选与导入形成清晰层级。标题采用现代无衬线字体，序列、坐标和数值使用等宽字体并启用等宽数字。按钮、表单、分段控件、指标带、表格、面板与模态框统一为克制的圆角、细边框、轻阴影和可读的无障碍对比度。

五类数据可视化同步更新：GC 含量与 GC skew 使用靛蓝/青色双线与半透明面积；DNA 序列浏览器以 10 bp 色块、冷灰标尺与淡靛蓝悬停层组织 60 列视图；比对热力图采用冷灰到靛蓝的连续色阶，回溯路径使用白色描边与靛蓝主线；ORF 轨道区分正负链色彩并为 ORF 块加入圆角与方向箭头；RSCU 分组条形、GC3s–ENC 散点、进化树节点与分支也采用同一套冷色视觉体系。界面仍保持高信息密度，不引入渐变、霓虹或装饰性图形。

## 界面截图

以下截图均在 1440 × 1000 视口、2 倍设备像素比下截取，原始文件见 `docs/screenshots/`。

### 概览

![概览模块](docs/screenshots/overview.png)

五项 KPI、GC 含量与 GC 偏斜的双轴曲线、碱基组成条与逐序列详情表；底部是 60 列带行号的序列浏览器。

![序列浏览器](docs/screenshots/overview-browser.png)

序列浏览器将 60 列按 10 bp 色块组织，配以冷灰坐标标尺、淡靛蓝悬停层和等宽碱基字符，长序列可横向滚动并保留起止坐标。

### 双序列比对

![比对模块](docs/screenshots/align.png)

左侧为下采样到 256×256 的打分矩阵热力图与叠加其上的回溯路径，右侧为每 60 列一行的比对结果，错配以底色标注。

### 开放阅读框

![ORF 模块](docs/screenshots/orf.png)

六个读框的轨道图，ORF 以带方向箭头的矩形块表示，点击轨道或表格中的条目可双向联动。

### 密码子偏好性

![密码子模块](docs/screenshots/codon.png)

64 个密码子的 RSCU 分组条形图、ENC 刻度尺、每条 CDS 的 CAI 与 GC3s–ENC 散点及其 Wright 期望曲线。

### 系统发育

![系统发育模块](docs/screenshots/phylo.png)

手写 SVG 进化树、Newick 字符串、下三角距离矩阵，以及在已知真实拓扑的内置数据集上计算的 Robinson-Foulds 距离。

## 功能特性

| 模块 | 已实现内容 |
|---|---|
| 数据与框架 | 四个可复现的内置模拟数据集；FASTA 本地导入；多选分析集；数据集切换；响应式工作台；所有计算在本机运行 |
| 概览 | 序列数、总长、GC、ORF 数、最长 ORF 五项 KPI；20/50/100 bp 窗口的 GC 与 GC skew 叠加曲线；A/T/G/C/N 组成条；Wallace（≤14 bp，超范围显示“不适用”）与 GC 法 Tm；dsDNA 分子量近似；60 列带行号与坐标的序列浏览器 |
| 双序列比对 | Needleman-Wunsch 全局、Smith-Waterman 局部与 Gotoh 仿射空位；完整打分矩阵 Canvas 热力图；悬停读取 (i, j) 与分数；回溯路径高亮；每 60 列分区显示并标注错配与坐标；FASTA / 纯文本导出 |
| ORF | 六框扫描；最小 aa 长度与「仅 ATG 起始」筛选；带方向箭头的六轨 Canvas；悬停显示坐标并在表格中高亮；表格展示起止、bp / aa 长度、起止密码子与前 30 aa；CSV 导出 |
| 密码子 | 基于 CDS 集计算 64 个密码子的 RSCU；按氨基酸分组的双色条形图；ENC 数值与 20–61 刻度尺；每条 CDS 的 CAI；GC3s–ENC 散点及 Wright 期望曲线；密码子统计表；CSV 导出 |
| 系统发育 | NJ 与 UPGMA；p-distance 与 Jukes-Cantor；手写 SVG 矩形树 / 斜线树；按比例绘制枝长与叶标签；NJ Bootstrap 100 次位点重采样，仅显示 ≥50% 支持率；Newick 复制与下载；下三角距离矩阵；与内置真实树的 Robinson-Foulds 距离与归一化结果 |
| 本地数据 | 导入数据不离开浏览器；无网络请求；不持久化，刷新后消失 |

## 快速开始

环境要求：近期版本的 Chrome、Edge 或 Firefox，启用 JavaScript。

方式一，直接运行：

1. 双击项目根目录的 `index.html`。
2. 页面通过 `file://` 加载经典脚本，不需要构建或安装依赖。

方式二，本地静态服务：

```bash
python -m http.server 8000
```

然后在浏览器访问 `localhost:8000`。两种方式都不会加载任何外部资源。

不需要执行 `npm install`，项目没有构建步骤。

## 算法说明

| 文件 | 算法 / 函数 | 说明与复杂度 |
|---|---|---|
| `js/core/seq.js` | `parseFasta` | 多记录、注释、空行、大小写与 RNA U→T；O(N)，N 为输入字符数 |
| `js/core/seq.js` | `composition`、`gcContent`、`meltingTemp`、`molecularWeight` | 单次扫描；O(N)。Tm 使用 Wallace（仅限约 14 bp 以内的短寡核苷酸，超范围显示“不适用”）与 GC% 两种近似；分子量为无盐 dsDNA 近似 |
| `js/core/seq.js` | `gcSkewTrack`、`atSkewTrack` | 滑窗；默认非重叠，界面使用 W/4 步长获得平滑曲线；O(N)。GC skew = (G−C)/(G+C)，AT skew = (A−T)/(A+T) |
| `js/core/seq.js` | `findOrfs` | 六框扫描，每个起始密码子向后寻找首个同框终止子；最坏 O(N²)，常见序列下接近 O(N)；结果计入终止密码子 |
| `js/core/align.js` | `needlemanWunsch` | 全局比对，O(nm) 时间与 O(nm) 空间；完整 `Int32Array` 打分矩阵与 `Uint8Array` 回溯方向 |
| `js/core/align.js` | `smithWaterman` | 局部比对，O(nm) 时间与空间；保留全矩阵用于热力图 |
| `js/core/align.js` | `gotohAffine` | 仿射空位，O(nm) 时间与空间；三状态 M/X/Y 回溯，Gap 长度 k 的代价为 `open + (k−1) × extend` |
| `js/core/msa.js` | `centerStar` | 先以成对全局得分选中心序列，再将各序列与中心序列的 pairwise gap 合并；O(k²n² + kn²) |
| `js/core/codon.js` | `rscu` | O(C)，C 为 CDS 密码子总数；64 个密码子分组统计 |
| `js/core/codon.js` | `cai` | 全局 RSCU 权重下逐 CDS 计算几何平均；排除 Met、Trp 与终止密码子 |
| `js/core/codon.js` | `enc` | 按 Wright 的 F 统计计算，理论范围 20–61；终止与单同义组不参与 |
| `js/core/codon.js` | `gc3s` | 同义第三位 G+C 比例；O(C) |
| `js/core/codon.js` | `encExpected` | `2 + s + 29/(s² + (1−s)²)`，s = GC3s |
| `js/core/phylo.js` | `pDistance`、`jcDistance` | p-distance 与 Jukes-Cantor 校正；O(L)；JC 在 p ≥ 0.75 时返回不可定义的 `Infinity` |
| `js/core/phylo.js` | `distanceMatrix` | 所有成对距离；O(k²L) |
| `js/core/phylo.js` | `neighborJoining` | 邻接法，基于 Q 准则逐步合并；O(k³) |
| `js/core/phylo.js` | `upgma` | 按簇大小加权的层次聚类；O(k³) |
| `js/core/phylo.js` | `bootstrapNJ` | 固定种子，对位点做 B 次有放回重采样后重建 NJ；默认 B=100；复杂度 O(B(k²L + k³)) |
| `js/core/phylo.js` | `robinsonFoulds` | 取两树共享叶集合上的非平凡二分分裂，计算对称差；RF = 0 表示拓扑一致 |

比对序列长度上限为 2000 bp。ORF 扫描与系统发育构建不设同一上限，但界面序列浏览器最多渲染 120 行（7200 bp），以避免一次性创建过多 DOM 节点。

## 目录结构

```text
seqstudio/
  index.html
  assets/
    style.css           # 共享设计系统，按原样复制
    app.css             # SeqStudio 项目样式
    workspace.css       # 科研工作台视觉层（冷白/靛蓝，导航与组件重设计）
  js/
    app.js              # 工作台外壳、状态、导入与导出
    core/
      seq.js            # FASTA、组成、GC、Tm、ORF
      align.js          # NW / SW / Gotoh
      msa.js            # 中心星多序列比对
      codon.js          # RSCU / CAI / ENC / GC3s
      phylo.js          # 距离、NJ、UPGMA、Bootstrap、RF
      data.js           # 带种子的模拟数据生成
    ui/
      overview.js
      align.js
      orf.js
      codon.js
      phylo.js
  tests/
    run.js              # Node 原生断言测试
  tools/
    bench-seq.js        # 性能、建树准确性、已知答案抽查
    bench-msa.js        # 中心星 MSA 质量边界
  data/
    seq-bench.json      # bench-seq.js 生成的结果
    msa-bench.json      # bench-msa.js 生成的结果
  README.md
  LICENSE
  .gitignore
```

## 数据集说明

**四个内置数据集全部为模拟数据，不对应真实物种、真实基因组或真实基因。** `data.js` 使用 mulberry32 种子 PRNG，固定种子使得每次加载得到完全相同的序列。

| ID | 记录 | 长度 | 构造方式与用途 |
|---|---:|---:|---|
| `demo-basic` | 3 | 842 / 633 / 497 bp | 不同 GC 水平的模拟基因组片段，含 N 缺口与低复杂度重复区；用于概览、ORF、比对演示 |
| `demo-align` | 2 | 323 / 322 bp | 从同一条 320 bp 模拟祖先序列经替换、插入、缺失得到；两条序列的已知编辑距离为 13（6 替换、3 bp 插入、4 bp 缺失） |
| `demo-phylo` | 8 | 800 bp | 沿一棵已知拓扑与枝长的 8 叶树，在 Jukes-Cantor 模型下模拟演化；`trueTree` 保存带枝长的 Newick 真实树，用于 RF 距离 |
| `demo-cds` | 14 | 312–897 bp | 标准遗传密码下生成的有效 CDS，预设不同的 GC3s 偏好；用于 RSCU、CAI、ENC 与 GC3s 分析 |

数据对象的统一结构：

```js
{
  id: 'demo-phylo',
  name: '系统发育模拟',
  note: '模拟数据说明……',
  records: [{ name: 'T01', desc: '……', seq: 'ACGT…' }],
  trueTree: '(((T01:0.06,T02:0.08):0.05,T03:0.1):0.03,…);'
}
```

导入的 FASTA 会生成一个本地数据集，并在顶部标记为「本地数据」。它不会被上传，也不会写入磁盘或 `localStorage`，刷新页面后消失。

密码子模块在非 CDS 数据集下会切换到内置 `demo-cds`，并在数据来源条中明确提示；载入 `demo-cds` 后，统计对象会切换为当前数据集。

## 测试

运行：

```bash
node tests/run.js
```

当前结果：

```text
用例：49 个，通过 49 个，失败 0 个
断言：361 条
结果：全部通过
```

测试覆盖：FASTA 边界、组成与 Tm、六框 ORF、三种比对、回溯路径、矩阵维度、长度上限、中心星 MSA、RSCU / CAI / ENC / GC3s、NJ / UPGMA、Bootstrap 可复现性、Newick 往返、RF 自反性与已知拓扑差异、数据集长度与种子确定性。

任务书中 Smith-Waterman 的期望值写为 8。核对后的真实最优局部比对是：

```text
A[1..5] = ACGTA
B[3..7] = ACGTA
          |||||
          5 × 2 = 10
```

`ACGTA` 与 `ACGTA` 连续匹配 5 位，match=2 时局部得分为 10；8 分只对应次优的 4 bp 片段。测试因此断言 10，并在 `tests/run.js` 文件顶部记录了核对过程。算法没有为了匹配错误期望值而被修改。

## 复现论文基准

以下命令均在仓库根目录执行，只依赖 Node.js。脚本直接加载 `js/core/` 中的算法内核，并把结果写回仓库的 `data/` 目录：

```bash
node tools/bench-seq.js   # 比对性能、内存、NJ/UPGMA 准确性、正确性抽查
node tools/bench-msa.js   # 中心星 MSA 的列数膨胀、空位占比、SP 得分比
```

仓库中保留了生成 `data/seq-bench.json` 与 `data/msa-bench.json` 的脚本和论文数据采集时的一份结果。重新运行会用当前机器的 Node.js 实测值覆盖它们：由固定种子生成的数据与算法输出可以逐项对上，绝对耗时则会随 CPU 与运行时版本变化。`bench-seq.js` 还输出 8/16 叶模拟树的 RF 距离、100 次 Bootstrap 耗时和若干已知答案的抽查结果。

## 性能数据

以下数字为 Node.js 实测，使用 Node.js v24.18.0、Windows 桌面环境、单线程，预热后重复采样。浏览器引擎和硬件不同，绝对耗时会变化；浏览器内的对照测量另见本节末尾。

| 场景 | 输入 | 实测 |
|---|---|---|
| Needleman-Wunsch 1000 bp | 随机 ACGT，1000 × 1000，match=2 / mismatch=−1 / gap=−2 | 6.51 ms |
| Needleman-Wunsch 2000 bp | 随机 ACGT，2000 × 2000 | 28.18 ms |
| Gotoh 1000 bp | 随机 ACGT，open=−5 / extend=−1 | 19.41 ms |

浏览器界面的对照：在 Chrome 159（headless，1366×768）中打开页面，对默认基因组片段的两条序列（842 bp × 633 bp，NW 全局比对）连续运行。多次独立启动中，界面首次显示 12–30 ms，预热后连续 6 次为 4.2–13.3 ms。界面计时由页面内 `performance.now()` 读取，只包含算法内核的矩阵计算与回溯，不包含 Canvas 绘制与 DOM 更新，也不包含页面加载时的脚本解析。它与上表的 Node.js 实测是两套口径，不互相换算。

1000 bp 的 NW 矩阵为 1001 × 1001，打分矩阵使用 `Int32Array` 约占 4.0 MB，回溯方向使用 `Uint8Array` 约占 1.0 MB。2000 bp 时矩阵规模约为 4.0 × 10⁶ 个单元格，仍处于完整矩阵可接受范围。

## 局限

- 三种双序列比对使用完整矩阵，没有实现线性空间回溯或带状优化；超过 2000 bp 时界面会拒绝构建。
- ORF 扫描只使用标准遗传密码与 ATG/GTG/TTG 起始策略，不包含可变起始、内含子或基因模型预测。
- `centerStar` 是演示级多序列比对，没有迭代优化；项目没有单独的 MSA 页面，它被系统发育模块用于把不等长序列补齐。
- 密码子统计采用合并计数，未提供物种间显著性检验或 ENC 置信区间。
- 系统发育仅实现 NJ、UPGMA 和两种距离模型；Bootstrap 为位点重采样，使用固定种子，且只在 NJ 树中显示 ≥50% 的支持率。
- NJ/UPGMA 产生负的估计枝长时，绘图与 Newick 输出会截断为 0，这会让非加性距离数据上的枝长与原始估计略有出入。
- RF 距离比较共享叶集合上的拓扑；共享叶少于 4 个时无法区分。
- 序列浏览器没有虚拟化，超过 7200 bp 的内容只显示前 120 行；完整保存与导出不受影响。
- 导入数据不会持久化，页面刷新即丢失；工具面向本地演示与课程分析，不替代 HMMER、BLAST、IQ-TREE、MrBayes 等专业流程。
- 所有内置序列均为模拟数据，任何结果都不应解释为真实物种的生物学结论。

## 许可

MIT License，版权人 Chen Caizhen。详见 `LICENSE`。
