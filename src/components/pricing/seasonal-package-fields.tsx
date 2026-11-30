'use client'

import * as React from 'react'
import { Plus, Trash2, Sparkles, CalendarRange, Coffee, Percent } from 'lucide-react'
import { Button, Input, NumberInput } from '@/components/ui'
import type { SeasonalRateRule } from '@/lib/pricing/quote'

export interface SeasonalPackageValue {
  seasonalRates: SeasonalRateRule[]
  breakfastSurcharge: string
  longStayDiscountPercent: string
  longStayMinNights: string
}

interface SeasonalPackageFieldsProps {
  value: SeasonalPackageValue
  onChange: (next: SeasonalPackageValue) => void
  onOpenAiPricing?: () => void
}

const PRESETS: Omit<SeasonalRateRule, 'price'>[] = [
  { id: 'tet', name: 'Tết Nguyên Đán', startDate: '2027-02-05', endDate: '2027-02-12' },
  { id: '30-4', name: 'Lễ 30/4 - 1/5', startDate: '04-30', endDate: '05-01' },
  { id: '2-9', name: 'Quốc khánh 2/9', startDate: '09-02', endDate: '09-02' },
  { id: 'noel', name: 'Noel (24–25/12)', startDate: '12-24', endDate: '12-25' },
]

