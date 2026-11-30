'use client'

import * as React from 'react'
import { useRouter } from 'next/navigation'
import { signOut } from 'next-auth/react'
import {
  User,
  Mail,
  Phone,
  Camera,
  Save,
  Lock,
  Shield,
  LogOut,
  Check,
  Loader2,
  Eye,
  EyeOff,
  Building2,
  Users,
  CreditCard,
  Settings,
  ArrowRight,
} from 'lucide-react'
import {
  Modal,
  ModalHeader,
  Button,
  Input,
  Badge,
} from '@/components/ui'
import { toast } from '@/components/ui/toast'
import { TwoFactorCard } from '@/app/(dashboard)/profile/two-factor-card'
import { prepareImage, UploadClientError } from '@/lib/media/upload-client'
import { apiError } from '@/lib/i18n/api-errors'
import { cn } from '@/lib/utils'
import { routes } from '@/lib/utils/routes'
import { WorkspaceSettingsPanel } from '@/components/workspace/workspace-settings-panel'
import { MembersPanel } from '@/components/workspace/members-panel'
import { BillingPanel } from '@/components/workspace/billing-panel'

export type AccountModalTab =
  | 'info'
  | 'security'
  | 'billing'
  | 'privacy'
  | 'workspace'
  | 'members'

interface UserProfileData {
  id: string
  name: string | null
  email: string
  image: string | null
  phone: string | null
  role: string
  createdAt: string
  termsAcceptedAt?: string | null
}

interface WorkspaceOption {
  id: string
  name: string
  slug: string
  isOwner: boolean
}

interface AccountProfileModalProps {
  isOpen: boolean
  onClose: () => void
  defaultTab?: AccountModalTab
  defaultWorkspaceId?: string
}

