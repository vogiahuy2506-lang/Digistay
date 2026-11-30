'use client'

import * as React from 'react'
import Link from 'next/link'
import { useRouter, useSearchParams } from 'next/navigation'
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
  Modal,
  ModalBody,
  ModalFooter,
  ModalHeader,
  Select,
  Tabs,
  TabsList,
  TabsTrigger,
  Textarea,
  toast,
} from '@/components/ui'
import { cn } from '@/lib/utils'
import { routes } from '@/lib/utils/routes'
import { ArrowRight, Building2, Globe, Home, Hotel, LogOut, MapPin, MoreVertical, Palmtree, Pencil, Phone, Plus, Search, Sparkles, Trash2, Upload, Users } from 'lucide-react'
import { apiError } from '@/lib/i18n/api-errors'
import { uploadPhoto } from '@/lib/media/upload-client'
import { useUploadProblemText } from '@/components/ui/photo-upload'
import { BUSINESS_TYPES, CURRENCIES, TIMEZONES, type BusinessType, workspaceSettingsOf } from './options'
import { finishSlugInput, onNameTyped, onSlugTyped, slugFromName } from './slug-input'
import { DeleteWorkspaceDialog } from '@/components/deletion/delete-workspace-dialog'
import { isRole } from '@/lib/auth/permissions'
import { RecentlyDeleted } from '@/components/deletion/recently-deleted'
import { ProvinceWardFields } from '@/components/address/province-ward-fields'
import { getPropertyTypeOptions, type PropertyTypeValue } from '@/lib/properties/property-types'

interface Workspace {
  id: string
  name: string
  slug: string
  description: string | null
  logo: string | null
  ownerId: string
  settings?: unknown
  /** The caller's own membership only (GET /api/workspaces). */
  members?: { id: string; userId: string; role: string }[]
  _count: { properties: number; members: number }
  /** The caller is a member locked for being over the plan (src/lib/billing/overage.ts). */
  planLocked?: boolean
  /** The caller is a member an admin locked. */
  disabled?: boolean
}

interface CurrentUser {
  id: string
  name: string | null
  email: string
  image: string | null
}

/** An invitation to the user's email still open (GET /api/users/me/invitations). */
interface Invitation {
  id: string
  token: string
  role: string
  /** Permissions ticked for them rather than the role's. */
  customPermissions: boolean
  /** The properties they would work at; null: all. */
  properties: string[] | null
  expiresAt: string
  workspace: { id: string; name: string; slug: string }
  sender: { id: string; name: string | null; email: string }
}

/** createWorkspaceSchema's limit for the short name. */
const SLUG_MAX = 100

const emptyForm = {
  name: '',
  slug: '',
  /** The short name was typed by hand: it no longer follows the name. */
  slugEdited: false,
  description: '',
  logo: null as string | null,
  businessType: 'boutique_hotel' as BusinessType,
  currency: 'VND',
  timezone: 'GMT+07:00',
  propertyType: 'HOTEL' as PropertyTypeValue,
  provinceCode: '',
  wardCode: '',
  address: '',
  phone: '',
}

