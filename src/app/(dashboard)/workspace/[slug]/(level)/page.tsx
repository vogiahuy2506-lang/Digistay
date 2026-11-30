'use client'

import * as React from 'react'
import Link from 'next/link'
import { useParams, useRouter } from 'next/navigation'
import { useLocale, useTranslations } from 'next-intl'
import {
  Alert,
  AlertDescription,
  Button,
  Dropdown,
  DropdownDivider,
  DropdownItem,
  Input,
  Loading,
  Tabs,
  TabsList,
  TabsTrigger,
} from '@/components/ui'
import { useWorkspace } from '@/lib/hooks/use-workspace'
import { useCan, useWorkspaceAccess } from '@/components/layout/workspace-context'
import { CreatePropertyModal } from '@/components/properties/create-property-modal'
import { AccountProfileModal, type AccountModalTab } from '@/components/layout/account-profile-modal'
import { cn } from '@/lib/utils'
import { routes } from '@/lib/utils/routes'
import {
  ArrowRight,
  BedDouble,
  Building2,
  Calendar,
  CreditCard,
  ExternalLink,
  Globe,
  MapPin,
  MoreVertical,
  Newspaper,
  Plus,
  Search,
  Settings,
  Users,
} from 'lucide-react'
import { apiError } from '@/lib/i18n/api-errors'
import { addressLocality } from '@/lib/vn-admin/address'
import { RecentlyDeleted } from '@/components/deletion/recently-deleted'
import { PROPERTY_TYPE_LABELS, type PropertyTypeValue } from '@/lib/properties/property-types'

interface Property {
  id: string
  name: string
  type: string
  isActive: boolean
  /** Locked because the workspace is over its plan (src/lib/billing/overage.ts): read-only. */
  planLockedAt?: string | null
  subdomain: string
  logo?: string | null
  coverImage?: string | null
  images?: { id: string; url: string; isPrimary: boolean }[]
  websiteSettings?: { isPublished: boolean } | null
  roomTypes?: { id: string; totalRooms: number; isActive: boolean }[]
  address: string | null
  city: string | null
  district: string | null
  ward: string | null
  _count: { roomTypes: number }
}

/**
 * Workspace home: the properties of this workspace, in the same shape and layout
 * as /workspaces lists workspaces.
 */
