# LinguaFlow 第 3 期（Watch：YouTube 听力）Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Watch 页可以贴 YouTube 连结或搜索、在 App 里播（倒退 5 秒、0.75/1/1.25、盲听、「记一下」）；有 Gemini 钥匙时边看边产生 AI 字幕（一行一行在影片下面，点字查词、点时间重播）；从影片存的词复习时能播原声；Home 多一行「继续看」；看影片的时间算进学习时间；所有 Gemini 功能遇到 503 自动换模型。

**Architecture:** 纯逻辑放三个**不 import 别的档**的 lib（`youtube.ts` 解析连结和搜索、`transcribe.ts` 听写的切段 / 解析 / 合并 / 出错处理、`gemini.ts` 加备用模型），都有单元测试。YouTube 官方 IFrame Player API 包在 `ytPlayer.ts`（浏览器才有，不做单元测试）。资料：`users/{uid}/videos/{videoId}`（看过的影片、看到哪里）、`users/{uid}/subs/{videoId}`（AI 字幕，跟清单分开，清单才不会每次都下载整份字幕）、`users/{uid}/meta/youtube`（搜索钥匙）。听写在浏览器里用她自己的 Gemini 钥匙，每次 3 分钟一段。

**Tech Stack:** 同第 1、2 期。**不加任何新的 dependency**（YouTube 播放器的型别自己写最少的那几个）。

**Spec:** `docs/2026-12-02-linguaflow-design.md` 的 6.6（Watch）、8.4（YouTube，含 2026-12-03 的电脑和 iPhone 试验）、8.5（Gemini 备用模型）、第 5 节第 16 条、第 9 节第 3 期。第 1 期计划 `docs/plans/2026-12-02-phase0-1-words.md`、第 2 期计划 `docs/plans/2026-12-02-phase2-read.md` 的 Global Constraints 全部照旧。

## Global Constraints

- 第 1、2 期计划的 Global Constraints 全部适用（零预算、仓库公开、只用系统字体、按下去变淡、颜色只用 @theme、介面英文为主 + 中文说明、push 前先问她…）。
- **AI 字幕**：每段 `SEG = 180` 秒；影片在播时准备到「目前位置 + `AHEAD = 360` 秒」；暂停时只准备目前位置那一段；一次只跑一个请求。
- 听写请求固定这样送（2026-12-03 试验过的设定）：`file_data.file_uri = https://www.youtube.com/watch?v=<id>`、`video_metadata: { start_offset: '<s>s', end_offset: '<e>s', fps: 0.2 }`、`generationConfig: { responseMimeType: 'application/json', responseSchema: <[{t, text}]>, mediaResolution: 'MEDIA_RESOLUTION_LOW' }`；提示词原文见 Task 3。
- 模型顺序：听写 = Flash-Lite（版本大的先）→ Flash；翻译 = Flash → Flash-Lite。遇到 503 / 500 / 404 换下一个；429 不换、直接照「额度」处理。
- 画面上一定写「AI 听写，可能有错字或漏句」。字幕只存在 `users/{uid}/subs`，不进仓库、不印到 console。
- 两把钥匙都放 header（Gemini `x-goog-api-key`；YouTube 也用 `x-goog-api-key`），**不放网址**。YouTube 钥匙存 `users/{uid}/meta/youtube`。
- 播放只用官方 IFrame Player API：`playsinline: 1`、`rel: 0`、`cc_lang_pref: 'en'`；不下载影片。
- 有 AI 字幕（`settings.aiSubs` 开着、而且有 Gemini 钥匙）时 YouTube 字幕默认关：不传 `cc_load_policy`，播放器好了以后呼叫 `hideCaptions`；关不掉就靠提示「按影片上的 CC」。没有 AI 字幕时传 `cc_load_policy: 1` 打开英文字幕。
- 原声片段：AI 字幕的词 = 那一行 `t − 0.5` 到下一行 `t + 0.3`（最多 `t + 10`，最后一行 `t + 6`）；「记一下」的词 = 按下时的秒数 `− 6` 到 `+ 1`。`Source.sec` 是从哪一秒开始播、`Source.end` 是播到哪一秒。

## Review Focus

1. **各种样子的连结**：`youtu.be/…?si=…`、`/shorts/`、`/live/`、`m.youtube.com`、没有 `https://`、带 `list=` 的、`t=1m30s` / `t=90` / `t=1h2m3s`、播放清单连结、一般搜索字 → 该开的开、该当搜索的当搜索 → Task 2 的 `videoIdOf` 测试。
2. **两段交界的重复句、模型回了从这段开头算的时间、回了这段以外的时间** → 字幕不重复、不跑到别的位置 → Task 3 的 `parseLines` / `mergeLines` 测试。
3. **看到一半 Gemini 出错**（今天额度用完、每分钟太多、所有模型都 503、不是公开影片、没网）→ 影片照播、说一句中文、该等的自己再试、该停的停 → Task 3 的 `nextStep` 测试。
4. **往后跳很远、跳回前面、影片比一段还短、长度还不知道（0）** → 只听写需要的那几段 → Task 3 的 `segsToFetch` / `segmentRange` 测试。
5. **影片不能嵌入（101 / 150）、删掉或不公开（100）** → 说清楚、给「Open in YouTube」 → Task 2 的 `playerError` 测试、Task 7 的画面。

