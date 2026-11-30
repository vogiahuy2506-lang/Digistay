import { NextRequest, NextResponse } from 'next/server'
import { getServerSession } from 'next-auth'
import { authOptions } from '@/lib/auth'
import { prisma } from '@/lib/db'
import { z } from 'zod'
import { BedType } from '@prisma/client'
import { invalidatePublicSite } from '@/lib/public-site/site'
import { mergeTranslations, translationsInput } from '@/lib/i18n/translations-input'
import { lockedResponseForProperty, planResponseForProperty } from '@/lib/billing/guard'
import { reconcileOverageSoon } from '@/lib/billing/overage'
import { roomTypeDelta } from '@/lib/billing/limits'
import { hardCapacityProblem } from '@/lib/bookings/capacity'
import { checkPropertyAccess } from '@/lib/auth/access'

const updateRoomTypeSchema = z.object({
  name: z.string().min(1).optional(),
  description: z.string().optional(),
  area: z.number().nullable().optional(),
  bedType: z.string().optional(),
  maxAdults: z.number().int().min(1).max(10).optional(),
  maxChildren: z.number().int().min(0).max(10).optional(),
  totalRooms: z.number().int().min(1).optional(),
  availableRooms: z.number().int().min(0).optional(),
  baseOccupancy: z.number().int().min(1).max(10).optional(),
  maxOccupancy: z.number().int().min(1).max(20).optional(),
  isActive: z.boolean().optional(),
  weekdayPrice: z.number().optional(),
  weekendPrice: z.number().optional(),
  seasonalRates: z
    .array(
      z.object({
        id: z.string().min(1),
        name: z.string().trim().min(1).max(80),
        startDate: z.string().regex(/^(?:\d{4}-)?\d{2}-\d{2}$/),
        endDate: z.string().regex(/^(?:\d{4}-)?\d{2}-\d{2}$/),
        price: z.number().min(0),
      })
    )
    .max(20)
    .optional(),
  breakfastSurcharge: z.number().min(0).optional(),
  longStayDiscountPercent: z.number().min(0).max(90).optional(),
  longStayMinNights: z.number().int().min(2).max(30).optional(),
  amenityIds: z.array(z.string()).optional(),
  translations: translationsInput(['name', 'description']),
})

interface RouteParams {
  params: Promise<{ id: string }>
}

// GET /api/room-types/[id] - Get single room type
/** The property's price list a room type's prices hang off (created when missing). */
async function defaultPricingConfigId(propertyId: string) {
  const existing = await prisma.pricingConfig.findFirst({ where: { propertyId }, orderBy: { createdAt: 'asc' }, select: { id: true } })
  if (existing) return existing.id
  const created = await prisma.pricingConfig.create({ data: { propertyId, name: 'Standard', weekdayPrice: 0, weekendPrice: 0 } })
  return created.id
}

export async function GET(request: NextRequest, props: RouteParams) {
  const params = await props.params
  try {
    const session = await getServerSession(authOptions)
    if (!session?.user?.id) {
      return NextResponse.json({ success: false, error: 'Unauthorized' }, { status: 401 })
    }

    const roomType = await prisma.roomType.findUnique({
      where: { id: params.id },
      include: {
        images: true,
        amenities: { include: { amenity: true } },
        pricing: {
          include: { pricing: true },
          orderBy: { createdAt: 'desc' },
          take: 1,
        },
      },
    })

    if (!roomType) {
      return NextResponse.json({ success: false, error: 'Không tìm thấy hạng phòng' }, { status: 404 })
    }

    // Anyone who reaches its property
    const access = await checkPropertyAccess(session.user.id, roomType.propertyId, null)
    if (!access.ok) {
      return NextResponse.json({ success: false, error: 'Không có quyền truy cập' }, { status: 403 })
    }

    return NextResponse.json({ success: true, data: roomType })
  } catch (error) {
    console.error('Get room type error:', error)
    return NextResponse.json({ success: false, error: 'Lỗi khi lấy thông tin hạng phòng' }, { status: 500 })
  }
}

