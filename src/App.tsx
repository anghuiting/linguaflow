import { onAuthStateChanged, type User } from 'firebase/auth'
import { useEffect, useState } from 'react'
import { auth } from './firebase'
import Login from './pages/Login'

export default function App() {
  // undefined：还不知道有没有登入（不先闪一下登入画面）
  const [user, setUser] = useState<User | null | undefined>(undefined)
  useEffect(() => onAuthStateChanged(auth, setUser), [])
  if (user === undefined) return null
  if (!user) return <Login />
  return <p className="p-8">Signed in as {user.email}</p>
}
