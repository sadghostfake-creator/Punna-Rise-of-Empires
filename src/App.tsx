import { useState } from 'react'
import type { FormEvent } from 'react'
import {
  ArrowRight, Eye, EyeOff, LockKeyhole, Mail, ShieldCheck,
  Crown, Sparkles, ChevronDown, Menu, X, Check,
} from 'lucide-react'

type Mode = 'login' | 'register'

function App() {
  const [mode, setMode] = useState<Mode>('login')
  const [showPassword, setShowPassword] = useState(false)
  const [remember, setRemember] = useState(true)
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [empireName, setEmpireName] = useState('')
  const [notice, setNotice] = useState('')
  const [menuOpen, setMenuOpen] = useState(false)

  const switchMode = (next: Mode) => {
    setMode(next)
    setNotice('')
  }

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (mode === 'register' && empireName.trim().length < 3) {
      setNotice('Tên đế quốc cần có ít nhất 3 ký tự.')
      return
    }
    if (password.length < 6) {
      setNotice('Mật khẩu cần có ít nhất 6 ký tự.')
      return
    }
    setNotice(
      mode === 'login'
        ? 'Giao diện đăng nhập đã hoạt động. Hệ thống tài khoản sẽ được kết nối ở giai đoạn tiếp theo.'
        : 'Thông tin đăng ký đã được kiểm tra. Máy chủ tài khoản sẽ được tích hợp ở giai đoạn tiếp theo.',
    )
  }

  const handleForgot = () => {
    setNotice('Chức năng khôi phục mật khẩu sẽ được kết nối khi triển khai máy chủ tài khoản.')
  }

  return (
    <main className="landing-shell">
      <div className="scene" aria-hidden="true">
        <div className="scene-image" />
        <div className="scene-vignette" />
        <div className="scene-grain" />
        <div className="horizon-glow" />
        <div className="floating-embers"><i /><i /><i /><i /><i /><i /><i /></div>
      </div>

      <header className="topbar">
        <a className="brand-mini" href="#" aria-label="PUNNA home">
          <span className="brand-mini-mark"><Crown size={17} strokeWidth={1.5} /></span>
          <span>PUNNA <b>STUDIOS</b></span>
        </a>
        <nav className={`top-nav ${menuOpen ? 'nav-open' : ''}`}>
          <a href="#world">THE WORLD</a>
          <a href="#legacy">YOUR LEGACY</a>
          <a href="#about">ABOUT</a>
        </nav>
        <div className="topbar-right">
          <button className="language-button" type="button" onClick={() => setNotice('Ngôn ngữ hiện tại: Tiếng Việt / English sắp ra mắt.')}>
            VI <ChevronDown size={13} />
          </button>
          <span className="top-divider" />
          <button className="menu-toggle" type="button" onClick={() => setMenuOpen(!menuOpen)} aria-label="Toggle menu">
            {menuOpen ? <X size={20} /> : <Menu size={20} />}
          </button>
        </div>
      </header>

      <section className="hero-layout" id="world">
        <div className="hero-copy">
          <div className="eyebrow"><span /> A PERSISTENT WORLD. A THOUSAND STORIES. <span /></div>
          <div className="crest-wrap">
            <div className="crest-halo" />
            <div className="crest">
              <div className="crest-inner">
                <Crown size={31} strokeWidth={1.2} />
                <span className="crest-line" />
                <span className="crest-letter">P</span>
              </div>
            </div>
          </div>
          <p className="overline">THE AGE OF EMPIRES BEGINS</p>
          <h1>PUNNA</h1>
          <div className="game-title"><span /> RISE OF EMPIRES <span /></div>
          <p className="slogan">BUILD YOUR EMPIRE.<br /><em>SHAPE YOUR DESTINY.</em></p>
          <p className="hero-description">
            From a humble settlement to an empire remembered by history.
            Your people. Your choices. Your legacy.
          </p>
          <div className="world-status">
            <span className="status-dot" />
            <span>ONE WORLD · COUNTLESS DESTINIES</span>
          </div>
        </div>

        <section className="auth-card" aria-label={mode === 'login' ? 'Đăng nhập' : 'Đăng ký'}>
          <div className="card-topline"><span>✦</span> ENTER THE KNOWN WORLD <span>✦</span></div>
          <div className="auth-heading">
            <p className="auth-kicker">{mode === 'login' ? 'WELCOME BACK, RULER' : 'A NEW REALM AWAITS'}</p>
            <h2>{mode === 'login' ? 'Return to your empire' : 'Claim your place in history'}</h2>
            <p>{mode === 'login' ? 'Your people await your command.' : 'Begin with a small settlement. Build what comes next.'}</p>
          </div>

          <div className="auth-tabs" role="tablist" aria-label="Chọn hình thức">
            <button type="button" role="tab" aria-selected={mode === 'login'} className={mode === 'login' ? 'active' : ''} onClick={() => switchMode('login')}>SIGN IN</button>
            <button type="button" role="tab" aria-selected={mode === 'register'} className={mode === 'register' ? 'active' : ''} onClick={() => switchMode('register')}>CREATE ACCOUNT</button>
          </div>

          <form onSubmit={handleSubmit}>
            {mode === 'register' && (
              <label className="field-label">
                <span>EMPIRE NAME</span>
                <div className="input-wrap">
                  <Crown size={17} />
                  <input value={empireName} onChange={(e) => setEmpireName(e.target.value)} placeholder="Your future empire" minLength={3} />
                </div>
              </label>
            )}
            <label className="field-label">
              <span>EMAIL ADDRESS</span>
              <div className="input-wrap">
                <Mail size={17} />
                <input type="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="ruler@yourrealm.com" required autoComplete="email" />
              </div>
            </label>
            <label className="field-label">
              <span>PASSWORD</span>
              <div className="input-wrap">
                <LockKeyhole size={17} />
                <input type={showPassword ? 'text' : 'password'} value={password} onChange={(e) => setPassword(e.target.value)} placeholder="Enter your password" required minLength={6} autoComplete={mode === 'login' ? 'current-password' : 'new-password'} />
                <button className="reveal-button" type="button" onClick={() => setShowPassword(!showPassword)} aria-label={showPassword ? 'Hide password' : 'Show password'}>
                  {showPassword ? <EyeOff size={17} /> : <Eye size={17} />}
                </button>
              </div>
            </label>

            {mode === 'login' ? (
              <div className="form-options">
                <label className="remember-option">
                  <input type="checkbox" checked={remember} onChange={(e) => setRemember(e.target.checked)} />
                  <span className="custom-check"><Check size={11} /></span>
                  Remember me
                </label>
                <button type="button" className="text-button" onClick={handleForgot}>Forgot password?</button>
              </div>
            ) : (
              <p className="terms-note"><ShieldCheck size={14} /> By continuing, you agree to the realm's terms and code of conduct.</p>
            )}

            <button className="submit-button" type="submit">
              <span>{mode === 'login' ? 'ENTER YOUR EMPIRE' : 'BEGIN YOUR LEGACY'}</span>
              <ArrowRight size={18} />
            </button>
            {notice && <div className="notice" role="status">{notice}</div>}
          </form>

          <div className="auth-separator"><span /> OR <span /></div>
          <p className="switch-copy">
            {mode === 'login' ? "New to this world?" : 'Already have an account?'}
            <button type="button" onClick={() => switchMode(mode === 'login' ? 'register' : 'login')}>
              {mode === 'login' ? 'Create an account' : 'Sign in'}
            </button>
          </p>
          <div className="secure-note"><ShieldCheck size={14} /> YOUR JOURNEY IS YOURS. YOUR LEGACY IS FOREVER.</div>
        </section>
      </section>

      <footer className="bottom-bar" id="legacy">
        <div className="footer-left">
          <span className="footer-emblem"><Sparkles size={14} /></span>
          <span>AN EMPIRE IS NOT GIVEN. <b>IT IS BUILT.</b></span>
        </div>
        <div className="footer-center"><span /> PUNNA: RISE OF EMPIRES <span /></div>
        <div className="footer-right" id="about">© 2026 PUNNA STUDIOS <span className="footer-dot">·</span> ALL RIGHTS RESERVED</div>
      </footer>
    </main>
  )
}

export default App
