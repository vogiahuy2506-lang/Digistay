import { NextRequest, NextResponse } from 'next/server'
import { prisma } from '@/lib/db'
import { auth } from '@/lib/auth'
import { lockedResponseForProperty } from '@/lib/billing/guard'
import { can, checkPropertyAccess } from '@/lib/auth/access'
import { syncCustomerProfileFromBooking } from '@/lib/customers/sync-customer'
import {
  canViewGuestIdentity,
  decryptIdentityValue,
  encryptIdentityValue,
} from '@/lib/security/guest-identity-crypto'

export async function GET(
  _request: NextRequest,
  props: { params: Promise<{ id: string }> }
) {
  const params = await props.params
  try {
    const session = await auth()
    if (!session?.user?.id) {
      return NextResponse.json({ success: false, error: 'Vui lòng đăng nhập' }, { status: 401 })
    }

    const booking = await prisma.booking.findUnique({
      where: { id: params.id },
      select: {
        id: true,
        propertyId: true,
        property: { select: { workspaceId: true } },
        bookingCode: true,
        guestName: true,
        guestPhone: true,
        guestIdType: true,
        guestIdNumber: true,
        guestIdDocumentUrl: true,
        guestNationality: true,
        guestBirthDate: true,
        guestGender: true,
        guestAddress: true,
        stayGuests: true,
        status: true,
      },
    })

    if (!booking) {
      return NextResponse.json({ success: false, error: 'Không tìm thấy đơn đặt phòng' }, { status: 404 })
    }

    const access = await checkPropertyAccess(session.user.id, booking.propertyId, 'bookings_view', 'Không tìm thấy đơn đặt phòng')
    if (!access.ok) return access.response

    if (!canViewGuestIdentity(access.access.role, access.access.isOwner)) {
      return NextResponse.json(
        { success: false, error: 'Chỉ chủ cơ sở hoặc quản lý mới được xem số và ảnh CCCD/Hộ chiếu' },
        { status: 403 }
      )
    }

    await prisma.activityLog.create({
      data: {
        userId: session.user.id,
        workspaceId: booking.property.workspaceId,
        propertyId: booking.propertyId,
        action: 'VIEW_GUEST_IDENTITY',
        entityType: 'BOOKING',
        entityId: booking.id,
      },
    })

    const rawViewLogs = await prisma.activityLog.findMany({
      where: {
        propertyId: booking.propertyId,
        entityType: 'BOOKING',
        entityId: booking.id,
        action: 'VIEW_GUEST_IDENTITY',
      },
      orderBy: { createdAt: 'desc' },
      take: 10,
      select: {
        id: true,
        createdAt: true,
        userId: true,
      },
    })

    const viewerIds = Array.from(
      new Set(rawViewLogs.map((l) => l.userId).filter((id): id is string => Boolean(id)))
    )
    const viewers =
      viewerIds.length > 0
        ? await prisma.user.findMany({
            where: { id: { in: viewerIds } },
            select: { id: true, name: true, email: true },
          })
        : []
    const viewerMap = new Map(viewers.map((u) => [u.id, u]))
    const viewLogs = rawViewLogs.map((l) => ({
      id: l.id,
      createdAt: l.createdAt,
      user: l.userId ? (viewerMap.get(l.userId) ?? null) : null,
    }))

    return NextResponse.json({
      success: true,
      data: {
        ...booking,
        guestIdNumber: decryptIdentityValue(booking.guestIdNumber, `bookings:${booking.id}:guestIdNumber`),
        guestIdDocumentUrl: decryptIdentityValue(booking.guestIdDocumentUrl, `bookings:${booking.id}:guestIdDocumentUrl`),
        viewLogs,
      },
    })
  } catch (error) {
    console.error('Get guest identity error:', error)
    return NextResponse.json({ success: false, error: 'Lỗi tải thông tin giấy tờ' }, { status: 500 })
  }
}

export async function PATCH(
  request: NextRequest,
  props: { params: Promise<{ id: string }> }
) {
  const params = await props.params
  try {
    const session = await auth()
    const { id } = params

    if (!session?.user?.id) {
      return NextResponse.json({ success: false, error: 'Vui lòng đăng nhập' }, { status: 401 })
    }

    const booking = await prisma.booking.findUnique({ where: { id } })
    if (!booking) {
      return NextResponse.json({ success: false, error: 'Không tìm thấy đơn đặt phòng' }, { status: 404 })
    }

    const access = await checkPropertyAccess(session.user.id, booking.propertyId, null, 'Không tìm thấy đơn đặt phòng')
    if (!access.ok) return access.response
    if (!can(access.access, 'bookings_edit', booking.propertyId)) {
      return NextResponse.json({ success: false, error: 'Không có quyền cập nhật thông tin khách' }, { status: 403 })
    }

    const locked = await lockedResponseForProperty(booking.propertyId)
    if (locked) return locked

    if (!['PENDING', 'CONFIRMED', 'CHECKED_IN'].includes(booking.status)) {
      return NextResponse.json(
        { success: false, error: 'Chỉ có thể cập nhật giấy tờ cho đơn đang chờ, đã xác nhận hoặc đang lưu trú' },
        { status: 400 }
      )
    }

    const body = await request.json().catch(() => ({}))
    const {
      guestIdType,
      guestIdNumber,
      guestIdDocumentUrl,
      guestNationality,
      guestBirthDate,
      guestGender,
      guestAddress,
      stayGuests,
    } = body || {}

    const parsedBirthDate = guestBirthDate ? new Date(guestBirthDate) : null
    const validBirthDate =
      guestBirthDate === null || guestBirthDate === ''
        ? null
        : parsedBirthDate && !isNaN(parsedBirthDate.getTime())
          ? parsedBirthDate
          : undefined

    const updated = await prisma.booking.update({
      where: { id },
      data: {
        ...(guestIdType !== undefined ? { guestIdType: guestIdType || 'CCCD' } : {}),
        ...(guestIdNumber !== undefined
          ? { guestIdNumber: encryptIdentityValue(guestIdNumber, `bookings:${id}:guestIdNumber`) }
          : {}),
        ...(guestIdDocumentUrl !== undefined
          ? { guestIdDocumentUrl: encryptIdentityValue(guestIdDocumentUrl, `bookings:${id}:guestIdDocumentUrl`) }
          : {}),
        ...(guestNationality !== undefined ? { guestNationality: guestNationality?.trim() || 'Việt Nam' } : {}),
        ...(validBirthDate !== undefined ? { guestBirthDate: validBirthDate } : {}),
        ...(guestGender !== undefined ? { guestGender: guestGender || null } : {}),
        ...(guestAddress !== undefined ? { guestAddress: guestAddress?.trim() || null } : {}),
        ...(stayGuests !== undefined ? { stayGuests } : {}),
      },
      select: {
        id: true,
        bookingCode: true,
        guestIdType: true,
        guestIdNumber: true,
        guestNationality: true,
        guestBirthDate: true,
        guestGender: true,
        guestAddress: true,
        stayGuests: true,
      },
    })

    try {
      await syncCustomerProfileFromBooking(prisma, id)
    } catch (profileErr) {
      console.warn('Sync customer profile on guest-identity update warning:', profileErr)
    }

    return NextResponse.json({ success: true, data: updated })
  } catch (error) {
    console.error('Update guest identity error:', error)
    return NextResponse.json({ success: false, error: 'Lỗi cập nhật thông tin giấy tờ khách' }, { status: 500 })
  }
}
