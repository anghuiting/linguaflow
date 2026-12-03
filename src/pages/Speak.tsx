import { useRef, useState } from 'react'
import { IconBack, IconSpeaker } from '../icons'
import { levelById, UNITS, type Level as LevelData, type Unit } from '../lib/levels'
import { isUnlocked, nextLevel, unitDone, type SpeakProgress } from '../lib/speak'
import { speak } from '../lib/speech'
import { useSettings } from '../store/settings'
import { loadResume, useSpeak } from '../store/speak'
import { glass, Loading, useBack } from '../ui'
import { openWord } from './WordSheet'

export const stars = (n: number) => '★'.repeat(n) + '☆'.repeat(3 - n)

// Speak：口语闯关。一个单元一张卡，一关一行；下一关黑色、还没开的变淡。open：从 Home 点进来时直接打开那一关
export default function Speak({ open: initial }: { open?: string }) {
  const progress = useSpeak()
  const [open, setOpen] = useState<string | undefined>(initial)
  const [words, setWords] = useState<Unit | null>(null)
  // 打开关卡时卷到最上面；回清单时回到原来卷到的地方
  const listY = useRef(0)
  const back = () => {
    setOpen(undefined)
    setWords(null)
    requestAnimationFrame(() => scrollTo(0, listY.current))
  }
  useBack(back, !!open || !!words)
  const show = (f: () => void) => {
    listY.current = scrollY
    f()
    requestAnimationFrame(() => scrollTo(0, 0))
  }

  if (!progress) return <Loading />
  const level = open ? levelById(open) : undefined
  if (level && isUnlocked(level, progress)) return <LevelStub key={level.id} level={level} onBack={() => history.back()} />
  if (words) return <UnitWords unit={words} onBack={() => history.back()} />

  const next = nextLevel(progress)
  const resume = loadResume()?.level
  return (
    <div className="space-y-4">
      {UNITS.map((u) =>
        u.levels.length ? (
          <div key={u.n} className={glass + ' p-2'}>
            <UnitTitle unit={u} />
            <div className="space-y-1.5">
              {u.levels.map((l) => (
                <LevelRow key={l.id} level={l} progress={progress} next={next?.id === l.id} resume={resume === l.id} onOpen={() => show(() => setOpen(l.id))} />
              ))}
            </div>
            {unitDone(u.n, progress) && (
              <button onClick={() => show(() => setWords(u))} className="mt-2 w-full rounded-2xl bg-lav-soft px-3 py-2.5 text-sm font-semibold text-lav-deep active:opacity-60">
                Unit {u.n} words
              </button>
            )}
          </div>
        ) : (
          <div key={u.n} className={glass + ' p-2 opacity-50'}>
            <UnitTitle unit={u} hint="之后会有" />
          </div>
        ),
      )}
    </div>
  )
}

function UnitTitle({ unit, hint }: { unit: Unit; hint?: string }) {
  return (
    <div className="px-2 pt-1 pb-2">
      <p className="text-base font-semibold">
        Unit {unit.n} · {unit.title}
      </p>
      <p className="text-xs text-muted">
        {unit.zh}
        {hint && ` · ${hint}`}
      </p>
    </div>
  )
}

function LevelRow({ level, progress, next, resume, onOpen }: { level: LevelData; progress: SpeakProgress; next: boolean; resume: boolean; onOpen: () => void }) {
  const open = isUnlocked(level, progress)
  const best = progress[level.id]?.best ?? 0
  return (
    <button
      onClick={onOpen}
      disabled={!open}
      className={`flex w-full items-center gap-3 rounded-2xl px-3 py-2.5 text-left active:opacity-60 disabled:opacity-45 ${next ? 'bg-blk text-on-blk shadow-float' : 'bg-paper/60'}`}
    >
      <span className={`flex size-8 shrink-0 items-center justify-center rounded-xl text-sm font-semibold ${next ? 'bg-on-blk text-blk' : 'bg-lav-soft text-lav-deep'}`}>{level.boss ? 'B' : level.n}</span>
      <span className="min-w-0 flex-1">
        <span className="block truncate text-sm font-semibold">{level.title}</span>
        <span className={`block truncate text-xs ${next ? 'text-on-blk/70' : 'text-muted'}`}>
          {level.zh}
          {resume && ' · 继续上次的进度'}
        </span>
      </span>
      <span className={`shrink-0 text-sm tracking-wider ${next ? 'text-on-blk' : 'text-lav-deep'}`}>{open ? stars(best) : 'Locked'}</span>
    </button>
  )
}

// 单元通关后的单词大汇总：可以朗读，点了打开查词面板
function UnitWords({ unit, onBack }: { unit: Unit; onBack: () => void }) {
  const { accent } = useSettings()
  const title = `Unit ${unit.n} · ${unit.title}`
  return (
    <div className="space-y-4">
      <div className="flex items-center gap-2">
        <button onClick={onBack} aria-label="Back" className="flex size-9 shrink-0 items-center justify-center rounded-xl border border-glass-edge bg-glass active:opacity-60">
          <IconBack className="size-5" />
        </button>
        <p className="min-w-0 flex-1 truncate text-sm font-semibold">Unit {unit.n} words · {unit.levels.reduce((n, l) => n + l.words.length, 0)}</p>
      </div>
      {unit.levels
        .filter((l) => l.words.length)
        .map((l) => (
          <div key={l.id}>
            <p className="mb-2 px-1 text-xs font-semibold text-muted">
              {l.title} · {l.zh}
            </p>
            <div className={glass + ' divide-y divide-white/70'}>
              {l.words.map((w) => (
                <div key={w.text} className="flex items-center gap-2 px-4 py-2.5">
                  <button onClick={() => openWord(w.text, { type: 'speak', title, sentence: w.examples[0].en })} className="min-w-0 flex-1 text-left active:opacity-60">
                    <span className="block font-semibold">{w.text}</span>
                    <span className="block text-sm text-muted">{w.zh}</span>
                  </button>
                  <button onClick={() => speak(w.text, accent)} aria-label="Listen" className="flex size-9 items-center justify-center rounded-xl bg-lav-soft text-lav-deep active:opacity-60">
                    <IconSpeaker className="size-5" />
                  </button>
                </div>
              ))}
            </div>
          </div>
        ))}
    </div>
  )
}

// Task 8 换成真的关卡页
function LevelStub({ level, onBack }: { level: LevelData; onBack: () => void }) {
  return (
    <div className="flex items-center gap-2">
      <button onClick={onBack} aria-label="Back" className="flex size-9 shrink-0 items-center justify-center rounded-xl border border-glass-edge bg-glass active:opacity-60">
        <IconBack className="size-5" />
      </button>
      <p className="text-sm font-semibold">{level.title}</p>
    </div>
  )
}
