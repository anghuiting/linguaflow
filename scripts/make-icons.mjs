// 用法：node scripts/make-icons.mjs → public/ 的 icon-512.png、icon-192.png、apple-touch-icon.png、favicon.svg
// App 图标是 docs/mockups/2026-12-02-logo.html 的 C：紫到粉渐变底 + 白色圆滑波浪。
// 波浪置中、宽度约 40%（跟她选的样稿一样）。PNG 是整块方形（不留圆角）：iPhone 和 Android 会自己切成圆角；favicon 留 22% 圆角
import { execFileSync } from 'node:child_process'
import { mkdtempSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

const WAVE = 'M3.5 12.5c1.4-3.4 3.4-3.4 4.8 0s3.4 3.4 4.8 0 3.4-3.4 4.8 0'
const svg = (radius) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100">
  <defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#B9B0F0"/><stop offset="1" stop-color="#F4B3CB"/></linearGradient></defs>
  <rect width="100" height="100" rx="${radius}" fill="url(#g)"/>
  <g transform="translate(20.04 15) scale(2.8)"><path d="${WAVE}" fill="none" stroke="#fff" stroke-width="2.6" stroke-linecap="round"/></g>
</svg>`

const out = new URL('../public/', import.meta.url).pathname
writeFileSync(join(out, 'favicon.svg'), svg(22))

const chrome = '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'
const dir = mkdtempSync(join(tmpdir(), 'lf-icons-'))
for (const [name, size] of [['icon-512.png', 512], ['icon-192.png', 192], ['apple-touch-icon.png', 180]]) {
  const html = join(dir, `${size}.html`)
  writeFileSync(html, `<html><body style="margin:0">${svg(0).replace('<svg ', `<svg width="${size}" height="${size}" `)}</body></html>`)
  execFileSync(chrome, ['--headless=new', '--disable-gpu', `--user-data-dir=${join(dir, 'profile')}`, '--hide-scrollbars', `--window-size=${size},${size}`, `--screenshot=${join(out, name)}`, `file://${html}`], { stdio: 'ignore' })
  console.log(join(out, name))
}
