import { describe, it, expect, beforeEach, afterEach } from 'vitest'
import {
  canViewGuestIdentity,
  decryptIdentityValue,
  encryptIdentityValue,
} from './guest-identity-crypto'

describe('guest-identity-crypto', () => {
  const origKeys = process.env.DATA_ENCRYPTION_KEYS

  beforeEach(() => {
    process.env.DATA_ENCRYPTION_KEYS = 'k1:AAECAwQFBgcICQoLDA0ODxAREhMUFRYXGBkaGxwdHh8='
  })

  afterEach(() => {
    if (origKeys === undefined) delete process.env.DATA_ENCRYPTION_KEYS
    else process.env.DATA_ENCRYPTION_KEYS = origKeys
  })

  it('allows only owner, ADMIN, and MANAGER to view guest identity documents', () => {
    expect(canViewGuestIdentity('ADMIN', true)).toBe(true)
    expect(canViewGuestIdentity('ADMIN', false)).toBe(true)
    expect(canViewGuestIdentity('MANAGER', false)).toBe(true)
    expect(canViewGuestIdentity('RECEPTIONIST', false)).toBe(false)
    expect(canViewGuestIdentity('USER', false)).toBe(false)
  })

  it('encrypts and decrypts CCCD/passport values bound to booking context', () => {
    const ctx = 'bookings:bk_1:guestIdNumber'
    const sealed = encryptIdentityValue('079099001234', ctx)
    expect(sealed).toBeTruthy()
    expect(sealed!.startsWith('v1.')).toBe(true)
    expect(sealed).not.toContain('079099001234')

    expect(decryptIdentityValue(sealed, ctx)).toBe('079099001234')
    // Wrong booking context fails to decrypt
    expect(decryptIdentityValue(sealed, 'bookings:bk_2:guestIdNumber')).toBeNull()
  })
})
