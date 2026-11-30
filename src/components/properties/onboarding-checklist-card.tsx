'use client'

import * as React from 'react'
import { useRouter } from 'next/navigation'
import {
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  ArrowRight,
  PlayCircle,
  Sparkles,
} from 'lucide-react'
import {
  Card,
  CardContent,
  Button,
  Modal,
  ModalHeader,
  ModalBody,
} from '@/components/ui'
import { QuickstartVideo } from '@/components/help/quickstart-video'
import { routes } from '@/lib/utils/routes'
import {
  computeOnboardingChecklist,
  type OnboardingPropertySnapshot,
  type OnboardingStepItem,
} from '@/lib/properties/onboarding-checklist'
import { cn } from '@/lib/utils'

interface OnboardingChecklistCardProps {
  slug: string
  propertyId: string
  property: OnboardingPropertySnapshot
}

export function OnboardingChecklistCard({
  slug,
  propertyId,
  property,
}: OnboardingChecklistCardProps) {
  const router = useRouter()
  const [videoChapter, setVideoChapter] = React.useState<number | null>(null)

  const { steps, completedCount, totalCount, isAllDone } = React.useMemo(
    () => computeOnboardingChecklist(property),
    [property]
  )
  const [expanded, setExpanded] = React.useState(() => completedCount < 3)

  if (isAllDone) {
    return null
  }

  const percent = Math.round((completedCount / totalCount) * 100)
  const nextStep = steps.find((s) => !s.completed)

  const getStepHref = (id: OnboardingStepItem['id']): string => {
    switch (id) {
      case 'info_photos':
        return routes.propertySettings(slug, propertyId)
      case 'rooms_pricing':
        return routes.propertyRooms(slug, propertyId)
      case 'policies':
        return routes.propertyPolicies(slug, propertyId)
      case 'payment_account':
        return routes.propertyBankAccounts(slug, propertyId)
      case 'legal':
        return `${routes.propertySettings(slug, propertyId)}?tab=legal`
      case 'publish_website':
        return routes.propertyWebsite(slug, propertyId)
      case 'test_booking':
        return routes.propertyBookingNew(slug, propertyId)
    }
  }

  return (
    <>
      <Card className="mb-6 border-acc/30 bg-panel shadow-xs overflow-hidden">
        <CardContent className="p-4 sm:p-5">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-3">
            <div className="space-y-0.5">
              <div className="flex items-center gap-2">
                <span className="inline-flex items-center justify-center w-6 h-6 rounded-full bg-acc/10 text-acc">
                  <Sparkles className="w-3.5 h-3.5" />
                </span>
                <h2 className="text-sm sm:text-base font-semibold text-fg">
                  Việc cần làm để nhận đơn đầu tiên
                </h2>
                <span className="text-xs font-semibold text-acc tabular-nums">
                  {completedCount}/{totalCount} ({percent}%)
                </span>
              </div>
              {expanded && (
                <p className="text-xs text-muted pl-8">
                  Hoàn thành {totalCount} bước dưới đây để sẵn sàng đón khách và nhận đặt phòng trực tuyến. Danh sách sẽ tự ẩn khi bạn hoàn tất.
                </p>
              )}
            </div>
            <div className="flex items-center gap-2 shrink-0">
              {!expanded && nextStep && (
                <Button
                  size="sm"
                  onClick={() => router.push(getStepHref(nextStep.id))}
                >
                  Tiếp theo: {nextStep.title}
                  <ArrowRight className="w-3.5 h-3.5 ml-1.5" />
                </Button>
              )}
              <Button
                variant="ghost"
                size="sm"
                onClick={() => setExpanded((v) => !v)}
                aria-expanded={expanded}
              >
                {expanded ? (
                  <>
                    Thu gọn
                    <ChevronUp className="w-4 h-4 ml-1" />
                  </>
                ) : (
                  <>
                    Xem {totalCount} bước
                    <ChevronDown className="w-4 h-4 ml-1" />
                  </>
                )}
              </Button>
            </div>
          </div>

          {/* Progress Bar */}
          <div
            className={cn(
              'w-full h-1.5 rounded-full bg-fg/10 overflow-hidden',
              expanded ? 'mb-4' : ''
            )}
            role="progressbar"
            aria-valuenow={completedCount}
            aria-valuemin={0}
            aria-valuemax={totalCount}
          >
            <div
              className="h-full bg-acc transition-all duration-300 rounded-full"
              style={{ width: `${percent}%` }}
            />
          </div>

          {/* 7-Step Checklist */}
          {expanded && (
            <div className="divide-y divide-line border border-line rounded-xl overflow-hidden bg-raised/30">
            {steps.map((step) => (
              <div
                key={step.id}
                className={cn(
                  'p-3.5 sm:px-4 flex flex-col md:flex-row md:items-center justify-between gap-3 transition-colors',
                  step.completed ? 'bg-emerald-500/[0.03]' : 'hover:bg-fg/[0.02]'
                )}
              >
                <div className="flex items-start gap-3 min-w-0">
                  {step.completed ? (
                    <CheckCircle2 className="w-5 h-5 text-emerald-500 shrink-0 mt-0.5" />
                  ) : (
                    <span className="w-5 h-5 rounded-full border-2 border-acc/50 text-acc text-[11px] font-bold flex items-center justify-center shrink-0 mt-0.5">
                      {step.stepNumber}
                    </span>
                  )}
                  <div className="min-w-0">
                    <p
                      className={cn(
                        'text-sm font-medium',
                        step.completed ? 'text-muted line-through' : 'text-fg'
                      )}
                    >
                      {step.title}
                    </p>
                    <p className="text-xs text-muted mt-0.5">{step.description}</p>
                  </div>
                </div>

                <div className="flex items-center gap-2 shrink-0 pl-8 md:pl-0">
                  <Button
                    type="button"
                    size="sm"
                    variant="ghost"
                    className="text-xs text-muted hover:text-fg gap-1.5"
                    onClick={() => setVideoChapter(step.videoChapter)}
                  >
                    <PlayCircle className="w-3.5 h-3.5" />
                    Xem video
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    variant={step.completed ? 'outline' : 'primary'}
                    className="text-xs gap-1.5"
                    onClick={() => router.push(getStepHref(step.id))}
                  >
                    {step.completed ? 'Xem lại' : step.actionLabel}
                    <ArrowRight className="w-3.5 h-3.5" />
                  </Button>
                </div>
              </div>
            ))}
            </div>
          )}
        </CardContent>
      </Card>

      {/* Video Chapter Modal */}
      <Modal
        isOpen={videoChapter !== null}
        onClose={() => setVideoChapter(null)}
        size="xl"
      >
        <ModalHeader onClose={() => setVideoChapter(null)}>
          Video hướng dẫn nhanh (Chương {videoChapter ?? 1})
        </ModalHeader>
        <ModalBody className="p-4 sm:p-6">
          {videoChapter !== null && (
            <QuickstartVideo initialChapter={videoChapter} autoPlay />
          )}
        </ModalBody>
      </Modal>
    </>
  )
}