---

### Task 1: Gemini 备用模型

**Files:**
- Modify: `src/lib/gemini.ts`、`src/lib/gemini.test.ts`、`src/pages/Article.tsx`

**Interfaces:**
- Produces（`src/lib/gemini.ts`，仍然不 import 任何档）：
  ```ts
  export function rankModels(models: GeminiModel[], prefer: 'flash' | 'lite'): string[]
  export function modelsFor(key: string): Promise<GeminiModel[]>   // 同一把钥匙这次打开 App 只 list 一次；失败不留快取
  export async function generate(key: string, models: string[], body: object): Promise<{ json: any; model: string }>
  export function geminiError(status: number, body: string, what?: string): string   // what 预设 '翻译'
  export async function translate(text: string, key: string): Promise<string>        // 不再传 model
  ```
- 规则：
  - `rankModels`：只看支援 `generateContent` 的；Flash = `/^gemini-\d+(\.\d+)*-flash$/`、Flash-Lite = `/^gemini-\d+(\.\d+)*-flash-lite$/`（`-preview`、`-tts`、`-image`、`-latest` 都不要）；同类按版本号数字从大到小（沿用 `pickModel` 的比法）；`'lite'` = 全部 Lite 再全部 Flash，`'flash'` = 全部 Flash 再全部 Lite。`pickModel` 不改。
  - `generate`：照顺序 POST `models/<m>:generateContent`；503、500、404 换下一个；其他错误马上丢 `GeminiError(geminiError(...), status)`；全部都 503/500/404 → `GeminiError('Google 那边现在太忙，等一下再试', 503)`；清单是空的也丢这个。
  - `geminiError`：多一条 503 → `Google 那边现在太忙，等一下再试`；没网 → `没网，连网后再${what}`；其他 → `${what}失败（错误 ${status}）`（原本的四种情况照旧）。
  - `translate`：`generate(key, rankModels(await modelsFor(key), 'flash'), <原本的 body>)`。
- [ ] **Step 1: 写测试**：
  - `rankModels`：清单 `gemini-3.8-flash、gemini-3.5-flash、gemini-3.5-flash-lite、gemini-3.1-flash-lite、gemini-3.1-flash-lite-preview、gemini-3.8-flash-tts、gemini-flash-lite-latest、gemini-pro-latest` → `'lite'` = `['gemini-3.5-flash-lite','gemini-3.1-flash-lite','gemini-3.8-flash','gemini-3.5-flash']`；`'flash'` = `['gemini-3.8-flash','gemini-3.5-flash','gemini-3.5-flash-lite','gemini-3.1-flash-lite']`。
  - `generate`（`vi.stubGlobal('fetch', …)`）：`a` 回 503、`b` 回 200 → `{ model: 'b' }`；`a` 404、`b` 200 → `b`；`a` 429 → 丢错、`b` 没被呼叫；两个都 503 → 丢 `GeminiError`，`status === 503`、`message === 'Google 那边现在太忙，等一下再试'`。
  - `geminiError(503, '')`、`geminiError(0, '', '听写') === '没网，连网后再听写'`、`geminiError(500, 'x', '听写') === '听写失败（错误 500）'`；原本的测试不动也要过。
- [ ] **Step 2:** `npx vitest run src/lib/gemini.test.ts` → FAIL。
- [ ] **Step 3:** 实作。`Article.tsx` 的 `translateParagraph` 改成 `translate(n.paragraphs[i], ai.key)`，拿掉 404 重选模型那段和用不到的 import（`listModels`、`pickModel`、`saveAi`）。
- [ ] **Step 4:** PASS、`npm run build`。commit：`feat: Gemini 塞车时自动换模型`。

### Task 2: YouTube 工具（连结、搜索、错误）

**Files:**
- Create: `src/lib/youtube.ts`、`src/lib/youtube.test.ts`

