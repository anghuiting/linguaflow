// 「用欧路查」：第 0 步在她手机上试出来的连结格式（打不开欧路的话是 null，改用手机的「分享」面板选欧路）
export const EUDIC_LINK: string | null = null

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
