'use client'

import Image from 'next/image'
import Link from 'next/link'
import * as React from 'react'
import { usePathname, useRouter, useParams } from 'next/navigation'
import { signOut } from 'next-auth/react'
import { useTranslations } from 'next-intl'
import {
  BarChart3,
  BedDouble,
  Building2,
  CalendarCheck,
  ChevronDown,
  ConciergeBell,
  Contact,
  CreditCard,
  Globe,
  HelpCircle,
  Hotel,
  House,
  Landmark,
  LayoutDashboard,
  Menu,
  Newspaper,
  Package,
  PanelLeftClose,
  PanelLeftOpen,
  Receipt,
  ScrollText,
  Settings,
  Share2,
  TicketPercent,
  UserCheck,
  UsersRound,
  UtensilsCrossed,
  Wallet,
  X,
  type LucideIcon,
} from 'lucide-react'
import { useDashLabels } from '@/lib/i18n/dash'
import { cn } from '@/lib/utils'
import { routes } from '@/lib/utils/routes'
import { useProperty, type PropertyContext } from '@/lib/hooks/use-property'
import {
  SIDEBAR_DEFAULT,
  SIDEBAR_FOLD_AT,
  SIDEBAR_MAX,
  SIDEBAR_MIN,
  SIDEBAR_RAIL,
  clampSidebarWidth,
  foldsSidebar,
  saveSidebarPref,
  type SidebarPref,
} from '@/lib/sidebar'
import { Dropdown, DropdownItem, DropdownDivider } from '@/components/ui'
import { isNavItemVisible, type SidebarModePref } from '@/lib/sidebar-mode'
import { useDialogBehavior } from '@/components/ui/dialog-behavior'
import { AccountMenu } from './account-menu'
import { NotificationBell } from './notification-bell'
import { NAV_GROUPS, activeHref, primaryNav, workspaceNav, type NavGroup, type NavItem, type NavKey, type WorkspaceRole } from './nav'

/** One icon per menu entry, so the grouped menu reads at a glance. */
const NAV_ICONS: Record<NavKey, LucideIcon> = {
  overview: LayoutDashboard,
  properties: Building2,
  bookings: CalendarCheck,
  rooms: BedDouble,
  services: ConciergeBell,
  menu: UtensilsCrossed,
  payments: CreditCard,
  invoices: Receipt,
  reports: BarChart3,
  cashbook: Wallet,
  bankAccounts: Landmark,
  propertySettings: Hotel,
  policies: ScrollText,
  coupons: TicketPercent,
  channels: Share2,
  customers: Contact,
  leads: UserCheck,
  blog: Newspaper,
  website: Globe,
  members: UsersRound,
  billing: Package,
  settings: Settings,
  help: HelpCircle,
}
import { useDocumentTitle } from './document-title'
import { accessCan, useWorkspaceAccess } from './workspace-context'
import { Logo } from '@/components/marketing/Logo'

interface WorkspaceShellProps {
  workspace: {
    id: string
    name: string
    slug: string
    role: WorkspaceRole
    sidebarMode?: SidebarModePref
  }
  workspaces: { id: string; name: string; slug: string; isOwner?: boolean; role: WorkspaceRole }[]
  userName?: string
  userEmail?: string
  userImage?: string
  isSuperAdmin?: boolean
  /** The width and fold the user left the sidebar at (the ds-sidebar cookie, src/lib/sidebar.ts). */
  sidebar: SidebarPref
  children: React.ReactNode
}

type SidebarProps = Omit<WorkspaceShellProps, 'children' | 'sidebar'> & {
  pathname: string
  property: PropertyContext | null
  propertyId: string | undefined
}

/**
 * Whose menu the sidebar shows: the property in the URL; on the workspace's
 * own pages (members, plan, settings) the one opened last, so going there
 * from a property keeps its menu (kept in this browser for a reload); none
 * on the property list and the new-property form.
 */
function useSidebarPropertyId(slug: string, pathname: string): string | undefined {
  const routeId = useParams<{ id?: string }>().id
  const key = `ds-last-property:${slug}`
  const [last, setLast] = React.useState<string | undefined>(routeId)
  React.useEffect(() => {
    try {
      if (routeId) {
        setLast(routeId)
        localStorage.setItem(key, routeId)
      } else if (!last) {
        setLast(localStorage.getItem(key) ?? undefined)
      }
    } catch {}
  }, [routeId, key, last])
  if (routeId) return routeId
  const home = routes.workspace(slug)
  if (pathname === home || pathname.startsWith(`${home}/properties`)) return undefined
  return last
}

