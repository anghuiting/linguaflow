# 原始指令 2：LinguaFlow 完整产品需求

使用者在 2026-12-02 贴来的原文，照抄保留（同时贴来的还有一段英文开场指令，要求先做架构规划、用 React/TS/Vite/Tailwind、免费、不要多余后台、手机优先、所有模块共用同一个单词库、不要一次生成整个 App）。

**和设计文件冲突的地方，以设计文件为准。** 主要差别列在最后。

---

# LinguaFlow
## 个人英语学习系统 — 完整产品需求及开发指令

**Product Name:** LinguaFlow  
**Tagline:** Your Personal English Learning Companion  
**Product Type:** Personal English Learning Web App  
**Starting English Level:** B1 (CEFR)  
**Primary Goal:** Improve Reading, Listening, Speaking and Vocabulary  
**Budget:** Free / No Paid API Dependencies  
**Platform:** Responsive Web App + PWA  
**Target User:** Single User (Personal Use)

---

# PART 1 — 产品定位

## 1.1 产品愿景

LinguaFlow 是一个个人英语学习系统，目标是帮助使用者长期提升英语能力。

它不是简单的背单词 App，也不是考试练习网站。

它需要整合：

1. Reading — 英文阅读
2. Listening — 英文听力
3. Speaking — 英文口语
4. Vocabulary — 单词及表达积累
5. Explore — 英文内容探索
6. Progress — 学习进度与成长记录
7. Home — 每日学习管理

最重要的产品原则：

**所有学习模块必须互相连接，让学到的英语能够真正转化为实际表达能力。**

例如：

阅读一篇文章 → 学习新单词 → 加入词汇库 → 听相关主题的对话 → 与 AI 或预设对话系统讨论同一个主题 → 记录学习成果。

不要让每个模块成为互不相关的独立功能。

## 1.2 目标与学习程度

目前英语水平约为 B1。

系统需要支持三个学习难度：

- B1：日常交流、基础表达、常见词汇。
- B2：更自然的表达、复杂句子、深入讨论。
- C1：进阶词汇、复杂文章、专业交流。

初始默认难度为 B1。

未来允许使用者调整难度。

## 1.3 学习内容范围

内容需要覆盖：

- Daily Life
- Daily Conversation
- Short Stories
- Workplace English
- Social Situations
- Travel English
- Entertainment
- Technology
- Psychology
- Business
- World News
- Culture
- Personal Development

---

# PART 2 — 产品功能架构

主要导航：

1. Home
2. Reading
3. Listening
4. Speaking
5. Vocabulary
6. Explore
7. Progress
8. Settings

所有模块通过统一的数据层连接。

---

# PART 3 — 功能详细需求

## 3.1 HOME — 每日学习面板

首页是整个 App 的学习中心。

需要展示：

### A. Daily Learning Goal

- 每日学习目标。
- 可设置 15、20、30 或 45 分钟。
- 显示今日完成时间。
- 显示学习任务完成情况。

### B. Today's Learning Plan

每天可以安排不同的学习任务：

- Reading Practice
- Listening Practice
- Speaking Practice
- Vocabulary Review

每个任务需要有：

- 任务名称
- 预计时间
- 完成状态
- 开始学习入口

### C. Daily Learning Content

展示：

- Word of the Day
- Expression of the Day
- Today's Recommended Article
- Today's Speaking Question

### D. Learning Statistics

展示：

- Current Learning Streak
- Total Learning Days
- Weekly Learning Time
- Vocabulary Collected
- Articles Completed
- Speaking Sessions

首页需要简洁、直观，不要堆积过多数据。

---

## 3.2 READING — 英文阅读

### A. 内容分类

- Daily Life
- Stories
- Conversation
- Workplace
- News
- Culture
- Technology
- Psychology

### B. 难度分类

- B1
- B2
- C1

每篇文章需要标注难度、主题、预计阅读时间及发布日期（适用时）。

### C. 阅读页面

提供：

- 英文文章
- 段落排版
- 中文翻译显示 / 隐藏
- 点击单词查看解释
- 重点词汇标记
- 收藏文章
- 阅读进度

默认优先显示英文，避免使用者过度依赖中文翻译。

### D. Vocabulary Interaction

点击文章中的单词或短语，可以查看：

- English Definition
- Chinese Meaning
- Part of Speech
- Example Sentence
- Related Expressions

可以直接加入个人 Vocabulary。

### E. Reading Comprehension

每篇文章可以附带：

- Multiple Choice
- True / False
- Short Answer
- Vocabulary Questions

完成后显示答案、解释及正确率。

### F. Reading Summary

阅读完成后展示：

