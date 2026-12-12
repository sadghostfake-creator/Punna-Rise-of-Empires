import { useEffect, useState } from 'react'
import type { FormEvent } from 'react'
import {
  ArrowLeft, ArrowRight, CheckCircle2, ChevronDown, Crown, Eye, EyeOff,
  KeyRound, LockKeyhole, Mail, Phone, ShieldCheck, Sparkles, UserRound, X, Map, Crown as CrownIcon,
  Castle, Swords, ScrollText, FlaskConical, Users, LogOut, Globe2, Compass,
} from 'lucide-react'
import { FacebookAuthProvider, GoogleAuthProvider, getAuth, signInWithPopup } from 'firebase/auth'
import { initializeApp, getApps } from 'firebase/app'

type ModalMode = 'login' | 'register' | 'otp' | 'reset' | 'resetOtp'
type Notice = { kind: 'error' | 'success' | 'info'; text: string } | null
type PlayerProfile = { id: number | string; username: string; displayName: string; phoneVerified: boolean; accountType: 'punna' | 'social'; createdAt: string }
type PlayerEmpire = { id: number | string; empireName: string; emblem: string; government: string; createdAt: string }

const firebaseConfig = {
  apiKey: import.meta.env.VITE_FIREBASE_API_KEY,
  authDomain: import.meta.env.VITE_FIREBASE_AUTH_DOMAIN,
  projectId: import.meta.env.VITE_FIREBASE_PROJECT_ID,
  appId: import.meta.env.VITE_FIREBASE_APP_ID,
}
const firebaseReady = Object.values(firebaseConfig).every(Boolean)

function getFirebaseAuth() {
  if (!firebaseReady) throw new Error('Google/Facebook chưa được cấu hình. Anh cần thêm thông tin Firebase vào biến môi trường trước khi bật đăng nhập thật.')
  const app = getApps().length ? getApps()[0] : initializeApp(firebaseConfig)
  return getAuth(app)
}

function GoogleMark() {
  return <svg viewBox="0 0 48 48" aria-hidden="true"><path fill="#EA4335" d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5Z"/><path fill="#4285F4" d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.88c-.58 2.96-2.25 5.47-4.73 7.16l7.62 5.91c4.45-4.1 7.21-10.15 7.21-17.54Z"/><path fill="#FBBC05" d="M10.53 28.59A14.4 14.4 0 0 1 9.75 24c0-1.59.27-3.13.76-4.59l-7.98-6.2A23.9 23.9 0 0 0 0 24c0 3.88.93 7.55 2.56 10.78l7.97-6.19Z"/><path fill="#34A853" d="M24 48c6.48 0 11.93-2.13 15.9-5.91l-7.62-5.91c-2.12 1.42-4.84 2.27-8.28 2.27-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48Z"/></svg>
}

function FacebookMark() {
  return <svg viewBox="0 0 40 40" aria-hidden="true"><circle cx="20" cy="20" r="20" fill="#1877F2"/><path fill="#fff" d="M22.3 33V21.8h3.8l.57-4.4H22.3v-2.8c0-1.27.35-2.14 2.18-2.14h2.33V8.52c-.4-.05-1.78-.17-3.38-.17-3.35 0-5.64 2.05-5.64 5.81v3.24h-3.8v4.4h3.8V33h4.51Z"/></svg>
}

