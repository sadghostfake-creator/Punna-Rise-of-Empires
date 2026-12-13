import 'dotenv/config'
import express from 'express'
import helmet from 'helmet'
import rateLimit from 'express-rate-limit'
import bcrypt from 'bcryptjs'
import pg from 'pg'
import { createHash, randomBytes } from 'node:crypto'
import { readFile } from 'node:fs/promises'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { initializeApp, cert, getApps } from 'firebase-admin/app'
import { getAuth } from 'firebase-admin/auth'

const { Pool } = pg
const app = express()
const port = Number(process.env.PORT || 3000)
const isProduction = process.env.NODE_ENV === 'production'
const __dirname = path.dirname(fileURLToPath(import.meta.url))
const distPath = path.resolve(__dirname, '../dist')

if (!process.env.DATABASE_URL) {
  console.error('DATABASE_URL is required. Configure a PostgreSQL database before starting PUNNA.')
  process.exit(1)
}

const pool = new Pool({
  connectionString: process.env.DATABASE_URL,
  ssl: process.env.DATABASE_SSL === 'true' ? { rejectUnauthorized: false } : undefined,
  max: 10,
  idleTimeoutMillis: 30_000,
  connectionTimeoutMillis: 10_000,
})

app.set('trust proxy', 1)
app.disable('x-powered-by')
app.use(helmet({ contentSecurityPolicy: false, crossOriginEmbedderPolicy: false, crossOriginOpenerPolicy: { policy: 'same-origin-allow-popups' } }))
app.use(express.json({ limit: '20kb' }))

const authLimiter = rateLimit({ windowMs: 15 * 60 * 1000, max: 12, standardHeaders: 'draft-7', legacyHeaders: false, message: { message: 'Quá nhiều yêu cầu. Vui lòng thử lại sau ít phút.' } })
const otpLimiter = rateLimit({ windowMs: 60 * 60 * 1000, max: 4, standardHeaders: 'draft-7', legacyHeaders: false, message: { message: 'Anh đã yêu cầu quá nhiều mã xác minh. Hãy thử lại sau.' } })

const hash = (value) => createHash('sha256').update(value).digest('hex')
const normalizeUsername = (value) => String(value || '').trim().toLowerCase()
const normalizePhone = (value) => String(value || '').replace(/[\s()-]/g, '')
const validUsername = (value) => /^[a-zA-Z0-9_]{3,24}$/.test(value)
const validPhone = (value) => /^\+[1-9]\d{7,14}$/.test(value)
const publicUser = (row) => ({
  id: row.id,
  username: row.username,
  displayName: row.display_name || row.username,
  avatar: row.avatar_emoji || '👑',
  phoneVerified: Boolean(row.phone_verified),
  accountType: row.firebase_uid ? 'social' : 'punna',
  createdAt: row.created_at,
})

async function migrate() {
  await pool.query(`
    CREATE TABLE IF NOT EXISTS punna_users (
      id BIGSERIAL PRIMARY KEY,
      username VARCHAR(24) NOT NULL UNIQUE,
      phone VARCHAR(16) UNIQUE,
      phone_verified BOOLEAN NOT NULL DEFAULT FALSE,
      password_hash TEXT,
      firebase_uid TEXT UNIQUE,
      display_name VARCHAR(100),
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );
    ALTER TABLE punna_users ADD COLUMN IF NOT EXISTS avatar_emoji VARCHAR(8) NOT NULL DEFAULT '👑';
    CREATE TABLE IF NOT EXISTS punna_pending_registrations (
      id BIGSERIAL PRIMARY KEY,
      username VARCHAR(24) NOT NULL,
      phone VARCHAR(16) NOT NULL,
      password_hash TEXT NOT NULL,
      expires_at TIMESTAMPTZ NOT NULL,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );
    CREATE INDEX IF NOT EXISTS punna_pending_phone_idx ON punna_pending_registrations(phone);
    CREATE TABLE IF NOT EXISTS punna_password_resets (
      id BIGSERIAL PRIMARY KEY,
      user_id BIGINT NOT NULL REFERENCES punna_users(id) ON DELETE CASCADE,
      phone VARCHAR(16) NOT NULL,
      expires_at TIMESTAMPTZ NOT NULL,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );
    CREATE TABLE IF NOT EXISTS punna_sessions (
      id BIGSERIAL PRIMARY KEY,
      user_id BIGINT NOT NULL REFERENCES punna_users(id) ON DELETE CASCADE,
      token_hash CHAR(64) NOT NULL UNIQUE,
      expires_at TIMESTAMPTZ NOT NULL,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );
    CREATE INDEX IF NOT EXISTS punna_sessions_expiry_idx ON punna_sessions(expires_at);
    CREATE TABLE IF NOT EXISTS punna_social_identities (
      id BIGSERIAL PRIMARY KEY,
      user_id BIGINT NOT NULL REFERENCES punna_users(id) ON DELETE CASCADE,
      provider VARCHAR(16) NOT NULL CHECK (provider IN ('google', 'facebook')),
      provider_uid TEXT NOT NULL,
      email TEXT,
      linked_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      UNIQUE(provider, provider_uid),
      UNIQUE(user_id, provider)
    );
    CREATE TABLE IF NOT EXISTS punna_empires (
      id BIGSERIAL PRIMARY KEY,
      user_id BIGINT NOT NULL UNIQUE REFERENCES punna_users(id) ON DELETE CASCADE,
      empire_name VARCHAR(40) NOT NULL,
      emblem VARCHAR(12) NOT NULL DEFAULT '🏰',
      government VARCHAR(40) NOT NULL,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );
    CREATE UNIQUE INDEX IF NOT EXISTS punna_empires_name_unique_idx ON punna_empires (LOWER(empire_name));
    CREATE TABLE IF NOT EXISTS punna_empire_state (
      user_id BIGINT PRIMARY KEY REFERENCES punna_users(id) ON DELETE CASCADE,
      food BIGINT NOT NULL DEFAULT 500,
      wood BIGINT NOT NULL DEFAULT 500,
      stone BIGINT NOT NULL DEFAULT 300,
      gold BIGINT NOT NULL DEFAULT 200,
      population INTEGER NOT NULL DEFAULT 100,
      territory INTEGER NOT NULL DEFAULT 1,
      buildings JSONB NOT NULL DEFAULT '{"farm":0,"lumbermill":0,"quarry":0,"market":0}'::jsonb,
      last_collected_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );
    CREATE TABLE IF NOT EXISTS punna_game_events (
      id BIGSERIAL PRIMARY KEY,
      user_id BIGINT NOT NULL REFERENCES punna_users(id) ON DELETE CASCADE,
      event_key VARCHAR(32) NOT NULL,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );
    CREATE INDEX IF NOT EXISTS punna_game_events_daily_idx ON punna_game_events(user_id, event_key, created_at);
    CREATE TABLE IF NOT EXISTS punna_quest_claims (
      user_id BIGINT NOT NULL REFERENCES punna_users(id) ON DELETE CASCADE,
      quest_key VARCHAR(32) NOT NULL,
      quest_date DATE NOT NULL DEFAULT CURRENT_DATE,
      claimed_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      PRIMARY KEY(user_id, quest_key, quest_date)
    );
    CREATE TABLE IF NOT EXISTS punna_alliances (
      id BIGSERIAL PRIMARY KEY,
      name VARCHAR(40) NOT NULL UNIQUE,
      tag VARCHAR(5) NOT NULL UNIQUE,
      leader_user_id BIGINT NOT NULL REFERENCES punna_users(id) ON DELETE CASCADE,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );
    CREATE TABLE IF NOT EXISTS punna_alliance_members (
      alliance_id BIGINT NOT NULL REFERENCES punna_alliances(id) ON DELETE CASCADE,
      user_id BIGINT NOT NULL UNIQUE REFERENCES punna_users(id) ON DELETE CASCADE,
      role VARCHAR(12) NOT NULL DEFAULT 'member',
      joined_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      PRIMARY KEY(alliance_id, user_id)
    );
  `)
  await pool.query('DELETE FROM punna_pending_registrations WHERE expires_at < NOW()')
  await pool.query('DELETE FROM punna_password_resets WHERE expires_at < NOW()')
  await pool.query('DELETE FROM punna_sessions WHERE expires_at < NOW()')
}

