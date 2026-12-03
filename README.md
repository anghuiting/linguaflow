# LinguaFlow

个人英文学习 App，做成 PWA：手机上添加到主屏幕后像普通 App 一样用，电脑上直接用浏览器打开。

目标：看英文剧、YouTube 能听懂，开口能直接说。所有模块（Words、Read、Watch、Speak）共用同一个单词库和同一套复习。设计见 `docs/2026-12-02-linguaflow-design.md`，开发进度见 `DEVELOPMENT.md`。

## 现在能用的（第 1～3 期、第 4 期的第一段）

- **Words**：三本词书（American Expressions 169 条、IELTS、TOEFL），先「过筛」把认识的划掉；每天复习（选择题、自己想、打字、例句填空），答错的这一轮会再出现；随手记（看剧时听到不会的打进来查）；单词库搜索和筛选。
- **查词**：词典整本在 App 里（查过的字母会存起来，之后没网也能查），有美式 / 英式发音、「用欧路查」。
- **Read**（第 2 期）：每 6 小时自动更新的 BBC、CNN、NPR 新闻（最近 3 天），点任何一个字都能查、存词连同那一句和文章连结，看不懂的段落可以用 Gemini 翻译。
- **Watch**（第 3 期）：贴 YouTube 连结或搜索（要在 Me 设 YouTube 钥匙），在 App 里播；倒退 5 秒、0.75 / 1 / 1.25 倍速、盲听；「记一下」把听到的词连同影片和秒数存起来。有 Gemini 钥匙时边看边产生 **AI 字幕**（一行一行在影片下面，点字查词、点时间重播）。从影片存的词，复习时可以播当时那几秒。
- **Speak**（第 4 期第一段）：口语闯关 Unit 1 旅行（机场、酒店、外出吃饭、交通、Boss 行李不见了）。每关先背新词、小考全对才进对话；外教问 5 题（会朗读），打字或用说的回答（麦克风，说的字先放进框里，可以改了再送出），错的一定要改对；有 Gemini 钥匙由 AI 检查，没有就用 LanguageTool 检查 + 照参考答案打（画面上写「预设对话，不是 AI」）。两星以上过关、开下一关；新词自动进单词库；做到一半离开，回来接着做（记在这台设备）。
- **Home**：今日目标（分钟）、连续天数、今天要复习的、继续看没看完的影片、今天比较容易的一篇新闻、口语的下一关、每日一句口语。
- **Me**：称呼、每日目标、每天新词数、口音、Gemini 钥匙、YouTube 钥匙、导出备份、登出。

## 用到的东西

| 部分 | 用什么 | 费用 |
|---|---|---|
| 网页 | React + Vite + Tailwind，放在 GitHub Pages | 免费 |
| 资料和登入 | Firebase（Firestore + Authentication），Spark 免费方案 | 免费 |
| 词典 | ECDICT（MIT），`scripts/build-dict.mjs` 产生 `public/dict/` | 免费 |
| 例句 | Tatoeba（CC BY 2.0 FR），每句保留出处 | 免费 |
| 新闻 | GitHub Actions 排程（`scripts/news.mjs`），写进自己的 Firestore | 免费 |
| 翻译、AI 字幕 | Gemini 免费额度，用自己的钥匙（太忙时自动换模型） | 免费 |
| 影片 | YouTube 官方嵌入播放器；搜索用 YouTube Data API（自己的钥匙，每天约 100 次） | 免费 |
| 口语检查 | Gemini（有钥匙时）；没有时用 LanguageTool 公开接口（不用钥匙，每分钟约 20 次） | 免费 |
| 口语关卡 | 自己写的，在 `src/lib/unit1.ts` | 免费 |

没有付费服务，没有自己的域名。

## 资料放在哪

都在 `users/{uid}/` 底下（规则见 `firestore.rules`，只有自己读写得到）：

- `vocab/{vocabId}`：单词库，每个词一份（所有模块共用）；`vocabId` 是小写、弯引号换成直的英文再编码
- `meta/settings`：设定；`meta/known`：过筛时认识的词
- `days/{YYYY-MM}`：每天的学习分钟、复习数、新学数、读完几篇、看影片几分钟、口语过了几关
- `news/{id}`：新闻（排程写的，4 天后自动删掉，收藏的留着；全文只在这里，不进仓库；拿不到全文的只存摘要和连结）
- `meta/ai`：Gemini 钥匙和模型；`meta/youtube`：YouTube 搜索的钥匙
- `videos/{videoId}`：看过的影片（标题、频道、长度、看到哪里）
- `subs/{videoId}`：AI 字幕（`lines` 一行一行、`segs` 听写好的段，每段 3 分钟）；只在这里，不进仓库
- `meta/speak`：口语闯关进度（每关最好的星星、打过几次、第一次两星以上的时间）
- `mistakes/{id}`：口语被纠正的错误（原句、正确句、更地道的说法、类别、哪一关哪一题）；`doubts/{id}`：按了「我觉得没错」的句子；`answers/{id}`：每题的回答（第一次的、改好的）
- 做到一半的关卡：只记在这台设备（localStorage `lf-level-<uid>`）

## 重新产生词典

原始资料下载到 `scripts/.cache/`（网址写在 `scripts/build-dict.mjs` 开头），然后 `node scripts/build-dict.mjs`。全部字母档要在 12 MB 以内。

## 备份

Me → Export data 下载一个 JSON 档（全部的词、复习进度、设定、学习纪录、口语的进度、错误、有疑问的句子、每题的回答），带 `app: 'linguaflow'` 和 `schemaVersion`。看过的影片清单和 AI 字幕不在备份里（字幕可以重新听写；词的来源里已经记着影片和秒数）。

## 新闻排程

`.github/workflows/news.yml` 每 6 小时跑 `scripts/news.mjs`。要两样设定：Secret `FIREBASE_SERVICE_ACCOUNT`（Firebase 后台 Service accounts 产生的钥匙 JSON）和 variable `LF_UID`（她的账号 uid）。本机检查：`node scripts/news.mjs --dry --show`（不写资料库，印出标题、难度和前三段）。
