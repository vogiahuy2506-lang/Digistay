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
} from 'lucide-react'
import {
  Modal,
  ModalHeader,
  ModalBody,
  Button,
  Input,
  Badge,
} from '@/components/ui'
import { toast } from '@/components/ui/toast'
import { TwoFactorCard } from '@/app/(dashboard)/profile/two-factor-card'
import { prepareImage, UploadClientError } from '@/lib/media/upload-client'
import { apiError } from '@/lib/i18n/api-errors'
import { cn } from '@/lib/utils'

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

interface AccountProfileModalProps {
  isOpen: boolean
  onClose: () => void
}

export function AccountProfileModal({ isOpen, onClose }: AccountProfileModalProps) {
  const router = useRouter()
  const fileInputRef = React.useRef<HTMLInputElement>(null)
  const [activeTab, setActiveTab] = React.useState<'info' | 'security' | 'privacy'>('info')
  const [loading, setLoading] = React.useState(false)
  const [saving, setSaving] = React.useState(false)
  const [uploadingAvatar, setUploadingAvatar] = React.useState(false)
  const [profile, setProfile] = React.useState<UserProfileData | null>(null)
  const [name, setName] = React.useState('')
  const [phone, setPhone] = React.useState('')

  // Password form
  const [currentPassword, setCurrentPassword] = React.useState('')
  const [newPassword, setNewPassword] = React.useState('')
  const [confirmPassword, setConfirmPassword] = React.useState('')
  const [showPwd, setShowPwd] = React.useState(false)
  const [changingPwd, setChangingPwd] = React.useState(false)

  const loadProfile = React.useCallback(async () => {
    setLoading(true)
    try {
      const res = await fetch('/api/users/me')
      const json = await res.json().catch(() => null)
      if (res.ok && json?.success && json.data) {
        setProfile(json.data)
        setName(json.data.name || '')
        setPhone(json.data.phone || '')
      }
    } catch {
      // ignore
    } finally {
      setLoading(false)
    }
  }, [])

  React.useEffect(() => {
    if (isOpen) {
      void loadProfile()
    }
  }, [isOpen, loadProfile])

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

  const tabBtn = (id: 'info' | 'security' | 'privacy', label: string) => (
    <button
      type="button"
      onClick={() => setActiveTab(id)}
      className={cn(
        'px-3.5 py-2 text-xs font-semibold rounded-lg transition-colors',
        activeTab === id
          ? 'bg-panel text-acc shadow-xs'
          : 'text-muted hover:text-fg'
      )}
    >
      {label}
    </button>
  )

  return (
    <Modal isOpen={isOpen} onClose={onClose} size="lg" title="Thông tin tài khoản">
      <ModalHeader onClose={onClose}>
        <div className="flex items-center gap-2.5">
          <User className="w-5 h-5 text-acc" />
          <div>
            <h2 className="text-base font-bold text-fg">Thông tin tài khoản</h2>
            <p className="text-xs text-muted">
              Quản lý hồ sơ cá nhân, mật khẩu, bảo mật 2 lớp (2FA) và quyền riêng tư.
            </p>
          </div>
        </div>
      </ModalHeader>

      <ModalBody className="space-y-4">
        <div className="flex gap-1 p-1 rounded-xl bg-fg/5 w-fit">
          {tabBtn('info', 'Hồ sơ cá nhân')}
          {tabBtn('security', 'Mật khẩu & 2FA')}
          {tabBtn('privacy', 'Quyền riêng tư')}
        </div>

        {loading ? (
          <div className="py-12 flex items-center justify-center text-muted text-sm gap-2">
            <Loader2 className="w-4 h-4 animate-spin" />
            <span>Đang tải thông tin tài khoản...</span>
          </div>
        ) : (
          <>
            {activeTab === 'info' && (
              <form onSubmit={handleSaveProfile} className="space-y-4">
                <div className="flex items-center gap-4 p-3.5 rounded-xl border border-line bg-raised/30">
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
              <div className="space-y-5">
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
              <div className="space-y-4">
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
          </>
        )}
      </ModalBody>
    </Modal>
  )
}
