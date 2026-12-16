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
      emblem TEXT NOT NULL DEFAULT '🏰',
      government VARCHAR(40) NOT NULL,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );
    CREATE UNIQUE INDEX IF NOT EXISTS punna_empires_name_unique_idx ON punna_empires (LOWER(empire_name));
    ALTER TABLE punna_empires ALTER COLUMN emblem TYPE TEXT;
    ALTER TABLE punna_empires ADD COLUMN IF NOT EXISTS world_x INTEGER NOT NULL DEFAULT 500;
    ALTER TABLE punna_empires ADD COLUMN IF NOT EXISTS world_y INTEGER NOT NULL DEFAULT 320;
    ALTER TABLE punna_empires ADD COLUMN IF NOT EXISTS territory_level INTEGER NOT NULL DEFAULT 1;
    ALTER TABLE punna_empires ADD COLUMN IF NOT EXISTS population BIGINT NOT NULL DEFAULT 1200;
    ALTER TABLE punna_empires ADD COLUMN IF NOT EXISTS food BIGINT NOT NULL DEFAULT 1200;
    ALTER TABLE punna_empires ADD COLUMN IF NOT EXISTS wood BIGINT NOT NULL DEFAULT 900;
    ALTER TABLE punna_empires ADD COLUMN IF NOT EXISTS stone BIGINT NOT NULL DEFAULT 700;
    ALTER TABLE punna_empires ADD COLUMN IF NOT EXISTS gold BIGINT NOT NULL DEFAULT 450;
    ALTER TABLE punna_empires ADD COLUMN IF NOT EXISTS last_resource_tick TIMESTAMPTZ NOT NULL DEFAULT NOW();
    CREATE TABLE IF NOT EXISTS punna_buildings (
      id BIGSERIAL PRIMARY KEY,
      empire_id BIGINT NOT NULL REFERENCES punna_empires(id) ON DELETE CASCADE,
      building_key VARCHAR(32) NOT NULL,
      level INTEGER NOT NULL DEFAULT 1 CHECK(level >= 1),
      updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      UNIQUE(empire_id, building_key)
    );
    CREATE TABLE IF NOT EXISTS punna_constructions (
      id BIGSERIAL PRIMARY KEY,
      empire_id BIGINT NOT NULL REFERENCES punna_empires(id) ON DELETE CASCADE,
      building_key VARCHAR(32) NOT NULL,
      target_level INTEGER NOT NULL,
      food_cost BIGINT NOT NULL,
      wood_cost BIGINT NOT NULL,
      stone_cost BIGINT NOT NULL,
      gold_cost BIGINT NOT NULL,
      started_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      completes_at TIMESTAMPTZ NOT NULL,
      completed_at TIMESTAMPTZ
    );
    CREATE INDEX IF NOT EXISTS punna_constructions_active_idx ON punna_constructions(empire_id, completes_at) WHERE completed_at IS NULL;
    UPDATE punna_empires SET world_x = 120 + MOD(ABS(HASHTEXT(user_id::text)::bigint), 820), world_y = 100 + MOD(ABS(HASHTEXT((user_id::text || ':y'))::bigint), 430) WHERE world_x = 500 AND world_y = 320;
    CREATE TABLE IF NOT EXISTS punna_alliances (
      id BIGSERIAL PRIMARY KEY,
      name VARCHAR(32) NOT NULL UNIQUE,
      tag VARCHAR(5) NOT NULL UNIQUE,
      join_code VARCHAR(12) NOT NULL UNIQUE,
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
    CREATE TABLE IF NOT EXISTS punna_quests (
      id BIGSERIAL PRIMARY KEY,
      user_id BIGINT NOT NULL REFERENCES punna_users(id) ON DELETE CASCADE,
      quest_key VARCHAR(40) NOT NULL,
      title VARCHAR(80) NOT NULL,
      description VARCHAR(180) NOT NULL,
      reward_food INTEGER NOT NULL DEFAULT 0,
      reward_wood INTEGER NOT NULL DEFAULT 0,
      reward_stone INTEGER NOT NULL DEFAULT 0,
      reward_gold INTEGER NOT NULL DEFAULT 0,
      claimed BOOLEAN NOT NULL DEFAULT FALSE,
      quest_date DATE NOT NULL DEFAULT CURRENT_DATE,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      UNIQUE(user_id, quest_key, quest_date)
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
    let flagDesign = null
    try { flagDesign = JSON.parse(emblem) } catch { /* allow legacy emblem values */ }
    if (empireName.length < 3 || empireName.length > 40) {
      return res.status(400).json({ message: 'Tên đế quốc cần từ 3 đến 40 ký tự.' })
    }
    if (!allowedGovernments.includes(government)) {
      return res.status(400).json({ message: 'Thể chế chính trị không hợp lệ.' })
    }
    if (flagDesign) {
      // Keep server validation in sync with the flag designer in src/App.tsx.
      const validShapes = ['rectangle', 'swallowtail', 'shield', 'pennon', 'triangle', 'gonfalon']
      const validPatterns = ['plain', 'horizontal', 'vertical', 'diagonal', 'cross', 'saltire', 'border', 'quartered', 'chevron', 'roundel']
      const validSymbols = ['♜','♛','⚜','✠','✥','☼','♞','⚔','♟','❖','✶','♌','♑','♒','♖','⚒','☾','✧','♘','♕','✣','✢','♙','♗']
      const validColor = value => typeof value === 'string' && /^#[0-9a-fA-F]{6}$/.test(value)
      if (flagDesign.kind !== 'punna-flag' || !validShapes.includes(flagDesign.shape) || !validPatterns.includes(flagDesign.pattern) || !validSymbols.includes(flagDesign.symbol) || !validColor(flagDesign.primary) || !validColor(flagDesign.secondary) || emblem.length > 500) {
        return res.status(400).json({ message: 'Thiết kế quốc kỳ không hợp lệ.' })
      }
    } else if (!['🏰', '🦁', '🐉', '🦅', '⚔️', '👑'].includes(emblem)) {
      return res.status(400).json({ message: 'Biểu tượng đế quốc không hợp lệ.' })
    }
    const existing = await pool.query('SELECT id FROM punna_empires WHERE user_id = $1 LIMIT 1', [req.user.id])
    if (existing.rowCount) return res.status(409).json({ message: 'Tài khoản này đã thành lập đế quốc.' })
    // Calculate deterministic map coordinates in JavaScript. Do not reuse the
    // UUID bind parameter inside SQL expressions: PostgreSQL may infer conflicting
    // parameter types when the same placeholder is used in overloaded functions.
    const userIdSeed = [...String(req.user.id)].reduce(
      (value, char) => (Math.imul(value, 31) + char.charCodeAt(0)) >>> 0,
      7,
    )
    const worldX = 120 + (userIdSeed % 820)
    const worldY = 100 + ((Math.imul(userIdSeed, 2654435761) >>> 0) % 430)
    const result = await pool.query(
      `INSERT INTO punna_empires(user_id, empire_name, emblem, government, world_x, world_y)
       VALUES($1, $2, $3, $4, $5, $6)
       RETURNING id, empire_name AS "empireName", emblem, government, created_at AS "createdAt"`,
      [req.user.id, empireName, emblem, government, worldX, worldY],
    )
    res.status(201).json({ message: 'Đế quốc đã được lưu vào máy chủ PUNNA.', empire: result.rows[0] })
  } catch (error) {
    if (error.code === '23505') return res.status(409).json({ message: 'Tên đế quốc này đã được sử dụng. Hãy chọn tên khác.' })
    next(error)
  }
})

