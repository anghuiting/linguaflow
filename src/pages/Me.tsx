import { signOut } from 'firebase/auth'
import { useEffect, useRef, useState } from 'react'
import { auth } from '../firebase'
import { IconSpeaker } from '../icons'
import { backupName, makeBackup } from '../lib/backup'
import { speak } from '../lib/speech'
import { SCHEMA_VERSION } from '../lib/version'
import { download } from '../store/core'
import { useDays } from '../store/days'
import { saveSettings, useSettings } from '../store/settings'
import { useKnown, useVocab } from '../store/vocab'
import type { Settings } from '../types'
import { btnGhost, chip, field, glass } from '../ui'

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

  function exportData() {
    const now = Date.now()
    download(makeBackup({ vocab: vocab ?? [], known: [...(known ?? [])], settings, days: days ?? {} }, now), backupName(now))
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

      <div className={glass + ' divide-y divide-white/70'}>
        <Row title="Export data" hint="下载一个备份档：全部的词、复习进度、设定、学习纪录">
          <button className={btnGhost + ' w-full'} onClick={exportData} disabled={!vocab || !known || !days}>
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
