import { encryptSecret, decryptSecret, KEYS_ENV } from '@/lib/security/secret-box'
import { can, type Access } from '@/lib/auth/access'
import { prisma } from '@/lib/db'

const SEALED_PREFIX = 'v1.'

export function canViewGuestIdentity(access: Access, propertyId?: string | null): boolean {
  return can(access, 'property_edit', propertyId)
}

export function encryptIdentityValue(
  value: string | null | undefined,
  context: string
): string | null {
  const trimmed = value?.trim()
  if (!trimmed) return null
  if (trimmed.startsWith(SEALED_PREFIX)) return trimmed
  if (!process.env[KEYS_ENV]?.trim()) return trimmed
  return encryptSecret(trimmed, context)
}

export function decryptIdentityValue(
  stored: string | null | undefined,
  context: string
): string | null {
  if (!stored) return null
  if (!stored.startsWith(SEALED_PREFIX)) return stored
  try {
    return decryptSecret(stored, context)
  } catch {
    return null
  }
}

/**
 * Deletes stored guest ID document photos for bookings that checked out
 * longer ago than the property's configured retention days.
 */
export async function purgeExpiredGuestIdDocuments(now = new Date()): Promise<number> {
  const properties = await prisma.property.findMany({
    where: { idDocumentRetentionDays: { gt: 0 } },
    select: { id: true, idDocumentRetentionDays: true },
  })

  let totalCleared = 0
  for (const prop of properties) {
    const cutoff = new Date(now.getTime() - prop.idDocumentRetentionDays * 86_400_000)
    const result = await prisma.booking.updateMany({
      where: {
        propertyId: prop.id,
        status: 'CHECKED_OUT',
        guestIdDocumentUrl: { not: null },
        checkOutDate: { lt: cutoff },
      },
      data: { guestIdDocumentUrl: null },
    })
    totalCleared += result.count
  }
  return totalCleared
}