**Interfaces:**
- Produces（不 import 任何档）：
  ```ts
  export function videoIdOf(input: string): { id: string; t?: number } | null
  export function isoSeconds(iso: string): number                 // 'PT1H2M3S' → 3723，看不懂 → 0
  export const thumbOf = (id: string) => `https://i.ytimg.com/vi/${id}/mqdefault.jpg`
  export function playerError(code: number): string
  export type Hit = { id: string; title: string; channel: string; thumb: string; seconds: number }
  export class YoutubeError extends Error {}
  export function youtubeError(status: number, body: string): string
  export async function searchVideos(q: string, key: string): Promise<Hit[]>
  export async function checkYoutubeKey(key: string): Promise<void>   // 不行就丢 YoutubeError
  ```
- 规则：
  - `videoIdOf`：去头尾空白，没有 `http` 就补 `https://`；host 是 `youtube.com`、`www.`、`m.`、`music.` 的 `/watch?v=<id>`、`/shorts/<id>`、`/live/<id>`、`/embed/<id>`，或 `youtu.be/<id>`；id 是 11 个 `[\w-]`；`t` 或 `start` 参数：纯数字、`90s`、`1m30s`、`1h2m3s` 都换成秒。其他（播放清单、别的网站、一般文字、单独 11 个字）→ `null`。
  - `playerError`：`2` → `连结好像不对`；`100` → `找不到这支影片（可能删掉了或不公开）`；`101`、`150` → `这支影片的作者不让在别的网站播放，可以去 YouTube 看`；其他 → `影片播不了（错误 <code>）`。
  - `youtubeError`：403 且 body 含 `quotaExceeded` → `今天的搜索次数用完了，可以先贴连结`；body 含 `API key not valid` 或 `keyInvalid` → `钥匙好像不对，去 Me 重新贴一次`；含 `accessNotConfigured` 或 `has not been used` → `这个项目还没启用 YouTube Data API v3`；含 `REFERRER` 或 `referer` → `这把钥匙不能在这个网址用（要允许 https://anghuiting.github.io/*）`；0 → `没网，连网后再搜索`；其他 → `搜索失败（错误 <status>）`。
  - `searchVideos`：`GET https://www.googleapis.com/youtube/v3/search?part=snippet&type=video&videoEmbeddable=true&relevanceLanguage=en&maxResults=15&q=<q>`，再 `GET …/videos?part=contentDetails&id=<逗号接起来>` 拿长度；钥匙放 header `x-goog-api-key`；标题、频道名解 `&amp;`、`&#39;`、`&quot;`、`&lt;`、`&gt;`；`thumb` 用 `snippet.thumbnails.medium.url`；长度 0 的（直播）拿掉；顺序照搜索结果。`fetch` 丢错 → `YoutubeError(youtubeError(0, ''))`；不 ok → `YoutubeError(youtubeError(status, body))`。
  - `checkYoutubeKey`：`GET …/videos?part=id&id=dQw4w9WgXcQ`（只用 1 单位），不 ok 照上面丢错。
- [ ] **Step 1: 写测试**：
  - `videoIdOf`：`'https://youtu.be/4i4TqW9LR2Q?si=bPzGwMnZLci8sHAa'` → `{ id: '4i4TqW9LR2Q' }`；`'https://www.youtube.com/watch?v=4i4TqW9LR2Q&list=PL1&t=90s'` → `t: 90`；`'https://m.youtube.com/watch?v=4i4TqW9LR2Q&t=1m30s'` → `t: 90`；`' youtu.be/4i4TqW9LR2Q?t=1h2m3s '` → `t: 3723`；`…/shorts/4i4TqW9LR2Q`、`…/live/4i4TqW9LR2Q?feature=share`、`youtube.com/watch?v=4i4TqW9LR2Q` 都认得；`'https://www.youtube.com/playlist?list=PL1'`、`'https://vimeo.com/123'`、`'morning routine vlog'`、`'4i4TqW9LR2Q'` → `null`。
  - `isoSeconds`：`PT16M32S` → 992、`PT1H2M3S` → 3723、`PT45S` → 45、`P0D` → 0、`x` → 0。
  - `playerError` 四种；`youtubeError` 六种。
  - `searchVideos`（stub fetch）：搜索回两笔（一笔标题 `Sid&#39;s week &amp; more`）、videos 回 `PT16M32S` 和 `PT0S` → 只回一笔，标题 `Sid's week & more`、`seconds: 992`；第一次请求的网址含 `type=video`、`videoEmbeddable=true`、`relevanceLanguage=en`，**网址里没有钥匙**、header 有。
- [ ] **Step 2:** FAIL。**Step 3:** 实作。**Step 4:** PASS。commit：`feat: YouTube 连结和搜索工具`。

### Task 3: AI 字幕工具（切段、请求、解析、合并、出错）

**Files:**
- Create: `src/lib/transcribe.ts`、`src/lib/transcribe.test.ts`

**Interfaces:**
- Consumes：Task 1 `generate`、`rankModels`、`modelsFor`、`GeminiError`、`geminiError`（只 import `./gemini`）。
- Produces：
  ```ts
  export type Line = { t: number; text: string }          // t：从影片开头算的秒数
  export const SEG = 180, AHEAD = 360
  export const segOf = (sec: number) => Math.floor(sec / SEG)
  export function segmentRange(seg: number, duration: number): [number, number]
  export function segsToFetch(pos: number, duration: number, done: number[], playing: boolean): number[]
  export function transcribeBody(videoId: string, seg: number, duration: number): object
  export function parseLines(text: string, seg: number): Line[]
  export function mergeLines(have: Line[], add: Line[]): Line[]
  export function lineAt(lines: Line[], sec: number): number
  export function clipFor(lines: Line[], i: number): { sec: number; end: number }
  export function nextStep(e: { status: number; message: string }): { wait?: number; stop?: 'video' | 'today'; show: string }
  export async function transcribeSeg(key: string, videoId: string, seg: number, duration: number): Promise<Line[]>
  ```
