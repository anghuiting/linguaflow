import { signOut } from 'firebase/auth'
import { useEffect, useRef, useState } from 'react'
import { auth } from '../firebase'
import { IconSpeaker } from '../icons'
import { backupName, makeBackup } from '../lib/backup'
import { GeminiError, listModels, pickModel } from '../lib/gemini'
import { speak } from '../lib/speech'
import { SCHEMA_VERSION } from '../lib/version'
import { saveAi, saveYoutube, useAi, useYoutube } from '../store/ai'
import { checkYoutubeKey, YoutubeError } from '../lib/youtube'
import { download } from '../store/core'
import { useDays } from '../store/days'
import { saveSettings, useSettings } from '../store/settings'
import { speakBackup } from '../store/speak'
import { useKnown, useVocab } from '../store/vocab'
import type { Settings } from '../types'
import { btnGhost, btnPrimary, chip, field, glass } from '../ui'

function Row({ title, hint, children }: { title: string; hint?: string; children: React.ReactNode }) {
  return (
    <div className="px-4 py-3.5">
      <p className="font-semibold">{title}</p>
      {hint && <p className="mt-0.5 text-sm text-muted">{hint}</p>}
      <div className="mt-2.5">{children}</div>
    </div>
  )
}

export default function Me({ email, defaultName }: { email: string; defaultName: string }) {
  const settings = useSettings()
  const vocab = useVocab()
  const known = useKnown()
  const days = useDays()
  const [name, setName] = useState(settings.name ?? '')
  // 设定晚一点才读到（或别的设备改了）：没在打字时跟着更新
  const typing = useRef(false)
  useEffect(() => {
    if (!typing.current) setName(settings.name ?? '')
  }, [settings.name])
  const saveName = () => name.trim() !== (settings.name ?? '') && saveSettings({ name: name.trim() || undefined })

  // 口语的进度、错误、回答要另外读：一进来就先读好（iPhone 要在按下去的当下下载，不能按了才等资料）。
  // 读不到（没网又没存在手机里）也要能导出单词库
  const [spoken, setSpoken] = useState<Awaited<ReturnType<typeof speakBackup>> | null>(null)
  useEffect(() => {
    speakBackup()
      .catch(() => ({ speak: {}, mistakes: [], doubts: [], answers: [] }))
      .then(setSpoken)
  }, [])
  function exportData() {
    const now = Date.now()
    download(makeBackup({ vocab: vocab ?? [], known: [...(known ?? [])], settings, days: days ?? {}, ...spoken! }, now), backupName(now))
  }

  return (
    <div className="space-y-4">
      <div className={glass + ' divide-y divide-white/70'}>
        <Row title="Your name" hint="Home 上打招呼用">
          <input className={field} value={name} placeholder={defaultName} onChange={(e) => setName(e.target.value)} onFocus={() => (typing.current = true)} onBlur={() => { typing.current = false; saveName() }} aria-label="Your name" />
        </Row>
        <Row title="Daily goal" hint="每天想学几分钟">
          <div className="flex flex-wrap gap-2">
            {([15, 20, 30, 45] as Settings['dailyGoal'][]).map((m) => (
              <button key={m} className={chip(settings.dailyGoal === m)} onClick={() => saveSettings({ dailyGoal: m })}>
                {m} min
              </button>
            ))}
          </div>
        </Row>
        <Row title="New words per day" hint="每天从词书拿几个新词">
          <div className="flex flex-wrap gap-2">
            {[5, 10, 15, 20].map((n) => (
              <button key={n} className={chip(settings.newPerDay === n)} onClick={() => saveSettings({ newPerDay: n })}>
                {n}
              </button>
            ))}
          </div>
        </Row>
        <Row title="Accent" hint="自动朗读用哪一种口音（查词时两种都能听）">
          <div className="flex items-center gap-2">
            <button className={chip(settings.accent === 'us')} onClick={() => saveSettings({ accent: 'us' })}>
              American
            </button>
            <button className={chip(settings.accent === 'uk')} onClick={() => saveSettings({ accent: 'uk' })}>
              British
            </button>
            <button onClick={() => speak("I can't figure out what he's saying.", settings.accent)} aria-label="Try the voice" className="ml-auto flex size-9 items-center justify-center rounded-xl bg-lav-soft text-lav-deep active:opacity-60">
              <IconSpeaker className="size-5" />
            </button>
          </div>
        </Row>
      </div>

      <GeminiSetup />
      <YoutubeSetup />

      <div className={glass + ' divide-y divide-white/70'}>
        <Row title="Export data" hint="下载一个备份档：全部的词、复习进度、设定、学习纪录">
          <button className={btnGhost + ' w-full'} onClick={exportData} disabled={!vocab || !known || !days || !spoken}>
            Download backup
          </button>
        </Row>
        <Row title="Account" hint={email}>
          <button className="w-full rounded-2xl bg-pink-soft px-5 py-3 font-semibold text-bad active:opacity-60" onClick={() => confirm('确定要登出吗？') && signOut(auth)}>
            Sign out
          </button>
        </Row>
      </div>

      <p className="px-2 text-center text-xs leading-relaxed text-muted">
        词典：ECDICT（MIT） · 例句：Tatoeba（CC BY 2.0 FR） · 口语表达：LinguaFlow 自己写的
        <br />
        LinguaFlow · data v{SCHEMA_VERSION}
      </p>
    </div>
  )
}