/**
 * The desk sidebar's width: the user's (dragged by its edge, kept in a
 * cookie), or the rail of icons when folded. Pages that need the room
 * (foldsSidebar: the website builder) fold it while open; opening it
 * there lasts until the user leaves the page and is not kept.
 */
function useSidebarSize(initial: SidebarPref, pathname: string) {
  const [pref, setPref] = React.useState(initial)
  const [here, setHere] = React.useState<{ path: string; collapsed: boolean } | null>(null)
  // While the edge is dragged: the width under the pointer, not saved yet.
  const [drag, setDrag] = React.useState<SidebarPref | null>(null)
  const folds = foldsSidebar(pathname)
  // Leaving the page ends it: back there, the sidebar folds again.
  React.useEffect(() => {
    setHere((current) => (current && current.path !== pathname ? null : current))
  }, [pathname])
  const collapsed = drag ? drag.collapsed : here?.path === pathname ? here.collapsed : folds || pref.collapsed
  const width = collapsed ? SIDEBAR_RAIL : (drag?.width ?? pref.width)

  const commit = (next: SidebarPref) => {
    // A page that folds the sidebar keeps the width the user gives it, not its fold.
    const saved = { width: clampSidebarWidth(next.width), collapsed: folds ? pref.collapsed : next.collapsed }
    if (saved.width !== pref.width || saved.collapsed !== pref.collapsed) {
      setPref(saved)
      saveSidebarPref(saved)
    }
    if (folds) setHere({ path: pathname, collapsed: next.collapsed })
  }

  // The width eases when it changes at once (fold, open, a page that folds
  // it); meanwhile the content is clipped, so an opening sidebar's labels do
  // not spill over the page. Not while dragging: the edge follows the pointer.
  const [clip, setClip] = React.useState(false)
  const shown = React.useRef(width)
  React.useLayoutEffect(() => {
    if (shown.current !== width && !drag) setClip(true)
    shown.current = width
  }, [width, drag])
  React.useEffect(() => {
    if (!clip) return
    const timer = window.setTimeout(() => setClip(false), 220)
    return () => window.clearTimeout(timer)
  }, [clip, width])

  const startDrag = (event: React.PointerEvent) => {
    if (event.button !== 0) return
    event.preventDefault()
    const startX = event.clientX
    const from = collapsed ? SIDEBAR_RAIL : pref.width
    let last: SidebarPref = { width: pref.width, collapsed }
    const move = (e: PointerEvent) => {
      const raw = from + e.clientX - startX
      // Narrower than the fold point folds it; the open width it had before the drag is kept for later.
      last = raw < SIDEBAR_FOLD_AT ? { width: pref.width, collapsed: true } : { width: clampSidebarWidth(raw), collapsed: false }
      setDrag(last)
    }
    const end = () => {
      window.removeEventListener('pointermove', move)
      window.removeEventListener('pointerup', end)
      window.removeEventListener('pointercancel', end)
      document.documentElement.style.removeProperty('cursor')
      document.body.style.removeProperty('user-select')
      setDrag(null)
      commit(last)
    }
    window.addEventListener('pointermove', move)
    window.addEventListener('pointerup', end)
    window.addEventListener('pointercancel', end)
    // The resize cursor and no text selection across the page while dragging.
    document.documentElement.style.cursor = 'col-resize'
    document.body.style.userSelect = 'none'
    setDrag(last)
  }

  const onKeyDown = (event: React.KeyboardEvent) => {
    const step = 16
    let next: SidebarPref | null = null
    if (event.key === 'ArrowRight') next = { width: collapsed ? pref.width : pref.width + step, collapsed: false }
    else if (event.key === 'ArrowLeft' && !collapsed)
      next = pref.width - step < SIDEBAR_MIN ? { width: pref.width, collapsed: true } : { width: pref.width - step, collapsed: false }
    else if (event.key === 'Home') next = { width: SIDEBAR_MIN, collapsed: false }
    else if (event.key === 'End') next = { width: SIDEBAR_MAX, collapsed: false }
    else if (event.key === 'Enter' || event.key === ' ') next = { width: pref.width, collapsed: !collapsed }
    if (!next) return
    event.preventDefault()
    commit(next)
  }

  return {
    collapsed,
    width,
    dragging: !!drag,
    clip,
    setCollapsed: (value: boolean) => commit({ width: pref.width, collapsed: value }),
    handle: {
      onPointerDown: startDrag,
      onKeyDown,
      // Double-click: back to the usual width.
      onDoubleClick: () => commit({ width: SIDEBAR_DEFAULT, collapsed: false }),
    },
  }
}

