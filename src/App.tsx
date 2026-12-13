import { useEffect, useState } from 'react'
import type { FormEvent } from 'react'
import {
  ArrowLeft, ArrowRight, CheckCircle2, ChevronDown, Crown, Eye, EyeOff,
  KeyRound, LockKeyhole, Mail, Phone, ShieldCheck, Sparkles, UserRound, X, Map, Crown as CrownIcon,
  Castle, Swords, ScrollText, LogOut, Globe2, Compass,
  Wheat, Trees, Mountain, Coins, Hammer, Flag, Handshake, ClipboardList, Pickaxe,
  Landmark, RefreshCw, Clock3,
} from 'lucide-react'
import { FacebookAuthProvider, GoogleAuthProvider, getAuth, signInWithPopup } from 'firebase/auth'
import { initializeApp, getApps } from 'firebase/app'

type ModalMode = 'login' | 'register' | 'otp' | 'reset' | 'resetOtp'
type Notice = { kind: 'error' | 'success' | 'info'; text: string } | null
type PlayerProfile = { id: number | string; username: string; displayName: string; avatar?: string; phoneVerified: boolean; accountType: 'punna' | 'social'; createdAt: string }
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

type GameTab = 'dashboard' | 'world' | 'empire' | 'resources' | 'alliance' | 'quests' | 'profile'
type EmpireState = {
  food: number; wood: number; stone: number; gold: number; population: number; territory: number
  buildings: Record<string, number>; production: Record<string, number>; lastCollectedAt: string
}
type WorldEmpire = { id: number; empireName: string; emblem: string; government: string; rulerName: string; territory: number; population: number; x: number; y: number }
type Alliance = { id: number; name: string; tag: string; leaderName: string; members: number; role?: string }
type Quest = { key: string; title: string; description: string; reward: Record<string, number>; completed: boolean; claimed: boolean }

const resourceMeta = [
  { key: 'food', label: 'Lương thực', icon: Wheat, color: 'resource-food' },
  { key: 'wood', label: 'Gỗ', icon: Trees, color: 'resource-wood' },
  { key: 'stone', label: 'Đá', icon: Mountain, color: 'resource-stone' },
  { key: 'gold', label: 'Vàng', icon: Coins, color: 'resource-gold' },
] as const
const buildingMeta = [
  { key: 'farm', name: 'Nông trại', icon: Wheat, description: 'Tăng sản lượng lương thực +20 mỗi giờ.', cost: { food: 150, wood: 100, stone: 50, gold: 30 } },
  { key: 'lumbermill', name: 'Xưởng gỗ', icon: Trees, description: 'Tăng sản lượng gỗ +20 mỗi giờ.', cost: { food: 100, wood: 150, stone: 60, gold: 25 } },
  { key: 'quarry', name: 'Mỏ đá', icon: Pickaxe, description: 'Tăng sản lượng đá +15 mỗi giờ.', cost: { food: 120, wood: 100, stone: 140, gold: 30 } },
  { key: 'market', name: 'Thương hội', icon: Landmark, description: 'Tăng sản lượng vàng +10 mỗi giờ.', cost: { food: 100, wood: 120, stone: 80, gold: 120 } },
] as const
const numberFormat = new Intl.NumberFormat('vi-VN')

async function gameRequest<T>(path: string, init: RequestInit = {}): Promise<T> {
  const response = await fetch(path, { ...init, credentials: 'include', headers: { ...(init.body ? { 'Content-Type': 'application/json' } : {}), ...(init.headers as Record<string, string> || {}) } })
  const data = await response.json().catch(() => ({})) as T & { message?: string }
  if (!response.ok) throw new Error(data.message || 'Không thể hoàn tất thao tác. Vui lòng thử lại.')
  return data
}