- Key Points
- Important Vocabulary
- Useful Expressions
- Comprehension Result

---

## 3.3 LISTENING — 英文听力

### A. 内容分类

- Daily Conversations
- Short Stories
- Workplace Dialogues
- Interviews
- News
- Lifestyle
- Travel
- Culture

### B. 音频播放器

提供：

- Play / Pause
- Replay
- Playback Speed: 0.75x / 1x / 1.25x / 1.5x
- Progress Bar
- Current Time
- Total Duration

### C. Transcript

- 显示 / 隐藏英文字幕。
- 显示 / 隐藏中文翻译。
- 支持逐句阅读。
- 点击句子可以重复播放（在音频素材支持时间戳时）。
- 点击生词查看解释。

### D. Listening Practice Modes

1. Listen & Understand
2. Listen & Fill
3. Listen & Choose
4. Shadowing

### E. Shadowing

使用者听完一句英文后，可以跟着朗读。

支持：

- 重播句子。
- 显示原文。
- 浏览器语音录音。
- 保存练习记录。

注意：不要在没有专门语音分析能力时，假装能够准确评分发音。

---

## 3.4 SPEAKING — 英文口语

这是整个 App 的核心模块之一。

目标是帮助使用者自然地进行英文交流。

### A. Free Conversation

自由主题对话：

- Daily Life
- Hobbies
- Movies
- Food
- Travel
- Relationships
- Technology
- Personal Experiences

系统提供一个问题，然后根据回答继续追问。

### B. Roleplay

模拟真实场景：

- Ordering Food
- Hotel Check-in
- Shopping
- Asking for Directions
- Making Complaints
- Talking to Colleagues
- Attending Meetings
- Job Interviews
- Making Appointments

### C. Topic Discussion

深入讨论不同主题：

- Social Media
- Work-Life Balance
- Technology
- Relationships
- Education
- Environment
- Personal Development

### D. Storytelling

练习讲述个人经历：

- A Memorable Experience
- A Difficult Decision
- Something Unexpected
- A Funny Situation
- A Personal Achievement

### E. Conversation Interface

支持：

- 文字输入
- 麦克风语音输入
- AI / 预设对话回复
- 对话历史
- 重播对话语音
- 结束练习

### F. 两种练习模式

**Fluency Mode**

让使用者完整表达，不要每句话都立即纠正。

结束对话后再提供反馈。

**Correction Mode**

在适当时机提供语法及表达纠正。

### G. Conversation Feedback

每次练习结束后，生成：

- Grammar Corrections
- Vocabulary Suggestions
- Natural Expressions
- Sentence Improvements
- Common Mistakes
- Suggested Follow-up Practice

同时保存：

- Original Answer
- Corrected Answer
- Improved Natural Version

### H. 免费技术要求

第一版不得依赖付费 LLM API。

优先使用：

- Web Speech API
- SpeechRecognition（浏览器支持时）
- SpeechSynthesis
- 预设对话内容
- 情境分支逻辑
- 本地反馈规则

必须提供文字输入作为语音输入的备用方案。

必须明确区分预设对话与真正的 AI 自由对话，不得把预设逻辑包装成真正的 AI。

---

## 3.5 VOCABULARY — 个人词汇库

这是所有学习模块共享的核心数据库。

### A. 分类

- Words
- Phrases
- Idioms
- Collocations
- Expressions
- My Mistakes

### B. 每个词条保存：

- English Word / Phrase
- IPA
- Part of Speech
- English Definition
- Chinese Meaning
- Example Sentences
- Synonyms
- Related Expressions
- Source
- Personal Notes
- Date Added
- Mastery Level
- Next Review Date

IPA 没有可靠资料时不要自行编造。

### C. Vocabulary 来源

词汇可以来自：

- Reading
- Listening
- Speaking
- Explore
- Manual Input

需要记录词汇来源。

### D. Spaced Repetition

建立间隔复习系统。

复习选项：

- Again
- Hard
- Good
- Easy

根据复习表现调整下次复习时间。

### E. Vocabulary Practice

提供：

- English → Chinese
- Chinese → English
- Fill in the Blank
- Multiple Choice
- Example Sentence Practice
- Expression Recall

重点是 Active Recall，而不只是反复查看词义。

### F. Vocabulary Dashboard

显示：

- Total Words
- New Words
- Learning
- Due for Review
- Mastered

---

## 3.6 EXPLORE — 内容探索

提供一个可以发现新学习内容的中心。

分类：

- Daily Life
- Lifestyle
- Technology
- Psychology
- Entertainment
- Business
- World News
- Culture
- Travel
- Personal Development

支持：