// PUT /api/room-types/[id] - Update room type
export async function PUT(request: NextRequest, props: RouteParams) {
  const params = await props.params
  try {
    const session = await getServerSession(authOptions)
    if (!session?.user?.id) {
      return NextResponse.json({ success: false, error: 'Unauthorized' }, { status: 401 })
    }

    const roomType = await prisma.roomType.findUnique({
      where: { id: params.id },
      include: {
        pricing: { orderBy: { createdAt: 'desc' }, take: 1 },
        property: { select: { workspaceId: true } },
      },
    })

    if (!roomType) {
      return NextResponse.json({ success: false, error: 'Không tìm thấy hạng phòng' }, { status: 404 })
    }

    const access = await checkPropertyAccess(session.user.id, roomType.propertyId, 'room_types_manage')
    if (!access.ok) {
      return NextResponse.json({ success: false, error: 'Không có quyền chỉnh sửa' }, { status: 403 })
    }

    const body = await request.json()
    const validation = updateRoomTypeSchema.safeParse(body)
    if (!validation.success) {
      return NextResponse.json({
        success: false,
        error: validation.error.errors[0].message,
      }, { status: 400 })
    }

    const data = validation.data

    // A capacity change must leave the type consistent (src/lib/bookings/capacity.ts).
    const capacityFields = ['baseOccupancy', 'maxOccupancy', 'maxAdults', 'maxChildren'] as const
    if (capacityFields.some((field) => data[field] !== undefined)) {
      const capacity = {
        baseOccupancy: data.baseOccupancy ?? roomType.baseOccupancy,
        maxOccupancy: data.maxOccupancy ?? roomType.maxOccupancy,
        maxAdults: data.maxAdults ?? roomType.maxAdults,
        maxChildren: data.maxChildren ?? roomType.maxChildren,
      }
      if (hardCapacityProblem(capacity)) {
        return NextResponse.json(
          { success: false, error: 'Sức chứa không hợp lệ: kiểm tra lại số khách và số người lớn, trẻ em tối đa' },
          { status: 400 }
        )
      }
    }

    // Listed rooms decide the count (src/lib/bookings/rooms.ts): add or stop rooms instead.
    if (data.totalRooms !== undefined && data.totalRooms !== roomType.totalRooms && (await prisma.room.count({ where: { roomTypeId: roomType.id } })) > 0) {
      return NextResponse.json(
        { success: false, error: 'Số phòng của hạng này tính theo danh sách phòng: thêm hoặc ngừng phòng trong tab Danh sách phòng' },
        { status: 400 }
      )
    }

    // More rooms (a bigger count, or the type switched back on) count against the plan.
    const delta = roomTypeDelta(roomType, data)
    const overPlan = await planResponseForProperty(roomType.propertyId, 'rooms', delta)
    if (overPlan) return overPlan

    // Cast bedType to BedType enum
    const bedTypeValue = data.bedType as BedType | undefined

    // Update room type
    const updated = await prisma.roomType.update({
      where: { id: params.id },
      data: {
        ...(data.name && { name: data.name }),
        ...(data.description !== undefined && { description: data.description }),
        ...(data.translations && { translations: mergeTranslations(roomType.translations, data.translations) }),
        ...(data.area !== undefined && { area: data.area }),
        ...(bedTypeValue && { bedType: bedTypeValue }),
        ...(data.maxAdults !== undefined && { maxAdults: data.maxAdults }),
        ...(data.maxChildren !== undefined && { maxChildren: data.maxChildren }),
        ...(data.totalRooms !== undefined && { totalRooms: data.totalRooms }),
        ...(data.availableRooms !== undefined && { availableRooms: data.availableRooms }),
        ...(data.baseOccupancy !== undefined && { baseOccupancy: data.baseOccupancy }),
        ...(data.maxOccupancy !== undefined && { maxOccupancy: data.maxOccupancy }),
        ...(data.isActive !== undefined && { isActive: data.isActive }),
        // Update the price (the newest row, the one bookings charge); a room
        // type created without a price gets one (this used to fail with 500).
        ...((data.weekdayPrice !== undefined ||
          data.weekendPrice !== undefined ||
          data.seasonalRates !== undefined ||
          data.breakfastSurcharge !== undefined ||
          data.longStayDiscountPercent !== undefined ||
          data.longStayMinNights !== undefined) && {
          pricing: roomType.pricing[0]
            ? {
                update: {
                  where: { id: roomType.pricing[0].id },
                  data: {
                    ...(data.weekdayPrice !== undefined && { weekdayPrice: data.weekdayPrice }),
                    ...(data.weekendPrice !== undefined && { weekendPrice: data.weekendPrice }),
                    ...(data.seasonalRates !== undefined && { seasonalRates: data.seasonalRates }),
                    ...(data.breakfastSurcharge !== undefined && { breakfastSurcharge: data.breakfastSurcharge }),
                    ...(data.longStayDiscountPercent !== undefined && {
                      longStayDiscountPercent: data.longStayDiscountPercent,
                    }),
                    ...(data.longStayMinNights !== undefined && { longStayMinNights: data.longStayMinNights }),
                  },
                },
              }
            : {
                create: {
                  pricingId: await defaultPricingConfigId(roomType.propertyId),
                  weekdayPrice: data.weekdayPrice ?? 0,
                  weekendPrice: data.weekendPrice ?? data.weekdayPrice ?? 0,
                  ...(data.seasonalRates !== undefined && { seasonalRates: data.seasonalRates }),
                  ...(data.breakfastSurcharge !== undefined && { breakfastSurcharge: data.breakfastSurcharge }),
                  ...(data.longStayDiscountPercent !== undefined && {
                    longStayDiscountPercent: data.longStayDiscountPercent,
                  }),
                  ...(data.longStayMinNights !== undefined && { longStayMinNights: data.longStayMinNights }),
                },
              },
        }),
        // Update amenities if provided
        ...(data.amenityIds && {
          amenities: {
            deleteMany: {},
            create: data.amenityIds.map((id) => ({ amenityId: id })),
          },
        }),
      },
      include: {
        images: true,
        amenities: { include: { amenity: true } },
        pricing: true,
      },
    })

    // Log activity
    invalidatePublicSite(roomType.propertyId)
    // Fewer rooms (or a locked type turned off): something locked over the plan may fit again.
    if (delta < 0 || roomType.planLockedAt) reconcileOverageSoon(roomType.property.workspaceId)

    await prisma.activityLog.create({
      data: {
        userId: session.user.id,
        propertyId: roomType.propertyId,
        action: 'UPDATE',
        entityType: 'ROOM_TYPE',
        entityId: params.id,
        changes: data,
      },
    })

    return NextResponse.json({
      success: true,
      data: updated,
      message: 'Cập nhật hạng phòng thành công',
    })
  } catch (error) {
    console.error('Update room type error:', error)
    return NextResponse.json({ success: false, error: 'Lỗi khi cập nhật hạng phòng' }, { status: 500 })
  }
}