- 规则：
  - `segmentRange`：`[seg*180, duration > 0 ? min((seg+1)*180, ceil(duration)) : (seg+1)*180]`。
  - `segsToFetch`：`first = segOf(pos)`；`last = playing ? segOf(min(pos + AHEAD, duration > 0 ? duration - 0.5 : Infinity)) : first`；回 `first..last` 里不在 `done` 的，由小到大。
  - `transcribeBody`：Global Constraints 那组设定 + 这段提示词（原文照抄）：
    > Transcribe every word spoken in English in this part of the video, verbatim (keep filler words like "um", "like", do not fix grammar, do not summarize or skip anything). Split into short lines of at most about 12 words, breaking at natural pauses. For each line give "t": the time the line starts, as MM:SS measured from the beginning of the whole video. If nobody speaks, return an empty list.
  - `parseLines`：JSON 坏掉 → `[]`；`t` 可以是数字或 `M:SS` / `MM:SS` / `H:MM:SS`；`text` 去头尾空白、空的拿掉；**这段不是第 0 段、而且全部的 t 都 < 180** → 当成从这段开头算，全部加 `seg*180`；之后只留 `[段开头 − 2, 段结尾 + 2]` 里面的；按 t 排好。
  - `mergeLines`：`add` 里的一行，如果 `have` 有一行 t 相差 ≤ 2 秒、而且两边文字（小写、拿掉标点）一样或其中一个包含另一个 → 不要；其他合进来按 t 排好。
  - `lineAt`：最后一个 `t <= sec + 0.2` 的 index；都没有 → −1。
  - `clipFor`：见 Global Constraints；`sec` 不小于 0。
  - `nextStep`（`message` 是 `geminiError` 产生的中文）：
    | 情况 | 回传 |
    |---|---|
    | 429 且 message 含「今天」 | `{ stop: 'today', show: 'AI 字幕今天的免费额度用完了，明天会自动恢复。影片照常看。' }` |
    | 429 其他 | `{ wait: 60_000, show: '请求太多，等一分钟后继续听写' }` |
    | 503 | `{ wait: 30_000, show: 'Google 那边现在太忙，等一下自动再试' }` |
    | 0 | `{ wait: 15_000, show: '没网，连网后继续听写' }` |
    | 400 / 403 且 message 含「钥匙」 | `{ stop: 'video', show: '钥匙好像不对，去 Me 重新贴一次' }` |
    | 400 / 403 其他 | `{ stop: 'video', show: '这支影片 AI 听不到（可能不是公开影片），先用 YouTube 自己的字幕' }` |
    | 其他 | `{ wait: 60_000, show: 'AI 字幕暂时出不来（错误 <status>），等一下自动再试' }` |
  - `transcribeSeg`：`generate(key, rankModels(await modelsFor(key), 'lite'), transcribeBody(...))`，取第一个 candidate 的文字 → `parseLines`。`generate` 丢的 `GeminiError` 直接往上丢（`nextStep` 只看 status 和 message 里有没有「今天」「钥匙」，画面上的字用 `nextStep` 自己的）。
- [ ] **Step 1: 写测试**：
  - `segmentRange(5, 991) → [900, 991]`、`segmentRange(0, 0) → [0, 180]`。
  - `segsToFetch`：`(0, 991, [], true) → [0,1,2]`；`(0, 991, [0,1], true) → [2]`；`(720, 991, [0,1], true) → [4,5]`；`(720, 991, [0,1], false) → [4]`；`(100, 0, [], true) → [0,1,2]`；`(100, 150, [], true) → [0]`。
  - `transcribeBody('abc', 1, 991)`：`video_metadata` 是 `{ start_offset: '180s', end_offset: '360s', fps: 0.2 }`、`mediaResolution` 是 `MEDIA_RESOLUTION_LOW`、提示词等于上面那段。
  - `parseLines('[{"t":"03:10","text":" Predictable as always. "},{"t":"3:12","text":"Okay"}]', 1)` → `[{t:190,text:'Predictable as always.'},{t:192,text:'Okay'}]`；第 2 段回 `00:05`、`01:10` → 365、430；第 1 段混了一行 `09:00` → 那行拿掉、其他不加位移；`'1:02:03'` 在第 20 段 → 3723；`{"t":65}` 数字可以；空文字拿掉；`'oops'` → `[]`；没排好的会排好。
  - `mergeLines`：have `[{t:178,text:'so I figured I would just stay here.'}]`、add `[{t:179,text:'So I figured I would just stay here'},{t:179.5,text:'just stay here'},{t:181,text:'Next'}]` → 只多 `Next`。
  - `lineAt`：t 为 `[5, 6, 18]` 的三行：`lineAt(2) === -1`、`lineAt(5.5) === 0`、`lineAt(17.7) === 1`、`lineAt(17.9) === 2`。
  - `clipFor`：t 为 `[10, 13, 40]` → `clipFor(0) = {sec:9.5, end:13.3}`、`clipFor(1) = {sec:12.5, end:23}`、`clipFor(2) = {sec:39.5, end:46}`；t 为 0.2 的 → `sec: 0`。
  - `nextStep` 表里七种。
  - `transcribeSeg`（stub fetch：list models 回 `gemini-3.5-flash-lite`、`gemini-3.8-flash`；generate 回一个 candidate 文字是上面的 JSON）→ 回解析好的两行，而且请求的是 `gemini-3.5-flash-lite`。