async function createSession(userId, res) {
  const token = randomBytes(32).toString('base64url')
  const expiresAt = new Date(Date.now() + 30 * 24 * 60 * 60 * 1000)
  await pool.query('INSERT INTO punna_sessions(user_id, token_hash, expires_at) VALUES($1, $2, $3)', [userId, hash(token), expiresAt])
  res.cookie('punna_session', token, {
    httpOnly: true,
    secure: isProduction,
    sameSite: 'lax',
    path: '/',
    expires: expiresAt,
  })
}

async function requireSession(req, res, next) {
  try {
    const token = req.cookies?.punna_session || readCookie(req.headers.cookie, 'punna_session')
    if (!token) return res.status(401).json({ message: 'Anh chưa đăng nhập.' })
    const result = await pool.query(
      `SELECT u.* FROM punna_sessions s JOIN punna_users u ON u.id = s.user_id
       WHERE s.token_hash = $1 AND s.expires_at > NOW() LIMIT 1`, [hash(token)],
    )
    if (!result.rowCount) return res.status(401).json({ message: 'Phiên đăng nhập đã hết hạn. Hãy đăng nhập lại.' })
    req.user = result.rows[0]
    next()
  } catch (error) {
    next(error)
  }
}

function readCookie(header = '', name) {
  const item = header.split(';').map((part) => part.trim()).find((part) => part.startsWith(`${name}=`))
  return item ? decodeURIComponent(item.slice(name.length + 1)) : null
}

async function sendSmsVerification(phone) {
  const { TWILIO_ACCOUNT_SID, TWILIO_AUTH_TOKEN, TWILIO_VERIFY_SERVICE_SID } = process.env
  if (!TWILIO_ACCOUNT_SID || !TWILIO_AUTH_TOKEN || !TWILIO_VERIFY_SERVICE_SID) {
    const error = new Error('Dịch vụ SMS chưa được cấu hình. Quản trị viên cần thêm thông tin Twilio Verify trên máy chủ.')
    error.status = 503
    throw error
  }
  const url = `https://verify.twilio.com/v2/Services/${TWILIO_VERIFY_SERVICE_SID}/Verifications`
  const body = new URLSearchParams({ To: phone, Channel: 'sms' })
  const response = await fetch(url, {
    method: 'POST',
    headers: {
      Authorization: `Basic ${Buffer.from(`${TWILIO_ACCOUNT_SID}:${TWILIO_AUTH_TOKEN}`).toString('base64')}`,
      'Content-Type': 'application/x-www-form-urlencoded',
    },
    body,
  })
  const data = await response.json().catch(() => ({}))
  if (!response.ok) {
    const error = new Error(data.message || 'Nhà cung cấp SMS không thể gửi mã xác minh.')
    error.status = 502
    throw error
  }
}