// v0.6 persistent world, resources, alliances and daily quests.
const QUEST_CATALOG = [
  { key: 'visit_world', title: 'Khám phá thế giới', description: 'Mở bản đồ thế giới chung.', food: 120, wood: 80, stone: 60, gold: 35 },
  { key: 'build_legacy', title: 'Củng cố đế quốc', description: 'Nâng cấp lãnh thổ lên cấp 2.', food: 180, wood: 140, stone: 120, gold: 60 },
  { key: 'join_alliance', title: 'Kết nối đồng minh', description: 'Gia nhập hoặc thành lập một liên minh.', food: 100, wood: 100, stone: 80, gold: 90 },
]

async function refreshResources(userId) {
  await pool.query(`UPDATE punna_empires SET
    food = LEAST(food + GREATEST(0, FLOOR(EXTRACT(EPOCH FROM (NOW()-last_resource_tick))/3600)::bigint * 80), 999999999),
    wood = LEAST(wood + GREATEST(0, FLOOR(EXTRACT(EPOCH FROM (NOW()-last_resource_tick))/3600)::bigint * 55), 999999999),
    stone = LEAST(stone + GREATEST(0, FLOOR(EXTRACT(EPOCH FROM (NOW()-last_resource_tick))/3600)::bigint * 40), 999999999),
    gold = LEAST(gold + GREATEST(0, FLOOR(EXTRACT(EPOCH FROM (NOW()-last_resource_tick))/3600)::bigint * 18), 999999999),
    last_resource_tick = last_resource_tick + GREATEST(0, FLOOR(EXTRACT(EPOCH FROM (NOW()-last_resource_tick))/3600)) * INTERVAL '1 hour'
    WHERE user_id = $1`, [userId])
}

