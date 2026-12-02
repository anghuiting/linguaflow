import { useRef, useState } from 'react'
import { IconRead } from '../icons'
import { SOURCES, type SourceId } from '../lib/feeds'
import { filterNews, visibleNews } from '../lib/newsList'
import { useNews } from '../store/news'
import type { Level, News } from '../types'
import { chip, EmptyState, glass, Loading, useBack } from '../ui'
import Article from './Article'

const DAY = 86_400_000
const dayLabel = (ms: number, now: number) => {
  const d = Math.round((new Date(now).setHours(0, 0, 0, 0) - new Date(ms).setHours(0, 0, 0, 0)) / DAY)
  return d === 0 ? 'Today' : d === 1 ? 'Yesterday' : new Date(ms).toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' })
}
const ago = (ms: number, now: number) => {
  const h = Math.floor((now - ms) / 3_600_000)
  return h < 1 ? 'just now' : h === 1 ? '1 hour ago' : `${h} hours ago`
}

// Read：每天的 BBC、CNN、NPR（排程每 6 小时更新）。open：从 Home 点进来时直接打开那一篇
export default function Read({ open: initial }: { open?: string }) {
  const all = useNews()
  const [open, setOpen] = useState<string | undefined>(initial)
  const [source, setSource] = useState<SourceId | 'all'>('all')
  const [level, setLevel] = useState<Level | 'all'>('all')
  const [saved, setSaved] = useState(false)
  // 打开文章时卷到最上面；回列表时回到原来卷到的地方
  const listY = useRef(0)
  useBack(() => {
    setOpen(undefined)
    requestAnimationFrame(() => scrollTo(0, listY.current))
  }, !!open)
  const openArticle = (id: string) => {
    listY.current = scrollY
    setOpen(id)
    requestAnimationFrame(() => scrollTo(0, 0))
  }

  if (!all) return <Loading />
  const article = open && all.find((n) => n.id === open)
  if (article) return <Article n={article} onBack={() => history.back()} />

  const now = Date.now()
  const list = filterNews(visibleNews(all, now), { source, level, saved })
  const latest = Math.max(0, ...all.map((n) => n.fetchedAt))
  const groups: [string, News[]][] = []
  for (const n of list) {
    const label = dayLabel(n.published, now)
    const g = groups.at(-1)
    if (g?.[0] === label) g[1].push(n)
    else groups.push([label, [n]])
  }

  return (
    <div className="space-y-3">
      <div className="-mx-4 flex gap-2 overflow-x-auto px-4 pb-1 [scrollbar-width:none]">
        {(['all', 'bbc', 'cnn', 'npr'] as const).map((s) => (
          <button key={s} className={chip(source === s)} onClick={() => setSource(s)}>
            {s === 'all' ? 'All' : SOURCES[s].name}
          </button>
        ))}
        <button className={chip(saved)} onClick={() => setSaved(!saved)}>
          Saved
        </button>
      </div>
      <div className="-mx-4 flex gap-2 overflow-x-auto px-4 pb-1 [scrollbar-width:none]">
        {(['all', 'B1', 'B2', 'C1'] as const).map((l) => (
          <button key={l} className={chip(level === l)} onClick={() => setLevel(l)}>
            {l === 'all' ? 'All levels' : l}
          </button>
        ))}
      </div>
      {latest > 0 && <p className="px-1 text-xs text-muted">Updated {ago(latest, now)} · 每 6 小时自动更新</p>}

      {list.length === 0 ? (
        <EmptyState icon={<IconRead className="size-6" />} title="No news here" hint={all.length ? '换个筛选看看' : '还没有新闻。每 6 小时会自动更新'} />
      ) : (
        groups.map(([label, items]) => (
          <div key={label}>
            <p className="mt-2 mb-2 px-1 text-xs font-semibold text-muted">{label}</p>
            <div className="space-y-2">
              {items.map((n) => (
                <button key={n.id} onClick={() => openArticle(n.id)} className={glass + ` block w-full p-4 text-left active:opacity-60 ${n.readAt ? 'opacity-55' : ''}`}>
                  <p className="text-[11px] font-semibold tracking-wide text-lav-deep uppercase">
                    {SOURCES[n.source].name}
                    {n.saved && <span className="ml-2 text-muted normal-case">· Saved</span>}
                  </p>
                  <p className="mt-1 line-clamp-2 font-semibold">{n.title}</p>
                  <p className="mt-1 text-xs text-muted">
                    {n.partial ? 'Summary only' : `${n.level} · ${n.minutes} min`}
                    {n.readAt ? ' · Read' : ''}
                  </p>
                </button>
              ))}
            </div>
          </div>
        ))
      )}
    </div>
  )
}
