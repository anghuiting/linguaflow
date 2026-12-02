import { signInWithEmailAndPassword } from 'firebase/auth'
import { useState, type FormEvent } from 'react'
import { auth } from '../firebase'
import { Logo } from '../icons'
import { btnPrimary, field, glass } from '../ui'

export default function Login() {
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [err, setErr] = useState('')
  const [busy, setBusy] = useState(false)

  async function submit(e: FormEvent) {
    e.preventDefault()
    setBusy(true)
    setErr('')
    try {
      await signInWithEmailAndPassword(auth, email, password)
    } catch (e) {
      const code = (e as { code?: string }).code
      setErr(code === 'auth/network-request-failed' ? '连不上网络，请稍后再试' : '邮箱或密码不对')
    }
    setBusy(false)
  }

  return (
    <div className="px-4">
      <form onSubmit={submit} className={glass + ' mx-auto mt-[16dvh] max-w-sm space-y-3 p-7'}>
        <Logo size={52} />
        <h1 className="pt-3 pb-1 text-3xl font-semibold tracking-tight">LinguaFlow</h1>
        <p className="pb-3 text-sm text-muted">Your personal English learning companion</p>
        <input className={field} type="email" placeholder="Email" autoComplete="email" autoCapitalize="none" value={email} onChange={(e) => setEmail(e.target.value)} required />
        <input className={field} type="password" placeholder="Password" autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} required />
        {err && <p className="text-sm text-bad">{err}</p>}
        <button className={btnPrimary + ' w-full'} disabled={busy}>
          Sign in
        </button>
      </form>
    </div>
  )
}
