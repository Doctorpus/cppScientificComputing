---
name: cpp-scientific-computing-website
overview: "Build a zero-dependency static website (pure HTML/CSS/JS, offline-capable) for self-learning scientific computing in C++ with emphasis on Quantitative Finance and AI: 7 stages / 14 project-based units covering numerical foundations → linear algebra → interpolation/integration → ODE & stochastic simulation → signals & ML → PDE pricing → parallel HPC capstone, each unit with problem statement, theory (MIT/Stanford/CMU references), full CMake C++20 reference project with tests, and interactive Canvas visualizations (finance payoffs, PCA projections, neural net training curves, option pricing heatmaps)."
design:
  architecture:
    framework: html
  styleKeywords:
    - Dark Academic Tech
    - Glassmorphism
    - Blueprint Grid
    - Gradient Accents
    - Micro-animations
  fontSystem:
    fontFamily: Roboto
    heading:
      size: 40px
      weight: 700
    subheading:
      size: 24px
      weight: 600
    body:
      size: 16px
      weight: 400
  colorSystem:
    primary:
      - "#22D3EE"
      - "#8B5CF6"
      - "#F59E0B"
    background:
      - "#0B1020"
      - "#111827"
      - "#1E293B"
    text:
      - "#F1F5F9"
      - "#94A3B8"
    functional:
      - "#34D399"
      - "#F87171"
      - "#0E7490"
todos:
  - id: site-shell
    content: 搭建站点外壳：index.html、style.css（深色主题、玻璃拟态）、app.js 哈希路由与 localStorage 进度、registry.js 14 单元注册表
    status: completed
  - id: viz-lib
    content: 实现 miniplot.js Canvas 绘图库（折线/散点/热力图/动画/滑杆）与 highlight.js 代码高亮复制组件
    status: completed
    dependencies:
      - site-shell
  - id: stage1-units
    content: 完成 Stage 1：单元01 浮点误差（P&L 案例）、单元02 求根与隐含波动率——英文内容、交互可视化、cpp/01、cpp/02 CMake 工程
    status: completed
    dependencies:
      - viz-lib
  - id: stage2-units
    content: 完成 Stage 2：单元03 稠密线性求解器（缓存分块 GEMM）、单元04 特征值/SVD/PCA 市场数据降维，及 C++ 工程
    status: completed
    dependencies:
      - stage1-units
  - id: stage3-units
    content: 完成 Stage 3：单元05 插值与收益率曲线（Runge 演示）、单元06 积分与蒙特卡洛期权定价，及 C++ 工程
    status: completed
    dependencies:
      - stage2-units
  - id: stage4-units
    content: 完成 Stage 4：单元07 ODE 初值问题（摆锤动画）、单元08 随机模拟与期权定价（GBM/二叉树/方差缩减），及 C++ 工程
    status: completed
    dependencies:
      - stage3-units
  - id: stage5-units
    content: 完成 Stage 5：单元09 FFT 频谱分析（时序去噪）、单元10 ML 优化（梯度下降/回归）、单元11 纯 C++ 神经网络（训练曲线动画），及 C++ 工程
    status: completed
    dependencies:
      - stage4-units
  - id: stage6-units
    content: 完成 Stage 6：单元12 PDE 有限差分与 Black-Scholes 定价引擎、单元13 OpenMP/SIMD 并行计算、单元14 HPC 毕业项目（CG/并行蒙特卡洛+基准），及 C++ 工程
    status: completed
    dependencies:
      - stage5-units
  - id: finalize-verify
    content: 编写 README、全站搜索与课程地图收尾；用 [skill:playwright-cli] 自动化验证 14 个单元导航、可视化渲染与控制台无错误
    status: completed
    dependencies:
      - stage6-units
---

# C++ Scientific Computing Self-Learning Website（金融 + AI 重点）

## 产品概述

纯静态、零框架依赖的「C++ 科学计算自学」网站（英文内容），问题驱动、项目式贯穿 **7 阶段 / 14 递进项目**，主题丰富实用，重点锚定**金融（Quant Finance）与 AI/机器学习**。双击 index.html 即可离线运行，加载极快、可靠。每单元结构：Problem → Theory（MIT/Stanford/CMU 引用）→ Implementation（CMake C++20 工程）→ Visualization（Canvas 交互）→ Exercises（含折叠解答）→ References。

## 课程体系（7 阶段 / 14 项目）