function WorldScreen({ profile, onLogout }: { profile: PlayerProfile; onLogout: () => void }) {
  const [player, setPlayer] = useState(profile)
  const [profileName, setProfileName] = useState(profile.displayName)
  const [profileAvatar, setProfileAvatar] = useState(profile.avatar || '👑')
  const [savingProfile, setSavingProfile] = useState(false)
  const [empire, setEmpire] = useState<PlayerEmpire | null>(null)
  const [state, setState] = useState<EmpireState | null>(null)
  const [world, setWorld] = useState<WorldEmpire[]>([])
  const [alliances, setAlliances] = useState<Alliance[]>([])
  const [myAlliance, setMyAlliance] = useState<Alliance | null>(null)
  const [quests, setQuests] = useState<Quest[]>([])
  const [tab, setTab] = useState<GameTab>('dashboard')
  const [showSetup, setShowSetup] = useState(false)
  const [empireName, setEmpireName] = useState('')
  const [government, setGovernment] = useState('Feudal Monarchy')
  const [flag, setFlag] = useState('🏰')
  const [allianceName, setAllianceName] = useState('')
  const [allianceTag, setAllianceTag] = useState('')
  const [loading, setLoading] = useState(true)
  const [busy, setBusy] = useState('')
  const [notice, setNotice] = useState('')

  const refreshGame = async () => {
    const [game, map, allianceList, questList] = await Promise.all([
      gameRequest<{ state: EmpireState; alliance: Alliance | null }>('/api/game/state'),
      gameRequest<{ empires: WorldEmpire[] }>('/api/game/world'),
      gameRequest<{ alliances: Alliance[] }>('/api/game/alliances'),
      gameRequest<{ quests: Quest[] }>('/api/game/quests'),
    ])
    setState(game.state)
    setMyAlliance(game.alliance)
    setWorld(map.empires)
    setAlliances(allianceList.alliances)
    setQuests(questList.quests)
  }

  useEffect(() => {
    let active = true
    gameRequest<{ empire: PlayerEmpire | null }>('/api/game/empire')
      .then(async data => {
        if (!active) return
        setEmpire(data.empire)
        if (!data.empire) setShowSetup(true)
        else await refreshGame()
      })
      .catch(error => { if (active) setNotice(error instanceof Error ? error.message : 'Không thể tải dữ liệu trò chơi.') })
      .finally(() => { if (active) setLoading(false) })
    return () => { active = false }
  }, [])

  const finishSetup = async () => {
    if (empireName.trim().length < 3) { setNotice('Tên đế quốc cần có ít nhất 3 ký tự.'); return }
    setBusy('setup'); setNotice('')
    try {
      const data = await gameRequest<{ empire: PlayerEmpire; message: string }>('/api/game/empire', {
        method: 'POST', body: JSON.stringify({ empireName: empireName.trim(), emblem: flag, government }),
      })
      setEmpire(data.empire); setShowSetup(false); setNotice(data.message); await refreshGame()
    } catch (error) { setNotice(error instanceof Error ? error.message : 'Không thể thành lập đế quốc.') }
    finally { setBusy('') }
  }

  const runAction = async (key: string, path: string, body?: Record<string, unknown>) => {
    setBusy(key); setNotice('')
    try {
      const data = await gameRequest<{ message?: string; state?: EmpireState }>(path, {
        method: 'POST', ...(body ? { body: JSON.stringify(body) } : {}),
      })
      if (data.state) setState(data.state)
      if (data.message) setNotice(data.message)
      await refreshGame()
    } catch (error) { setNotice(error instanceof Error ? error.message : 'Thao tác thất bại.') }
    finally { setBusy('') }
  }

  const createAlliance = async () => {
    setBusy('alliance-create'); setNotice('')
    try {
      const data = await gameRequest<{ message: string }>('/api/game/alliances', { method: 'POST', body: JSON.stringify({ name: allianceName, tag: allianceTag }) })
      setAllianceName(''); setAllianceTag(''); setNotice(data.message); await refreshGame()
    } catch (error) { setNotice(error instanceof Error ? error.message : 'Không thể tạo liên minh.') }
    finally { setBusy('') }
  }

  const saveProfile = async () => {
    setSavingProfile(true); setNotice('')
    try {
      const data = await gameRequest<{ message: string; user: PlayerProfile }>('/api/auth/profile', { method: 'PATCH', body: JSON.stringify({ displayName: profileName, avatar: profileAvatar }) })
      setPlayer(data.user); setNotice(data.message)
    } catch (error) { setNotice(error instanceof Error ? error.message : 'Không thể cập nhật hồ sơ.') }
    finally { setSavingProfile(false) }
  }

  const nav = [
    { id: 'dashboard' as const, label: 'Tổng quan', icon: Compass },
    { id: 'world' as const, label: 'Bản đồ thế giới', icon: Globe2 },
    { id: 'empire' as const, label: 'Đế quốc', icon: Castle },
    { id: 'resources' as const, label: 'Tài nguyên', icon: Coins },
    { id: 'alliance' as const, label: 'Liên minh', icon: Handshake },
    { id: 'quests' as const, label: 'Nhiệm vụ', icon: ClipboardList },
    { id: 'profile' as const, label: 'Hồ sơ', icon: UserRound },
  ]
  const formatCost = (cost: Partial<Record<'food' | 'wood' | 'stone' | 'gold', number>>)  => resourceMeta.map(r => `${numberFormat.format(cost[r.key] || 0)} ${r.label.toLowerCase()}`).join(' · ')
  const canAfford = (cost: Partial<Record<'food' | 'wood' | 'stone' | 'gold', number>>)  => !!state && Object.entries(cost).every(([key, amount]) => state[key as keyof EmpireState] as number >= amount)

  return <div className="game-shell">
    <header className="game-topbar">
      <div className="game-brand"><span className="game-brand-crest"><CrownIcon size={19}/></span><span>PUNNA <b>RISE OF EMPIRES</b></span></div>
      <div className="game-top-right"><span className="world-live"><i/> SHARED WORLD · {world.length} EMPIRES</span><button className="game-user" onClick={() => setTab('profile')}><UserRound size={16}/>{player.displayName}<ChevronDown size={14}/></button></div>
    </header>
    <aside className="game-sidebar"><div className="sidebar-caption">THE REALM</div>{nav.map(item => <button key={item.id} className={`side-link ${tab===item.id?'active':''}`} onClick={()=>setTab(item.id)}><item.icon size={17}/>{item.label}</button>)}<div className="sidebar-separator"/><div className="sidebar-caption">EMPIRE SYSTEMS</div><div className="sidebar-system"><Swords size={15}/> Quân đội · Sắp ra mắt</div><div className="sidebar-system"><ScrollText size={15}/> Ngoại giao · Sắp ra mắt</div><div className="sidebar-bottom"><button className="side-link" onClick={onLogout}><LogOut size={16}/> Đăng xuất</button></div></aside>
    <main className="game-main">
      {loading && <div className="content-panel loading-panel"><RefreshCw size={20}/> Đang đồng bộ dữ liệu đế quốc từ máy chủ...</div>}
      {!loading && !empire && <div className="content-panel empty-state"><Castle size={38}/><h2>Chào mừng đến PUNNA</h2><p>Hãy thành lập đế quốc đầu tiên để tham gia thế giới chung.</p><button className="gold-action" onClick={()=>setShowSetup(true)}>THÀNH LẬP ĐẾ QUỐC <ArrowRight size={16}/></button></div>}
      {!loading && empire && state && <>
        {tab === 'dashboard' && <>
          <div className="game-heading"><div><div className="game-eyebrow">COMMAND CENTER · {empire.government.toUpperCase()}</div><h1>Triều đại của {player.displayName}</h1><p>{empire.emblem} {empire.empireName} · Một thế giới chung, một di sản của riêng anh.</p></div><button className="outline-action" onClick={()=>void refreshGame()}><RefreshCw size={14}/> Đồng bộ</button></div>
          <div className="resource-grid">{resourceMeta.map(r=>{const Icon=r.icon;return <div className={`resource-card ${r.color}`} key={r.key}><div className="resource-card-top"><span>{r.label}</span><Icon size={19}/></div><strong>{numberFormat.format(state[r.key])}</strong><small>+{numberFormat.format(state.production[r.key] || 0)} / giờ</small></div>})}</div>
          <div className="dashboard-grid"><section className="content-panel empire-overview"><div className="section-kicker">YOUR EMPIRE</div><div className="empire-banner"><div className="empire-flag">{empire.emblem}</div><div><h2>{empire.empireName}</h2><p>{empire.government} · Đế quốc cấp I</p></div></div><div className="empire-metrics"><div><small>DÂN SỐ</small><b>{numberFormat.format(state.population)}</b></div><div><small>LÃNH THỔ</small><b>{state.territory} vùng</b></div><div><small>CÔNG TRÌNH</small><b>{Object.values(state.buildings).reduce((a,b)=>a+Number(b),0)}</b></div></div><button className="gold-action" onClick={()=>setTab('empire')}>QUẢN LÝ ĐẾ QUỐC <ArrowRight size={15}/></button></section>
          <section className="content-panel production-panel"><div className="section-kicker">RESOURCE PRODUCTION</div><h2>Thu hoạch sản lượng</h2><p>Tài nguyên được tích lũy theo thời gian, tối đa 24 giờ giữa hai lần thu hoạch.</p><button className="gold-action" disabled={!!busy} onClick={()=>void runAction('collect','/api/game/collect')}><Wheat size={16}/>{busy==='collect'?'ĐANG THU HOẠCH...':'THU HOẠCH NGAY'}</button><div className="production-note"><Clock3 size={14}/> Sản lượng được tính và lưu trên máy chủ.</div></section></div>
          <section className="content-panel recent-world"><div className="section-heading"><div><div className="section-kicker">THE SHARED WORLD</div><h2>Các đế quốc trong thế giới</h2></div><button className="text-action" onClick={()=>setTab('world')}>Xem bản đồ <ArrowRight size={14}/></button></div><div className="world-mini-list">{world.slice(0,4).map(item=><div key={item.id}><span>{item.emblem}</span><b>{item.empireName}</b><small>{item.rulerName || 'Người cai trị'} · {item.territory || 1} vùng</small></div>)}</div></section>
        </>}

        {tab === 'world' && <>
          <div className="game-heading"><div><div className="game-eyebrow">ONE SHARED PERSISTENT WORLD</div><h1>Bản đồ thế giới</h1><p>Những đế quốc được thành lập sẽ xuất hiện trên bản đồ chung.</p></div><div className="world-coordinates"><Globe2 size={16}/> PUNNA WORLD · {world.length} EMPIRES</div></div>
          <div className="map-frame"><div className="map-toolbar"><span><Map size={15}/> BẢN ĐỒ THẾ GIỚI ĐANG HOẠT ĐỘNG</span><span className="map-zoom">WORLD 01</span></div><div className="world-map-art live-world-map"><svg viewBox="0 0 1100 650" role="img" aria-label="Bản đồ thế giới PUNNA"><defs><linearGradient id="liveLand" x1="0" y1="0" x2="1" y2="1"><stop stopColor="#53694a"/><stop offset=".55" stopColor="#66734b"/><stop offset="1" stopColor="#394d3e"/></linearGradient><linearGradient id="liveSea" x1="0" y1="0" x2="0" y2="1"><stop stopColor="#203c49"/><stop offset="1" stopColor="#122832"/></linearGradient><pattern id="liveGrid" width="55" height="55" patternUnits="userSpaceOnUse"><path d="M55 0H0V55" fill="none" stroke="#d8c99a" strokeOpacity=".09"/></pattern></defs><rect width="1100" height="650" fill="url(#liveSea)"/><path d="M-20 174 82 132 170 153 225 122 310 154 390 127 472 166 542 145 613 185 689 154 762 179 846 145 925 176 1007 142 1125 181 1110 535 1045 560 965 536 884 575 807 552 720 590 633 558 545 585 452 555 359 590 270 552 174 575 90 535 -20 560Z" fill="url(#liveLand)" stroke="#a8a078" strokeOpacity=".7" strokeWidth="3"/><path d="M-20 174 82 132 170 153 225 122 310 154 390 127 472 166 542 145 613 185 689 154 762 179 846 145 925 176 1007 142 1125 181 1110 535 1045 560 965 536 884 575 807 552 720 590 633 558 545 585 452 555 359 590 270 552 174 575 90 535 -20 560Z" fill="url(#liveGrid)"/><path d="M330 160Q390 235 355 310T430 440T390 560M700 180Q670 255 735 325T780 485" fill="none" stroke="#75a9a4" strokeWidth="12" opacity=".7"/></svg>
            {world.map(item=><div className={`world-pin ${String(item.id)===String(empire.id)?'my-world-pin':''}`} key={item.id} style={{left:`${item.x}%`,top:`${item.y}%`}} title={`${item.empireName} — ${item.rulerName || 'Ruler'}`}><span>{item.emblem}</span><small>{item.empireName}</small></div>)}
            <div className="map-compass">N<br/><span>✦</span></div><div className="map-scale">━━━ WORLD 01</div></div><div className="map-legend"><span><i className="legend-land"/> Địa hình</span><span><i className="legend-water"/> Sông & biển</span><span><i className="legend-road"/> Đường giao thương</span></div></div>
          <section className="content-panel world-directory"><div className="section-kicker">REALM DIRECTORY</div><h2>Các đế quốc đã thành lập</h2>{world.length===0?<p>Chưa có đế quốc nào trong thế giới.</p>:<div className="directory-list">{world.map(item=><div key={item.id}><span className="directory-emblem">{item.emblem}</span><div><b>{item.empireName} {String(item.id)===String(empire.id)?'(Của anh)':''}</b><small>{item.rulerName || 'Người cai trị'} · {item.government}</small></div><span className="directory-territory">{item.territory || 1} vùng</span></div>)}</div>}</section>
        </>}

        {tab === 'empire' && <div className="content-panel"><div className="section-kicker">YOUR REALM · GOVERNANCE</div><h1>Quản lý đế quốc</h1><div className="empire-banner"><div className="empire-flag">{empire.emblem}</div><div><h2>{empire.empireName}</h2><p>{empire.government} · Thành lập {new Date(empire.createdAt).toLocaleDateString('vi-VN')}</p></div></div><div className="empire-metrics"><div><small>DÂN SỐ</small><b>{numberFormat.format(state.population)}</b></div><div><small>LÃNH THỔ</small><b>{state.territory} vùng</b></div><div><small>CÔNG TRÌNH</small><b>{Object.values(state.buildings).reduce((a,b)=>a+Number(b),0)}</b></div></div><div className="section-heading"><div><div className="section-kicker">TERRITORIAL EXPANSION</div><h2>Mở rộng biên cương</h2></div></div><p className="muted-copy">Mở rộng thêm một vùng lãnh thổ và tăng dân số định cư. Chi phí: 500 lương thực · 450 gỗ · 400 đá · 250 vàng.</p><button className="gold-action" disabled={!!busy || !canAfford({food:500,wood:450,stone:400,gold:250})} onClick={()=>void runAction('expand','/api/game/expand')}><Flag size={16}/>{busy==='expand'?'ĐANG MỞ RỘNG...':'MỞ RỘNG LÃNH THỔ'}</button>{!canAfford({food:500,wood:450,stone:400,gold:250})&&<small className="requirement-note">Cần tích lũy đủ tài nguyên trước khi mở rộng.</small>}</div>}

        {tab === 'resources' && <><div className="game-heading"><div><div className="game-eyebrow">ECONOMY & PRODUCTION</div><h1>Tài nguyên và công trình</h1><p>Quản lý kho dự trữ và phát triển nền kinh tế đế quốc.</p></div><button className="outline-action" disabled={!!busy} onClick={()=>void runAction('collect','/api/game/collect')}><RefreshCw size={14}/> Thu hoạch</button></div><div className="resource-grid">{resourceMeta.map(r=>{const Icon=r.icon;return <div className={`resource-card ${r.color}`} key={r.key}><div className="resource-card-top"><span>{r.label}</span><Icon size={19}/></div><strong>{numberFormat.format(state[r.key])}</strong><small>+{numberFormat.format(state.production[r.key] || 0)} / giờ</small></div>})}</div><section className="content-panel building-panel"><div className="section-kicker">CONSTRUCTION</div><h2>Xây dựng công trình</h2><div className="building-grid">{buildingMeta.map(b=>{const Icon=b.icon;const count=Number(state.buildings[b.key]||0);return <article className="building-card" key={b.key}><div className="building-card-head"><span><Icon size={20}/></span><small>ĐÃ XÂY: {count}</small></div><h3>{b.name}</h3><p>{b.description}</p><div className="building-cost">{formatCost(b.cost)}</div><button className="gold-action" disabled={!!busy || !canAfford(b.cost)} onClick={()=>void runAction(`build-${b.key}`,'/api/game/build',{building:b.key})}>{busy===`build-${b.key}`?'ĐANG XÂY...':'XÂY DỰNG'} <Hammer size={14}/></button></article>})}</div></section></>}

        {tab === 'alliance' && <div className="content-panel alliance-panel"><div className="section-kicker">DIPLOMACY & COOPERATION</div><h1>Liên minh</h1><p className="muted-copy">Hợp tác với những người cai trị khác trong cùng thế giới PUNNA.</p>{myAlliance?<div className="alliance-current"><div className="alliance-crest"><Handshake size={27}/></div><div><small>LIÊN MINH CỦA ANH</small><h2>{myAlliance.name} <span>[{myAlliance.tag}]</span></h2><p>{myAlliance.members} thành viên · Vai trò: {myAlliance.role==='leader'?'Thủ lĩnh':'Thành viên'}</p></div>{myAlliance.role!=='leader'&&<button className="outline-action danger-action" onClick={()=>void runAction('leave-alliance','/api/game/alliances/leave')}>Rời liên minh</button>}</div>:<><div className="alliance-create"><h2>Thành lập liên minh</h2><div className="alliance-form"><label>TÊN LIÊN MINH<input value={allianceName} onChange={e=>setAllianceName(e.target.value)} placeholder="Ví dụ: Hội đồng phương Đông" maxLength={40}/></label><label>TAG (2–5 KÝ TỰ)<input value={allianceTag} onChange={e=>setAllianceTag(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g,''))} placeholder="PUNNA" maxLength={5}/></label><button className="gold-action" disabled={!!busy || allianceName.trim().length<3 || allianceTag.length<2} onClick={()=>void createAlliance()}>{busy==='alliance-create'?'ĐANG TẠO...':'TẠO LIÊN MINH'} <ArrowRight size={14}/></button></div></div><div className="section-heading"><div><div className="section-kicker">OPEN ALLIANCES</div><h2>Liên minh đang tuyển thành viên</h2></div></div><div className="directory-list">{alliances.length===0?<p>Chưa có liên minh nào. Anh có thể là người đầu tiên thành lập.</p>:alliances.map(a=><div key={a.id}><span className="alliance-tag">{a.tag}</span><div><b>{a.name}</b><small>Thủ lĩnh: {a.leaderName || 'Người chơi'} · {a.members} thành viên</small></div><button className="small-action" disabled={!!busy} onClick={()=>void runAction(`join-${a.id}`,'/api/game/alliances/join',{allianceId:a.id})}>Gia nhập</button></div>)}</div></>}</div>}

        {tab === 'quests' && <div className="content-panel quest-panel"><div className="section-kicker">DAILY OBJECTIVES</div><h1>Nhiệm vụ hằng ngày</h1><p className="muted-copy">Hoàn thành hoạt động trong đế quốc để nhận tài nguyên thưởng. Nhiệm vụ làm mới theo ngày của máy chủ.</p><div className="quest-list">{quests.map(q=><article className={`quest-card ${q.claimed?'quest-claimed':''}`} key={q.key}><div className="quest-icon"><ClipboardList size={20}/></div><div className="quest-info"><h3>{q.title}</h3><p>{q.description}</p><small>Thưởng: {formatCost(q.reward)}</small></div><div className="quest-action">{q.claimed?<span className="claimed-label"><CheckCircle2 size={15}/> Đã nhận</span>:<button className="small-action" disabled={!q.completed || !!busy} onClick={()=>void runAction(`quest-${q.key}`,'/api/game/quests/claim',{key:q.key})}>{busy===`quest-${q.key}`?'...':'Nhận thưởng'}</button>}</div></article>)}</div></div>}

        {tab === 'profile' && <div className="content-panel"><div className="section-kicker">PLAYER IDENTITY</div><h1>Hồ sơ người chơi</h1><div className="profile-hero"><div className="profile-avatar profile-avatar-emoji">{player.avatar || '👑'}</div><div><h2>{player.displayName}</h2><p>{player.accountType === 'punna' ? 'PUNNA ID' : 'TÀI KHOẢN MẠNG XÃ HỘI'} · {player.username}</p><span className="profile-verified"><ShieldCheck size={14}/> Tài khoản đã xác thực</span></div></div><div className="profile-details"><div><small>ID NGƯỜI CHƠI</small><b>#{player.id}</b></div><div><small>NGÀY THAM GIA</small><b>{new Date(player.createdAt).toLocaleDateString('vi-VN')}</b></div><div><small>LOẠI TÀI KHOẢN</small><b>{player.accountType==='punna'?'PUNNA ID':'Tài khoản mạng xã hội'}</b></div><div><small>ĐẾ QUỐC</small><b>{empire.empireName}</b></div></div><div className="profile-editor"><label>TÊN HIỂN THỊ<input value={profileName} onChange={e=>setProfileName(e.target.value)} maxLength={24}/></label><label>CHỌN HUY HIỆU ĐẠI DIỆN<div className="avatar-options">{['👑','🦁','🐉','🦅','🛡️','⚔️','🏰','🐺'].map(a=><button key={a} className={profileAvatar===a?'selected':''} onClick={()=>setProfileAvatar(a)}>{a}</button>)}</div></label><button className="gold-action" disabled={savingProfile || profileName.trim().length<2} onClick={()=>void saveProfile()}>{savingProfile?'ĐANG LƯU...':'LƯU HỒ SƠ'} <CheckCircle2 size={15}/></button></div><div className="profile-note">Tiến trình, tài nguyên, công trình, lãnh thổ và liên minh của anh được lưu trên máy chủ theo tài khoản.</div><button className="logout-action" onClick={onLogout}><LogOut size={16}/> ĐĂNG XUẤT</button></div>}
      </>}
      {notice && <div className="game-toast">{notice}</div>}
    </main>
    {showSetup && <div className="setup-overlay"><section className="setup-card"><div className="setup-crest"><CrownIcon size={27}/></div><div className="game-eyebrow">A NEW LEGACY BEGINS</div><h2>Thành lập đế quốc</h2><p>Chọn tên, quốc kỳ và thể chế để bắt đầu hành trình trong thế giới PUNNA.</p><label>TÊN ĐẾ QUỐC<input value={empireName} onChange={e=>setEmpireName(e.target.value)} placeholder="Ví dụ: Đế quốc PUNNA" maxLength={40}/></label><label>QUỐC KỲ / BIỂU TƯỢNG<div className="flag-options">{['🏰','🦁','🐉','🦅','⚔️','👑'].map(f=><button key={f} className={flag===f?'selected':''} onClick={()=>setFlag(f)}>{f}</button>)}</div></label><label>THỂ CHẾ CHÍNH TRỊ<select value={government} onChange={e=>setGovernment(e.target.value)}><option>Feudal Monarchy</option><option>Aristocratic Republic</option><option>Centralized Empire</option><option>Tribal Confederation</option><option>Theocracy</option><option>Merchant Republic</option></select></label>{notice && <div className="setup-error">{notice}</div>}<button className="gold-action" onClick={()=>void finishSetup()} disabled={!!busy}>{busy==='setup'?'ĐANG KHỞI TẠO...':'XÁC NHẬN THÀNH LẬP'} <ArrowRight size={16}/></button><small className="setup-disclaimer">Hồ sơ đế quốc và dữ liệu khởi đầu được lưu vào cơ sở dữ liệu máy chủ.</small></section></div>}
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