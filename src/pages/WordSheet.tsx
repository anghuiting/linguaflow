import { useEffect, useState, useSyncExternalStore } from 'react'
import { IconCheck, IconSpeaker } from '../icons'
import { lookup, type Example, type Lookup } from '../lib/dict'
import type { Expression } from '../lib/expressions'
import { REGISTER_ZH } from '../lib/expressions'
import { canOpenEudic, openEudic } from '../lib/eudic'
import { speak } from '../lib/speech'
import { isMastered } from '../lib/srs'
import { vocabId } from '../lib/vocab'
import { useSettings } from '../store/settings'
import { addFromSource, expressionFor, fillMeaning, removeEntry, saveEntry, useVocab } from '../store/vocab'
import type { Accent, Source, VocabEntry } from '../types'
import { btnGhost, btnPrimary, chip, field, glass, Loading, Sheet } from '../ui'
import { ClipButton } from './Clip'

// 查词面板：任何页面都可以叫 openWord('arrived', 来源) 打开（Words、以后的 Read、Watch 都用这一个）
// phrases：从文章点进来时，这个字前后可能组成的短语（figure out、give up），查得到的会显示成按钮
type Open = { text: string; source?: Omit<Source, 'at'>; examples?: Example[]; phrases?: string[] }
let current: Open | null = null
const listeners = new Set<() => void>()
const set = (o: Open | null) => {
  current = o
  listeners.forEach((l) => l())
}
export const openWord = (text: string, source?: Omit<Source, 'at'>, examples?: Example[], phrases?: string[]) => set({ text, source, examples, phrases })
const subscribe = (l: () => void) => {
  listeners.add(l)
  return () => {
    listeners.delete(l)
  }
}

export function WordSheetHost() {
  const open = useSyncExternalStore(subscribe, () => current)
  if (!open) return null
  return <WordSheet key={open.text} open={open} onClose={() => set(null)} onLookup={(text) => set({ ...open, text, phrases: undefined })} />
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
  // 口语表达书里的一条（under the weather、YOLO…）：词典没有，但书里有完整的意思、场合和对话
  const [x, setX] = useState<Expression | undefined>()
  const [saved, setSaved] = useState(false)
  // 查得到的短语（词典或口语表达书里有的）
  const [phrases, setPhrases] = useState<string[]>([])
  useEffect(() => {
    let alive = true
    Promise.all(
      (open.phrases ?? []).map(async (p) => {
        const [r, e] = await Promise.all([lookup(p), expressionFor(p)])
        return r.status === 'found' && r.entry.w.includes(' ') ? r.entry.w : e ? e.text : null
      }),
    ).then((l) => alive && setPhrases([...new Set(l.filter((x): x is string => !!x))]))
    return () => {
      alive = false
    }
  }, [open.phrases])

  useEffect(() => {
    let alive = true
    Promise.all([lookup(open.text), expressionFor(open.text)]).then(([r, e]) => {
      if (!alive) return
      setX(e)
      setRes(r)
    })
    // 打开时自动念一次
    speak(open.text, accent)
    return () => {
      alive = false
    }
  }, [open.text]) // eslint-disable-line react-hooks/exhaustive-deps

  const found = res?.status === 'found' ? res : undefined
  const word = x?.text ?? found?.entry.w ?? open.text.trim()
  // 已经存过的：用查到的字找；没网时存的是原本打的字（arrived），也找找看
  const existing = vocab?.find((e) => e.id === vocabId(word)) ?? vocab?.find((e) => e.id === vocabId(open.text))
  const examples = existing?.examples.length ? existing.examples : (open.examples ?? [])
  // 意思：已存的词自己的 → 口语表达书的 → 词典的
  const mine = existing?.zh.length ? existing : undefined
  const meaning = mine ?? (x ? { zh: [x.zh], en: [x.en] } : found?.entry)
  const ipa = found?.entry.ipa ?? existing?.ipa
  const register = existing?.register ?? x?.register
  const dialogue = existing?.dialogue ?? x?.dialogue
  const similar = existing?.similar ?? x?.similar
  const dated = existing?.dated ?? x?.dated
  // 单词库里从影片存的：可以播当时那几秒
  const clip = existing?.sources.find((s) => s.type === 'watch' && s.videoId && s.sec !== undefined)

  // 以前没网时存的（没有意思）：这次查到了就补上
  useEffect(() => {
    if (!existing || existing.zh.length) return
    if (x) fillMeaning(existing, [x.zh], [x.en])
    else if (found) fillMeaning(existing, found.entry.zh, found.entry.en, found.entry.ipa)
  }, [existing, x, found])

  // 从 Library、Home 打开、本来就在单词库的：没有新的来源可以加，不显示「存」
  const canSave = !existing || !!open.source
  function save() {
    const source = { type: 'capture', ...open.source, at: Date.now() } as Source
    addFromSource(word, source, found, examples, x)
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

          {phrases.length > 0 && (
            <div className="flex flex-wrap gap-2">
              {phrases.map((p) => (
                <button key={p} className={chip(false) + ' text-lav-deep'} onClick={() => onLookup(p)}>
                  Phrase: {p}
                </button>
              ))}
            </div>
          )}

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

          {!mine && !x && res.status === 'offline' && <p className={glass + ' p-4 text-sm'}>没网，连网后再查。现在也可以先存起来。</p>}
          {!mine && !x && res.status === 'missing' && (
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

          {register && (
            <p className="text-sm">
              <span className="rounded-lg bg-pink-soft px-2 py-0.5">{REGISTER_ZH[register]}</span>
              {dated && <span className="ml-2 text-muted">现在比较少人说了</span>}
            </p>
          )}
          {similar && similar.length > 0 && <p className="text-sm text-muted">相近说法：{similar.join('、')}</p>}
          {dialogue && (
            <div className={glass + ' space-y-1 p-4 text-sm'}>
              {dialogue.map((d, i) => (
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

          {clip && <ClipButton s={clip} />}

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

          {existing && <Note e={existing} />}

          <div className="flex gap-2 pt-1">
            {canSave && (
              <button className={btnPrimary + ' flex flex-1 items-center justify-center gap-1.5'} onClick={save} disabled={!vocab || saved}>
                {saved ? (
                  <>
                    <IconCheck className="size-5" /> Saved
                  </>
                ) : (
                  'Save'
                )}
              </button>
            )}
            {canOpenEudic() && (
              <button className={btnGhost + (canSave ? '' : ' flex-1')} onClick={() => openEudic(word)}>
                Eudic
              </button>
            )}
          </div>
        </div>
      )}
    </Sheet>
  )
}

// 自己的笔记：离开输入框时存
function Note({ e }: { e: VocabEntry }) {
  const [v, setV] = useState(e.note ?? '')
  const save = () => v.trim() !== (e.note ?? '') && saveEntry({ ...e, note: v.trim() || undefined, updatedAt: Date.now() }, e)
  return <textarea className={field + ' min-h-[72px] resize-none text-[15px]'} placeholder="My note（选填，例如在哪里听到、怎么记）" value={v} onChange={(x) => setV(x.target.value)} onBlur={save} aria-label="My note" />
}
