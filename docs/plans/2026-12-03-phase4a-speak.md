# LinguaFlow 第 4-1 段（Speak：闯关骨架 + Unit 1 旅行）Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Speak 页有 Unit 1 Travel（4 关 + Boss），每关「预习 → 小考（全对才往下）→ 对话 5 题（打字）→ 一定要改对 → 星星」；有 Gemini 钥匙由 AI 检查，没有（或 AI 出错）就用 LanguageTool + 照参考答案打；两星过关、开下一关、Home 打勾；新词进单词库；错误、有疑问的句子、每题的回答都存起来；做到一半离开可以接着做。

**Architecture:** 纯逻辑放四个 lib，都有单元测试：`levels.ts` + `unit1.ts`（关卡内容，写在程序代码里）、`check.ts`（比句子、Gemini 检查、LanguageTool）、`talk.ts`（一题从回答到改对的流程，写成 reducer，画面只照它的 `step` 显示、照它要的去呼叫检查）、`speak.ts`（出小考、星星、解锁、进度、接着做）。资料：`users/{uid}/meta/speak`（每关最好的星星）、`mistakes`、`doubts`、`answers` 三个集合（一笔一份文档，只写不听，备份时才读）；做到一半的进度记在这台设备的 localStorage。

**Tech Stack:** 同前三期。**不加任何新的 dependency。**

**Spec:** `docs/2026-12-02-linguaflow-design.md` 的 6.7（Speak，特别是「4-1：闯关骨架 + Unit 1 旅行」和「4-1 的技术做法」）、第 5 节第 17 条、第 9 节第 4 期。前三期计划（`docs/plans/2026-12-02-phase0-1-words.md`、`2026-12-02-phase2-read.md`、`2026-12-03-phase3-watch.md`）的 Global Constraints 全部照旧。

## Global Constraints

- 前三期的 Global Constraints 全部适用（零预算、仓库公开、只用系统字体、按下去变淡、颜色只用 @theme、介面英文为主 + 中文说明、push 前先问她…）。
- **关卡内容**全部自己写（不抄课本、网站）、美式英文、A2～B1。Unit 1 新词 6 / 7 / 8 / 9 / 0（Boss）= 30；每关对话 5 题、Boss 8 题；每关至少 1 题 `past`、至少 1 题 `if`；每题 2～3 个参考答案。
- **AI 和预设分清楚**：对话画面一定标 `AI 检查` 或 `预设对话，不是 AI`。
- **一定要改对**：有错的句子只有三种方式能过 —— 再检查没错、照着打对正确的句子（AI 改两次还不对时）/ 参考答案（没 AI 时）、按 `我觉得没错`（记进 `doubts`）。
- 比对「照着打」时，大小写、标点、缩写（I'm / I am）、弯引号（iPhone 打的 `’`）都不管。
- 她的回答只放在 request body（Gemini 照旧 header 放钥匙；LanguageTool 用 POST 表单），**不放网址**，也不印到 console。
- **星星** = 小考 + 对话里第一次就答对的题数 ÷ 总题数：全对 ★★★、≥ 70% ★★、其他 ★。两星以上才算过关；同一关保留最好的。
- 资料：`users/{uid}/meta/speak` = `{ levels: { [levelId]: { best, plays, passedAt? } } }`；`users/{uid}/mistakes/{auto}`、`doubts/{auto}`、`answers/{auto}`；每天的纪录 `DayLog` 多一个 `levels`（今天过了几关）。

## Review Focus

1. **Gemini 回奇怪的东西**（缺栏位、类别不认得、`natural` 跟正确句子一样、被挡下、回的不是 JSON）→ 不当机：缺的补、怪的丢，真的看不懂就当成 AI 出错，这一关改用没有 AI 的方式 → Task 2 的 `parseVerdict`、`aiCheck` 测试。
2. **LanguageTool 抓到她改不了的**（没打撇号的 dont / Im、小写 i、人名地名当拼字错）→ 前两种不算；第三种改三次还在报错就直接到参考答案，不会卡住 → Task 2 的 `ltFixes`、Task 3 的「改三次」测试。
3. **iPhone 把 App 关掉、回来接着做**；或是存的进度是旧版内容（关卡改过）→ 能接的接上，接不上就丢掉从头开始，不会白屏 → Task 4 的 `validResume` 测试 + Task 7 手动测。
4. **打到一半没网** → Gemini 失败 → 改用 LanguageTool → 也连不上 → 只做参考答案，这关照样打得完，进度连网后同步 → Task 3 的 `ai-failed` → `lt-down` 测试。
5. **照着打的比对**：iPhone 自动换成弯引号、句尾多空白、I'm / I am、can't / cannot → 算一样；He go / He goes → 不一样 → Task 2 的 `sameSentence` 测试。

---

### Task 1: 关卡内容（Unit 1 Travel）和格式测试

**Files:**
- Create: `src/lib/levels.ts`、`src/lib/unit1.ts`、`src/lib/levels.test.ts`

**Interfaces:**
- Produces（`levels.ts` 只 import `./unit1`；`unit1.ts` 只 import 型别）：
  ```ts
  export type Pattern = 'past' | 'if' | 'any'
  export type LevelWord = { text: string; zh: string; examples: { en: string; zh: string }[] }   // 例句 1～2 句
  export type Question = { en: string; zh: string; pattern: Pattern; answers: string[] }        // 参考答案 2～3 个
  export type Level = { id: string; unit: number; n: number; boss?: true; title: string; zh: string; scene: string; words: LevelWord[]; questions: Question[] }
  export type Unit = { n: number; title: string; zh: string; levels: Level[] }
  export const UNITS: Unit[]          // 4 个；Unit 2～4 的 levels 是 []
  export const LEVELS: Level[]        // UNITS 摊平，照顺序
  export const levelById: (id: string) => Level | undefined
  ```