export default function WorkspacesPage() {
  const t = useTranslations('workspaces')
  const locale = useLocale()
  const router = useRouter()
  const searchParams = useSearchParams()

  const [workspaces, setWorkspaces] = React.useState<Workspace[]>([])
  const [user, setUser] = React.useState<CurrentUser | null>(null)
  const [invitations, setInvitations] = React.useState<Invitation[]>([])
  const [loading, setLoading] = React.useState(true)
  const [tab, setTab] = React.useState<'all' | 'owned' | 'invited'>('all')
  const [query, setQuery] = React.useState('')

  const [form, setForm] = React.useState(emptyForm)
  const [formError, setFormError] = React.useState('')
  const [saving, setSaving] = React.useState(false)
  const [editing, setEditing] = React.useState<Workspace | null>(null)
  const [createOpen, setCreateOpen] = React.useState(false)
  /** The workspace in the delete dialog (src/lib/deletion); bumping deletedVersion reloads "Đã xoá gần đây". */
  const [deleting, setDeleting] = React.useState<Workspace | null>(null)
  const [leaving, setLeaving] = React.useState<Workspace | null>(null)
  const [leaveBusy, setLeaveBusy] = React.useState(false)
  /** The invitation being answered, and the one in the decline dialog. */
  const [answering, setAnswering] = React.useState<string | null>(null)
  const [declining, setDeclining] = React.useState<Invitation | null>(null)
  const [deletedVersion, setDeletedVersion] = React.useState(0)

  const fetchWorkspaces = React.useCallback(async () => {
    const [listRes, meRes] = await Promise.all([fetch('/api/workspaces'), fetch('/api/users/me')])
    if (listRes.status === 401 || meRes.status === 401) {
      router.push('/login')
      return
    }
    const [list, me] = await Promise.all([listRes.json(), meRes.json()])
    if (me.success && me.data?.role === 'SUPER_ADMIN' && list.success && list.data?.length === 0) {
      router.replace('/admin')
      return
    }
    if (list.success) setWorkspaces(list.data)
    if (me.success) setUser(me.data)
  }, [router])

  const fetchInvitations = React.useCallback(async () => {
    try {
      const res = await fetch('/api/users/me/invitations')
      if (!res.ok) return
      const data = await res.json()
      if (data.success) setInvitations(data.data)
    } catch (err) {
      console.error('Failed to fetch invitations:', err)
    }
  }, [])

  React.useEffect(() => {
    Promise.all([fetchWorkspaces(), fetchInvitations()]).finally(() => setLoading(false))
  }, [fetchWorkspaces, fetchInvitations])

  // ?createWorkspace=true&hotelName=…&scale=… pre-fills the create form, so a
  // link from the marketing pages still lands on a ready-to-submit dialog.
  React.useEffect(() => {
    if (searchParams.get('createWorkspace') !== 'true') return
    const name = searchParams.get('hotelName') ?? ''
    const scale = searchParams.get('scale')
    setForm({
      ...emptyForm,
      name,
      slug: slugFromName(name, SLUG_MAX),
      businessType: scale === '1-5' ? 'homestay' : scale === '20+' ? 'resort' : 'boutique_hotel',
      propertyType: scale === '1-5' ? 'HOMESTAY' : scale === '20+' ? 'RESORT' : 'HOTEL',
    })
    setEditing(null)
    setCreateOpen(true)
  }, [searchParams])

  const owned = React.useMemo(
    () => workspaces.filter((ws) => ws.ownerId === user?.id),
    [workspaces, user]
  )
  const invited = React.useMemo(
    () => workspaces.filter((ws) => ws.ownerId !== user?.id),
    [workspaces, user]
  )

  const visible = React.useMemo(() => {
    const pool = tab === 'owned' ? owned : tab === 'invited' ? invited : workspaces
    const q = query.trim().toLowerCase()
    if (!q) return pool
    return pool.filter((ws) => ws.name.toLowerCase().includes(q) || ws.slug.toLowerCase().includes(q))
  }, [tab, owned, invited, workspaces, query])

  const openCreate = () => {
    setForm(emptyForm)
    setFormError('')
    setEditing(null)
    setCreateOpen(true)
  }

  const openEdit = (ws: Workspace) => {
    setForm({
      ...emptyForm,
      name: ws.name,
      slug: ws.slug,
      slugEdited: true,
      description: ws.description ?? '',
      logo: ws.logo,
      // What the workspace has saved, not the defaults of a new one.
      ...workspaceSettingsOf(ws.settings),
    })
    setFormError('')
    setEditing(ws)
    setCreateOpen(true)
  }

  const closeForm = () => {
    setCreateOpen(false)
    setEditing(null)
    setFormError('')
  }

  const submit = async (event: React.FormEvent) => {
    event.preventDefault()
    if (!form.name.trim()) return
    setSaving(true)
    setFormError('')
    // Only what the API takes: the short name is set once, at creation (it is
    // in every address of the workspace); no logo is null when editing (removes
    // it) and left out when creating.
    const body = editing
      ? {
          name: form.name.trim(),
          description: form.description,
          businessType: form.businessType,
          currency: form.currency,
          timezone: form.timezone,
          logo: form.logo,
        }
      : {
          name: form.name.trim(),
          firstProperty: {
            type: form.propertyType,
            provinceCode: form.provinceCode,
            wardCode: form.wardCode,
            address: form.address.trim(),
            phone: form.phone.trim(),
          },
        }
    try {
      const res = await fetch(editing ? `/api/workspaces/${editing.id}` : '/api/workspaces', {
        method: editing ? 'PATCH' : 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      })
      const data = await res.json()
      if (!res.ok) {
        setFormError(apiError(data.error) || t('form.failed'))
        return
      }
      closeForm()
      if (editing) {
        await fetchWorkspaces()
        toast.success(t('form.editSubmit'))
      } else {
        await fetchWorkspaces()
        if (data.data.firstPropertyId) {
          router.push(routes.property(data.data.slug, data.data.firstPropertyId))
        } else {
          router.push(routes.workspace(data.data.slug))
        }
      }
    } catch {
      setFormError(t('form.failed'))
    } finally {
      setSaving(false)
    }
  }

  // Deleting asks for the name and says what happens (DeleteWorkspaceDialog).
  const remove = (ws: Workspace) => setDeleting(ws)

  const removed = async () => {
    setDeleting(null)
    await fetchWorkspaces()
    setDeletedVersion((v) => v + 1)
  }

  // A member leaves: their own membership row goes (DELETE …/members/[memberId]).
  const leave = async () => {
    const own = leaving?.members?.find((m) => m.userId === user?.id)
    if (!leaving || !own) return
    setLeaveBusy(true)
    try {
      const res = await fetch(`/api/workspaces/${leaving.id}/members/${own.id}`, { method: 'DELETE' })
      const data = await res.json().catch(() => ({}))
      if (!res.ok) {
        toast.error(apiError(data.error) || t('form.failed'))
        return
      }
      toast.success(t('leave.done', { name: leaving.name }))
      setLeaving(null)
      await fetchWorkspaces()
    } finally {
      setLeaveBusy(false)
    }
  }

  const answerInvitation = async (invitation: Invitation, accept: boolean) => {
    setAnswering(invitation.id)
    try {
      // The token endpoint, so this page and /invitations/[token] share one path.
      const res = await fetch(`/api/invitations/${invitation.token}/${accept ? 'accept' : 'decline'}`, {
        method: 'POST',
      })
      if (!res.ok) {
        const data = await res.json().catch(() => ({}))
        toast.error(apiError(data.error) || t('form.failed'))
      } else {
        toast.success(accept ? t('invitations.accepted', { name: invitation.workspace.name }) : t('invitations.declined'))
      }
      // Answered or not (cancelled, say), the lists show where it stands now.
      await Promise.all([fetchInvitations(), fetchWorkspaces()])
    } finally {
      setAnswering(null)
      setDeclining(null)
    }
  }

  const inviteDate = (iso: string) =>
    new Date(iso).toLocaleDateString(locale === 'en' ? 'en-GB' : 'vi-VN', { timeZone: 'Asia/Ho_Chi_Minh' })

  // An empty tab says why it is empty: nothing matches the search, or nothing
  // of that kind exists yet (the invitations waiting are listed below).
  const emptyText = (() => {
    if (workspaces.length === 0) return { title: t('empty.title'), text: t('empty.text') }
    if (query.trim()) return { title: t('noMatch.title'), text: t('noMatch.text') }
    if (tab === 'invited') {
      return invitations.length > 0
        ? { title: t('emptyInvited.pendingTitle'), text: t('emptyInvited.pending', { count: invitations.length }) }
        : { title: t('emptyInvited.title'), text: t('emptyInvited.text') }
    }
    return { title: t('emptyOwned.title'), text: t('emptyOwned.text') }
  })()

  return (
    <>
      {/* The header and the frame come from layout.tsx (AccountFrame). */}
      <div className="py-10 sm:py-14">
        <div className="flex flex-col sm:flex-row sm:items-end sm:justify-between gap-5">
          <div className="max-w-xl">
            <h1 className="font-serif text-[30px] leading-[1.15] tracking-[-0.02em] text-fg sm:text-[38px]">
              {t('title')}
            </h1>
            <p className="mt-2 text-small text-muted sm:text-body">{t('lead')}</p>
          </div>
          <Button onClick={openCreate} className="shrink-0 self-start sm:self-auto">
            <Plus className="w-4 h-4 mr-1.5" aria-hidden="true" />
            {t('create')}
          </Button>
        </div>

        {/* Above the list: an invitation waiting is what to do first here (the bell points to it). */}
        {invitations.length > 0 && (
          <section aria-labelledby="pending-invitations" className="mt-9 overflow-hidden rounded-box border border-line bg-panel">
            <div className="flex items-baseline justify-between gap-3 border-b border-line px-5 py-3.5">
              <h2 id="pending-invitations" className="flex items-center gap-2 text-body font-semibold text-fg">
                <span className="h-2 w-2 rounded-full bg-acc" aria-hidden="true" />
                {t('invitations.title')}
              </h2>
              <span className="text-small text-muted tabular-nums">
                {t('invitations.pending', { count: invitations.length })}
              </span>
            </div>
            <ul className="divide-y divide-line">
              {invitations.map((invitation) => {
                const role = isRole(invitation.role) ? t(`roles.${invitation.role}`) : invitation.role
                return (
                  <li key={invitation.id} className="flex flex-col gap-4 px-5 py-4 sm:flex-row sm:items-center">
                    <div className="min-w-0 flex-1">
                      <p className="text-body text-fg">
                        {t.rich('invitations.headline', {
                          sender: invitation.sender.name || invitation.sender.email,
                          workspace: invitation.workspace.name,
                          b: (c) => <b className="font-semibold">{c}</b>,
                        })}
                      </p>
                      <p className="mt-1 text-small text-muted">
                        {invitation.customPermissions ? t('invitations.customRole', { role }) : t('invitations.role', { role })}
                        {invitation.properties && <> · {t('invitations.properties', { names: invitation.properties.join(', ') })}</>}
                        {' · '}
                        {t('invitations.expires', { date: inviteDate(invitation.expiresAt) })}
                      </p>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <Button size="sm" onClick={() => answerInvitation(invitation, true)} isLoading={answering === invitation.id && !declining} disabled={answering !== null}>
                        {t('invitations.accept')}
                      </Button>
                      <Button size="sm" variant="outline" onClick={() => setDeclining(invitation)} disabled={answering !== null}>
                        {t('invitations.decline')}
                      </Button>
                    </div>
                  </li>
                )
              })}
            </ul>
          </section>
        )}

        <div className="mt-9 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <Tabs value={tab} onValueChange={(v) => setTab(v as typeof tab)}>
            <TabsList variant="underline">
              <TabsTrigger value="all">
                {t('filter.all')}
                <Count value={workspaces.length} />
              </TabsTrigger>
              <TabsTrigger value="owned">
                {t('filter.owned')}
                <Count value={owned.length} />
              </TabsTrigger>
              <TabsTrigger value="invited">
                {t('filter.invited')}
                <Count value={invited.length} />
                {/* Invitations not answered yet are listed below the workspaces. */}
                {invitations.length > 0 && (
                  <span className="ml-1.5 inline-block h-1.5 w-1.5 rounded-full bg-acc align-middle" aria-hidden="true" />
                )}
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
          workspaces.length === 0 ? (
            <div className="mt-8 rounded-2xl border border-line bg-panel p-8 sm:p-10 text-center shadow-xs">
              <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-acc/10 text-acc">
                <Sparkles className="h-6 w-6" aria-hidden="true" />
              </div>
              <h2 className="mt-4 text-lg font-semibold text-fg">{emptyText.title}</h2>
              <p className="mx-auto mt-1.5 max-w-md text-small text-muted">{emptyText.text}</p>

              <div className="mx-auto mt-7 grid max-w-2xl grid-cols-1 gap-3 text-left sm:grid-cols-3">
                <div className="rounded-xl border border-line bg-page/60 p-3.5">
                  <span className="inline-flex h-6 w-6 items-center justify-center rounded-full bg-acc/10 text-xs font-semibold text-acc">1</span>
                  <p className="mt-2 text-xs font-semibold text-fg">Nhập thông tin khách sạn</p>
                  <p className="mt-0.5 text-[11px] text-muted">Điền 1 biểu mẫu duy nhất để khởi tạo doanh nghiệp và cơ sở đầu tiên.</p>
                </div>
                <div className="rounded-xl border border-line bg-page/60 p-3.5">
                  <span className="inline-flex h-6 w-6 items-center justify-center rounded-full bg-acc/10 text-xs font-semibold text-acc">2</span>
                  <p className="mt-2 text-xs font-semibold text-fg">Thêm phòng & bảng giá</p>
                  <p className="mt-0.5 text-[11px] text-muted">Thiết lập hạng phòng, ảnh minh họa và chính sách đặt cọc.</p>
                </div>
                <div className="rounded-xl border border-line bg-page/60 p-3.5">
                  <span className="inline-flex h-6 w-6 items-center justify-center rounded-full bg-acc/10 text-xs font-semibold text-acc">3</span>
                  <p className="mt-2 text-xs font-semibold text-fg">Xuất bản website đón khách</p>
                  <p className="mt-0.5 text-[11px] text-muted">Nhận đơn đặt phòng trực tiếp và đồng bộ lịch tự động.</p>
                </div>
              </div>

              <Button className="mt-7" onClick={openCreate}>
                <Plus className="w-4 h-4 mr-1.5" aria-hidden="true" />
                {t('empty.action')}
              </Button>
            </div>
          ) : (
            <div className="mt-6 rounded-2xl border border-line bg-panel px-6 py-16 text-center">
              <p className="text-body font-medium text-fg">{emptyText.title}</p>
              <p className="mt-1.5 text-small text-muted">{emptyText.text}</p>
              {tab === 'owned' && !query.trim() && (
                <Button className="mt-6" onClick={openCreate}>
                  <Plus className="w-4 h-4 mr-1.5" aria-hidden="true" />
                  {t('empty.action')}
                </Button>
              )}
            </div>
          )
        ) : (
          <div className="mt-6 grid grid-cols-1 gap-5 md:grid-cols-2 lg:grid-cols-3">
            {visible.map((ws) => (
              <WorkspaceCard
                key={ws.id}
                workspace={ws}
                isOwner={ws.ownerId === user?.id}
                role={ws.members?.find((m) => m.userId === user?.id)?.role}
                labels={{
                  open: t('open'),
                  properties: t('properties', { count: ws._count.properties }),
                  members: t('members', { count: ws._count.members }),
                  owner: t('owner'),
                  edit: t('actions.edit'),
                  remove: t('actions.delete'),
                  planLocked: t('planLocked'),
                  planLockedNote: t('planLockedNote'),
                  disabledNote: t('disabledNote'),
                  leave: t('actions.leave'),
                }}
                roleLabel={(role) => (isRole(role) ? t(`roles.${role}`) : role)}
                onEdit={() => openEdit(ws)}
                onRemove={() => remove(ws)}
                onLeave={() => setLeaving(ws)}
              />
            ))}
          </div>
        )}

        {/* The owner's workspaces deleted in the last 30 days, to restore. */}
        <RecentlyDeleted kind="workspace" reloadKey={deletedVersion} />
      </div>

      <Modal isOpen={leaving !== null} onClose={() => setLeaving(null)} size="sm" title={t('leave.title', { name: leaving?.name ?? '' })}>
        <ModalHeader onClose={() => setLeaving(null)}>
          <h2 className="text-lg font-semibold text-fg">{t('leave.title', { name: leaving?.name ?? '' })}</h2>
        </ModalHeader>
        <ModalBody>
          <p className="text-body text-fg/80">{t('leave.text')}</p>
        </ModalBody>
        <ModalFooter>
          <Button variant="outline" onClick={() => setLeaving(null)}>
            {t('form.cancel')}
          </Button>
          <Button variant="danger" onClick={leave} isLoading={leaveBusy}>
            {t('leave.confirm')}
          </Button>
        </ModalFooter>
      </Modal>

      <Modal isOpen={declining !== null} onClose={() => setDeclining(null)} size="sm" title={t('invitations.declineTitle', { name: declining?.workspace.name ?? '' })}>
        <ModalHeader onClose={() => setDeclining(null)}>
          <h2 className="text-lg font-semibold text-fg">{t('invitations.declineTitle', { name: declining?.workspace.name ?? '' })}</h2>
        </ModalHeader>
        <ModalBody>
          <p className="text-body text-fg/80">{t('invitations.declineText')}</p>
        </ModalBody>
        <ModalFooter>
          <Button variant="outline" onClick={() => setDeclining(null)}>
            {t('form.cancel')}
          </Button>
          <Button variant="danger" onClick={() => declining && answerInvitation(declining, false)} isLoading={answering !== null}>
            {t('invitations.declineConfirm')}
          </Button>
        </ModalFooter>
      </Modal>

      <DeleteWorkspaceDialog
        workspaceId={deleting?.id ?? null}
        workspaceName={deleting?.name}
        open={deleting !== null}
        onClose={() => setDeleting(null)}
        onDeleted={removed}
      />

      <WorkspaceFormModal
        open={createOpen}
        editing={editing}
        form={form}
        error={formError}
        saving={saving}
        onFormChange={setForm}
        onClose={closeForm}
        onSubmit={submit}
      />
    </>
  )
}