function WorldScreen({ profile, onLogout }: { profile: PlayerProfile; onLogout: () => void }) {
  const [empire, setEmpire] = useState<PlayerEmpire | null>(null)
  const [empireLoaded, setEmpireLoaded] = useState(false)
  const [showSetup, setShowSetup] = useState(false)
  const [savingEmpire, setSavingEmpire] = useState(false)
  const [tab, setTab] = useState<'world' | 'empire' | 'profile'>('world')
  const [empireName, setEmpireName] = useState('')
  const [government, setGovernment] = useState('Feudal Monarchy')
  const [flag, setFlag] = useState('🏰')
  const [notice, setNotice] = useState('')

  useEffect(() => {
    let active = true
    fetch('/api/game/empire', { credentials: 'include' })
      .then(async (response) => {
        const data = await response.json().catch(() => ({})) as { empire?: PlayerEmpire | null; message?: string }
        if (!response.ok) throw new Error(data.message || 'Không thể tải dữ liệu đế quốc từ máy chủ.')
        if (!active) return
        setEmpire(data.empire || null)
        if (!data.empire) setShowSetup(true)
      })
      .catch((error) => { if (active) setNotice(error instanceof Error ? error.message : 'Không thể kết nối máy chủ đế quốc.') })
      .finally(() => { if (active) setEmpireLoaded(true) })
    return () => { active = false }
  }, [])

  const finishSetup = async () => {
    if (empireName.trim().length < 3) { setNotice('Tên đế quốc cần có ít nhất 3 ký tự.'); return }
    setSavingEmpire(true)
    setNotice('')
    try {
      const response = await fetch('/api/game/empire', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({ empireName: empireName.trim(), emblem: flag, government }),
      })
      const data = await response.json().catch(() => ({})) as { empire?: PlayerEmpire; message?: string }
      if (!response.ok) throw new Error(data.message || 'Không thể lưu đế quốc.')
      if (data.empire) setEmpire(data.empire)
      setShowSetup(false)
      setTab('world')
      setNotice(data.message || 'Đế quốc đã được lưu trên máy chủ.')
    } catch (error) {
      setNotice(error instanceof Error ? error.message : 'Không thể lưu đế quốc. Hãy thử lại.')
    } finally { setSavingEmpire(false) }
  }
  const nav = [
    { id: 'world' as const, label: 'Bản đồ thế giới', icon: Globe2 },
    { id: 'empire' as const, label: 'Đế quốc của tôi', icon: Castle },
    { id: 'profile' as const, label: 'Hồ sơ người chơi', icon: UserRound },
  ]
  return <div className="game-shell">
    <header className="game-topbar"><div className="game-brand"><span className="game-brand-crest"><CrownIcon size={19}/></span><span>PUNNA <b>RISE OF EMPIRES</b></span></div><div className="game-top-right"><span className="world-live"><i/> WORLD PREVIEW</span><button className="game-user" onClick={() => setTab('profile')}><UserRound size={16}/>{profile.displayName}<ChevronDown size={14}/></button></div></header>
    <aside className="game-sidebar"><div className="sidebar-caption">THE REALM</div>{nav.map(item => <button key={item.id} className={`side-link ${tab===item.id?'active':''}`} onClick={()=>setTab(item.id)}><item.icon size={17}/>{item.label}</button>)}<div className="sidebar-separator"/><div className="sidebar-caption">COMING SYSTEMS</div><div className="side-disabled"><Swords size={16}/> Quân đội</div><div className="side-disabled"><ScrollText size={16}/> Ngoại giao</div><div className="side-disabled"><FlaskConical size={16}/> Nghiên cứu</div><div className="side-disabled"><Users size={16}/> Dân cư</div><div className="sidebar-bottom"><button className="side-link" onClick={onLogout}><LogOut size={16}/> Đăng xuất</button></div></aside>
    <main className="game-main">
      {tab==='world' && <>
        <div className="game-heading"><div><div className="game-eyebrow">ONE SHARED PERSISTENT WORLD</div><h1>Bản đồ thế giới</h1><p>Khám phá địa hình và những vùng lãnh thổ trong thế giới PUNNA.</p></div><div className="world-coordinates"><Compass size={16}/> WORLD MAP · PREVIEW</div></div>
        <div className="map-frame"><div className="map-toolbar"><span><Map size={15}/> THẾ GIỚI ĐÃ BIẾT</span><span className="map-zoom">−　100%　＋</span></div><div className="world-map-art"><svg viewBox="0 0 1100 650" role="img" aria-label="Bản xem trước bản đồ địa hình PUNNA"><defs><linearGradient id="land" x1="0" y1="0" x2="1" y2="1"><stop stopColor="#53694a"/><stop offset=".55" stopColor="#66734b"/><stop offset="1" stopColor="#394d3e"/></linearGradient><linearGradient id="sea" x1="0" y1="0" x2="0" y2="1"><stop stopColor="#203c49"/><stop offset="1" stopColor="#122832"/></linearGradient><pattern id="forest" width="34" height="30" patternUnits="userSpaceOnUse"><path d="M8 25 15 8 22 25Z" fill="#243d30" opacity=".8"/><path d="M24 28 29 16 34 28Z" fill="#304b36" opacity=".7"/></pattern><pattern id="gridmap" width="55" height="55" patternUnits="userSpaceOnUse"><path d="M55 0H0V55" fill="none" stroke="#d8c99a" strokeOpacity=".07"/></pattern></defs><rect width="1100" height="650" fill="url(#sea)"/><path d="M0 105 110 76 205 95 265 63 362 94 430 70 525 115 604 88 710 125 786 95 878 123 975 85 1100 112V650H0Z" fill="#203b45"/><path d="M-20 174 82 132 170 153 225 122 310 154 390 127 472 166 542 145 613 185 689 154 762 179 846 145 925 176 1007 142 1125 181 1110 535 1045 560 965 536 884 575 807 552 720 590 633 558 545 585 452 555 359 590 270 552 174 575 90 535 -20 560Z" fill="url(#land)" stroke="#a8a078" strokeOpacity=".6" strokeWidth="3"/><path d="M-20 174 82 132 170 153 225 122 310 154 390 127 472 166 542 145 613 185 689 154 762 179 846 145 925 176 1007 142 1125 181 1110 535 1045 560 965 536 884 575 807 552 720 590 633 558 545 585 452 555 359 590 270 552 174 575 90 535 -20 560Z" fill="url(#forest)" opacity=".65"/><path d="M65 205 135 180 195 214 243 190 280 227 235 270 175 264 120 286 73 254Z" fill="#8a8a62" opacity=".8"/><path d="M490 170 548 145 600 179 630 228 595 266 548 247 510 215Z" fill="#a39b72" opacity=".85"/><path d="M785 186 845 160 908 190 930 230 890 267 832 248 800 220Z" fill="#8b9169"/><path d="M330 160Q390 235 355 310T430 440T390 560" fill="none" stroke="#6fa6a2" strokeWidth="13" opacity=".8"/><path d="M700 180Q670 255 735 325T780 485" fill="none" stroke="#75a9a4" strokeWidth="10" opacity=".72"/><path d="M70 350Q180 310 285 350T480 350T680 370T900 345" fill="none" stroke="#c5ad7a" strokeWidth="5" strokeDasharray="12 9" opacity=".65"/><path d="M150 450 215 400 285 420 330 480 275 530 190 515Z" fill="#8b8060" opacity=".8"/><path d="M610 420 680 380 765 415 790 485 735 525 650 505Z" fill="#8c8863" opacity=".85"/><path d="M0 0H1100V650H0Z" fill="url(#gridmap)"/><g fill="#c7c3a1" stroke="#263a31" strokeWidth="3"><path d="m165 165 20-37 21 37-21-10Z"/><path d="m204 181 24-45 25 45-25-12Z"/><path d="m245 168 18-32 19 32-19-9Z"/><path d="m520 165 23-42 24 42-24-11Z"/><path d="m558 183 26-49 27 49-27-13Z"/><path d="m596 195 18-34 20 34-20-10Z"/><path d="m830 172 22-40 23 40-23-11Z"/><path d="m870 190 20-36 21 36-21-10Z"/></g><g fill="#d6bd80" stroke="#352b1c" strokeWidth="2"><circle cx="430" cy="350" r="13"/><circle cx="740" cy="430" r="11"/><circle cx="910" cy="310" r="10"/></g><g fill="#f3dfb0" fontFamily="Georgia" fontSize="18" letterSpacing="3"><text x="390" y="390">THE WESTERN REACH</text><text x="680" y="470">GREENLANDS</text><text x="845" y="285">EASTERN MARCH</text></g></svg><div className="map-compass">N<br/><span>✦</span></div><div className="map-scale">━━━ 100 km</div></div><div className="map-legend"><span><i className="legend-land"/> Địa hình tự nhiên</span><span><i className="legend-water"/> Sông & biển</span><span><i className="legend-road"/> Tuyến đường</span></div></div>
        <div className="map-bottom-grid"><div className="info-tile"><span className="tile-icon"><Globe2 size={18}/></span><div><b>Thế giới chung</b><small>Một máy chủ cho tất cả người chơi</small></div></div><div className="info-tile"><span className="tile-icon"><Castle size={18}/></span><div><b>{empire?'Đế quốc đã khởi tạo':empireLoaded?'Chưa có đế quốc':'Đang tải dữ liệu...'}</b><small>{empire?empire.empireName:'Hoàn tất thiết lập để bắt đầu'}</small></div></div><div className="info-tile"><span className="tile-icon"><ShieldCheck size={18}/></span><div><b>Trạng thái tài khoản</b><small>Đã đăng nhập · {profile.username}</small></div></div></div>
      </>}
      {tab==='empire' && <div className="content-panel"><div className="game-eyebrow">YOUR REALM</div><h1>Đế quốc của tôi</h1>{empire?<><div className="empire-banner"><div className="empire-flag">{empire.emblem}</div><div><h2>{empire.empireName}</h2><p>{empire.government} · Giai đoạn khởi đầu</p></div></div><div className="empty-state-grid"><div><b>Chưa có lãnh thổ</b><small>Dữ liệu lãnh thổ sẽ được kết nối với máy chủ thế giới.</small></div><div><b>Chưa có dân số</b><small>Dân cư sẽ được tạo khi hệ thống khởi tạo lãnh thổ hoạt động.</small></div><div><b>Chưa có công trình</b><small>Người chơi sẽ tự xây dựng khu định cư.</small></div></div></>:<div className="empty-state"><Castle size={35}/><h2>Chưa thành lập đế quốc</h2><p>Hoàn tất bước khởi tạo để chọn tên và thể chế cho đế quốc của anh.</p><button className="gold-action" onClick={()=>setShowSetup(true)}>THÀNH LẬP ĐẾ QUỐC</button></div>}</div>}
      {tab==='profile' && <div className="content-panel"><div className="game-eyebrow">PLAYER IDENTITY</div><h1>Hồ sơ người chơi</h1><div className="profile-hero"><div className="profile-avatar"><UserRound size={34}/></div><div><h2>{profile.displayName}</h2><p>{profile.accountType === 'punna' ? 'PUNNA ID' : 'TÀI KHOẢN MẠNG XÃ HỘI'} · {profile.username}</p><span className="profile-verified"><ShieldCheck size={14}/> Tài khoản đã xác thực</span></div></div><div className="profile-details"><div><small>ID NGƯỜI CHƠI</small><b>#{profile.id}</b></div><div><small>NGÀY THAM GIA</small><b>{new Date(profile.createdAt).toLocaleDateString('vi-VN')}</b></div><div><small>LOẠI TÀI KHOẢN</small><b>{profile.accountType==='punna'?'PUNNA ID':'Tài khoản mạng xã hội'}</b></div><div><small>TRẠNG THÁI</small><b>Đang hoạt động</b></div></div><div className="profile-note">Các thao tác liên kết Google/Facebook, đổi mật khẩu và quản lý số điện thoại sẽ được mở rộng trong phần cài đặt tài khoản.</div><button className="logout-action" onClick={onLogout}><LogOut size={16}/> ĐĂNG XUẤT</button></div>}
      {notice && <div className="game-toast">{notice}</div>}
    </main>
    {showSetup && <div className="setup-overlay"><section className="setup-card"><div className="setup-crest"><CrownIcon size={27}/></div><div className="game-eyebrow">A NEW LEGACY BEGINS</div><h2>Thành lập đế quốc</h2><p>Trước khi bước vào thế giới, hãy đặt nền móng cho đế quốc của anh.</p><label>TÊN ĐẾ QUỐC<input value={empireName} onChange={e=>setEmpireName(e.target.value)} placeholder="Ví dụ: Đế quốc PUNNA" maxLength={32}/></label><label>QUỐC KỲ / BIỂU TƯỢNG<div className="flag-options">{['🏰','🦁','🐉','🦅','⚔️','👑'].map(f=><button key={f} className={flag===f?'selected':''} onClick={()=>setFlag(f)}>{f}</button>)}</div></label><label>THỂ CHẾ CHÍNH TRỊ<select value={government} onChange={e=>setGovernment(e.target.value)}><option>Feudal Monarchy</option><option>Aristocratic Republic</option><option>Centralized Empire</option><option>Tribal Confederation</option><option>Theocracy</option><option>Merchant Republic</option></select></label>{notice && <div className="setup-error">{notice}</div>}<button className="gold-action" onClick={() => void finishSetup()} disabled={savingEmpire}>{savingEmpire?'ĐANG LƯU...':'XÁC NHẬN THÀNH LẬP'} <ArrowRight size={16}/></button><small className="setup-disclaimer">Thông tin tên, quốc kỳ và thể chế sẽ được lưu vào cơ sở dữ liệu máy chủ.</small></section></div>}
  </div>
}