- [ ] **Step 2:** FAIL。**Step 3:** 实作。**Step 4:** PASS。commit：`feat: AI 字幕的切段、解析和出错处理`。

### Task 4: 资料层（影片、字幕、钥匙、设定、看影片的时间）

**Files:**
- Create: `src/store/videos.ts`、`src/store/subs.ts`、`src/lib/videoList.ts`、`src/lib/videoList.test.ts`
- Modify: `src/types.ts`、`src/store/ai.ts`、`src/lib/settings.ts`（+ test）、`src/lib/days.ts`（+ test）、`src/store/days.ts`、`.preview/fake-firestore.ts`（加 `orderBy`、`limit` 两个空函式）、`.preview/seed.ts`（两支看过的影片、一份字幕）

**Interfaces:**
- Produces（`src/types.ts`）：`Source` 加 `end?: number`（注解改成：`sec` 原声从第几秒播、`end` 播到第几秒）；`Settings` 加 `aiSubs: boolean`；
  ```ts
  export type Video = { id: string; title: string; channel: string; duration: number; pos: number; updatedAt: number }
  export type Subs = { lines: Line[]; segs: number[]; updatedAt: number }   // Line 从 lib/transcribe import
  ```
- Produces（store）：
  ```ts
  // store/videos.ts：users/{uid}/videos，query(orderBy('updatedAt','desc'), limit(30))，没有 title 的残缺文档不显示
  export const useVideos: () => Video[] | null
  export function touchVideo(v: Omit<Video, 'updatedAt'>): void       // setDoc merge
  export function savePos(id: string, pos: number): void               // 只写 pos、updatedAt
  // store/subs.ts：users/{uid}/subs/{videoId}，一支影片一个监听（不用 shared）
  export function useSubs(videoId: string): Subs | null | undefined    // undefined = 还在读；null = 还没有
  export function saveSegment(videoId: string, seg: number, add: Line[], prev: Subs | null): void  // lines = mergeLines，segs 加上 seg
  // store/ai.ts
  export const useYoutube: () => { key?: string } | null               // users/{uid}/meta/youtube
  export const saveYoutube: (p: { key?: string }) => void
  // store/days.ts
  export function useStudyTimer(active: boolean, playing?: boolean): void
  ```
- Produces（`src/lib/videoList.ts`，不 import 任何档）：`continueVideo(videos: Video[], now: number): Video | undefined` —— 照清单顺序（新到旧），第一个 `duration > 0`、`pos < duration − 60`、`updatedAt` 在 14 天内的。
- 规则：
  - `withDefaults`：`aiSubs: r.aiSubs !== false`；`DEFAULT_SETTINGS.aiSubs = true`。
  - `DayLog` 加 `watch?: number`（今天看影片几分钟）；`studied` 也算 `watch > 0`；store 读回时补 `watch: 0`。
  - `useStudyTimer(active, playing)`：`playing` 为 true 时当作刚刚有动作（idle 0）；另外用同一个 `tick` 记看影片的秒数，满整分钟 `add('watch', n)`，离开时 ≥ 30 秒算 1 分钟。原本的呼叫（只传一个参数）行为不变。
- [ ] **Step 1: 写测试**：`continueVideo`：`[{pos:980,duration:991,…今天}, {pos:100,duration:600,…昨天}]` → 第二支；只有 20 天前的 → undefined；`duration: 0` 的跳过。`withDefaults({}).aiSubs === true`、`({aiSubs:false})` → false、`({aiSubs:'no'})` → true。`studied({minutes:0,reviews:0,learned:0,reads:0,watch:2}) === true`。
- [ ] **Step 2:** FAIL → 实作 → PASS、`npm run build`。commit：`feat: 影片、字幕、YouTube 钥匙的资料层`。

### Task 5: Watch 页（找影片）和 Me 的 YouTube 钥匙

**Files:**
- Create: `src/pages/Watch.tsx`
- Modify: `src/App.tsx`（watch 不再是 Soon；`Watch` 收 `open?: { id: string; start?: number }`，`go()` 时清掉）、`src/pages/Soon.tsx`（拿掉 watch）、`src/pages/Me.tsx`（`YoutubeSetup`）

**Interfaces:**
- Consumes：Task 2 `videoIdOf`、`searchVideos`、`checkYoutubeKey`、`thumbOf`、`YoutubeError`；Task 4 `useVideos`、`useYoutube`、`saveYoutube`；`useSyncStatus`；Task 7 的 `Player`（这个 task 先用一个只显示影片 id 和 Back 的占位，Task 7 换掉）。
- [ ] **Step 1: `Watch.tsx` 列表画面**：
  - 一个输入框（placeholder `Paste a YouTube link or search`，`englishInput`，`enterKeyHint="search"`）。送出：`videoIdOf` 认得 → 打开（`start = t`）；不认得、有 YouTube 钥匙 → `searchVideos`（载入中、错误用 `YoutubeError` 的字）；没钥匙 → `这不是 YouTube 连结。想在这里搜索，去 Me 设定 YouTube 钥匙`。没钥匙时输入框下面一行小字：`在 YouTube App 按「分享 → 复制连结」，贴到这里`。
  - 搜索结果：缩图（`aspect-video`、圆角）、标题两行、`频道 · m:ss`；点了打开。
  - `Recently watched`：缩图下面一条进度（`pos / duration`，淡紫）、标题、`频道 · 看到 m:ss / m:ss`；点了打开，`start = pos`（离结尾不到 10 秒就从 0）。没有影片时 `EmptyState`：`还没看过影片` / `贴一个 YouTube 连结开始`。
  - 没网：最上面 `没网，影片要连网才能看`（清单照样显示）。
  - 打开影片时跟 Read 打开文章一样：`useBack` 回列表、卷到最上面；`open` prop 进来就直接打开。
