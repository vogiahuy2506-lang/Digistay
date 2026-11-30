'use client'

import * as React from 'react'
import { useRouter } from 'next/navigation'
import { useTranslations } from 'next-intl'
import {
  Building2,
  Hotel,
  Home,
  Palmtree,
  UtensilsCrossed,
  Castle,
  BedDouble,
  Globe,
  MapPin,
  Phone,
  Mail,
  Sparkles,
} from 'lucide-react'
import {
  Modal,
  ModalHeader,
  ModalBody,
  ModalFooter,
  Button,
  Input,
  Textarea,
  Alert,
  AlertDescription,
} from '@/components/ui'
import { ProvinceWardFields } from '@/components/address/province-ward-fields'
import { finishSlugInput, onNameTyped, onSlugTyped } from '@/app/(dashboard)/workspaces/slug-input'
import { routes } from '@/lib/utils/routes'
import { apiError } from '@/lib/i18n/api-errors'
import { cn } from '@/lib/utils'
import { PROPERTY_TYPES, type PropertyTypeValue } from '@/lib/properties/property-types'

const SUBDOMAIN_MAX = 50

const PROPERTY_TYPE_ICONS: Record<PropertyTypeValue, React.ComponentType<{ className?: string }>> = {
  HOTEL: Hotel,
  HOMESTAY: Home,
  RESORT: Palmtree,
  VILLA: Castle,
  MOTEL: BedDouble,
  RESTAURANT: UtensilsCrossed,
  OTHER: Building2,
}

const PROPERTY_TYPE_OPTIONS = PROPERTY_TYPES.map((value) => ({
  value,
  icon: PROPERTY_TYPE_ICONS[value],
}))

export interface CreatePropertyFormProps {
  workspaceId: string
  workspaceSlug: string
  onCancel?: () => void
  onSuccess?: (propertyId: string) => void
  inModal?: boolean
}