- 规则：id `u1-1`～`u1-4`、Boss `u1-boss`（`n: 5, boss: true`）。Unit 2～4：`City Life 城市生活`、`Social Life 社交`、`Living Abroad 海外生活`。`scene` 是一行中文情境（预习页顶上用）。
- **新词**（中文用简体；括号是这关用的意思）：
  - 1 At the Airport 机场：boarding pass（登机牌）、aisle seat（靠过道的座位）、carry-on（随身行李）、layover（中途转机停留）、delayed（延误的）、baggage claim（行李提取处）
  - 2 At the Hotel 酒店：front desk（前台）、reservation（预订）、check out（退房）、complimentary（免费赠送的）、wake-up call（叫醒服务）、air conditioning（空调）、out of order（坏了、故障）
  - 3 Eating Out 外出吃饭：appetizer（开胃菜）、side dish（配菜）、allergic（过敏的）、server（服务员）、check（账单）、tip（小费）、to go（打包带走）、refill（续杯）
  - 4 Getting Around 交通：directions（路线指引）、intersection（十字路口）、block（街区）、crosswalk（人行横道）、downtown（市中心）、pick up（开车接人）、subway（地铁）、transfer（换乘）、fare（车费）
- **对话题目**（英文照这样写；中文翻译、参考答案自己写，参考答案要用到这关的词、说起来自然）：
  - 1：`Hi there! Where are you flying to today?`（any）／`Would you like a window seat or an aisle seat? Why?`（any）／`Do you have any bags to check, or just a carry-on?`（any）／`Have you ever missed a flight or had a really long layover? What happened?`（past）／`If your flight were delayed for five hours, what would you do?`（if）
  - 2：`Welcome! Do you have a reservation with us?`（any）／`Is there anything else you need for your room?`（any）／`Tell me about the best or worst hotel you have ever stayed in. What happened?`（past）／`If the air conditioning in your room were out of order, what would you say to the front desk?`（if）／`What time are you planning to check out tomorrow?`（any）
  - 3：`Are you ready to order, or would you like to start with an appetizer?`（any）／`Do you have any food allergies I should know about?`（any）／`What did you eat the last time you went out for dinner?`（past）／`If the server brought you the wrong dish, what would you do?`（if）／`In the US, people usually tip 15 to 20 percent. What do you think about that?`（any）
  - 4：`Excuse me, you look a little lost. Where are you trying to go?`（any）／`How do you usually get around when you travel: subway, bus, or taxi?`（any）／`Have you ever gotten lost in a new city? How did you find your way?`（past）／`If you missed the last subway train at night, how would you get back to your hotel?`（if）／`Would you buy a single fare or a day pass? Why?`（any）
  - Boss Lost Luggage 行李不见了（行李服务处的人问她；整关讲已经发生的事）：`Hi, what seems to be the problem?`（past）／`Which flight did you arrive on, and where did you fly from?`（past）／`Did you have a layover? Where did you change planes?`（past）／`What color was your bag, and how big was it?`（past）／`When did you last see your bag?`（past）／`What did you pack in it? Was there anything valuable?`（past）／`Had you put a name tag on your bag before you checked it?`（past，过去完成式）／`If you had known this would happen, what would you have done differently?`（if，过去的假设）
- [ ] **Step 1: 写格式测试** `levels.test.ts`：
  - `UNITS.map(u => u.n)` = `[1,2,3,4]`；Unit 2～4 `levels` 是空的、有 `title` 和 `zh`。
  - Unit 1 的新词数 = `[6,7,8,9,0]`、加起来 30；id 不重复；`levelById('u1-boss')!.boss === true`。
  - 30 个词的 `text` 不重复、`zh` 不重复（选择题的选项不能一样）。
  - 每个词：例句 1～2 句、`en` 和 `zh` 都不是空的；`blankOut(examples[0].en, [text])` 不是 `null`（第一句一定含这个词本身，挖空题要用）。
  - 每关题数：一般 5、Boss 8；每题 `answers` 2～3 个，每个参考答案至少 3 个英文字（测试里用 `/[a-z]+/gi` 数）；每关至少一题 `past`、一题 `if`；Boss 至少 6 题 `past`。
  - 英文栏位（`text`、例句 `en`、题目 `en`、参考答案）没有中文字（`/[㐀-鿿]/`）；中文栏位有中文字。
- [ ] **Step 2:** `npx vitest run src/lib/levels.test.ts` → FAIL（档案还没有）。
- [ ] **Step 3:** 写 `levels.ts`、`unit1.ts`（每个词 1～2 句例句，旅行情境、美式说法）。
- [ ] **Step 4:** PASS。再在 scratchpad 写一次性脚本，把所有例句和参考答案送 LanguageTool（`https://api.languagetool.org/v2/check`，POST，每秒最多一次）检查，报错的（GRAMMAR、TYPOS、CONFUSED_WORDS）改掉或确认是误报。脚本不进仓库。
- [ ] **Step 5:** commit：`feat: Speak Unit 1 旅行的关卡内容`。

### Task 2: 检查回答（比句子、Gemini、LanguageTool）

**Files:**
- Create: `src/lib/check.ts`、`src/lib/check.test.ts`

**Interfaces:**
- Consumes：`generate`、`rankModels`、`modelsFor`、`GeminiError`（`./gemini`）、`normalize`（`./dict`）、`Question`、`Pattern`（`./levels`，只 import 型别）。
- Produces：
  ```ts
  export type Category = 'tense' | 'preposition' | 'word' | 'structure' | 'natural' | 'other'
  export const CATEGORY_ZH: Record<Category, string>   // 时态 / 介系词 / 用词 / 句子结构 / 地道表达 / 其他
  export type Fix = { wrong: string; right: string; why: string; cat: Category }
  export type Found = Fix & { original: string; corrected?: string }   // original：在哪一句被抓到；corrected：AI 当时给的正确句子
  export type Verdict = { answered: boolean; how: string; errors: Fix[]; corrected: string; natural?: string }
  export function sameSentence(typed: string, target: string): boolean
  export function enoughWords(text: string): boolean
  export function checkBody(q: Question, answer: string): object
  export function parseVerdict(text: string, answer: string): Verdict | null
  export async function aiCheck(key: string, q: Question, answer: string): Promise<Verdict>
  export function aiDownNote(e: unknown): string
  export class LtError extends Error { constructor(public kind: 'busy' | 'down') }
  export function ltFixes(text: string, matches: unknown[]): Fix[]
  export async function ltCheck(text: string): Promise<Fix[]>
  export function askAiText(q: Question, answer: string): string
  ```
