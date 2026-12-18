import { createHmac, randomBytes, scryptSync, timingSafeEqual } from 'node:crypto'

const TOKEN_TTL_SECONDS = 60 * 60 * 24 * 30

interface TokenPayload {
  sub: string
  iat: number
  exp: number
}

export interface PasswordDigest {
  salt: string
  hash: string
}

export function hashPassword(password: string): PasswordDigest {
  const salt = randomBytes(16)
  const derived = scryptSync(password, salt, 64)
  return {
    salt: salt.toString('base64'),
    hash: derived.toString('base64'),
  }
}

export function verifyPassword(password: string, digest: PasswordDigest): boolean {
  try {
    const salt = Buffer.from(digest.salt, 'base64')
    const expected = Buffer.from(digest.hash, 'base64')
    const actual = scryptSync(password, salt, expected.length)
    return actual.length === expected.length && timingSafeEqual(actual, expected)
  } catch {
    return false
  }
}

function base64Url(input: Buffer | string): string {
  return Buffer.from(input)
    .toString('base64')
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/g, '')
}

function fromBase64Url(input: string): Buffer {
  const normalized = input.replace(/-/g, '+').replace(/_/g, '/')
  return Buffer.from(normalized + '='.repeat((4 - (normalized.length % 4)) % 4), 'base64')
}

function signSegment(segment: string, secret: string): string {
  return base64Url(createHmac('sha256', secret).update(segment).digest())
}

export function createToken(userId: string, secret: string): string {
  const now = Math.floor(Date.now() / 1000)
  const payload: TokenPayload = { sub: userId, iat: now, exp: now + TOKEN_TTL_SECONDS }
  const encoded = base64Url(JSON.stringify(payload))
  return `${encoded}.${signSegment(encoded, secret)}`
}

export function verifyToken(token: string, secret: string): string | null {
  const [encoded, signature] = token.split('.')
  if (!encoded || !signature) return null
  const expected = signSegment(encoded, secret)
  const actualBuffer = Buffer.from(signature)
  const expectedBuffer = Buffer.from(expected)
  if (
    actualBuffer.length !== expectedBuffer.length ||
    !timingSafeEqual(actualBuffer, expectedBuffer)
  ) {
    return null
  }
  try {
    const payload = JSON.parse(fromBase64Url(encoded).toString('utf8')) as TokenPayload
    if (!payload.sub || typeof payload.exp !== 'number') return null
    if (payload.exp <= Math.floor(Date.now() / 1000)) return null
    return payload.sub
  } catch {
    return null
  }
}
