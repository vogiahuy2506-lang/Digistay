'use client'

import * as React from 'react'
import { useRouter } from 'next/navigation'
import { useTranslations } from 'next-intl'
import { Card, CardHeader, CardTitle, CardContent, Button, Input, Loading, Select, Textarea } from '@/components/ui'
import {
  Settings, Building2, Bell, Shield, Users,
  Mail, Save, Upload,
} from 'lucide-react'
import { cn } from '@/lib/utils'
import Image from 'next/image'
import { uploadPhoto } from '@/lib/media/upload-client'
import { useUploadProblemText } from '@/components/ui/photo-upload'
import { apiError } from '@/lib/i18n/api-errors'
import { BUSINESS_TYPES, CURRENCIES, TIMEZONES, type BusinessType, workspaceSettingsOf } from '@/app/(dashboard)/workspaces/options'
import {
  ADVANCED_MODULE_META,
  parseSidebarMode,
  type AdvancedModuleKey,
  type SidebarModePref,
} from '@/lib/sidebar-mode'
import { DeleteWorkspaceZone } from '@/components/deletion/delete-workspace-dialog'
import { NoAccess } from '@/components/payment/no-access'

interface WorkspaceSettings {
  id: string
  name: string
  slug: string
  description: string | null
  logo: string | null
  domain: string | null
  settings: {
    currency?: string
    timezone?: string
    businessType?: string
    notifications?: {
      newBookingEmail?: boolean
    }
  }
  owner: {
    id: string
    name: string | null
    email: string
  }
  _count: {
    properties: number
    members: number
  }
}

export interface WorkspaceSettingsPanelProps {
  workspaceId: string
  workspaceName?: string
  inModal?: boolean
  /** Explicit permission override (e.g. from WorkspaceContext on standalone page). */
  allowed?: boolean
  onSaved?: () => void
}

