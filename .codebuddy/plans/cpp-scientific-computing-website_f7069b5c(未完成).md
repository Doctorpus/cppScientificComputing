---
name: cpp-scientific-computing-website
overview: "Build a complete zero-dependency static website (pure HTML/CSS/JS) for self-learning scientific computing in C++: 6 stages, 12 project-based units (floating point → linear solvers → interpolation/quadrature → ODE → FFT/PDE → parallel/HPC), each unit containing a problem statement, theory with MIT/Stanford/CMU references, full CMake reference projects, tests, and interactive JS visualizations. Beautiful modern UI, fast (single-page app with hash routing, offline-capable), reliable."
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
    content: 搭建站点外壳：index.html、style.css（深色主题、玻璃拟态）、app.js 哈希路由与 localStorage 进度、registry.js 单元注册表
    status: pending
  - id: viz-lib
    content: 实现 miniplot.js Canvas 绘图库（折线/散点/热力图/动画/滑杆控制）与 highlight.js 代码高亮复制组件
    status: pending
    dependencies:
      - site-shell
  - id: stage1-units
    content: 完成 Stage 1：单元01 浮点误差、单元02 求根——英文内容、交互可视化、cpp/01、cpp/02 CMake 工程
    status: pending
    dependencies:
      - viz-lib
  - id: stage2-units
    content: 完成 Stage 2：单元03 稠密线性求解器（含缓存分块）、单元04 特征值与 SVD/PCA，及对应 C++ 工程
    status: pending
    dependencies:
      - stage1-units
  - id: stage3-units
    content: 完成 Stage 3：单元05 插值与样条（Runge 现象演示）、单元06 数值积分（自适应求积可视化），及 C++ 工程
    status: pending
    dependencies:
      - stage2-units
  - id: stage4-units
    content: 完成 Stage 4：单元07 ODE 初值问题（轨道/摆锤动画）、单元08 辛方法与边值问题，及 C++ 工程
    status: pending
    dependencies:
      - stage3-units
  - id: stage5-units
    content: 完成 Stage 5：单元09 FFT（频谱动画）、单元10 PDE 有限差分（热/波/Poisson 热力图动画），及 C++ 工程
    status: pending
    dependencies:
      - stage4-units
  - id: stage6-units
    content: 完成 Stage 6：单元11 并行计算（OpenMP/SIMD 矩阵乘调优）、单元12 HPC 毕业项目（CG/稀疏迭代求解器与基准测试），及 C++ 工程
    status: pending
    dependencies:
      - stage5-units
  - id: finalize-verify
    content: 编写 README、全站搜索与课程地图收尾；用 [skill:playwright-cli] 自动化验证 12 个单元导航、可视化渲染与控制台无错误
    status: pending
    dependencies:
      - stage6-units
---

## 产品概述

一个纯静态、零框架依赖的「C++ 科学计算自学」网站（英文内容），以问题驱动（problem-based）、项目式（project-based）贯穿从入门到进阶的 6 个阶段、12 个递进项目。网站可直接离线打开（file:// 双击 index.html 即可运行），加载极快、可靠，面向学习者提供：问题陈述 → 理论精讲（含 MIT/Stanford/CMU 顶尖课程引用）→ 工程化 C++ 参考实现（CMake，可复制/浏览）→ 浏览器内交互式算法可视化 → 练习与自测。

## 课程体系（6 阶段 / 12 项目）

- **Stage 1 基础**：① 浮点算术与误差分析（舍入、灾难性抵消、Kahan 求和）；② 求根与非线性方程（二分、牛顿、不动点迭代、收敛阶）
- **Stage 2 线性代数**：③ 稠密线性求解器（LU/Cholesky、主元消去、条件数、缓存分块矩阵乘）；④ 特征值与 SVD（幂迭代、QR 算法、PCA 应用）
- **Stage 3 插值与积分**：⑤ 插值与样条（Lagrange、Chebyshev、三次样条、Runge 现象）；⑥ 数值积分（梯形、Simpson、Romberg、自适应 Gauss 求积、蒙特卡洛）
- **Stage 4 常微分方程**：⑦ ODE 初值问题（Euler、RK4、刚性、隐式方法——轨道/摆锤项目）；⑧ 辛方法与边值问题（打靶法、有限差分 BVP）
- **Stage 5 FFT 与 PDE**：⑨ 快速傅里叶变换（DFT、Cooley-Tukey、谱分析与卷积）；⑩ PDE 有限差分（热传导/波动/Poisson 方程、CFL 稳定性）
- **Stage 6 并行与 HPC**：⑪ 并行计算（OpenMP、SIMD、缓存优化、矩阵乘调优竞赛）；⑫ HPC 毕业项目（稀疏迭代求解器 CG/Jacobi/Gauss-Seidel、基准测试、性能报告）

## 核心功能

