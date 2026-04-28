# Codememo

Codememo 是一个基于 FSRS 的桌面编程记忆系统，用来把刷题代码、算法模板和关键表达式整理成可复习的代码补全卡片，并自动安排后续复习节奏。

## 功能概览

- 分步导入题目、代码材料和来源信息，支持洛谷、LeetCode 与自定义录入
- 基于 Tree-sitter 自动分析代码，生成可继续人工修订的补全草稿
- 用代码补全卡片组织复习任务，保留提示、解析和答案揭示流程
- 使用 FSRS 调度 `Again / Hard / Good / Easy` 评分后的复习间隔
- 提供学习总览、热力图、到期量和参数设置等数据面板

## 界面预览

| 导入工作流 | 浏览与制卡 |
| --- | --- |
| ![导入工作流](docs/images/import-workflow.png) | ![浏览与制卡](docs/images/browse-editor.png) |
| 复习总览 | 统计总览 |
| ![复习总览](docs/images/review-dashboard.png) | ![统计总览](docs/images/stats-overview.png) |

## 系统结构

![系统总体架构](docs/images/architecture-overview.png)

## 核心流程

1. 在导入工作区选择项目、题目来源和代码材料。
2. 由后端分析服务生成补全草稿，并在浏览区继续编辑。
3. 将保存后的卡片交给 FSRS 调度，生成今日待复习队列。
4. 在复习页完成代码补全作答，并根据回忆难度更新卡片状态。
5. 在统计页查看学习概览、热力图和未来负载。

## 技术栈

- 前端：React 19、TypeScript、Vite、Base UI、CodeMirror
- 桌面容器：Tauri 2
- 后端：Rust、rusqlite、reqwest、scraper
- 调度算法：FSRS 5
- 代码分析：Tree-sitter C++ / Python
- 本地存储：SQLite

## 项目结构

```text
.
├── src/              # React 前端页面与组件
├── src-tauri/        # Tauri 与 Rust 后端
├── public/           # 前端静态资源
├── docs/images/      # README 展示图片
├── HELP.md           # 使用手册
└── README.md
```

## 本地运行

### 依赖环境

- Node.js 20+
- `pnpm`
- Rust stable toolchain
- Tauri 2 所需系统依赖

### 开发模式

```bash
pnpm install
pnpm tauri dev
```

### 构建应用

```bash
pnpm tauri build
```

首次运行后，应用会在本地应用数据目录下创建 `codememo.sqlite3` 数据库与设置文件。

## 文档

- 使用手册：[`HELP.md`](./HELP.md)