async function checkSmsVerification(phone, code) {
  const { TWILIO_ACCOUNT_SID, TWILIO_AUTH_TOKEN, TWILIO_VERIFY_SERVICE_SID } = process.env
  if (!TWILIO_ACCOUNT_SID || !TWILIO_AUTH_TOKEN || !TWILIO_VERIFY_SERVICE_SID) {
    const error = new Error('Dịch vụ SMS chưa được cấu hình trên máy chủ.')
    error.status = 503
    throw error
  }
  const url = `https://verify.twilio.com/v2/Services/${TWILIO_VERIFY_SERVICE_SID}/VerificationCheck`
  const body = new URLSearchParams({ To: phone, Code: code })
  const response = await fetch(url, {
    method: 'POST',
    headers: {
      Authorization: `Basic ${Buffer.from(`${TWILIO_ACCOUNT_SID}:${TWILIO_AUTH_TOKEN}`).toString('base64')}`,
      'Content-Type': 'application/x-www-form-urlencoded',
    },
    body,
  })
  const data = await response.json().catch(() => ({}))
  if (!response.ok) {
    const error = new Error(data.message || 'Không thể xác minh mã OTP.')
    error.status = 502
    throw error
  }
  return data.status === 'approved'
}

function firebaseAdminAuth() {
  if (!process.env.FIREBASE_SERVICE_ACCOUNT_JSON) {
    const error = new Error('Đăng nhập Google/Facebook chưa được cấu hình trên máy chủ Firebase Admin.')
    error.status = 503
    throw error
  }
  if (!getApps().length) {
    let serviceAccount
    try { serviceAccount = JSON.parse(process.env.FIREBASE_SERVICE_ACCOUNT_JSON) }
    catch { throw new Error('FIREBASE_SERVICE_ACCOUNT_JSON không phải JSON hợp lệ.') }
    initializeApp({ credential: cert(serviceAccount) })
  }
  return getAuth()
}

app.get('/api/health', async (_req, res) => {
  try {
    await pool.query('SELECT 1')
    res.json({ status: 'ok', service: 'punna-world-api', database: 'connected' })
  } catch {
    res.status(503).json({ status: 'error', database: 'unavailable' })
  }
})

app.post('/api/auth/punna/register/request-otp', authLimiter, otpLimiter, async (req, res, next) => {
  try {
    const username = normalizeUsername(req.body?.username)
    const phone = normalizePhone(req.body?.phone)
    const password = String(req.body?.password || '')
    if (!validUsername(username)) return res.status(400).json({ message: 'PUNNA ID chỉ gồm 3–24 ký tự chữ, số hoặc dấu gạch dưới.' })
    if (!validPhone(phone)) return res.status(400).json({ message: 'Số điện thoại cần ở định dạng quốc tế, ví dụ +84901234567.' })
    if (password.length < 8 || Buffer.byteLength(password, 'utf8') > 72) return res.status(400).json({ message: 'Mật khẩu cần từ 8 đến 72 ký tự.' })
    const existing = await pool.query('SELECT id FROM punna_users WHERE username = $1 OR phone = $2 LIMIT 1', [username, phone])
    if (existing.rowCount) return res.status(409).json({ message: 'PUNNA ID hoặc số điện thoại đã được sử dụng.' })
    const passwordHash = await bcrypt.hash(password, 12)
    await sendSmsVerification(phone)
    await pool.query('DELETE FROM punna_pending_registrations WHERE username = $1 OR phone = $2', [username, phone])
    await pool.query(
      'INSERT INTO punna_pending_registrations(username, phone, password_hash, expires_at) VALUES($1, $2, $3, NOW() + INTERVAL \'10 minutes\')',
      [username, phone, passwordHash],
    )
    res.json({ message: 'Đã gửi mã xác minh SMS. Mã có hiệu lực trong 10 phút.' })
  } catch (error) { next(error) }
})

app.post('/api/auth/punna/register/verify-otp', authLimiter, async (req, res, next) => {
  const client = await pool.connect()
  try {
    const username = normalizeUsername(req.body?.username)
    const phone = normalizePhone(req.body?.phone)
    const password = String(req.body?.password || '')
    const otp = String(req.body?.otp || '').trim()
    if (!/^\d{6}$/.test(otp)) return res.status(400).json({ message: 'Mã OTP phải gồm đúng 6 chữ số.' })
    const pending = await pool.query(
      'SELECT * FROM punna_pending_registrations WHERE username = $1 AND phone = $2 AND expires_at > NOW() ORDER BY created_at DESC LIMIT 1',
      [username, phone],
    )
    if (!pending.rowCount) return res.status(400).json({ message: 'Yêu cầu đăng ký đã hết hạn. Hãy yêu cầu mã mới.' })
    const valid = await checkSmsVerification(phone, otp)
    if (!valid) return res.status(400).json({ message: 'Mã xác minh không chính xác hoặc đã hết hạn.' })
    await client.query('BEGIN')
    const inserted = await client.query(
      `INSERT INTO punna_users(username, phone, phone_verified, password_hash, display_name)
       VALUES($1, $2, TRUE, $3, $1) RETURNING *`,
      [username, phone, pending.rows[0].password_hash],
    )
    await client.query('DELETE FROM punna_pending_registrations WHERE username = $1 OR phone = $2', [username, phone])
    await client.query('COMMIT')
    await createSession(inserted.rows[0].id, res)
    res.status(201).json({ message: 'Tạo PUNNA ID thành công. Tài khoản đã được xác minh.', user: publicUser(inserted.rows[0]) })
  } catch (error) {
    await client.query('ROLLBACK').catch(() => {})
    if (error.code === '23505') return res.status(409).json({ message: 'PUNNA ID hoặc số điện thoại vừa được đăng ký bởi tài khoản khác.' })
    next(error)
  } finally { client.release() }
})

app.post('/api/auth/punna/login', authLimiter, async (req, res, next) => {
  try {
    const username = normalizeUsername(req.body?.username)
    const password = String(req.body?.password || '')
    const result = await pool.query('SELECT * FROM punna_users WHERE username = $1 LIMIT 1', [username])
    const user = result.rows[0]
    if (!user?.password_hash || !(await bcrypt.compare(password, user.password_hash))) {
      return res.status(401).json({ message: 'PUNNA ID hoặc mật khẩu không chính xác.' })
    }
    await createSession(user.id, res)
    res.json({ message: 'Đăng nhập PUNNA ID thành công.', user: publicUser(user) })
  } catch (error) { next(error) }
})

