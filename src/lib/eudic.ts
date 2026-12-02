// 「用欧路查」：第 0 步在她 iPhone 上试过（2026-12-02），eudic://dict/ 和 eudic://x-callback-url/ 都打得开；设成 null 就改用「分享」面板
export const EUDIC_LINK: string | null = 'eudic://dict/{w}'

export function eudicHref(word: string, link: string | null = EUDIC_LINK): string | null {
  return link ? link.replace('{w}', encodeURIComponent(word)) : null
}

// 画面用：有连结就跳过去，没有就开分享面板；都不行时回 false（按钮不显示）
export const canOpenEudic = () => !!eudicHref('x') || (typeof navigator !== 'undefined' && !!navigator.share)
export function openEudic(word: string) {
  const href = eudicHref(word)
  if (href) location.href = href
  else navigator.share?.({ text: word }).catch(() => {})
}