- 规则：
  - `sameSentence`：两边都 `normalize`（弯引号已经会换成 `'`）→ 去掉 `.,!?;:"` 等标点 → 空白合并 → 把完整写法换成缩写再比：`i am`→`i'm`；`you/we/they are`→`'re`；`(i|you|he|she|it|we|they|that|there|what|who|where|here) (is|has)`→`'s`；`(i|you|we|they) have`→`'ve`；`(人称代名词) will`→`'ll`；`(人称代名词) (would|had)`→`'d`；`will not`→`won't`、`can not` / `cannot`→`can't`；`(do|does|did|is|are|was|were|have|has|had|would|should|could|must|need) not`→`…n't`。之后完全一样才算。
  - `enoughWords`：没有中文字，而且 `/[a-z]+/gi` 至少 3 个。
  - `checkBody`：`contents` 只有这段提示词（原文照抄，`{…}` 换掉）；`generationConfig: { responseMimeType: 'application/json', responseSchema }`，schema = `OBJECT { answered: BOOLEAN, how: STRING, errors: ARRAY of OBJECT { wrong, right, why: STRING, cat: STRING enum 六种 }, corrected: STRING, natural: STRING }`，全部 required。
    > You are an English speaking coach for a Chinese learner at A2–B1 level who practices spoken American English. In a role-play, a tutor asked her a question. Check her typed answer.
    >
    > Question: {q.en}
    > Target: {past → "She should answer in the past tense." / if → "She should answer with a conditional (if ... would ...)." / any → "Any tense is fine."}
    > Her answer: {answer}
    >
    > Rules:
    > - "answered": false if she did not really answer: only one or two words, off-topic, contains Chinese, or did not use the target. Then "how" is one short sentence in Simplified Chinese telling her how to answer (for example: 试着用过去式说说发生了什么). Otherwise "answered": true and "how": "".
    > - "errors": real mistakes only: grammar (tense, subject-verb agreement, articles, prepositions, word order) and wording that is not English (for example "open the light", "I very like"). Be strict with tenses. Casual spoken English is fine. Ignore capitalization, punctuation and contractions. For each error: "wrong" = the exact words from her answer, "right" = the fix, "why" = one short sentence in Simplified Chinese, "cat" = tense, preposition, word, structure, natural (something a native speaker would not say) or other.
    > - "corrected": her answer with only the errors fixed (the same as her answer if there are none).
    > - "natural": how a native American speaker would naturally say it, or "" if hers is already natural. This is only a suggestion, not an error.
  - `parseVerdict`：JSON 坏掉或不是物件 → `null`；`answered` 不是 `false` 就当 `true`；`how` 不是字串 → `''`；`errors` 不是阵列 → `[]`，每笔 `right` 空的、或 `wrong` 跟 `right` 一样（`sameSentence`）的丢掉，`cat` 不认得 → `'other'`；`corrected` 空的 → `answer`；`natural` 空的、或跟 `corrected` 一样（`sameSentence`）→ 不放。
  - `aiCheck`：`generate(key, rankModels(await modelsFor(key), 'flash'), checkBody(q, answer))`；拿 `candidates[0]`，`finishReason` 不是 `STOP`（或没有）、或 `parseVerdict` 是 `null` → 丢 `GeminiError('AI 检查没有结果', 500)`。
  - `aiDownNote`：回整句 `AI 检查暂时不能用（<原因>），这一关剩下的题改用语法检查和参考答案`；原因：`GeminiError` 429 且讯息有「今天」→ `今天的免费额度用完了`；429 → `请求太多`；0 → `没网`；讯息有「钥匙」→ `钥匙好像不对`；其他 → `Google 那边出了问题`。
  - `ltFixes`：只留 `rule.category.id` 是 `GRAMMAR`、`TYPOS`、`CONFUSED_WORDS`、`COLLOCATIONS` 的；拿掉 `rule.id` 是 `EN_CONTRACTION_SPELLING`、`I_LOWERCASE` 的（撇号、大小写不算）。`wrong = text.slice(offset, offset + length)`、`right = replacements[0]?.value ?? ''`（空的丢掉）、`why = message`、`cat`：GRAMMAR → `other`，其他三种 → `word`。
  - `ltCheck`：`POST https://api.languagetool.org/v2/check`，body `URLSearchParams({ text, language: 'en-US' })`，10 秒没回就放弃；429 → `LtError('busy')`；连不上、逾时、其他不 ok → `LtError('down')`；ok → `ltFixes(text, json.matches ?? [])`。
  - `askAiText`：`我在练英文口语（A2～B1，美式）。外教问：{q.en}\n我的回答：{answer}\n请帮我检查：哪里文法错了、为什么、正确的说法，再给一句更自然的说法。`