app.post('/api/auth/punna/password/request-reset-otp', authLimiter, otpLimiter, async (req, res, next) => {
  try {
    const username = normalizeUsername(req.body?.username)
    const phone = normalizePhone(req.body?.phone)
    if (!validUsername(username) || !validPhone(phone)) return res.status(400).json({ message: 'Thông tin PUNNA ID hoặc số điện thoại chưa hợp lệ.' })
    const result = await pool.query('SELECT id, phone FROM punna_users WHERE username = $1 AND phone = $2 AND phone_verified = TRUE LIMIT 1', [username, phone])
    // Keep the response generic so the endpoint does not disclose whether an account exists.
    if (!result.rowCount) return res.json({ message: 'Nếu thông tin khớp tài khoản, mã xác minh sẽ được gửi đến số điện thoại đã đăng ký.' })
    await sendSmsVerification(phone)
    await pool.query('DELETE FROM punna_password_resets WHERE user_id = $1', [result.rows[0].id])
    await pool.query('INSERT INTO punna_password_resets(user_id, phone, expires_at) VALUES($1, $2, NOW() + INTERVAL \'10 minutes\')', [result.rows[0].id, phone])
    res.json({ message: 'Đã yêu cầu mã xác minh đặt lại mật khẩu. Mã có hiệu lực trong 10 phút.' })
  } catch (error) { next(error) }
})

app.post('/api/auth/punna/password/confirm-reset', authLimiter, async (req, res, next) => {
  try {
    const username = normalizeUsername(req.body?.username)
    const phone = normalizePhone(req.body?.phone)
    const otp = String(req.body?.otp || '').trim()
    const newPassword = String(req.body?.newPassword || '')
    if (!/^\d{6}$/.test(otp)) return res.status(400).json({ message: 'Mã OTP phải gồm đúng 6 chữ số.' })
    if (newPassword.length < 8 || Buffer.byteLength(newPassword, 'utf8') > 72) return res.status(400).json({ message: 'Mật khẩu mới cần từ 8 đến 72 ký tự.' })
    const result = await pool.query(
      `SELECT r.user_id FROM punna_password_resets r JOIN punna_users u ON u.id = r.user_id
       WHERE u.username = $1 AND r.phone = $2 AND r.expires_at > NOW() ORDER BY r.created_at DESC LIMIT 1`,
      [username, phone],
    )
    if (!result.rowCount) return res.status(400).json({ message: 'Yêu cầu đặt lại mật khẩu đã hết hạn hoặc thông tin không khớp.' })
    const valid = await checkSmsVerification(phone, otp)
    if (!valid) return res.status(400).json({ message: 'Mã xác minh không chính xác hoặc đã hết hạn.' })
    const passwordHash = await bcrypt.hash(newPassword, 12)
    await pool.query('UPDATE punna_users SET password_hash = $1 WHERE id = $2', [passwordHash, result.rows[0].user_id])
    await pool.query('DELETE FROM punna_sessions WHERE user_id = $1', [result.rows[0].user_id])
    await pool.query('DELETE FROM punna_password_resets WHERE user_id = $1', [result.rows[0].user_id])
    res.json({ message: 'Mật khẩu đã được đặt lại. Hãy đăng nhập bằng mật khẩu mới.' })
  } catch (error) { next(error) }
})

async function verifySocialToken(idToken, expectedProvider) {
  if (!['google', 'facebook'].includes(expectedProvider)) {
    const error = new Error('Nhà cung cấp đăng nhập không hợp lệ.')
    error.status = 400
    throw error
  }
  const decoded = await firebaseAdminAuth().verifyIdToken(idToken, true)
  const signInProvider = decoded.firebase?.sign_in_provider
  const expectedFirebaseProvider = expectedProvider === 'google' ? 'google.com' : 'facebook.com'
  if (signInProvider !== expectedFirebaseProvider) {
    const error = new Error('Token không khớp với nhà cung cấp đăng nhập đã chọn.')
    error.status = 401
    throw error
  }
  return decoded
}

app.post('/api/auth/social/firebase', authLimiter, async (req, res, next) => {
  try {
    const idToken = String(req.body?.idToken || '')
    const provider = String(req.body?.provider || '')
    if (!idToken) return res.status(400).json({ message: 'Thiếu mã xác thực Firebase.' })
    const decoded = await verifySocialToken(idToken, provider)
    const identity = await pool.query(
      'SELECT u.* FROM punna_social_identities i JOIN punna_users u ON u.id = i.user_id WHERE i.provider = $1 AND i.provider_uid = $2 LIMIT 1',
      [provider, decoded.uid],
    )
    const legacy = identity.rowCount ? null : await pool.query('SELECT * FROM punna_users WHERE firebase_uid = $1 LIMIT 1', [decoded.uid])
    let user = identity.rows[0] || legacy?.rows[0]
    if (!user) {
      const username = `ruler_${randomBytes(6).toString('hex')}`
      const displayName = String(decoded.name || decoded.email || 'PUNNA Ruler').slice(0, 100)
      const inserted = await pool.query(
        'INSERT INTO punna_users(username, firebase_uid, display_name) VALUES($1, $2, $3) RETURNING *',
        [username, decoded.uid, displayName],
      )
      user = inserted.rows[0]
    }
    await pool.query(
      `INSERT INTO punna_social_identities(user_id, provider, provider_uid, email)
       VALUES($1, $2, $3, $4) ON CONFLICT(provider, provider_uid) DO NOTHING`,
      [user.id, provider, decoded.uid, decoded.email || null],
    )
    await createSession(user.id, res)
    res.json({ message: 'Đăng nhập xã hội thành công. Hồ sơ PUNNA đã sẵn sàng.', user: publicUser(user) })
  } catch (error) {
    if (error.code === '23505') return res.status(409).json({ message: 'Không thể tạo hồ sơ PUNNA lúc này. Hãy thử lại.' })
    if (error.code?.startsWith?.('auth/')) return res.status(401).json({ message: 'Mã xác thực Google/Facebook không hợp lệ hoặc đã hết hạn.' })
    next(error)
  }
})