- [ ] **Step 2: Me 加 `YoutubeSetup`**（放在 `GeminiSetup` 下面，样子照它）：标题 `YouTube search`，说明 `在 Watch 里直接搜索 YouTube。免费，每天大约 100 次。不设也可以贴连结看。`；步骤：
  1. 打开 console.cloud.google.com（连结），上面选你建 Gemini 钥匙的那个项目（没有绑信用卡的）
  2. 搜索「YouTube Data API v3」→ 按「启用」
  3. 左边「凭证」→「建立凭证」→「API 金钥」
  4. 按那把钥匙：「应用程式限制」选「网站」，加上 `https://anghuiting.github.io/*`；「API 限制」只勾「YouTube Data API v3」→ 储存
  5. 复制钥匙，贴在下面
  - 输入框 `type="password"`；`Save` 先 `checkYoutubeKey`，成功才 `saveYoutube({ key })`，失败显示错误字；已设时 `已设定` + `Remove`（先确认）。
- [ ] **Step 3:** `.preview` 截图：Watch 有清单、没清单、搜索错误；Me 的 YouTube 区。commit：`feat: Watch 找影片、看过的影片、YouTube 钥匙`。

### Task 6: YouTube 播放器包装

**Files:**
- Create: `src/lib/ytPlayer.ts`

**Interfaces:**
- Produces（浏览器才能用，不做单元测试）：
  ```ts
  export type YTPlayer = {
    getCurrentTime(): number; getDuration(): number; getPlayerState(): number   // 1 播放中、2 暂停、0 结束
    seekTo(s: number, allowSeekAhead: boolean): void; playVideo(): void; pauseVideo(): void; setPlaybackRate(r: number): void
    getVideoData(): { title?: string; author?: string }
    loadVideoById(o: { videoId: string; startSeconds?: number; endSeconds?: number }): void
    cueVideoById(o: { videoId: string; startSeconds?: number; endSeconds?: number }): void
    loadModule(m: string): void; unloadModule(m: string): void; setOption(m: string, k: string, v: unknown): void
    destroy(): void
  }
  export function loadYouTubeApi(): Promise<void>        // 插一次 https://www.youtube.com/iframe_api，之后共用
  export function createPlayer(host: HTMLElement, o: { videoId: string; start?: number; captions: boolean; onState?: (s: number) => void; onError?: (code: number) => void }): Promise<YTPlayer>   // onReady 才 resolve
  export function hideCaptions(p: YTPlayer): void        // unloadModule('captions') + setOption('captions','track',{})，出错吞掉
  export function showCaptions(p: YTPlayer): void        // loadModule('captions') + setOption('captions','track',{languageCode:'en'})
  ```
- 规则：`createPlayer` 在 `host` 里面自己 `appendChild` 一个新的 div 再 `new YT.Player`（React 不管那个 div，iframe 换掉它才不会打架）；`playerVars`：`playsinline: 1`、`rel: 0`、`cc_lang_pref: 'en'`、`start`、`captions` 为 true 才加 `cc_load_policy: 1`。
- [ ] **Step 1:** 实作；`npm run build` 过（Task 7 才真的在画面上用到）。commit：`feat: YouTube 播放器包装`。

### Task 7: 播放器页（工具列、盲听、记一下、看到哪里）

**Files:**
- Create: `src/pages/Player.tsx`
- Modify: `src/pages/Watch.tsx`（换掉占位）