export function CreatePropertyForm({
  workspaceId,
  workspaceSlug,
  onCancel,
  onSuccess,
  inModal = false,
}: CreatePropertyFormProps) {
  const router = useRouter()
  const t = useTranslations('dash.property')
  const tc = useTranslations('dash.common')

  const [isCreating, setIsCreating] = React.useState(false)
  const [error, setError] = React.useState('')
  const [subdomainEdited, setSubdomainEdited] = React.useState(false)
  const [formData, setFormData] = React.useState({
    name: '',
    type: 'HOTEL',
    address: '',
    provinceCode: '',
    wardCode: '',
    phone: '',
    email: '',
    subdomain: '',
    description: '',
    checkInTime: '14:00',
    checkOutTime: '12:00',
  })

  // AI Quick-Fill ("Điền nhanh bằng AI") state
  const [showAiPanel, setShowAiPanel] = React.useState(false)
  const [aiRawText, setAiRawText] = React.useState('')
  const [isAiExtracting, setIsAiExtracting] = React.useState(false)
  const [aiError, setAiError] = React.useState('')
  const [aiDraft, setAiDraft] = React.useState<{
    description: string
    checkInTime: string
    checkOutTime: string
    amenities: { slug: string; name: string; selected: boolean }[]
    rooms: { name: string; maxOccupancy: number; weekdayPrice: number; selected: boolean }[]
  } | null>(null)
  const [approvedAmenitySlugs, setApprovedAmenitySlugs] = React.useState<string[]>([])
  const [approvedRooms, setApprovedRooms] = React.useState<
    { name: string; maxOccupancy: number; weekdayPrice: number }[]
  >([])
  const [dpaAccepted, setDpaAccepted] = React.useState(false)

  const handleRunAiAutofill = async () => {
    if (aiRawText.trim().length < 10) {
      setAiError('Vui lòng dán đoạn giới thiệu tối thiểu 10 ký tự.')
      return
    }
    setIsAiExtracting(true)
    setAiError('')
    try {
      const res = await fetch('/api/ai/property-autofill', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ text: aiRawText.trim() }),
      })
      const json = await res.json()
      if (!res.ok || !json.success) {
        setAiError(json.error || 'Không thể phân tích nội dung lúc này.')
        return
      }
      const d = json.data
      setAiDraft({
        description: d.description || '',
        checkInTime: d.checkInTime || '14:00',
        checkOutTime: d.checkOutTime || '12:00',
        amenities: (d.suggestedAmenities || []).map((a: { slug: string; name: string }) => ({
          ...a,
          selected: true,
        })),
        rooms: (d.suggestedRooms || []).map(
          (r: { name: string; maxOccupancy: number; weekdayPrice: number }) => ({
            ...r,
            selected: true,
          })
        ),
      })
    } catch {
      setAiError('Không thể kết nối máy chủ AI lúc này.')
    } finally {
      setIsAiExtracting(false)
    }
  }

  const handleApplyAiDraft = () => {
    if (!aiDraft) return
    setFormData((prev) => ({
      ...prev,
      description: aiDraft.description,
      checkInTime: aiDraft.checkInTime,
      checkOutTime: aiDraft.checkOutTime,
    }))
    setApprovedAmenitySlugs(aiDraft.amenities.filter((a) => a.selected).map((a) => a.slug))
    setApprovedRooms(
      aiDraft.rooms
        .filter((r) => r.selected && r.name.trim().length >= 2)
        .map((r) => ({
          name: r.name.trim(),
          maxOccupancy: r.maxOccupancy,
          weekdayPrice: r.weekdayPrice,
        }))
    )
    setShowAiPanel(false)
  }

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault()
    setIsCreating(true)
    setError('')

    try {
      const res = await fetch('/api/properties', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          workspaceId,
          ...formData,
          subdomain: finishSlugInput(formData.subdomain),
          approvedAmenitySlugs,
          approvedRooms,
          dpaAccepted,
        }),
      })
      const data = await res.json()
      if (!res.ok) {
        setError(apiError(data.error) || t('form.error'))
        return
      }
      const createdId = data.data.id as string
      if (onSuccess) {
        onSuccess(createdId)
      } else {
        router.push(routes.property(workspaceSlug, createdId))
      }
    } catch {
      setError(tc('states.error'))
    } finally {
      setIsCreating(false)
    }
  }

  const formContent = (
    <div className="space-y-5">
      {error && (
        <Alert variant="destructive">
          <AlertDescription>{error}</AlertDescription>
        </Alert>
      )}

      {/* AI Quick-Fill ("Điền nhanh bằng AI") */}
      <div className="p-4 rounded-xl border border-acc/30 bg-acc/5 space-y-3">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div>
            <p className="text-sm font-semibold text-fg flex items-center gap-1.5">
              <Sparkles className="w-4 h-4 text-acc" />
              Điền nhanh bằng AI
            </p>
            <p className="text-xs text-muted">
              Dán đoạn giới thiệu từ Fanpage, tờ rơi hoặc Google Maps — AI sẽ gợi ý mô tả, giờ nhận/trả phòng, tiện ích và hạng phòng để bạn duyệt.
            </p>
          </div>
          <Button
            type="button"
            size="sm"
            variant={showAiPanel ? 'outline' : 'primary'}
            className="text-xs shrink-0"
            onClick={() => setShowAiPanel((v) => !v)}
          >
            <Sparkles className="w-3.5 h-3.5 mr-1.5" />
            {showAiPanel ? 'Đóng khung AI' : 'Điền nhanh bằng AI'}
          </Button>
        </div>

        {(approvedAmenitySlugs.length > 0 || approvedRooms.length > 0) && !showAiPanel && (
          <div className="text-xs text-emerald-700 dark:text-emerald-300 bg-emerald-500/10 border border-emerald-500/20 rounded-lg px-3 py-2">
            Đã duyệt từ AI: {approvedAmenitySlugs.length} tiện ích, {approvedRooms.length} hạng phòng (sẽ lưu khi bạn bấm Tạo cơ sở).
          </div>
        )}

        {showAiPanel && (
          <div className="space-y-3 pt-2 border-t border-acc/20">
            <Textarea
              label="Dán đoạn giới thiệu khách sạn của bạn"
              placeholder="VD: Mái Ngói Boutique Hội An có hồ bơi ngoài trời, bữa sáng miễn phí, xe đạp dạo phố. Nhận phòng 14h00, trả phòng 12h00. Phòng Deluxe 850k/đêm cho 2 khách..."
              rows={4}
              value={aiRawText}
              onChange={(e) => setAiRawText(e.target.value)}
            />
            {aiError && <p className="text-xs text-err">{aiError}</p>}
            <div className="flex justify-end">
              <Button
                type="button"
                size="sm"
                onClick={handleRunAiAutofill}
                isLoading={isAiExtracting}
                className="text-xs"
              >
                Phân tích bằng AI
              </Button>
            </div>

            {aiDraft && (
              <div className="p-3.5 rounded-xl border border-line bg-panel space-y-3">
                <p className="text-xs font-semibold text-fg">
                  Xem trước &amp; duyệt thông tin AI gợi ý (không tự lưu nếu bạn bỏ chọn):
                </p>

                <Textarea
                  label="Mô tả gợi ý"
                  rows={3}
                  value={aiDraft.description}
                  onChange={(e) =>
                    setAiDraft({ ...aiDraft, description: e.target.value })
                  }
                />

                <div className="grid grid-cols-2 gap-3">
                  <Input
                    label="Giờ nhận phòng"
                    type="time"
                    value={aiDraft.checkInTime}
                    onChange={(e) =>
                      setAiDraft({ ...aiDraft, checkInTime: e.target.value })
                    }
                  />
                  <Input
                    label="Giờ trả phòng"
                    type="time"
                    value={aiDraft.checkOutTime}
                    onChange={(e) =>
                      setAiDraft({ ...aiDraft, checkOutTime: e.target.value })
                    }
                  />
                </div>

                {aiDraft.amenities.length > 0 && (
                  <div className="space-y-1.5">
                    <p className="text-xs font-medium text-fg">Tiện ích AI gợi ý từ mô tả:</p>
                    <div className="flex flex-wrap gap-2">
                      {aiDraft.amenities.map((am, idx) => (
                        <label
                          key={am.slug}
                          className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border border-line bg-raised/50 text-xs cursor-pointer"
                        >
                          <input
                            type="checkbox"
                            checked={am.selected}
                            onChange={(e) => {
                              const next = [...aiDraft.amenities]
                              next[idx] = { ...am, selected: e.target.checked }
                              setAiDraft({ ...aiDraft, amenities: next })
                            }}
                          />
                          <span>{am.name}</span>
                        </label>
                      ))}
                    </div>
                  </div>
                )}

                {aiDraft.rooms.length > 0 && (
                  <div className="space-y-1.5">
                    <p className="text-xs font-medium text-fg">Hạng phòng AI gợi ý:</p>
                    <div className="space-y-1.5">
                      {aiDraft.rooms.map((rm, idx) => (
                        <label
                          key={`${rm.name}-${idx}`}
                          className="flex items-center justify-between gap-2 px-3 py-2 rounded-lg border border-line bg-raised/50 text-xs cursor-pointer"
                        >
                          <span className="flex items-center gap-2">
                            <input
                              type="checkbox"
                              checked={rm.selected}
                              onChange={(e) => {
                                const next = [...aiDraft.rooms]
                                next[idx] = { ...rm, selected: e.target.checked }
                                setAiDraft({ ...aiDraft, rooms: next })
                              }}
                            />
                            <span className="font-medium text-fg">{rm.name}</span>
                            <span className="text-muted">({rm.maxOccupancy} khách)</span>
                          </span>
                          <span className="font-semibold text-fg">
                            {rm.weekdayPrice > 0
                              ? `${rm.weekdayPrice.toLocaleString('vi-VN')} ₫/đêm`
                              : 'Chưa có giá'}
                          </span>
                        </label>
                      ))}
                    </div>
                  </div>
                )}

                <div className="flex justify-end gap-2 pt-1">
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    onClick={() => setAiDraft(null)}
                    className="text-xs"
                  >
                    Bỏ qua
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    onClick={handleApplyAiDraft}
                    className="text-xs"
                  >
                    Áp dụng thông tin đã duyệt
                  </Button>
                </div>
              </div>
            )}
          </div>
        )}
      </div>

      {/* Section 1: Loại hình cơ sở */}
      <div className="space-y-2">
        <label className="block text-small font-medium text-fg">
          {t('form.type')} <span className="text-err">*</span>
        </label>
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
          {PROPERTY_TYPE_OPTIONS.map(({ value, icon: Icon }) => {
            const active = formData.type === value
            return (
              <button
                key={value}
                type="button"
                onClick={() => setFormData({ ...formData, type: value })}
                className={cn(
                  'flex items-center gap-2 px-3 py-2.5 rounded-xl border text-left transition-all text-xs font-medium',
                  active
                    ? 'bg-acc-soft border-acc/50 text-acc shadow-2xs font-semibold'
                    : 'bg-raised/40 border-line text-fg/80 hover:bg-raised hover:border-fg/20'
                )}
              >
                <Icon className={cn('w-4 h-4 shrink-0', active ? 'text-acc' : 'text-muted')} />
                <span className="truncate">{t(`types.${value}`)}</span>
              </button>
            )
          })}
        </div>
      </div>

      {/* Section 2: Tên & Website Subdomain */}
      <div className="p-4 rounded-xl bg-raised/50 border border-line space-y-4">
        <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-muted">
          <Globe className="w-3.5 h-3.5 text-primary" />
          <span>Thông tin định danh & Website trực tiếp</span>
        </div>

        <Input
          label={t('form.name')}
          placeholder={t('form.namePlaceholder')}
          value={formData.name}
          onChange={(e) => {
            const name = e.target.value
            const { slug } = onNameTyped(
              name,
              { slug: formData.subdomain, slugEdited: subdomainEdited },
              SUBDOMAIN_MAX
            )
            setFormData({ ...formData, name, subdomain: slug })
          }}
          required
        />

        <div className="space-y-1.5">
          <Input
            label={t('form.subdomain')}
            placeholder={t('form.subdomainPlaceholder')}
            value={formData.subdomain}
            onChange={(e) => {
              const { slug, slugEdited } = onSlugTyped(e.target.value, SUBDOMAIN_MAX)
              setSubdomainEdited(slugEdited)
              setFormData({ ...formData, subdomain: slug })
            }}
            onBlur={() =>
              setFormData({ ...formData, subdomain: finishSlugInput(formData.subdomain) })
            }
            required
          />
          <div className="flex items-center gap-2 px-3 py-1.5 rounded-lg bg-panel border border-line text-xs">
            <Sparkles className="w-3.5 h-3.5 text-primary shrink-0" />
            <span className="text-muted">Link website đặt phòng:</span>
            <span className="font-mono font-medium text-fg truncate">
              https://{formData.subdomain || 'ten-khach-san'}.digistay.vn
            </span>
          </div>
        </div>
      </div>

      {/* Section 3: Địa chỉ & Liên hệ */}
      <div className="p-4 rounded-xl bg-raised/50 border border-line space-y-4">
        <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-muted">
          <MapPin className="w-3.5 h-3.5 text-primary" />
          <span>Địa chỉ & Liên hệ lễ tân</span>
        </div>

        <ProvinceWardFields
          value={{ provinceCode: formData.provinceCode, wardCode: formData.wardCode }}
          onChange={(place) => setFormData({ ...formData, ...place })}
          required
          wardRequired
          className="grid grid-cols-1 md:grid-cols-2 gap-3.5"
        />

        <Input
          label={t('form.address')}
          placeholder={t('form.addressPlaceholder')}
          value={formData.address}
          onChange={(e) => setFormData({ ...formData, address: e.target.value })}
          required
        />

        <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
          <Input
            label={t('form.phone')}
            placeholder={t('new.phonePlaceholder')}
            value={formData.phone}
            onChange={(e) => setFormData({ ...formData, phone: e.target.value })}
            icon={<Phone className="w-3.5 h-3.5" />}
          />
          <Input
            label={t('form.email')}
            type="email"
            placeholder={t('form.emailPlaceholder')}
            value={formData.email}
            onChange={(e) => setFormData({ ...formData, email: e.target.value })}
            icon={<Mail className="w-3.5 h-3.5" />}
          />
        </div>

        <Textarea
          label={t('form.description')}
          placeholder={t('form.descriptionPlaceholder')}
          value={formData.description}
          onChange={(e) => setFormData({ ...formData, description: e.target.value })}
          rows={2}
        />
      </div>
      <div className="p-3.5 rounded-xl border border-line bg-raised/30">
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
            theo Luật Bảo vệ dữ liệu cá nhân 91/2025/QH15 (cơ sở là Bên kiểm soát dữ liệu, DIGISO là Bên xử lý dữ liệu). <span className="text-err">*</span>
          </span>
        </label>
      </div>
    </div>
  )

  if (inModal) {
    return (
      <form onSubmit={handleCreate} className="flex flex-col min-h-0">
        <ModalBody>{formContent}</ModalBody>
        <ModalFooter>
          <Button type="button" variant="outline" onClick={onCancel}>
            {tc('actions.cancel')}
          </Button>
          <Button type="submit" isLoading={isCreating} disabled={!formData.name.trim() || !dpaAccepted}>
            <Building2 className="w-4 h-4 mr-2" />
            {t('form.submit')}
          </Button>
        </ModalFooter>
      </form>
    )
  }

  return (
    <form onSubmit={handleCreate} className="space-y-5">
      {formContent}
      <div className="flex items-center gap-2 pt-2">
        <Button type="submit" isLoading={isCreating} disabled={!formData.name.trim()}>
          <Building2 className="w-4 h-4 mr-2" />
          {t('form.submit')}
        </Button>
        {onCancel && (
          <Button type="button" variant="outline" onClick={onCancel}>
            {tc('actions.cancel')}
          </Button>
        )}
      </div>
    </form>
  )
}

