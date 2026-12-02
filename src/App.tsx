// 第 1 期的第一步：只有 logo 和名字，确认部署流程通了（登入和导航在后面的步骤加上）
export default function App() {
  return (
    <main className="flex min-h-dvh flex-col items-center justify-center gap-4">
      <img src={`${import.meta.env.BASE_URL}favicon.svg`} alt="" className="size-20" />
      <h1 className="text-2xl font-semibold tracking-tight">LinguaFlow</h1>
    </main>
  )
}