- B1 / B2 / C1 筛选
- 主题筛选
- 内容搜索
- 收藏
- 阅读历史

News 需要保存原始来源、发布日期和链接。

第一版可以采用：

- 手动导入文章
- 自行制作学习内容
- 合法公开的 RSS 内容

不要未经授权复制受版权保护的整篇新闻。

---

## 3.7 PROGRESS — 学习进度

需要记录实际学习成果。

### A. Reading Statistics

- Articles Completed
- Reading Time
- Comprehension Accuracy

### B. Listening Statistics

- Listening Sessions
- Listening Time
- Exercise Accuracy

### C. Speaking Statistics

- Conversation Sessions
- Speaking Duration
- Topics Practiced
- Expressions Used

### D. Vocabulary Statistics

- Words Collected
- Words Reviewed
- Words Mastered
- Review Accuracy

### E. Learning Journal

每周生成学习总结：

- 本周完成了什么？
- 学到了哪些新词汇？
- 经常出现哪些语法错误？
- 哪些主题表达比较困难？
- 下周建议练习什么？

### F. My English Mistakes

记录反复出现的错误。

例如：

Incorrect: He go to work.

Correct: He goes to work.

记录错误类别：

- Grammar
- Tenses
- Prepositions
- Word Choice
- Sentence Structure
- Natural Expression

不要只记录错误，还需要提供针对性的练习。

---

## 3.8 SETTINGS

提供：

- Current English Level
- Daily Learning Goal
- Preferred Difficulty
- Chinese Translation Toggle
- Default Speaking Mode
- Speech Settings
- Theme Settings
- Data Export
- Data Import
- Reset Learning Data

必须在删除学习数据前提供确认。

---

# PART 4 — 特别功能

## 4.1 Shared Learning System

这是整个产品最重要的设计原则。

所有模块必须共用数据。

例如：

Reading 学到一个词：
→ Vocabulary 保存词条。
→ Progress 记录新增词汇。
→ Spaced Repetition 安排复习。
→ Speaking 可以推荐使用该词。
→ Learning Journal 记录学习成果。

禁止每个模块独立建立重复的词汇数据。

## 4.2 Expression Bank

建立专门的自然英语表达库。

例如：

普通表达：
I am very tired.

更自然的表达：
I'm exhausted.

普通表达：
I don't know.

更自然的表达：
I'm not entirely sure.

每个表达保存：

- Original Expression
- Natural Alternative
- Chinese Meaning
- Context
- Example Sentence

## 4.3 Speak Again

允许使用者重新回答以前练习过的问题。

比较：

- Original Answer
- Previous Corrections
- Current Answer
- New Improvements

用于观察长期口语成长。

---

# PART 5 — 技术架构

## 5.1 技术选型

优先采用免费技术：

Frontend:
- React
- TypeScript
- Vite

UI:
- Tailwind CSS
- Reusable Components

Database:
- IndexedDB
- Firebase Firestore（可选云同步）

Hosting:
- GitHub Pages

Browser APIs:
- Web Speech API
- SpeechRecognition
- SpeechSynthesis
- MediaRecorder

PWA:
- Web App Manifest
- Service Worker

## 5.2 数据管理原则

第一版采用 Local-first Architecture。

优先保存数据在本地 IndexedDB。

如果未来启用 Firebase 同步：

- 必须有清晰的用户身份验证。
- 必须配置 Firestore Security Rules。
- 必须考虑数据冲突。
- 不得把 Firebase 管理密钥放在前端。

不要为了使用 Firebase 而让 App 在没有网络时无法使用。

## 5.3 建议数据库实体

- UserSettings
- Articles
- ListeningMaterials
- Conversations
- ConversationSessions
- Vocabulary
- Exercises
- LearningHistory
- Mistakes
- Favorites
- DailyPlans
- LearningJournal

请先定义完整 TypeScript Interfaces。

所有实体需要统一 ID、创建时间及必要的更新时间。

## 5.4 项目文件结构

请根据模块化原则设计，建议参考：

```
src/
  components/
    common/
    layout/
    learning/

  pages/
    Home/
    Reading/
    Listening/
    Speaking/
    Vocabulary/
    Explore/
    Progress/
    Settings/

  features/
    speech/
    conversation/
    vocabulary/
    review/
    learning-plan/

  services/
    database/
    firebase/
    speech/

  data/
  hooks/
  types/
  utils/
  styles/
```

不要为了完全符合这个示例而牺牲实际架构的合理性。

---

# PART 6 — UI / UX 设计规范

## 6.1 设计方向

采用：

Modern Editorial Learning Workspace

整体风格：

- 简洁
- 优雅
- 温暖
- 现代
- 适合长时间学习
- 不幼稚
- 不过度游戏化