export function AccountProfileModal({
  isOpen,
  onClose,
  defaultTab = 'info',
  defaultWorkspaceId,
}: AccountProfileModalProps) {
  const router = useRouter()
  const fileInputRef = React.useRef<HTMLInputElement>(null)
  const [activeTab, setActiveTab] = React.useState<AccountModalTab>(defaultTab)
  const [loading, setLoading] = React.useState(false)
  const [saving, setSaving] = React.useState(false)
  const [uploadingAvatar, setUploadingAvatar] = React.useState(false)
  const [profile, setProfile] = React.useState<UserProfileData | null>(null)
  const [name, setName] = React.useState('')
  const [phone, setPhone] = React.useState('')

  // Workspaces for workspace-level tabs (Cài đặt Doanh nghiệp, Thành viên, Gói & Thanh toán)
  const [workspaces, setWorkspaces] = React.useState<WorkspaceOption[]>([])
  const [selectedWorkspaceId, setSelectedWorkspaceId] = React.useState<string>(defaultWorkspaceId ?? '')

  // Password form
  const [currentPassword, setCurrentPassword] = React.useState('')
  const [newPassword, setNewPassword] = React.useState('')
  const [confirmPassword, setConfirmPassword] = React.useState('')
  const [showPwd, setShowPwd] = React.useState(false)
  const [changingPwd, setChangingPwd] = React.useState(false)

  React.useEffect(() => {
    if (isOpen) {
      setActiveTab(defaultTab)
      if (defaultWorkspaceId) {
        setSelectedWorkspaceId(defaultWorkspaceId)
      }
    }
  }, [isOpen, defaultTab, defaultWorkspaceId])

  const loadData = React.useCallback(async () => {
    setLoading(true)
    try {
      const [meRes, wsRes] = await Promise.all([
        fetch('/api/users/me', { cache: 'no-store' }),
        fetch('/api/workspaces', { cache: 'no-store' }),
      ])
      const [meJson, wsJson] = await Promise.all([
        meRes.json().catch(() => null),
        wsRes.json().catch(() => null),
      ])
      const userId = meJson?.data?.id as string | undefined
      if (meRes.ok && meJson?.success && meJson.data) {
        setProfile(meJson.data)
        setName(meJson.data.name || '')
        setPhone(meJson.data.phone || '')
      }
      if (wsRes.ok && wsJson?.success && Array.isArray(wsJson.data)) {
        const list: WorkspaceOption[] = wsJson.data.map(
          (w: { id: string; name: string; slug: string; ownerId?: string }) => ({
            id: w.id,
            name: w.name,
            slug: w.slug,
            isOwner: Boolean(userId && w.ownerId === userId),
          })
        )
        setWorkspaces(list)
        setSelectedWorkspaceId((prev) => {
          const preferred = defaultWorkspaceId || prev
          if (preferred && list.some((w) => w.id === preferred)) return preferred
          return list[0]?.id ?? ''
        })
      }
    } catch {
      // ignore
    } finally {
      setLoading(false)
    }
  }, [defaultWorkspaceId])

  React.useEffect(() => {
    if (isOpen) {
      void loadData()
    }
  }, [isOpen, loadData])

  const selectedWorkspace = React.useMemo(
    () => workspaces.find((w) => w.id === selectedWorkspaceId) ?? workspaces[0] ?? null,
    [workspaces, selectedWorkspaceId]
  )

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!name.trim()) {
      toast.error('Vui lòng nhập họ tên')
      return
    }
    setSaving(true)
    try {
      const res = await fetch('/api/users/me', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name: name.trim(), phone: phone.trim() || null }),
      })
      const json = await res.json().catch(() => null)
      if (!res.ok || !json?.success) {
        toast.error(apiError(json?.error) || 'Không thể cập nhật thông tin')
        return
      }
      setProfile(json.data)
      router.refresh()
      toast.success('Đã cập nhật thông tin tài khoản')
    } finally {
      setSaving(false)
    }
  }

  const handleAvatarChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    e.target.value = ''
    if (!file) return
    setUploadingAvatar(true)
    try {
      const dataUrl = await prepareImage(file, 512)
      const res = await fetch('/api/users/me/avatar', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ image: dataUrl }),
      })
      const json = await res.json().catch(() => null)
      if (!res.ok || !json?.success) {
        toast.error(apiError(json?.error) || 'Không thể tải ảnh đại diện')
        return
      }
      setProfile((prev) => (prev ? { ...prev, image: json.data.image } : prev))
      router.refresh()
      toast.success('Đã cập nhật ảnh đại diện')
    } catch (err) {
      if (err instanceof UploadClientError) {
        toast.error('Ảnh không hợp lệ hoặc quá lớn (tối đa 10MB)')
      } else {
        toast.error('Không thể tải ảnh đại diện')
      }
    } finally {
      setUploadingAvatar(false)
    }
  }

  const handleChangePassword = async (e: React.FormEvent) => {
    e.preventDefault()
    if (newPassword.length < 8) {
      toast.error('Mật khẩu mới phải có ít nhất 8 ký tự')
      return
    }
    if (newPassword !== confirmPassword) {
      toast.error('Mật khẩu xác nhận không khớp')
      return
    }
    setChangingPwd(true)
    try {
      const res = await fetch('/api/users/me/change-password', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ currentPassword, newPassword }),
      })
      const json = await res.json().catch(() => null)
      if (!res.ok || !json?.success) {
        toast.error(apiError(json?.error) || 'Không thể đổi mật khẩu')
        return
      }
      toast.success('Đã đổi mật khẩu thành công')
      setCurrentPassword('')
      setNewPassword('')
      setConfirmPassword('')
    } finally {
      setChangingPwd(false)
    }
  }

  const navItems: {
    id: AccountModalTab
    label: string
    icon: React.ReactNode
    group: 'account' | 'workspace'
  }[] = [
    { id: 'info', label: 'Hồ sơ cá nhân', icon: <User className="w-4 h-4 shrink-0" />, group: 'account' },
    { id: 'security', label: 'Mật khẩu & 2FA', icon: <Lock className="w-4 h-4 shrink-0" />, group: 'account' },
    { id: 'billing', label: 'Gói & thanh toán', icon: <CreditCard className="w-4 h-4 shrink-0" />, group: 'account' },
    { id: 'privacy', label: 'Quyền riêng tư', icon: <Shield className="w-4 h-4 shrink-0" />, group: 'account' },
    ...(workspaces.length > 0
      ? [
          { id: 'workspace' as const, label: 'Cài đặt Doanh nghiệp', icon: <Settings className="w-4 h-4 shrink-0" />, group: 'workspace' as const },
          { id: 'members' as const, label: 'Thành viên & Phân quyền', icon: <Users className="w-4 h-4 shrink-0" />, group: 'workspace' as const },
        ]
      : []),
  ]

  const ownedWorkspaces = workspaces.filter((w) => w.isOwner)
  const invitedWorkspaces = workspaces.filter((w) => !w.isOwner)
  const isWorkspaceTab = activeTab === 'workspace' || activeTab === 'members'

  const renderWorkspaceSelect = (className?: string) => (
    <select
      aria-label="Chọn doanh nghiệp"
      value={selectedWorkspace?.id || ''}
      onChange={(e) => setSelectedWorkspaceId(e.target.value)}
      className={cn(
        'w-full h-9 rounded-ctl border border-line bg-panel px-2.5 text-xs sm:text-sm font-medium text-fg focus:outline-none focus-visible:ring-2 focus-visible:ring-acc',
        className
      )}
    >
      {ownedWorkspaces.length > 0 && (
        <optgroup label="Doanh nghiệp của tôi">
          {ownedWorkspaces.map((w) => (
            <option key={w.id} value={w.id}>
              {w.name}
            </option>
          ))}
        </optgroup>
      )}
      {invitedWorkspaces.length > 0 && (
        <optgroup label="Doanh nghiệp được mời">
          {invitedWorkspaces.map((w) => (
            <option key={w.id} value={w.id}>
              {w.name}
            </option>
          ))}
        </optgroup>
      )}
    </select>
  )

  const renderNavBtn = (item: (typeof navItems)[number]) => (
    <button
      key={item.id}
      type="button"
      onClick={() => setActiveTab(item.id)}
      className={cn(
        'w-full flex items-center gap-2.5 px-3 py-2 rounded-lg text-xs sm:text-sm font-medium transition-colors text-left',
        activeTab === item.id
          ? 'bg-acc-soft text-acc'
          : 'text-fg/80 hover:bg-fg/5 hover:text-fg'
      )}
    >
      <span className={activeTab === item.id ? 'text-acc' : 'text-muted'}>{item.icon}</span>
      <span className="truncate">{item.label}</span>
    </button>
  )

  return (
    <Modal isOpen={isOpen} onClose={onClose} size="full" title="Cài đặt Tài khoản & Hệ thống">
      <ModalHeader onClose={onClose}>
        <div className="flex items-center gap-2.5">
          <User className="w-5 h-5 text-acc shrink-0" />
          <div className="min-w-0">
            <h2 className="text-base font-bold text-fg truncate">Cài đặt Tài khoản &amp; Hệ thống</h2>
            <p className="text-xs text-muted truncate">
              Quản lý hồ sơ cá nhân, bảo mật, thành viên, gói dịch vụ và cài đặt từng doanh nghiệp.
            </p>
          </div>
        </div>
      </ModalHeader>

      <div className="flex flex-col md:flex-row flex-1 min-h-0 overflow-hidden md:h-[78vh]">
        {/* Desktop left navigation */}
        <aside className="hidden md:flex w-60 shrink-0 flex-col justify-between border-r border-line bg-page/50 p-3.5 overflow-y-auto">
          <div className="space-y-5">
            <div>
              <p className="px-3 pb-1.5 text-[11px] font-semibold uppercase tracking-wider text-muted">
                Tài khoản cá nhân
              </p>
              <div className="space-y-0.5">
                {navItems.filter((i) => i.group === 'account').map(renderNavBtn)}
              </div>
            </div>

            {workspaces.length > 0 && (
              <div>
                <p className="px-3 pb-1.5 text-[11px] font-semibold uppercase tracking-wider text-muted">
                  Quản trị Doanh nghiệp
                </p>
                <div className="px-1 pb-2.5">{renderWorkspaceSelect()}</div>
                <div className="space-y-0.5">
                  {navItems.filter((i) => i.group === 'workspace').map(renderNavBtn)}
                </div>
              </div>
            )}
          </div>

          <div className="pt-3 border-t border-line">
            <button
              type="button"
              onClick={() => void signOut({ callbackUrl: '/login' })}
              className="w-full flex items-center gap-2.5 px-3 py-2 rounded-lg text-xs font-medium text-err hover:bg-err-soft/50 transition-colors"
            >
              <LogOut className="w-4 h-4 shrink-0" />
              <span>Đăng xuất</span>
            </button>
          </div>
        </aside>

        {/* Mobile navigation */}
        <div className="md:hidden border-b border-line bg-page/50 px-3 py-2.5 space-y-2 shrink-0">
          <div className="flex gap-1.5 overflow-x-auto pb-0.5 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
            {navItems.map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => setActiveTab(item.id)}
                className={cn(
                  'inline-flex shrink-0 items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium transition-colors',
                  activeTab === item.id
                    ? 'bg-acc-soft text-acc'
                    : 'bg-panel border border-line text-muted hover:text-fg'
                )}
              >
                {item.icon}
                <span>{item.label}</span>
              </button>
            ))}
          </div>
          {isWorkspaceTab && workspaces.length > 0 && renderWorkspaceSelect()}
        </div>

        {/* Content pane */}
        <div className="flex-1 min-w-0 overflow-y-auto p-4 sm:p-6">
          {loading && !profile ? (
            <div className="py-16 flex items-center justify-center text-muted text-sm gap-2">
              <Loader2 className="w-4 h-4 animate-spin" />
              <span>Đang tải dữ liệu...</span>
            </div>
          ) : (
            <>
              {isWorkspaceTab && selectedWorkspace && (
                <div className="mb-5 space-y-2.5">
                  <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-line bg-page/70 px-4 py-2.5">
                    <div className="flex items-center gap-2 min-w-0">
                      <Building2 className="w-4 h-4 text-acc shrink-0" />
                      <span className="text-xs text-muted shrink-0">Đang thao tác:</span>
                      <span className="text-xs sm:text-sm font-semibold text-fg truncate">
                        {selectedWorkspace.name}
                      </span>
                      <Badge variant="secondary" className="text-[10px] shrink-0">
                        {selectedWorkspace.isOwner ? 'Doanh nghiệp của tôi' : 'Được mời'}
                      </Badge>
                    </div>
                    <div className="flex items-center gap-2">
                      {workspaces.length > 1 && (
                        <div className="w-48 hidden sm:block">{renderWorkspaceSelect()}</div>
                      )}
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        onClick={() => {
                          onClose()
                          router.push(routes.workspace(selectedWorkspace.slug))
                        }}
                      >
                        Mở doanh nghiệp
                        <ArrowRight className="w-3.5 h-3.5 ml-1" />
                      </Button>
                    </div>
                  </div>
                  {!selectedWorkspace.isOwner && (
                    <div className="rounded-xl border border-info/30 bg-info-soft/40 px-4 py-2.5 text-xs text-fg/90">
                      Bạn đang tham gia doanh nghiệp này với tư cách thành viên được mời. Quyền chỉnh sửa cài đặt hoặc mời nhân viên phụ thuộc vào phân quyền do chủ doanh nghiệp cấp.
                    </div>
                  )}
                </div>
              )}

              {activeTab === 'info' && (
                <form onSubmit={handleSaveProfile} className="space-y-4 max-w-2xl">
                  <div className="flex items-center gap-4 p-4 rounded-xl border border-line bg-raised/30">
                    <div className="relative w-14 h-14 rounded-full overflow-hidden bg-acc/10 flex items-center justify-center shrink-0">
                      {profile?.image ? (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img src={profile.image} alt={profile.name || 'Avatar'} className="w-full h-full object-cover" />
                      ) : (
                        <User className="w-6 h-6 text-acc" />
                      )}
                    </div>
                    <div className="flex-1 min-w-0">
                      <p className="text-sm font-semibold text-fg truncate">
                        {profile?.name || profile?.email}
                      </p>
                      <p className="text-xs text-muted truncate">{profile?.email}</p>
                      <div className="flex items-center gap-2 mt-1.5">
                        <Badge variant="secondary" className="text-[11px]">
                          {profile?.role || 'USER'}
                        </Badge>
                        <button
                          type="button"
                          disabled={uploadingAvatar}
                          onClick={() => fileInputRef.current?.click()}
                          className="inline-flex items-center gap-1 text-xs text-acc hover:underline font-medium"
                        >
                          <Camera className="w-3.5 h-3.5" />
                          {uploadingAvatar ? 'Đang tải...' : 'Đổi ảnh đại diện'}
                        </button>
                        <input
                          ref={fileInputRef}
                          type="file"
                          accept="image/*"
                          className="sr-only"
                          onChange={handleAvatarChange}
                        />
                      </div>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                    <Input
                      label="Họ và tên"
                      required
                      value={name}
                      onChange={(e) => setName(e.target.value)}
                      placeholder="Nguyễn Văn A"
                    />
                    <Input
                      label="Số điện thoại"
                      value={phone}
                      onChange={(e) => setPhone(e.target.value)}
                      placeholder="0905123456"
                      icon={<Phone className="w-3.5 h-3.5" />}
                    />
                  </div>

                  <Input
                    label="Email đăng nhập"
                    value={profile?.email || ''}
                    disabled
                    icon={<Mail className="w-3.5 h-3.5" />}
                  />

                  {profile?.createdAt && (
                    <p className="text-xs text-muted">
                      Ngày tham gia:{' '}
                      {new Date(profile.createdAt).toLocaleDateString('vi-VN', {
                        timeZone: 'Asia/Ho_Chi_Minh',
                      })}
                    </p>
                  )}

                  <div className="flex justify-end pt-2">
                    <Button type="submit" isLoading={saving}>
                      <Save className="w-4 h-4 mr-1.5" />
                      Lưu thông tin
                    </Button>
                  </div>
                </form>
              )}

              {activeTab === 'security' && (
                <div className="space-y-5 max-w-2xl">
                  <form
                    onSubmit={handleChangePassword}
                    className="p-4 rounded-xl border border-line bg-raised/20 space-y-3"
                  >
                    <div className="flex items-center justify-between">
                      <p className="text-sm font-semibold text-fg flex items-center gap-1.5">
                        <Lock className="w-4 h-4 text-acc" />
                        Đổi mật khẩu
                      </p>
                      <button
                        type="button"
                        onClick={() => setShowPwd((v) => !v)}
                        className="text-xs text-muted hover:text-fg flex items-center gap-1"
                      >
                        {showPwd ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                        {showPwd ? 'Ẩn' : 'Hiện'}
                      </button>
                    </div>
                    <Input
                      label="Mật khẩu hiện tại"
                      type={showPwd ? 'text' : 'password'}
                      value={currentPassword}
                      onChange={(e) => setCurrentPassword(e.target.value)}
                      required
                    />
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <Input
                        label="Mật khẩu mới"
                        type={showPwd ? 'text' : 'password'}
                        value={newPassword}
                        onChange={(e) => setNewPassword(e.target.value)}
                        required
                      />
                      <Input
                        label="Nhập lại mật khẩu mới"
                        type={showPwd ? 'text' : 'password'}
                        value={confirmPassword}
                        onChange={(e) => setConfirmPassword(e.target.value)}
                        required
                      />
                    </div>
                    <div className="flex justify-end">
                      <Button type="submit" size="sm" isLoading={changingPwd}>
                        Cập nhật mật khẩu
                      </Button>
                    </div>
                  </form>

                  <TwoFactorCard />
                </div>
              )}

              {activeTab === 'privacy' && (
                <div className="space-y-4 max-w-2xl">
                  <div className="p-4 rounded-xl border border-line bg-raised/30 space-y-2.5 text-xs">
                    <p className="text-sm font-semibold text-fg flex items-center gap-1.5">
                      <Shield className="w-4 h-4 text-acc" />
                      Tuân thủ dữ liệu &amp; Pháp lý
                    </p>
                    <p className="text-muted flex items-center gap-1.5">
                      <Check className="w-3.5 h-3.5 text-emerald-500" />
                      {profile?.termsAcceptedAt
                        ? `Đã chấp thuận Điều khoản sử dụng ngày ${new Date(profile.termsAcceptedAt).toLocaleDateString('vi-VN')}.`
                        : 'Tài khoản hoạt động theo Điều khoản sử dụng và Chính sách bảo mật của Digistay.'}
                    </p>
                    <div className="flex flex-wrap gap-3 pt-1">
                      <a href="/privacy" target="_blank" rel="noopener noreferrer" className="text-acc underline">
                        Chính sách bảo mật
                      </a>
                      <a href="/dpa" target="_blank" rel="noopener noreferrer" className="text-acc underline">
                        Thỏa thuận xử lý dữ liệu (DPA)
                      </a>
                      <a href="/terms" target="_blank" rel="noopener noreferrer" className="text-acc underline">
                        Điều khoản sử dụng
                      </a>
                    </div>
                  </div>

                  <div className="flex items-center justify-between p-4 rounded-xl border border-line bg-panel">
                    <div>
                      <p className="text-sm font-medium text-fg">Phiên đăng nhập hiện tại</p>
                      <p className="text-xs text-muted">Đăng xuất khỏi thiết bị này.</p>
                    </div>
                    <Button
                      type="button"
                      variant="danger"
                      size="sm"
                      onClick={() => void signOut({ callbackUrl: '/login' })}
                    >
                      <LogOut className="w-4 h-4 mr-1.5" />
                      Đăng xuất
                    </Button>
                  </div>
                </div>
              )}

              {activeTab === 'workspace' && selectedWorkspace && (
                <WorkspaceSettingsPanel
                  key={selectedWorkspace.id}
                  workspaceId={selectedWorkspace.id}
                  workspaceName={selectedWorkspace.name}
                  inModal
                  onSaved={() => void loadData()}
                />
              )}

              {activeTab === 'members' && selectedWorkspace && (
                <MembersPanel
                  key={selectedWorkspace.id}
                  workspaceId={selectedWorkspace.id}
                  workspaceSlug={selectedWorkspace.slug}
                  inModal
                  onOpenBilling={() => setActiveTab('billing')}
                />
              )}

              {activeTab === 'billing' && (
                <BillingPanel
                  accountLevel
                  inModal
                  onNavigate={onClose}
                />
              )}
            </>
          )}
        </div>
      </div>
    </Modal>
  )
}
