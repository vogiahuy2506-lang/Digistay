import { NextResponse } from 'next/server'
import { auth } from '@/lib/auth'
import { prisma } from '@/lib/db'

export const dynamic = 'force-dynamic'

export async function GET() {
  const session = await auth()
  if (!session?.user?.id) {
    return NextResponse.json({ success: true, data: null })
  }

  const row = await prisma.platformSetting.findUnique({
    where: { key: 'announcement' },
    select: { value: true, updatedAt: true },
  })

  const val = (row?.value ?? null) as Record<string, unknown> | null
  if (!val || !val.enabled || typeof val.message !== 'string' || !val.message.trim()) {
    return NextResponse.json({ success: true, data: null })
  }

  return NextResponse.json({
    success: true,
    data: {
      title: typeof val.title === 'string' ? val.title : '',
      message: val.message,
      tone: val.tone === 'warn' || val.tone === 'danger' ? val.tone : 'info',
      linkLabel: typeof val.linkLabel === 'string' ? val.linkLabel : '',
      linkHref: typeof val.linkHref === 'string' ? val.linkHref : '',
      updatedAt: row?.updatedAt?.toISOString() ?? null,
    },
  })
}
