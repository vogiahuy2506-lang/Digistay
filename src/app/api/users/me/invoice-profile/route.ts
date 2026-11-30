import { NextResponse } from 'next/server'
import { Prisma } from '@prisma/client'
import { auth } from '@/lib/auth'
import { prisma } from '@/lib/db'
import { isPlatformEinvoiceReady, lastBuyer } from '@/lib/billing/einvoice'

/**
 * GET /api/users/me/invoice-profile
 * Returns the latest saved VAT invoice buyer profile across the user's owned workspaces.
 */
export async function GET() {
  try {
    const session = await auth()
    if (!session?.user?.id) {
      return NextResponse.json({ success: false, error: 'Vui lòng đăng nhập' }, { status: 401 })
    }

    const einvoiceReady = await isPlatformEinvoiceReady()
    const owned = await prisma.workspace.findMany({
      where: { ownerId: session.user.id },
      select: { id: true },
      orderBy: { createdAt: 'asc' },
    })

    if (!einvoiceReady || owned.length === 0) {
      return NextResponse.json({ success: true, data: null })
    }

    for (const ws of owned) {
      const buyer = await lastBuyer(ws.id)
      if (buyer) {
        return NextResponse.json({ success: true, data: buyer })
      }
    }

    return NextResponse.json({ success: true, data: null })
  } catch (error) {
    console.error('Get invoice profile error:', error)
    return NextResponse.json({ success: false, error: 'Không thể tải thông tin xuất hóa đơn' }, { status: 500 })
  }
}

/**
 * DELETE /api/users/me/invoice-profile
 * Clears saved buyer metadata on past subscription payments owned by this user
 * so future checkouts don't pre-fill old VAT details.
 */
export async function DELETE() {
  try {
    const session = await auth()
    if (!session?.user?.id) {
      return NextResponse.json({ success: false, error: 'Vui lòng đăng nhập' }, { status: 401 })
    }

    const owned = await prisma.workspace.findMany({
      where: { ownerId: session.user.id },
      select: { id: true },
    })
    const ids = owned.map((w) => w.id)
    if (ids.length > 0) {
      await prisma.subscriptionPayment.updateMany({
        where: { workspaceId: { in: ids }, invoiceBuyer: { not: Prisma.DbNull } },
        data: { invoiceBuyer: Prisma.DbNull },
      })
    }

    return NextResponse.json({ success: true })
  } catch (error) {
    console.error('Delete invoice profile error:', error)
    return NextResponse.json({ success: false, error: 'Không thể xóa thông tin xuất hóa đơn' }, { status: 500 })
  }
}
