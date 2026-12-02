# LinguaFlow

个人英文学习 App，做成 PWA：手机上添加到主屏幕后像普通 App 一样用，电脑上直接用浏览器打开。

目标：看英文剧、YouTube 能听懂，开口能直接说。所有模块（Words、Read、Watch、Speak）共用同一个单词库和同一套复习。设计见 `docs/2026-12-02-linguaflow-design.md`，开发进度见 `DEVELOPMENT.md`。

## 现在能用的（第 1 期）

- **Words**：三本词书（American Expressions 169 条、IELTS、TOEFL），先「过筛」把认识的划掉；每天复习（选择题、自己想、打字、例句填空），答错的这一轮会再出现；随手记（看剧时听到不会的打进来查）；单词库搜索和筛选。
- **查词**：词典整本在 App 里（查过的字母会存起来，之后没网也能查），有美式 / 英式发音、「用欧路查」。
- **Home**：今日目标（分钟）、连续天数、今天要复习的、每日一句口语。
- **Me**：称呼、每日目标、每天新词数、口音、导出备份、登出。

## 用到的东西

| 部分 | 用什么 | 费用 |
|---|---|---|
| 网页 | React + Vite + Tailwind，放在 GitHub Pages | 免费 |
| 资料和登入 | Firebase（Firestore + Authentication），Spark 免费方案 | 免费 |
| 词典 | ECDICT（MIT），`scripts/build-dict.mjs` 产生 `public/dict/` | 免费 |
| 例句 | Tatoeba（CC BY 2.0 FR），每句保留出处 | 免费 |

没有付费服务，没有自己的域名。

## 资料放在哪

都在 `users/{uid}/` 底下（规则见 `firestore.rules`，只有自己读写得到）：

- `vocab/{vocabId}`：单词库，每个词一份（所有模块共用）；`vocabId` 是小写、弯引号换成直的英文再编码
- `meta/settings`：设定；`meta/known`：过筛时认识的词
- `days/{YYYY-MM}`：每天的学习分钟、复习数、新学数

## 重新产生词典

原始资料下载到 `scripts/.cache/`（网址写在 `scripts/build-dict.mjs` 开头），然后 `node scripts/build-dict.mjs`。全部字母档要在 12 MB 以内。

## 备份

Me → Export data 下载一个 JSON 档（全部的词、复习进度、设定、学习纪录），带 `app: 'linguaflow'` 和 `schemaVersion`。
