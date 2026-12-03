import { NAV_ICONS } from '../icons'
import type { NavPage } from '../types'
import { EmptyState } from '../ui'

// 还没做的模块：说清楚哪一期会做（按钮不能点了没反应，所以这里不放按钮）
const SOON: Partial<Record<NavPage | 'me', { title: string; hint: string }>> = {
  speak: { title: 'Speak is coming', hint: '第 4 期：口语闯关、AI 外教、纠错和跟读' },
}

export default function Soon({ page }: { page: 'speak' }) {
  const Icon = NAV_ICONS[page]
  const s = SOON[page]!
  return <EmptyState icon={<Icon className="size-6" />} title={s.title} hint={s.hint} />
}