async function ensureDailyQuests(userId) {
  for (const q of QUEST_CATALOG) {
    await pool.query(`INSERT INTO punna_quests(user_id, quest_key, title, description, reward_food, reward_wood, reward_stone, reward_gold)
      VALUES($1,$2,$3,$4,$5,$6,$7,$8) ON CONFLICT(user_id, quest_key, quest_date) DO NOTHING`,
      [userId, q.key, q.title, q.description, q.food, q.wood, q.stone, q.gold])
  }
}


const BUILDING_CATALOG = {
  keep: { name: 'Đại sảnh', description: 'Trung tâm điều hành và biểu tượng quyền lực của đế quốc.', icon: '🏰', base: { food: 120, wood: 180, stone: 120, gold: 45 }, baseSeconds: 60 * 60 },
  farm: { name: 'Nông trại', description: 'Canh tác và cung cấp lương thực cho dân cư.', icon: '🌾', base: { food: 80, wood: 140, stone: 35, gold: 20 }, baseSeconds: 35 * 60 },
  lumber: { name: 'Trại đốn gỗ', description: 'Khai thác gỗ từ những khu rừng quanh lãnh thổ.', icon: '🪵', base: { food: 70, wood: 90, stone: 25, gold: 15 }, baseSeconds: 40 * 60 },
  quarry: { name: 'Mỏ đá', description: 'Khai thác đá để xây dựng công trình kiên cố.', icon: '⛏️', base: { food: 90, wood: 110, stone: 40, gold: 20 }, baseSeconds: 50 * 60 },
  forge: { name: 'Lò rèn', description: 'Rèn công cụ và trang bị cho người dân, thợ thủ công.', icon: '⚒️', base: { food: 120, wood: 180, stone: 130, gold: 75 }, baseSeconds: 2 * 60 * 60 },
  barracks: { name: 'Doanh trại', description: 'Nơi tập hợp và huấn luyện lực lượng bảo vệ.', icon: '⚔️', base: { food: 180, wood: 220, stone: 180, gold: 90 }, baseSeconds: 3 * 60 * 60 },
  walls: { name: 'Tường thành', description: 'Gia cố ranh giới và bảo vệ khu định cư.', icon: '🧱', base: { food: 100, wood: 200, stone: 300, gold: 80 }, baseSeconds: 4 * 60 * 60 },
}

async function ensureStarterBuildings(empireId) {
  const starter = ['keep', 'farm', 'lumber']
  for (const key of starter) await pool.query(
    `INSERT INTO punna_buildings(empire_id, building_key, level) VALUES($1,$2,1) ON CONFLICT(empire_id, building_key) DO NOTHING`, [empireId, key])
}

async function completeDueConstructions(empireId) {
  const client = await pool.connect()
  try {
    await client.query('BEGIN')
    const due = await client.query(`SELECT * FROM punna_constructions WHERE empire_id=$1 AND completed_at IS NULL AND completes_at <= NOW() FOR UPDATE`, [empireId])
    for (const job of due.rows) {
      await client.query(`INSERT INTO punna_buildings(empire_id, building_key, level) VALUES($1,$2,$3)
        ON CONFLICT(empire_id, building_key) DO UPDATE SET level=EXCLUDED.level, updated_at=NOW()`, [empireId, job.building_key, job.target_level])
      await client.query('UPDATE punna_constructions SET completed_at=NOW() WHERE id=$1', [job.id])
    }
    await client.query('COMMIT')
  } catch (error) { await client.query('ROLLBACK'); throw error }
  finally { client.release() }
}