export default function WorkspaceDashboardPage() {
  const locale = useLocale()
  const t = useTranslations('workspaceHome')
  const tb = useTranslations('dash.billing')
  const tc = useTranslations('dash.common.nav')
  const access = useWorkspaceAccess()
  const params = useParams<{ slug: string }>()
  const slug = params.slug
  const { workspace, loading: wsLoading } = useWorkspace()
  const canBilling = useCan('billing_manage') || access?.isOwner
  const canMembers = useCan('members_manage') || access?.isOwner
  const canSettings = useCan('workspace_settings') || access?.isOwner
  const canAddProperty = useCan('properties_create')

  const [properties, setProperties] = React.useState<Property[]>([])
  const [loading, setLoading] = React.useState(true)
  const [error, setError] = React.useState('')
  const [tab, setTab] = React.useState<'all' | 'active' | 'paused'>('all')
  const [query, setQuery] = React.useState('')
  const [createPropertyOpen, setCreatePropertyOpen] = React.useState(false)
  const [accountModalTab, setAccountModalTab] = React.useState<AccountModalTab | null>(null)

  React.useEffect(() => {
    if (!workspace?.id) return
    let cancelled = false

    const search = new URLSearchParams({ workspaceId: workspace.id })
    fetch(`/api/properties?${search}`)
      .then((res) => res.json())
      .then((data) => {
        if (cancelled) return
        if (data.success) {
          setProperties(data.data ?? [])
        } else {
          setError(apiError(data.error) || t('failed'))
        }
      })
      .catch(() => {
        if (!cancelled) setError(t('failed'))
      })
      .finally(() => {
        if (!cancelled) setLoading(false)
      })

    return () => {
      cancelled = true
    }
    // t is stable enough here: it only appears inside the catch handlers.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [workspace?.id])

  const activeProperties = React.useMemo(() => properties.filter((p) => p.isActive), [properties])
  const pausedProperties = React.useMemo(() => properties.filter((p) => !p.isActive), [properties])

  const visible = React.useMemo(() => {
    let list = properties
    if (tab === 'active') list = activeProperties
    if (tab === 'paused') list = pausedProperties

    const q = query.trim().toLowerCase()
    if (!q) return list
    return list.filter((property) =>
      [property.name, property.city, property.address, property.ward, property.district, property.subdomain]
        .filter(Boolean)
        .some((field) => field!.toLowerCase().includes(q))
    )
  }, [properties, tab, activeProperties, pausedProperties, query])

  const emptyText = (() => {
    if (properties.length === 0) return { title: t('empty.title'), text: t('empty.text') }
    if (query.trim()) return { title: t('noMatch.title'), text: t('noMatch.text') }
    if (tab === 'active') {
      return { title: t('emptyActive.title'), text: t('emptyActive.text') }
    }
    if (tab === 'paused') {
      return { title: t('emptyPaused.title'), text: t('emptyPaused.text') }
    }
    return { title: t('empty.title'), text: t('empty.text') }
  })()

  if (wsLoading) {
    return <Loading className="py-24" />
  }

  return (
    <div>
      {/* Header aligned like /workspaces with quick workspace shortcuts */}
      <div className="flex flex-col lg:flex-row lg:items-end lg:justify-between gap-5">
        <div className="max-w-xl">
          <h1 className="font-serif text-[30px] leading-[1.15] tracking-[-0.02em] text-fg sm:text-[38px]">
            {t('title')}
          </h1>
          <p className="mt-2 text-small text-muted sm:text-body">{t('lead')}</p>
        </div>
        <div className="flex flex-wrap items-center gap-2 shrink-0">
          {canMembers && (
            <button
              type="button"
              onClick={() => setAccountModalTab('members')}
              className="inline-flex items-center gap-1.5 h-9 px-3 rounded-ctl border border-line bg-panel text-xs font-medium text-fg hover:border-muted transition-colors"
            >
              <Users className="w-3.5 h-3.5 text-muted" aria-hidden="true" />
              {tc('members')}
            </button>
          )}
          {canBilling && (
            <button
              type="button"
              onClick={() => setAccountModalTab('billing')}
              className="inline-flex items-center gap-1.5 h-9 px-3 rounded-ctl border border-line bg-panel text-xs font-medium text-fg hover:border-muted transition-colors"
            >
              <CreditCard className="w-3.5 h-3.5 text-muted" aria-hidden="true" />
              {tc('billing')}
            </button>
          )}
          {canSettings && (
            <button
              type="button"
              onClick={() => setAccountModalTab('workspace')}
              className="inline-flex items-center gap-1.5 h-9 px-3 rounded-ctl border border-line bg-panel text-xs font-medium text-fg hover:border-muted transition-colors"
            >
              <Settings className="w-3.5 h-3.5 text-muted" aria-hidden="true" />
              {tc('settings')}
            </button>
          )}
          {canAddProperty && (
            <Button onClick={() => setCreatePropertyOpen(true)} className="shrink-0">
              <Plus className="w-4 h-4 mr-1.5" aria-hidden="true" />
              {t('addProperty')}
            </Button>
          )}
        </div>
      </div>

      {error ? (
        <Alert variant="destructive" className="mt-6">
          <AlertDescription>{error}</AlertDescription>
        </Alert>
      ) : null}

      {/* Tabs and search bar filter */}
      <div className="mt-9 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <Tabs value={tab} onValueChange={(v) => setTab(v as typeof tab)}>
          <TabsList variant="underline">
            <TabsTrigger value="all">
              {t('filter.all')}
              <Count value={properties.length} />
            </TabsTrigger>
            <TabsTrigger value="active">
              {t('filter.active')}
              <Count value={activeProperties.length} />
            </TabsTrigger>
            <TabsTrigger value="paused">
              {t('filter.paused')}
              <Count value={pausedProperties.length} />
            </TabsTrigger>
          </TabsList>
        </Tabs>

        <div className="sm:w-64">
          <Input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={t('searchPlaceholder')}
            aria-label={t('search')}
            icon={<Search className="w-4 h-4" aria-hidden="true" />}
          />
        </div>
      </div>

      {loading ? (
        <Loading className="py-20" text={t('searchPlaceholder')} />
      ) : visible.length === 0 ? (
        <div className="mt-6 rounded-2xl border border-line bg-panel px-6 py-16 text-center">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-acc/10 text-acc">
            <Building2 className="h-6 w-6" aria-hidden="true" />
          </div>
          <p className="mt-4 text-body font-medium text-fg">{emptyText.title}</p>
          <p className="mt-1.5 text-small text-muted">{emptyText.text}</p>
          {(properties.length === 0 || (tab === 'active' && !query.trim())) && canAddProperty && (
            <Button onClick={() => setCreatePropertyOpen(true)} className="mt-6">
              <Plus className="w-4 h-4 mr-1.5" aria-hidden="true" />
              {t('empty.action')}
            </Button>
          )}
        </div>
      ) : (
        <div className="mt-6 grid grid-cols-1 gap-5 md:grid-cols-2 lg:grid-cols-3">
          {visible.map((property) => (
            <PropertyCard
              key={property.id}
              property={property}
              slug={slug}
              locale={locale}
              href={routes.property(slug, property.id)}
              labels={{
                active: t('active'),
                paused: t('paused'),
                roomTypes: t('roomTypes', { count: property._count.roomTypes }),
                open: t('open'),
                planLocked: tb('planLockedBadge'),
                viewWebsite: t('actions.viewWebsite'),
                rooms: t('actions.rooms'),
                bookings: t('actions.bookings'),
                settings: t('actions.settings'),
                blog: tc('blog'),
                website: tc('website'),
              }}
            />
          ))}
        </div>
      )}

      {/* Properties deleted in the last 30 days, for the owner (who alone gets the list). */}
      {access?.isOwner && workspace && (
        <RecentlyDeleted kind="property" workspaceId={workspace.id} slug={slug} />
      )}

      {workspace && (
        <CreatePropertyModal
          isOpen={createPropertyOpen}
          onClose={() => setCreatePropertyOpen(false)}
          workspaceId={workspace.id}
          workspaceSlug={slug}
          workspaceName={workspace.name}
        />
      )}

      {workspace && accountModalTab && (
        <AccountProfileModal
          isOpen={accountModalTab !== null}
          onClose={() => setAccountModalTab(null)}
          defaultTab={accountModalTab}
          defaultWorkspaceId={workspace.id}
        />
      )}
    </div>
  )
}

function Count({ value }: { value: number }) {
  return <span className="ml-1.5 text-xs text-muted tabular-nums">{value}</span>
}

interface PropertyCardProps {
  property: Property
  slug: string
  locale: string
  href: string
  labels: {
    active: string
    paused: string
    roomTypes: string
    open: string
    planLocked: string
    viewWebsite: string
    rooms: string
    bookings: string
    settings: string
    blog: string
    website: string
  }
}

/** One property card: banner photo, logo, status & website badges, location, room count, and quick actions. */
function PropertyCard({ property, slug, locale, href, labels }: PropertyCardProps) {
  const router = useRouter()
  const isEn = locale === 'en'
  const where = [addressLocality(property), property.city, property.address].filter(Boolean).join(', ')
  const bannerUrl = property.coverImage || property.images?.[0]?.url || null
  const isPublished = Boolean(property.websiteSettings?.isPublished)
  const totalPhysicalRooms = (property.roomTypes ?? []).reduce(
    (sum, rt) => sum + (rt.isActive ? rt.totalRooms : 0),
    0
  )
  const typeMeta = PROPERTY_TYPE_LABELS[property.type as PropertyTypeValue]
  const typeLabel = typeMeta ? (isEn ? typeMeta.en : typeMeta.vi) : property.type

  const menuTrigger = (
    <button
      type="button"
      aria-label={labels.settings}
      aria-haspopup="menu"
      className="w-8 h-8 rounded-ctl flex items-center justify-center text-muted hover:text-fg hover:bg-fg/5 transition-colors duration-160 focus:outline-none focus-visible:ring-2 focus-visible:ring-acc"
    >
      <MoreVertical className="w-4 h-4" aria-hidden="true" />
    </button>
  )

  return (
    <div className="group flex flex-col overflow-hidden rounded-2xl border border-line bg-panel transition-all duration-160 hover:border-acc/40 hover:shadow-sm">
      {/* Banner / Thumbnail */}
      <Link href={href} className="relative block h-36 w-full overflow-hidden bg-gradient-to-br from-acc/15 via-page to-panel">
        {bannerUrl ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={bannerUrl}
            alt={property.name}
            className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-[1.03]"
          />
        ) : (
          <div className="flex h-full w-full items-center justify-center">
            <Building2 className="h-10 w-10 text-acc/35" aria-hidden="true" />
          </div>
        )}
        <div className="absolute inset-0 bg-gradient-to-t from-black/50 via-black/10 to-transparent" />

        {/* Top badges */}
        <div className="absolute top-3 left-3 flex flex-wrap items-center gap-1.5">
          <span
            className={cn(
              'rounded-md px-2 py-0.5 text-[11px] font-semibold backdrop-blur-sm',
              property.isActive
                ? 'bg-emerald-500/90 text-white'
                : 'bg-zinc-800/80 text-zinc-200'
            )}
          >
            {property.isActive ? labels.active : labels.paused}
          </span>
          {property.planLockedAt && (
            <span className="rounded-md bg-err/90 px-2 py-0.5 text-[11px] font-semibold text-white backdrop-blur-sm">
              {labels.planLocked}
            </span>
          )}
        </div>

        <div className="absolute top-3 right-3">
          <span
            className={cn(
              'inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-[11px] font-medium backdrop-blur-sm',
              isPublished
                ? 'bg-black/60 text-emerald-300 border border-emerald-400/30'
                : 'bg-black/55 text-zinc-300 border border-white/15'
            )}
          >
            <Globe className="w-3 h-3" aria-hidden="true" />
            {isPublished ? (isEn ? 'Live' : 'Đã xuất bản') : (isEn ? 'Draft' : 'Bản nháp')}
          </span>
        </div>

        {/* Property logo badge */}
        {property.logo && (
          <div className="absolute bottom-2.5 left-3 h-10 w-10 overflow-hidden rounded-xl border border-white/30 bg-white/95 p-0.5 shadow-sm">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={property.logo} alt="" className="h-full w-full object-contain" />
          </div>
        )}
      </Link>

      {/* Body */}
      <div className="flex flex-1 flex-col p-4 sm:p-5">
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0">
            <Link
              href={href}
              className="block text-body font-semibold text-fg truncate hover:text-acc rounded-ctl focus:outline-none focus-visible:ring-2 focus-visible:ring-acc"
            >
              {property.name}
            </Link>
            <span className="mt-1 inline-block rounded-md bg-plain-soft px-2 py-0.5 text-[11px] font-medium text-plain">
              {typeLabel}
            </span>
          </div>

          <div className="shrink-0 -mr-1 -mt-1">
            <Dropdown align="right" trigger={menuTrigger} className="min-w-[180px]">
              {property.subdomain && (
                <DropdownItem
                  onClick={() => window.open(routes.publicSite(property.subdomain), '_blank')}
                  icon={<ExternalLink className="w-4 h-4" />}
                >
                  {labels.viewWebsite}
                </DropdownItem>
              )}
              <DropdownItem
                onClick={() => router.push(routes.propertyBookings(slug, property.id))}
                icon={<Calendar className="w-4 h-4" />}
              >
                {labels.bookings}
              </DropdownItem>
              <DropdownItem
                onClick={() => router.push(routes.propertyRooms(slug, property.id))}
                icon={<BedDouble className="w-4 h-4" />}
              >
                {labels.rooms}
              </DropdownItem>
              <DropdownItem
                onClick={() => router.push(routes.propertyBlog(slug, property.id))}
                icon={<Newspaper className="w-4 h-4" />}
              >
                {labels.blog}
              </DropdownItem>
              <DropdownDivider />
              <DropdownItem
                onClick={() => router.push(routes.propertySettings(slug, property.id))}
                icon={<Settings className="w-4 h-4" />}
              >
                {labels.settings}
              </DropdownItem>
            </Dropdown>
          </div>
        </div>

        <div className="mt-3 space-y-1.5 text-xs text-muted">
          {where && (
            <p className="flex items-start gap-1.5 line-clamp-1">
              <MapPin className="w-3.5 h-3.5 shrink-0 mt-0.5 text-muted/80" aria-hidden="true" />
              <span className="truncate">{where}</span>
            </p>
          )}
          {property.subdomain && (
            <p className="flex items-center gap-1.5">
              <Globe className="w-3.5 h-3.5 shrink-0 text-muted/80" aria-hidden="true" />
              <span className="truncate font-mono text-[11px]">{property.subdomain}.digistay.vn</span>
            </p>
          )}
        </div>

        <div className="mt-3.5 flex items-center gap-2 text-xs">
          <span className="inline-flex items-center gap-1.5 rounded-lg border border-line/70 bg-page/60 px-2.5 py-1.5 font-medium text-fg tabular-nums">
            <BedDouble className="w-3.5 h-3.5 text-acc" aria-hidden="true" />
            {labels.roomTypes}
          </span>
          {totalPhysicalRooms > 0 && (
            <span className="inline-flex items-center rounded-lg border border-line/70 bg-page/60 px-2.5 py-1.5 font-medium text-muted tabular-nums">
              {totalPhysicalRooms} {isEn ? 'rooms' : 'phòng'}
            </span>
          )}
        </div>

        {/* Footer quick actions */}
        <div className="mt-auto pt-4">
          <div className="flex items-center justify-between gap-2 border-t border-line pt-3.5">
            <div className="flex items-center gap-1">
              <Link
                href={routes.propertyBookings(slug, property.id)}
                title={labels.bookings}
                aria-label={labels.bookings}
                className="flex h-8 w-8 items-center justify-center rounded-ctl text-muted hover:bg-fg/5 hover:text-fg transition-colors"
              >
                <Calendar className="w-4 h-4" aria-hidden="true" />
              </Link>
              <Link
                href={routes.propertyWebsite(slug, property.id)}
                title={labels.website}
                aria-label={labels.website}
                className="flex h-8 w-8 items-center justify-center rounded-ctl text-muted hover:bg-fg/5 hover:text-fg transition-colors"
              >
                <Globe className="w-4 h-4" aria-hidden="true" />
              </Link>
              {property.subdomain && (
                <a
                  href={routes.publicSite(property.subdomain)}
                  target="_blank"
                  rel="noopener noreferrer"
                  title={labels.viewWebsite}
                  aria-label={labels.viewWebsite}
                  className="flex h-8 w-8 items-center justify-center rounded-ctl text-muted hover:bg-fg/5 hover:text-fg transition-colors"
                >
                  <ExternalLink className="w-4 h-4" aria-hidden="true" />
                </a>
              )}
            </div>

            <Link
              href={href}
              className={cn(
                'inline-flex items-center gap-1.5 rounded-ctl bg-acc/10 px-3 h-8 text-xs font-semibold text-acc',
                'hover:bg-acc hover:text-white transition-colors duration-160 shrink-0',
                'focus:outline-none focus-visible:ring-2 focus-visible:ring-acc focus-visible:ring-offset-2 focus-visible:ring-offset-panel'
              )}
            >
              {labels.open}
              <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
            </Link>
          </div>
        </div>
      </div>
    </div>
  )
}