app.post('/api/auth/social/link', authLimiter, requireSession, async (req, res, next) => {
  try {
    const idToken = String(req.body?.idToken || '')
    const provider = String(req.body?.provider || '')
    if (!idToken) return res.status(400).json({ message: 'Thiếu mã xác thực Firebase.' })
    const decoded = await verifySocialToken(idToken, provider)
    const existing = await pool.query(
      'SELECT user_id FROM punna_social_identities WHERE provider = $1 AND provider_uid = $2 LIMIT 1',
      [provider, decoded.uid],
    )
    if (existing.rowCount && String(existing.rows[0].user_id) !== String(req.user.id)) {
      return res.status(409).json({ message: 'Tài khoản mạng xã hội này đã được liên kết với một hồ sơ PUNNA khác.' })
    }
    const providerOnThisProfile = await pool.query(
      'SELECT provider_uid FROM punna_social_identities WHERE user_id = $1 AND provider = $2 LIMIT 1',
      [req.user.id, provider],
    )
    if (providerOnThisProfile.rowCount) {
      if (providerOnThisProfile.rows[0].provider_uid === decoded.uid) {
        return res.json({ message: `${provider === 'google' ? 'Google' : 'Facebook'} đã được liên kết với hồ sơ này rồi.` })
      }
      return res.status(409).json({ message: `Hồ sơ PUNNA đã liên kết một tài khoản ${provider === 'google' ? 'Google' : 'Facebook'} khác.` })
    }
    await pool.query(
      `INSERT INTO punna_social_identities(user_id, provider, provider_uid, email)
       VALUES($1, $2, $3, $4)`,
      [req.user.id, provider, decoded.uid, decoded.email || null],
    )
    res.json({ message: `Đã liên kết ${provider === 'google' ? 'Google' : 'Facebook'} với hồ sơ PUNNA hiện tại.` })
  } catch (error) {
    if (error.code === '23505') return res.status(409).json({ message: 'Hồ sơ PUNNA đã có phương thức đăng nhập này hoặc tài khoản đã được liên kết nơi khác.' })
    if (error.code?.startsWith?.('auth/')) return res.status(401).json({ message: 'Mã xác thực Google/Facebook không hợp lệ hoặc đã hết hạn.' })
    next(error)
  }
})

app.get('/api/auth/me', requireSession, (req, res) => res.json({ user: publicUser(req.user) }))

app.patch('/api/auth/profile', authLimiter, requireSession, async (req, res, next) => {
  try {
    const displayName = String(req.body?.displayName || '').trim().replace(/\s+/g, ' ')
    const avatar = String(req.body?.avatar || '👑')
    const allowedAvatars = ['👑', '🦁', '🐉', '🦅', '🛡️', '⚔️', '🏰', '🐺']
    if (displayName.length < 2 || displayName.length > 24) return res.status(400).json({ message: 'Tên hiển thị cần từ 2 đến 24 ký tự.' })
    if (!allowedAvatars.includes(avatar)) return res.status(400).json({ message: 'Ảnh đại diện không hợp lệ.' })
    const result = await pool.query('UPDATE punna_users SET display_name=$2, avatar_emoji=$3 WHERE id=$1 RETURNING *', [req.user.id, displayName, avatar])
    res.json({ message: 'Hồ sơ người chơi đã được cập nhật.', user: publicUser(result.rows[0]) })
  } catch (error) { next(error) }
})

// Player empire setup is stored in PostgreSQL, never in browser localStorage.
app.get('/api/game/empire', requireSession, async (req, res, next) => {
  try {
    const result = await pool.query(
      `SELECT id, empire_name AS "empireName", emblem, government, created_at AS "createdAt"
       FROM punna_empires WHERE user_id = $1 LIMIT 1`,
      [req.user.id],
    )
    res.json({ empire: result.rows[0] || null })
  } catch (error) { next(error) }
})

app.post('/api/game/empire', authLimiter, requireSession, async (req, res, next) => {
  try {
    const empireName = String(req.body?.empireName || '').trim().replace(/\s+/g, ' ')
    const emblem = String(req.body?.emblem || '🏰').trim()
    const government = String(req.body?.government || '')
    const allowedGovernments = [
      'Feudal Monarchy', 'Aristocratic Republic', 'Centralized Empire',
      'Tribal Confederation', 'Theocracy', 'Merchant Republic',
    ]
    const allowedEmblems = ['🏰', '🦁', '🐉', '🦅', '⚔️', '👑']
    if (empireName.length < 3 || empireName.length > 40) {
      return res.status(400).json({ message: 'Tên đế quốc cần từ 3 đến 40 ký tự.' })
    }
    if (!allowedGovernments.includes(government)) {
      return res.status(400).json({ message: 'Thể chế chính trị không hợp lệ.' })
    }
    if (!allowedEmblems.includes(emblem)) {
      return res.status(400).json({ message: 'Biểu tượng đế quốc không hợp lệ.' })
    }
    const existing = await pool.query('SELECT id FROM punna_empires WHERE user_id = $1 LIMIT 1', [req.user.id])
    if (existing.rowCount) return res.status(409).json({ message: 'Tài khoản này đã thành lập đế quốc.' })
    const result = await pool.query(
      `INSERT INTO punna_empires(user_id, empire_name, emblem, government)
       VALUES($1, $2, $3, $4)
       RETURNING id, empire_name AS "empireName", emblem, government, created_at AS "createdAt"`,
      [req.user.id, empireName, emblem, government],
    )
    await pool.query('INSERT INTO punna_empire_state(user_id) VALUES($1) ON CONFLICT(user_id) DO NOTHING', [req.user.id])
    res.status(201).json({ message: 'Đế quốc đã được lưu vào máy chủ PUNNA.', empire: result.rows[0] })
  } catch (error) {
    if (error.code === '23505') return res.status(409).json({ message: 'Tên đế quốc này đã được sử dụng. Hãy chọn tên khác.' })
    next(error)
  }
})