app.get('/api/game/state', requireSession, async (req, res, next) => {
  try {
    await refreshResources(req.user.id)
    await ensureDailyQuests(req.user.id)
    const owned = await pool.query('SELECT id, created_at FROM punna_empires WHERE user_id=$1', [req.user.id])
    if (owned.rowCount) { await ensureStarterBuildings(owned.rows[0].id); await completeDueConstructions(owned.rows[0].id) }
    const e = await pool.query(`SELECT id, empire_name AS "empireName", emblem, government,
      created_at AS "createdAt", world_x AS x, world_y AS y, territory_level AS "territoryLevel",
      population, food, wood, stone, gold FROM punna_empires WHERE user_id=$1`, [req.user.id])
    const world = await pool.query(`SELECT e.id, e.empire_name AS "empireName", e.emblem,
      e.world_x AS x, e.world_y AS y, e.territory_level AS "territoryLevel", u.display_name AS "ruler"
      FROM punna_empires e JOIN punna_users u ON u.id=e.user_id ORDER BY e.created_at ASC LIMIT 250`)
    const buildings = e.rowCount ? await pool.query(`SELECT building_key AS key, level FROM punna_buildings WHERE empire_id=$1 ORDER BY id`, [e.rows[0].id]) : { rows: [] }
    const construction = e.rowCount ? await pool.query(`SELECT id, building_key AS key, target_level AS "targetLevel", started_at AS "startedAt", completes_at AS "completesAt", EXTRACT(EPOCH FROM (completes_at-NOW()))::int AS "secondsRemaining" FROM punna_constructions WHERE empire_id=$1 AND completed_at IS NULL ORDER BY started_at LIMIT 1`, [e.rows[0].id]) : { rows: [] }
    const serverNow = Date.now()
    const worldTime = e.rowCount ? new Date(new Date(e.rows[0].createdAt).getTime() + (serverNow - new Date(e.rows[0].createdAt).getTime()) * 4).toISOString() : new Date(serverNow).toISOString()
    const alliance = await pool.query(`SELECT a.id, a.name, a.tag, a.join_code AS "joinCode", m.role,
      (SELECT COUNT(*)::int FROM punna_alliance_members x WHERE x.alliance_id=a.id) AS members
      FROM punna_alliance_members m JOIN punna_alliances a ON a.id=m.alliance_id WHERE m.user_id=$1`, [req.user.id])
    const quests = await pool.query(`SELECT id, quest_key AS "key", title, description,
      reward_food AS "food", reward_wood AS "wood", reward_stone AS "stone", reward_gold AS "gold", claimed
      FROM punna_quests WHERE user_id=$1 AND quest_date=CURRENT_DATE ORDER BY id`, [req.user.id])
    res.json({ empire: e.rows[0] || null, world: world.rows, alliance: alliance.rows[0] || null, quests: quests.rows, buildings: buildings.rows, construction: construction.rows[0] || null, serverNow: new Date(serverNow).toISOString(), worldTime, economy: { foodRate: 80, woodRate: 55, stoneRate: 40, goldRate: 18 } })
  } catch (error) { next(error) }
})