**Interfaces:**
- Consumes：Task 6 全部；Task 2 `playerError`；Task 3 `lineAt`；Task 4 `touchVideo`、`savePos`、`useStudyTimer`、`useSettings`、`useAi`；`validCapture`；`openWord`；`Sheet`；`useSyncStatus`。
- Produces：`export default function Player({ id, start, onBack }: { id: string; start?: number; onBack: () => void })`；Task 8 的 `<AiSubs>` 放在工具列下面（这个 task 先留位置），Player 要准备好它的 props：`videoId`、`title`、`duration`、`pos`、`playing`、`blind`、`seek(sec)`（`seekTo` + `playVideo`）、`pause()`、`onStopped()`（切到 `captions` 模式：`showCaptions`）。
- [ ] **Step 1: 播放器**：上方返回 + 标题（一行，播放器好了才有）；16:9 圆角的播放器。`captions = !(settings.aiSubs && ai?.key)`；好了以后：`captions` 为 false 就 `hideCaptions`；`touchVideo({ id, title, channel: author, duration, pos: start ?? 0 })`。每 250ms 读 `getCurrentTime`、`getPlayerState` 进 state。
- [ ] **Step 2: 存看到哪里**：在播时每 15 秒、和上次存的差 ≥ 5 秒才 `savePos`；暂停（state 2）和离开画面时也存。`useStudyTimer(true, playing)`。
- [ ] **Step 3: 工具列**：`⟲ 5s`（`seekTo(max(0, pos − 5))`）、`0.75× / 1× / 1.25×`（选中黑色）、`Blind` 开关（开：藏 AI 字幕 + `hideCaptions`，`captions` 模式下多一行小字 `YouTube 字幕关不掉的话，按影片上的 CC`；关：显示 AI 字幕，`captions` 模式下 `showCaptions`）、黑色主要按钮 `记一下`。
- [ ] **Step 4: 记一下**：按下记住 `t = pos`、`pauseVideo()`，打开 `Sheet`（title `记一下 · m:ss`）：输入框（`englishInput`，`validCapture` 的错误字照 Capture）、「那句话（选填）」先填 AI 字幕 `lineAt(lines, t)` 那一行；`Look up` → 关 Sheet、`openWord(text, { type: 'watch', videoId: id, title, sentence?, sec: max(0, t − 6), end: t + 1 })`。
- [ ] **Step 5: 出错和提示**：`onError` → `playerError(code)` + `Open in YouTube`（`https://www.youtube.com/watch?v=<id>&t=<秒>s`，新分页）；一开始就没网 → 不建播放器，显示 `没网，影片要连网才能看`。两个只出现一次的小提示（`localStorage`，读写都 try/catch，拿不到就每次都显示）：`iPhone 上先不要按全屏：全屏时看不到下面的字幕和「记一下」`；有 AI 字幕时 `影片上还有 YouTube 字幕的话，按影片上的 CC 关掉一次就好`。
- [ ] **Step 6:** 在电脑浏览器（`npm run dev`，她的账号）开一支影片：倒退、速度、记一下存词（单词库那个词的来源有 videoId、sec、end）、离开再进来从刚才的地方继续。`.preview` 截图。commit：`feat: 播放器、盲听、记一下、记住看到哪里`。

### Task 8: AI 字幕面板

**Files:**
- Create: `src/pages/Tappable.tsx`、`src/pages/AiSubs.tsx`
- Modify: `src/pages/Article.tsx`（改用 Tappable，行为不变）、`src/pages/Player.tsx`

**Interfaces:**
- Produces（`src/pages/Tappable.tsx`，从 Article 搬出来）：
  ```ts
  export function useLearning(): Set<string>   // 单词库里还没掌握的词的 vocabId，连变形（原本 Article 那段）
  export function Tappable({ text, learning, onWord }: { text: string; learning: Set<string>; onWord: (word: string, at: number, i: number, words: string[]) => void }): JSX.Element
  // at：字在 text 里的位置；i：第几个 word token；words：这段全部 word token
  ```
- Produces（`src/pages/AiSubs.tsx`）：
  ```ts
  export function useAiSubs(o: { videoId: string; duration: number; pos: number; playing: boolean; on: boolean; key?: string; online: boolean }): { lines: Line[]; busy: boolean; note?: string; stopped?: 'video' | 'today' }
  export default function AiSubs(props: { videoId: string; title: string; duration: number; pos: number; playing: boolean; blind: boolean; seek: (sec: number) => void; pause: () => void; onStopped: () => void }): JSX.Element
  ```
- Consumes：Task 3 `segsToFetch`、`transcribeSeg`、`nextStep`、`lineAt`、`clipFor`；Task 4 `useSubs`、`saveSegment`、`useSettings`/`saveSettings`；`phraseCandidates`；`openWord`；`GeminiError`。
- [ ] **Step 1: 搬 Tappable**：把 Article 的「正在学的字」那段和每个字的 `<span>` 搬成 `useLearning` + `Tappable`；Article 的点字改成 `onWord={(w, at, i, words) => openWord(w, { type: 'read', url, title, sentence: sentenceAt(p, at) }, undefined, phraseCandidates(words, i))}`。`.preview` 截文章页，跟改之前一样。
- [ ] **Step 2: `useAiSubs`**：`on && key && online && duration > 0` 才动。每 2 秒（用 ref 读最新的 `pos`、`playing`、字幕）：没有在跑、没在等、没停 → `segsToFetch(...)[0]`；有就 `transcribeSeg` → `saveSegment(videoId, seg, lines, 最新的 subs)`。出错 → `nextStep`：`wait` 记到那个时间才再试；`stop: 'video'` 这支影片不再试；`stop: 'today'` 记在模块变量（`dateKey(Date.now())`），今天所有影片都不再试。`note` 是 `show` 那句。
- [ ] **Step 3: `AiSubs` 画面**：
  - 标题 `AI subtitles` + 小字 `AI 听写，可能有错字或漏句` + 开关（`saveSettings({ aiSubs })`）。没 Gemini 钥匙：只显示 `在 Me 设定 Gemini 钥匙，就会有 AI 听写的字幕（免费）`。
  - 目前位置还没有字幕、正在跑 → `AI 正在听写这一段…（大约 10 秒）`；有 `note` 就显示。
  - 一行一行（卷动框 `max-h-[45dvh]`）：左边时间（`m:ss`，淡紫按钮 → `seek(t − 0.3)` 并播放），右边 `Tappable`（点字 → `pause()`、`openWord(w, { type: 'watch', videoId, title, sentence: line.text, ...clipFor(lines, i) }, undefined, phraseCandidates(words, wi))`）。`lineAt(lines, pos)` 那行底色 `bg-lav-soft`，并自动卷进框里（她自己卷动后 5 秒内不自动卷）。
  - `blind` 时整个列表换成 `盲听中 · 字幕藏起来了` + `Show` 按钮。
  - `stopped === 'video'` → 呼叫 `onStopped()`（Player 改成 `captions` 模式：`showCaptions`）。
