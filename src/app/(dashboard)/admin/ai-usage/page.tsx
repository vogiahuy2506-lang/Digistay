'use client'

import * as React from 'react'
import {
  Button,
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  Input,
  Loading,
  Modal,
  ModalBody,
  ModalFooter,
  ModalHeader,
  toast,
} from '@/components/ui'
import { Activity, Sparkles, Users, Zap } from 'lucide-react'
import { apiError } from '@/lib/i18n/api-errors'

interface AiUsageResponse {
  summary: {
    totalCreditsConsumed: number
    totalBonusGranted: number
    totalRequests: number
    activeAccounts: number
  }
  byFeature: { feature: string; credits: number; requests: number }[]
  topConsumers: { userId: string; name: string | null; email: string; credits: number; requests: number }[]
}

const FEATURE_LABELS: Record<string, string> = {
  chatbot: 'AI Chatbot tư vấn',
  content_gen: 'Tạo nội dung & mô tả phòng',
  smart_pricing: 'Định giá thông minh AI',
  autofill: 'Điền nhanh thông tin cơ sở',
  photo_classify: 'Phân loại ảnh AI',
  website_ai: 'Thiết kế & Remix Website AI',
  admin_bonus: 'Credit thưởng từ SuperAdmin',
}

export default function AdminAiUsagePage() {
  const [data, setData] = React.useState<AiUsageResponse | null>(null)
  const [loading, setLoading] = React.useState(true)
  const [bonusUser, setBonusUser] = React.useState<{ userId: string; email: string } | null>(null)
  const [bonusCredits, setBonusCredits] = React.useState(100)
  const [bonusNote, setBonusNote] = React.useState('')
  const [saving, setSaving] = React.useState(false)

  const load = React.useCallback(async () => {
    setLoading(true)
    try {
      const res = await fetch('/api/admin/ai-usage', { cache: 'no-store' })
      const json = await res.json().catch(() => null)
      if (res.ok && json?.success) setData(json.data)
    } finally {
      setLoading(false)
    }
  }, [])

  React.useEffect(() => {
    void load()
  }, [load])

  const handleGrant = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!bonusUser) return
    setSaving(true)
    try {
      const res = await fetch(`/api/admin/users/${bonusUser.userId}/ai-credits`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ credits: bonusCredits, note: bonusNote.trim() }),
      })
      const json = await res.json().catch(() => null)
      if (!res.ok || !json?.success) {
        toast.error(apiError(json?.error) || 'Không thể cộng AI Credit')
        return
      }
      toast.success(`Đã cộng ${bonusCredits} AI Credit cho ${bonusUser.email}`)
      setBonusUser(null)
      setBonusNote('')
      void load()
    } finally {
      setSaving(false)
    }
  }

  if (loading || !data) return <Loading className="py-24" />

  const maxFeatureCredits = Math.max(
    1,
    ...data.byFeature.filter((f) => f.feature !== 'admin_bonus').map((f) => f.credits)
  )

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl font-bold text-fg flex items-center gap-2">
          <Zap className="w-5 h-5 text-primary" />
          Giám sát &amp; Điều phối AI Credit
        </h1>
        <p className="text-xs text-muted mt-0.5">
          Theo dõi lượt sử dụng Gemini AI trong tháng hiện tại theo từng tính năng và tài khoản tiêu thụ nhiều nhất.
        </p>
      </div>

      {/* KPIs */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <Card className="border-line bg-panel">
          <CardContent className="p-4 flex items-center justify-between">
            <div>
              <p className="text-xs text-muted">AI Credit đã tiêu thụ (tháng)</p>
              <p className="text-2xl font-bold text-fg tabular-nums mt-1">{data.summary.totalCreditsConsumed}</p>
            </div>
            <Sparkles className="w-8 h-8 text-acc/60" />
          </CardContent>
        </Card>
        <Card className="border-line bg-panel">
          <CardContent className="p-4 flex items-center justify-between">
            <div>
              <p className="text-xs text-muted">Tổng lượt gọi AI</p>
              <p className="text-2xl font-bold text-fg tabular-nums mt-1">{data.summary.totalRequests}</p>
            </div>
            <Activity className="w-8 h-8 text-emerald-500/60" />
          </CardContent>
        </Card>
        <Card className="border-line bg-panel">
          <CardContent className="p-4 flex items-center justify-between">
            <div>
              <p className="text-xs text-muted">Tài khoản đang dùng AI</p>
              <p className="text-2xl font-bold text-fg tabular-nums mt-1">{data.summary.activeAccounts}</p>
            </div>
            <Users className="w-8 h-8 text-blue-500/60" />
          </CardContent>
        </Card>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <Card className="border-line bg-panel">
          <CardHeader>
            <CardTitle>Phân bổ theo tính năng AI</CardTitle>
          </CardHeader>
          <CardContent className="space-y-3">
            {data.byFeature.filter((f) => f.feature !== 'admin_bonus').length === 0 ? (
              <p className="text-xs text-muted py-4">Chưa có lượt tiêu thụ AI nào trong tháng này.</p>
            ) : (
              data.byFeature
                .filter((f) => f.feature !== 'admin_bonus')
                .map((f) => (
                  <div key={f.feature} className="space-y-1">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-medium text-fg">{FEATURE_LABELS[f.feature] || f.feature}</span>
                      <span className="text-muted tabular-nums">{f.credits} credits ({f.requests} lượt)</span>
                    </div>
                    <div className="h-2 rounded-full bg-fg/10 overflow-hidden">
                      <div
                        className="h-full rounded-full bg-acc"
                        style={{ width: `${Math.min(100, (f.credits / maxFeatureCredits) * 100)}%` }}
                      />
                    </div>
                  </div>
                ))
            )}
          </CardContent>
        </Card>

        <Card className="border-line bg-panel">
          <CardHeader>
            <CardTitle>Top tài khoản tiêu thụ AI</CardTitle>
          </CardHeader>
          <CardContent className="p-0">
            {data.topConsumers.length === 0 ? (
              <p className="text-xs text-muted p-5">Chưa có dữ liệu.</p>
            ) : (
              <div className="divide-y divide-line">
                {data.topConsumers.map((u) => (
                  <div key={u.userId} className="flex items-center justify-between gap-3 px-5 py-3 text-xs">
                    <div className="min-w-0">
                      <p className="font-semibold text-fg truncate">{u.name || u.email}</p>
                      <p className="text-muted truncate">{u.email} · {u.requests} lượt gọi</p>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <span className="font-bold text-acc tabular-nums">{u.credits} cr</span>
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() => {
                          setBonusUser({ userId: u.userId, email: u.email })
                          setBonusCredits(100)
                        }}
                      >
                        +Credit
                      </Button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>
      </div>

      <Modal isOpen={bonusUser !== null} onClose={() => setBonusUser(null)} size="sm" title="Cộng AI Credit">
        <ModalHeader onClose={() => setBonusUser(null)}>
          <h2 className="text-base font-bold text-fg">Cộng AI Credit cho {bonusUser?.email}</h2>
        </ModalHeader>
        <form onSubmit={handleGrant}>
          <ModalBody className="space-y-4">
            <Input
              label="Số AI Credit cộng thêm"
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
              placeholder="VD: Hỗ trợ thêm credit cho khách"
              required
            />
          </ModalBody>
          <ModalFooter>
            <Button type="button" variant="outline" onClick={() => setBonusUser(null)}>Hủy</Button>
            <Button type="submit" isLoading={saving}>Xác nhận</Button>
          </ModalFooter>
        </form>
      </Modal>
    </div>
  )
}