/**
 * Dashboard frame: from `lg` up the sidebar, which the user can fold to a
 * rail of icons and widen or narrow by its edge; below that a top bar
 * whose menu button opens the same sidebar as a drawer.
 */
export function WorkspaceShell(props: WorkspaceShellProps) {
  const t = useTranslations('dash.common.nav')
  const pathname = usePathname()
  const sidebarPropertyId = useSidebarPropertyId(props.workspace.slug, pathname)
  const { property, error: propertyError } = useProperty(sidebarPropertyId)
  // A remembered property that is gone (deleted, no access): the workspace's menu.
  const propertyId = sidebarPropertyId && !propertyError ? sidebarPropertyId : undefined
  const [drawerOpen, setDrawerOpen] = React.useState(false)
  const drawerRef = React.useRef<HTMLDivElement>(null)
  const closeDrawer = React.useCallback(() => setDrawerOpen(false), [])
  useDialogBehavior(drawerRef, drawerOpen, { onEscape: closeDrawer, modal: true })
  const size = useSidebarSize(props.sidebar, pathname)
  const access = useWorkspaceAccess()
  const labels = useDashLabels()
  const switcher = useSwitcherItems({
    slug: props.workspace.slug,
    propertyId,
    workspaces: props.workspaces,
    workspace: props.workspace,
  })

  // Following a link in the drawer closes it.
  React.useEffect(() => setDrawerOpen(false), [pathname])

  const sidebar: SidebarProps = {
    workspace: props.workspace,
    workspaces: props.workspaces,
    userName: props.userName,
    userEmail: props.userEmail,
    userImage: props.userImage,
    pathname,
    property,
    propertyId,
  }

  return (
    <div className="lg:flex min-h-screen">
      <aside
        style={{ width: size.width }}
        className={cn(
          'hidden lg:flex flex-col shrink-0 h-screen sticky top-0 border-r border-line bg-page',
          // Lifted above the page while a rail tooltip spills over it.
          '[&:has([data-rail-tip])]:z-[45]',
          !size.dragging && 'transition-[width] duration-200 ease-out motion-reduce:transition-none',
          size.clip && 'overflow-hidden'
        )}
      >
        {size.collapsed ? (
          <SidebarRail {...sidebar} onExpand={() => size.setCollapsed(false)} />
        ) : (
          <SidebarContent {...sidebar} onCollapse={() => size.setCollapsed(true)} />
        )}
        <div
          role="separator"
          aria-orientation="vertical"
          aria-label={t('resize')}
          aria-valuemin={SIDEBAR_RAIL}
          aria-valuemax={SIDEBAR_MAX}
          aria-valuenow={size.width}
          tabIndex={0}
          title={t('resizeHint')}
          {...size.handle}
          className="group/resize absolute inset-y-0 -right-1.5 z-10 w-3 cursor-col-resize touch-none focus:outline-none"
        >
          <span
            aria-hidden="true"
            className={cn(
              'absolute inset-y-0 left-1/2 w-0.5 -translate-x-1/2 transition-colors duration-160',
              size.dragging ? 'bg-acc' : 'bg-transparent group-hover/resize:bg-acc/50 group-focus-visible/resize:bg-acc'
            )}
          />
        </div>
      </aside>

      {drawerOpen && (
        <div className="lg:hidden fixed inset-0 z-40">
          <div className="absolute inset-0 bg-black/50" onClick={closeDrawer} aria-hidden="true" />
          <div
            ref={drawerRef}
            role="dialog"
            aria-modal="true"
            aria-label={t('drawer')}
            tabIndex={-1}
            className="absolute inset-y-0 left-0 w-72 max-w-[85vw] flex flex-col bg-page border-r border-line animate-drawer-in motion-reduce:animate-none focus:outline-none"
          >
            <div className="absolute top-2.5 right-3 flex items-center gap-1 z-10">
              <button
                type="button"
                onClick={closeDrawer}
                aria-label={t('closeMenu')}
                className="w-9 h-9 rounded-ctl flex items-center justify-center text-muted hover:text-fg hover:bg-fg/5 focus:outline-none focus-visible:ring-2 focus-visible:ring-acc"
              >
                <X className="w-4 h-4" aria-hidden="true" />
              </button>
            </div>
            <SidebarContent {...sidebar} />
          </div>
        </div>
      )}

      <div className="flex-1 min-w-0 flex flex-col">
        <header className="sticky top-0 z-30 [&:has([data-bell-open])]:z-[45] [&:has([role=menu])]:z-[45] flex items-center justify-between gap-3 h-14 px-3 lg:px-5 border-b border-line bg-page/95 backdrop-blur">
          <div className="flex items-center gap-2 min-w-0">
            <button
              type="button"
              onClick={() => setDrawerOpen(true)}
              aria-label={t('openMenu')}
              aria-expanded={drawerOpen}
              className="lg:hidden w-10 h-10 rounded-ctl flex items-center justify-center text-fg hover:bg-fg/5 focus:outline-none focus-visible:ring-2 focus-visible:ring-acc shrink-0"
            >
              <Menu className="w-5 h-5" aria-hidden="true" />
            </button>
            <div className="lg:hidden shrink-0">
              <Brand slug={props.workspace.slug} />
            </div>

            <Dropdown
              align="left"
              className="w-72"
              containerClassName="min-w-0"
              trigger={
                <button
                  type="button"
                  className="h-9 max-w-[200px] sm:max-w-[320px] flex items-center gap-2 px-2.5 rounded-ctl border border-line bg-panel text-left hover:border-muted transition-colors duration-160 focus:outline-none focus-visible:ring-2 focus-visible:ring-acc"
                >
                  <Building2 className="w-4 h-4 text-acc shrink-0" aria-hidden="true" />
                  <span className="min-w-0 flex-1 flex items-center gap-1.5 overflow-hidden">
                    <span className="text-sm font-medium text-fg truncate">
                      {propertyId ? property?.name ?? '…' : props.workspace.name}
                    </span>
                    {propertyId && property?.subdomain && (
                      <span className="hidden md:inline-block text-xs text-muted truncate">
                        · {property.subdomain}.digistay.vn
                      </span>
                    )}
                  </span>
                  <ChevronDown className="w-4 h-4 text-muted shrink-0" aria-hidden="true" />
                </button>
              }
            >
              {switcher}
            </Dropdown>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <NotificationBell align="right" buttonClassName="w-9 h-9" />
            <AccountMenu
              variant="bar"
              name={props.userName}
              email={props.userEmail}
              image={props.userImage}
              detail={labels.role(access?.isOwner ? 'OWNER' : props.workspace.role)}
              isSuperAdmin={props.isSuperAdmin}
              workspaceId={props.workspace.id}
              links={[
                {
                  label: t('home'),
                  href: '/',
                  icon: <House className="w-4 h-4" aria-hidden="true" />,
                },
              ]}
              onSignOut={() => signOut({ callbackUrl: '/login' })}
            />
          </div>
        </header>

        <AnnouncementBanner />
        <main className="flex-1 min-w-0">{props.children}</main>
      </div>
    </div>
  )
}