- [ ] **Step 1: 写测试**：
  - `sameSentence`：`("i am tired", "I'm tired.")`、`("I don’t know", "I do not know")`、`("  It's  been a long day!", "it has been a long day")`、`("I cannot go", "I can't go")`、`("We won't", "we will not")` → `true`；`("He go there", "He goes there")`、`("I went", "I have went")` → `false`。
  - `enoughWords`：`"No."`、`"Hotel"`、`"I want 去机场 now"` → `false`；`"Yes I do"` → `true`。
  - `checkBody`：提示词含题目、`She should answer in the past tense.`（past 题）、她的回答；`responseMimeType === 'application/json'`；schema 的 required 有五个栏位。
  - `parseVerdict`：完整的 → 原样；`cat: 'grammar'` → `'other'`；`natural` 跟 `corrected` 只差大小写和句点 → 没有 `natural`；`corrected: ''` → 等于 answer；没有 `answered` → `true`；`'oops'` → `null`；`right` 空的那笔丢掉。
  - `aiCheck`（stub fetch，跟 `transcribe.test.ts` 一样先回 models）：回好的 JSON → `Verdict`，第一个被问的是 Flash；`finishReason: 'SAFETY'` → 丢 `GeminiError`、`status === 500`。
  - `aiDownNote`：`new GeminiError('今天的免费额度用完了，明天再试', 429)` → 含 `今天的免费额度用完了`；`new GeminiError('x', 0)` → 含 `没网`；`new Error('x')` → 含 `Google 那边出了问题`。
  - `ltFixes`：用 Task 1 Step 4 实际拿到的样子（`i dont like it. he go to the airport`）：只回 `{ wrong: 'go', right: 'goes', cat: 'other' }` 一笔（CASING、`EN_CONTRACTION_SPELLING`、`I_LOWERCASE` 都拿掉）；`MORFOLOGIK_RULE_EN_US`（TYPOS）→ `cat: 'word'`。
  - `ltCheck`（stub fetch）：方法 POST、网址没有她的字、body 有 `text=`；429 → `LtError` `kind === 'busy'`；fetch 丢错 → `'down'`；500 → `'down'`。
- [ ] **Step 2:** FAIL。**Step 3:** 实作。**Step 4:** PASS。commit：`feat: 口语回答的检查（Gemini、LanguageTool、照着打的比对）`。

### Task 3: 一题的流程（回答 → 检查 → 改对）

**Files:**
- Create: `src/lib/talk.ts`、`src/lib/talk.test.ts`

**Interfaces:**
- Consumes：Task 2 `Fix`、`Found`、`Verdict`、`sameSentence`、`enoughWords`；`Question`。
- Produces：
  ```ts
  export type Mode = 'ai' | 'plain'
  export type Step = 'answer' | 'check' | 'fix' | 'copy' | 'pick' | 'done'
  export type Talk = {
    mode: Mode; step: Step
    text: string            // 最后送出的那句
    first?: string          // 第一次的回答
    misses: number          // 检查到有错的次数
    redone: boolean         // 被要求重答过（太短、答非所问）
    how?: string            // 要怎么重答（中文）
    note?: string           // 一句中文提示（LanguageTool 忙、连不上、AI 不能用、照着打不一样）
    errors: Fix[]           // 最近一次检查到的错（画面显示用）
    found: Found[]          // 这题全部要存的错
    corrected?: string; natural?: string
    chosen?: string         // 没 AI 时挑的参考答案
    final?: string
    doubt?: boolean; disputed?: Found[]
  }
  export type TalkEvent =
    | { type: 'submit'; text: string } | { type: 'verdict'; v: Verdict } | { type: 'ai-failed'; note: string }
    | { type: 'lt'; fixes: Fix[] } | { type: 'lt-busy' } | { type: 'lt-down' }
    | { type: 'doubt' } | { type: 'choose'; answer: string }
  export const startTalk: (mode: Mode) => Talk
  export function talkStep(t: Talk, e: TalkEvent): Talk
  export const firstTry: (t: Talk) => boolean   // !redone && (misses === 0 || (doubt && misses === 1))
  export type QResult = { q: number; first: string; final: string; corrected?: string; natural?: string; found: Found[]; firstTry: boolean; doubt?: boolean; disputed?: Found[]; ai: boolean }
  export function resultOf(t: Talk, q: number): QResult
  ```
- 规则（画面看到 `step === 'check'` 就呼叫检查：`mode === 'ai'` → `aiCheck`，`'plain'` → `ltCheck`，结果再丢回来）：
  - `submit`（`answer` / `fix`）：`first` 没有就记下；`!enoughWords` → 留在 `answer`、`redone = true`、`how = '用完整的英文句子回答（至少 3 个英文字）'`；不然 `step = 'check'`、`text`、清掉 `note`、`how`。
  - `submit`（`copy`）：跟 `corrected` `sameSentence` → `done`、`final = corrected`；不然 `note = '还有地方不一样，照着上面的句子打'`。`submit`（`pick`，要先 `choose`）：跟 `chosen` 一样 → `done`、`final = chosen`；不然同一句 `note`。
  - `verdict`：`!answered` → `answer`、`redone = true`、`how = v.how || '再答一次，用完整的句子回答这一题'`，不记错；没有错 → `done`、`final = text`、`natural = v.natural`；有错 → `misses + 1`、`errors`、`found` 加上（`original = text`、`corrected = v.corrected`）、`corrected`、`natural`；`misses ≥ 3` → `copy`，不然 `fix`。
  - `ai-failed`：`mode = 'plain'`、`note`、`step = 'check'`（同一句改用 LanguageTool 检查）。
  - `lt`：没有错 → `pick`；有错 → 同上记错（没有 `corrected`），`misses ≥ 3` → `pick` + `note = '语法检查还是有意见，照参考答案打一句'`，不然 `fix`。
  - `lt-busy` → 回到 `errors.length ? 'fix' : 'answer'`、`note = '稍等一下再检查'`，`misses` 不变。`lt-down` → `pick`、`note = '连不上语法检查，先照参考答案练'`。
  - `doubt`（只在 ai 的 `fix`）：`done`、`doubt = true`、`final = text`、最近一次的那几个错从 `found` 移到 `disputed`。
  - `resultOf`：`first ?? text`、`final`、`ai = mode === 'ai'`、`firstTry(t)`。