export interface CreatePropertyModalProps {
  isOpen: boolean
  onClose: () => void
  workspaceId: string
  workspaceSlug: string
  workspaceName: string
}

export function CreatePropertyModal({
  isOpen,
  onClose,
  workspaceId,
  workspaceSlug,
  workspaceName,
}: CreatePropertyModalProps) {
  const router = useRouter()
  const t = useTranslations('dash.property')

  return (
    <Modal isOpen={isOpen} onClose={onClose} size="xl" title={t('new.title')}>
      <ModalHeader onClose={onClose}>
        <div className="flex items-center gap-3 pr-4">
          <div className="w-9 h-9 rounded-xl bg-primary/10 text-primary flex items-center justify-center border border-primary/20 shrink-0">
            <Building2 className="w-4 h-4" />
          </div>
          <div>
            <h2 className="text-base font-bold text-fg">{t('new.title')}</h2>
            <p className="text-xs text-muted">{t('new.description', { workspace: workspaceName })}</p>
          </div>
        </div>
      </ModalHeader>

      <CreatePropertyForm
        workspaceId={workspaceId}
        workspaceSlug={workspaceSlug}
        onCancel={onClose}
        onSuccess={(createdId) => {
          onClose()
          router.push(routes.property(workspaceSlug, createdId))
        }}
        inModal
      />
    </Modal>
  )
}
