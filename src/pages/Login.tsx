import { signInWithEmailAndPassword } from 'firebase/auth'
import { useState, type FormEvent } from 'react'
import { auth } from '../firebase'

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
    <form onSubmit={submit} className="mx-auto mt-[18dvh] max-w-sm space-y-3 p-8">
      <h1 className="pb-3 text-3xl font-semibold">LinguaFlow</h1>
      <input type="email" placeholder="Email" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} required />
      <input type="password" placeholder="Password" autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} required />
      {err && <p className="text-sm">{err}</p>}
      <button disabled={busy}>Sign in</button>
    </form>
  )
}
