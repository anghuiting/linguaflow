import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { registerSW } from 'virtual:pwa-register'
import App from './App'
import './index.css'

// iPhone 的 Safari 要有 touchstart 监听，按下去时 :active 的样式才会出现（按钮按下变淡）
document.addEventListener('touchstart', () => {}, { passive: true })

// 有新版时自动换：打开 App、从背景切回来时看有没有新版，有的话下载好就自动刷新一次
registerSW({
  immediate: true,
  onRegisteredSW(_, r) {
    if (r) document.addEventListener('visibilitychange', () => document.visibilityState === 'visible' && r.update().catch(() => {}))
  },
})

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
)