// Shared world, persistent resources, construction, territory, quests and alliances.
const buildingCatalog = {
  farm: { name: 'Nông trại', cost: { food: 150, wood: 100, stone: 50, gold: 30 }, rate: 'food', gain: 20 },
  lumbermill: { name: 'Xưởng gỗ', cost: { food: 100, wood: 150, stone: 60, gold: 25 }, rate: 'wood', gain: 20 },
  quarry: { name: 'Mỏ đá', cost: { food: 120, wood: 100, stone: 140, gold: 30 }, rate: 'stone', gain: 15 },
  market: { name: 'Thương hội', cost: { food: 100, wood: 120, stone: 80, gold: 120 }, rate: 'gold', gain: 10 },
}
const questCatalog = [
  { key: 'collect', title: 'Thu hoạch tài nguyên', description: 'Thu hoạch sản lượng từ đế quốc ít nhất một lần hôm nay.', reward: { food: 180, wood: 120, stone: 60, gold: 40 } },
  { key: 'build', title: 'Mở rộng sản xuất', description: 'Xây dựng ít nhất một công trình hôm nay.', reward: { food: 120, wood: 120, stone: 100, gold: 60 } },
  { key: 'expand', title: 'Mở rộng biên cương', description: 'Mở rộng lãnh thổ ít nhất một lần hôm nay.', reward: { food: 150, wood: 150, stone: 120, gold: 80 } },
]

async function ensureEmpireState(userId) {
  await pool.query('INSERT INTO punna_empire_state(user_id) SELECT $1 WHERE EXISTS(SELECT 1 FROM punna_empires WHERE user_id=$1) ON CONFLICT(user_id) DO NOTHING', [userId])
  const result = await pool.query('SELECT * FROM punna_empire_state WHERE user_id=$1', [userId])
  return result.rows[0] || null
}

function statePayload(row) {
  if (!row) return null
  const buildings = row.buildings || {}
  return {
    food: Number(row.food), wood: Number(row.wood), stone: Number(row.stone), gold: Number(row.gold),
    population: Number(row.population), territory: Number(row.territory), buildings,
    production: {
      food: 60 + Number(buildings.farm || 0) * 20,
      wood: 45 + Number(buildings.lumbermill || 0) * 20,
      stone: 25 + Number(buildings.quarry || 0) * 15,
      gold: 12 + Number(buildings.market || 0) * 10,
    },
    lastCollectedAt: row.last_collected_at,
  }
}

app.get('/api/game/state', requireSession, async (req, res, next) => {
  try {
    const empire = await pool.query('SELECT id FROM punna_empires WHERE user_id=$1', [req.user.id])
    if (!empire.rowCount) return res.status(409).json({ message: 'Hãy thành lập đế quốc trước.' })
    const state = await ensureEmpireState(req.user.id)
    const alliance = await pool.query(
      `SELECT a.id, a.name, a.tag, m.role,
        (SELECT COUNT(*)::int FROM punna_alliance_members am WHERE am.alliance_id=a.id) AS members
       FROM punna_alliance_members m JOIN punna_alliances a ON a.id=m.alliance_id WHERE m.user_id=$1`, [req.user.id])
    res.json({ state: statePayload(state), alliance: alliance.rows[0] || null })
  } catch (error) { next(error) }
})

app.get('/api/game/world', requireSession, async (_req, res, next) => {
  try {
    const result = await pool.query(
      `SELECT e.id, e.empire_name AS "empireName", e.emblem, e.government,
        u.display_name AS "rulerName", s.territory, s.population, e.created_at AS "foundedAt"
       FROM punna_empires e JOIN punna_users u ON u.id=e.user_id
       LEFT JOIN punna_empire_state s ON s.user_id=e.user_id
       ORDER BY e.created_at ASC LIMIT 100`)
    const empires = result.rows.map((row, index) => ({ ...row, x: 12 + ((index * 37 + 13) % 76), y: 18 + ((index * 29 + 17) % 64) }))
    res.json({ empires, totalEmpires: empires.length, world: 'PUNNA-01' })
  } catch (error) { next(error) }
})

app.post('/api/game/collect', authLimiter, requireSession, async (req, res, next) => {
  const client = await pool.connect()
  try {
    await client.query('BEGIN')
    const locked = await client.query('SELECT * FROM punna_empire_state WHERE user_id=$1 FOR UPDATE', [req.user.id])
    if (!locked.rowCount) { await client.query('ROLLBACK'); return res.status(409).json({ message: 'Hãy thành lập đế quốc trước.' }) }
    const row = locked.rows[0]
    const elapsed = Math.max(0, Math.min(24, (Date.now() - new Date(row.last_collected_at).getTime()) / 3600000))
    const b = row.buildings || {}
    const rates = { food: 60 + Number(b.farm || 0) * 20, wood: 45 + Number(b.lumbermill || 0) * 20, stone: 25 + Number(b.quarry || 0) * 15, gold: 12 + Number(b.market || 0) * 10 }
    const gained = Object.fromEntries(Object.entries(rates).map(([key, rate]) => [key, Math.floor(rate * elapsed)]))
    const updated = await client.query(
      `UPDATE punna_empire_state SET food=food+$2, wood=wood+$3, stone=stone+$4, gold=gold+$5,
       last_collected_at=NOW(), updated_at=NOW() WHERE user_id=$1 RETURNING *`,
      [req.user.id, gained.food, gained.wood, gained.stone, gained.gold])
    await client.query("INSERT INTO punna_game_events(user_id,event_key) VALUES($1,'collect')", [req.user.id])
    await client.query('COMMIT')
    res.json({ message: `Đã thu hoạch sau ${elapsed.toFixed(1)} giờ.`, gained, state: statePayload(updated.rows[0]) })
  } catch (error) { await client.query('ROLLBACK'); next(error) }
  finally { client.release() }
})