export function SeasonalPackageFields({
  value,
  onChange,
  onOpenAiPricing,
}: SeasonalPackageFieldsProps) {
  const addPreset = (preset?: Omit<SeasonalRateRule, 'price'>) => {
    const id = preset ? `${preset.id}-${Date.now()}` : `custom-${Date.now()}`
    const nextRule: SeasonalRateRule = preset
      ? { ...preset, id, price: 0 }
      : { id, name: 'Dịp lễ / Cao điểm', startDate: '01-01', endDate: '01-02', price: 0 }
    onChange({
      ...value,
      seasonalRates: [...value.seasonalRates, nextRule],
    })
  }

  const updateRule = (idx: number, patch: Partial<SeasonalRateRule>) => {
    const next = [...value.seasonalRates]
    next[idx] = { ...next[idx], ...patch }
    onChange({ ...value, seasonalRates: next })
  }

  const removeRule = (idx: number) => {
    onChange({
      ...value,
      seasonalRates: value.seasonalRates.filter((_, i) => i !== idx),
    })
  }

  return (
    <div className="space-y-4 pt-3 border-t border-line">
      {/* Giá theo mùa & ngày lễ */}
      <div className="space-y-2.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-1.5 text-sm font-semibold text-fg">
            <CalendarRange className="w-4 h-4 text-acc" />
            <span>Giá theo mùa &amp; ngày lễ (Tết, 30/4, 2/9, Noel...)</span>
          </div>
        </div>
        <p className="text-xs text-muted">
          Nhập giá mỗi đêm cho từng dịp lễ. Định dạng ngày: <code className="px-1 py-0.5 rounded bg-fg/5">MM-DD</code> (lặp lại hằng năm, VD <code className="px-1 py-0.5 rounded bg-fg/5">04-30</code>) hoặc <code className="px-1 py-0.5 rounded bg-fg/5">YYYY-MM-DD</code> (cho Tết Âm lịch từng năm).
        </p>

        <div className="flex flex-wrap gap-1.5">
          {PRESETS.map((p) => (
            <Button
              key={p.id}
              type="button"
              size="sm"
              variant="outline"
              className="text-xs h-7 px-2.5"
              onClick={() => addPreset(p)}
            >
              <Plus className="w-3 h-3 mr-1" />
              {p.name}
            </Button>
          ))}
          <Button
            type="button"
            size="sm"
            variant="ghost"
            className="text-xs h-7 px-2.5"
            onClick={() => addPreset()}
          >
            <Plus className="w-3 h-3 mr-1" />
            Dịp khác
          </Button>
        </div>

        {value.seasonalRates.length > 0 && (
          <div className="space-y-2">
            {value.seasonalRates.map((rule, idx) => (
              <div
                key={rule.id}
                className="grid grid-cols-1 sm:grid-cols-12 gap-2 p-2.5 rounded-lg border border-line bg-raised/40 items-end"
              >
                <div className="sm:col-span-4">
                  <Input
                    label="Tên dịp lễ"
                    value={rule.name}
                    onChange={(e) => updateRule(idx, { name: e.target.value })}
                  />
                </div>
                <div className="sm:col-span-2">
                  <Input
                    label="Từ ngày"
                    placeholder="04-30"
                    value={rule.startDate}
                    onChange={(e) => updateRule(idx, { startDate: e.target.value })}
                  />
                </div>
                <div className="sm:col-span-2">
                  <Input
                    label="Đến ngày"
                    placeholder="05-01"
                    value={rule.endDate}
                    onChange={(e) => updateRule(idx, { endDate: e.target.value })}
                  />
                </div>
                <div className="sm:col-span-3">
                  <NumberInput
                    label="Giá/đêm (₫)"
                    value={rule.price ? String(rule.price) : ''}
                    onValueChange={(v) => updateRule(idx, { price: v ? parseFloat(v) : 0 })}
                  />
                </div>
                <div className="sm:col-span-1 flex justify-end">
                  <button
                    type="button"
                    aria-label="Xóa dịp lễ"
                    onClick={() => removeRule(idx)}
                    className="p-2 rounded-lg text-err hover:bg-err-soft"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Gói giá & Ưu đãi ở dài ngày */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 p-3 rounded-xl border border-line bg-raised/30">
        <div>
          <label className="text-xs font-medium text-fg flex items-center gap-1 mb-1">
            <Coffee className="w-3.5 h-3.5 text-acc" />
            Phụ thu gói Kèm bữa sáng (₫/đêm)
          </label>
          <NumberInput
            value={value.breakfastSurcharge}
            onValueChange={(v) => onChange({ ...value, breakfastSurcharge: v })}
            placeholder="VD: 150000"
          />
          <p className="text-[11px] text-muted mt-1">
            Để 0 nếu chỉ bán gói Chỉ phòng.
          </p>
        </div>
        <div>
          <label className="text-xs font-medium text-fg flex items-center gap-1 mb-1">
            <Percent className="w-3.5 h-3.5 text-acc" />
            Giảm giá ở dài ngày (%)
          </label>
          <NumberInput
            value={value.longStayDiscountPercent}
            onValueChange={(v) => onChange({ ...value, longStayDiscountPercent: v })}
            placeholder="VD: 10"
          />
        </div>
        <div>
          <label className="text-xs font-medium text-fg mb-1 block">
            Áp dụng từ (số đêm)
          </label>
          <NumberInput
            value={value.longStayMinNights}
            onValueChange={(v) => onChange({ ...value, longStayMinNights: v })}
            placeholder="3"
          />
        </div>
      </div>

      {/* Giải thích & link tới Định giá AI */}
      <div className="p-3 rounded-xl border border-acc/30 bg-acc/5 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs">
        <div className="flex items-start gap-2">
          <Sparkles className="w-4 h-4 text-acc shrink-0 mt-0.5" />
          <p className="text-fg/90 leading-relaxed">
            <strong>Định giá AI:</strong> Ngoài giá ngày lễ cố định ở trên, tab <strong>Định giá AI</strong> giúp tự động gợi ý tăng/giảm giá theo công suất phòng trống và xu hướng đặt phòng.
          </p>
        </div>
        {onOpenAiPricing && (
          <Button
            type="button"
            size="sm"
            variant="outline"
            className="text-xs shrink-0"
            onClick={onOpenAiPricing}
          >
            Mở Định giá AI
          </Button>
        )}
      </div>
    </div>
  )
}
