# 小考容易混的选项 + AI 检查变快 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 小考选择题的错误选项改成容易混的（她说 layover 应该配「过夜」「躺着」这种，不是「登机牌」）；对话按 Send 后的检查不要等 10 秒以上。

**Architecture:** 每个词在 `unit1.ts` 手写 `traps`（3 个容易混的中文、3 个容易混的英文），`choice()` 有 traps 就用、没有照旧从同单元抽。Gemini 检查加 `thinkingConfig.thinkingLevel: 'LOW'`（被拒就不带再问一次）；`generate()` 记住这次打开 App 里回过 503 的模型，5 分钟内排到最后。

**Tech Stack:** TypeScript、React、Vitest（跟现在一样）

**Spec:** 她同意的设计（2026-12-03 对话）；写进 `docs/2026-12-02-linguaflow-design.md` 6.7「4-1 实际做法」。

## Global Constraints

- 错误选项要「像」但**不能也算对**：不放同义词，也不放这个英文本来就有的其他意思（check 不放「检查」、server 不放「服务器」、transfer 不放「转账」）。
- 全部自己写，美式英文；中文简体。
- 只用免费服务；不加新套件。
- Google 文件（2026-12）：`thinkingLevel` 的值用 SDK 的写法 `'LOW'`；所有 3.x Flash、Flash-Lite 都支援 low。

## Review Focus

- 以后的单元有词没写 traps：选择题照旧从同单元抽，不会坏 → Task 1 测试。
- 接着做时存的是旧版选项：`validResume` 照常接受（选项内容不检查）→ 不用改。
- 某个模型不认 `thinkingLevel`（回 400）：不能因此每题都掉到语法检查 → Task 2 测试。
- 所有模型都回过 503：还是要照顺序全部试，不能一个都不试 → Task 2 测试。
- 钥匙不对（400 + api key）：不要重问一次，直接照旧报「钥匙好像不对」→ Task 2 测试。

---

### Task 1: 容易混的选项

**Files:**
- Modify: `src/lib/levels.ts`（`LevelWord` 加 `traps?: { zh: string[]; en: string[] }`）
- Modify: `src/lib/unit1.ts`（30 个词都加 traps）
- Modify: `src/lib/speak.ts`（`choice()`）
- Test: `src/lib/levels.test.ts`、`src/lib/speak.test.ts`

**Interfaces:**
- Produces：`LevelWord.traps?: { zh: string[]; en: string[] }`；`en-zh` 用 `traps.zh`、`zh-en` 用 `traps.en`。

- [ ] **Step 1: 失败的测试**
  - levels.test `'每个新词都有 3 个容易混的中文、3 个英文：不重复、不等于答案、中文栏有中文、英文栏没有'`。
  - speak.test `'选择题用这个词的 traps：选项 = 答案 + 3 个 traps'`（Unit 1 第 1 关每个选择题：`new Set(options)` 等于 `{答案, ...traps[对应语言]}`）；`'没有 traps 的词照旧从同单元抽 3 个'`（拿一个去掉 traps 的假关卡）。
- [ ] **Step 2:** `npx vitest run src/lib/levels.test.ts src/lib/speak.test.ts` → FAIL
- [ ] **Step 3:** 加型别、30 个词的 traps、`choice()`：有 3 个以上 traps 就 `shuffle([答案, ...traps.slice(0,3)])`，不然照旧。
- [ ] **Step 4:** 同上指令 → PASS；`npm test` 全过
- [ ] **Step 5:** commit `feat: 小考的错误选项改成容易混的`

### Task 2: AI 检查变快

**Files:**
- Modify: `src/lib/gemini.ts`（`generate()` 记住忙的模型；`export function forgetBusy()` 给测试清掉）
- Modify: `src/lib/check.ts`（`checkBody` 加 thinkingConfig；`aiCheck` 400 时不带 thinkingConfig 重问一次）
- Modify: `src/pages/Talk.tsx`（AI 模式一进来先 `modelsFor(key)`，不等到按 Send 才问有哪些模型）
- Test: `src/lib/gemini.test.ts`、`src/lib/check.test.ts`

- [ ] **Step 1: 失败的测试**
  - gemini.test `'回过 503 的模型 5 分钟内排到最后'`：第一次 `a` 503、`b` 200；第二次 called 是 `['b']`；`vi.setSystemTime` 过 5 分钟后又从 `a` 开始。`'都回过 503 也照顺序全部试'`。各测试 `beforeEach(forgetBusy)`。
  - check.test `'检查叫它少想（thinkingLevel LOW）'`：`checkBody(...).generationConfig.thinkingConfig` 等于 `{ thinkingLevel: 'LOW' }`。`'模型不认 thinkingLevel（400）：不带它再问一次'`：fetch 看到 body 有 thinkingConfig 就回 400，没有就回正常结果 → `aiCheck` 拿到结果。`'钥匙不对的 400 不重问'`：回 400 `API key not valid` → 只问一次、丢 GeminiError。
- [ ] **Step 2:** `npx vitest run src/lib/gemini.test.ts src/lib/check.test.ts` → FAIL
- [ ] **Step 3:** 实作（`BUSY_FOR = 5 * 60_000`；503 才记，404 / 500 不记）
- [ ] **Step 4:** 同上 → PASS；`npm test`、`npm run build` 全过
- [ ] **Step 5:** commit `perf: AI 检查变快（少想、太忙的模型先跳过）`

### Task 3: 文件、上线

- [ ] DEVELOPMENT.md（已完成加两行；已知问题：iPhone 麦克风同意会一直问；检查速度要她在手机上看）、设计文件 6.7「4-1 实际做法」加两条。
- [ ] `.preview` 截一张小考选择题（320 宽）确认选项长的时候排得下。
- [ ] commit、push（**只能用 anghuiting**）、看部署成功、确认线上 JS 有新的内容。