- **Stage 1 Numerical Foundations**：① 浮点算术与误差分析（Kahan 求和；金融钩子：P&L 累加误差）；② 求根与非线性方程（二分/牛顿/割线；金融钩子：Newton 求隐含波动率）
- **Stage 2 Linear Algebra Core**：③ 稠密线性求解器（LU/主元/条件数、缓存分块 GEMM）；④ 特征值、SVD 与 PCA（幂迭代、QR；AI 钩子：市场数据降维）
- **Stage 3 Data & Simulation**：⑤ 插值与样条（Runge 现象；金融钩子：收益率曲线期限结构）；⑥ 数值积分与蒙特卡洛（自适应求积；金融钩子：欧式/亚式期权定价）
- **Stage 4 Dynamics & Stochastic**：⑦ ODE 初值问题（Euler/RK4/刚性/隐式；摆锤动画）；⑧ 随机模拟与期权定价（**Mersenne Twister + Box–Muller PRNG**、GBM、Euler–Maruyama、二叉树、方差缩减：对偶/控制变量）
- **Stage 5 Signals & Machine Learning**：⑨ FFT 与频谱分析（Cooley–Tukey；时序去噪）；⑩ 面向 ML 的优化（梯度下降、线性/逻辑回归、正则化）；⑪ 纯 C++ 神经网络（前向/反向传播、softmax、训练曲线动画）
- **Stage 6 PDE & HPC Capstone**：⑫ PDE 有限差分（热/波/Poisson；金融钩子：Crank–Nicolson Black-Scholes 定价引擎）；⑬ 并行计算（OpenMP/SIMD/缓存；并行化 MC 定价引擎）；⑭ HPC 毕业项目（稀疏 CG/Jacobi/Gauss–Seidel + 并行蒙特卡洛引擎 + 基准报告）

## 架构与技术选型

- 零依赖纯静态：HTML + CSS + 原生 JS（classic script，file:// 兼容）
- 单页外壳 + 哈希路由 `#/unit/<id>`；单元内容按需 `<script>` 注入
- 自研 Canvas 库 miniplot.js（line/scatter/heatmap/animate/滑杆）；requestAnimationFrame + IntersectionObserver 懒启动，离画布暂停、路由离开时清理回调
- 数学公式：HTML/CSS + Unicode（不引 KaTeX/MathJax）
- 代码展示：`<pre><code>` + 轻量正则高亮 + 复制按钮

**架构决策记录（偏离通用规范的明确理由）**：

1. 不使用 Tailwind CDN——CDN 依赖破坏离线可靠性，改用 CSS 设计令牌（:root 变量：#22D3EE/#8B5CF6/#F59E0B 主色，#0B1020/#111827/#1E293B 背景，Roboto 字体，标题 40px/700、正文 16px/400）
2. 采用 SPA 而非纯静态多页面——学习型网站需要统一外壳、进度跟踪与按需加载；且 classic script 注入保证 file:// 可用
3. 不用 ES modules——避免 file:// 下 CORS 限制

## 目录结构

```
cppScientificComputing/
├── index.html / README.md
├── assets/css/style.css
├── assets/js/
│   ├── app.js（路由/加载/进度/搜索/错误兜底）
│   ├── registry.js（14 单元元数据 + 搜索关键词索引）
│   ├── highlight.js / miniplot.js
│   └── units/unit01 … unit14
└── cpp/01-float-error … 14-hpc-capstone（各含 CMakeLists.txt + src/ + tests/）
```

## 关键契约

- 单元模块：`window.__SCU_UNITS["<id>"] = { meta, render(container, helpers) }`；helpers 提供 miniplot、el() DOM 工具、codeBlock() 代码块组件
- **单元骨架模板（14 单元强制统一）**：每单元固定六节 Problem/Theory/Implementation/Visualization/Exercises/References；Exercises ≥ 3 题，配 `<details>` 折叠提示与解答
- **代码唯一事实源**：`/cpp/` 目录为准；单元页 codeBlock() 嵌入相同源码字符串副本（可复制），README 记录同步规则
- 进度 API：`SCU.progress`（localStorage）；搜索：registry 关键词即时过滤（标题/摘要/finance/ai 标签/关键词），无运行时全文索引
- 路由：未知 hash 回落首页；单元脚本加载失败显示友好错误卡片

## 性能与可靠性

- 首屏 < 100KB；单元按需加载；动画 IntersectionObserver 懒启动 + 页面不可见暂停
- 14 个 CMake 工程同构可编译可 ctest；执行阶段先探测本机工具链（cmake/g++/cl），可用则全量编译验证，不可用则记录构建要求于 README
- 响应式（移动端抽屉导航）+ 无障碍（aria 标签、键盘焦点样式）

## 设计风格

深色学术科技风（Dark Academic Tech + Glassmorphism + Blueprint Grid + 渐变点缀 + 微动效）。首页全屏 Hero（大标题、渐变强调词、进度环、7 张玻璃拟态阶段卡片带 finance/AI 标签）；单元页三段式：左侧大纲导航、中 760px 阅读列、右侧应用引用卡；代码块终端风格带文件名标签；可视化舞台带网格背景与滑杆控件。

## 执行收尾

- README（使用说明、工具链要求、代码同步规则）
- Playwright 自动化验证：14 单元导航、可视化渲染、控制台无错误、截图确认设计风格