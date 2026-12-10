import { useState } from 'react'
import type { FormEvent } from 'react'
import {
  ArrowLeft, ArrowRight, CheckCircle2, ChevronDown, Crown, Eye, EyeOff,
  KeyRound, LockKeyhole, Mail, Phone, ShieldCheck, Sparkles, UserRound, X,
} from 'lucide-react'
import { FacebookAuthProvider, GoogleAuthProvider, getAuth, signInWithPopup } from 'firebase/auth'
import { initializeApp, getApps } from 'firebase/app'

type ModalMode = 'login' | 'register' | 'otp'
type Notice = { kind: 'error' | 'success' | 'info'; text: string } | null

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
      setNotice({ kind: 'success', text: `Đã xác thực ${result.user.displayName || result.user.email || 'tài khoản'} với ${providerName === 'google' ? 'Google' : 'Facebook'}. Bước tiếp theo là đồng bộ hồ sơ PUNNA với máy chủ game.` })
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Không thể đăng nhập lúc này.'
      setNotice({ kind: 'error', text: message })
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
      const data = await callPunnaApi('/api/auth/punna/login', { username: username.trim(), password })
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
    if (!/^\+?[0-9\s-]{9,16}$/.test(phone.trim())) return setNotice({ kind: 'error', text: 'Số điện thoại chưa đúng định dạng.' })
    if (password.length < 8) return setNotice({ kind: 'error', text: 'Mật khẩu cần có ít nhất 8 ký tự.' })
    if (password !== confirmPassword) return setNotice({ kind: 'error', text: 'Mật khẩu xác nhận không khớp.' })
    setBusy(true)
    setNotice(null)
    try {
      const data = await callPunnaApi('/api/auth/punna/register/request-otp', { username: username.trim(), phone: phone.trim(), password })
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
      const data = await callPunnaApi('/api/auth/punna/register/verify-otp', { username: username.trim(), phone: phone.trim(), password, otp })
      setModal('login')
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
            <h2 id="modal-title">{modal === 'login' ? 'Welcome back, ruler' : modal === 'register' ? 'Create your PUNNA ID' : 'Verify your identity'}</h2>
            <p className="modal-subtitle">{modal === 'login' ? 'Your empire is waiting for you.' : modal === 'register' ? 'One identity. Every chapter of your legacy.' : `Enter the six-digit code sent to ${phone}.`}</p>

            {modal === 'login' && <>
              <form className="modal-form" onSubmit={(event) => void submitLogin(event)}>
                <label className="field-label"><span>PUNNA ID / USERNAME</span><div className="input-wrap"><UserRound size={17} /><input value={username} onChange={(event) => setUsername(event.target.value)} placeholder="Enter your PUNNA ID" autoComplete="username" required /></div></label>
                <label className="field-label"><span>PASSWORD</span><div className="input-wrap"><LockKeyhole size={17} /><input type={showPassword ? 'text' : 'password'} value={password} onChange={(event) => setPassword(event.target.value)} placeholder="Enter your password" autoComplete="current-password" required /><button className="reveal-button" type="button" onClick={() => setShowPassword(!showPassword)} aria-label="Hiện hoặc ẩn mật khẩu">{showPassword ? <EyeOff size={17} /> : <Eye size={17} />}</button></div></label>
                <button className="modal-submit" type="submit" disabled={busy}>{busy ? 'CONNECTING...' : 'ENTER YOUR EMPIRE'} <ArrowRight size={17} /></button>
              </form>
              <div className="modal-switch">New to this world? <button type="button" onClick={() => { setModal('register'); setNotice(null) }}>Create a PUNNA ID</button></div>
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
