import { initializeApp } from 'firebase/app'
import { getAuth } from 'firebase/auth'
import { initializeFirestore, persistentLocalCache, persistentMultipleTabManager } from 'firebase/firestore'

// 这段配置本来就设计成放在网页代码里；数据靠 firestore.rules 里的规则保护
const config = {
  apiKey: 'AIzaSyBZANOvSViLs5X5hyXXGyFCm2gf2oAj2po',
  authDomain: 'linguaflow-a5100.firebaseapp.com',
  projectId: 'linguaflow-a5100',
  storageBucket: 'linguaflow-a5100.firebasestorage.app',
  messagingSenderId: '963242521032',
  appId: '1:963242521032:web:5e57269cf05d3eede6d0fd',
}

const app = initializeApp(config)
export const auth = getAuth(app)
// 数据缓存在本机：没网也能复习、记词，联网后自动同步
export const db = initializeFirestore(app, {
  localCache: persistentLocalCache({ tabManager: persistentMultipleTabManager() }),
})