function AnnouncementBanner() {
  const [banner, setBanner] = React.useState<{
    title: string
    message: string
    tone: 'info' | 'warn' | 'danger'
    linkLabel?: string
    linkHref?: string
    updatedAt?: string | null
  } | null>(null)
  const [dismissed, setDismissed] = React.useState(false)

  React.useEffect(() => {
    let active = true
    fetch('/api/announcement', { cache: 'no-store' })
      .then((res) => (res.ok ? res.json() : null))
      .then((json) => {
        if (!active || !json?.success || !json.data) return
        const key = `digistay:dismissed-announcement:${json.data.updatedAt || 'default'}`
        try {
          if (window.sessionStorage.getItem(key) === '1') return
        } catch {
          // Ignore storage errors
        }
        setBanner(json.data)
      })
      .catch(() => {})
    return () => {
      active = false
    }
  }, [])

  if (!banner || dismissed) return null

  const toneClass =
    banner.tone === 'danger'
      ? 'border-bad/30 bg-bad-soft text-bad'
      : banner.tone === 'warn'
        ? 'border-warn/30 bg-warn-soft text-warn'
        : 'border-acc/25 bg-acc-soft text-fg'

  const handleDismiss = () => {
    setDismissed(true)
    const key = `digistay:dismissed-announcement:${banner.updatedAt || 'default'}`
    try {
      window.sessionStorage.setItem(key, '1')
    } catch {
      // Ignore storage errors
    }
  }

  return (
    <div className={cn('border-b px-4 py-2 text-xs', toneClass)} role="status">
      <div className="mx-auto flex max-w-7xl items-center justify-between gap-3">
        <div className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-0.5">
          {banner.title && <span className="font-semibold">{banner.title}:</span>}
          <span className="text-fg/90">{banner.message}</span>
          {banner.linkHref && (
            <a
              href={banner.linkHref}
              target={banner.linkHref.startsWith('http') ? '_blank' : undefined}
              rel={banner.linkHref.startsWith('http') ? 'noopener noreferrer' : undefined}
              className="font-semibold underline hover:opacity-80"
            >
              {banner.linkLabel || 'Xem thêm'}
            </a>
          )}
        </div>
        <button
          type="button"
          onClick={handleDismiss}
          aria-label="Đóng thông báo"
          className="shrink-0 rounded p-1 text-fg/60 hover:bg-fg/10 hover:text-fg"
        >
          <X className="h-3.5 w-3.5" />
        </button>
      </div>
    </div>
  )
}