function Count({ value }: { value: number }) {
  return <span className="ml-1.5 text-xs text-muted tabular-nums">{value}</span>
}

interface WorkspaceRowProps {
  workspace: Workspace
  isOwner: boolean
  role?: string
  labels: {
    open: string
    properties: string
    members: string
    owner: string
    edit: string
    remove: string
    planLocked: string
    planLockedNote: string
    disabledNote: string
    leave: string
  }
  roleLabel: (role: string) => string
  onEdit: () => void
  onRemove: () => void
  onLeave: () => void
}

/** One workspace card: logo/initials, name, role badge, description, counts, actions. */
function WorkspaceCard({ workspace, isOwner, role, labels, roleLabel, onEdit, onRemove, onLeave }: WorkspaceRowProps) {
  // Locked out (over the plan, or by an admin): listed, not openable.
  const locked = workspace.planLocked || workspace.disabled
  const initials = workspace.name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0]?.toUpperCase() ?? '')
    .join('') || 'DS'

  const menuTrigger = (
    <button
      type="button"
      aria-label={labels.edit}
      aria-haspopup="menu"
      className="w-8 h-8 rounded-ctl flex items-center justify-center text-muted hover:text-fg hover:bg-fg/5 transition-colors duration-160 focus:outline-none focus-visible:ring-2 focus-visible:ring-acc"
    >
      <MoreVertical className="w-4 h-4" aria-hidden="true" />
    </button>
  )

  return (
    <div
      className={cn(
        'group relative flex flex-col justify-between rounded-2xl border border-line bg-panel p-5 transition-all duration-160',
        locked ? 'opacity-80' : 'hover:border-acc/40 hover:shadow-sm'
      )}
    >
      <div>
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <div className="flex h-11 w-11 shrink-0 items-center justify-center overflow-hidden rounded-xl border border-line bg-acc/10 text-sm font-semibold text-acc">
              {workspace.logo ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={workspace.logo} alt={workspace.name} className="h-full w-full object-cover" />
              ) : (
                initials
              )}
            </div>
            <div className="min-w-0">
              {locked ? (
                <p className="text-body font-semibold text-muted truncate">{workspace.name}</p>
              ) : (
                <Link
                  href={routes.workspace(workspace.slug)}
                  className="block text-body font-semibold text-fg truncate hover:text-acc rounded-ctl focus:outline-none focus-visible:ring-2 focus-visible:ring-acc"
                >
                  {workspace.name}
                </Link>
              )}
              <div className="mt-1 flex flex-wrap items-center gap-1.5">
                <span className="rounded-md bg-plain-soft px-2 py-0.5 text-[11px] font-medium text-plain">
                  {isOwner ? labels.owner : role ? roleLabel(role) : ''}
                </span>
                {locked && (
                  <span className="rounded-md bg-err-soft px-2 py-0.5 text-[11px] font-medium text-err">
                    {labels.planLocked}
                  </span>
                )}
              </div>
            </div>
          </div>

          <div className="shrink-0">
            {isOwner ? (
              <Dropdown align="right" trigger={menuTrigger} className="min-w-[180px]">
                <DropdownItem onClick={onEdit} icon={<Pencil className="w-4 h-4" />}>
                  {labels.edit}
                </DropdownItem>
                <DropdownDivider />
                <DropdownItem onClick={onRemove} danger icon={<Trash2 className="w-4 h-4" />}>
                  {labels.remove}
                </DropdownItem>
              </Dropdown>
            ) : (
              <Dropdown align="right" trigger={menuTrigger} className="min-w-[180px]">
                <DropdownItem onClick={onLeave} danger icon={<LogOut className="w-4 h-4" />}>
                  {labels.leave}
                </DropdownItem>
              </Dropdown>
            )}
          </div>
        </div>

        {locked ? (
          <p className="mt-3 rounded-lg bg-err-soft/50 px-3 py-2 text-xs text-err">
            {workspace.disabled ? labels.disabledNote : labels.planLockedNote}
          </p>
        ) : workspace.description ? (
          <p className="mt-3 text-small text-muted line-clamp-2 min-h-[2.5rem]">{workspace.description}</p>
        ) : (
          <p className="mt-3 text-xs text-muted/70 font-mono truncate">/{workspace.slug}</p>
        )}

        <div className="mt-4 flex items-center gap-2.5">
          <div className="flex flex-1 items-center gap-2 rounded-xl border border-line/70 bg-page/60 px-3 py-2">
            <Building2 className="h-4 w-4 text-acc shrink-0" aria-hidden="true" />
            <span className="text-xs font-medium text-fg tabular-nums truncate">{labels.properties}</span>
          </div>
          <div className="flex flex-1 items-center gap-2 rounded-xl border border-line/70 bg-page/60 px-3 py-2">
            <Users className="h-4 w-4 text-muted shrink-0" aria-hidden="true" />
            <span className="text-xs font-medium text-fg tabular-nums truncate">{labels.members}</span>
          </div>
        </div>
      </div>

      {!locked && (
        <div className="mt-4 flex items-center justify-between gap-2 border-t border-line pt-3.5">
          <span className="text-[11px] text-muted font-mono truncate">/{workspace.slug}</span>
          <Link
            href={routes.workspace(workspace.slug)}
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
      )}
    </div>
  )
}