app.post('/api/game/buildings/start', authLimiter, requireSession, async (req, res, next) => {
  const key = String(req.body?.buildingKey || '')
  const definition = BUILDING_CATALOG[key]
  if (!definition) return res.status(400).json({ message: 'Công trình không hợp lệ.' })
  const client = await pool.connect()
  try {
    await client.query('BEGIN')
    const owned = await client.query('SELECT * FROM punna_empires WHERE user_id=$1 FOR UPDATE', [req.user.id])
    if (!owned.rowCount) { await client.query('ROLLBACK'); return res.status(404).json({ message: 'Chưa thành lập đế quốc.' }) }
    const e = owned.rows[0]
    const active = await client.query('SELECT id FROM punna_constructions WHERE empire_id=$1 AND completed_at IS NULL AND completes_at>NOW() LIMIT 1 FOR UPDATE', [e.id])
    if (active.rowCount) { await client.query('ROLLBACK'); return res.status(409).json({ message: 'Đang có một công trình trong hàng đợi. Hãy chờ hoàn thành trước.' }) }
    const current = await client.query('SELECT level FROM punna_buildings WHERE empire_id=$1 AND building_key=$2 FOR UPDATE', [e.id, key])
    const level = current.rowCount ? Number(current.rows[0].level) : 0
    const targetLevel = level + 1
    const multiplier = Math.pow(targetLevel, 1.65)
    const cost = Object.fromEntries(Object.entries(definition.base).map(([resource, amount]) => [resource, Math.ceil(amount * multiplier)]))
    for (const resource of ['food','wood','stone','gold']) if (Number(e[resource]) < cost[resource]) {
      await client.query('ROLLBACK'); return res.status(400).json({ message: `Không đủ ${({food:'lương thực',wood:'gỗ',stone:'đá',gold:'vàng'})[resource]} để thực hiện.` })
    }
    const durationSeconds = Math.ceil(definition.baseSeconds * Math.pow(targetLevel, 1.72))
    const job = await client.query(`INSERT INTO punna_constructions(empire_id,building_key,target_level,food_cost,wood_cost,stone_cost,gold_cost,started_at,completes_at)
      VALUES($1,$2,$3,$4,$5,$6,$7,NOW(),NOW()+($8 * INTERVAL '1 second'))
      RETURNING id, building_key AS key, target_level AS "targetLevel", started_at AS "startedAt", completes_at AS "completesAt"`,
      [e.id,key,targetLevel,cost.food,cost.wood,cost.stone,cost.gold,durationSeconds])
    await client.query(`UPDATE punna_empires SET food=food-$2,wood=wood-$3,stone=stone-$4,gold=gold-$5 WHERE id=$1`, [e.id,cost.food,cost.wood,cost.stone,cost.gold])
    await client.query('COMMIT')
    res.status(201).json({ message: `${definition.name} cấp ${targetLevel} đã bắt đầu xây dựng.`, construction: job.rows[0], cost, durationSeconds })
  } catch (error) { await client.query('ROLLBACK'); next(error) }
  finally { client.release() }
})

app.post('/api/game/empire/upgrade', authLimiter, requireSession, async (req, res, next) => {
  const client = await pool.connect()
  try {
    await client.query('BEGIN')
    const result = await client.query('SELECT * FROM punna_empires WHERE user_id=$1 FOR UPDATE', [req.user.id])
    if (!result.rowCount) { await client.query('ROLLBACK'); return res.status(404).json({ message: 'Chưa có đế quốc.' }) }
    const e = result.rows[0]
    const cost = { food: 300 * e.territory_level, wood: 260 * e.territory_level, stone: 220 * e.territory_level, gold: 120 * e.territory_level }
    if (e.food < cost.food || e.wood < cost.wood || e.stone < cost.stone || e.gold < cost.gold) {
      await client.query('ROLLBACK'); return res.status(400).json({ message: 'Tài nguyên chưa đủ để nâng cấp lãnh thổ.' })
    }
    const updated = await client.query(`UPDATE punna_empires SET food=food-$2, wood=wood-$3, stone=stone-$4, gold=gold-$5,
      territory_level=territory_level+1, population=population+350 WHERE user_id=$1
      RETURNING territory_level AS "territoryLevel", population, food, wood, stone, gold`,
      [req.user.id, cost.food, cost.wood, cost.stone, cost.gold])
    await client.query('COMMIT')
    res.json({ empire: updated.rows[0], cost, message: 'Lãnh thổ đã được nâng cấp.' })
  } catch (error) { await client.query('ROLLBACK'); next(error) }
  finally { client.release() }
})

app.post('/api/game/quests/:id/claim', authLimiter, requireSession, async (req, res, next) => {
  const client = await pool.connect()
  try {
    await client.query('BEGIN')
    const q = await client.query('SELECT * FROM punna_quests WHERE id=$1 AND user_id=$2 AND quest_date=CURRENT_DATE FOR UPDATE', [req.params.id, req.user.id])
    if (!q.rowCount) { await client.query('ROLLBACK'); return res.status(404).json({ message: 'Không tìm thấy nhiệm vụ hôm nay.' }) }
    const quest = q.rows[0]
    if (quest.claimed) { await client.query('ROLLBACK'); return res.status(409).json({ message: 'Phần thưởng nhiệm vụ đã được nhận.' }) }
    if (quest.quest_key === 'build_legacy') {
      const level = await client.query('SELECT territory_level FROM punna_empires WHERE user_id=$1', [req.user.id])
      if (!level.rowCount || Number(level.rows[0].territory_level) < 2) { await client.query('ROLLBACK'); return res.status(400).json({ message: 'Hãy nâng cấp lãnh thổ lên cấp 2 trước.' }) }
    }
    if (quest.quest_key === 'join_alliance') {
      const member = await client.query('SELECT 1 FROM punna_alliance_members WHERE user_id=$1', [req.user.id])
      if (!member.rowCount) { await client.query('ROLLBACK'); return res.status(400).json({ message: 'Hãy gia nhập hoặc thành lập liên minh trước.' }) }
    }
    await client.query(`UPDATE punna_empires SET food=food+$2, wood=wood+$3, stone=stone+$4, gold=gold+$5 WHERE user_id=$1`,
      [req.user.id, quest.reward_food, quest.reward_wood, quest.reward_stone, quest.reward_gold])
    await client.query('UPDATE punna_quests SET claimed=TRUE WHERE id=$1', [quest.id])
    await client.query('COMMIT')
    res.json({ message: 'Đã nhận phần thưởng nhiệm vụ.' })
  } catch (error) { await client.query('ROLLBACK'); next(error) }
  finally { client.release() }
})