// Gemini 钥匙：她自己在 AI Studio 建、自己贴；存之前先试一次，顺便选好模型
function GeminiSetup() {
  const ai = useAi()
  const [key, setKey] = useState('')
  const [state, setState] = useState<{ busy?: boolean; err?: string }>({})
  async function save() {
    setState({ busy: true })
    try {
      const model = pickModel(await listModels(key.trim()))
      if (!model) return setState({ err: '这把钥匙找不到可以用的免费模型' })
      saveAi({ key: key.trim(), model })
      setKey('')
      setState({})
    } catch (e) {
      setState({ err: e instanceof GeminiError ? e.message : '没办法确认这把钥匙，稍后再试' })
    }
  }
  return (
    <div className={glass + ' divide-y divide-white/70'}>
      <Row title="AI (Gemini)" hint="读新闻时「翻译这段」、看影片时的 AI 字幕都用它，以后练口语也会用到。免费。">
        {ai?.key ? (
          <div className="flex items-center gap-2">
            <p className="flex-1 text-sm">已设定 · {ai.model}</p>
            <button className="rounded-full bg-pink-soft px-3.5 py-1.5 text-sm text-bad active:opacity-60" onClick={() => confirm('删掉 Gemini 钥匙？「翻译这段」和 AI 字幕会先不能用。') && saveAi({})}>
              Remove
            </button>
          </div>
        ) : (
          <div className="space-y-2.5">
            <p className="text-sm leading-relaxed">
              1. 打开{' '}
              <a className="font-semibold text-lav-deep underline" href="https://aistudio.google.com/apikey" target="_blank" rel="noreferrer">
                aistudio.google.com/apikey
              </a>
              ，用你的 Google 账号按「Create API key」（建在没有绑信用卡的项目里，就不会被收费）
              <br />
              2. 复制那把钥匙，贴在下面
            </p>
            <input className={field} type="password" autoComplete="off" placeholder="Paste your API key" value={key} onChange={(e) => setKey(e.target.value)} aria-label="Gemini API key" />
            {state.err && <p className="text-sm text-bad">{state.err}</p>}
            <button className={btnPrimary + ' w-full'} onClick={save} disabled={!key.trim() || state.busy}>
              {state.busy ? 'Checking…' : 'Save'}
            </button>
            <p className="text-xs text-muted">免费版的 Google 可能会用你翻译的内容改进它的产品。</p>
          </div>
        )}
      </Row>
    </div>
  )
}

// YouTube 搜索的钥匙：她自己在 Google Cloud 建、自己贴；存之前先试一次（只用 1 单位的额度）
function YoutubeSetup() {
  const yt = useYoutube()
  const [key, setKey] = useState('')
  const [state, setState] = useState<{ busy?: boolean; err?: string }>({})
  async function save() {
    setState({ busy: true })
    try {
      await checkYoutubeKey(key.trim())
      saveYoutube({ key: key.trim() })
      setKey('')
      setState({})
    } catch (e) {
      setState({ err: e instanceof YoutubeError ? e.message : '没办法确认这把钥匙，稍后再试' })
    }
  }
  return (
    <div className={glass + ' divide-y divide-white/70'}>
      <Row title="YouTube search" hint="在 Watch 里直接搜索 YouTube。免费，每天大约 100 次。不设也可以贴连结看。">
        {yt?.key ? (
          <div className="flex items-center gap-2">
            <p className="flex-1 text-sm">已设定</p>
            <button className="rounded-full bg-pink-soft px-3.5 py-1.5 text-sm text-bad active:opacity-60" onClick={() => confirm('删掉 YouTube 钥匙？Watch 会先只能贴连结。') && saveYoutube({})}>
              Remove
            </button>
          </div>
        ) : (
          <div className="space-y-2.5">
            <p className="text-sm leading-relaxed">
              1. 打开{' '}
              <a className="font-semibold text-lav-deep underline" href="https://console.cloud.google.com/" target="_blank" rel="noreferrer">
                console.cloud.google.com
              </a>
              ，上面选你建 Gemini 钥匙的那个项目（没有绑信用卡的）
              <br />
              2. 搜索「YouTube Data API v3」→ 按「启用」
              <br />
              3. 左边「凭证」→「建立凭证」→「API 金钥」
              <br />
              4. 按那把钥匙：「应用程式限制」选「网站」，加上 https://anghuiting.github.io/* ；「API 限制」只勾「YouTube Data API v3」→ 储存
              <br />
              5. 复制钥匙，贴在下面
            </p>
            <input className={field} type="password" autoComplete="off" placeholder="Paste your API key" value={key} onChange={(e) => setKey(e.target.value)} aria-label="YouTube API key" />
            {state.err && <p className="text-sm text-bad">{state.err}</p>}
            <button className={btnPrimary + ' w-full'} onClick={save} disabled={!key.trim() || state.busy}>
              {state.busy ? 'Checking…' : 'Save'}
            </button>
          </div>
        )}
      </Row>
    </div>
  )
}