app.post('/api/game/build', authLimiter, requireSession, async (req, res, next) => {
  const key = String(req.body?.building || '')
  const definition = buildingCatalog[key]
  if (!definition) return res.status(400).json({ message: 'Loại công trình không hợp lệ.' })
  const client = await pool.connect()
  try {
    await client.query('BEGIN')
    const result = await client.query('SELECT * FROM punna_empire_state WHERE user_id=$1 FOR UPDATE', [req.user.id])
    if (!result.rowCount) { await client.query('ROLLBACK'); return res.status(409).json({ message: 'Hãy thành lập đế quốc trước.' }) }
    const row = result.rows[0], cost = definition.cost
    for (const resource of Object.keys(cost)) if (Number(row[resource]) < cost[resource]) {
      await client.query('ROLLBACK')
      return res.status(400).json({ message: `Không đủ ${resource} để xây ${definition.name}.` })
    }
    const buildings = row.buildings || {}
    buildings[key] = Number(buildings[key] || 0) + 1
    const updated = await client.query(
      `UPDATE punna_empire_state SET food=food-$2, wood=wood-$3, stone=stone-$4, gold=gold-$5,
       buildings=$6::jsonb, updated_at=NOW() WHERE user_id=$1 RETURNING *`,
      [req.user.id, cost.food, cost.wood, cost.stone, cost.gold, JSON.stringify(buildings)])
    await client.query("INSERT INTO punna_game_events(user_id,event_key) VALUES($1,'build')", [req.user.id])
    await client.query('COMMIT')
    res.json({ message: `Đã xây dựng ${definition.name}.`, state: statePayload(updated.rows[0]) })
  } catch (error) { await client.query('ROLLBACK'); next(error) }
  finally { client.release() }
})

app.post('/api/game/expand', authLimiter, requireSession, async (req, res, next) => {
  const cost = { food: 500, wood: 450, stone: 400, gold: 250 }
  const client = await pool.connect()
  try {
    await client.query('BEGIN')
    const result = await client.query('SELECT * FROM punna_empire_state WHERE user_id=$1 FOR UPDATE', [req.user.id])
    if (!result.rowCount) { await client.query('ROLLBACK'); return res.status(409).json({ message: 'Hãy thành lập đế quốc trước.' }) }
    const row = result.rows[0]
    for (const resource of Object.keys(cost)) if (Number(row[resource]) < cost[resource]) {
      await client.query('ROLLBACK'); return res.status(400).json({ message: `Không đủ ${resource} để mở rộng lãnh thổ.` })
    }
    const updated = await client.query(
      `UPDATE punna_empire_state SET food=food-$2, wood=wood-$3, stone=stone-$4, gold=gold-$5,
       territory=territory+1, population=population+25, updated_at=NOW() WHERE user_id=$1 RETURNING *`,
      [req.user.id, cost.food, cost.wood, cost.stone, cost.gold])
    await client.query("INSERT INTO punna_game_events(user_id,event_key) VALUES($1,'expand')", [req.user.id])
    await client.query('COMMIT')
    res.json({ message: 'Đã mở rộng thêm một vùng lãnh thổ.', state: statePayload(updated.rows[0]) })
  } catch (error) { await client.query('ROLLBACK'); next(error) }
  finally { client.release() }
})

app.get('/api/game/quests', requireSession, async (req, res, next) => {
  try {
    const result = await pool.query(
      `SELECT q.quest_key AS key, EXISTS(
         SELECT 1 FROM punna_game_events e WHERE e.user_id=$1 AND e.event_key=q.quest_key AND e.created_at::date=CURRENT_DATE
       ) AS completed, EXISTS(
         SELECT 1 FROM punna_quest_claims c WHERE c.user_id=$1 AND c.quest_key=q.quest_key AND c.quest_date=CURRENT_DATE
       ) AS claimed FROM (VALUES ('collect'),('build'),('expand')) q(quest_key)`, [req.user.id])
    const progress = new Map(result.rows.map(row => [row.key, row]))
    res.json({ quests: questCatalog.map(q => ({ ...q, completed: Boolean(progress.get(q.key)?.completed), claimed: Boolean(progress.get(q.key)?.claimed) })) })
  } catch (error) { next(error) }
})

app.post('/api/game/quests/claim', authLimiter, requireSession, async (req, res, next) => {
  const key = String(req.body?.key || '')
  const quest = questCatalog.find(item => item.key === key)
  if (!quest) return res.status(400).json({ message: 'Nhiệm vụ không hợp lệ.' })
  const client = await pool.connect()
  try {
    await client.query('BEGIN')
    const done = await client.query("SELECT 1 FROM punna_game_events WHERE user_id=$1 AND event_key=$2 AND created_at::date=CURRENT_DATE LIMIT 1", [req.user.id, key])
    if (!done.rowCount) { await client.query('ROLLBACK'); return res.status(400).json({ message: 'Anh chưa hoàn thành nhiệm vụ hôm nay.' }) }
    const claimed = await client.query('INSERT INTO punna_quest_claims(user_id,quest_key,quest_date) VALUES($1,$2,CURRENT_DATE) ON CONFLICT DO NOTHING RETURNING quest_key', [req.user.id, key])
    if (!claimed.rowCount) { await client.query('ROLLBACK'); return res.status(409).json({ message: 'Nhiệm vụ này đã nhận thưởng hôm nay.' }) }
    const reward = quest.reward
    const state = await client.query(
      `UPDATE punna_empire_state SET food=food+$2,wood=wood+$3,stone=stone+$4,gold=gold+$5,updated_at=NOW()
       WHERE user_id=$1 RETURNING *`, [req.user.id, reward.food, reward.wood, reward.stone, reward.gold])
    await client.query('COMMIT')
    res.json({ message: 'Đã nhận phần thưởng nhiệm vụ.', state: statePayload(state.rows[0]) })
  } catch (error) { await client.query('ROLLBACK'); next(error) }
  finally { client.release() }
})