- [ ] **Step 1: 写测试**（每个情况从 `startTalk` 开始一连串 `talkStep`）：
  - AI 一次就对 → `done`、`firstTry` 真、`final` 是那句。
  - 先打 `No.` → 还在 `answer`、`how` 是那句话、没进 `check`；之后答对 → `firstTry` 假。
  - `answered: false` → `answer`、`how = v.how`、`found` 是空的。
  - 连三次有错 → `fix`、`fix`、`copy`；`copy` 打不一样 → 还在 `copy`、有 `note`；打 `i'm` 版本的正确句子 → `done`、`final = corrected`；`found` 有三次的错，`original` 各是那次送出的句子。
  - 第一次有错就按 `doubt` → `done`、`firstTry` 真、`found` 空、`disputed` 是那几个错。
  - `check` 中 `ai-failed` → `mode: 'plain'`、`step: 'check'`、`text` 不变；接 `lt-down` → `pick`；`choose` + 照打 → `done`、`firstTry` 真。
  - plain：`lt` 没错 → `pick`；`lt` 有错三次 → `pick` + 那句 `note`；`lt-busy` → 回 `answer`、`note: '稍等一下再检查'`、`misses` 0。
- [ ] **Step 2:** FAIL。**Step 3:** 实作。**Step 4:** PASS。commit：`feat: 口语一题从回答到改对的流程`。

### Task 4: 闯关逻辑（小考、星星、解锁、进度、接着做）

**Files:**
- Create: `src/lib/speak.ts`、`src/lib/speak.test.ts`

**Interfaces:**
- Consumes：Task 1 `Level`、`LevelWord`、`LEVELS`、`UNITS`、`levelById`；Task 3 `QResult`、`Mode`；`blankOut`（`./practice`）；`DictEntry`（`./dict`）；`vocabId`（`./vocab`）；`newSrs`（`./srs`）。
- Produces：
  ```ts
  export type QuizItem =
    | { kind: 'en-zh' | 'zh-en'; word: string; zh: string; options: string[] }   // en-zh：看英文选中文；zh-en：看中文选英文
    | { kind: 'blank'; word: string; zh: string; text: string; answer: string; sentence: string }
  export function buildQuiz(level: Level, rand?: () => number): QuizItem[]
  export const nextQueue: <T>(q: T[], right: boolean) => T[]          // 对：拿掉第一个；错：第一个排到最后
  export function starsFor(first: number, total: number): 1 | 2 | 3
  export type LevelProgress = { best: number; plays: number; passedAt?: number }
  export type SpeakProgress = Record<string, LevelProgress>
  export function normalizeProgress(raw: unknown): SpeakProgress     // meta/speak 的文档 → { [id]: … }
  export function recordPlay(prev: LevelProgress | undefined, stars: number, now: number): LevelProgress
  export function isUnlocked(level: Level, p: SpeakProgress): boolean
  export function nextLevel(p: SpeakProgress): Level | null
  export const unitDone: (unit: number, p: SpeakProgress) => boolean   // 那个单元的 Boss ≥ 2 星
  export function fromLevelWord(w: LevelWord, level: Level, dict: DictEntry | undefined, now: number): VocabEntry
  export type Stage = 'preview' | 'quiz' | 'talk'
  export type Resume = { v: 1; level: string; stage: Stage; queue: QuizItem[]; missed: string[]; total: number; q: number; mode: Mode; note?: string; results: QResult[]; at: number }
  export function validResume(raw: unknown): Resume | null
  ```
- 规则：
  - `buildQuiz`：新词 = 这关的 `words`；旧词 = 同单元前面几关的词随机 4 个（第 1 关没有）；Boss 没有新词，旧词 = 全单元 30 个里随机 12 个。新词洗牌后前一半（无条件进位）`en-zh`、其他 `zh-en`；旧词 `Math.round(旧词数 × 0.4)` 个出挖空（用 `blankOut(examples[0].en, [text])`，`sentence` 是那句原文），其他轮流 `en-zh` / `zh-en`。选择题 4 个选项：答案 + 同单元其他词随机 3 个（`en-zh` 用 `zh`、`zh-en` 用 `text`），洗牌。全部题目最后再洗一次。`rand` 预设 `Math.random`。
  - `starsFor`：`first === total` → 3；`first / total ≥ 0.7` → 2；其他 1。
  - `normalizeProgress`：只收 `raw.levels` 里 `best` 是 0～3 整数的；`plays` 不是数字 → 0；`passedAt` 不是数字 → 不放。
  - `recordPlay`：`best = max`、`plays + 1`、`passedAt` 已经有就不改，没有而且 `stars ≥ 2` 就是 `now`。
  - `isUnlocked`：`LEVELS` 里同单元的第一关永远开；其他要前一关 `best ≥ 2`。Unit 2 以后没有关卡，不用管。`nextLevel`：照 `LEVELS` 顺序第一个开着、`best < 2` 的；全部过了 → `null`。
  - `fromLevelWord`：`id = vocabId(text)`、`kind` 有空格是 `phrase` 不然 `word`、`zh = [w.zh, ...dict 的 zh 前两个（跟 w.zh 一样的不要）]`、`en = dict?.en ?? []`、`ipa` / `pos` 只有 dict 有才放、`examples = w.examples.map(x => ({ en: x.en, zh: x.zh, from: 'LinguaFlow' }))`、`sources = [{ type: 'speak', at: now, title: 'Unit <n> · <level.title>', sentence: w.examples[0].en }]`、`srs: newSrs(now)`。
  - `validResume`：`v === 1`、关卡存在、`stage` 是三种之一、`q` 在 `0..题数` 而且 `results.length === q`、`queue` 每题的 `word` 都在这关的题库里（`buildQuiz` 用得到的词）、`missed` 是字串阵列、`mode` 是两种之一；有一样不对 → `null`。
