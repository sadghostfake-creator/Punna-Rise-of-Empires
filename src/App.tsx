import { useEffect, useState } from 'react'
import { createPortal } from 'react-dom'
import type { CSSProperties } from 'react'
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
type Building = { key:string; level:number }
type Construction = { id:number; key:string; targetLevel:number; startedAt:string; completesAt:string; secondsRemaining:number }
type GameState = { buildings:Building[]; construction:Construction|null; serverNow:string; worldTime:string; empire: (PlayerEmpire & { x:number; y:number; territoryLevel:number; population:number; food:number; wood:number; stone:number; gold:number }) | null; world: WorldEmpire[]; alliance: { id:number; name:string; tag:string; joinCode:string; role:string; members:number } | null; quests: { id:number; key:string; title:string; description:string; food:number; wood:number; stone:number; gold:number; claimed:boolean }[] }

type GameTab = 'dashboard' | 'world' | 'empire' | 'resources' | 'alliance' | 'quests' | 'profile'
type FlagDesign = { shape: 'rectangle' | 'swallowtail' | 'shield' | 'pennon' | 'triangle' | 'gonfalon'; pattern: 'plain' | 'horizontal' | 'vertical' | 'diagonal' | 'cross' | 'saltire' | 'border' | 'quartered' | 'chevron' | 'roundel'; symbol: string; primary: string; secondary: string }
const flagSymbols = ['♜','♛','⚜','✠','✥','☼','♞','⚔','♟','❖','✶','♌','♑','♒','♖','⚒','☾','✧','♘','♕','✣','✢','♙','♗']
const flagPatterns: { id: FlagDesign['pattern']; vi: string; en: string }[] = [
  {id:'plain',vi:'Một màu',en:'Solid'}, {id:'horizontal',vi:'Sọc ngang',en:'Horizontal'}, {id:'vertical',vi:'Sọc dọc',en:'Vertical'},
  {id:'diagonal',vi:'Chéo',en:'Diagonal'}, {id:'cross',vi:'Chữ thập',en:'Cross'}, {id:'saltire',vi:'Chữ X',en:'Saltire'},
  {id:'border',vi:'Viền cổ điển',en:'Border'}, {id:'quartered',vi:'Chia bốn',en:'Quartered'}, {id:'chevron',vi:'Mũi nhọn',en:'Chevron'}, {id:'roundel',vi:'Huy hiệu tròn',en:'Roundel'}
]
const flagColors = ['#8f1d24','#173d68','#1f583d','#d5a62e','#eee7d5','#252525','#593d78','#b85e28','#4b7779','#a6a6a6']
const governments = [
  { id:'Feudal Monarchy', vi:'Quân chủ phong kiến', en:'Feudal Monarchy', icon:'👑', image:'♛', descriptionVi:'Nhà vua đứng đầu vương quốc, phân chia quyền quản lý lãnh địa cho các lãnh chúa và quý tộc. Quyền lực dựa trên lòng trung thành và nghĩa vụ phong kiến.', descriptionEn:'A monarch rules the realm while nobles govern lands in exchange for loyalty and feudal duties.', benefitsVi:['Tăng hiệu quả tuyển mộ quân đội','Củng cố phòng thủ lãnh thổ','Dễ duy trì trật tự tại các vùng đất'], benefitsEn:['Improved army recruitment','Stronger territorial defense','Easier stability across owned lands'], privilegeVi:'Sắc lệnh Hoàng gia: tăng khả năng huy động lực lượng khi phòng thủ.', privilegeEn:'Royal Decree: improves the ability to mobilize forces for defense.', drawbackVi:'Chi phí duy trì tầng lớp quý tộc cao hơn.', drawbackEn:'Higher upkeep for the noble class.' },
  { id:'Aristocratic Republic', vi:'Cộng hòa quý tộc', en:'Aristocratic Republic', icon:'🏛️', image:'⚖', descriptionVi:'Một hội đồng gồm các gia tộc quyền thế cùng tham gia điều hành quốc gia. Quyết sách được thông qua bằng thương lượng và biểu quyết giữa giới quý tộc.', descriptionEn:'A council of influential houses governs through negotiation and votes among the aristocracy.', benefitsVi:['Tăng hiệu quả quản trị','Giảm bất ổn chính trị','Cải thiện quan hệ ngoại giao'], benefitsEn:['More efficient administration','Reduced political instability','Improved diplomatic relations'], privilegeVi:'Viện Nguyên lão: nhận thêm lợi thế khi thiết lập hiệp ước.', privilegeEn:'Senate: gain an advantage when establishing treaties.', drawbackVi:'Quyết định lớn có thể mất nhiều thời gian.', drawbackEn:'Major decisions may take longer.' },
  { id:'Centralized Empire', vi:'Đế chế tập quyền', en:'Centralized Empire', icon:'🏰', image:'♜', descriptionVi:'Hoàng đế và triều đình nắm quyền điều hành tập trung. Mệnh lệnh được truyền xuống các tỉnh thông qua hệ thống quan lại thống nhất.', descriptionEn:'The emperor and central court govern directly through a unified bureaucracy across the provinces.', benefitsVi:['Tăng tốc độ xây dựng công trình','Điều phối tài nguyên hiệu quả','Tăng hiệu quả quản lý lãnh thổ'], benefitsEn:['Faster construction','More efficient resource coordination','Improved territorial administration'], privilegeVi:'Chiếu chỉ Đế quốc: giảm thời gian của một số công trình.', privilegeEn:'Imperial Edict: reduces the time required for selected buildings.', drawbackVi:'Bộ máy trung ương tiêu tốn nhiều tài nguyên.', drawbackEn:'The central administration consumes more resources.' },
  { id:'Tribal Confederation', vi:'Liên minh bộ tộc', en:'Tribal Confederation', icon:'🐺', image:'⚒', descriptionVi:'Nhiều bộ tộc tự trị liên kết dưới một thủ lĩnh tối cao hoặc hội đồng. Mỗi bộ tộc giữ bản sắc riêng nhưng phối hợp khi có lợi ích chung.', descriptionEn:'Autonomous tribes unite under a high chief or council while retaining their own identities.', benefitsVi:['Tăng khả năng mở rộng vùng ảnh hưởng','Linh hoạt trong thám hiểm','Giảm chi phí phát triển ban đầu'], benefitsEn:['Greater influence expansion','Flexible exploration','Lower early development costs'], privilegeVi:'Hội đồng Bộ tộc: nhận lợi thế khi khám phá vùng đất mới.', privilegeEn:'Tribal Council: gain an advantage when exploring new lands.', drawbackVi:'Khó duy trì sự thống nhất giữa các bộ tộc.', drawbackEn:'Maintaining unity among tribes can be difficult.' },
  { id:'Theocracy', vi:'Thần quyền', en:'Theocracy', icon:'☀️', image:'✥', descriptionVi:'Tôn giáo giữ vai trò trung tâm trong đời sống và quản trị. Người đứng đầu tôn giáo hoặc hội đồng giáo sĩ có ảnh hưởng lớn đến các quyết sách.', descriptionEn:'Religion plays a central role in public life and governance, with clergy or a spiritual leader shaping policy.', benefitsVi:['Tăng sự gắn kết cộng đồng','Cải thiện ổn định nội bộ','Tăng sức ảnh hưởng văn hóa'], benefitsEn:['Stronger community cohesion','Improved internal stability','Greater cultural influence'], privilegeVi:'Lễ hội Đức tin: củng cố tinh thần và sự đoàn kết của dân chúng.', privilegeEn:'Festival of Faith: strengthens public morale and unity.', drawbackVi:'Một số thay đổi xã hội và ngoại giao kém linh hoạt.', drawbackEn:'Some social and diplomatic changes are less flexible.' },
  { id:'Merchant Republic', vi:'Cộng hòa thương nhân', en:'Merchant Republic', icon:'⚓', image:'⚖', descriptionVi:'Các thương hội, chủ tàu và hội đồng thương nhân tham gia điều hành quốc gia. Thịnh vượng phụ thuộc vào mạng lưới trao đổi và tuyến thương mại.', descriptionEn:'Merchant guilds, shipowners and trade councils help govern the state, whose prosperity relies on commerce.', benefitsVi:['Tăng hiệu quả giao thương','Cải thiện nguồn thu vàng','Mở rộng quan hệ với các thành bang'], benefitsEn:['More efficient trade','Improved gold income','Broader relations with city-states'], privilegeVi:'Đặc quyền Thương hội: nhận lợi thế khi giao thương với quốc gia khác.', privilegeEn:'Guild Privilege: gain an advantage when trading with other realms.', drawbackVi:'Phụ thuộc nhiều hơn vào tuyến thương mại an toàn.', drawbackEn:'Greater dependence on secure trade routes.' },
]
function FlagMark({ value, large = false }: { value: string; large?: boolean }) {
  let design: FlagDesign = { shape:'rectangle', pattern:'horizontal', symbol:value || '♜', primary:'#8f1d24', secondary:'#d5a62e' }
  try {
    const parsed = JSON.parse(value)
    if (parsed && parsed.kind === 'punna-flag') design = { ...design, ...parsed, pattern:parsed.pattern || 'horizontal' }
  } catch { /* legacy emblem */ }
  const shape = ['rectangle','swallowtail','shield','pennon','triangle','gonfalon'].includes(design.shape) ? design.shape : 'rectangle'
  const pattern = flagPatterns.some(item=>item.id===design.pattern) ? design.pattern : 'horizontal'
  return <span className={`flag-mark ${large?'large':''} shape-${shape}`} style={{ ['--flag-primary' as string]:design.primary, ['--flag-secondary' as string]:design.secondary } as CSSProperties}>
    <span className={`flag-field pattern-${pattern}`} aria-hidden="true" />
    <span className="flag-symbol">{design.symbol}</span>
  </span>
}