app.post('/api/game/alliance/create', authLimiter, requireSession, async (req, res, next) => {
  const name = String(req.body?.name || '').trim().replace(/\s+/g, ' ')
  const tag = String(req.body?.tag || '').trim().toUpperCase()
  if (name.length < 3 || name.length > 32 || !/^[A-Z0-9]{2,5}$/.test(tag)) return res.status(400).json({ message: 'Tên liên minh cần 3–32 ký tự; thẻ liên minh gồm 2–5 chữ hoặc số.' })
  const client = await pool.connect()
  try {
    await client.query('BEGIN')
    const empire = await client.query('SELECT id FROM punna_empires WHERE user_id=$1', [req.user.id])
    if (!empire.rowCount) { await client.query('ROLLBACK'); return res.status(400).json({ message: 'Hãy thành lập đế quốc trước.' }) }
    const existing = await client.query('SELECT 1 FROM punna_alliance_members WHERE user_id=$1', [req.user.id])
    if (existing.rowCount) { await client.query('ROLLBACK'); return res.status(409).json({ message: 'Anh đã thuộc một liên minh.' }) }
    const code = randomBytes(4).toString('hex').toUpperCase()
    const a = await client.query(`INSERT INTO punna_alliances(name,tag,join_code,leader_user_id) VALUES($1,$2,$3,$4) RETURNING id,name,tag,join_code AS "joinCode"`, [name,tag,code,req.user.id])
    await client.query(`INSERT INTO punna_alliance_members(alliance_id,user_id,role) VALUES($1,$2,'leader')`, [a.rows[0].id,req.user.id])
    await client.query('COMMIT')
    res.status(201).json({ alliance: { ...a.rows[0], role:'leader', members:1 }, message:'Liên minh đã được thành lập.' })
  } catch (error) { await client.query('ROLLBACK'); if (error.code==='23505') return res.status(409).json({message:'Tên hoặc thẻ liên minh đã được sử dụng.'}); next(error) }
  finally { client.release() }
})

app.post('/api/game/alliance/join', authLimiter, requireSession, async (req, res, next) => {
  const code = String(req.body?.joinCode || '').trim().toUpperCase()
  const client = await pool.connect()
  try {
    await client.query('BEGIN')
    const e = await client.query('SELECT id FROM punna_empires WHERE user_id=$1', [req.user.id])
    if (!e.rowCount) { await client.query('ROLLBACK'); return res.status(400).json({message:'Hãy thành lập đế quốc trước.'}) }
    const existing = await client.query('SELECT 1 FROM punna_alliance_members WHERE user_id=$1', [req.user.id])
    if (existing.rowCount) { await client.query('ROLLBACK'); return res.status(409).json({message:'Anh đã thuộc một liên minh.'}) }
    const a = await client.query('SELECT id,name,tag,join_code AS "joinCode" FROM punna_alliances WHERE join_code=$1', [code])
    if (!a.rowCount) { await client.query('ROLLBACK'); return res.status(404).json({message:'Mã gia nhập không hợp lệ.'}) }
    await client.query(`INSERT INTO punna_alliance_members(alliance_id,user_id,role) VALUES($1,$2,'member')`, [a.rows[0].id,req.user.id])
    await client.query('COMMIT')
    res.json({alliance:{...a.rows[0],role:'member'},message:`Đã gia nhập ${a.rows[0].name}.`})
  } catch (error) { await client.query('ROLLBACK'); next(error) }
  finally { client.release() }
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