app.get('/api/game/alliances', requireSession, async (_req, res, next) => {
  try {
    const result = await pool.query(
      `SELECT a.id,a.name,a.tag,u.display_name AS "leaderName",COUNT(m.user_id)::int AS members
       FROM punna_alliances a JOIN punna_users u ON u.id=a.leader_user_id
       LEFT JOIN punna_alliance_members m ON m.alliance_id=a.id
       GROUP BY a.id,u.display_name ORDER BY members DESC,a.created_at ASC LIMIT 30`)
    res.json({ alliances: result.rows })
  } catch (error) { next(error) }
})

app.post('/api/game/alliances', authLimiter, requireSession, async (req, res, next) => {
  const name = String(req.body?.name || '').trim().replace(/\s+/g, ' ')
  const tag = String(req.body?.tag || '').trim().toUpperCase()
  if (name.length < 3 || name.length > 40 || !/^[A-Z0-9]{2,5}$/.test(tag)) return res.status(400).json({ message: 'Tên liên minh cần 3–40 ký tự và thẻ tag gồm 2–5 chữ/số.' })
  const client = await pool.connect()
  try {
    await client.query('BEGIN')
    const exists = await client.query('SELECT 1 FROM punna_alliance_members WHERE user_id=$1', [req.user.id])
    if (exists.rowCount) { await client.query('ROLLBACK'); return res.status(409).json({ message: 'Anh đã là thành viên của một liên minh.' }) }
    const created = await client.query('INSERT INTO punna_alliances(name,tag,leader_user_id) VALUES($1,$2,$3) RETURNING id,name,tag', [name,tag,req.user.id])
    await client.query("INSERT INTO punna_alliance_members(alliance_id,user_id,role) VALUES($1,$2,'leader')", [created.rows[0].id,req.user.id])
    await client.query('COMMIT')
    res.status(201).json({ message: 'Liên minh đã được thành lập.', alliance: created.rows[0] })
  } catch (error) { await client.query('ROLLBACK'); if (error.code==='23505') return res.status(409).json({message:'Tên hoặc tag liên minh đã được sử dụng.'}); next(error) }
  finally { client.release() }
})

app.post('/api/game/alliances/join', authLimiter, requireSession, async (req, res, next) => {
  const allianceId = Number(req.body?.allianceId)
  if (!Number.isSafeInteger(allianceId) || allianceId < 1) return res.status(400).json({ message: 'Liên minh không hợp lệ.' })
  try {
    const current = await pool.query('SELECT 1 FROM punna_alliance_members WHERE user_id=$1', [req.user.id])
    if (current.rowCount) return res.status(409).json({ message: 'Anh đã tham gia một liên minh.' })
    const alliance = await pool.query('SELECT id FROM punna_alliances WHERE id=$1', [allianceId])
    if (!alliance.rowCount) return res.status(404).json({ message: 'Không tìm thấy liên minh.' })
    await pool.query("INSERT INTO punna_alliance_members(alliance_id,user_id,role) VALUES($1,$2,'member')", [allianceId,req.user.id])
    res.json({ message: 'Đã gia nhập liên minh.' })
  } catch (error) { if (error.code==='23505') return res.status(409).json({message:'Anh đã tham gia một liên minh.'}); next(error) }
})

app.post('/api/game/alliances/leave', authLimiter, requireSession, async (req, res, next) => {
  try {
    const membership = await pool.query('SELECT alliance_id,role FROM punna_alliance_members WHERE user_id=$1', [req.user.id])
    if (!membership.rowCount) return res.status(404).json({ message: 'Anh chưa tham gia liên minh nào.' })
    if (membership.rows[0].role === 'leader') return res.status(409).json({ message: 'Thủ lĩnh cần chuyển quyền lãnh đạo trước khi rời liên minh.' })
    await pool.query('DELETE FROM punna_alliance_members WHERE user_id=$1', [req.user.id])
    res.json({ message: 'Đã rời liên minh.' })
  } catch (error) { next(error) }
})

app.post('/api/auth/logout', async (req, res, next) => {
  try {
    const token = readCookie(req.headers.cookie, 'punna_session')
    if (token) await pool.query('DELETE FROM punna_sessions WHERE token_hash = $1', [hash(token)])
    res.clearCookie('punna_session', { httpOnly: true, secure: isProduction, sameSite: 'lax', path: '/' })
    res.json({ message: 'Đã đăng xuất khỏi PUNNA.' })
  } catch (error) { next(error) }
})

app.use('/api', (_req, res) => res.status(404).json({ message: 'Không tìm thấy API này.' }))

app.use(express.static(distPath, { index: false, maxAge: isProduction ? '1h' : 0 }))
app.get('*', async (_req, res, next) => {
  try { res.send(await readFile(path.join(distPath, 'index.html'), 'utf8')) }
  catch (error) { next(error) }
})

app.use((error, _req, res, _next) => {
  console.error('[PUNNA API]', error)
  const status = Number(error.status) || 500
  res.status(status).json({ message: status >= 500 ? (error.message || 'Máy chủ gặp sự cố. Vui lòng thử lại sau.') : error.message })
})

await migrate()
app.listen(port, '0.0.0.0', () => console.log(`PUNNA server listening on ${port}`))