- [ ] **Step 1: 写测试**（`rand` 用固定种子的小函数，结果可以重现）：
  - `buildQuiz(levelById('u1-1'))`：6 题、3 `en-zh` + 3 `zh-en`、每题 4 个不重复选项而且含答案。`u1-2`：11 题（7 新 + 4 旧），其中 2 题 `blank`，`text` 含 `____`、`answer` 是那个词。`u1-boss`：12 题、5 题 `blank`、每个 `word` 都是 Unit 1 的词。同一个 `rand` 跑两次结果一样。
  - `nextQueue([a,b,c], true)` → `[b,c]`；`false` → `[b,c,a]`。
  - `starsFor(10,10)` → 3、`(7,10)` → 2、`(6,10)` → 1。
  - `normalizeProgress({ levels: { 'u1-1': { best: 2, plays: 3 }, 'u1-2': { best: 'x' } } })` → 只有 `u1-1`；`normalizeProgress(undefined)` → `{}`。
  - `recordPlay(undefined, 1, 5)` → `{ best: 1, plays: 1 }`；再 `3, 9` → `{ best: 3, plays: 2, passedAt: 9 }`；再 `1, 12` → `best` 还是 3、`passedAt` 还是 9。
  - `isUnlocked` / `nextLevel`：`{}` → `u1-1` 开、`u1-2` 锁、下一关 `u1-1`；`u1-1` 一星 → `u1-2` 还锁；两星 → `u1-2` 开、下一关 `u1-2`；五关都 ≥ 2 → `null`、`unitDone(1)` 真。
  - `fromLevelWord`：`boarding pass` → `kind: 'phrase'`、来源 `{ type: 'speak', title: 'Unit 1 · At the Airport', sentence: <第一句例句> }`；有 dict（`zh: ['登机牌', '登机证', '护照']`）→ `zh` 不重复、最多多两个；没 dict → 没有 `ipa`。
  - `validResume`：好的 → 原样；`level: 'u9-1'`、`q` 超过、`results` 数量不对、`queue` 里有别的单元的词、`'garbage'` → `null`。
- [ ] **Step 2:** FAIL。**Step 3:** 实作。**Step 4:** PASS。commit：`feat: 闯关的小考、星星、解锁和进度`。

### Task 5: 资料层（进度、错误、有疑问的句子、回答、每天过几关、备份）

**Files:**
- Create: `src/store/speak.ts`
- Modify: `src/lib/days.ts`、`src/lib/days.test.ts`、`src/store/days.ts`、`src/lib/backup.ts`、`src/lib/backup.test.ts`、`src/pages/Me.tsx`

**Interfaces:**
- Consumes：Task 4 `normalizeProgress`、`recordPlay`、`fromLevelWord`、`Resume`、`validResume`；Task 3 `QResult`；`upsert`、`lookup`。
- Produces：
  ```ts
  // lib/days.ts
  export type DayLog = { minutes: number; reviews: number; learned: number; reads?: number; watch?: number; levels?: number }
  // store/days.ts
  export const logActivity: (kind: 'reviews' | 'learned' | 'reads' | 'levels') => void
  // store/speak.ts
  export const useSpeak: () => SpeakProgress | null
  export function finishLevel(level: Level, stars: number, prev: LevelProgress | undefined): void
  export function saveTurn(level: Level, r: QResult): void
  export async function addLevelWords(level: Level): Promise<void>
  export async function speakBackup(): Promise<{ speak: SpeakProgress; mistakes: object[]; doubts: object[]; answers: object[] }>
  export function loadResume(): Resume | null
  export function saveResume(r: Resume): void
  export function clearResume(): void
  // lib/backup.ts：makeBackup 的参数多 speak、mistakes、doubts、answers 四个栏位，原样放进去
  ```
- 规则：
  - `studied()` 也算 `levels`；`daysSrc` 读 `levels`（没有 → 0）。
  - `useSpeak`：`shared` 监听 `meta('speak')` → `normalizeProgress`。`finishLevel`：`writeFields(meta('speak'), [{ path: ['levels', level.id], value: recordPlay(prev, stars, Date.now()) }])`；`stars ≥ 2` 再 `logActivity('levels')`。
  - `saveTurn`（每题按 Next 时）：`answers` 一份 `{ level, q, question, first, final, natural?, ai, at }`；`found` 每笔一份 `mistakes` `{ level, q, question, original, corrected: f.corrected ?? r.final, natural?, wrong, right, why, cat, ai, at }`；`doubt` 时 `doubts` 一份 `{ level, q, question, answer: r.final, errors: r.disputed, at }`。id 用 `doc(col(...))` 自动产生；没有值的栏位不写（Firestore 不收 undefined）。`question` 是题目英文。
  - `addLevelWords`：每个词 `lookup`，查到而且 `normalize(entry.w) === normalize(text)` 才用那个 dict；`upsert(fromLevelWord(...))`（已经有的只加来源）。单词库还没读到（`upsert` 丢错）就等 `useVocab` 读到再叫，画面负责。
  - `speakBackup`：`getDocs` 三个集合 + `getDoc(meta('speak'))`。Me 的 `exportData` 改成 async：先拿这份，失败就用空的（还是要能导出单词库）。
  - 接着做：localStorage key `lf-level-<uid>`，存一份 JSON；读、写、删都包 try/catch；读回来过 `validResume`，不对就删掉。
- [ ] **Step 1: 写测试**：`studied({ minutes: 0, reviews: 0, learned: 0, levels: 1 })` 为真；`makeBackup` 测试改成带上四个新栏位、原样放进去。
- [ ] **Step 2:** FAIL → 实作 → PASS、`npm run build`。commit：`feat: 闯关进度、错误、回答的资料层和备份`。

### Task 6: Speak 页（单元、关卡、锁、星星、单词大汇总）

**Files:**
- Create: `src/pages/Speak.tsx`
- Modify: `src/App.tsx`
- Delete: `src/pages/Soon.tsx`

