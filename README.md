# SeqStudio

**在浏览器中完成轻量序列分析。** 从 FASTA 导入、碱基组成与 GC 曲线，到双序列比对、ORF、密码子偏好性和系统发育树，SeqStudio 把常用的小型序列分析流程放在一个本地网页工作台里。分析代码、模拟数据和界面资源都在仓库中，不依赖远程 API 或 CDN。

[**在线体验 →**](https://komatsu-nana-cpu.github.io/seqstudio/)

![SeqStudio 首屏](docs/screenshots/hero.png)

> 全部内置数据都是可复现的模拟数据，不对应真实物种、真实基因组或真实基因；结果仅用于教学、算法演示与程序验证。

## 目录

- [功能](#功能)
- [界面](#界面)
- [使用](#使用)
- [离线使用范围](#离线使用范围)
- [技术架构](#技术架构)
- [核心算法](#核心算法)
- [数据来源](#数据来源)
- [测试与验证](#测试与验证)
- [实验与基准复现](#实验与基准复现)
- [适用边界与局限](#适用边界与局限)
- [第三方组件与许可](#第三方组件与许可)

## 功能

| 模块 | 已实现内容 |
|---|---|
| 数据与工作台 | 四个内置模拟数据集；FASTA 本地导入；多选分析集；数据集切换；序列筛选；适合桌面和窄屏的响应式布局。计算和文件解析都在浏览器内完成。 |
| 序列概览 | 序列数、总长度、总 GC、ORF 数、最长 ORF 五项指标；20 / 50 / 100 bp 窗口的 GC 与 GC skew 曲线；A/T/G/C/N 组成；Tm 与 dsDNA 分子量近似；60 列带坐标的序列浏览器。 |
| 双序列比对 | Needleman-Wunsch 全局、Smith-Waterman 局部、Gotoh 仿射空位；完整打分矩阵热力图、回溯路径、悬停坐标读数；对齐结果分段显示；FASTA / 文本导出。 |
| 开放阅读框 | 六框扫描；最小 aa 长度与“仅 ATG 起始”筛选；六轨 Canvas；悬停与表格行联动；ORF 的起止坐标、长度、起止密码子和前 30 aa；CSV 导出。 |
| 密码子偏好性 | RSCU、CAI、ENC、GC3s；64 个密码子的 RSCU 图；每条 CDS 的 CAI；GC3s–ENC 散点与 Wright 期望曲线； CSV 导出。 |
| 系统发育 | 邻接法（NJ）与 UPGMA；p-distance 与 Jukes-Cantor；矩形树 / 斜线树 SVG；Newick 下载与复制；下三角距离矩阵；NJ Bootstrap 100 次；在带参考拓扑的数据集上计算 Robinson-Foulds 距离。 |

页面右上角的“导出”随当前模块导出相应结果；导入数据只在当前页面内存中保留，不会上传，也不会写入浏览器持久存储。

## 界面

视觉上采用深色产品首屏与浅色分析工作区交替的结构：首屏是实时 WebGL 双螺旋，工作区以数据表和图表为主；五大模块共用一套排版、颜色、按钮、表单、分段控件、表格和弹窗样式。工作区导航是一条吸顶的模块坞，滚动到模块时自动对齐，移动端五个标签全部可见。

### 序列概览

![序列概览](docs/screenshots/overview.png)

### 双序列比对

![双序列比对](docs/screenshots/align.png)

### 开放阅读框

![开放阅读框](docs/screenshots/orf.png)

### 密码子偏好性

![密码子偏好性](docs/screenshots/codon.png)

### 系统发育

![系统发育](docs/screenshots/phylo.png)

工作台入口与序列选择：

![工作台](docs/screenshots/workspace.png)

首屏的 WebGL 场景仅用于展示，不参与任何分析。浏览器不能使用 WebGL、上下文丢失或检测到渲染性能不足时，会显示同一构图的透明静态海报；`prefers-reduced-motion` 下也只显示静态场景。静态降级截图见 [`docs/screenshots/static-fallback.png`](docs/screenshots/static-fallback.png)。

## 使用

### 在线使用

打开 [https://komatsu-nana-cpu.github.io/seqstudio/](https://komatsu-nana-cpu.github.io/seqstudio/)，使用近期版本的 Chrome 或 Edge。无需安装；页面首次打开需要网络从 GitHub Pages 下载静态资源。

基本流程：

1. 选择内置数据集，或点击“导入 FASTA”选择本地 `.fasta` / `.fa` / `.txt` 文件。
2. 在序列卡片中勾选参与分析的序列；筛选框只过滤显示，不改变当前选中的记录。
3. 点击模块坞中的“概览 / 双序列比对 / 开放阅读框 / 密码子偏好性 / 系统发育”。
4. 在各模块中调整序列、参数或窗口，直接读取图表与表格。右上角“导出”会下载当前模块可导出的文件。

### 本地运行

本项目没有安装步骤、打包步骤或 `npm install`。最简单的本地运行方式是下载或克隆仓库后，直接双击项目根目录的 `index.html`；Chrome 159 在无网络、`file://`、不启用任何特殊文件访问参数的条件下已经验证过首屏、字体、WebGL、概览和比对模块。

如果希望使用本机回环 HTTP 地址：

- **Windows 一键启动**：双击 [`start-preview.cmd`](start-preview.cmd)。它会检查 `http://127.0.0.1:8137/` 是否已提供 SeqStudio：已有则直接打开，没有则用本机 Python 的静态文件服务器启动（只绑定 `127.0.0.1`）并打开浏览器。环境要求是 PATH 中有 Python 3（本轮验证用 Python 3.13）。如果找不到 Python，脚本会退回到直接打开本地 `index.html`。
- **手动启动**：

  ```bash
  python -m http.server 8137 --bind 127.0.0.1
  ```

  然后访问 <http://127.0.0.1:8137/>。macOS / Linux 上可把 `python` 换成 `python3`。

8137 端口只绑定在本机回环地址上，不对外暴露；它只用于把本地目录提供给本机浏览器。服务停止后重新双击启动脚本即可，不依赖某个聊天会话里的后台进程持续存活。

## 离线使用范围

**“可离线使用”的准确含义是：分析用的 HTML、CSS、JavaScript、字体和 Three.js 都在仓库里，拿到这些文件后不需要联网，也没有远程推理、上传接口或 CDN。**

- **GitHub Pages 本身不是离线应用**：页面没有 Service Worker，也没有做 PWA 安装；没有打开过在线页面、只靠浏览器缓存不能保证离线访问。要离线使用，请先通过 `Code > Download ZIP` 下载仓库，或 `git clone` 到本机。
- 下载后 **直接打开 `index.html`** 即可离线使用；要使用 `http://127.0.0.1:8137/` 这个本地地址，则还需要本机有 Python 3 来运行静态服务器，Windows 用户可直接用 `start-preview.cmd`。
- 在 Chrome 159 中用 `file://` 且通过 DevTools 禁用网络验证过：`navigator.onLine === false`、页面字体（Inter Variable）加载成功、WebGL 首屏正常运行、概览 KPI 显示、比对模块能够计算并绘出矩阵，无 console 报错。分析核心、Canvas 2D 图表、SVG 树和导出逻辑都是同一套本地代码。
- FASTA 导入使用浏览器 `FileReader`，导出来自本地 `Blob`；导入内容不会上传。某些浏览器对 `file://` 下载、剪贴板或本地文件读取有更严格的限制，遇到这类浏览器权限问题时请改用本地静态服务器或在线 Pages。
- 本项目的“无需安装”指不需要安装桌面应用或第三方包管理器；**完全离线副本**仍需要先取得项目文件。

## 技术架构

- **无构建、无服务端**：原生 HTML、CSS 和 ES5 风格的经典脚本。页面只有一个 `index.html`；不依赖前端框架，也不需要后端 API。
- **界面**：`assets/style.css` 与 `assets/app.css` 是共享设计基座，`assets/studio.css` 定义首屏、工作台和全局组件，`assets/modules.css` 定义五个模块的专属版式。可变拉丁字体 Inter 以本地 woff2 形式提供；中文使用系统中文字体。
- **首屏与动效**：`js/hero.js` 用 Three.js r149（仓库内 `vendor/three.min.js`）程序化生成右旋双链与碱基对；`js/motion.js` 负责导航指示器、模块入场和 reduced-motion 行为。WebGL 仅用于装饰性首屏，所有分析逻辑完全不依赖它。
- **分析内核**：`js/core/` 只包含纯函数与数据，可单独在 Node.js 中运行，供测试和基准脚本直接加载。`js/ui/` 负责各模块的渲染、Canvas/SVG 绘图和事件绑定。
- **状态与文件**：`js/app.js` 管理数据集、选中序列、筛选和当前模块；FASTA 解析在 `js/core/seq.js`，导入与导出通过浏览器 File/Blob API 完成。
- **资源本地化**：无外部 CDN 请求，无遥测；字体、Three.js 及其许可证随仓库分发。运行时正常渲染不依赖 WebGL 成功。

```text
seqstudio/
  index.html
  start-preview.cmd
  assets/
    style.css, app.css, studio.css, modules.css
    fonts/InterVariable-latin.woff2, fonts/Inter-LICENSE.txt
    favicon.svg, dna-fallback.webp, dna-fallback-mobile.webp
  js/
    app.js, hero.js, motion.js
    core/ seq.js, align.js, msa.js, codon.js, phylo.js, data.js
    ui/   overview.js, align.js, orf.js, codon.js, phylo.js
  vendor/ three.min.js, THREE-LICENSE.txt
  tests/run.js
  tools/bench-seq.js, bench-msa.js
  data/seq-bench.json, msa-bench.json
  docs/screenshots/
  README.md, LICENSE
```

## 核心算法

| 文件 | 函数 | 说明与复杂度 |
|---|---|---|
| `js/core/seq.js` | `parseFasta` | 多记录、注释、空行、大小写与 RNA U→T；O(N)，N 为输入字符数。 |
| `js/core/seq.js` | `composition`、`gcContent`、`meltingTemp`、`molecularWeight` | 单次扫描，O(N)。Tm 使用 Wallace 近似（仅适用于约 14 bp 以内的短寡核苷酸，超范围显示“不适用”）与 GC% 近似；分子量为无盐 dsDNA 近似。 |
| `js/core/seq.js` | `gcSkewTrack`、`atSkewTrack` | 滑窗统计，O(N)。界面默认用 W/4 的步长获得较平滑曲线；GC skew = (G−C)/(G+C)，AT skew = (A−T)/(A+T)。 |
| `js/core/seq.js` | `findOrfs` | 六框扫描；每个起始密码子向后寻找首个同框终止密码子；最坏 O(N²)，常见序列下接近 O(N)；长度包含终止密码子。 |
| `js/core/align.js` | `needlemanWunsch` | 全局比对，O(nm) 时间与空间；完整 `Int32Array` 打分矩阵与 `Uint8Array` 回溯方向。 |
| `js/core/align.js` | `smithWaterman` | 局部比对，O(nm) 时间与空间；保留全矩阵用于热力图。 |
| `js/core/align.js` | `gotohAffine` | 仿射空位，O(nm) 时间与空间；三状态 M/X/Y 回溯，空位长度 k 的代价为 `open + (k−1) × extend`。 |
| `js/core/msa.js` | `centerStar` | 先用成对全局得分选中心序列，再把各序列与中心序列的 pairwise gap 合并；O(k²n² + kn²)。用于系统发育前的不等长序列补齐。 |
| `js/core/codon.js` | `rscu` | O(C)，C 为 CDS 密码子总数；64 个密码子分组统计。 |
| `js/core/codon.js` | `cai` | 全局 RSCU 权重下逐 CDS 计算几何平均；排除 Met、Trp 与终止密码子。 |
| `js/core/codon.js` | `enc` | 按 Wright 的 F 统计计算，理论范围 20–61；终止与单同义组不参与。 |
| `js/core/codon.js` | `gc3s`、`encExpected` | 同义第三位 G+C 比例；Wright 期望曲线 `2 + s + 29/(s² + (1−s)²)`，s = GC3s。 |
| `js/core/phylo.js` | `pDistance`、`jcDistance` | p-distance 与 Jukes-Cantor 校正；O(L)；JC 在 p ≥ 0.75 时返回不可定义的 `Infinity`。 |
| `js/core/phylo.js` | `neighborJoining`、`upgma` | Q 准则邻接法与按簇大小加权的层次聚类；O(k³)。 |
| `js/core/phylo.js` | `bootstrapNJ` | 固定种子对位点做有放回重采样后重建 NJ；默认 B=100；O(B(k²L + k³))。 |
| `js/core/phylo.js` | `robinsonFoulds` | 取两树共享叶集合上的非平凡二分分裂，计算对称差；RF = 0 表示拓扑一致。 |

双序列比对序列长度上限为 2000 bp。ORF 扫描和建树没有同一上限；序列浏览器最多渲染前 120 行（7200 bp），完整序列和导出不受该显示限制。

## 数据来源

**四个内置数据集全部为模拟数据。** `js/core/data.js` 使用 mulberry32 固定种子生成，每次加载得到完全相同的记录；它们不对应任何真实物种、真实基因或已发表的数据集。

| ID | 记录 | 长度 | 构造方式与用途 |
|---|---:|---:|---|
| `demo-basic` | 3 | 842 / 633 / 497 bp | 不同 GC 水平的模拟基因组片段，含 N 缺口与低复杂度重复区；用于概览、ORF、比对演示。 |
| `demo-align` | 2 | 323 / 322 bp | 从同一条 320 bp 模拟祖先序列经替换、插入、缺失得到；已知编辑距离 13（6 替换、3 bp 插入、4 bp 缺失）。 |
| `demo-phylo` | 8 | 800 bp | 沿已知拓扑与枝长的 8 叶树，在 Jukes-Cantor 模型下模拟演化；`trueTree` 保存带枝长的参考 Newick，用于 RF 对比。 |
| `demo-cds` | 14 | 312–897 bp | 标准遗传密码下生成的有效 CDS，预设不同 GC3s；用于 RSCU、CAI、ENC 与 GC3s 分析。 |

外部 FASTA 导入后作为“本地数据”使用，只存在当前页面内存中；刷新后消失。密码子模块在非 CDS 数据集下会明确提示并临时使用内置 `demo-cds`，直到用户切换回一个 CDS 数据集。

## 测试与验证

仓库中的核心算法测试不依赖浏览器：

```bash
node tests/run.js
```

当前结果：**49 个用例、49 个通过、0 个失败；361 条断言全部通过。** 覆盖 FASTA 边界、组成与 Tm、六框 ORF、三种双序列比对及回溯、矩阵维度、中心星 MSA、RSCU / CAI / ENC / GC3s、NJ / UPGMA、Bootstrap 可复现性、Newick 往返、RF 距离与已知拓扑、数据集长度与种子确定性。

任务书中 Smith-Waterman 的期望值写为 8；按 match=2、mismatch=−1、gap=−2 核对，A 的 `1..5` 与 B 的 `3..7` 均为 `ACGTA`，连续 5 位匹配得分为 **10**。测试断言 10，并在 `tests/run.js` 顶部记录了核对过程；算法没有为迎合错误期望值而修改。

发布验收另外在真实浏览器中检查了四个内置数据集、NW / SW / Gotoh、ORF 阈值与起始密码子、64 行 RSCU、14 条 CAI、UPGMA、Bootstrap 100 次、两种树布局、Newick 下载、FASTA 导入与导出；并在 1280 / 1366 / 1440 / 1920 桌面宽度和 390px 移动宽度下检查了布局、零横向溢出、按钮 / 下拉 / 弹窗交互和无 WebGL / reduced-motion 降级。

## 实验与基准复现

以下命令在仓库根目录执行，只依赖 Node.js：

```bash
node tools/bench-seq.js   # 比对性能与内存、NJ / UPGMA、RF 与已知答案抽查
node tools/bench-msa.js   # 中心星 MSA 的列数、空位和 SP 得分
```

脚本直接加载 `js/core/` 的算法并写回 `data/seq-bench.json` 与 `data/msa-bench.json`。仓库保留的是 Node.js v24.18.0、Windows x64 上的结果；绝对耗时会随 CPU 和运行时变化，固定种子数据与算法输出可复核。重跑前可先保存一份原 JSON，便于对照。

当前已提交结果中的部分数字：Needleman-Wunsch 1000 bp 为 **6.51 ms**、2000 bp 为 **28.18 ms**；Gotoh 1000 bp（open=−5 / extend=−1）为 **19.41 ms**；Smith-Waterman 1000 bp 为 **7.39 ms**。1000 bp 的 NW 矩阵约 4.0 MB（Int32Array）+ 1.0 MB（Uint8Array）；2000 bp 约 400 万个单元格，仍使用完整矩阵。页面显示的一次比对耗时只来自 `performance.now()` 计时的算法内核，不包含 Canvas 重绘或 DOM 更新。

## 适用边界与局限

- 三种双序列比对使用完整矩阵，没有线性空间回溯或带状优化；界面限制在 2000 bp 以内。
- ORF 扫描仅使用标准遗传密码与 ATG/GTG/TTG 起始策略，不包含可变起始、内含子或基因模型预测。
- 中心星 MSA 是演示级多序列比对，没有迭代优化；项目没有单独的 MSA 页面，只在系统发育模块中用于补齐不等长序列。
- 密码子统计采用合并计数，没有物种间显著性检验或 ENC 置信区间。
- 系统发育仅实现 NJ、UPGMA 与两种距离模型；Bootstrap 使用固定种子和位点重采样，NJ 树只显示 ≥50% 的支持率。
- NJ / UPGMA 产生负的估计枝长时，绘图与 Newick 输出会截为 0；在非加性距离数据上枝长会与原始估计有差异。
- RF 距离只比较共享叶集合上的拓扑；共享叶少于 4 个时无法区分。
- 序列浏览器未做虚拟化，超过 7200 bp 时仅显示前 120 行；完整保存与导出不受影响。
- 导入数据不持久化，刷新即丢失。工具面向本地教学与小型分析，不替代 HMMER、BLAST、IQ-TREE、MrBayes 等专业流程。
- **所有内置序列均为模拟数据，任何结果都不应解释为真实物种的生物学结论。**

## 第三方组件与许可

SeqStudio 的代码以 **MIT License** 发布，版权人 Chen Caizhen；见 [`LICENSE`](LICENSE)。

- **Three.js r149**：© 2010–2023 three.js authors，MIT。随仓库提供 `vendor/three.min.js` 与 `vendor/THREE-LICENSE.txt`。仅用于首屏装饰性 WebGL 场景；无法加载 WebGL 时自动回退到本地静态海报。
- **Inter Variable（Latin 子集，woff2）**：© 2016 The Inter Project Authors，SIL Open Font License 1.1；见 `assets/fonts/Inter-LICENSE.txt`。字体文件本地加载，无第三方字体服务请求。
- 其余 CSS、Canvas 2D 图表、SVG 进化树、模拟数据与测试代码均为本项目原创。