// DELETE /api/room-types/[id] - Delete room type
export async function DELETE(request: NextRequest, props: RouteParams) {
  const params = await props.params
  try {
    const session = await getServerSession(authOptions)
    if (!session?.user?.id) {
      return NextResponse.json({ success: false, error: 'Unauthorized' }, { status: 401 })
    }

    const roomType = await prisma.roomType.findUnique({
      where: { id: params.id },
      include: { property: { select: { workspaceId: true } } },
    })

    if (!roomType) {
      return NextResponse.json({ success: false, error: 'Không tìm thấy hạng phòng' }, { status: 404 })
    }

    const access = await checkPropertyAccess(session.user.id, roomType.propertyId, 'room_types_manage')
    if (!access.ok) {
      return NextResponse.json({ success: false, error: 'Không có quyền xóa' }, { status: 403 })
    }
    const locked = await lockedResponseForProperty(roomType.propertyId)
    if (locked) return locked

    // Delete room type (cascades to images, amenities, pricing via Prisma)
    await prisma.roomType.delete({
      where: { id: params.id },
    })
    invalidatePublicSite(roomType.propertyId)
    reconcileOverageSoon(roomType.property.workspaceId)

    // Log activity
    await prisma.activityLog.create({
      data: {
        userId: session.user.id,
        propertyId: roomType.propertyId,
        action: 'DELETE',
        entityType: 'ROOM_TYPE',
        entityId: params.id,
        metadata: { name: roomType.name },
      },
    })

    return NextResponse.json({
      success: true,
      message: 'Xóa hạng phòng thành công',
    })
  } catch (error) {
    console.error('Delete room type error:', error)
    return NextResponse.json({ success: false, error: 'Lỗi khi xóa hạng phòng' }, { status: 500 })
  }
}