**Interfaces:**
- Consumes：Task 1 `UNITS`；Task 4 `isUnlocked`、`nextLevel`、`unitDone`；Task 5 `useSpeak`、`loadResume`。
- Produces：`export default function Speak({ open }: { open?: string })`（`open`：从 Home 点进来直接打开那一关）。Task 8 的 `Level` 在这里打开：`<Level key={id} level={levelById(id)!} onBack={() => history.back()} onNext={(id?) => …} />`。
- [ ] **Step 1:** 画面（照 Watch 的结构：`useBack` 管打开的关卡和单词大汇总）：
  - 每个单元一张 `glass` 卡：`Unit 1 · Travel` + 中文小字 `旅行`。Unit 1 一关一行：左边圆角方块（第几关数字，Boss 用 `B`），中间英文名 + 中文小字，右边星星（`★★☆`，用 `text-lav-deep`）。下一关（`nextLevel`）整行黑色（跟 Home 一样）；锁住的整行变淡、不能按，右边写 `Locked` 代替星星。有存着的进度（`loadResume()?.level === id`）那行小字写 `继续上次的进度`。
  - Unit 2～4：只有名字、中文、小字 `之后会有`，变淡。
  - Unit 1 的 Boss ≥ 2 星：卡片最下面 `Unit 1 words` 按钮 → 30 个词的清单（关卡分组）：词、中文、朗读按钮；点词 `openWord(text, { type: 'speak', title: 'Unit 1 · Travel', sentence: examples[0].en })`。
  - `useSpeak()` 还没到 → `Loading`。
- [ ] **Step 2:** App：`speak: <Speak open={speakOpen} />`，`speakOpen` 跟 `watchOpen` 一样在 `go` 时清掉；删掉 `Soon`。
- [ ] **Step 3:** 这时 `Level` 还没有：先放一个只显示关卡名和返回的版本，Task 8 换掉。`npm run build`、`.preview` 截图（没进度、第 1 关两星、Boss 过了三种；seed 直接写 `meta/speak`）。commit：`feat: Speak 页（Unit 1 的关卡、星星、锁）`。

### Task 7: 对话画面

**Files:**
- Create: `src/pages/Talk.tsx`

**Interfaces:**
- Consumes：Task 2 `aiCheck`、`ltCheck`、`LtError`、`aiDownNote`、`askAiText`、`CATEGORY_ZH`、`sameSentence`；Task 3 `startTalk`、`talkStep`、`resultOf`、`QResult`、`Mode`；`useAi`、`useSettings`、`speak`。
- Produces：`export default function Talk({ level, q, mode, onNext }: { level: Level; q: number; mode: Mode; onNext: (r: QResult, mode: Mode, note?: string) => void })`（`key` 用 `q`，每题重新开始）。
- [ ] **Step 1:** 检查的副作用：`useEffect` 看到 `step === 'check'` → `mode === 'ai'` 且有钥匙 → `aiCheck` → `verdict`，丢错 → `ai-failed` + `aiDownNote(e)`；`'ai'` 但钥匙已经被拿掉 → `ai-failed` + `AI 检查暂时不能用（没有 Gemini 钥匙），这一关剩下的题改用语法检查和参考答案`；`'plain'` → `ltCheck` → `lt`，`LtError('busy')` → `lt-busy`，其他 → `lt-down`。卸载或换题后回来的结果不用（`alive` 旗标）。
- [ ] **Step 2:** 画面：
  - 顶上小标签：ai → `AI 检查`；plain → `预设对话，不是 AI`（没钥匙时再加一行小字 `在 Me 设定 Gemini 钥匙，就会由 AI 检查`）。有 `note` 就显示在下面。
  - 外教的问题（`glass` 卡）：英文、`Listen` 再听一次、`中文` 按了才显示翻译。出现时自动 `speak(q.en, accent)`。
  - `answer` / `fix` / `copy` / `pick`（选好以后）：多行输入框（`field` + `englishInput`，`enterKeyHint="send"`）+ `Send`（`btnPrimary`；`check` 时变 `Checking…` 不能按）。每次送出后清空输入框。
  - `how` 有值：粉色底一句中文。
  - `fix`：每个错一行 `wrong → right`（错的用 `bg-pink-soft`、对的 `text-lav-deep`）+ `CATEGORY_ZH[cat]` 小标签 + `why`；ai 时下面 `Correct: <corrected>`、有 `natural` 再 `More natural: <natural>`，提示 `重新打一遍（照正确的、照地道的、自己改都可以）`；ai 时有 `我觉得没错` 按钮（`btnGhost`）。
  - `copy`：`照着打一遍：` + 正确的句子（大字），可以朗读。
  - `pick`：`挑一句照着打一遍` + 参考答案按钮（选中的黑色）+ 朗读；旁边 `拿去问 AI`（复制 `askAiText(q, first ?? text)`，按了变 `已复制，贴到你的 AI`）。
  - `done`：`✓` + 她最后的句子；有 `natural` 显示 `More natural（建议，不用重打）: …`；`Next`（`btnPrimary`）→ `onNext(resultOf(t, q), t.mode, t.note)`。
- [ ] **Step 3:** `npm run build`（Task 8 才放进关卡）。commit：`feat: 口语对话画面（AI 检查和预设对话）`。

### Task 8: 关卡页（预习、小考、对话、结果、接着做）

**Files:**
- Create: `src/pages/Level.tsx`
- Modify: `src/pages/Speak.tsx`