function Brand({ slug }: { slug: string }) {
  return (
    <Link
      href={routes.workspace(slug)}
      className="inline-flex items-center h-9 px-1 rounded-ctl focus:outline-none focus-visible:ring-2 focus-visible:ring-acc"
    >
      <Logo size="sm" />
    </Link>
  )
}

const iconButton =
  'rounded-ctl flex items-center justify-center text-muted hover:text-fg hover:bg-fg/5 transition-colors duration-160 focus:outline-none focus-visible:ring-2 focus-visible:ring-acc'

/**
 * The menu entries the user may open, by section, and the tab's title:
 * shared by the open sidebar and the rail.
 */
function useSidebarNav({ workspace, pathname, property, propertyId }: SidebarProps) {
  const t = useTranslations('dash.common.nav')
  const params = useParams<{ slug: string; id?: string }>()
  const slug = params.slug ?? workspace.slug

  const access = useWorkspaceAccess()
  // The menu of the property shown: a member limited to some properties sees its entries there only.
  const allowed = (item: NavItem) =>
    (!item.can || item.can.some((p) => accessCan(access, p, propertyId))) &&
    isNavItemVisible(item.key, workspace.sidebarMode)
  const main = primaryNav(slug, propertyId).filter(allowed)
  const bottom = workspaceNav(slug).filter(allowed)
  const current = activeHref(pathname, [...main, ...bottom])
  // The tab's title: "Đặt phòng · Khách sạn Demo Hà Nội · Digistay" (both
  // sidebars render this; the same title twice changes nothing). From every
  // entry, not only the allowed ones: a page opened by its URL still says what it is.
  const every = [...primaryNav(slug, propertyId), ...workspaceNav(slug)]
  const page = every.find((item) => item.href === activeHref(pathname, every))
  // A property's page names the property; the workspace's own pages the workspace.
  useDocumentTitle([page && t(page.key), params.id ? property?.name : workspace.name])

  // The entries by section (nav.ts NAV_GROUPS); workspace system settings live in the User Menu & Settings Modal.
  const sections: { group: NavGroup; items: NavItem[] }[] = NAV_GROUPS.filter((g) => g !== 'workspace')
    .map((group) => ({
      group,
      items: main.filter((item) => item.group === group),
    }))
    .filter((section) => section.items.length > 0)

  return { slug, access, current, sections }
}

