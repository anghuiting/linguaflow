import { useEffect, useState, useSyncExternalStore } from 'react'
import { IconCheck, IconSpeaker } from '../icons'
import { lookup, type Example, type Lookup } from '../lib/dict'
import { REGISTER_ZH } from '../lib/expressions'
import { canOpenEudic, openEudic } from '../lib/eudic'
import { speak } from '../lib/speech'
import { isMastered } from '../lib/srs'
import { vocabId } from '../lib/vocab'
import { useSettings } from '../store/settings'
import { addFromSource, removeEntry, saveEntry, useVocab } from '../store/vocab'
import type { Accent, Source, VocabEntry } from '../types'
import { btnGhost, btnPrimary, chip, glass, Loading, Sheet } from '../ui'

// 查词面板：任何页面都可以叫 openWord('arrived', 来源) 打开（Words、以后的 Read、Watch 都用这一个）
type Open = { text: string; source?: Omit<Source, 'at'>; examples?: Example[] }
let current: Open | null = null
const listeners = new Set<() => void>()
const set = (o: Open | null) => {
  current = o
  listeners.forEach((l) => l())
}
export const openWord = (text: string, source?: Omit<Source, 'at'>, examples?: Example[]) => set({ text, source, examples })
const subscribe = (l: () => void) => {
  listeners.add(l)
  return () => {
    listeners.delete(l)
  }
}

export function WordSheetHost() {
  const open = useSyncExternalStore(subscribe, () => current)
  if (!open) return null
  return <WordSheet key={open.text} open={open} onClose={() => set(null)} onLookup={(text) => set({ ...open, text })} />
}

function SpeakButtons({ text }: { text: string }) {
  return (
    <div className="flex gap-1.5">
      {(['us', 'uk'] as Accent[]).map((a) => (
        <button key={a} onClick={() => speak(text, a)} aria-label={a === 'us' ? 'American pronunciation' : 'British pronunciation'} className="flex items-center gap-1 rounded-xl bg-lav-soft px-2.5 py-1.5 text-xs font-semibold text-lav-deep uppercase active:opacity-60">
          <IconSpeaker className="size-4" />
          {a}
        </button>
      ))}
    </div>
  )
}

const status = (e: VocabEntry) => (e.srs.state === 'new' ? '还没学' : isMastered(e.srs) ? '已掌握' : '学习中')