- 单页应用外壳：首页课程地图（进度环、阶段卡片）、哈希路由、上一课/下一课导航
- 每个单元页固定结构：Problem → Theory → Implementation → Visualization → Exercises → References
- 12 个完整 CMake C++ 参考工程（C++20，可移植 GCC/Clang/MSVC，内置断言测试，零第三方依赖）
- 每单元一个 Canvas 交互可视化（数值动画、图表、热力图）
- localStorage 学习进度跟踪（单元完成勾选、总进度百分比）
- 全站搜索、代码一键复制、深色主题

## 参考资料

MIT 18.330 / 18.335J / 18.336、Stanford CME 206、CMU 15-418、Trefethen & Bau、Numerical Recipes，以及 Eigen/Kokkos/OpenBLAS 等工业界库文档，均以引用卡片形式出现在对应单元。

## 技术选型

- **零依赖纯静态**：HTML + CSS + 原生 JS（classic script，非 ES module——确保 file:// 离线打开无 CORS 问题）
- **渲染策略**：单页外壳 + 哈希路由（`#/unit/01-float-error`）；单元内容按需动态注入 `<script>`（classic 模式）加载，首屏只加载外壳，保证快与可靠
- **可视化**：自研轻量 Canvas 绘图库（折线/散点/热力图/动画，约 300 行），每单元一个演示模块
- **数学公式**：HTML/CSS + Unicode 数学符号渲染（不引入 KaTeX/MathJax，保证离线可靠；分数、上下标用 CSS class 实现）
- **代码展示**：`<pre><code>` + 轻量正则高亮器 + 复制按钮；C++ 源码同步存放在 `/cpp/` 目录下供直接浏览与复制

## 系统架构

```mermaid
graph TD
    A[index.html 外壳] --> B[app.js 路由/导航/进度]
    B --> C[units-registry.js 单元注册表]
    B --> D[按需注入单元内容 JS]
    D --> E[miniplot.js 可视化库]
    D --> F[unitNN-xxx.js 内容+演示]
    G[/cpp/ CMake 工程] -->|源码嵌入展示| F
```

## 目录结构

```
cppScientificComputing/
├── index.html                  # 单页外壳：导航、路由容器、进度环
├── README.md                   # 使用说明、本地预览、课程总览
├── assets/
│   ├── css/style.css           # 全站样式（主题变量、布局、组件）
│   └── js/
│       ├── app.js              # 路由、动态脚本加载、搜索、进度管理
│       ├── registry.js         # 12 单元注册表（元数据：标题/阶段/简介）
│       ├── highlight.js        # 轻量 C++ 正则高亮 + 复制按钮
│       ├── miniplot.js         # Canvas 绘图库（line/scatter/heatmap/animate）
│       └── units/
│           ├── unit01-float-error.js … unit12-hpc-capstone.js  # 12 个单元内容模块
└── cpp/
    ├── 01-float-error/         # CMakeLists.txt + src/ + tests/（每个单元同构）
    ├── … 02-root-finding/ … 12-hpc-capstone/
```

## 关键接口

- 单元模块统一契约：`window.__SCU_UNITS["unit01-float-error"] = { meta, render(container, helpers) }`，其中 helpers 提供 miniplot 与 DOM 工具
- 进度 API：`SCU.progress.get()/set(id, done)`，localStorage 持久化
- 路由：`#/home`、`#/unit/<id>`，支持前进/后退与锚点

## 性能与可靠性

- 首屏仅 index.html + app.js + registry.js + style.css（< 100KB），单元按需加载；无网络请求、无构建步骤、无框架运行时
- 可视化动画使用 requestAnimationFrame + IntersectionObserver 懒启动；离画布即暂停
- C++ 工程严格同构（每单元 CMakeLists + src + tests），示例代码在计划执行中保持可编译、可 ctest

## 设计风格

深色学术科技风（Dark Scientific / Cyber Academic）。深海军蓝背景配蓝图网格纹理与微弱光晕，主视觉为青色（#22D3EE）到紫色（#8B5CF6）的渐变点缀，营造「高性能计算」氛围。首页为全屏 Hero：大标题 + 渐变强调词 + 阶段进度环 + 6 张阶段卡片（玻璃拟态、hover 上浮发光），每张卡片列出 2 个项目单元与难度星级。单元页采用三段式阅读布局：左侧固定大纲导航（桌面端）、中间最大 760px 阅读列、右侧引用卡片；公式块用卡片式浅色反衬面板；代码块为终端风格深色圆角面板带文件名标签与复制按钮；可视化区域为带网格背景的画布舞台，配有参数滑杆与播放/暂停控制。交互动效：页面切换淡入、卡片 hover 微移、进度环动画填充；移动端折叠为顶部抽屉导航。

## Agent Extensions

### Skill

- **playwright-cli**
- Purpose：在所有单元完成后用浏览器自动化验证站点——打开 index.html、逐单元点击导航、确认可视化渲染无 JS 报错、截图确认视觉效果
- Expected outcome：12 个单元页面全部可导航、无控制台错误、截图证明 UI 符合设计