/** The context switcher's entries: the property list, owned workspaces, and invited workspaces. */
function useSwitcherItems({ slug, propertyId, workspaces, workspace }: { slug: string; propertyId?: string } & Pick<SidebarProps, 'workspaces' | 'workspace'>) {
  const t = useTranslations('dash.common.nav')
  const labels = useDashLabels()
  const router = useRouter()
  const owned = workspaces.filter((ws) => ws.isOwner !== false)
  const invited = workspaces.filter((ws) => ws.isOwner === false)

  const renderWs = (ws: SidebarProps['workspaces'][number]) => (
    <DropdownItem key={ws.id} onClick={() => router.push(routes.workspace(ws.slug))}>
      <span className="flex-1 min-w-0 truncate">
        <span className="block truncate">{ws.name}</span>
        {ws.isOwner === false && (
          <span className="block text-[11px] text-muted truncate">{labels.role(ws.role)}</span>
        )}
      </span>
      {ws.slug === workspace.slug && <span className="text-acc shrink-0" aria-label={t('current')}>✓</span>}
    </DropdownItem>
  )

  return [
    propertyId ? <DropdownItem key="switch" onClick={() => router.push(routes.workspace(slug))}>{t('switchProperty')}</DropdownItem> : null,
    propertyId ? <DropdownDivider key="switch-divider" /> : null,
    owned.length > 0 ? (
      <div key="owned-heading" className="px-3 pt-1.5 pb-1 text-[10px] font-semibold uppercase tracking-wider text-muted">
        Doanh nghiệp của tôi
      </div>
    ) : null,
    ...owned.map(renderWs),
    invited.length > 0 ? <DropdownDivider key="invited-divider" /> : null,
    invited.length > 0 ? (
      <div key="invited-heading" className="px-3 pt-1 pb-1 text-[10px] font-semibold uppercase tracking-wider text-muted">
        Doanh nghiệp tham gia
      </div>
    ) : null,
    ...invited.map(renderWs),
    <DropdownDivider key="all-divider" />,
    <DropdownItem key="all" onClick={() => router.push(routes.workspaces())}>{t('allWorkspaces')}</DropdownItem>,
  ]
}

function SidebarContent(props: SidebarProps & { onCollapse?: () => void }) {
  const { onCollapse } = props
  const t = useTranslations('dash.common.nav')
  const { slug, current, sections } = useSidebarNav(props)

  // The menu scrolls when the window is short: a fade over its last visible
  // items says there is more below.
  const navRef = React.useRef<HTMLElement>(null)
  const [more, setMore] = React.useState(false)
  React.useEffect(() => {
    const nav = navRef.current
    if (!nav) return
    const update = () => setMore(nav.scrollTop + nav.clientHeight < nav.scrollHeight - 4)
    update()
    nav.addEventListener('scroll', update, { passive: true })
    const observer = new ResizeObserver(update)
    observer.observe(nav)
    return () => {
      nav.removeEventListener('scroll', update)
      observer.disconnect()
    }
  }, [])

  const renderItem = (item: NavItem) => {
    const active = item.href === current
    const Icon = NAV_ICONS[item.key]
    return (
      <Link
        key={item.href}
        href={item.href}
        aria-current={active ? 'page' : undefined}
        className={cn(
          'flex items-center gap-2.5 h-10 lg:h-8 px-3 rounded-ctl text-sm transition-colors duration-160',
          'focus:outline-none focus-visible:ring-2 focus-visible:ring-acc',
          active ? 'bg-acc-soft text-acc font-medium' : 'text-fg/80 hover:text-fg hover:bg-fg/5'
        )}
      >
        <Icon className={cn('h-4 w-4 shrink-0', active ? 'text-acc' : 'text-muted')} aria-hidden="true" />
        <span className="truncate">{t(item.key)}</span>
      </Link>
    )
  }
  // Both sidebars (desk, phone drawer) draw this: ids of their own for the section headings.
  const groupId = React.useId()

  return (
    <div className="flex flex-col h-full min-h-0 w-full min-w-0">
      <div className="group/brand h-14 px-4 border-b border-line shrink-0 flex items-center justify-between gap-2">
        <Brand slug={slug} />
        {onCollapse && (
          <button
            type="button"
            onClick={onCollapse}
            aria-label={t('collapse')}
            title={t('collapse')}
            className={cn(iconButton, 'w-8 h-8')}
          >
            <PanelLeftClose className="w-4 h-4" aria-hidden="true" />
          </button>
        )}
      </div>

      <div className="relative flex-1 min-h-0 flex flex-col pt-3">
        <nav ref={navRef} aria-label={t('main')} className="flex-1 min-h-0 overflow-y-auto px-3 pb-3">
          {sections.map(({ group, items }) =>
            group === 'main' ? (
              <div key={group} className="space-y-0.5">
                {items.map(renderItem)}
              </div>
            ) : (
              <div key={group} role="group" aria-labelledby={`${groupId}-${group}`} className="mt-3">
                <p id={`${groupId}-${group}`} className="px-3 pb-1 text-[11px] font-medium uppercase tracking-[0.06em] text-muted">
                  {t(`groups.${group}`)}
                </p>
                <div className="space-y-0.5">{items.map(renderItem)}</div>
              </div>
            )
          )}
        </nav>
        {more && (
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-x-0 bottom-0 flex h-12 items-end justify-center bg-gradient-to-t from-page via-page/80 to-transparent pb-0.5"
          >
            <ChevronDown className="h-4 w-4 text-muted" />
          </div>
        )}
      </div>
    </div>
  )
}

