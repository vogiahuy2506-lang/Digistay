'use client'

import * as React from 'react'
import {
  Upload,
  Sparkles,
  Trash2,
  Star,
  CheckCircle2,
  ImagePlus,
  RotateCcw,
} from 'lucide-react'
import {
  Button,
  Modal,
  ModalHeader,
  ModalBody,
  ModalFooter,
} from '@/components/ui'
import { toast } from '@/components/ui/toast'
import { uploadPhoto } from '@/lib/media/upload-client'
import { resizedImage } from '@/lib/media/image-url'
import type { ImageCategorySuggestion } from '@/lib/ai/image-classifier'
import { cn } from '@/lib/utils'

interface RoomTypeOption {
  id: string
  name: string
}

interface StagedPhoto {
  id: string
  fileName: string
  url: string
  category: ImageCategorySuggestion
  roomTypeId: string | null
  isPrimary: boolean
}

interface BulkPhotoUploadModalProps {
  isOpen: boolean
  onClose: () => void
  propertyId: string
  roomTypes: RoomTypeOption[]
  hasExistingPrimary: boolean
  onSaved: () => Promise<void> | void
}

const CATEGORY_LABELS: Record<ImageCategorySuggestion, string> = {
  cover: 'Ảnh bìa khách sạn',
  room: 'Hạng phòng',
  pool: 'Hồ bơi',
  garden: 'Sân vườn / Ngoại cảnh',
  breakfast: 'Bữa sáng / Nhà hàng',
  other: 'Khu vực chung / Khác',
}

function mapToPropertyCategory(cat: ImageCategorySuggestion): string {
  if (cat === 'pool') return 'pool'
  if (cat === 'garden') return 'exterior'
  if (cat === 'breakfast') return 'restaurant'
  if (cat === 'cover') return 'lobby'
  if (cat === 'room') return 'room'
  return 'other'
}