function WordSheet({ open, onClose, onLookup }: { open: Open; onClose: () => void; onLookup: (text: string) => void }) {
  const { accent } = useSettings()
  const vocab = useVocab()
  const [res, setRes] = useState<Lookup | null>(null)
  const [saved, setSaved] = useState(false)

  useEffect(() => {
    let alive = true
    lookup(open.text).then((r) => alive && setRes(r))
    // 打开时自动念一次
    speak(open.text, accent)
    return () => {
      alive = false
    }
  }, [open.text]) // eslint-disable-line react-hooks/exhaustive-deps

  const found = res?.status === 'found' ? res : undefined
  const word = found?.entry.w ?? open.text.trim()
  const existing = vocab?.find((e) => e.id === vocabId(word))
  const examples = existing?.examples.length ? existing.examples : (open.examples ?? [])
  // 已经存过、有自己的意思（口语表达、以前存的）：先显示它的；没有才用词典的
  const mine = existing?.zh.length ? existing : undefined
  const meaning = mine ?? found?.entry
  const ipa = found?.entry.ipa ?? existing?.ipa

  function save() {
    const source = { type: 'capture', ...open.source, at: Date.now() } as Source
    addFromSource(word, source, found, examples)
    // 以前没网时存的（没有中文意思），这次查到了就补上
    if (existing && !existing.zh.length && found) {
      const filled = { ...existing, zh: found.entry.zh, en: found.entry.en, ...(found.entry.ipa ? { ipa: found.entry.ipa } : {}), updatedAt: Date.now() }
      saveEntry(filled, existing)
    }
    setSaved(true)
  }

  return (
    <Sheet onClose={onClose}>
      {!res ? (
        <Loading />
      ) : (
        <div className="space-y-4">
          <div className="flex items-start gap-3">
            <div className="min-w-0 flex-1">
              <p className="text-3xl font-semibold tracking-tight break-words">{word}</p>
              <p className="mt-1 text-sm text-muted">
                {ipa && <span className="mr-2">/{ipa}/</span>}
                {found?.entry.pos && <span>{found.entry.pos}.</span>}
              </p>
            </div>
            <SpeakButtons text={word} />
          </div>

          {meaning && (
            <div className={glass + ' space-y-1.5 p-4'}>
              {meaning.zh.map((z) => (
                <p key={z}>{z}</p>
              ))}
              {meaning.en.map((e) => (
                <p key={e} className="text-sm text-muted">
                  {e}
                </p>
              ))}
              {found?.lemma && (
                <button className={chip(false) + ' mt-2'} onClick={() => onLookup(found.lemma!.w)}>
                  原形：{found.lemma.w}
                </button>
              )}
            </div>
          )}

          {!mine && res.status === 'offline' && <p className={glass + ' p-4 text-sm'}>没网，连网后再查。现在也可以先存起来。</p>}
          {!mine && res.status === 'missing' && (
            <div className={glass + ' p-4'}>
              <p className="text-sm">词典里没有这个。</p>
              {res.suggestions.length > 0 && (
                <>
                  <p className="mt-2 text-xs text-muted">你是不是要找：</p>
                  <div className="mt-2 flex flex-wrap gap-2">
                    {res.suggestions.map((s) => (
                      <button key={s} className={chip(false)} onClick={() => onLookup(s)}>
                        {s}
                      </button>
                    ))}
                  </div>
                </>
              )}
            </div>
          )}

          {existing?.register && (
            <p className="text-sm">
              <span className="rounded-lg bg-pink-soft px-2 py-0.5">{REGISTER_ZH[existing.register]}</span>
            </p>
          )}
          {existing?.dialogue && (
            <div className={glass + ' space-y-1 p-4 text-sm'}>
              {existing.dialogue.map((d, i) => (
                <p key={i}>
                  <span className="mr-2 font-semibold text-lav-deep">{d.who}</span>
                  {d.line}
                </p>
              ))}
            </div>
          )}
          {examples.slice(0, 2).map((x) => (
            <button key={x.en} onClick={() => speak(x.en, accent)} className={glass + ' block w-full p-4 text-left active:opacity-60'}>
              <p className="text-[15px]">{x.en}</p>
              {x.zh && <p className="mt-1 text-sm text-muted">{x.zh}</p>}
            </button>
          ))}
          {open.source?.sentence && !examples.some((x) => x.en === open.source?.sentence) && <p className={glass + ' p-4 text-[15px]'}>{open.source.sentence}</p>}

          {existing && (
            <div className="flex items-center gap-2 text-sm text-muted">
              <span className="flex-1">
                已在单词库 · 来源 {existing.sources.length} 个 · {status(existing)}
              </span>
              <button
                className="text-bad active:opacity-60"
                onClick={() => {
                  if (!confirm(`从单词库删掉「${existing.text}」？复习纪录也会一起删掉。`)) return
                  removeEntry(existing.id)
                  onClose()
                }}
              >
                Remove
              </button>
            </div>
          )}

          <div className="flex gap-2 pt-1">
            <button className={btnPrimary + ' flex flex-1 items-center justify-center gap-1.5'} onClick={save} disabled={!vocab || saved}>
              {saved ? (
                <>
                  <IconCheck className="size-5" /> Saved
                </>
              ) : (
                'Save'
              )}
            </button>
            {canOpenEudic() && (
              <button className={btnGhost} onClick={() => openEudic(word)}>
                Eudic
              </button>
            )}
          </div>
        </div>
      )}
    </Sheet>
  )
}
