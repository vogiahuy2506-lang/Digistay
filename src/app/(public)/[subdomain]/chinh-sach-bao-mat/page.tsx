import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import { prisma } from '@/lib/db'
import { loadSiteFrame } from '@/lib/public-site/site-frame'
import { loadVisibleSite } from '@/lib/public-site/visibility'
import { canonicalSiteOrigin } from '@/lib/public-site/site-host'
import { hotelPageMetadata } from '@/lib/seo/page-metadata'
import { getLocale } from 'next-intl/server'
import { isLocale, type Locale } from '@/i18n/locales'
import { formatAddress } from '@/lib/vn-admin/address'
import { generatePropertyPrivacySections, PROPERTY_PRIVACY_POLICY_VERSION } from '@/lib/public-site/property-privacy'
import { SiteHeader } from '../_components/SiteHeader'
import { Container } from '../_components/site-ui'
import { SiteLink } from '../_components/site-base'

interface PageProps {
  params: Promise<{ subdomain: string }>
}

export const dynamic = 'force-dynamic'

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const { subdomain } = await params
  const visible = await loadVisibleSite(subdomain)
  if (!visible) return {}
  const frame = await loadSiteFrame(subdomain)
  if (!frame) return {}
  const rawLocale = await getLocale()
  const locale: Locale = isLocale(rawLocale) ? (rawLocale as Locale) : 'vi'

  return hotelPageMetadata({
    origin: canonicalSiteOrigin(subdomain, frame.websiteSettings),
    locale,
    path: '/chinh-sach-bao-mat',
    siteName: frame.name,
    title:
      locale === 'en'
        ? `Privacy Policy · ${frame.name}`
        : `Chính sách bảo mật · ${frame.name}`,
    description:
      locale === 'en'
        ? `Personal data protection policy of ${frame.name}`
        : `Chính sách bảo vệ dữ liệu cá nhân của ${frame.name}`,
    images: [frame.coverImage],
  })
}

export default async function PropertyPrivacyPage({ params }: PageProps) {
  const { subdomain } = await params
  const visible = await loadVisibleSite(subdomain)
  if (!visible) notFound()
  const frame = await loadSiteFrame(subdomain)
  if (!frame) notFound()

  const propertyLegal = await prisma.property.findUnique({
    where: { id: frame.id },
    select: {
      legalEntityType: true,
      businessName: true,
      taxCode: true,
      invoiceAddress: true,
      address: true,
      ward: true,
      district: true,
      city: true,
      phone: true,
      hotline: true,
      email: true,
    },
  })

  const rawLocale = await getLocale()
  const lang: 'vi' | 'en' = isLocale(rawLocale) && rawLocale === 'en' ? 'en' : 'vi'
  const address = propertyLegal ? formatAddress(propertyLegal) : formatAddress(frame)

  const sections = generatePropertyPrivacySections(
    {
      hotelName: frame.name,
      legalEntityType: propertyLegal?.legalEntityType,
      businessName: propertyLegal?.businessName,
      taxCode: propertyLegal?.taxCode,
      address: propertyLegal?.invoiceAddress || address,
      phone: propertyLegal?.hotline || propertyLegal?.phone,
      email: propertyLegal?.email,
    },
    lang
  )

  return (
    <div className="min-h-screen bg-bg text-fg">
      <SiteHeader property={frame} sections={[]} />

      <main className="py-12 sm:py-16">
        <Container>
          <div className="max-w-3xl mx-auto space-y-8">
            <div className="space-y-2 border-b border-line pb-6">
              <p className="text-xs uppercase tracking-wider text-muted">
                {frame.name} · Phiên bản {PROPERTY_PRIVACY_POLICY_VERSION}
              </p>
              <h1 className="font-site text-3xl sm:text-4xl text-fg">
                {lang === 'en' ? 'Privacy Policy' : 'Chính sách bảo mật dữ liệu cá nhân'}
              </h1>
              <p className="text-sm text-muted">
                {lang === 'en'
                  ? 'Issued in compliance with Personal Data Protection Law No. 91/2025/QH15 and Decree 356/2025/ND-CP.'
                  : 'Ban hành theo Luật Bảo vệ dữ liệu cá nhân số 91/2025/QH15 và Nghị định 356/2025/NĐ-CP.'}
              </p>
            </div>

            <div className="space-y-6">
              {sections.map((sec) => (
                <section key={sec.heading} className="space-y-2.5">
                  <h2 className="text-lg font-semibold text-fg">{sec.heading}</h2>
                  {sec.paragraphs.map((p, idx) => (
                    <p key={idx} className="text-sm leading-relaxed text-fg/85">
                      {p}
                    </p>
                  ))}
                </section>
              ))}
            </div>

            <div className="pt-6 border-t border-line flex items-center justify-between text-sm">
              <SiteLink path="/" className="text-acc hover:underline">
                ← {lang === 'en' ? 'Back to homepage' : 'Về trang chủ khách sạn'}
              </SiteLink>
              <SiteLink path="/dat-phong" className="text-acc hover:underline">
                {lang === 'en' ? 'Book a room' : 'Đặt phòng ngay'} →
              </SiteLink>
            </div>
          </div>
        </Container>
      </main>
    </div>
  )
}