- [ ] **Step 4:** Player 放进 `AiSubs`；关掉开关时 Player `showCaptions`、打开时 `hideCaptions`。
- [ ] **Step 5:** 电脑浏览器用她的账号开一支 vlog：第一段约 10 秒出来、跟着播突出那一行、点时间重播、点字查词存词（来源有那一行和 sec/end）、往后跳 5 分钟会从那里开始听写、暂停不往前听写、`subs/{id}` 存好后重新打开不再听写。commit：`feat: AI 字幕（边看边听写、点字查词、点一行重播）`。

### Task 9: 复习时播原声

**Files:**
- Create: `src/pages/Clip.tsx`
- Modify: `src/pages/Review.tsx`（`Details`）、`src/pages/WordSheet.tsx`

**Interfaces:**
- Produces：`export function ClipButton({ s }: { s: Source }): JSX.Element | null` —— `s.type === 'watch'`、有 `videoId`、有 `sec`、而且有网才显示。
- [ ] **Step 1: `Clip.tsx`**：按钮 `▶ 原声`（`bg-lav-soft`，旁边小字 `— <title>`）。按下：显示 16:9 的框、`createPlayer(..., { videoId, start: floor(sec), captions: false })`，好了就 `loadVideoById({ videoId, startSeconds: sec, endSeconds: end ?? sec + 7 })`；2.5 秒后还不是播放中 → `cueVideoById` 同样的参数，框下面写 `点影片播放`。再按一次重播。卸载时 `destroy()`。
- [ ] **Step 2:** `Review` 的 `Details` 在「她遇到这个词的那句话」下面加第一个 watch 来源的 `ClipButton`；`WordSheet` 的已存词条也加（`existing.sources` 里第一个 watch 来源）。
- [ ] **Step 3:** 用 Task 7 存的词，在电脑上复习到那张卡：按 `▶ 原声` 播那几秒自己停。commit：`feat: 复习时播影片原声`。

### Task 10: Home 的 Watch

**Files:**
- Modify: `src/pages/Home.tsx`、`src/App.tsx`

**Interfaces:**
- Consumes：Task 4 `useVideos`、`continueVideo`；`useDays`。
- [ ] **Step 1:** Today 清单顺序 Review → **Watch** → Read。Watch 那行：有 `continueVideo` → 标题（一行）+ `继续看 · 还剩 N 分钟`，点了 `onWatch({ id, start: pos })`；没有 → `Watch` + `找一支影片看`，点了 `onWatch()`；今天 `watch ≥ 5` → 打勾变淡、`今天看过影片了`。黑色「下一件」：Review 没做完是 Review；不然 Watch 没打勾是 Watch；不然 Read。
- [ ] **Step 2:** App：`onWatch(open?)` → `go('watch')` 并带 `open`。
- [ ] **Step 3:** `npm test`、build、`.preview` 截 Home（有继续看、找一支、打勾三种）。commit：`feat: Home 加 Watch（继续看）`。

### Task 11: 收尾、检查、合并、上线

- [ ] **Step 1:** `npm test`、`npm run build` 全过；320px 截图 Watch、Player、Me、Home、Review 的原声。
- [ ] **Step 2:** 文件：README（现在能用的加 Watch、资料放在哪加 `videos`、`subs`、`meta/youtube`、费用表加 YouTube Data API）；DEVELOPMENT.md（已完成；技术限制：YouTube 字幕关不掉要按 CC、Flash 常 503 已有备用、AI 字幕每段 3 分钟；备份没有影片清单和 AI 字幕；下一步：第 4 期 Speak）；设计文件 8.4 补上实际做法有不同的地方。
- [ ] **Step 3:** 整个分支请新的 reviewer 看；所有发现（包括小的）都修掉。
- [ ] **Step 4:** 合并 `phase3-watch` 到本地 `main`。
- [ ] **Step 5（要她同意）:** 问她要不要上线；同意才 push。
- [ ] **Step 6（和她一起）:** 在 Chrome 带她照 Me 的步骤建 YouTube 钥匙（她自己按、自己贴，钥匙不经过我们）；她在 iPhone 主画面打开：贴一个连结看、AI 字幕出来、点字存词、记一下、复习播原声。有问题记进 DEVELOPMENT.md 再修。