## 6.2 配色

主背景：
Warm Cream / Off-white

辅助颜色：
Sage Green

强调颜色：
Muted Orange

正文：
Dark Charcoal

次要文字：
Muted Grey

请建立统一的 Design Tokens，不要在每个组件中随意使用不同颜色。

## 6.3 Layout

Desktop:

- 左侧 Sidebar
- 右侧 Main Content
- 清晰的内容层级

Mobile:

- Bottom Navigation
- 适合触控的按钮
- 适合手机阅读的文章排版
- 适合手机使用的语音界面

## 6.4 UI 质量要求

- 统一的字体和间距。
- 统一按钮和卡片风格。
- Loading State。
- Empty State。
- Error State。
- Responsive Design。
- 不要使用大量无意义的动画。
- 不要让页面看起来像未经设计的管理后台。
- 不要只做静态页面。

---

# PART 7 — 开发路线图

必须分阶段实施。

## Phase 1 — Foundation

- 初始化项目
- 建立基础架构
- 建立 Design System
- 完成导航
- 完成 Dashboard UI
- 定义 TypeScript Models
- 建立 IndexedDB
- 建立 PWA 基础

验收：所有页面可以正常导航，基础数据可以保存和读取。

## Phase 2 — Learning Content

- Reading
- Listening
- Explore
- Vocabulary
- 收藏
- 生词管理
- 阅读理解
- 听力练习

验收：内容可以实际学习，词汇可以跨模块保存。

## Phase 3 — Speaking

- Conversation Interface
- Roleplay
- Topic Discussion
- Storytelling
- Speech Recognition
- Speech Synthesis
- Conversation Branching
- Practice Feedback
- Conversation History

验收：可以完成一整次口语练习并保存记录。

## Phase 4 — Learning Intelligence

- Daily Learning Plan
- Spaced Repetition
- My English Mistakes
- Expression Bank
- Speak Again
- Progress Dashboard
- Learning Journal

验收：所有模块的学习记录可以正确汇总。

## Phase 5 — Polish & Deployment

- Mobile Optimization
- Offline Support
- Backup / Restore
- Browser Compatibility
- Data Integrity Testing
- GitHub Pages Deployment
- Final QA

验收：核心功能可以稳定使用，刷新页面后学习记录不会丢失。

---

# PART 8 — 开发规范

1. 不要一次性生成整个 App。
2. 每个阶段完成后先测试，再继续。
3. 不要随意重写已经正常运行的模块。
4. 不要删除已有功能来解决其他模块的问题。
5. 所有可点击的按钮必须有实际功能。
6. 所有表单必须有验证。
7. 所有重要数据必须能够持久保存。
8. 不允许随意复制数据库结构。
9. 不允许将付费 API 当成免费功能。
10. 不允许在前端暴露秘密密钥。
11. 必须考虑移动端及浏览器兼容性。
12. 必须提供必要的错误处理。
13. 必须保留已有数据。
14. 每次开发后更新 DEVELOPMENT.md。

DEVELOPMENT.md 需要记录：

- 已完成的功能
- 尚未完成的功能
- 已知问题
- 技术限制
- 当前开发阶段
- 下一步开发任务

每次开发结束后，向我说明：

- 本次完成了什么
- 修改了哪些文件
- 哪些功能可以测试
- 是否存在问题
- 下一步建议

---

# PART 9 — 当前任务：Architecture Proposal

（略：要求先交架构提案、等确认才开始 Phase 1。这一步已由设计文件 + 之后的实施计划取代。）

---

## 和设计文件的主要差别（以设计文件为准）

- 导航：8 项 → 5 个只有图标的按钮（Home / Watch / Read / Speak / Words），进度和设置从头像进去。Explore 不单独做，Read 的新闻和 Watch 的 YouTube 搜索就是"探索"。
- Listening：内容来源是 YouTube（她自己搜）而不是自制音频素材。
- Reading：来源是 BBC / CNN / VOA 每日新闻，不是分类好的自制文章。
- Speaking：加入第一份指令的闯关；有 Gemini 免费额度时是真 AI，没有时退回预设 + LanguageTool + 「拿去问 AI」。
- 配色：不是米白 + 鼠尾草绿 + 橙，而是设计文件第 7 节（淡紫粉渐变、白卡片、黑色选中）。
- 资料：Firestore + 本机缓存（跟 mylife 一样），不是 IndexedDB 为主、Firebase 选用。
- 起始程度：小测验是 A2～B1，不是 B1。
- 不做写作、考试题型。
- PART 8 的开发规范照样遵守（包括 DEVELOPMENT.md 和每次结束后的说明）。