function App() {
  const [modal, setModal] = useState<ModalMode | null>(null)
  const [showPassword, setShowPassword] = useState(false)
  const [showConfirm, setShowConfirm] = useState(false)
  const [username, setUsername] = useState('')
  const [phone, setPhone] = useState('')
  const [password, setPassword] = useState('')
  const [confirmPassword, setConfirmPassword] = useState('')
  const [otp, setOtp] = useState('')
  const [notice, setNotice] = useState<Notice>(null)
  const [busy, setBusy] = useState(false)
  const [language, setLanguage] = useState<'VI' | 'EN'>('VI')
  const [profile, setProfile] = useState<PlayerProfile | null>(null)

  useEffect(() => {
    fetch('/api/auth/me', { credentials: 'include' })
      .then(async (response) => response.ok ? response.json() as Promise<{ user: PlayerProfile }> : null)
      .then((data) => { if (data?.user) setProfile(data.user) })
      .catch(() => {})
  }, [])

  const openPunna = () => {
    setModal('login')
    setNotice(null)
    setUsername('')
    setPhone('')
    setPassword('')
    setConfirmPassword('')
    setOtp('')
  }

  const closeModal = () => {
    if (busy) return
    setModal(null)
    setNotice(null)
  }

  const signInSocial = async (providerName: 'google' | 'facebook') => {
    setNotice(null)
    try {
      const auth = getFirebaseAuth()
      const provider = providerName === 'google' ? new GoogleAuthProvider() : new FacebookAuthProvider()
      provider.setCustomParameters({ prompt: 'select_account' })
      const result = await signInWithPopup(auth, provider)
      const idToken = await result.user.getIdToken()
      const response = await fetch('/api/auth/social/firebase', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({ idToken, provider: providerName }),
      })
      const data = await response.json() as { message?: string; user?: PlayerProfile }
      if (!response.ok) throw new Error(data.message || 'Không thể đồng bộ hồ sơ PUNNA.')
      if (data.user) setProfile(data.user)
      setNotice({ kind: 'success', text: data.message || 'Đăng nhập thành công.' })
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Không thể đăng nhập lúc này.'
      setNotice({ kind: 'error', text: message })
    }
  }

  const linkSocial = async (providerName: 'google' | 'facebook') => {
    setNotice(null)
    setBusy(true)
    try {
      const auth = getFirebaseAuth()
      const provider = providerName === 'google' ? new GoogleAuthProvider() : new FacebookAuthProvider()
      provider.setCustomParameters({ prompt: 'select_account' })
      const result = await signInWithPopup(auth, provider)
      const idToken = await result.user.getIdToken()
      const response = await fetch('/api/auth/social/link', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({ idToken, provider: providerName }),
      })
      const data = await response.json() as { message?: string }
      if (!response.ok) throw new Error(data.message || 'Không thể liên kết tài khoản.')
      setNotice({ kind: 'success', text: data.message || 'Đã liên kết tài khoản.' })
    } catch (error) {
      setNotice({ kind: 'error', text: error instanceof Error ? error.message : 'Không thể liên kết tài khoản lúc này.' })
    } finally {
      setBusy(false)
    }
  }

  const callPunnaApi = async (path: string, payload: Record<string, string>) => {
    const response = await fetch(path, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      credentials: 'include',
      body: JSON.stringify(payload),
    })
    const data = await response.json().catch(() => ({})) as { message?: string }
    if (!response.ok) throw new Error(data.message || `Máy chủ trả về lỗi ${response.status}.`)
    return data
  }

  const submitLogin = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (!username.trim() || !password) {
      setNotice({ kind: 'error', text: 'Hãy nhập tên PUNNA ID và mật khẩu.' })
      return
    }
    setBusy(true)
    setNotice(null)
    try {
      const data = await callPunnaApi('/api/auth/punna/login', { username: username.trim(), password }) as { message?: string; user?: PlayerProfile }
      if (data.user) setProfile(data.user)
      setModal(null)
      setNotice({ kind: 'success', text: data.message || 'Đăng nhập thành công. Đang chuẩn bị vào thế giới PUNNA.' })
    } catch (error) {
      setNotice({ kind: 'error', text: error instanceof Error ? error.message : 'Không thể kết nối máy chủ tài khoản.' })
    } finally {
      setBusy(false)
    }
  }

  const requestOtp = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (username.trim().length < 3) return setNotice({ kind: 'error', text: 'Tên PUNNA ID cần có ít nhất 3 ký tự.' })
    if (!/^\+[1-9]\d{7,14}$/.test(phone.trim().replace(/[\s()-]/g, ''))) return setNotice({ kind: 'error', text: 'Hãy nhập số điện thoại theo định dạng quốc tế, ví dụ +84901234567.' })
    if (password.length < 8) return setNotice({ kind: 'error', text: 'Mật khẩu cần có ít nhất 8 ký tự.' })
    if (password !== confirmPassword) return setNotice({ kind: 'error', text: 'Mật khẩu xác nhận không khớp.' })
    setBusy(true)
    setNotice(null)
    try {
      const normalizedPhone = phone.trim().replace(/[\s()-]/g, '')
      const data = await callPunnaApi('/api/auth/punna/register/request-otp', { username: username.trim(), phone: normalizedPhone, password })
      setPhone(normalizedPhone)
      setModal('otp')
      setNotice({ kind: 'success', text: data.message || 'Mã xác minh đã được yêu cầu gửi đến số điện thoại của anh.' })
    } catch (error) {
      setNotice({ kind: 'error', text: error instanceof Error ? error.message : 'Chưa thể gửi mã xác minh.' })
    } finally {
      setBusy(false)
    }
  }

  const verifyOtp = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (!/^\d{6}$/.test(otp)) return setNotice({ kind: 'error', text: 'Mã OTP phải gồm 6 chữ số.' })
    setBusy(true)
    setNotice(null)
    try {
      const data = await callPunnaApi('/api/auth/punna/register/verify-otp', { username: username.trim(), phone: phone.trim().replace(/[\s()-]/g, ''), password, otp }) as { message?: string; user?: PlayerProfile }
      if (data.user) setProfile(data.user)
      setModal(null)
      setPassword('')
      setConfirmPassword('')
      setOtp('')
      setNotice({ kind: 'success', text: data.message || 'Tạo PUNNA ID thành công. Anh có thể đăng nhập.' })
    } catch (error) {
      setNotice({ kind: 'error', text: error instanceof Error ? error.message : 'Mã xác minh không hợp lệ hoặc đã hết hạn.' })
    } finally {
      setBusy(false)
    }
  }

  const requestPasswordReset = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    const normalizedPhone = phone.trim().replace(/[\s()-]/g, '')
    if (!username.trim() || !/^\+[1-9]\d{7,14}$/.test(normalizedPhone)) {
      setNotice({ kind: 'error', text: 'Hãy nhập PUNNA ID và số điện thoại theo định dạng quốc tế, ví dụ +84901234567.' })
      return
    }
    setBusy(true)
    setNotice(null)
    try {
      const data = await callPunnaApi('/api/auth/punna/password/request-reset-otp', { username: username.trim(), phone: normalizedPhone })
      setPhone(normalizedPhone)
      setModal('resetOtp')
      setNotice({ kind: 'info', text: data.message || 'Nếu thông tin khớp tài khoản, mã xác minh sẽ được gửi.' })
    } catch (error) {
      setNotice({ kind: 'error', text: error instanceof Error ? error.message : 'Không thể yêu cầu đặt lại mật khẩu.' })
    } finally { setBusy(false) }
  }

  const confirmPasswordReset = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (!/^\d{6}$/.test(otp)) return setNotice({ kind: 'error', text: 'Mã OTP phải gồm 6 chữ số.' })
    if (password.length < 8) return setNotice({ kind: 'error', text: 'Mật khẩu mới cần ít nhất 8 ký tự.' })
    if (password !== confirmPassword) return setNotice({ kind: 'error', text: 'Mật khẩu xác nhận không khớp.' })
    setBusy(true)
    setNotice(null)
    try {
      const data = await callPunnaApi('/api/auth/punna/password/confirm-reset', { username: username.trim(), phone: phone.trim(), otp, newPassword: password })
      setModal('login')
      setPassword('')
      setConfirmPassword('')
      setOtp('')
      setNotice({ kind: 'success', text: data.message || 'Mật khẩu đã được đặt lại.' })
    } catch (error) {
      setNotice({ kind: 'error', text: error instanceof Error ? error.message : 'Không thể đặt lại mật khẩu.' })
    } finally { setBusy(false) }
  }

  const logout = async () => {
    setBusy(true)
    try {
      await fetch('/api/auth/logout', { method: 'POST', credentials: 'include' })
      setProfile(null)
      setNotice({ kind: 'success', text: 'Đã đăng xuất khỏi PUNNA.' })
    } catch {
      setNotice({ kind: 'error', text: 'Không thể đăng xuất lúc này. Hãy thử lại.' })
    } finally { setBusy(false) }
  }

  if (profile) return <WorldScreen profile={profile} onLogout={() => void logout()} />

  return (
    <main className="landing-shell">
      <div className="scene" aria-hidden="true">
        <div className="scene-image" />
        <div className="scene-vignette" />
        <div className="scene-grain" />
        <div className="horizon-glow" />
        <div className="floating-embers"><i /><i /><i /><i /><i /><i /><i /><i /><i /></div>
      </div>

      <header className="topbar">
        <a className="brand-mini" href="#home" aria-label="PUNNA home">
          <span className="brand-mini-mark"><Crown size={18} strokeWidth={1.5} /></span>
          <span>PUNNA <b>STUDIOS</b></span>
        </a>
        <div className="topbar-right">
          <button className="language-button" type="button" onClick={() => setLanguage(language === 'VI' ? 'EN' : 'VI')}>
            {language} <ChevronDown size={13} />
          </button>
          <span className="top-divider" />
          <span className="edition-label">A LIVING WORLD</span>
        </div>
      </header>

      <section className="hero-layout" id="home">
        <div className="hero-copy">
          <div className="eyebrow"><span /> A PERSISTENT WORLD. A THOUSAND STORIES. <span /></div>
          <div className="crest-wrap">
            <div className="crest-halo" />
            <div className="crest"><div className="crest-inner"><Crown size={31} strokeWidth={1.2} /><span className="crest-line" /><span className="crest-letter">P</span></div></div>
          </div>
          <p className="overline">THE AGE OF EMPIRES BEGINS</p>
          <h1>PUNNA</h1>
          <div className="game-title"><span /> RISE OF EMPIRES <span /></div>
          <p className="slogan">BUILD YOUR EMPIRE.<br /><em>SHAPE YOUR DESTINY.</em></p>
          <p className="hero-description">From a humble settlement to an empire remembered by history. Your people. Your choices. Your legacy.</p>
          <div className="world-status"><span className="status-dot" /><span>ONE WORLD · COUNTLESS DESTINIES</span></div>
        </div>

        <section className="auth-panel" aria-label="Chọn phương thức đăng nhập">
          <div className="panel-ornament"><span /><Crown size={18} /><span /></div>
          <p className="panel-kicker">YOUR EMPIRE AWAITS</p>
          <h2>Enter the realm</h2>
          <p className="panel-description">Choose how you wish to enter the world of PUNNA.</p>

          {profile ? (
            <div className="signed-in-card">
              <div className="signed-in-emblem"><Crown size={25} /></div>
              <p className="signed-in-kicker">IDENTITY VERIFIED</p>
              <h3>Welcome, {profile.displayName}</h3>
              <p className="signed-in-id">PUNNA ID · {profile.username}</p>
              <div className="signed-in-status"><ShieldCheck size={15} /> ACCOUNT SESSION ACTIVE</div>
              <p className="identity-link-label">LINK ANOTHER SIGN-IN METHOD</p>
              <div className="identity-link-actions">
                <button type="button" onClick={() => void linkSocial('google')} disabled={busy}>Link Google</button>
                <button type="button" onClick={() => void linkSocial('facebook')} disabled={busy}>Link Facebook</button>
              </div>
              <button className="modal-submit signed-in-logout" type="button" onClick={() => void logout()} disabled={busy}>{busy ? 'PLEASE WAIT...' : 'SIGN OUT'} <ArrowRight size={17} /></button>
            </div>
          ) : (
            <div className="provider-list">
              <button className="provider-button google-button" type="button" onClick={() => void signInSocial('google')}>
                <span className="provider-icon"><GoogleMark /></span><span className="provider-copy"><b>Continue with Google</b><small>Sign in securely with your Google account</small></span><ArrowRight className="provider-arrow" size={18} />
              </button>
              <button className="provider-button facebook-button" type="button" onClick={() => void signInSocial('facebook')}>
                <span className="provider-icon"><FacebookMark /></span><span className="provider-copy"><b>Continue with Facebook</b><small>Enter the realm through Facebook</small></span><ArrowRight className="provider-arrow" size={18} />
              </button>
              <button className="provider-button punna-button" type="button" onClick={openPunna}>
                <span className="punna-icon"><Crown size={23} strokeWidth={1.45} /></span><span className="provider-copy"><b>Continue with PUNNA ID</b><small>Your own identity across the empire</small></span><ArrowRight className="provider-arrow" size={18} />
              </button>
            </div>
          )}
          {!modal && notice && <div className={`notice panel-notice notice-${notice.kind}`} role="status">{notice.text}</div>}
          <div className="panel-divider"><span /> YOUR JOURNEY BEGINS HERE <span /></div>
          <div className="security-line"><ShieldCheck size={15} /> SECURE ACCOUNT · ONE SHARED WORLD</div>
        </section>
      </section>

      <footer className="bottom-bar">
        <div className="footer-left"><Sparkles size={14} /><span>AN EMPIRE IS NOT GIVEN. <b>IT IS BUILT.</b></span></div>
        <div className="footer-center"><span /> PUNNA: RISE OF EMPIRES <span /></div>
        <div className="footer-right">© 2026 PUNNA STUDIOS <i>·</i> ALL RIGHTS RESERVED</div>
      </footer>

      {modal && (
        <div className="modal-backdrop" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) closeModal() }}>
          <section className="punna-modal" role="dialog" aria-modal="true" aria-labelledby="modal-title">
            <button className="modal-close" type="button" onClick={closeModal} aria-label="Đóng cửa sổ"><X size={19} /></button>
            <div className="modal-crest"><Crown size={25} /></div>
            <p className="modal-kicker">PUNNA ACCOUNT GATEWAY</p>
            <h2 id="modal-title">{modal === 'login' ? 'Welcome back, ruler' : modal === 'register' ? 'Create your PUNNA ID' : modal === 'reset' ? 'Recover your PUNNA ID' : modal === 'resetOtp' ? 'Set a new password' : 'Verify your identity'}</h2>
            <p className="modal-subtitle">{modal === 'login' ? 'Your empire is waiting for you.' : modal === 'register' ? 'One identity. Every chapter of your legacy.' : modal === 'reset' ? 'Verify the phone number linked to your account.' : modal === 'resetOtp' ? `Enter the code sent to ${phone} and choose a new password.` : `Enter the six-digit code sent to ${phone}.`}</p>

            {modal === 'login' && <>
              <form className="modal-form" onSubmit={(event) => void submitLogin(event)}>
                <label className="field-label"><span>PUNNA ID / USERNAME</span><div className="input-wrap"><UserRound size={17} /><input value={username} onChange={(event) => setUsername(event.target.value)} placeholder="Enter your PUNNA ID" autoComplete="username" required /></div></label>
                <label className="field-label"><span>PASSWORD</span><div className="input-wrap"><LockKeyhole size={17} /><input type={showPassword ? 'text' : 'password'} value={password} onChange={(event) => setPassword(event.target.value)} placeholder="Enter your password" autoComplete="current-password" required /><button className="reveal-button" type="button" onClick={() => setShowPassword(!showPassword)} aria-label="Hiện hoặc ẩn mật khẩu">{showPassword ? <EyeOff size={17} /> : <Eye size={17} />}</button></div></label>
                <button className="modal-submit" type="submit" disabled={busy}>{busy ? 'CONNECTING...' : 'ENTER YOUR EMPIRE'} <ArrowRight size={17} /></button>
              </form>
              <div className="modal-switch">New to this world? <button type="button" onClick={() => { setModal('register'); setNotice(null) }}>Create a PUNNA ID</button></div>
              <div className="modal-switch"><button type="button" onClick={() => { setModal('reset'); setNotice(null); setPassword(''); setConfirmPassword(''); setOtp('') }}>Forgot password?</button></div>
              <button className="back-link" type="button" onClick={closeModal}><ArrowLeft size={14} /> Back to sign-in methods</button>
            </>}

            {modal === 'register' && <>
              <form className="modal-form" onSubmit={(event) => void requestOtp(event)}>
                <label className="field-label"><span>CHOOSE YOUR PUNNA ID</span><div className="input-wrap"><UserRound size={17} /><input value={username} onChange={(event) => setUsername(event.target.value)} placeholder="Your unique username" autoComplete="username" required minLength={3} /></div></label>
                <label className="field-label"><span>PHONE NUMBER <small>REQUIRED FOR VERIFICATION</small></span><div className="input-wrap"><Phone size={17} /><input value={phone} onChange={(event) => setPhone(event.target.value)} placeholder="+84 9xx xxx xxx" autoComplete="tel" required /></div></label>
                <label className="field-label"><span>PASSWORD</span><div className="input-wrap"><LockKeyhole size={17} /><input type={showPassword ? 'text' : 'password'} value={password} onChange={(event) => setPassword(event.target.value)} placeholder="At least 8 characters" autoComplete="new-password" required minLength={8} /><button className="reveal-button" type="button" onClick={() => setShowPassword(!showPassword)} aria-label="Hiện hoặc ẩn mật khẩu">{showPassword ? <EyeOff size={17} /> : <Eye size={17} />}</button></div></label>
                <label className="field-label"><span>CONFIRM PASSWORD</span><div className="input-wrap"><KeyRound size={17} /><input type={showConfirm ? 'text' : 'password'} value={confirmPassword} onChange={(event) => setConfirmPassword(event.target.value)} placeholder="Enter password again" autoComplete="new-password" required /><button className="reveal-button" type="button" onClick={() => setShowConfirm(!showConfirm)} aria-label="Hiện hoặc ẩn mật khẩu xác nhận">{showConfirm ? <EyeOff size={17} /> : <Eye size={17} />}</button></div></label>
                <button className="modal-submit" type="submit" disabled={busy}>{busy ? 'REQUESTING CODE...' : 'SEND VERIFICATION CODE'} <ArrowRight size={17} /></button>
              </form>
              <div className="modal-switch">Already have an account? <button type="button" onClick={() => { setModal('login'); setNotice(null) }}>Sign in</button></div>
              <button className="back-link" type="button" onClick={closeModal}><ArrowLeft size={14} /> Back to sign-in methods</button>
            </>}

            {modal === 'reset' && <>
              <form className="modal-form" onSubmit={(event) => void requestPasswordReset(event)}>
                <label className="field-label"><span>PUNNA ID / USERNAME</span><div className="input-wrap"><UserRound size={17} /><input value={username} onChange={(event) => setUsername(event.target.value)} placeholder="Your PUNNA ID" autoComplete="username" required /></div></label>
                <label className="field-label"><span>REGISTERED PHONE NUMBER</span><div className="input-wrap"><Phone size={17} /><input value={phone} onChange={(event) => setPhone(event.target.value)} placeholder="+84 9xx xxx xxx" autoComplete="tel" required /></div></label>
                <button className="modal-submit" type="submit" disabled={busy}>{busy ? 'REQUESTING CODE...' : 'SEND RECOVERY CODE'} <ArrowRight size={17} /></button>
              </form>
              <button className="back-link" type="button" onClick={() => { setModal('login'); setNotice(null) }}><ArrowLeft size={14} /> Back to login</button>
            </>}

            {modal === 'resetOtp' && <>
              <form className="modal-form" onSubmit={(event) => void confirmPasswordReset(event)}>
                <label className="field-label"><span>6-DIGIT VERIFICATION CODE</span><div className="input-wrap"><Mail size={17} /><input value={otp} onChange={(event) => setOtp(event.target.value.replace(/\D/g, '').slice(0, 6))} placeholder="000000" inputMode="numeric" autoComplete="one-time-code" required maxLength={6} /></div></label>
                <label className="field-label"><span>NEW PASSWORD</span><div className="input-wrap"><LockKeyhole size={17} /><input type={showPassword ? 'text' : 'password'} value={password} onChange={(event) => setPassword(event.target.value)} placeholder="At least 8 characters" autoComplete="new-password" required minLength={8} /></div></label>
                <label className="field-label"><span>CONFIRM NEW PASSWORD</span><div className="input-wrap"><KeyRound size={17} /><input type={showConfirm ? 'text' : 'password'} value={confirmPassword} onChange={(event) => setConfirmPassword(event.target.value)} placeholder="Enter password again" autoComplete="new-password" required /></div></label>
                <button className="modal-submit" type="submit" disabled={busy}>{busy ? 'UPDATING PASSWORD...' : 'RESET PASSWORD'} <CheckCircle2 size={17} /></button>
              </form>
              <button className="back-link" type="button" onClick={() => { setModal('reset'); setNotice(null) }}><ArrowLeft size={14} /> Back</button>
            </>}

            {modal === 'otp' && <>
              <form className="modal-form" onSubmit={(event) => void verifyOtp(event)}>
                <label className="field-label"><span>6-DIGIT VERIFICATION CODE</span><div className="input-wrap"><Mail size={17} /><input value={otp} onChange={(event) => setOtp(event.target.value.replace(/\D/g, '').slice(0, 6))} placeholder="000000" inputMode="numeric" autoComplete="one-time-code" required maxLength={6} /></div></label>
                <button className="modal-submit" type="submit" disabled={busy}>{busy ? 'VERIFYING...' : 'VERIFY & CREATE ACCOUNT'} <CheckCircle2 size={17} /></button>
              </form>
              <button className="back-link" type="button" onClick={() => { setModal('register'); setNotice(null) }}><ArrowLeft size={14} /> Back to registration</button>
            </>}

            {notice && <div className={`notice notice-${notice.kind}`} role="status">{notice.text}</div>}
            <div className="modal-security"><ShieldCheck size={14} /> YOUR ACCOUNT. YOUR LEGACY. YOUR WORLD.</div>
          </section>
        </div>
      )}
    </main>
  )
}

export default App