export function WorkspaceSettingsPanel({
  workspaceId,
  workspaceName,
  inModal = false,
  allowed = true,
  onSaved,
}: WorkspaceSettingsPanelProps) {
  const t = useTranslations('dash.workspace')
  const uploadProblem = useUploadProblemText()
  const tc = useTranslations('dash.common')
  const router = useRouter()
  const tw = useTranslations('workspaces')
  const currencies = CURRENCIES.map((value) => ({ value, label: tw(`form.currencies.${value}`) }))
  const timezones = TIMEZONES.map(({ value, key }) => ({ value, label: tw(`form.timezones.${key}`) }))
  const businessTypes = BUSINESS_TYPES.map((value) => ({ value, label: tw(`form.businessTypes.${value}`) }))

  const [settings, setSettings] = React.useState<WorkspaceSettings | null>(null)
  const [isLoading, setIsLoading] = React.useState(true)
  const [forbidden, setForbidden] = React.useState(false)
  const [isSaving, setIsSaving] = React.useState(false)
  const [error, setError] = React.useState('')
  const [success, setSuccess] = React.useState('')
  const [activeTab, setActiveTab] = React.useState('general')
  const [sidebarMode, setSidebarMode] = React.useState<SidebarModePref>({
    smallHotelMode: true,
    enabledModules: [],
  })
  const [savingSidebarMode, setSavingSidebarMode] = React.useState(false)
  const [savingNotifications, setSavingNotifications] = React.useState(false)

  const [formData, setFormData] = React.useState({
    name: '',
    description: '',
    logo: null as string | null,
    ...workspaceSettingsOf(null),
  })

  const fetchSettings = React.useCallback(async () => {
    if (!workspaceId) return
    setIsLoading(true)
    setForbidden(false)
    setError('')
    try {
      const res = await fetch(`/api/workspaces/${workspaceId}`, { cache: 'no-store' })
      if (res.status === 403) {
        setForbidden(true)
        return
      }
      const data = await res.json().catch(() => null)
      if (data?.success && data.data) {
        setSettings(data.data)
        const ws = data.data
        setFormData({
          name: ws.name,
          description: ws.description || '',
          logo: ws.logo || null,
          ...workspaceSettingsOf(ws.settings),
        })
        setSidebarMode(parseSidebarMode(ws.settings))
      } else {
        setError(apiError(data?.error) || t('errors.generic'))
      }
    } catch {
      setError(t('errors.generic'))
    } finally {
      setIsLoading(false)
    }
  }, [workspaceId, t])

  React.useEffect(() => {
    if (allowed && workspaceId) {
      void fetchSettings()
    }
  }, [allowed, workspaceId, fetchSettings])

  const newBookingEmail = settings?.settings?.notifications?.newBookingEmail !== false
  const saveNewBookingEmail = async (on: boolean) => {
    if (!workspaceId) return
    setSavingNotifications(true)
    setError('')
    setSuccess('')
    try {
      const res = await fetch(`/api/workspaces/${workspaceId}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ newBookingEmail: on }),
      })
      const data = await res.json().catch(() => null)
      if (!res.ok || !data?.success) {
        setError(apiError(data?.error) || t('settings.notifications.saveError'))
        return
      }
      setSettings(data.data)
      setSuccess(on ? t('settings.notifications.savedOn') : t('settings.notifications.savedOff'))
    } finally {
      setSavingNotifications(false)
    }
  }

  const updateSidebarModePref = async (next: SidebarModePref) => {
    if (!workspaceId) return
    setSavingSidebarMode(true)
    setError('')
    setSuccess('')
    setSidebarMode(next)
    try {
      const res = await fetch(`/api/workspaces/${workspaceId}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          smallHotelMode: next.smallHotelMode,
          enabledModules: next.enabledModules,
        }),
      })
      const data = await res.json().catch(() => null)
      if (!res.ok || !data?.success) {
        setError(apiError(data?.error) || t('settings.saveFailed'))
        return
      }
      setSuccess(
        next.smallHotelMode
          ? 'Đã cập nhật Chế độ Khách sạn nhỏ cho thanh bên.'
          : 'Đã tắt Chế độ Khách sạn nhỏ (hiện đầy đủ các mục).'
      )
      router.refresh()
      onSaved?.()
    } finally {
      setSavingSidebarMode(false)
    }
  }

  const toggleModule = (key: AdvancedModuleKey) => {
    const exists = sidebarMode.enabledModules.includes(key)
    const nextModules = exists
      ? sidebarMode.enabledModules.filter((k) => k !== key)
      : [...sidebarMode.enabledModules, key]
    void updateSidebarModePref({
      ...sidebarMode,
      enabledModules: nextModules,
    })
  }

  const handleSave = async () => {
    if (!workspaceId) return
    setIsSaving(true)
    setError('')
    setSuccess('')

    try {
      const res = await fetch(`/api/workspaces/${workspaceId}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: formData.name.trim(),
          description: formData.description,
          logo: formData.logo,
          currency: formData.currency,
          timezone: formData.timezone,
          businessType: formData.businessType,
        }),
      })

      if (!res.ok) {
        const data = await res.json().catch(() => ({}))
        throw new Error(apiError(data.error) || t('settings.saveFailed'))
      }

      setSuccess(t('settings.saved'))
      await fetchSettings()
      router.refresh()
      onSaved?.()
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : t('errors.generic'))
    } finally {
      setIsSaving(false)
    }
  }

  const handleLogoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    e.target.value = ''
    if (!file || !workspaceId) return
    setError('')
    try {
      const url = await uploadPhoto(file, { workspaceId }, 512)
      setFormData((prev) => ({ ...prev, logo: url }))
      setSuccess(t('settings.logoUploaded'))
    } catch (err) {
      setError(uploadProblem(err))
    }
  }

  if (!allowed || forbidden) return <NoAccess title={t('settings.title')} inPage />
  if (isLoading) return <Loading className="py-16" />

  const tabClass = (tab: string) =>
    cn(
      'flex shrink-0 items-center gap-2 rounded-md px-3.5 py-2 text-xs sm:text-sm font-medium transition',
      activeTab === tab ? 'bg-panel text-acc shadow-sm' : 'text-muted hover:text-fg'
    )

  const displayName = settings?.name || workspaceName || ''

  return (
    <div className="space-y-5">
      {success && (
        <div role="status" className="p-3 rounded-lg bg-ok-soft border border-ok/30 text-ok text-sm">
          {success}
        </div>
      )}
      {error && (
        <div role="alert" className="p-3 rounded-lg bg-err-soft border border-err/30 text-err text-sm">
          {error}
        </div>
      )}

      {/* Sub-tabs */}
      <div className="flex w-fit max-w-full gap-1 overflow-x-auto rounded-lg bg-fg/5 p-1">
        <button type="button" aria-pressed={activeTab === 'general'} onClick={() => setActiveTab('general')} className={tabClass('general')}>
          <Settings className="w-4 h-4" aria-hidden="true" />
          {t('settings.tabs.general')}
        </button>
        <button type="button" aria-pressed={activeTab === 'notifications'} onClick={() => setActiveTab('notifications')} className={tabClass('notifications')}>
          <Bell className="w-4 h-4" aria-hidden="true" />
          {t('settings.tabs.notifications')}
        </button>
        <button type="button" aria-pressed={activeTab === 'security'} onClick={() => setActiveTab('security')} className={tabClass('security')}>
          <Shield className="w-4 h-4" aria-hidden="true" />
          {t('settings.tabs.security')}
        </button>
      </div>

      {activeTab === 'general' && (
        <div className="space-y-5">
          <div className={cn('grid gap-5', inModal ? 'lg:grid-cols-2 lg:items-start' : 'xl:grid-cols-2 xl:items-start')}>
            <Card>
              <CardHeader>
                <CardTitle>{t('settings.general.basicInfo')}</CardTitle>
              </CardHeader>
              <CardContent className="space-y-4">
                <div>
                  <label className="block text-sm font-medium text-fg mb-2">
                    {t('settings.general.logo')}
                  </label>
                  <div className="flex items-center gap-4">
                    <div className="w-16 h-16 rounded-xl border-2 border-dashed border-line flex items-center justify-center overflow-hidden bg-fg/[0.03] shrink-0">
                      {formData.logo ? (
                        <Image
                          src={formData.logo}
                          alt="Logo"
                          width={64}
                          height={64}
                          className="object-contain"
                        />
                      ) : (
                        <Building2 className="w-7 h-7 text-muted" />
                      )}
                    </div>
                    <div>
                      <input
                        type="file"
                        id={`logo-upload-${workspaceId}`}
                        accept="image/png,image/jpeg,image/webp"
                        className="hidden"
                        onChange={handleLogoUpload}
                      />
                      <label
                        htmlFor={`logo-upload-${workspaceId}`}
                        className="inline-flex items-center gap-2 px-3 py-1.5 bg-panel border border-line rounded-lg text-xs sm:text-sm font-medium text-fg hover:bg-fg/[0.03] cursor-pointer"
                      >
                        <Upload className="w-3.5 h-3.5" />
                        {t('logo.upload')}
                      </label>
                      <p className="text-xs text-muted mt-1">{t('settings.general.logoHint')}</p>
                    </div>
                  </div>
                </div>

                <Input
                  label={t('settings.general.name')}
                  value={formData.name}
                  onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                  placeholder={t('settings.general.namePlaceholder')}
                  required
                />

                <Textarea
                  label={t('settings.general.description')}
                  value={formData.description}
                  onChange={(e) => setFormData({ ...formData, description: e.target.value })}
                  placeholder={t('settings.general.descriptionPlaceholder')}
                  rows={3}
                />
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle>{t('settings.general.regional')}</CardTitle>
              </CardHeader>
              <CardContent className="space-y-4">
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <Select
                    label={t('defaultCurrency')}
                    options={currencies}
                    value={formData.currency}
                    onChange={(e) => setFormData({ ...formData, currency: e.target.value })}
                  />

                  <Select
                    label={t('settings.general.timezone')}
                    options={timezones}
                    value={formData.timezone}
                    onChange={(e) => setFormData({ ...formData, timezone: e.target.value })}
                  />
                </div>

                <Select
                  label={tw('form.businessType')}
                  options={businessTypes}
                  value={formData.businessType}
                  onChange={(e) => setFormData({ ...formData, businessType: e.target.value as BusinessType })}
                />
              </CardContent>
            </Card>
          </div>

          <Card>
            <CardHeader>
              <CardTitle>Chế độ Khách sạn nhỏ &amp; mục hiển thị trên thanh bên</CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="flex items-start justify-between gap-4">
                <div className="space-y-1">
                  <p className="text-sm font-medium text-fg">Chế độ Khách sạn nhỏ (dưới 20 phòng)</p>
                  <p className="text-xs text-muted">
                    Ẩn bớt các mục nâng cao chưa cần ngay để thanh bên gọn nhẹ. Bạn có thể tắt chế độ này hoặc bật lại từng mục bên dưới bất kỳ lúc nào.
                  </p>
                </div>
                <button
                  type="button"
                  role="switch"
                  aria-checked={sidebarMode.smallHotelMode}
                  aria-label="Chế độ Khách sạn nhỏ"
                  disabled={savingSidebarMode}
                  onClick={() =>
                    void updateSidebarModePref({
                      ...sidebarMode,
                      smallHotelMode: !sidebarMode.smallHotelMode,
                    })
                  }
                  className={cn(
                    'relative inline-flex h-6 w-11 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-acc disabled:opacity-50',
                    sidebarMode.smallHotelMode ? 'bg-acc' : 'bg-fg/20'
                  )}
                >
                  <span
                    className={cn(
                      'pointer-events-none inline-block h-5 w-5 rounded-full bg-white shadow-sm transition-transform',
                      sidebarMode.smallHotelMode ? 'translate-x-5' : 'translate-x-0'
                    )}
                  />
                </button>
              </div>

              {sidebarMode.smallHotelMode && (
                <div className="pt-3 border-t border-line space-y-2.5">
                  <p className="text-xs font-semibold text-muted uppercase tracking-wider">
                    Bật thêm mục nâng cao khi cần
                  </p>
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
                    {ADVANCED_MODULE_META.map((mod) => {
                      const enabled = sidebarMode.enabledModules.includes(mod.key)
                      return (
                        <div
                          key={mod.key}
                          className="flex items-start justify-between gap-3 p-3 rounded-lg border border-line bg-raised/30"
                        >
                          <div className="min-w-0">
                            <p className="text-xs font-semibold text-fg">{mod.label}</p>
                            <p className="text-[11px] text-muted mt-0.5">{mod.hint}</p>
                          </div>
                          <button
                            type="button"
                            role="switch"
                            aria-checked={enabled}
                            aria-label={mod.label}
                            disabled={savingSidebarMode}
                            onClick={() => toggleModule(mod.key)}
                            className={cn(
                              'relative inline-flex h-5 w-9 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-acc disabled:opacity-50',
                              enabled ? 'bg-acc' : 'bg-fg/20'
                            )}
                          >
                            <span
                              className={cn(
                                'pointer-events-none inline-block h-4 w-4 rounded-full bg-white shadow-sm transition-transform',
                                enabled ? 'translate-x-4' : 'translate-x-0'
                              )}
                            />
                          </button>
                        </div>
                      )
                    })}
                  </div>
                </div>
              )}
            </CardContent>
          </Card>

          <div className="flex justify-end">
            <Button onClick={handleSave} isLoading={isSaving}>
              <Save className="w-4 h-4 mr-2" />
              {tc('actions.saveChanges')}
            </Button>
          </div>
        </div>
      )}

      {activeTab === 'notifications' && (
        <Card>
          <CardHeader>
            <CardTitle>{t('settings.notifications.title')}</CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <p className="text-sm text-muted mb-4">
              {t('settings.notifications.intro')}
            </p>

            <label className="flex items-center justify-between gap-4 p-4 bg-fg/[0.03] rounded-lg cursor-pointer">
              <span className="flex items-center gap-3">
                <Mail className="w-5 h-5 shrink-0 text-muted" aria-hidden="true" />
                <span>
                  <span className="block font-medium text-fg">{t('settings.notifications.newBookingEmail')}</span>
                  <span className="block text-sm text-muted">{t('settings.notifications.newBookingEmailText')}</span>
                </span>
              </span>
              <span className="relative inline-flex shrink-0 items-center">
                <input
                  type="checkbox"
                  role="switch"
                  className="sr-only peer"
                  checked={newBookingEmail}
                  disabled={savingNotifications}
                  onChange={(e) => saveNewBookingEmail(e.target.checked)}
                />
                <span aria-hidden="true" className="w-11 h-6 bg-fg/10 peer-focus:outline-none peer-focus-visible:ring-4 peer-focus-visible:ring-acc rounded-full peer peer-checked:after:translate-x-full rtl:peer-checked:after:-translate-x-full peer-checked:after:border-on-ink after:content-[''] after:absolute after:top-[2px] after:start-[2px] after:bg-panel after:border-line after:border after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-ink peer-disabled:opacity-60"></span>
              </span>
            </label>
            <p className="text-sm text-muted">{t('settings.notifications.bellNote')}</p>
          </CardContent>
        </Card>
      )}

      {activeTab === 'security' && (
        <div className="space-y-5">
          <Card>
            <CardHeader>
              <CardTitle>{t('settings.security.title')}</CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="p-4 bg-fg/[0.03] rounded-lg">
                <div className="flex items-center gap-3 mb-2">
                  <Shield className="w-5 h-5 text-acc" />
                  <p className="font-medium text-fg">{t('settings.security.owner')}</p>
                </div>
                <p className="text-sm text-muted ml-8">
                  {settings?.owner.name || tc('shell.user')} ({settings?.owner.email})
                </p>
              </div>

              <div className="p-4 bg-fg/[0.03] rounded-lg">
                <div className="flex items-center gap-3 mb-2">
                  <Users className="w-5 h-5 text-acc" />
                  <p className="font-medium text-fg">{tc('nav.members')}</p>
                </div>
                <p className="text-sm text-muted ml-8">
                  {t('memberCount', { count: settings?._count.members || 0 })}
                </p>
              </div>

              <div className="p-4 bg-fg/[0.03] rounded-lg">
                <div className="flex items-center gap-3 mb-2">
                  <Building2 className="w-5 h-5 text-acc" />
                  <p className="font-medium text-fg">{tc('nav.properties')}</p>
                </div>
                <p className="text-sm text-muted ml-8">
                  {t('settings.security.propertyCount', { count: settings?._count.properties || 0 })}
                </p>
              </div>
            </CardContent>
          </Card>

          <DeleteWorkspaceZone workspaceId={workspaceId} workspaceName={displayName} />
        </div>
      )}
    </div>
  )
}