export function BulkPhotoUploadModal({
  isOpen,
  onClose,
  propertyId,
  roomTypes,
  hasExistingPrimary,
  onSaved,
}: BulkPhotoUploadModalProps) {
  const fileInputRef = React.useRef<HTMLInputElement>(null)
  const [isDragging, setIsDragging] = React.useState(false)
  const [isUploading, setIsUploading] = React.useState(false)
  const [isClassifying, setIsClassifying] = React.useState(false)
  const [isSaving, setIsSaving] = React.useState(false)
  const [uploadProgress, setUploadProgress] = React.useState({ done: 0, total: 0 })
  const [photos, setPhotos] = React.useState<StagedPhoto[]>([])
  const [lastRemoved, setLastRemoved] = React.useState<{ photo: StagedPhoto; index: number } | null>(null)

  React.useEffect(() => {
    if (!isOpen) {
      setPhotos([])
      setLastRemoved(null)
      setUploadProgress({ done: 0, total: 0 })
    }
  }, [isOpen])

  const processFiles = async (fileList: FileList | File[]) => {
    const files = Array.from(fileList).filter((f) => f.type.startsWith('image/'))
    if (files.length === 0) {
      toast.error('Vui lòng chọn tệp hình ảnh (JPG, PNG, WebP).')
      return
    }

    setIsUploading(true)
    setUploadProgress({ done: 0, total: files.length })

    const uploaded: { id: string; url: string; fileName: string }[] = []
    const CONCURRENCY = 4
    let cursor = 0

    const worker = async () => {
      while (cursor < files.length) {
        const idx = cursor++
        const file = files[idx]
        try {
          const url = await uploadPhoto(file, { propertyId }, 1800)
          uploaded.push({
            id: `${Date.now()}-${idx}-${Math.random().toString(36).slice(2, 6)}`,
            url,
            fileName: file.name,
          })
        } catch (err) {
          console.warn('Upload failed for', file.name, err)
        } finally {
          setUploadProgress((p) => ({ ...p, done: p.done + 1 }))
        }
      }
    }

    await Promise.all(Array.from({ length: Math.min(CONCURRENCY, files.length) }, worker))
    setIsUploading(false)

    if (uploaded.length === 0) {
      toast.error('Không tải lên được ảnh nào. Vui lòng thử lại.')
      return
    }

    // Classify via AI
    setIsClassifying(true)
    try {
      const res = await fetch('/api/ai/classify-images', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          images: uploaded,
          roomTypes: roomTypes.map((r) => ({ id: r.id, name: r.name })),
        }),
      })
      const json = await res.json().catch(() => null)
      const results = json?.success ? json.data?.results : []
      const byId = new Map<string, any>(results.map((r: any) => [r.id, r]))

      setPhotos((prev) => {
        const alreadyHasPrimary = hasExistingPrimary || prev.some((p) => p.isPrimary)
        let assignedPrimary = alreadyHasPrimary
        const nextItems: StagedPhoto[] = uploaded.map((u) => {
          const cls = byId.get(u.id)
          const category: ImageCategorySuggestion = cls?.category || 'other'
          const isPrimary = !assignedPrimary && Boolean(cls?.suggestPrimary || category === 'cover')
          if (isPrimary) assignedPrimary = true
          return {
            id: u.id,
            fileName: u.fileName,
            url: u.url,
            category,
            roomTypeId: cls?.roomTypeId ?? null,
            isPrimary,
          }
        })
        return [...prev, ...nextItems]
      })
    } finally {
      setIsClassifying(false)
    }
  }

  const handleRemoveStaged = (id: string) => {
    const idx = photos.findIndex((p) => p.id === id)
    if (idx < 0) return
    const target = photos[idx]
    setPhotos((prev) => prev.filter((p) => p.id !== id))
    setLastRemoved({ photo: target, index: idx })
  }

  const handleUndoRemove = () => {
    if (!lastRemoved) return
    setPhotos((prev) => {
      const next = [...prev]
      next.splice(Math.min(lastRemoved.index, next.length), 0, lastRemoved.photo)
      return next
    })
    setLastRemoved(null)
  }

  const handleSaveAll = async () => {
    if (photos.length === 0) return
    setIsSaving(true)
    try {
      let savedCount = 0
      for (const p of photos) {
        if (p.category === 'room' && p.roomTypeId) {
          const res = await fetch(`/api/properties/${propertyId}/room-types/${p.roomTypeId}/images`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ url: p.url }),
          })
          if (res.ok) savedCount++
        } else {
          const res = await fetch(`/api/properties/${propertyId}/images`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              url: p.url,
              category: mapToPropertyCategory(p.category),
              isPrimary: p.isPrimary,
            }),
          })
          if (res.ok) savedCount++
        }
      }
      toast.success(`Đã lưu thành công ${savedCount}/${photos.length} ảnh!`)
      await onSaved()
      onClose()
    } catch {
      toast.error('Có lỗi khi lưu danh sách ảnh.')
    } finally {
      setIsSaving(false)
    }
  }

  return (
    <Modal isOpen={isOpen} onClose={onClose} size="xl" title="Thêm nhiều ảnh một lần (AI xếp loại)">
      <ModalHeader onClose={onClose}>
        <div className="flex items-center gap-2.5">
          <ImagePlus className="w-5 h-5 text-acc" />
          <div>
            <h2 className="text-base font-bold text-fg">Thêm ảnh một lần cho cả khách sạn</h2>
            <p className="text-xs text-muted">
              Chọn nhiều ảnh từ điện thoại hoặc kéo thả vào đây — AI sẽ tự xếp vào phòng, hồ bơi, sân vườn, bữa sáng và gợi ý ảnh bìa.
            </p>
          </div>
        </div>
      </ModalHeader>

      <ModalBody className="space-y-4">
        {/* Dropzone */}
        <div
          onDragOver={(e) => {
            e.preventDefault()
            setIsDragging(true)
          }}
          onDragLeave={() => setIsDragging(false)}
          onDrop={(e) => {
            e.preventDefault()
            setIsDragging(false)
            if (e.dataTransfer.files?.length) {
              void processFiles(e.dataTransfer.files)
            }
          }}
          onClick={() => fileInputRef.current?.click()}
          className={cn(
            'border-2 border-dashed rounded-xl p-6 text-center cursor-pointer transition-colors',
            isDragging
              ? 'border-acc bg-acc/10'
              : 'border-line hover:border-acc/50 hover:bg-raised/40'
          )}
        >
          <input
            ref={fileInputRef}
            type="file"
            multiple
            accept="image/*"
            className="sr-only"
            onChange={(e) => {
              if (e.target.files?.length) {
                void processFiles(e.target.files)
              }
              e.target.value = ''
            }}
          />
          <Upload className="w-8 h-8 mx-auto text-acc mb-2" />
          <p className="text-sm font-semibold text-fg">
            Kéo thả nhiều ảnh vào đây hoặc bấm để chọn từ điện thoại / máy tính
          </p>
          <p className="text-xs text-muted mt-1">
            Hỗ trợ JPG, PNG, WebP (có thể chọn cùng lúc 20+ ảnh)
          </p>
        </div>

        {(isUploading || isClassifying) && (
          <div className="p-3 rounded-lg border border-acc/30 bg-acc/5 text-xs text-fg flex items-center gap-2">
            <Sparkles className="w-4 h-4 text-acc animate-pulse shrink-0" />
            <span>
              {isUploading
                ? `Đang tải lên ${uploadProgress.done}/${uploadProgress.total} ảnh...`
                : 'AI đang phân loại ảnh vào phòng, hồ bơi, sân vườn, bữa sáng và gợi ý ảnh bìa...'}
            </span>
          </div>
        )}

        {lastRemoved && (
          <div className="p-2.5 rounded-lg border border-amber-500/30 bg-amber-500/10 text-xs flex items-center justify-between gap-2">
            <span>Đã gỡ ảnh &ldquo;{lastRemoved.photo.fileName}&rdquo; khỏi danh sách chờ lưu.</span>
            <Button type="button" size="sm" variant="outline" onClick={handleUndoRemove} className="text-xs h-7 gap-1">
              <RotateCcw className="w-3 h-3" />
              Hoàn tác
            </Button>
          </div>
        )}

        {photos.length > 0 && (
          <div className="space-y-2.5">
            <div className="flex items-center justify-between">
              <p className="text-xs font-semibold text-fg">
                Kiểm tra &amp; chỉnh lại nhóm ảnh AI đã xếp ({photos.length} ảnh):
              </p>
              <span className="text-[11px] text-muted">
                Chỗ nào AI xếp chưa đúng, bạn chọn lại nhóm bên dưới ảnh.
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 max-h-[420px] overflow-y-auto pr-1">
              {photos.map((photo, idx) => (
                <div
                  key={photo.id}
                  className={cn(
                    'rounded-xl border bg-panel overflow-hidden flex flex-col',
                    photo.isPrimary ? 'border-acc ring-1 ring-acc/40' : 'border-line'
                  )}
                >
                  <div className="relative aspect-video bg-raised">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={resizedImage(photo.url, 480)}
                      alt={photo.fileName}
                      className="w-full h-full object-cover"
                    />
                    {photo.isPrimary && (
                      <span className="absolute top-1.5 left-1.5 px-2 py-0.5 rounded bg-acc text-acc-fg text-[11px] font-semibold flex items-center gap-1">
                        <Star className="w-3 h-3 fill-current" />
                        Ảnh bìa
                      </span>
                    )}
                    <button
                      type="button"
                      aria-label="Xóa ảnh"
                      onClick={() => handleRemoveStaged(photo.id)}
                      className="absolute top-1.5 right-1.5 p-1.5 rounded-lg bg-panel/90 border border-line text-err hover:bg-err-soft"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>

                  <div className="p-2.5 space-y-2 text-xs">
                    <select
                      aria-label="Nhóm ảnh"
                      value={photo.category}
                      onChange={(e) => {
                        const cat = e.target.value as ImageCategorySuggestion
                        setPhotos((prev) =>
                          prev.map((item, i) =>
                            i === idx
                              ? {
                                  ...item,
                                  category: cat,
                                  roomTypeId:
                                    cat === 'room'
                                      ? item.roomTypeId || roomTypes[0]?.id || null
                                      : null,
                                  isPrimary: cat === 'cover' ? true : item.isPrimary,
                                }
                              : cat === 'cover'
                                ? { ...item, isPrimary: false }
                                : item
                          )
                        )
                      }}
                      className="w-full h-8 px-2 rounded-lg border border-line bg-bg text-fg text-xs"
                    >
                      {(Object.keys(CATEGORY_LABELS) as ImageCategorySuggestion[]).map((k) => (
                        <option key={k} value={k}>
                          {CATEGORY_LABELS[k]}
                        </option>
                      ))}
                    </select>

                    {photo.category === 'room' && roomTypes.length > 0 && (
                      <select
                        aria-label="Chọn hạng phòng"
                        value={photo.roomTypeId || ''}
                        onChange={(e) => {
                          const rtId = e.target.value || null
                          setPhotos((prev) =>
                            prev.map((item, i) => (i === idx ? { ...item, roomTypeId: rtId } : item))
                          )
                        }}
                        className="w-full h-8 px-2 rounded-lg border border-line bg-bg text-fg text-xs"
                      >
                        <option value="">-- Ảnh chung (chưa gán phòng) --</option>
                        {roomTypes.map((rt) => (
                          <option key={rt.id} value={rt.id}>
                            Gán vào: {rt.name}
                          </option>
                        ))}
                      </select>
                    )}

                    {photo.category !== 'room' && (
                      <label className="flex items-center gap-1.5 text-[11px] text-muted cursor-pointer">
                        <input
                          type="checkbox"
                          checked={photo.isPrimary}
                          onChange={(e) => {
                            const checked = e.target.checked
                            setPhotos((prev) =>
                              prev.map((item, i) =>
                                i === idx
                                  ? { ...item, isPrimary: checked }
                                  : checked
                                    ? { ...item, isPrimary: false }
                                    : item
                              )
                            )
                          }}
                        />
                        <span>Đặt làm ảnh bìa khách sạn</span>
                      </label>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}
      </ModalBody>

      <ModalFooter>
        <Button type="button" variant="outline" onClick={onClose}>
          Đóng
        </Button>
        <Button
          type="button"
          isLoading={isSaving}
          disabled={photos.length === 0 || isUploading || isClassifying}
          onClick={handleSaveAll}
        >
          <CheckCircle2 className="w-4 h-4 mr-1.5" />
          Lưu tất cả ({photos.length} ảnh)
        </Button>
      </ModalFooter>
    </Modal>
  )
}
