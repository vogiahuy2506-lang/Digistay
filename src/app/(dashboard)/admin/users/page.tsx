'use client'

import * as React from 'react'
import {
  Badge,
  Button,
  Card,
  CardContent,
  Input,
  Loading,
  Modal,
  ModalBody,
  ModalFooter,
  ModalHeader,
  Select,
  toast,
} from '@/components/ui'
import {
  Building2,
  CreditCard,
  Lock,
  LockOpen,
  Search,
  ShieldOff,
  Users,
  Zap,
} from 'lucide-react'
import { apiError } from '@/lib/i18n/api-errors'
import { cn } from '@/lib/utils'

interface AdminUserRow {
  id: string
  name: string | null
  email: string
  phone: string | null
  role: string
  disabledAt: string | null
  disabledReason: string | null
  createdAt: string
  twoFactorEnabled: boolean
  plan: {
    planId: string
    trial: boolean
    state: string
    daysLeft: number
    periodEnd: string
  } | null
  _count: {
    ownedWorkspaces: number
    workspaceMembers: number
  }
}

export default function AdminUsersPage() {
  const [users, setUsers] = React.useState<AdminUserRow[]>([])
  const [total, setTotal] = React.useState(0)
  const [loading, setLoading] = React.useState(true)
  const [query, setQuery] = React.useState('')
  const [lockedOnly, setLockedOnly] = React.useState(false)

  // Modals
  const [planTarget, setPlanTarget] = React.useState<AdminUserRow | null>(null)
  const [planId, setPlanId] = React.useState<'starter' | 'growth' | 'business'>('growth')
  const [planTrial, setPlanTrial] = React.useState(false)
  const [planEnd, setPlanEnd] = React.useState(() => {
    const d = new Date(Date.now() + 30 * 86_400_000)
    return d.toISOString().slice(0, 10)
  })
  const [planNote, setPlanNote] = React.useState('')
  const [savingPlan, setSavingPlan] = React.useState(false)

  const [creditTarget, setCreditTarget] = React.useState<AdminUserRow | null>(null)
  const [bonusCredits, setBonusCredits] = React.useState(100)
  const [bonusNote, setBonusNote] = React.useState('')
  const [savingCredit, setSavingCredit] = React.useState(false)

  const load = React.useCallback(async () => {
    setLoading(true)
    try {
      const sp = new URLSearchParams()
      if (query.trim()) sp.set('q', query.trim())
      if (lockedOnly) sp.set('locked', '1')
      const res = await fetch(`/api/admin/users?${sp.toString()}`, { cache: 'no-store' })
      const json = await res.json().catch(() => null)
      if (res.ok && json?.success) {
        setUsers(json.data.items ?? [])
        setTotal(json.data.total ?? 0)
      }
    } finally {
      setLoading(false)
    }
  }, [query, lockedOnly])

  React.useEffect(() => {
    const timer = setTimeout(() => void load(), 200)
    return () => clearTimeout(timer)
  }, [load])

  const handleAssignPlan = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!planTarget) return
    setSavingPlan(true)
    try {
      const res = await fetch(`/api/admin/users/${planTarget.id}/plan`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          plan: planId,
          trial: planTrial,
          periodEnd: planEnd,
          note: planNote.trim(),
        }),
      })
      const json = await res.json().catch(() => null)
      if (!res.ok || !json?.success) {
        toast.error(apiError(json?.error) || 'Không thể cập nhật gói')
        return
      }
      toast.success(`Đã cập nhật gói ${planId.toUpperCase()} cho ${planTarget.email}`)
      setPlanTarget(null)
      setPlanNote('')
      void load()
    } finally {
      setSavingPlan(false)
    }
  }

  const handleGrantCredits = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!creditTarget) return
    setSavingCredit(true)
    try {
      const res = await fetch(`/api/admin/users/${creditTarget.id}/ai-credits`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ credits: bonusCredits, note: bonusNote.trim() }),
      })
      const json = await res.json().catch(() => null)
      if (!res.ok || !json?.success) {
        toast.error(apiError(json?.error) || 'Không thể cộng AI Credit')
        return
      }
      toast.success(`Đã cộng ${bonusCredits} AI Credit cho ${creditTarget.email}`)
      setCreditTarget(null)
      setBonusNote('')
    } finally {
      setSavingCredit(false)
    }
  }

  const handleToggleLock = async (user: AdminUserRow) => {
    const isLocked = Boolean(user.disabledAt)
    const reason = isLocked
      ? 'Mở khóa bởi SuperAdmin'
      : window.prompt(`Nhập lý do khóa tài khoản ${user.email}:`, 'Vi phạm chính sách nền tảng')
    if (!reason || reason.trim().length < 3) return
    const res = await fetch(`/api/admin/users/${user.id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action: isLocked ? 'unlock' : 'lock', reason: reason.trim() }),
    })
    const json = await res.json().catch(() => null)
    if (!res.ok || !json?.success) {
      toast.error(apiError(json?.error) || 'Thao tác thất bại')
      return
    }
    toast.success(isLocked ? `Đã mở khóa ${user.email}` : `Đã khóa ${user.email}`)
    void load()
  }

  const handleReset2fa = async (user: AdminUserRow) => {
    const reason = window.prompt(`Lý do tắt 2FA cho ${user.email} (đã xác minh qua SĐT/video):`, 'Khách mất thiết bị xác thực')
    if (!reason || reason.trim().length < 3) return
    const res = await fetch(`/api/admin/users/${user.id}/two-factor`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ verifiedVia: 'phone', note: reason.trim() }),
    })
    const json = await res.json().catch(() => null)
    if (!res.ok || !json?.success) {
      toast.error(apiError(json?.error) || 'Không thể reset 2FA')
      return
    }
    toast.success(`Đã tắt 2FA cho ${user.email}`)
    void load()
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-xl font-bold text-fg flex items-center gap-2">
            <Users className="w-5 h-5 text-primary" />
            Quản lý Tài khoản Người dùng
          </h1>
          <p className="text-xs text-muted mt-0.5">
            Tra cứu người dùng, gán gói cước cấp tài khoản, cấp thêm AI Credit, khóa/mở khóa và hỗ trợ 2FA ({total} tài khoản).
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="w-64">
            <Input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Tìm tên, email, SĐT..."
              icon={<Search className="w-4 h-4" />}
            />
          </div>
          <Button
            variant={lockedOnly ? 'primary' : 'outline'}
            size="sm"
            onClick={() => setLockedOnly((v) => !v)}
          >
            <Lock className="w-3.5 h-3.5 mr-1.5" />
            Đang bị khóa
          </Button>
        </div>
      </div>

      <Card className="border-line bg-panel overflow-hidden">
        <CardContent className="p-0">
          {loading ? (
            <Loading className="py-16" />
          ) : users.length === 0 ? (
            <p className="py-12 text-center text-sm text-muted">Không tìm thấy tài khoản nào phù hợp.</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[820px] text-xs">
                <thead>
                  <tr className="border-b border-line text-left text-muted bg-page/40">
                    <th className="px-4 py-3 font-medium">Tài khoản</th>
                    <th className="px-4 py-3 font-medium">Doanh nghiệp</th>
                    <th className="px-4 py-3 font-medium">Gói hiện tại</th>
                    <th className="px-4 py-3 font-medium">Trạng thái</th>
                    <th className="px-4 py-3 text-right font-medium">Thao tác</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-line">
                  {users.map((u) => (
                    <tr key={u.id} className="hover:bg-fg/[0.02]">
                      <td className="px-4 py-3">
                        <p className="font-semibold text-fg">{u.name || 'Chưa đặt tên'}</p>
                        <p className="text-muted">{u.email}</p>
                        {u.phone && <p className="text-[11px] text-muted">{u.phone}</p>}
                      </td>
                      <td className="px-4 py-3">
                        <div className="flex items-center gap-1.5 text-fg">
                          <Building2 className="w-3.5 h-3.5 text-acc" />
                          <span>{u._count.ownedWorkspaces} sở hữu</span>
                          <span className="text-muted">· {u._count.workspaceMembers} tham gia</span>
                        </div>
                      </td>
                      <td className="px-4 py-3">
                        {u.plan ? (
                          <div>
                            <Badge variant={u.plan.trial ? 'secondary' : 'success'}>
                              {u.plan.planId.toUpperCase()} {u.plan.trial ? '(Dùng thử)' : ''}
                            </Badge>
                            <p className="text-[11px] text-muted mt-1">
                              Còn {u.plan.daysLeft} ngày
                            </p>
                          </div>
                        ) : (
                          <span className="text-muted">Chưa có gói riêng (Nhân viên)</span>
                        )}
                      </td>
                      <td className="px-4 py-3">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <Badge variant={u.disabledAt ? 'danger' : 'success'}>
                            {u.disabledAt ? 'Đã khóa' : 'Hoạt động'}
                          </Badge>
                          {u.twoFactorEnabled && (
                            <Badge variant="info">2FA</Badge>
                          )}
                        </div>
                      </td>
                      <td className="px-4 py-3 text-right">
                        <div className="inline-flex items-center justify-end gap-1.5">
                          <Button
                            size="sm"
                            variant="outline"
                            onClick={() => {
                              setPlanTarget(u)
                              setPlanId((u.plan?.planId as 'starter' | 'growth' | 'business') || 'growth')
                              setPlanTrial(Boolean(u.plan?.trial))
                            }}
                          >
                            <CreditCard className="w-3.5 h-3.5 mr-1" />
                            Gói
                          </Button>
                          <Button
                            size="sm"
                            variant="outline"
                            onClick={() => {
                              setCreditTarget(u)
                              setBonusCredits(100)
                            }}
                          >
                            <Zap className="w-3.5 h-3.5 mr-1 text-acc" />
                            +AI
                          </Button>
                          {u.twoFactorEnabled && (
                            <Button
                              size="sm"
                              variant="outline"
                              onClick={() => void handleReset2fa(u)}
                              title="Tắt 2FA"
                            >
                              <ShieldOff className="w-3.5 h-3.5" />
                            </Button>
                          )}
                          <Button
                            size="sm"
                            variant={u.disabledAt ? 'outline' : 'danger-outline'}
                            onClick={() => void handleToggleLock(u)}
                            title={u.disabledAt ? 'Mở khóa' : 'Khóa tài khoản'}
                          >
                            {u.disabledAt ? <LockOpen className="w-3.5 h-3.5" /> : <Lock className="w-3.5 h-3.5" />}
                          </Button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </CardContent>
      </Card>

      {/* Assign Plan Modal */}
      <Modal isOpen={planTarget !== null} onClose={() => setPlanTarget(null)} size="md" title="Cập nhật gói tài khoản">
        <ModalHeader onClose={() => setPlanTarget(null)}>
          <h2 className="text-base font-bold text-fg">Gán gói cho {planTarget?.email}</h2>
        </ModalHeader>
        <form onSubmit={handleAssignPlan}>
          <ModalBody className="space-y-4">
            <Select
              label="Chọn gói dịch vụ"
              value={planId}
              onChange={(e) => setPlanId(e.target.value as 'starter' | 'growth' | 'business')}
              options={[
                { value: 'starter', label: 'Starter' },
                { value: 'growth', label: 'Growth' },
                { value: 'business', label: 'Business' },
              ]}
            />
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <Input
                label="Hiệu lực đến hết ngày"
                type="date"
                value={planEnd}
                onChange={(e) => setPlanEnd(e.target.value)}
                required
              />
              <label className="flex items-center gap-2 pt-6 text-xs font-medium text-fg cursor-pointer">
                <input
                  type="checkbox"
                  checked={planTrial}
                  onChange={(e) => setPlanTrial(e.target.checked)}
                  className={cn('h-4 w-4 rounded text-acc')}
                />
                Đánh dấu là gói Dùng thử (Trial)
              </label>
            </div>
            <Input
              label="Lý do điều chỉnh"
              value={planNote}
              onChange={(e) => setPlanNote(e.target.value)}
              placeholder="VD: Khách chuyển khoản trực tiếp / Tặng gói đối tác"
              required
            />
          </ModalBody>
          <ModalFooter>
            <Button type="button" variant="outline" onClick={() => setPlanTarget(null)}>Hủy</Button>
            <Button type="submit" isLoading={savingPlan}>Lưu gói</Button>
          </ModalFooter>
        </form>
      </Modal>

      {/* Grant Bonus AI Credits Modal */}
      <Modal isOpen={creditTarget !== null} onClose={() => setCreditTarget(null)} size="sm" title="Cộng AI Credit">
        <ModalHeader onClose={() => setCreditTarget(null)}>
          <h2 className="text-base font-bold text-fg">Cộng AI Credit cho {creditTarget?.email}</h2>
        </ModalHeader>
        <form onSubmit={handleGrantCredits}>
          <ModalBody className="space-y-4">
            <Input
              label="Số AI Credit cộng thêm trong tháng này"
              type="number"
              min={1}
              max={100000}
              value={String(bonusCredits)}
              onChange={(e) => setBonusCredits(parseInt(e.target.value, 10) || 1)}
              required
            />
            <Input
              label="Lý do"
              value={bonusNote}
              onChange={(e) => setBonusNote(e.target.value)}
              placeholder="VD: Tặng thêm credit cho khách hàng VIP"
              required
            />
          </ModalBody>
          <ModalFooter>
            <Button type="button" variant="outline" onClick={() => setCreditTarget(null)}>Hủy</Button>
            <Button type="submit" isLoading={savingCredit}>Cộng AI Credit</Button>
          </ModalFooter>
        </form>
      </Modal>
    </div>
  )
}
