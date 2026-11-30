import { describe, it, expect, beforeEach, afterEach } from 'vitest'
import type { Access } from '@/lib/auth/access'
import { ROLE_PRESETS, PERMISSIONS } from '@/lib/auth/permissions'
import {
  canViewGuestIdentity,
  decryptIdentityValue,
  encryptIdentityValue,
} from './guest-identity-crypto'

function makeAccess(
  role: Access['role'],
  isOwner = false,
  propertyIds: string[] | null = null
): Access {
  return {
    workspaceId: 'ws_1',
    userId: 'user_1',
    isOwner,
    role,
    customPermissions: false,
    permissions: new Set(isOwner ? PERMISSIONS : ROLE_PRESETS[role]),
    propertyIds,
  }
}

describe('guest-identity-crypto', () => {
  const origKeys = process.env.DATA_ENCRYPTION_KEYS

  beforeEach(() => {
    process.env.DATA_ENCRYPTION_KEYS = 'k1:AAECAwQFBgcICQoLDA0ODxAREhMUFRYXGBkaGxwdHh8='
  })

  afterEach(() => {
    if (origKeys === undefined) delete process.env.DATA_ENCRYPTION_KEYS
    else process.env.DATA_ENCRYPTION_KEYS = origKeys
  })

  it('allows only members with property_edit permission to view guest identity documents', () => {
    expect(canViewGuestIdentity(makeAccess('ADMIN', true), 'prop_1')).toBe(true)
    expect(canViewGuestIdentity(makeAccess('ADMIN', false), 'prop_1')).toBe(true)
    expect(canViewGuestIdentity(makeAccess('MANAGER', false), 'prop_1')).toBe(true)
    expect(canViewGuestIdentity(makeAccess('MANAGER', false, ['prop_2']), 'prop_1')).toBe(false)
    expect(canViewGuestIdentity(makeAccess('RECEPTIONIST', false), 'prop_1')).toBe(false)
    expect(canViewGuestIdentity(makeAccess('USER', false), 'prop_1')).toBe(false)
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
