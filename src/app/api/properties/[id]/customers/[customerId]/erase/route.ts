import { NextRequest, NextResponse } from 'next/server'
import { prisma } from '@/lib/db'
import { auth } from '@/lib/auth'
import { checkPropertyAccess } from '@/lib/auth/access'
import { canViewGuestIdentity } from '@/lib/security/guest-identity-crypto'

/**
 * DELETE /api/properties/[id]/customers/[customerId]/erase
 * Erases personal data of a single guest (CCCD/passport, phone, email, address)
 * across their Customer profile and linked bookings while preserving accounting totals.
 */
export async function DELETE(
  _request: NextRequest,
  props: { params: Promise<{ id: string; customerId: string }> }
) {
  const { id: propertyId, customerId } = await props.params
  try {
    const session = await auth()
    if (!session?.user?.id) {
      return NextResponse.json({ success: false, error: 'Vui lòng đăng nhập' }, { status: 401 })
    }

    const access = await checkPropertyAccess(
      session.user.id,
      propertyId,
      null,
      'Không tìm thấy cơ sở'
    )
    if (!access.ok) return access.response

    if (!canViewGuestIdentity(access.access.role, access.access.isOwner)) {
      return NextResponse.json(
        { success: false, error: 'Chỉ chủ cơ sở hoặc quản lý mới được xóa dữ liệu cá nhân khách' },
        { status: 403 }
      )
    }

    const customer = await prisma.customerProfile.findFirst({
      where: { id: customerId, propertyId },
      select: {
        id: true,
        phone: true,
        email: true,
        property: { select: { workspaceId: true } },
      },
    })
    if (!customer) {
      return NextResponse.json({ success: false, error: 'Không tìm thấy khách hàng' }, { status: 404 })
    }

    const bookingMatchers = [
      ...(customer.phone ? [{ guestPhone: customer.phone }] : []),
      ...(customer.email ? [{ guestEmail: customer.email }] : []),
    ]

    await prisma.$transaction(async (tx) => {
      if (bookingMatchers.length > 0) {
        await tx.booking.updateMany({
          where: {
            propertyId,
            OR: bookingMatchers,
          },
          data: {
            guestName: 'Khách đã xóa dữ liệu',
            guestPhone: 'Đã xóa',
            guestEmail: `erased-${customer.id}@deleted.local`,
            guestIdNumber: null,
            guestIdDocumentUrl: null,
            guestBirthDate: null,
            guestAddress: null,
            guestNote: null,
            stayGuests: undefined,
          },
        })
      }

      await tx.customerProfile.update({
        where: { id: customer.id },
        data: {
          name: 'Khách đã xóa dữ liệu',
          phone: `erased-${customer.id}`,
          email: `erased-${customer.id}@deleted.local`,
          idNumber: null,
          birthDate: null,
          gender: null,
          notes: null,
        },
      })

      await tx.activityLog.create({
        data: {
          userId: session.user.id,
          workspaceId: customer.property.workspaceId,
          propertyId,
          action: 'ERASE_CUSTOMER_DATA',
          entityType: 'CUSTOMER',
          entityId: customer.id,
        },
      })
    })

    return NextResponse.json({
      success: true,
      message: 'Đã xóa dữ liệu cá nhân của khách theo yêu cầu',
    })
  } catch (error) {
    console.error('[Erase Customer Data Error]:', error)
    return NextResponse.json(
      { success: false, error: 'Không thể xóa dữ liệu khách hàng lúc này' },
      { status: 500 }
    )
  }
}