**Interfaces:**
- Consumes：Task 4 `buildQuiz`、`nextQueue`、`starsFor`、`Resume`、`nextLevel`；Task 5 `finishLevel`、`saveTurn`、`addLevelWords`、`loadResume`、`saveResume`、`clearResume`、`useSpeak`；Task 7 `Talk`；`useStudyTimer`、`useVocab`、`useAi`、`lookup`、`speak`、`checkTyped`。
- Produces：`export default function Level({ level, onBack, onNext }: { level: Level; onBack: () => void; onNext: (id?: string) => void })`。
- [ ] **Step 1: 状态**：进来时 `loadResume()` 是这一关就接着做，不然新开一份（`stage` 一般关 `preview`、Boss `quiz`；`queue = buildQuiz(level)`、`total = queue.length`、`mode = useAi().key ? 'ai' : 'plain'`）。每次换阶段、答完一题小考、按一题对话的 Next，都 `saveResume`。`useStudyTimer(true)`。
- [ ] **Step 2: 预习**：一个词一张卡：词（大字）、音标（`lookup` 查到、而且是同一个词才显示）、中文、例句（英 + 中），词和每句例句都有朗读（`settings.accent`）。`Back` / `Next`，最后一张 `Start quiz`；顶上一直有小字按钮 `Skip to quiz`。顶上写 `scene`。
- [ ] **Step 3: 小考**：顶上 `Quiz · 3 / 11` + 小字 `全部答对才进对话`。选择题照 Review 的 `Choice` 样子（选对 0.65 秒后自动下一题；选错标出对的 + `Next`）；`en-zh` 有朗读。挖空：句子 + 输入框 + 提示 `First letter` / `Listen`（念整句）/ `Answer`；`checkTyped` 是 `right` 才算对；用了提示或答错 → `missed` 加这个词，`nextQueue(queue, false)`。`queue` 空了 → 一般关 `addLevelWords(level)`（`useVocab()` 还没到就等），进 `talk`。
- [ ] **Step 4: 对话**：`<Talk key={q} level q mode onNext />`；`onNext(r, mode, note)` → `saveTurn(level, r)`、`results` 加上、`mode` / `note` 记下、`q + 1`；最后一题 → 算星星 `starsFor((total − missed.length) + results.filter(r => r.firstTry).length, total + level.questions.length)`、`finishLevel(level, stars, progress?.[level.id])`、`clearResume()`、进结果（结束只做一次：用 ref 挡住重复）。顶上 `Talk · 2 / 5`。
- [ ] **Step 5: 结果**：大星星（`★★☆`）+ 一句：3 星 `全部第一次就答对！`、2 星 `过关了`、1 星 `还差一点，两星以上才算过关`。这关的新词（`已经加进单词库`）。改过的句子：有 `found` 或 `natural` 的题，`原句 → 正确 → 更地道` 三行。按钮：≥ 2 星 `Next level` → `onNext(nextLevel(更新后的进度)?.id)`（没有下一关就回 Speak）；1 星 `Try again`（重新开始这关）。Boss ≥ 2 星多一行 `Unit 1 words 解锁了` 按钮。
- [ ] **Step 6:** Speak 页换成真的 `Level`；`onNext(id)` → 打开那一关或回清单。
- [ ] **Step 7:** 电脑浏览器（`npm run dev`，她的账号，有 Gemini 钥匙）打第 1 关：预习朗读、小考答错一题会重考、对话故意打错（He go to airport yesterday）要改对、按 `我觉得没错`、结果两星以上 → 单词库有 6 个词（来源 Speak）、第 2 关开了、Firestore 有 `answers` / `mistakes` / `doubts`。中途重新整理页面 → 接着做。在 Me 把钥匙拿掉（或 `.preview` 不带 `ai`）再打一关：标 `预设对话，不是 AI`、LanguageTool 抓到错要改、挑参考答案照着打。DevTools 切离线打一题：只剩参考答案也打得完。`.preview` 截图（预习、小考、对话的 fix / copy / pick / done、结果）。commit：`feat: 关卡页（预习、小考、对话、结果、接着做）`。

### Task 9: Home 的 Speak

**Files:**
- Modify: `src/pages/Home.tsx`、`src/App.tsx`

**Interfaces:**
- Consumes：Task 4 `nextLevel`；Task 5 `useSpeak`；`useDays`。
- [ ] **Step 1:** Today 第 4 行 Speak（Read 下面）：今天 `levels ≥ 1` → 打勾变淡、`今天过了一关`；有 `nextLevel` → 关卡英文名 + `Speak · Unit 1 第 N 关`（Boss：`Speak · Unit 1 Boss`），点了 `onSpeak(id)`；Unit 1 都过了 → `Speak` + `新的单元之后会有`，点了 `onSpeak()`。黑色「下一件」：Review 没做完是 Review；不然 Watch 没打勾是 Watch；不然 Read 没打勾（而且有那一行）是 Read；不然 Speak。
- [ ] **Step 2:** App：`onSpeak(id?)` → `go('speak')` 并带 `open`。
- [ ] **Step 3:** `npm test`、build、`.preview` 截 Home（Speak 是下一件、打勾、Unit 1 都过了三种）。commit：`feat: Home 加 Speak（下一关）`。

### Task 10: 收尾、检查、合并、上线

- [ ] **Step 1:** `npm test`、`npm run build` 全过；320px 截图 Speak、预习、小考、对话、结果、Home。
- [ ] **Step 2:** 文件：README（现在能用的加 Speak 4-1、资料放在哪加 `meta/speak`、`mistakes`、`doubts`、`answers`、费用表加 LanguageTool 公开接口）；DEVELOPMENT.md（已完成；尚未完成改成 4-2～4-4；技术限制：LanguageTool 的说明是英文、抓不到「不地道」，没 AI 时靠参考答案；接着做只记在这台设备；下一步：4-2）；设计文件 6.7 的 4-1 补上实际做法有不同的地方。
- [ ] **Step 3:** 整个分支请新的 reviewer 看；所有发现（包括小的）都修掉。
- [ ] **Step 4:** 合并 `phase4a-speak` 到本地 `main`。
- [ ] **Step 5（要她同意）:** 问她要不要上线；同意才 push。
- [ ] **Step 6（和她一起）:** 她在 iPhone 主画面打第 1 关：朗读、打字、AI 检查、结果、单词库有新词；中途切去欧路再回来能接着做。有问题记进 DEVELOPMENT.md 再修。
