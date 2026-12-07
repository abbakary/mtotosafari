import crypto from 'node:crypto'

export interface ParentSessionPayload {
  sub: string
  role: 'parent'
  schoolId: string
  iat: number
  exp: number
}

const globalForAuth = globalThis as unknown as { __goDropSessionSecret?: Buffer }

function getSessionSecret(): Buffer {
  const configured = process.env.AUTH_SESSION_SECRET?.trim()
  if (configured && configured.length >= 16) {
    return crypto.createHash('sha256').update(configured).digest()
  }
  if (!globalForAuth.__goDropSessionSecret) {
    globalForAuth.__goDropSessionSecret = crypto.randomBytes(32)
  }
  return globalForAuth.__goDropSessionSecret
}

export function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString('hex')
  const derived = crypto.scryptSync(password, salt, 64).toString('hex')
  return `scrypt:${salt}:${derived}`
}

export function verifyPassword(password: string, storedHash: string): boolean {
  const parts = storedHash.split(':')
  if (parts.length !== 3 || parts[0] !== 'scrypt') return false
  const [, salt, hexDigest] = parts
  if (!salt || !hexDigest) return false
  const candidate = crypto.scryptSync(password, salt, 64)
  const expected = Buffer.from(hexDigest, 'hex')
  if (candidate.length !== expected.length) return false
  return crypto.timingSafeEqual(candidate, expected)
}

export function generateTempPasscode(): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'
  const bytes = crypto.randomBytes(8)
  let out = ''
  for (let i = 0; i < 8; i++) {
    out += chars[bytes[i] % chars.length]
  }
  return `GD-${out.slice(0, 4)}-${out.slice(4)}`
}

export function signParentToken(parentId: string, schoolId: string, ttlSeconds = 60 * 60 * 12): string {
  const now = Math.floor(Date.now() / 1000)
  const payload: ParentSessionPayload = {
    sub: parentId,
    role: 'parent',
    schoolId,
    iat: now,
    exp: now + ttlSeconds,
  }
  const encoded = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url')
  const sig = crypto
    .createHmac('sha256', getSessionSecret())
    .update(encoded)
    .digest('base64url')
  return `${encoded}.${sig}`
}

export function verifyParentToken(token: string | null | undefined): ParentSessionPayload | null {
  if (!token || typeof token !== 'string') return null
  const parts = token.split('.')
  if (parts.length !== 2) return null
  const [encoded, sig] = parts
  if (!encoded || !sig) return null

  const expectedSig = crypto
    .createHmac('sha256', getSessionSecret())
    .update(encoded)
    .digest('base64url')

  const sigBuf = Buffer.from(sig)
  const expBuf = Buffer.from(expectedSig)
  if (sigBuf.length !== expBuf.length || !crypto.timingSafeEqual(sigBuf, expBuf)) {
    return null
  }

  try {
    const parsed = JSON.parse(Buffer.from(encoded, 'base64url').toString('utf8')) as ParentSessionPayload
    if (
      !parsed ||
      parsed.role !== 'parent' ||
      typeof parsed.sub !== 'string' ||
      typeof parsed.exp !== 'number'
    ) {
      return null
    }
    if (parsed.exp < Math.floor(Date.now() / 1000)) {
      return null
    }
    return parsed
  } catch {
    return null
  }
}

export function extractBearerToken(authHeader: string | null): string | null {
  if (!authHeader) return null
  const match = /^Bearer\s+(.+)$/i.exec(authHeader.trim())
  return match ? match[1].trim() : null
}