interface TipHandlers {
  onMouseEnter: (event: React.MouseEvent<HTMLElement>) => void
  onMouseLeave: () => void
  onFocus: (event: React.FocusEvent<HTMLElement>) => void
  onBlur: () => void
  onMouseDown: () => void
}

/**
 * The folded sidebar: the same entries as icons, each named in a label at
 * its right on hover or focus (drawn fixed, so the scrolling menu does not
 * clip it), the switcher and the account behind their own buttons.
 */
function SidebarRail(props: SidebarProps & { onExpand: () => void }) {
  const { onExpand } = props
  const t = useTranslations('dash.common.nav')
  const { current, sections } = useSidebarNav(props)
  const [tip, setTip] = React.useState<{ label: string; top: number } | null>(null)

  const tipFor = (label: string): TipHandlers => {
    const show = (el: HTMLElement) => {
      const box = el.getBoundingClientRect()
      setTip({ label, top: box.top + box.height / 2 })
    }
    return {
      onMouseEnter: (e) => show(e.currentTarget),
      onMouseLeave: () => setTip(null),
      // Keyboard focus only: a click focuses too, and the label would come back over an opening menu.
      onFocus: (e) => {
        if (e.currentTarget.matches(':focus-visible')) show(e.currentTarget)
      },
      onBlur: () => setTip(null),
      onMouseDown: () => setTip(null),
    }
  }

  // relative: holds each sr-only name inside the scrolling menu, or the names below the fold stretch the page.
  const railItem =
    'relative w-10 h-10 shrink-0 rounded-ctl flex items-center justify-center transition-colors duration-160 focus:outline-none focus-visible:ring-2 focus-visible:ring-acc'

  return (
    <div className="flex flex-col h-full min-h-0 items-center">
      <div className="h-14 w-full border-b border-line shrink-0 flex items-center justify-center">
        <button
          type="button"
          onClick={onExpand}
          aria-label={t('expand')}
          className={cn(railItem, 'group/brand text-muted hover:text-fg hover:bg-fg/5')}
          {...tipFor(t('expand'))}
        >
          <Image
            src="/icon.png"
            alt="Digistay"
            width={512}
            height={512}
            className="h-[26px] w-[26px] transition-opacity duration-160 group-hover/brand:opacity-0 group-focus-visible/brand:opacity-0"
          />
          <PanelLeftOpen
            className="w-4 h-4 absolute opacity-0 transition-opacity duration-160 group-hover/brand:opacity-100 group-focus-visible/brand:opacity-100"
            aria-hidden="true"
          />
        </button>
      </div>

      <nav
        aria-label={t('main')}
        onScroll={() => setTip(null)}
        className="flex-1 min-h-0 w-full overflow-y-auto py-3 flex flex-col items-center [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
      >
        {sections.map(({ group, items }, index) => (
          <div key={group} role={group === 'main' ? undefined : 'group'} aria-label={group === 'main' ? undefined : t(`groups.${group}`)} className="flex flex-col items-center gap-0.5">
            {index > 0 && <div aria-hidden="true" className="my-1.5 h-px w-6 bg-line" />}
            {items.map((item) => {
              const active = item.href === current
              const Icon = NAV_ICONS[item.key]
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  aria-current={active ? 'page' : undefined}
                  className={cn(railItem, active ? 'bg-acc-soft text-acc' : 'text-muted hover:text-fg hover:bg-fg/5')}
                  {...tipFor(t(item.key))}
                >
                  <Icon className="h-[18px] w-[18px]" aria-hidden="true" />
                  <span className="sr-only">{t(item.key)}</span>
                </Link>
              )
            })}
          </div>
        ))}
      </nav>

      {tip && (
        <div
          data-rail-tip=""
          aria-hidden="true"
          style={{ top: tip.top, left: SIDEBAR_RAIL + 6 }}
          className="pointer-events-none fixed z-50 -translate-y-1/2 whitespace-nowrap rounded-ctl bg-ink px-2.5 py-1.5 text-xs font-medium text-on-ink shadow-lift"
        >
          {tip.label}
        </div>
      )}
    </div>
  )
}
