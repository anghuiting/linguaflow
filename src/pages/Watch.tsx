import { useRef, useState, type FormEvent } from 'react'
import { IconSearch, IconWatch } from '../icons'
import { clock } from '../lib/videoList'
import { linkProblem, searchVideos, thumbOf, videoIdOf, YoutubeError, type Hit } from '../lib/youtube'
import { useYoutube } from '../store/ai'
import { useSyncStatus } from '../store/core'
import { useVideos } from '../store/videos'
import type { Video } from '../types'
import { EmptyState, englishInput, field, glass, Loading, useBack } from '../ui'
import Player from './Player'

export type WatchOpen = { id: string; start?: number }

// 从上次看到的地方继续；快看完的从头
const resumeAt = (v: Video) => (v.pos < v.duration - 10 ? v.pos : 0)

// Watch：贴 YouTube 连结或搜索（有钥匙才能搜），看过的影片可以继续看。open：从 Home 点进来时直接打开那一支
export default function Watch({ open: initial }: { open?: WatchOpen }) {
  const videos = useVideos()
  const yt = useYoutube()
  const { online } = useSyncStatus()
  const [open, setOpen] = useState<WatchOpen | undefined>(initial)
  const [q, setQ] = useState('')
  const [hits, setHits] = useState<Hit[] | null>(null)
  const [state, setState] = useState<{ busy?: boolean; err?: string }>({})
  // 打开影片时卷到最上面；回列表时回到原来卷到的地方
  const listY = useRef(0)
  useBack(() => {
    setOpen(undefined)
    requestAnimationFrame(() => scrollTo(0, listY.current))
  }, !!open)
  const play = (o: WatchOpen) => {
    listY.current = scrollY
    setOpen(o)
    requestAnimationFrame(() => scrollTo(0, 0))
  }

  const resumeFor = (id: string) => {
    const v = videos?.find((x) => x.id === id)
    return v ? resumeAt(v) : undefined
  }

  if (open) return <Player key={open.id} id={open.id} start={open.start} onBack={() => history.back()} />

  async function submit(e: FormEvent) {
    e.preventDefault()
    const text = q.trim()
    if (!text || state.busy) return
    const v = videoIdOf(text)
    if (v) return play({ id: v.id, start: v.t ?? resumeFor(v.id) })
    const bad = linkProblem(text)
    if (bad) return setState({ err: bad })
    if (!yt?.key) return setState({ err: '这不是 YouTube 连结。想在这里搜索，去 Me 设定 YouTube 钥匙' })
    setState({ busy: true })
    try {
      setHits(await searchVideos(text, yt.key))
      setState({})
    } catch (x) {
      setState({ err: x instanceof YoutubeError ? x.message : '搜索失败，稍后再试' })
    }
  }

  return (
    <div className="space-y-4">
      {!online && <p className={glass + ' px-4 py-3 text-sm'}>没网，影片要连网才能看。</p>}

      <form onSubmit={submit} className="space-y-2">
        <div className="relative">
          <input className={field + ' pr-12'} placeholder="Paste a YouTube link or search" value={q} onChange={(e) => setQ(e.target.value)} enterKeyHint="search" aria-label="YouTube link or search" {...englishInput} />
          <button aria-label="Search" className="absolute top-1/2 right-2 flex size-9 -translate-y-1/2 items-center justify-center rounded-xl bg-blk text-on-blk active:opacity-60 disabled:opacity-40" disabled={!q.trim() || state.busy}>
            <IconSearch className="size-5" />
          </button>
        </div>
        {!yt?.key && !state.err && <p className="px-1 text-xs text-muted">在 YouTube App 按「分享 → 复制连结」，贴到这里。想在这里直接搜索，去 Me 设定 YouTube 钥匙。</p>}
        {state.busy && <p className="px-1 text-sm text-muted">搜索中…</p>}
        {state.err && <p className="px-1 text-sm text-bad">{state.err}</p>}
      </form>

      {hits && (
        <div>
          <p className="mb-2 px-1 text-xs font-semibold text-muted">Results</p>
          {hits.length === 0 ? (
            <p className={glass + ' px-4 py-3 text-sm text-muted'}>没有找到影片，换个说法试试。</p>
          ) : (
            <div className="space-y-2">
              {hits.map((h) => (
                <Row key={h.id} thumb={h.thumb} title={h.title} sub={`${h.channel} · ${clock(h.seconds)}`} onClick={() => play({ id: h.id, start: resumeFor(h.id) })} />
              ))}
            </div>
          )}
        </div>
      )}

      <div>
        <p className="mb-2 px-1 text-xs font-semibold text-muted">Recently watched</p>
        {!videos ? (
          <Loading />
        ) : videos.length === 0 ? (
          <EmptyState icon={<IconWatch className="size-6" />} title="还没看过影片" hint="贴一个 YouTube 连结开始" />
        ) : (
          <div className="space-y-2">
            {videos.map((v) => (
              <Row key={v.id} thumb={thumbOf(v.id)} title={v.title} sub={[v.channel, `看到 ${clock(v.pos)} / ${clock(v.duration)}`].filter(Boolean).join(' · ')} progress={v.duration ? v.pos / v.duration : 0} onClick={() => play({ id: v.id, start: resumeAt(v) })} />
            ))}
          </div>
        )}
      </div>
    </div>
  )
}

function Row({ thumb, title, sub, progress, onClick }: { thumb: string; title: string; sub: string; progress?: number; onClick: () => void }) {
  return (
    <button onClick={onClick} className={glass + ' flex w-full items-center gap-3 p-2 text-left active:opacity-60'}>
      <span className="relative aspect-video w-32 shrink-0 overflow-hidden rounded-xl bg-lav-soft">
        <img src={thumb} alt="" loading="lazy" className="size-full object-cover" />
        {progress !== undefined && (
          <span className="absolute inset-x-0 bottom-0 h-1 bg-blk/30">
            <span className="block h-full bg-lav" style={{ width: `${Math.min(100, progress * 100)}%` }} />
          </span>
        )}
      </span>
      <span className="min-w-0 flex-1">
        <span className="line-clamp-2 text-sm font-semibold">{title}</span>
        <span className="mt-0.5 block truncate text-xs text-muted">{sub}</span>
      </span>
    </button>
  )
}
