import { IconBack } from '../icons'

// 播放器（Task 7 换成真的）
export default function Player({ id, onBack }: { id: string; start?: number; onBack: () => void }) {
  return (
    <div className="flex items-center gap-2">
      <button onClick={onBack} aria-label="Back" className="flex size-9 items-center justify-center rounded-xl border border-glass-edge bg-glass active:opacity-60">
        <IconBack className="size-5" />
      </button>
      <p className="text-sm text-muted">{id}</p>
    </div>
  )
}