interface WorkspaceFormModalProps {
  open: boolean
  editing: Workspace | null
  form: typeof emptyForm
  error: string
  saving: boolean
  onFormChange: React.Dispatch<React.SetStateAction<typeof emptyForm>>
  onClose: () => void
  onSubmit: (event: React.FormEvent) => void
}

const BUSINESS_TYPE_ICONS: Record<BusinessType, React.ComponentType<{ className?: string }>> = {
  boutique_hotel: Hotel,
  resort: Palmtree,
  homestay: Home,
}

function WorkspaceFormModal({
  open,
  editing,
  form,
  error,
  saving,
  onFormChange,
  onClose,
  onSubmit,
}: WorkspaceFormModalProps) {
  const t = useTranslations('workspaces')
  const locale = useLocale()
  const propertyTypeOptions = React.useMemo(() => getPropertyTypeOptions(locale), [locale])
  const [uploadError, setUploadError] = React.useState('')
  const [logoUploading, setLogoUploading] = React.useState(false)
  const [dpaAccepted, setDpaAccepted] = React.useState(false)
  const uploadProblem = useUploadProblemText()

  const canSubmitCreate =
    form.name.trim().length >= 2 &&
    Boolean(form.provinceCode) &&
    Boolean(form.wardCode) &&
    form.address.trim().length >= 5 &&
    form.phone.trim().length >= 8 &&
    dpaAccepted

  return (
    <Modal
      isOpen={open}
      onClose={onClose}
      size="lg"
      title={editing ? t('form.editTitle') : 'Tạo khách sạn & doanh nghiệp của bạn'}
    >
      <form
        onSubmit={onSubmit}
        onChange={() => setUploadError('')}
        className="flex flex-col min-h-0"
      >
        <ModalHeader onClose={onClose}>
          <div className="flex items-center gap-3 pr-4">
            <div className="w-9 h-9 rounded-xl bg-primary/10 text-primary flex items-center justify-center border border-primary/20 shrink-0">
              <Building2 className="w-4 h-4" />
            </div>
            <div>
              <h2 className="text-base font-bold text-fg">
                {editing ? t('form.editTitle') : 'Bắt đầu với khách sạn của bạn'}
              </h2>
              {!editing && (
                <p className="text-xs text-muted">
                  Chỉ cần điền 1 biểu mẫu duy nhất — hệ thống sẽ tự tạo Doanh nghiệp của bạn cùng tên.
                </p>
              )}
            </div>
          </div>
        </ModalHeader>

        <ModalBody className="space-y-4">
          {(error || uploadError) && (
            <Alert variant="destructive">
              <AlertDescription>{error || uploadError}</AlertDescription>
            </Alert>
          )}

          {!editing ? (
            <div className="space-y-4">
              <Input
                label="Tên khách sạn / cơ sở"
                required
                value={form.name}
                placeholder="VD: Mái Ngói Boutique Hội An"
                onChange={(e) => onFormChange({ ...form, name: e.target.value })}
              />

              <Select
                label="Loại hình"
                options={propertyTypeOptions}
                value={form.propertyType}
                onChange={(e) =>
                  onFormChange({ ...form, propertyType: e.target.value as PropertyTypeValue })
                }
              />

              <ProvinceWardFields
                value={{ provinceCode: form.provinceCode, wardCode: form.wardCode }}
                onChange={(place) => onFormChange({ ...form, ...place })}
                required
                wardRequired
                className="grid grid-cols-1 md:grid-cols-2 gap-3.5"
              />

              <Input
                label="Địa chỉ cụ thể"
                required
                value={form.address}
                placeholder="VD: 12 Trần Phú"
                icon={<MapPin className="w-3.5 h-3.5" />}
                onChange={(e) => onFormChange({ ...form, address: e.target.value })}
              />

              <Input
                label="Số điện thoại liên hệ"
                required
                value={form.phone}
                placeholder="VD: 0905123456"
                icon={<Phone className="w-3.5 h-3.5" />}
                onChange={(e) => onFormChange({ ...form, phone: e.target.value })}
              />

              <div className="p-3 rounded-xl border border-line bg-raised/30">
                <label className="flex items-start gap-2.5 text-xs text-fg/85 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={dpaAccepted}
                    onChange={(e) => setDpaAccepted(e.target.checked)}
                    required
                    className="mt-0.5 h-4 w-4 rounded border-line accent-acc"
                  />
                  <span className="leading-relaxed">
                    Tôi đồng ý với{' '}
                    <a
                      href="/dpa"
                      target="_blank"
                      rel="noopener noreferrer"
                      className="text-acc underline font-medium"
                    >
                      Thỏa thuận xử lý dữ liệu cá nhân (DPA)
                    </a>{' '}
                    theo Luật Bảo vệ dữ liệu cá nhân 91/2025/QH15. <span className="text-err">*</span>
                  </span>
                </label>
              </div>
            </div>
          ) : (
            <>
              {/* Nhóm 1: Thương hiệu & Logo */}
              <div className="p-4 rounded-xl bg-raised/50 border border-line space-y-4">
                <div className="flex items-center gap-4">
                  <div className="relative flex h-16 w-16 shrink-0 items-center justify-center overflow-hidden rounded-2xl border border-dashed border-line bg-panel shadow-2xs">
                    {form.logo ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img src={form.logo} alt={t('form.logoAlt')} className="h-full w-full object-cover" />
                    ) : (
                      <Building2 className="h-6 w-6 text-muted" aria-hidden="true" />
                    )}
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <label
                        htmlFor="workspace-logo"
                        className="inline-flex items-center gap-1.5 rounded-xl border border-line bg-panel hover:bg-raised px-3 h-8 text-xs font-semibold text-fg cursor-pointer transition-colors"
                      >
                        <Upload className="w-3.5 h-3.5 text-muted" />
                        <span>{logoUploading ? t('form.logoUploading') : t('form.logoUpload')}</span>
                      </label>
                      <input
                        id="workspace-logo"
                        type="file"
                        accept="image/png,image/jpeg,image/webp"
                        className="sr-only"
                        disabled={logoUploading}
                        onChange={async (e) => {
                          const file = e.target.files?.[0]
                          e.target.value = ''
                          if (!file) return
                          setUploadError('')
                          setLogoUploading(true)
                          try {
                            const url = await uploadPhoto(file, { workspaceId: editing.id }, 512)
                            onFormChange((current) => ({ ...current, logo: url }))
                          } catch (err) {
                            setUploadError(uploadProblem(err))
                          } finally {
                            setLogoUploading(false)
                          }
                        }}
                      />
                      {form.logo && (
                        <button
                          type="button"
                          onClick={() => onFormChange({ ...form, logo: null })}
                          className="rounded-xl px-2.5 h-8 text-xs font-medium text-err hover:bg-err-soft transition-colors"
                        >
                          {t('form.logoRemove')}
                        </button>
                      )}
                    </div>
                    <p className="mt-1.5 text-[11px] text-muted">{t('form.logoHint')}</p>
                  </div>
                </div>

                <Input
                  label={t('form.name')}
                  required
                  value={form.name}
                  placeholder={t('form.namePlaceholder')}
                  onChange={(e) => onFormChange({ ...form, name: e.target.value })}
                />
              </div>

              {/* Nhóm 2: Loại hình kinh doanh */}
              <fieldset className="space-y-2">
                <legend className="text-small font-medium text-fg mb-1.5">{t('form.businessType')}</legend>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                  {BUSINESS_TYPES.map((value) => {
                    const Icon = BUSINESS_TYPE_ICONS[value]
                    const active = form.businessType === value
                    return (
                      <label
                        key={value}
                        className={cn(
                          'flex items-center gap-2.5 rounded-xl border px-3.5 py-2.5 cursor-pointer transition-all',
                          active
                            ? 'bg-acc-soft border-acc/50 text-acc shadow-2xs font-semibold'
                            : 'bg-raised/40 border-line text-fg/85 hover:bg-raised hover:border-fg/20'
                        )}
                      >
                        <input
                          type="radio"
                          name="business-type"
                          value={value}
                          checked={active}
                          onChange={() => onFormChange({ ...form, businessType: value })}
                          className="sr-only"
                        />
                        <Icon className={cn('w-4 h-4 shrink-0', active ? 'text-acc' : 'text-muted')} />
                        <span className="text-xs sm:text-small truncate">{t(`form.businessTypes.${value}`)}</span>
                      </label>
                    )
                  })}
                </div>
              </fieldset>

              {/* Nhóm 3: Tiền tệ, Múi giờ & Mô tả */}
              <div className="p-4 rounded-xl bg-raised/50 border border-line space-y-4">
                <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-muted">
                  <Globe className="w-3.5 h-3.5 text-primary" />
                  <span>Khu vực & Mô tả</span>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                  <Select
                    label={t('form.currency')}
                    options={CURRENCIES.map((value) => ({ value, label: t(`form.currencies.${value}`) }))}
                    value={form.currency}
                    onChange={(e) => onFormChange({ ...form, currency: e.target.value })}
                  />
                  <Select
                    label={t('form.timezone')}
                    options={TIMEZONES.map(({ value, key }) => ({ value, label: t(`form.timezones.${key}`) }))}
                    value={form.timezone}
                    onChange={(e) => onFormChange({ ...form, timezone: e.target.value })}
                  />
                </div>

                <Textarea
                  label={t('form.description')}
                  rows={2}
                  value={form.description}
                  placeholder={t('form.descriptionPlaceholder')}
                  onChange={(e) => onFormChange({ ...form, description: e.target.value.slice(0, 500) })}
                />
              </div>
            </>
          )}
        </ModalBody>

        <ModalFooter>
          <Button type="button" variant="outline" onClick={onClose}>
            {t('form.cancel')}
          </Button>
          <Button
            type="submit"
            isLoading={saving}
            disabled={editing ? !form.name.trim() : !canSubmitCreate}
          >
            {editing ? t('form.editSubmit') : 'Tạo khách sạn ngay'}
          </Button>
        </ModalFooter>
      </form>
    </Modal>
  )
}