function WorldScreen({ profile, onLogout }: { profile: PlayerProfile; onLogout: () => void }) {
  const [state, setState] = useState<GameState | null>(null)
  const [loading, setLoading] = useState(true)
  const [showSetup, setShowSetup] = useState(false)
  const [savingEmpire, setSavingEmpire] = useState(false)
  const [tab, setTab] = useState<GameTab>('dashboard')
  const [empireName, setEmpireName] = useState('')
  const [government, setGovernment] = useState('Feudal Monarchy')
  const [flagShape, setFlagShape] = useState<FlagDesign['shape']>('rectangle')
  const [flagPattern, setFlagPattern] = useState<FlagDesign['pattern']>('horizontal')
  const [flagSymbol, setFlagSymbol] = useState('⚜')
  const [flagPrimary, setFlagPrimary] = useState('#8f1d24')
  const [flagSecondary, setFlagSecondary] = useState('#d5a62e')
  const [language, setLanguage] = useState<'VI'|'EN'>('VI')
  const [selectedGovernment, setSelectedGovernment] = useState('Feudal Monarchy')
  const [notice, setNotice] = useState('')
  const [allianceName, setAllianceName] = useState('')
  const [allianceTag, setAllianceTag] = useState('')
  const [joinCode, setJoinCode] = useState('')
  const [allianceBusy, setAllianceBusy] = useState(false)
  const [upgradeBusy, setUpgradeBusy] = useState(false)
  const [buildingBusy, setBuildingBusy] = useState(false)
  const [clockNow, setClockNow] = useState(Date.now())

  const loadState = async () => {
    const response = await fetch('/api/game/state', { credentials: 'include' })
    const data = await response.json().catch(() => ({})) as GameState & { message?: string }
    if (!response.ok) throw new Error(data.message || 'Không thể tải dữ liệu thế giới.')
    setState(data)
    if (!data.empire) setShowSetup(true)
  }

  useEffect(() => {
    const clock = window.setInterval(() => setClockNow(Date.now()), 1000)
    const poll = window.setInterval(() => { if (document.visibilityState === 'visible') void loadState().catch(() => {}) }, 30000)
    let active = true
    fetch('/api/game/state', { credentials: 'include' })
      .then(async response => {
        const data = await response.json().catch(() => ({})) as GameState & { message?: string }
        if (!response.ok) throw new Error(data.message || 'Không thể tải dữ liệu thế giới.')
        if (active) { setState(data); if (!data.empire) setShowSetup(true) }
      })
      .catch(error => { if (active) setNotice(error instanceof Error ? error.message : 'Lỗi kết nối máy chủ.') })
      .finally(() => { if (active) setLoading(false) })
    return () => { active = false; window.clearInterval(clock); window.clearInterval(poll) }
  }, [])

  const empire = state?.empire || null
  const t = (vi:string, en:string) => language === 'VI' ? vi : en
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
      const emblem = JSON.stringify({ kind:'punna-flag', shape:flagShape, pattern:flagPattern, symbol:flagSymbol, primary:flagPrimary, secondary:flagSecondary })
      await apiAction('/api/game/empire', { empireName:empireName.trim(), emblem, government })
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

  const startBuilding = async (buildingKey:string) => {
    setBuildingBusy(true); setNotice('')
    try { const data = await apiAction('/api/game/buildings/start', { buildingKey }); await loadState(); setNotice(data.message || 'Đã đưa công trình vào xây dựng.') }
    catch (error) { setNotice(error instanceof Error ? error.message : 'Không thể bắt đầu xây dựng.') }
    finally { setBuildingBusy(false) }
  }
  const remainingSeconds = state?.construction ? Math.max(0, Math.ceil((new Date(state.construction.completesAt).getTime()-clockNow)/1000)) : 0
  const formatDuration = (seconds:number) => `${Math.floor(seconds/3600).toString().padStart(2,'0')}:${Math.floor(seconds%3600/60).toString().padStart(2,'0')}:${(seconds%60).toString().padStart(2,'0')}`
  const worldClock = state?.worldTime ? new Date(new Date(state.worldTime).getTime() + Math.max(0,clockNow-new Date(state.serverNow).getTime())*4) : new Date(clockNow)
  const buildingCatalog = [
    {key:'keep',name:'Đại sảnh',icon:'🏰',desc:'Trung tâm quyền lực'}, {key:'farm',name:'Nông trại',icon:'🌾',desc:'Sản xuất lương thực'},
    {key:'lumber',name:'Trại đốn gỗ',icon:'🪵',desc:'Khai thác gỗ'}, {key:'quarry',name:'Mỏ đá',icon:'⛏️',desc:'Khai thác đá'},
    {key:'forge',name:'Lò rèn',icon:'⚒️',desc:'Chế tác công cụ'}, {key:'barracks',name:'Doanh trại',icon:'⚔️',desc:'Huấn luyện quân'}, {key:'walls',name:'Tường thành',icon:'🧱',desc:'Gia cố phòng thủ'},
  ]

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
    { id:'dashboard' as const, label:t('Tổng quan','Dashboard'), icon:Compass },
    { id:'world' as const, label:t('Bản đồ thế giới','World Map'), icon:Globe2 },
    { id:'empire' as const, label:t('Đế quốc của tôi','My Empire'), icon:Castle },
    { id:'resources' as const, label:t('Tài nguyên','Resources'), icon:Gem },
    { id:'alliance' as const, label:t('Liên minh','Alliance'), icon:Users },
    { id:'quests' as const, label:t('Nhiệm vụ','Quests'), icon:ScrollText },
    { id:'profile' as const, label:t('Hồ sơ người chơi','Player Profile'), icon:UserRound },
  ]
  const resourceItems = [
    { key:'food', label:t('Lương thực','Food'), value:empire?.food ?? 0, icon:'🌾', rate:t('+80 / giờ','+80 / hour') },
    { key:'wood', label:t('Gỗ','Wood'), value:empire?.wood ?? 0, icon:'🪵', rate:t('+55 / giờ','+55 / hour') },
    { key:'stone', label:t('Đá','Stone'), value:empire?.stone ?? 0, icon:'🪨', rate:t('+40 / giờ','+40 / hour') },
    { key:'gold', label:t('Vàng','Gold'), value:empire?.gold ?? 0, icon:'🪙', rate:t('+18 / giờ','+18 / hour') },
  ]

  if (loading) return <div className="game-loading"><div className="game-brand-crest"><CrownIcon size={24}/></div><span>{t('ĐANG ĐỒNG BỘ THẾ GIỚI PUNNA…','SYNCING THE PUNNA WORLD…')}</span></div>

  return <div className="game-shell">
    <header className="game-topbar"><div className="game-brand"><span className="game-brand-crest"><CrownIcon size={19}/></span><span>PUNNA <b>RISE OF EMPIRES · 0.8</b></span></div><div className="game-top-right"><button className="language-button game-language" type="button" onClick={()=>setLanguage(language==='VI'?'EN':'VI')}>{language==='VI'?'🇻🇳 VI':'🇬🇧 EN'} <ChevronDown size={13}/></button><span className="world-live"><i/> {t('THẾ GIỚI CHUNG · TRỰC TUYẾN','SHARED WORLD · ONLINE')}</span><button className="game-user" onClick={() => setTab('profile')}><UserRound size={16}/>{profile.displayName}<ChevronDown size={14}/></button></div></header>
    <aside className="game-sidebar"><div className="sidebar-caption">{t('ĐẾ QUỐC','THE REALM')}</div>{nav.map(item => <button key={item.id} className={`side-link ${tab===item.id?'active':''}`} onClick={()=>setTab(item.id)}><item.icon size={17}/>{item.label}</button>)}<div className="sidebar-bottom"><button className="side-link" onClick={onLogout}><LogOut size={16}/> {t('Đăng xuất','Log out')}</button></div></aside>
    <main className="game-main v06-main">
      {tab==='dashboard' && <>
        <div className="game-heading"><div><div className="game-eyebrow">THE EMPIRE AWAITS</div><h1>{t('Trung tâm đế quốc','Empire Dashboard')}</h1><p>{t('Chào mừng trở lại','Welcome back')}, {profile.displayName}. {t('Di sản của anh vẫn đang được lưu giữ.','Your legacy is being preserved.')}</p></div><div className="world-coordinates"><i className="status-dot"/> DỮ LIỆU ĐỒNG BỘ TRỰC TUYẾN</div></div>
        {empire ? <>
          <div className="v06-empire-hero"><div className="v06-hero-mark"><FlagMark value={empire.emblem}/></div><div className="v06-hero-copy"><span>YOUR SOVEREIGN REALM</span><h2>{empire.empireName}</h2><p>{empire.government} · Lãnh thổ cấp {empire.territoryLevel}</p></div><button className="v06-outline" onClick={()=>setTab('empire')}>QUẢN LÝ ĐẾ QUỐC <ArrowRight size={14}/></button></div>
          <div className="v06-stat-grid"><div className="v06-stat"><small>DÂN SỐ</small><b>{Number(empire.population).toLocaleString('vi-VN')}</b><span>Người dân trong đế quốc</span></div><div className="v06-stat"><small>LÃNH THỔ</small><b>CẤP {empire.territoryLevel}</b><span>Vùng đất đã kiểm soát</span></div><div className="v06-stat"><small>LIÊN MINH</small><b>{state?.alliance ? state.alliance.tag : 'ĐỘC LẬP'}</b><span>{state?.alliance ? state.alliance.name : 'Chưa liên kết đồng minh'}</span></div><div className="v06-stat"><small>THẾ GIỚI</small><b>{state?.world.length || 0}</b><span>Đế quốc đã khai lập</span></div></div>
          <div className="v06-section-head"><div><span>THE TREASURY</span><h3>Kho tài nguyên</h3></div><button className="v06-text-button" onClick={()=>setTab('resources')}>XEM CHI TIẾT <ArrowRight size={13}/></button></div>
          <div className="v06-resource-grid">{resourceItems.map(item=><div className="v06-resource-card" key={item.key}><span>{item.icon}</span><div><small>{item.label}</small><b>{Number(item.value).toLocaleString('vi-VN')}</b><em>{item.rate}</em></div></div>)}</div>
          <div className="v06-bottom-grid"><button className="v06-action-card" onClick={()=>setTab('world')}><Globe2/><b>Khám phá thế giới</b><small>Quan sát các đế quốc trong bản đồ chung</small><ArrowRight/></button><button className="v06-action-card" onClick={()=>setTab('quests')}><ScrollText/><b>Nhiệm vụ hôm nay</b><small>Hoàn thành mục tiêu và nhận tài nguyên</small><ArrowRight/></button><button className="v06-action-card" onClick={()=>setTab('alliance')}><Users/><b>Liên minh</b><small>Kết nối với những người chơi khác</small><ArrowRight/></button></div>
        </> : <div className="empty-state"><Castle size={35}/><h2>Chưa thành lập đế quốc</h2><p>Hãy đặt nền móng cho vương triều của anh để bước vào thế giới chung.</p><button className="gold-action" onClick={()=>setShowSetup(true)}>THÀNH LẬP ĐẾ QUỐC</button></div>}
      </>}
      {tab==='world' && <>
        <div className="game-heading"><div><div className="game-eyebrow">ONE SHARED PERSISTENT WORLD</div><h1>{t('Bản đồ thế giới','World Map')}</h1><p>{t('Các đế quốc được lưu trên cùng một cơ sở dữ liệu thế giới.','All empires share the same world database.')}</p></div><div className="world-coordinates"><i className="status-dot"/> {state?.world.length || 0} ĐẾ QUỐC ĐÃ KHAI LẬP</div></div>
        <div className="map-frame"><div className="map-toolbar"><span><Map size={15}/> THẾ GIỚI ĐÃ BIẾT</span><span className="map-zoom">WORLD GRID · 1100 × 650</span></div><div className="world-map-art"><svg viewBox="0 0 1100 650" role="img" aria-label="Bản đồ địa hình cổ đại PUNNA"><defs><linearGradient id="oldSea" x2="0" y2="1"><stop stopColor="#526b69"/><stop offset="1" stopColor="#243f43"/></linearGradient><linearGradient id="oldLand" x2=".8" y2="1"><stop stopColor="#c7b88c"/><stop offset=".5" stopColor="#a99b70"/><stop offset="1" stopColor="#817b58"/></linearGradient><filter id="oldPaper"><feTurbulence type="fractalNoise" baseFrequency=".55" numOctaves="3"/><feColorMatrix values=".4 0 0 0 .4 .4 0 0 0 .34 .4 0 0 0 .22 0 0 0 .22 0"/></filter><pattern id="oldDots" width="7" height="7" patternUnits="userSpaceOnUse"><circle cx="1" cy="1" r=".7" fill="#514a36" opacity=".25"/></pattern></defs><rect width="1100" height="650" fill="url(#oldSea)"/><path d="M-30 160Q65 112 144 142T292 125Q350 92 425 140T555 155Q635 118 707 155T845 137Q960 98 1135 158L1120 520Q1025 565 945 533T800 570Q710 550 630 580T465 555Q365 590 280 552T105 565L-25 520Z" fill="url(#oldLand)" stroke="#e0d1a5" strokeWidth="5"/><path d="M-30 160Q65 112 144 142T292 125Q350 92 425 140T555 155Q635 118 707 155T845 137Q960 98 1135 158L1120 520Q1025 565 945 533T800 570Q710 550 630 580T465 555Q365 590 280 552T105 565L-25 520Z" fill="url(#oldDots)"/><path d="M65 205Q125 165 190 195T305 185M100 245Q180 205 260 238T390 218M430 190Q490 150 550 195T675 200M690 225Q770 180 840 220T980 205M170 470Q255 420 340 460T500 460M560 490Q660 430 740 470T920 470" fill="none" stroke="#6e704f" strokeWidth="2" opacity=".55"/><path d="M350 145Q390 205 365 275T430 370T395 535M710 165Q670 245 730 315T785 490" fill="none" stroke="#527c7a" strokeWidth="13" opacity=".85"/><path d="M350 145Q390 205 365 275T430 370T395 535M710 165Q670 245 730 315T785 490" fill="none" stroke="#c2d0b2" strokeWidth="2" opacity=".7"/><g fill="#666c50" stroke="#d4c69a" strokeWidth="2"><path d="m130 190 24-58 27 58-27-15Z M175 205l31-72 33 72-33-17Z M220 193l23-51 25 51-25-12Z M490 185l28-64 30 64-30-15Z M535 203l34-76 35 76-35-18Z M585 210l24-54 27 54-27-13Z M840 180l28-62 30 62-30-15Z M885 198l26-58 28 58-28-14Z"/></g><path d="M80 330Q190 285 295 325T500 340T700 350T930 325" fill="none" stroke="#d7c59a" strokeWidth="4" strokeDasharray="10 10" opacity=".75"/><path d="M0 0H1100V650H0Z" filter="url(#oldPaper)" opacity=".22"/><g fill="#e4d7b7" fontFamily="Georgia,serif" letterSpacing="5" opacity=".75"><text x="150" y="90" fontSize="17">THE WESTERN REACH</text><text x="455" y="95" fontSize="17">GREENLANDS</text><text x="815" y="100" fontSize="17">EASTERN MARCH</text></g></svg>
          <div className="map-territory-layer">{(state?.world || []).map(item=><button key={item.id} className={`map-empire-pin ${String(item.id)===String(empire?.id)?'own':''}`} style={{left:`${Math.max(4,Math.min(96,item.x/1100*100))}%`,top:`${Math.max(8,Math.min(90,item.y/650*100))}%`}} title={`${item.empireName} · ${item.ruler || 'Ruler'}`} onClick={()=>setNotice(`${item.empireName} · Lãnh thổ cấp ${item.territoryLevel}`)}><span><FlagMark value={item.emblem}/></span><small>{item.empireName}</small></button>)}</div>
          <div className="map-compass">N<br/><span>✦</span></div><div className="map-scale">━━━ 100 km</div></div><div className="map-legend"><span><i className="legend-land"/> Địa hình tự nhiên</span><span><i className="legend-water"/> Sông & biển</span><span>◆ Lãnh thổ đế quốc</span></div></div>
        <div className="map-bottom-grid"><div className="info-tile"><span className="tile-icon"><Globe2 size={18}/></span><div><b>Thế giới chung</b><small>Dữ liệu lãnh thổ được chia sẻ giữa người chơi</small></div></div><div className="info-tile"><span className="tile-icon"><Castle size={18}/></span><div><b>{empire?.empireName || 'Chưa có đế quốc'}</b><small>{empire ? `Tọa độ ${empire.x}, ${empire.y}` : 'Hãy thành lập đế quốc'}</small></div></div><div className="info-tile"><span className="tile-icon"><ShieldCheck size={18}/></span><div><b>{state?.world.length || 0} đế quốc</b><small>Được tải trực tiếp từ máy chủ</small></div></div></div>
      </>}
      {tab==='empire' && <div className="empire-realm-page">
        <div className="game-heading"><div><div className="game-eyebrow">YOUR LIVING KINGDOM</div><h1>{empire?.empireName || 'Đế quốc của tôi'}</h1><p>{empire?.government} · Lãnh thổ cấp {empire?.territoryLevel}</p></div><div className="realm-clock"><span>THỜI GIAN THẾ GIỚI</span><b>{worldClock.toLocaleDateString('vi-VN',{day:'2-digit',month:'short',year:'numeric'})} · {worldClock.toLocaleTimeString('vi-VN',{hour:'2-digit',minute:'2-digit',second:'2-digit'})}</b><small>1 giờ thực = 4 giờ trong game</small></div></div>
        {empire ? <>
          <div className="realm-resource-strip">{resourceItems.map(item=><div key={item.key}><span>{item.icon}</span><small>{item.label}</small><b>{Number(item.value).toLocaleString('vi-VN')}</b></div>)}</div>
          <section className="realm-landscape"><div className="realm-landscape-top"><span>VÙNG ĐẤT HOÀNG GIA</span><small>COORDINATES · {empire.x}, {empire.y}</small></div>
            <div className="realm-terrain-scene"><svg viewBox="0 0 1200 520" preserveAspectRatio="xMidYMid slice" aria-label="Toàn cảnh vùng đất đế quốc"><defs><linearGradient id="realmSky" x2="0" y2="1"><stop stopColor="#a9b39a"/><stop offset=".55" stopColor="#d4c69c"/><stop offset="1" stopColor="#8b9b72"/></linearGradient><linearGradient id="realmGround" x2="0" y2="1"><stop stopColor="#8c9a65"/><stop offset="1" stopColor="#465d3d"/></linearGradient><linearGradient id="realmRiver" x2="1" y2="1"><stop stopColor="#91b8b1"/><stop offset="1" stopColor="#466e70"/></linearGradient><filter id="realmGrain"><feTurbulence type="fractalNoise" baseFrequency=".7" numOctaves="2"/><feColorMatrix values=".35 0 0 0 .2 .35 0 0 0 .2 .35 0 0 0 .2 0 0 0 .12 0"/></filter></defs><rect width="1200" height="520" fill="url(#realmSky)"/><path d="M0 220 130 100 250 205 355 85 490 215 610 92 760 215 900 112 1040 220 1200 105V520H0Z" fill="#69775d"/><path d="m0 270 120-80 130 75 110-95 140 95 130-105 140 100 140-85 150 105 140-75v295H0Z" fill="#7d8965"/><path d="M0 330Q180 260 330 330T650 325T930 340T1200 300V520H0Z" fill="url(#realmGround)"/><path d="M800 210Q720 270 790 330T730 520" fill="none" stroke="url(#realmRiver)" strokeWidth="36"/><path d="M800 210Q720 270 790 330T730 520" fill="none" stroke="#d0dfc4" strokeWidth="3" opacity=".45"/><g fill="#344c34" opacity=".9"><path d="m80 330 28-82 28 82Z M125 340l35-100 35 100Z M185 332l27-78 27 78Z M980 345l35-90 35 90Z M1030 350l34-98 34 98Z M1080 344l27-80 27 80Z"/></g><path d="M0 405Q180 360 350 420T700 410T1000 420T1200 390" fill="none" stroke="#c6b17d" strokeWidth="12" opacity=".8"/><path d="M0 405Q180 360 350 420T700 410T1000 420T1200 390" fill="none" stroke="#594c35" strokeWidth="2" strokeDasharray="14 12"/><rect width="1200" height="520" filter="url(#realmGrain)" opacity=".12"/></svg>
              <div className="realm-village-glow"/>{state?.buildings.some(b=>b.key==='keep') && <div className="realm-building-scene keep-scene"><span>🏰</span><small>ĐẠI SẢNH</small></div>}{state?.buildings.some(b=>b.key==='farm') && <div className="realm-building-scene farm-scene"><span>🌾</span><small>NÔNG TRẠI</small></div>}{state?.buildings.some(b=>b.key==='lumber') && <div className="realm-building-scene lumber-scene"><span>🪵</span><small>TRẠI GỖ</small></div>}{state?.buildings.some(b=>b.key==='forge') && <div className="realm-building-scene forge-scene"><span>⚒️</span><small>LÒ RÈN</small></div>}<div className="realm-flagpole"><i/><b><FlagMark value={empire.emblem}/></b></div><div className="realm-scene-caption"><b>{empire.empireName}</b><span>THE HEART OF YOUR REALM</span></div>
            </div><div className="realm-scene-footer"><span><i/> LÃNH THỔ ĐANG PHÁT TRIỂN</span><span>DÂN SỐ · {Number(empire.population).toLocaleString('vi-VN')}</span></div>
          </section>
          <div className="realm-build-head"><div><div className="game-eyebrow">IMPERIAL ARCHITECTURE</div><h2>Xây dựng & kiến trúc</h2><p>Xây công trình mới hoặc nâng cấp những kiến trúc hiện có.</p></div><div className="build-queue-status">{state?.construction ? <><span className="queue-pulse"/> ĐANG XÂY DỰNG</> : 'HÀNG ĐỢI TRỐNG'}</div></div>
          {state?.construction && <section className="construction-banner"><div className="construction-icon">{buildingCatalog.find(b=>b.key===state.construction?.key)?.icon || '🏗️'}</div><div className="construction-copy"><b>{buildingCatalog.find(b=>b.key===state.construction?.key)?.name} · Cấp {state.construction.targetLevel}</b><small>Hoàn thành lúc {new Date(state.construction.completesAt).toLocaleString('vi-VN')}</small><div className="construction-progress"><i style={{width:`${Math.min(100,Math.max(0,100-(remainingSeconds/(Math.max(1,(new Date(state.construction.completesAt).getTime()-new Date(state.construction.startedAt).getTime())/1000))*100)))}%`}}/></div></div><strong>{formatDuration(remainingSeconds)}</strong></section>}
          <div className="realm-building-grid">{buildingCatalog.map(building=>{const level=state?.buildings.find(b=>b.key===building.key)?.level || 0;const active=state?.construction?.key===building.key;const target=level+1;const mult=Math.pow(target,1.65);const baseCosts:Record<string,number[]>={keep:[120,180,120,45],farm:[80,140,35,20],lumber:[70,90,25,15],quarry:[90,110,40,20],forge:[120,180,130,75],barracks:[180,220,180,90],walls:[100,200,300,80]};const base=baseCosts[building.key] || [0,0,0,0];const costs=base.map(v=>Math.ceil(v*mult));const baseTimes:Record<string,number>={keep:3600,farm:2100,lumber:2400,quarry:3000,forge:7200,barracks:10800,walls:14400};const baseTime=baseTimes[building.key] || 3600;const duration=Math.ceil(baseTime*Math.pow(target,1.72));return <article className={`realm-building-card ${level?'built':''}`} key={building.key}><div className="building-art"><span>{building.icon}</span><small>{level?'ĐÃ XÂY DỰNG':'KHU ĐẤT TRỐNG'}</small></div><div className="building-info"><div><h3>{building.name}</h3><span>CẤP {level}</span></div><p>{building.desc}</p><div className="building-costs"><span>🌾 {costs[0]}</span><span>🪵 {costs[1]}</span><span>🪨 {costs[2]}</span><span>🪙 {costs[3]}</span></div><div className="building-time">◷ {Math.ceil(duration/3600)} giờ {Math.ceil(duration%3600/60)} phút · Cấp {target}</div><button className="gold-action" disabled={buildingBusy || Boolean(state?.construction) || active} onClick={()=>void startBuilding(building.key)}>{active?'ĐANG XÂY DỰNG':level?'NÂNG CẤP CÔNG TRÌNH':'XÂY DỰNG'} <ArrowRight size={14}/></button></div></article>})}</div>
          <div className="v06-upgrade-box realm-territory-upgrade"><div><span>EXPANSION PROJECT</span><h3>Nâng cấp lãnh thổ</h3><p>Mở rộng vùng đất, tăng dân số và nâng cấp giới hạn phát triển đế quốc.</p><small>Chi phí: {300*empire.territoryLevel} 🌾 · {260*empire.territoryLevel} 🪵 · {220*empire.territoryLevel} 🪨 · {120*empire.territoryLevel} 🪙</small></div><button className="gold-action" onClick={()=>void upgradeTerritory()} disabled={upgradeBusy || Boolean(state?.construction)}>{upgradeBusy?'ĐANG XỬ LÝ…':'NÂNG CẤP LÃNH THỔ'} <ArrowRight size={15}/></button></div>
          <div className="v06-note">Thời gian xây dựng chạy theo đồng hồ thực và tiếp tục khi anh ngoại tuyến. Thời gian trong thế giới PUNNA trôi nhanh gấp 4 lần. Công trình càng lên cấp cao, chi phí và thời gian càng tăng.</div>
        </> : <div className="empty-state"><Castle size={35}/><h2>Chưa thành lập đế quốc</h2><button className="gold-action" onClick={()=>setShowSetup(true)}>THÀNH LẬP ĐẾ QUỐC</button></div>}
      </div>}

      {tab==='resources' && <div className="content-panel v06-panel"><div className="game-eyebrow">THE IMPERIAL TREASURY</div><h1>{t('Kho tài nguyên','Resources')}</h1><p className="v06-intro">{t('Tài nguyên được lưu trên máy chủ và tự động tích lũy theo thời gian.','Resources are stored on the server and accumulate over time.')}</p><div className="v06-resource-grid large">{resourceItems.map(item=><div className="v06-resource-card" key={item.key}><span>{item.icon}</span><div><small>{item.label}</small><b>{Number(item.value).toLocaleString('vi-VN')}</b><em>{item.rate}</em></div></div>)}</div><div className="v06-note">Tốc độ sản xuất cơ bản được áp dụng cho mọi đế quốc. Tài nguyên sẽ tiếp tục tích lũy khi anh ngoại tuyến.</div></div>}
      {tab==='alliance' && <div className="content-panel v06-panel"><div className="game-eyebrow">DIPLOMACY & BROTHERHOOD</div><h1>{t('Liên minh','Alliance')}</h1>{state?.alliance ? <div className="v06-alliance-card"><div className="alliance-seal">{state.alliance.tag}</div><div><span>ALLIANCE · {state.alliance.role.toUpperCase()}</span><h2>{state.alliance.name}</h2><p>{state.alliance.members} thành viên · Mã gia nhập <b>{state.alliance.joinCode}</b></p></div></div> : <><p className="v06-intro">Thành lập liên minh của riêng anh hoặc gia nhập một liên minh bằng mã mời.</p><div className="v06-form-grid"><section><h3>Thành lập liên minh</h3><label>TÊN LIÊN MINH<input value={allianceName} onChange={e=>setAllianceName(e.target.value)} placeholder="Ví dụ: Order of Dawn" maxLength={32}/></label><label>THẺ LIÊN MINH<input value={allianceTag} onChange={e=>setAllianceTag(e.target.value.toUpperCase().slice(0,5))} placeholder="PUNNA" maxLength={5}/></label><button className="gold-action" onClick={()=>void createAlliance()} disabled={allianceBusy}>THÀNH LẬP <ArrowRight size={14}/></button></section><section><h3>Gia nhập liên minh</h3><label>MÃ MỜI<input value={joinCode} onChange={e=>setJoinCode(e.target.value.toUpperCase())} placeholder="Nhập mã 8 ký tự" maxLength={12}/></label><p className="v06-hint">Nhận mã mời từ thủ lĩnh của liên minh muốn tham gia.</p><button className="v06-outline" onClick={()=>void joinAlliance()} disabled={allianceBusy}>GIA NHẬP LIÊN MINH <ArrowRight size={14}/></button></section></div></>}</div>}
      {tab==='quests' && <div className="content-panel v06-panel"><div className="game-eyebrow">IMPERIAL OBJECTIVES</div><h1>{t('Nhiệm vụ hằng ngày','Daily Quests')}</h1><p className="v06-intro">Hoàn thành mục tiêu để nhận tài nguyên. Nhiệm vụ làm mới mỗi ngày.</p><div className="v06-quest-list">{(state?.quests || []).map(q=><article className="v06-quest" key={q.id}><div className="quest-icon"><ScrollText size={19}/></div><div className="quest-copy"><b>{q.title}</b><p>{q.description}</p><small>Phần thưởng: {q.food} 🌾 · {q.wood} 🪵 · {q.stone} 🪨 · {q.gold} 🪙</small></div><button className={q.claimed?'v06-claimed':'v06-claim'} disabled={q.claimed} onClick={()=>void claimQuest(q.id)}>{q.claimed?'ĐÃ NHẬN':'NHẬN THƯỞNG'}</button></article>)}</div><div className="v06-hint">Một số nhiệm vụ yêu cầu anh nâng cấp lãnh thổ hoặc tham gia liên minh trước khi nhận thưởng.</div></div>}
      {tab==='profile' && <div className="content-panel"><div className="game-eyebrow">PLAYER IDENTITY</div><h1>{t('Hồ sơ người chơi','Player Profile')}</h1><div className="profile-hero"><div className="profile-avatar">{profile.displayName.slice(0,1).toUpperCase()}</div><div><h2>{profile.displayName}</h2><p>{profile.accountType === 'punna' ? 'PUNNA ID' : 'TÀI KHOẢN MẠNG XÃ HỘI'} · {profile.username}</p><span className="profile-verified"><ShieldCheck size={14}/> Tài khoản đã xác thực</span></div></div><div className="profile-details"><div><small>ID NGƯỜI CHƠI</small><b>#{profile.id}</b></div><div><small>NGÀY THAM GIA</small><b>{new Date(profile.createdAt).toLocaleDateString('vi-VN')}</b></div><div><small>LOẠI TÀI KHOẢN</small><b>{profile.accountType==='punna'?'PUNNA ID':'Tài khoản mạng xã hội'}</b></div><div><small>TRẠNG THÁI</small><b>Đang hoạt động</b></div></div><button className="logout-action" onClick={onLogout}><LogOut size={16}/> ĐĂNG XUẤT</button></div>}
      {notice && <div className="game-toast" role="status">{notice}<button onClick={()=>setNotice('')}>×</button></div>}
    </main>
    {showSetup && createPortal(<div className="setup-overlay" role="presentation"><section className="setup-card setup-card-wide" role="dialog" aria-modal="true" aria-label={language==='VI'?'Thành lập đế quốc':'Found Your Empire'}>
      <div className="setup-header-row"><div><div className="setup-crest"><CrownIcon size={27}/></div><div className="game-eyebrow">A NEW LEGACY BEGINS</div><h2>{language==='VI'?'Thành lập đế quốc':'Found Your Empire'}</h2><p>{language==='VI'?'Tạo dựng danh tính, quốc kỳ và nền tảng cai trị cho quốc gia của anh.':'Create your realm’s identity, flag and system of government.'}</p></div><button className="setup-language" type="button" onClick={()=>setLanguage(language==='VI'?'EN':'VI')}>{language==='VI'?'🇻🇳 Tiếng Việt':'🇬🇧 English'}⌄</button></div>
      <div className="setup-layout"><div className="setup-column">
        <label>{language==='VI'?'TÊN ĐẾ QUỐC':'EMPIRE NAME'}<input value={empireName} onChange={e=>setEmpireName(e.target.value)} placeholder={language==='VI'?'Ví dụ: Đế quốc PUNNA':'e.g. Empire of PUNNA'} maxLength={32}/></label>
        <div className="setup-section-label">{language==='VI'?'THIẾT KẾ QUỐC KỲ':'DESIGN YOUR FLAG'}</div>
        <div className="flag-preview-stage"><FlagMark value={JSON.stringify({kind:'punna-flag',shape:flagShape,pattern:flagPattern,symbol:flagSymbol,primary:flagPrimary,secondary:flagSecondary})} large/><span>{language==='VI'?'XEM TRƯỚC QUỐC KỲ':'FLAG PREVIEW'}</span></div>
        <label>{language==='VI'?'HÌNH DÁNG':'SHAPE'}<div className="flag-shape-options flag-shape-options-rich">{([['rectangle',language==='VI'?'Chữ nhật':'Rectangle'],['swallowtail',language==='VI'?'Đuôi én':'Swallowtail'],['shield',language==='VI'?'Khiên':'Shield'],['pennon',language==='VI'?'Cờ đuôi nhọn':'Pennon'],['triangle',language==='VI'?'Tam giác':'Triangle'],['gonfalon',language==='VI'?'Cờ rủ':'Gonfalon']] as [FlagDesign['shape'],string][]).map(([shape,label])=><button type="button" key={shape} className={flagShape===shape?'selected':''} onClick={()=>setFlagShape(shape)}><span className={`shape-swatch shape-swatch-${shape}`} /><small>{label}</small></button>)}</div></label>
        <label>{language==='VI'?'BỐ CỤC CHIA MÀU':'FLAG PATTERN'}<div className="flag-pattern-options">{flagPatterns.map(item=><button type="button" key={item.id} className={flagPattern===item.id?'selected':''} onClick={()=>setFlagPattern(item.id)}><span className={`pattern-swatch pattern-${item.id}`} /><small>{language==='VI'?item.vi:item.en}</small></button>)}</div></label>
        <label>{language==='VI'?'HUY HIỆU / BIỂU TƯỢNG':'HERALDIC EMBLEM'}<div className="flag-symbol-options">{flagSymbols.map(symbol=><button type="button" key={symbol} className={flagSymbol===symbol?'selected':''} onClick={()=>setFlagSymbol(symbol)}>{symbol}</button>)}</div><small className="flag-editor-note">{language==='VI'?'Ký hiệu kiểu huy hiệu cổ, được in phẳng lên mặt cờ.':'Antique heraldic marks, printed flat onto the banner.'}</small></label>
        <label>{language==='VI'?'MÀU CHÍNH':'PRIMARY COLOR'}<div className="flag-color-options">{flagColors.map(color=><button key={color} type="button" aria-label={color} className={flagPrimary===color?'selected':''} style={{background:color}} onClick={()=>setFlagPrimary(color)} />)}<input aria-label="Custom primary color" type="color" value={flagPrimary} onChange={e=>setFlagPrimary(e.target.value)}/></div></label>
        <label>{language==='VI'?'MÀU PHỤ':'SECONDARY COLOR'}<div className="flag-color-options">{flagColors.map(color=><button key={color} type="button" aria-label={color} className={flagSecondary===color?'selected':''} style={{background:color}} onClick={()=>setFlagSecondary(color)} />)}<input aria-label="Custom secondary color" type="color" value={flagSecondary} onChange={e=>setFlagSecondary(e.target.value)}/></div></label>
      </div><div className="setup-column government-column"><div className="setup-section-label">{language==='VI'?'CHỌN THỂ CHẾ CHÍNH TRỊ':'CHOOSE A GOVERNMENT'}</div><p className="government-intro">{language==='VI'?'Mỗi thể chế có ưu thế, đặc quyền và hạn chế riêng. Chọn để xem thông tin chi tiết.':'Each government has distinct strengths, privileges and trade-offs. Select one to view its details.'}</p><div className="government-choice-grid">{governments.map(g=><button type="button" key={g.id} className={`government-choice ${government===g.id?'selected':''}`} onClick={()=>{setGovernment(g.id);setSelectedGovernment(g.id)}}><span className="government-choice-icon">{g.icon}</span><span><b>{language==='VI'?g.vi:g.en}</b><small>{g.id}</small></span><i>{government===g.id?'✓':'+'}</i></button>)}</div>
        {(() => { const g=governments.find(item=>item.id===selectedGovernment) || governments[0]; return <article className="government-detail"><div className="government-detail-art"><span>{g.image}</span><small>{language==='VI'?'HỆ THỐNG CAI TRỊ':'GOVERNMENT SYSTEM'}</small></div><div className="government-detail-copy"><div className="game-eyebrow">{language==='VI'?g.vi:g.en}</div><p>{language==='VI'?g.descriptionVi:g.descriptionEn}</p><h4>{language==='VI'?'LỢI ÍCH':'BENEFITS'}</h4><ul>{(language==='VI'?g.benefitsVi:g.benefitsEn).map(item=><li key={item}>{item}</li>)}</ul><h4>{language==='VI'?'ĐẶC QUYỀN':'SPECIAL PRIVILEGE'}</h4><p>{language==='VI'?g.privilegeVi:g.privilegeEn}</p><h4>{language==='VI'?'HẠN CHẾ':'TRADE-OFF'}</h4><p>{language==='VI'?g.drawbackVi:g.drawbackEn}</p></div></article> })()}</div></div>
      {notice && <div className="setup-error">{notice}</div>}<div className="setup-footer"><small className="setup-disclaimer">{language==='VI'?'Quốc kỳ và thể chế sẽ được lưu cùng hồ sơ đế quốc trên máy chủ.':'Your flag and government will be saved with your empire on the server.'}</small><button className="gold-action" onClick={()=>void finishSetup()} disabled={savingEmpire}>{savingEmpire?(language==='VI'?'ĐANG LƯU...':'SAVING...'):(language==='VI'?'XÁC NHẬN THÀNH LẬP':'FOUND EMPIRE')} <ArrowRight size={16}/></button></div>
    </section></div>, document.body)}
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