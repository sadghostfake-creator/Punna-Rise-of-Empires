import { useEffect, useState } from 'react'
import type { FormEvent } from 'react'
import {
  ArrowLeft, ArrowRight, CheckCircle2, ChevronDown, Crown, Eye, EyeOff,
  KeyRound, LockKeyhole, Mail, Phone, ShieldCheck, Sparkles, UserRound, X, Map, Crown as CrownIcon,
  Castle, ScrollText, Users, LogOut, Globe2, Compass, Gem,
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

type WorldEmpire = PlayerEmpire & { x: number; y: number; territoryLevel: number; ruler?: string }
type GameState = { empire: (PlayerEmpire & { x:number; y:number; territoryLevel:number; population:number; food:number; wood:number; stone:number; gold:number }) | null; world: WorldEmpire[]; alliance: { id:number; name:string; tag:string; joinCode:string; role:string; members:number } | null; quests: { id:number; key:string; title:string; description:string; food:number; wood:number; stone:number; gold:number; claimed:boolean }[] }

type GameTab = 'dashboard' | 'world' | 'empire' | 'resources' | 'alliance' | 'quests' | 'profile'

function WorldScreen({ profile, onLogout }: { profile: PlayerProfile; onLogout: () => void }) {
  const [state, setState] = useState<GameState | null>(null)
  const [loading, setLoading] = useState(true)
  const [showSetup, setShowSetup] = useState(false)
  const [savingEmpire, setSavingEmpire] = useState(false)
  const [tab, setTab] = useState<GameTab>('dashboard')
  const [empireName, setEmpireName] = useState('')
  const [government, setGovernment] = useState('Feudal Monarchy')
  const [flag, setFlag] = useState('🏰')
  const [notice, setNotice] = useState('')
  const [allianceName, setAllianceName] = useState('')
  const [allianceTag, setAllianceTag] = useState('')
  const [joinCode, setJoinCode] = useState('')
  const [allianceBusy, setAllianceBusy] = useState(false)
  const [upgradeBusy, setUpgradeBusy] = useState(false)

  const loadState = async () => {
    const response = await fetch('/api/game/state', { credentials: 'include' })
    const data = await response.json().catch(() => ({})) as GameState & { message?: string }
    if (!response.ok) throw new Error(data.message || 'Không thể tải dữ liệu thế giới.')
    setState(data)
    if (!data.empire) setShowSetup(true)
  }

  useEffect(() => {
    let active = true
    fetch('/api/game/state', { credentials: 'include' })
      .then(async response => {
        const data = await response.json().catch(() => ({})) as GameState & { message?: string }
        if (!response.ok) throw new Error(data.message || 'Không thể tải dữ liệu thế giới.')
        if (active) { setState(data); if (!data.empire) setShowSetup(true) }
      })
      .catch(error => { if (active) setNotice(error instanceof Error ? error.message : 'Lỗi kết nối máy chủ.') })
      .finally(() => { if (active) setLoading(false) })
    return () => { active = false }
  }, [])

  const empire = state?.empire || null
  const apiAction = async (url: string, payload?: Record<string,string>) => {
    const response = await fetch(url, { method:'POST', headers:{'Content-Type':'application/json'}, credentials:'include', body:JSON.stringify(payload || {}) })
    const data = await response.json().catch(() => ({})) as { message?:string }
    if (!response.ok) throw new Error(data.message || 'Thao tác chưa thể hoàn tất.')
    return data
  }

  const finishSetup = async () => {
    if (empireName.trim().length < 3) { setNotice('Tên đế quốc cần có ít nhất 3 ký tự.'); return }
    setSavingEmpire(true); setNotice('')
    try {
      await apiAction('/api/game/empire', { empireName:empireName.trim(), emblem:flag, government })
      await loadState(); setShowSetup(false); setTab('dashboard'); setNotice('Đế quốc đã được thành lập và lưu trên máy chủ chung.')
    } catch (error) { setNotice(error instanceof Error ? error.message : 'Không thể lưu đế quốc.') }
    finally { setSavingEmpire(false) }
  }

  const upgradeTerritory = async () => {
    setUpgradeBusy(true); setNotice('')
    try { const data = await apiAction('/api/game/empire/upgrade'); await loadState(); setNotice(data.message || 'Lãnh thổ đã được nâng cấp.') }
    catch (error) { setNotice(error instanceof Error ? error.message : 'Không thể nâng cấp.') }
    finally { setUpgradeBusy(false) }
  }

  const createAlliance = async () => {
    setAllianceBusy(true); setNotice('')
    try { const data = await apiAction('/api/game/alliance/create', { name:allianceName, tag:allianceTag }); await loadState(); setNotice(data.message || 'Đã tạo liên minh.') }
    catch (error) { setNotice(error instanceof Error ? error.message : 'Không thể tạo liên minh.') }
    finally { setAllianceBusy(false) }
  }

  const joinAlliance = async () => {
    setAllianceBusy(true); setNotice('')
    try { const data = await apiAction('/api/game/alliance/join', { joinCode }); await loadState(); setNotice(data.message || 'Đã gia nhập liên minh.') }
    catch (error) { setNotice(error instanceof Error ? error.message : 'Không thể gia nhập liên minh.') }
    finally { setAllianceBusy(false) }
  }

  const claimQuest = async (id:number) => {
    try { const data = await apiAction(`/api/game/quests/${id}/claim`); await loadState(); setNotice(data.message || 'Đã nhận phần thưởng.') }
    catch (error) { setNotice(error instanceof Error ? error.message : 'Không thể nhận thưởng.') }
  }

  const nav = [
    { id:'dashboard' as const, label:'Tổng quan', icon:Compass },
    { id:'world' as const, label:'Bản đồ thế giới', icon:Globe2 },
    { id:'empire' as const, label:'Đế quốc của tôi', icon:Castle },
    { id:'resources' as const, label:'Tài nguyên', icon:Gem },
    { id:'alliance' as const, label:'Liên minh', icon:Users },
    { id:'quests' as const, label:'Nhiệm vụ', icon:ScrollText },
    { id:'profile' as const, label:'Hồ sơ người chơi', icon:UserRound },
  ]
  const resourceItems = [
    { key:'food', label:'Lương thực', value:empire?.food ?? 0, icon:'🌾', rate:'+80 / giờ' },
    { key:'wood', label:'Gỗ', value:empire?.wood ?? 0, icon:'🪵', rate:'+55 / giờ' },
    { key:'stone', label:'Đá', value:empire?.stone ?? 0, icon:'🪨', rate:'+40 / giờ' },
    { key:'gold', label:'Vàng', value:empire?.gold ?? 0, icon:'🪙', rate:'+18 / giờ' },
  ]

  if (loading) return <div className="game-loading"><div className="game-brand-crest"><CrownIcon size={24}/></div><span>ĐANG ĐỒNG BỘ THẾ GIỚI PUNNA…</span></div>

  return <div className="game-shell">
    <header className="game-topbar"><div className="game-brand"><span className="game-brand-crest"><CrownIcon size={19}/></span><span>PUNNA <b>RISE OF EMPIRES · 0.6</b></span></div><div className="game-top-right"><span className="world-live"><i/> SHARED WORLD · ONLINE</span><button className="game-user" onClick={() => setTab('profile')}><UserRound size={16}/>{profile.displayName}<ChevronDown size={14}/></button></div></header>
    <aside className="game-sidebar"><div className="sidebar-caption">THE REALM</div>{nav.map(item => <button key={item.id} className={`side-link ${tab===item.id?'active':''}`} onClick={()=>setTab(item.id)}><item.icon size={17}/>{item.label}</button>)}<div className="sidebar-bottom"><button className="side-link" onClick={onLogout}><LogOut size={16}/> Đăng xuất</button></div></aside>
    <main className="game-main v06-main">
      {tab==='dashboard' && <>
        <div className="game-heading"><div><div className="game-eyebrow">THE EMPIRE AWAITS</div><h1>Trung tâm đế quốc</h1><p>Chào mừng trở lại, {profile.displayName}. Di sản của anh vẫn đang được lưu giữ.</p></div><div className="world-coordinates"><i className="status-dot"/> DỮ LIỆU ĐỒNG BỘ TRỰC TUYẾN</div></div>
        {empire ? <>
          <div className="v06-empire-hero"><div className="v06-hero-mark">{empire.emblem}</div><div className="v06-hero-copy"><span>YOUR SOVEREIGN REALM</span><h2>{empire.empireName}</h2><p>{empire.government} · Lãnh thổ cấp {empire.territoryLevel}</p></div><button className="v06-outline" onClick={()=>setTab('empire')}>QUẢN LÝ ĐẾ QUỐC <ArrowRight size={14}/></button></div>
          <div className="v06-stat-grid"><div className="v06-stat"><small>DÂN SỐ</small><b>{Number(empire.population).toLocaleString('vi-VN')}</b><span>Người dân trong đế quốc</span></div><div className="v06-stat"><small>LÃNH THỔ</small><b>CẤP {empire.territoryLevel}</b><span>Vùng đất đã kiểm soát</span></div><div className="v06-stat"><small>LIÊN MINH</small><b>{state?.alliance ? state.alliance.tag : 'ĐỘC LẬP'}</b><span>{state?.alliance ? state.alliance.name : 'Chưa liên kết đồng minh'}</span></div><div className="v06-stat"><small>THẾ GIỚI</small><b>{state?.world.length || 0}</b><span>Đế quốc đã khai lập</span></div></div>
          <div className="v06-section-head"><div><span>THE TREASURY</span><h3>Kho tài nguyên</h3></div><button className="v06-text-button" onClick={()=>setTab('resources')}>XEM CHI TIẾT <ArrowRight size={13}/></button></div>
          <div className="v06-resource-grid">{resourceItems.map(item=><div className="v06-resource-card" key={item.key}><span>{item.icon}</span><div><small>{item.label}</small><b>{Number(item.value).toLocaleString('vi-VN')}</b><em>{item.rate}</em></div></div>)}</div>
          <div className="v06-bottom-grid"><button className="v06-action-card" onClick={()=>setTab('world')}><Globe2/><b>Khám phá thế giới</b><small>Quan sát các đế quốc trong bản đồ chung</small><ArrowRight/></button><button className="v06-action-card" onClick={()=>setTab('quests')}><ScrollText/><b>Nhiệm vụ hôm nay</b><small>Hoàn thành mục tiêu và nhận tài nguyên</small><ArrowRight/></button><button className="v06-action-card" onClick={()=>setTab('alliance')}><Users/><b>Liên minh</b><small>Kết nối với những người chơi khác</small><ArrowRight/></button></div>
        </> : <div className="empty-state"><Castle size={35}/><h2>Chưa thành lập đế quốc</h2><p>Hãy đặt nền móng cho vương triều của anh để bước vào thế giới chung.</p><button className="gold-action" onClick={()=>setShowSetup(true)}>THÀNH LẬP ĐẾ QUỐC</button></div>}
      </>}
      {tab==='world' && <>
        <div className="game-heading"><div><div className="game-eyebrow">ONE SHARED PERSISTENT WORLD</div><h1>Bản đồ thế giới</h1><p>Các đế quốc được lưu trên cùng một cơ sở dữ liệu thế giới.</p></div><div className="world-coordinates"><i className="status-dot"/> {state?.world.length || 0} ĐẾ QUỐC ĐÃ KHAI LẬP</div></div>
        <div className="map-frame"><div className="map-toolbar"><span><Map size={15}/> THẾ GIỚI ĐÃ BIẾT</span><span className="map-zoom">WORLD GRID · 1100 × 650</span></div><div className="world-map-art"><svg viewBox="0 0 1100 650" role="img" aria-label="Bản đồ địa hình thế giới PUNNA"><defs><linearGradient id="land" x1="0" y1="0" x2="1" y2="1"><stop stopColor="#53694a"/><stop offset=".55" stopColor="#66734b"/><stop offset="1" stopColor="#394d3e"/></linearGradient><linearGradient id="sea" x1="0" y1="0" x2="0" y2="1"><stop stopColor="#203c49"/><stop offset="1" stopColor="#122832"/></linearGradient><pattern id="forest" width="34" height="30" patternUnits="userSpaceOnUse"><path d="M8 25 15 8 22 25Z" fill="#243d30" opacity=".8"/><path d="M24 28 29 16 34 28Z" fill="#304b36" opacity=".7"/></pattern><pattern id="gridmap" width="55" height="55" patternUnits="userSpaceOnUse"><path d="M55 0H0V55" fill="none" stroke="#d8c99a" strokeOpacity=".07"/></pattern></defs><rect width="1100" height="650" fill="url(#sea)"/><path d="M0 105 110 76 205 95 265 63 362 94 430 70 525 115 604 88 710 125 786 95 878 123 975 85 1100 112V650H0Z" fill="#203b45"/><path d="M-20 174 82 132 170 153 225 122 310 154 390 127 472 166 542 145 613 185 689 154 762 179 846 145 925 176 1007 142 1125 181 1110 535 1045 560 965 536 884 575 807 552 720 590 633 558 545 585 452 555 359 590 270 552 174 575 90 535 -20 560Z" fill="url(#land)" stroke="#a8a078" strokeOpacity=".6" strokeWidth="3"/><path d="M-20 174 82 132 170 153 225 122 310 154 390 127 472 166 542 145 613 185 689 154 762 179 846 145 925 176 1007 142 1125 181 1110 535 1045 560 965 536 884 575 807 552 720 590 633 558 545 585 452 555 359 590 270 552 174 575 90 535 -20 560Z" fill="url(#forest)" opacity=".65"/><path d="M65 205 135 180 195 214 243 190 280 227 235 270 175 264 120 286 73 254Z" fill="#8a8a62" opacity=".8"/><path d="M490 170 548 145 600 179 630 228 595 266 548 247 510 215Z" fill="#a39b72" opacity=".85"/><path d="M785 186 845 160 908 190 930 230 890 267 832 248 800 220Z" fill="#8b9169"/><path d="M330 160Q390 235 355 310T430 440T390 560" fill="none" stroke="#6fa6a2" strokeWidth="13" opacity=".8"/><path d="M700 180Q670 255 735 325T780 485" fill="none" stroke="#75a9a4" strokeWidth="10" opacity=".72"/><path d="M70 350Q180 310 285 350T480 350T680 370T900 345" fill="none" stroke="#c5ad7a" strokeWidth="5" strokeDasharray="12 9" opacity=".65"/><path d="M150 450 215 400 285 420 330 480 275 530 190 515Z" fill="#8b8060" opacity=".8"/><path d="M610 420 680 380 765 415 790 485 735 525 650 505Z" fill="#8c8863" opacity=".85"/><path d="M0 0H1100V650H0Z" fill="url(#gridmap)"/><g fill="#c7c3a1" stroke="#263a31" strokeWidth="3"><path d="m165 165 20-37 21 37-21-10Z"/><path d="m204 181 24-45 25 45-25-12Z"/><path d="m245 168 18-32 19 32-19-9Z"/><path d="m520 165 23-42 24 42-24-11Z"/><path d="m558 183 26-49 27 49-27-13Z"/><path d="m596 195 18-34 20 34-20-10Z"/><path d="m830 172 22-40 23 40-23-11Z"/><path d="m870 190 20-36 21 36-21-10Z"/></g></svg>
          <div className="map-territory-layer">{(state?.world || []).map((item,index)=><button key={item.id} className={`map-empire-pin ${String(item.id)===String(empire?.id)?'own':''}`} style={{left:`${Math.max(4,Math.min(96,item.x/1100*100))}%`,top:`${Math.max(8,Math.min(90,item.y/650*100))}%`}} title={`${item.empireName} · ${item.ruler || 'Ruler'}`} onClick={()=>setNotice(`${item.emblem} ${item.empireName} · Lãnh thổ cấp ${item.territoryLevel}`)}><span>{item.emblem}</span><small>{item.empireName}</small></button>)}</div>
          <div className="map-compass">N<br/><span>✦</span></div><div className="map-scale">━━━ 100 km</div></div><div className="map-legend"><span><i className="legend-land"/> Địa hình tự nhiên</span><span><i className="legend-water"/> Sông & biển</span><span>◆ Lãnh thổ đế quốc</span></div></div>
        <div className="map-bottom-grid"><div className="info-tile"><span className="tile-icon"><Globe2 size={18}/></span><div><b>Thế giới chung</b><small>Dữ liệu lãnh thổ được chia sẻ giữa người chơi</small></div></div><div className="info-tile"><span className="tile-icon"><Castle size={18}/></span><div><b>{empire?.empireName || 'Chưa có đế quốc'}</b><small>{empire ? `Tọa độ ${empire.x}, ${empire.y}` : 'Hãy thành lập đế quốc'}</small></div></div><div className="info-tile"><span className="tile-icon"><ShieldCheck size={18}/></span><div><b>{state?.world.length || 0} đế quốc</b><small>Được tải trực tiếp từ máy chủ</small></div></div></div>
      </>}
      {tab==='empire' && <div className="content-panel v06-panel"><div className="game-eyebrow">YOUR SOVEREIGN REALM</div><h1>Quản lý đế quốc</h1>{empire ? <><div className="empire-banner"><div className="empire-flag">{empire.emblem}</div><div><h2>{empire.empireName}</h2><p>{empire.government} · Thành lập {new Date(empire.createdAt).toLocaleDateString('vi-VN')}</p></div></div><div className="v06-stat-grid compact"><div className="v06-stat"><small>CẤP LÃNH THỔ</small><b>{empire.territoryLevel}</b></div><div className="v06-stat"><small>DÂN SỐ</small><b>{Number(empire.population).toLocaleString('vi-VN')}</b></div><div className="v06-stat"><small>VỊ TRÍ THẾ GIỚI</small><b>{empire.x}, {empire.y}</b></div></div><div className="v06-upgrade-box"><div><span>EXPANSION PROJECT</span><h3>Nâng cấp lãnh thổ</h3><p>Mở rộng khu định cư, tăng dân số và nâng tầm đế quốc.</p><small>Chi phí: {300*empire.territoryLevel} 🌾 · {260*empire.territoryLevel} 🪵 · {220*empire.territoryLevel} 🪨 · {120*empire.territoryLevel} 🪙</small></div><button className="gold-action" onClick={()=>void upgradeTerritory()} disabled={upgradeBusy}>{upgradeBusy?'ĐANG XỬ LÝ…':'NÂNG CẤP LÃNH THỔ'} <ArrowRight size={15}/></button></div></> : <div className="empty-state"><Castle size={35}/><h2>Chưa thành lập đế quốc</h2><button className="gold-action" onClick={()=>setShowSetup(true)}>THÀNH LẬP ĐẾ QUỐC</button></div>}</div>}
      {tab==='resources' && <div className="content-panel v06-panel"><div className="game-eyebrow">THE IMPERIAL TREASURY</div><h1>Kho tài nguyên</h1><p className="v06-intro">Tài nguyên được lưu trên máy chủ và tự động tích lũy theo thời gian.</p><div className="v06-resource-grid large">{resourceItems.map(item=><div className="v06-resource-card" key={item.key}><span>{item.icon}</span><div><small>{item.label}</small><b>{Number(item.value).toLocaleString('vi-VN')}</b><em>{item.rate}</em></div></div>)}</div><div className="v06-note">Tốc độ sản xuất cơ bản được áp dụng cho mọi đế quốc. Tài nguyên sẽ tiếp tục tích lũy khi anh ngoại tuyến.</div></div>}
      {tab==='alliance' && <div className="content-panel v06-panel"><div className="game-eyebrow">DIPLOMACY & BROTHERHOOD</div><h1>Liên minh</h1>{state?.alliance ? <div className="v06-alliance-card"><div className="alliance-seal">{state.alliance.tag}</div><div><span>ALLIANCE · {state.alliance.role.toUpperCase()}</span><h2>{state.alliance.name}</h2><p>{state.alliance.members} thành viên · Mã gia nhập <b>{state.alliance.joinCode}</b></p></div></div> : <><p className="v06-intro">Thành lập liên minh của riêng anh hoặc gia nhập một liên minh bằng mã mời.</p><div className="v06-form-grid"><section><h3>Thành lập liên minh</h3><label>TÊN LIÊN MINH<input value={allianceName} onChange={e=>setAllianceName(e.target.value)} placeholder="Ví dụ: Order of Dawn" maxLength={32}/></label><label>THẺ LIÊN MINH<input value={allianceTag} onChange={e=>setAllianceTag(e.target.value.toUpperCase().slice(0,5))} placeholder="PUNNA" maxLength={5}/></label><button className="gold-action" onClick={()=>void createAlliance()} disabled={allianceBusy}>THÀNH LẬP <ArrowRight size={14}/></button></section><section><h3>Gia nhập liên minh</h3><label>MÃ MỜI<input value={joinCode} onChange={e=>setJoinCode(e.target.value.toUpperCase())} placeholder="Nhập mã 8 ký tự" maxLength={12}/></label><p className="v06-hint">Nhận mã mời từ thủ lĩnh của liên minh muốn tham gia.</p><button className="v06-outline" onClick={()=>void joinAlliance()} disabled={allianceBusy}>GIA NHẬP LIÊN MINH <ArrowRight size={14}/></button></section></div></>}</div>}
      {tab==='quests' && <div className="content-panel v06-panel"><div className="game-eyebrow">IMPERIAL OBJECTIVES</div><h1>Nhiệm vụ hằng ngày</h1><p className="v06-intro">Hoàn thành mục tiêu để nhận tài nguyên. Nhiệm vụ làm mới mỗi ngày.</p><div className="v06-quest-list">{(state?.quests || []).map(q=><article className="v06-quest" key={q.id}><div className="quest-icon"><ScrollText size={19}/></div><div className="quest-copy"><b>{q.title}</b><p>{q.description}</p><small>Phần thưởng: {q.food} 🌾 · {q.wood} 🪵 · {q.stone} 🪨 · {q.gold} 🪙</small></div><button className={q.claimed?'v06-claimed':'v06-claim'} disabled={q.claimed} onClick={()=>void claimQuest(q.id)}>{q.claimed?'ĐÃ NHẬN':'NHẬN THƯỞNG'}</button></article>)}</div><div className="v06-hint">Một số nhiệm vụ yêu cầu anh nâng cấp lãnh thổ hoặc tham gia liên minh trước khi nhận thưởng.</div></div>}
      {tab==='profile' && <div className="content-panel"><div className="game-eyebrow">PLAYER IDENTITY</div><h1>Hồ sơ người chơi</h1><div className="profile-hero"><div className="profile-avatar">{profile.displayName.slice(0,1).toUpperCase()}</div><div><h2>{profile.displayName}</h2><p>{profile.accountType === 'punna' ? 'PUNNA ID' : 'TÀI KHOẢN MẠNG XÃ HỘI'} · {profile.username}</p><span className="profile-verified"><ShieldCheck size={14}/> Tài khoản đã xác thực</span></div></div><div className="profile-details"><div><small>ID NGƯỜI CHƠI</small><b>#{profile.id}</b></div><div><small>NGÀY THAM GIA</small><b>{new Date(profile.createdAt).toLocaleDateString('vi-VN')}</b></div><div><small>LOẠI TÀI KHOẢN</small><b>{profile.accountType==='punna'?'PUNNA ID':'Tài khoản mạng xã hội'}</b></div><div><small>TRẠNG THÁI</small><b>Đang hoạt động</b></div></div><button className="logout-action" onClick={onLogout}><LogOut size={16}/> ĐĂNG XUẤT</button></div>}
      {notice && <div className="game-toast" role="status">{notice}<button onClick={()=>setNotice('')}>×</button></div>}
    </main>
    {showSetup && <div className="setup-overlay"><section className="setup-card"><div className="setup-crest"><CrownIcon size={27}/></div><div className="game-eyebrow">A NEW LEGACY BEGINS</div><h2>Thành lập đế quốc</h2><p>Trước khi bước vào thế giới, hãy đặt nền móng cho đế quốc của anh.</p><label>TÊN ĐẾ QUỐC<input value={empireName} onChange={e=>setEmpireName(e.target.value)} placeholder="Ví dụ: Đế quốc PUNNA" maxLength={32}/></label><label>QUỐC KỲ / BIỂU TƯỢNG<div className="flag-options">{['🏰','🦁','🐉','🦅','⚔️','👑'].map(f=><button type="button" key={f} className={flag===f?'selected':''} onClick={()=>setFlag(f)}>{f}</button>)}</div></label><label>THỂ CHẾ CHÍNH TRỊ<select value={government} onChange={e=>setGovernment(e.target.value)}><option>Feudal Monarchy</option><option>Aristocratic Republic</option><option>Centralized Empire</option><option>Tribal Confederation</option><option>Theocracy</option><option>Merchant Republic</option></select></label>{notice && <div className="setup-error">{notice}</div>}<button className="gold-action" onClick={()=>void finishSetup()} disabled={savingEmpire}>{savingEmpire?'ĐANG LƯU...':'XÁC NHẬN THÀNH LẬP'} <ArrowRight size={16}/></button><small className="setup-disclaimer">Thông tin đế quốc và vị trí lãnh thổ sẽ được lưu vào cơ sở dữ liệu máy chủ.</small></section></div>}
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
  const [hasStarted, setHasStarted] = useState(false)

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
      const contentType = response.headers.get('content-type') || ''
      const responseText = await response.text()
      let data: { message?: string; user?: PlayerProfile } = {}
      if (contentType.includes('application/json')) {
        try { data = JSON.parse(responseText) as { message?: string; user?: PlayerProfile } }
        catch { throw new Error('Máy chủ trả về dữ liệu JSON không hợp lệ. Hãy kiểm tra API trên EthioDeploy.') }
      } else {
        throw new Error(`API đăng nhập đang trả về trang HTML thay vì JSON (HTTP ${response.status}). Hãy kiểm tra Start Command của EthioDeploy phải là: npm start.`)
      }
      if (!response.ok) throw new Error(data.message || `Không thể đồng bộ hồ sơ PUNNA (HTTP ${response.status}).`)
      if (!data.user) throw new Error(data.message || 'Đăng nhập đã xác thực nhưng máy chủ chưa trả về hồ sơ người chơi.')
      setProfile(data.user)
      setHasStarted(false)
      setNotice({ kind: 'success', text: data.message || 'Đăng nhập thành công. Hồ sơ của anh đã sẵn sàng.' })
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
      const data = await callPunnaApi('/api/auth/punna/login', { username: username.trim(), password }) as { message?: string; user?: PlayerProfile }
      if (data.user) { setProfile(data.user); setHasStarted(false) }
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
      if (data.user) { setProfile(data.user); setHasStarted(false) }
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
      setHasStarted(false)
      setNotice({ kind: 'success', text: 'Đã đăng xuất khỏi PUNNA.' })
    } catch {
      setNotice({ kind: 'error', text: 'Không thể đăng xuất lúc này. Hãy thử lại.' })
    } finally { setBusy(false) }
  }

  if (profile && hasStarted) return <WorldScreen profile={profile} onLogout={() => void logout()} />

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

        <section className="auth-panel" aria-label={profile ? 'Tài khoản PUNNA' : 'Chọn phương thức đăng nhập'}>
          <div className="panel-ornament"><span /><Crown size={18} /><span /></div>
          {profile ? <>
            <p className="panel-kicker">ACCOUNT VERIFIED</p>
            <h2>Welcome back, ruler</h2>
            <p className="panel-description">Tài khoản của anh đã đăng nhập thành công. Hồ sơ người chơi đã sẵn sàng.</p>
            <div className="signed-in-card">
              <div className="signed-in-avatar">{(profile.displayName || profile.username || 'P').slice(0, 1).toUpperCase()}</div>
              <div className="signed-in-identity"><b>{profile.displayName || profile.username}</b><span>{profile.accountType === 'punna' ? 'PUNNA ID' : 'SOCIAL ACCOUNT'}</span></div>
              <span className="signed-in-check"><ShieldCheck size={17}/></span>
              <div className="signed-in-details"><span>PLAYER ID</span><b>#{profile.id}</b><span>USERNAME</span><b>{profile.username}</b><span>ACCOUNT STATUS</span><b>Đã xác thực</b></div>
            </div>
            <button className="signed-in-start" type="button" onClick={() => setHasStarted(true)}>BẮT ĐẦU <ArrowRight size={17}/></button>
            <button className="signed-in-logout" type="button" onClick={() => void logout()}><LogOut size={14}/> ĐĂNG XUẤT</button>
          </> : <>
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
          </>}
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