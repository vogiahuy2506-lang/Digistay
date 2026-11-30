'use client'

import * as React from 'react'
import { useRouter, useParams } from 'next/navigation'
import { Header, PageContainer } from '@/components/layout'
import { Card, CardContent, Button, Badge, Modal, ModalBody, ModalFooter, Input, Select, Textarea, Tabs, TabsList, TabsTrigger, NumberInput, FieldTooltip } from '@/components/ui'
import { toast } from '@/components/ui/toast'
import {
  Plus, Bed, Edit, Image, BedDouble, Wrench, X, AlertCircle, DoorOpen, Sparkles,
} from 'lucide-react'
import { AiWriterModal, type AiWriterApplyData } from '@/components/ai/ai-writer-modal'
import { RoomList, type RoomTypeRooms } from './room-list'
import { RoomTypePhotos } from './room-type-photos'
import { DynamicPricingTab } from '@/components/pricing/dynamic-pricing-tab'
import { SeasonalPackageFields } from '@/components/pricing/seasonal-package-fields'
import { parseSeasonalRates, type SeasonalRateRule } from '@/lib/pricing/quote'
import { resizedImage } from '@/lib/media/image-url'
import { format, addDays } from 'date-fns'
import { useTranslations } from 'next-intl'
import { useDashLabels } from '@/lib/i18n/dash'
import { EnglishCopy } from '@/components/ui/english-copy'
import { getIcon } from '@/lib/amenity-icons'
import { amenityName } from '@/lib/i18n/amenities'
import { apiError } from '@/lib/i18n/api-errors'
import { capacityProblem, type CapacityProblem } from '@/lib/bookings/capacity'

interface RoomType {
  id: string
  name: string
  slug: string
  description: string | null
  translations?: { en?: { name?: string; description?: string } } | null
  area: number | null
  bedType: string
  maxAdults: number
  maxChildren: number
  totalRooms: number
  availableRooms: number
  baseOccupancy: number
  maxOccupancy: number
  isActive: boolean
  /** Locked because the workspace is over its plan's room limit: no new bookings into it. */
  planLockedAt?: string | null
  images: { id: string; url: string; isPrimary: boolean }[]
  amenities: { amenity: { id: string; name: string; slug: string; icon: string | null } }[]
  pricing: {
    weekdayPrice: number
    weekendPrice: number
    seasonalRates?: unknown
    breakfastSurcharge?: number
    longStayDiscountPercent?: number
    longStayMinNights?: number
  }[]
}

interface MaintenanceLock {
  id: string
  propertyId: string
  roomTypeId: string
  lockStart: string
  lockEnd: string
  customerInfo: string | null
  notes: string | null
  roomType: {
    id: string
    name: string
  }
  /** one room of the type; null: any room */
  room: { id: string; number: string } | null
}

interface Property {
  id: string
  name: string
  subdomain: string
}

// Labels: messages dash.rooms.rooms.bedType.* (every BedType: Deluxe and Suite showed no bed before)
const BED_TYPES = ['SINGLE', 'DOUBLE', 'TWIN', 'TRIPLE', 'QUADRUPLE', 'KING', 'QUEEN', 'SUITE', 'BUNK'] as const
type BedType = (typeof BED_TYPES)[number]

export default function RoomTypesPage() {
  const t = useTranslations('dash.rooms.rooms')
  const tc = useTranslations('dash.common')
  const labels = useDashLabels()
  const bedTypeLabel = (bedType: string) =>
    BED_TYPES.includes(bedType as BedType) ? t(`bedType.${bedType as BedType}`) : undefined
  const router = useRouter()
  const params = useParams<{ slug: string; id: string }>()
  const propertyIdFromUrl = params.id
  const [properties, setProperties] = React.useState<Property[]>([])
  const [selectedProperty, setSelectedProperty] = React.useState<string>(propertyIdFromUrl || '')
  const [selectedPropertyData, setSelectedPropertyData] = React.useState<any>(null)
  const [roomTypes, setRoomTypes] = React.useState<RoomType[]>([])
  const [isLoading, setIsLoading] = React.useState(true)
  const [isCreateModalOpen, setIsCreateModalOpen] = React.useState(false)
  const [isEditModalOpen, setIsEditModalOpen] = React.useState(false)
  const [isAiModalOpen, setIsAiModalOpen] = React.useState(false)
  const [selectedRoomType, setSelectedRoomType] = React.useState<RoomType | null>(null)
  const [isSaving, setIsSaving] = React.useState(false)

  const handleApplyAiRoom = (data: AiWriterApplyData) => {
    setFormData((prev) => ({
      ...prev,
      name: prev.name.trim() ? prev.name : data.title,
      description: data.shortDescription || data.fullDescription,
      en: {
        name: prev.en.name.trim() ? prev.en.name : (data.english?.title || prev.en.name),
        description: data.english?.shortDescription || data.english?.fullDescription || prev.en.description,
      },
    }))
  }

  // Maintenance state
  const [activeTab, setActiveTab] = React.useState<'rooms' | 'list' | 'maintenance' | 'pricing'>('rooms')
  // The hotel's numbered rooms per type (room-list.tsx): a listed type's count follows them.
  const [listed, setListed] = React.useState<RoomTypeRooms[]>([])
  const loadListed = React.useCallback(async () => {
    if (!selectedProperty) return
    const res = await fetch(`/api/properties/${selectedProperty}/rooms`, { cache: 'no-store' }).catch(() => null)
    const data = res?.ok ? await res.json().catch(() => null) : null
    if (data?.success) setListed(data.data)
  }, [selectedProperty])
  React.useEffect(() => {
    loadListed()
  }, [loadListed])
  const roomsOf = (roomTypeId: string) => listed.find((type) => type.id === roomTypeId)?.rooms ?? []
  const [maintenanceLocks, setMaintenanceLocks] = React.useState<MaintenanceLock[]>([])
  const [isMaintenanceModalOpen, setIsMaintenanceModalOpen] = React.useState(false)
  const [maintenanceForm, setMaintenanceForm] = React.useState({
    roomTypeId: '',
    roomId: '',
    startDate: format(new Date(), 'yyyy-MM-dd'),
    endDate: format(addDays(new Date(), 1), 'yyyy-MM-dd'),
    reason: '',
    notes: '',
  })
  const [isDeletingMaintenance, setIsDeletingMaintenance] = React.useState<string | null>(null)

  const [formData, setFormData] = React.useState({
    name: '',
    description: '',
    en: { name: '', description: '' },
    area: '',
    bedType: 'DOUBLE',
    // A double room: 2 adults and a child at most, the price covering 2 (capacity.ts).
    maxAdults: '2',
    maxChildren: '1',
    totalRooms: '1',
    baseOccupancy: '2',
    maxOccupancy: '3',
    weekdayPrice: '',
    weekendPrice: '',
    seasonalRates: [] as SeasonalRateRule[],
    breakfastSurcharge: '',
    longStayDiscountPercent: '',
    longStayMinNights: '3',
    amenityIds: [] as string[],
  })

  // Available amenities for selected property
  const [availableAmenities, setAvailableAmenities] = React.useState<
    { id: string; name: string; slug: string; icon: string | null; category: string }[]
  >([])

  const fetchAvailableAmenities = React.useCallback(async () => {
    if (!selectedProperty) return
    try {
      const res = await fetch(`/api/properties/${selectedProperty}/amenities`)
      const data = await res.json()
      if (data.success && Array.isArray(data.data)) {
        setAvailableAmenities(data.data)
      }
    } catch (err) {
      console.error('Failed to fetch available amenities:', err)
    }
  }, [selectedProperty])

  React.useEffect(() => {
    if (selectedProperty) {
      fetchAvailableAmenities()
    }
  }, [selectedProperty, fetchAvailableAmenities])

  const toggleAmenity = (id: string) => {
    setFormData((prev) => ({
      ...prev,
      amenityIds: prev.amenityIds.includes(id)
        ? prev.amenityIds.filter((x) => x !== id)
        : [...prev.amenityIds, id],
    }))
  }

  // Fetch properties
  React.useEffect(() => {
    fetchProperties()
  }, [])

  // Fetch room types when property changes
  React.useEffect(() => {
    if (selectedProperty) {
      fetchRoomTypes()
      if (activeTab === 'maintenance') {
        fetchMaintenanceLocks()
      }
    } else {
      setRoomTypes([])
      setIsLoading(false)
    }
  }, [selectedProperty, activeTab])

  const fetchProperties = async () => {
    try {
      const res = await fetch('/api/properties')
      const data = await res.json()
      if (data.success && data.data.length > 0) {
        setProperties(data.data)
        if (!selectedProperty) {
          setSelectedProperty(data.data[0].id)
          setSelectedPropertyData(data.data[0])
        } else {
          const prop = data.data.find((p: any) => p.id === selectedProperty)
          if (prop) setSelectedPropertyData(prop)
        }
      }
    } catch (err) {
      console.error('Failed to fetch properties:', err)
    }
  }

  const fetchRoomTypes = async () => {
    setIsLoading(true)
    try {
      const res = await fetch(`/api/room-types?propertyId=${selectedProperty}`)
      const data = await res.json()
      if (data.success) {
        setRoomTypes(data.data)
      }
      // Also fetch full property data
      const propRes = await fetch(`/api/properties/${selectedProperty}`)
      const propData = await propRes.json()
      if (propData.success) {
        setSelectedPropertyData(propData.data)
      }
    } catch (err) {
      console.error('Failed to fetch room types:', err)
    } finally {
      setIsLoading(false)
    }
  }

  const fetchMaintenanceLocks = async () => {
    setIsLoading(true)
    try {
      const res = await fetch(`/api/rooms/maintenance?propertyId=${selectedProperty}`)
      const data = await res.json()
      if (data.success) {
        setMaintenanceLocks(data.data)
      }
    } catch (err) {
      console.error('Failed to fetch maintenance locks:', err)
    } finally {
      setIsLoading(false)
    }
  }

  const handleCreateMaintenance = async () => {
    if (!maintenanceForm.roomTypeId || !maintenanceForm.startDate || !maintenanceForm.endDate) {
      toast.error(t('maintenance.fillAll'))
      return
    }
    setIsSaving(true)
    try {
      const res = await fetch('/api/rooms/maintenance', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          propertyId: selectedProperty,
          ...maintenanceForm,
          roomId: maintenanceForm.roomId || undefined,
        }),
      })
      const data = await res.json()
      if (data.success) {
        setIsMaintenanceModalOpen(false)
        setMaintenanceForm({
          roomTypeId: '',
          roomId: '',
          startDate: format(new Date(), 'yyyy-MM-dd'),
          endDate: format(addDays(new Date(), 1), 'yyyy-MM-dd'),
          reason: '',
          notes: '',
        })
        fetchMaintenanceLocks()
        toast.success(t('maintenance.created'))
      } else {
        toast.error(t('maintenance.createFailed'), apiError(data.error))
      }
    } catch (err) {
      console.error('Failed to create maintenance lock:', err)
      toast.error(t('error'))
    } finally {
      setIsSaving(false)
    }
  }

  const handleDeleteMaintenance = async (lockId: string) => {
    if (!confirm(t('maintenance.deleteConfirm'))) return
    setIsDeletingMaintenance(lockId)
    try {
      const res = await fetch(`/api/rooms/maintenance?lockId=${lockId}`, { method: 'DELETE' })
      const data = await res.json()
      if (data.success) {
        fetchMaintenanceLocks()
      } else {
        toast.error(t('maintenance.deleteFailed'), apiError(data.error))
      }
    } catch (err) {
      console.error('Failed to delete maintenance lock:', err)
      toast.error(t('error'))
    } finally {
      setIsDeletingMaintenance(null)
    }
  }

  // The API takes numbers (the room type update's schema refuses the form's strings).
  const requestBody = () => {
    const { en, ...fields } = formData
    return {
      ...fields,
      area: fields.area ? parseFloat(fields.area) : null,
      maxAdults: parseInt(fields.maxAdults),
      maxChildren: parseInt(fields.maxChildren),
      totalRooms: parseInt(fields.totalRooms),
      baseOccupancy: parseInt(fields.baseOccupancy),
      maxOccupancy: parseInt(fields.maxOccupancy),
      weekdayPrice: fields.weekdayPrice ? parseFloat(fields.weekdayPrice) : 0,
      weekendPrice: fields.weekendPrice ? parseFloat(fields.weekendPrice) : 0,
      seasonalRates: fields.seasonalRates.filter((r) => r.name.trim() && r.price > 0),
      breakfastSurcharge: fields.breakfastSurcharge ? parseFloat(fields.breakfastSurcharge) : 0,
      longStayDiscountPercent: fields.longStayDiscountPercent ? parseFloat(fields.longStayDiscountPercent) : 0,
      longStayMinNights: fields.longStayMinNights ? parseInt(fields.longStayMinNights, 10) : 3,
      translations: { en },
      amenityIds: fields.amenityIds,
    }
  }

  const listedType = !!selectedRoomType && roomsOf(selectedRoomType.id).length > 0
  // The ranges of the API schema (src/app/api/room-types) and a capacity that
  // hangs together (src/lib/bookings/capacity.ts).
  const formProblem = ((): CapacityProblem | 'range' | null => {
    const whole = (value: string, min: number, max: number) =>
      value.trim() !== '' && Number.isInteger(Number(value)) && Number(value) >= min && Number(value) <= max
    const { maxAdults, maxChildren, baseOccupancy, maxOccupancy, totalRooms } = formData
    // A listed type's count follows its rooms (the field is locked, and may be 0 when all are stopped).
    const countChecked = !(isEditModalOpen && listedType)
    if (!whole(maxAdults, 1, 10) || !whole(maxChildren, 0, 10) || !whole(baseOccupancy, 1, 10) || !whole(maxOccupancy, 1, 20) || (countChecked && !whole(totalRooms, 1, 10_000))) {
      return 'range'
    }
    return capacityProblem({
      baseOccupancy: Number(baseOccupancy),
      maxOccupancy: Number(maxOccupancy),
      maxAdults: Number(maxAdults),
      maxChildren: Number(maxChildren),
    })
  })()

  const handleCreate = async () => {
    if (formProblem) return
    setIsSaving(true)
    try {
      const res = await fetch('/api/room-types', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ propertyId: selectedProperty, ...requestBody() }),
      })
      const data = await res.json()
      if (data.success) {
        setIsCreateModalOpen(false)
        resetForm()
        fetchRoomTypes()
      } else {
        toast.error(t('create.failed'), apiError(data.error))
      }
    } catch (err) {
      console.error('Failed to create room type:', err)
      toast.error(t('error'))
    } finally {
      setIsSaving(false)
    }
  }

  const handleUpdate = async () => {
    if (!selectedRoomType || formProblem) return
    setIsSaving(true)
    try {
      // A listed type's count is the rooms' (the API refuses to set it).
      const { totalRooms, ...rest } = requestBody()
      const res = await fetch(`/api/room-types/${selectedRoomType.id}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(listedType ? rest : { ...rest, totalRooms }),
      })
      const data = await res.json()
      if (data.success) {
        setIsEditModalOpen(false)
        setSelectedRoomType(null)
        resetForm()
        fetchRoomTypes()
      } else {
        toast.error(t('edit.failed'), apiError(data.error))
      }
    } catch (err) {
      console.error('Failed to update room type:', err)
      toast.error(t('error'))
    } finally {
      setIsSaving(false)
    }
  }

  const handleDelete = async (id: string) => {
    if (!confirm(t('delete.confirm'))) return
    try {
      const res = await fetch(`/api/room-types/${id}`, { method: 'DELETE' })
      const data = await res.json()
      if (data.success) {
        fetchRoomTypes()
      } else {
        toast.error(t('delete.failed'), apiError(data.error))
      }
    } catch (err) {
      console.error('Failed to delete room type:', err)
      toast.error(t('error'))
    }
  }

  const openEditModal = (roomType: RoomType) => {
    setSelectedRoomType(roomType)
    setFormData({
      name: roomType.name,
      description: roomType.description || '',
      en: { name: roomType.translations?.en?.name ?? '', description: roomType.translations?.en?.description ?? '' },
      area: roomType.area?.toString() || '',
      bedType: roomType.bedType,
      maxAdults: roomType.maxAdults.toString(),
      maxChildren: roomType.maxChildren.toString(),
      totalRooms: roomType.totalRooms.toString(),
      baseOccupancy: roomType.baseOccupancy.toString(),
      maxOccupancy: roomType.maxOccupancy.toString(),
      weekdayPrice: roomType.pricing[0]?.weekdayPrice?.toString() || '',
      weekendPrice: roomType.pricing[0]?.weekendPrice?.toString() || '',
      seasonalRates: parseSeasonalRates(roomType.pricing[0]?.seasonalRates),
      breakfastSurcharge: roomType.pricing[0]?.breakfastSurcharge ? String(roomType.pricing[0].breakfastSurcharge) : '',
      longStayDiscountPercent: roomType.pricing[0]?.longStayDiscountPercent ? String(roomType.pricing[0].longStayDiscountPercent) : '',
      longStayMinNights: roomType.pricing[0]?.longStayMinNights ? String(roomType.pricing[0].longStayMinNights) : '3',
      amenityIds: (roomType.amenities || []).map((a) => a.amenity?.id).filter(Boolean),
    })
    setIsEditModalOpen(true)
  }

  const resetForm = () => {
    setFormData({
      name: '',
      description: '',
      en: { name: '', description: '' },
      area: '',
      bedType: 'DOUBLE',
      maxAdults: '2',
      maxChildren: '1',
      totalRooms: '1',
      baseOccupancy: '2',
      maxOccupancy: '3',
      weekdayPrice: '',
      weekendPrice: '',
      seasonalRates: [],
      breakfastSurcharge: '',
      longStayDiscountPercent: '',
      longStayMinNights: '3',
      amenityIds: [],
    })
  }

  // Capacity, in both dialogs: what the hotel site checks guests against.
  const capacityFieldset = (
    <fieldset className="space-y-3 rounded-box border border-line p-3.5 bg-fg/[0.01]">
      <legend className="px-1 text-small font-semibold text-fg flex items-center gap-1.5">
        <span>{t('form.capacity')}</span>
      </legend>
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <Input
          label={t('form.baseOccupancy')}
          tooltip={t('form.baseOccupancyTooltip')}
          type="number"
          value={formData.baseOccupancy}
          onChange={(e) => setFormData({ ...formData, baseOccupancy: e.target.value })}
          min="1"
          max="10"
        />
        <Input
          label={t('form.maxOccupancy')}
          tooltip={t('form.maxOccupancyTooltip')}
          type="number"
          value={formData.maxOccupancy}
          onChange={(e) => setFormData({ ...formData, maxOccupancy: e.target.value })}
          min="1"
          max="20"
        />
        <Input
          label={t('form.maxAdults')}
          tooltip={t('form.maxAdultsTooltip')}
          type="number"
          value={formData.maxAdults}
          onChange={(e) => setFormData({ ...formData, maxAdults: e.target.value })}
          min="1"
          max="10"
        />
        <Input
          label={t('form.maxChildren')}
          tooltip={t('form.maxChildrenTooltip')}
          type="number"
          value={formData.maxChildren}
          onChange={(e) => setFormData({ ...formData, maxChildren: e.target.value })}
          min="0"
          max="10"
        />
      </div>

      {/* Realtime summary explanation for user */}
      <div className="p-2.5 rounded-lg bg-panel border border-line/70 text-xs space-y-1">
        <p className="font-semibold text-fg flex items-center gap-1.5">
          <span>{t('form.capacitySummary')}</span>
        </p>
        <p className="text-muted leading-relaxed">
          {t('form.capacitySummaryText', {
            base: formData.baseOccupancy || '2',
            max: formData.maxOccupancy || '3',
            adults: formData.maxAdults || '2',
            children: formData.maxChildren || '1',
          })}
        </p>
      </div>

      {formProblem ? (
        <p className="text-small text-err" role="alert">
          {t(`form.problem.${formProblem}`)}
        </p>
      ) : (
        <p className="text-small text-muted">{t('form.capacityHint')}</p>
      )}
    </fieldset>
  )

  const amenityFieldset = (
    <div>
      <div className="flex items-center justify-between mb-2">
        <label className="text-small font-medium text-fg flex items-center gap-1.5">
          <span>Tiện ích phòng</span>
          <FieldTooltip content="Chọn các tiện ích có trong hạng phòng này (Wifi, Điều hòa, TV, Nước uống, Bình đun nước...). Tiện ích sẽ hiển thị trên thẻ phòng, trang chi tiết và website khách sạn." />
        </label>
        {formData.amenityIds.length > 0 && (
          <span className="text-xs text-acc font-semibold bg-acc/10 px-2.5 py-0.5 rounded-full border border-acc/20">
            Đã chọn {formData.amenityIds.length} tiện ích
          </span>
        )}
      </div>

      {availableAmenities.length > 0 ? (
        <div className="border border-line rounded-lg p-3 bg-fg/[0.01] max-h-48 overflow-y-auto space-y-2">
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-1.5">
            {availableAmenities.map((amenity) => {
              const isSelected = formData.amenityIds.includes(amenity.id)
              const Icon = getIcon(amenity.icon)
              return (
                <button
                  key={amenity.id}
                  type="button"
                  onClick={() => toggleAmenity(amenity.id)}
                  className={`flex items-center gap-2 p-2 rounded-md text-left text-xs transition-all border ${
                    isSelected
                      ? 'bg-acc/10 text-acc border-acc font-medium shadow-xs'
                      : 'bg-panel text-fg border-line hover:border-fg/30'
                  }`}
                >
                  <Icon className={`w-3.5 h-3.5 shrink-0 ${isSelected ? 'text-acc' : 'text-muted'}`} />
                  <span className="truncate flex-1">{amenityName(amenity.slug, amenity.name, labels.locale)}</span>
                  {isSelected && <span className="text-acc text-xs font-bold shrink-0">✓</span>}
                </button>
              )
            })}
          </div>
        </div>
      ) : (
        <p className="text-xs text-muted">Đang tải danh sách tiện ích...</p>
      )}
    </div>
  )

  return (
    <div>
      <PageContainer>
        <Header
          title={t('header.title')}
          description={t('header.description')}
          actions={
            <div className="flex flex-wrap items-center gap-3">
              {/* Sized here: the Select's own wrapper is full width. */}
              <div className="w-full sm:w-64">
                <Select value={selectedProperty} onChange={(e) => setSelectedProperty(e.target.value)}>
                  {properties.map((p) => (
                    <option key={p.id} value={p.id}>{p.name}</option>
                  ))}
                </Select>
              </div>
              <Button onClick={() => setIsCreateModalOpen(true)} disabled={!selectedProperty}>
                <Plus className="w-4 h-4 mr-2" />
                {t('header.add')}
              </Button>
            </div>
          }
        />

        {/* Tabs: the shared underline tabs, which scroll sideways on a phone instead of wrapping. */}
        <Tabs
          value={activeTab}
          onValueChange={(value) => {
            setActiveTab(value as typeof activeTab)
            if (value === 'maintenance' && selectedProperty) fetchMaintenanceLocks()
          }}
        >
          <TabsList variant="underline" className="mb-6">
            <TabsTrigger value="rooms">
              <Bed className="w-4 h-4 inline mr-2" aria-hidden="true" />
              {t('tabs.rooms')}
            </TabsTrigger>
            <TabsTrigger value="list">
              <DoorOpen className="w-4 h-4 inline mr-2" aria-hidden="true" />
              {t('tabs.list')}
            </TabsTrigger>
            <TabsTrigger value="maintenance">
              <Wrench className="w-4 h-4 inline mr-2" aria-hidden="true" />
              {t('tabs.maintenance')}
            </TabsTrigger>
            <TabsTrigger value="pricing">
              <Sparkles className="w-4 h-4 inline mr-2 text-primary" aria-hidden="true" />
              Định giá AI
            </TabsTrigger>
          </TabsList>
        </Tabs>

        {/* Dynamic Pricing Tab */}
        {activeTab === 'pricing' && selectedProperty && (
          <DynamicPricingTab propertyId={selectedProperty} />
        )}

        {/* Room list Tab */}
        {activeTab === 'list' && selectedProperty && (
          <RoomList
            propertyId={selectedProperty}
            onChanged={() => {
              loadListed()
              fetchRoomTypes()
            }}
          />
        )}

        {/* Maintenance Tab */}
        {activeTab === 'maintenance' && (
          <div>
            <div className="flex flex-wrap items-center justify-between gap-3 mb-6">
              <div>
                <h3 className="text-lg font-semibold">{t('maintenance.title')}</h3>
                <p className="text-sm text-muted">{t('maintenance.description')}</p>
              </div>
              <Button onClick={() => setIsMaintenanceModalOpen(true)} disabled={!selectedProperty || roomTypes.length === 0}>
                <Plus className="w-4 h-4 mr-2" />
                {t('maintenance.add')}
              </Button>
            </div>

            {isLoading ? (
              <div className="text-center py-12">
                <div className="animate-spin w-8 h-8 border-4 border-acc border-t-transparent rounded-full mx-auto" />
              </div>
            ) : maintenanceLocks.length === 0 ? (
              <Card>
                <CardContent className="py-12 text-center">
                  <Wrench className="w-12 h-12 mx-auto text-muted mb-4" />
                  <p className="text-muted mb-4">{t('maintenance.empty')}</p>
                  <Button onClick={() => setIsMaintenanceModalOpen(true)}>
                    <Plus className="w-4 h-4 mr-2" />
                    {t('maintenance.addFirst')}
                  </Button>
                </CardContent>
              </Card>
            ) : (
              <div className="space-y-4">
                {maintenanceLocks.map((lock) => (
                  <Card key={lock.id}>
                    <CardContent className="p-4">
                      <div className="flex flex-wrap items-center justify-between gap-3">
                        <div className="flex min-w-0 items-center gap-4">
                          <div className="w-12 h-12 shrink-0 rounded-lg bg-warn-soft flex items-center justify-center">
                            <Wrench className="w-6 h-6 text-warn" />
                          </div>
                          <div>
                            <p className="font-semibold">
                              {lock.roomType.name}
                              {lock.room && <span className="ml-2 text-muted font-normal">{t('maintenance.room', { number: lock.room.number })}</span>}
                            </p>
                            <p className="text-sm text-muted">
                              {format(new Date(lock.lockStart), 'dd/MM/yyyy')} - {format(new Date(lock.lockEnd), 'dd/MM/yyyy')}
                            </p>
                            {lock.customerInfo && (
                              <p className="text-sm text-warn">{lock.customerInfo}</p>
                            )}
                          </div>
                        </div>
                        <Button
                          variant="outline"
                          size="sm"
                          onClick={() => handleDeleteMaintenance(lock.id)}
                          isLoading={isDeletingMaintenance === lock.id}
                          className="text-err border-err/30 hover:bg-err-soft"
                        >
                          <X className="w-4 h-4 mr-2" />
                          {tc('actions.delete')}
                        </Button>
                      </div>
                    </CardContent>
                  </Card>
                ))}
              </div>
            )}
          </div>
        )}

        {/* Rooms Tab */}
        {activeTab === 'rooms' && (
          <>
        {/* Summary: the inventory per type. (The "available" figure summed a stale column and could exceed the hotel's rooms.) */}
        {selectedPropertyData && (
          <div className="mb-6 p-4 rounded-xl bg-panel border border-line shadow-sm flex flex-wrap items-center justify-between gap-4">
            <div className="flex min-w-0 items-center gap-4">
              <div className="w-12 h-12 shrink-0 rounded-lg bg-ink/10 flex items-center justify-center">
                <Bed className="w-6 h-6 text-acc" aria-hidden="true" />
              </div>
              <div className="min-w-0">
                <p className="text-sm text-muted truncate">{selectedPropertyData.name}</p>
                <p className="font-semibold text-fg">{t('banner.summary', { types: roomTypes.length, rooms: roomTypes.reduce((sum, rt) => sum + rt.totalRooms, 0) })}</p>
              </div>
            </div>
            <dl className="flex items-center gap-6 text-sm">
              <div className="text-center">
                <dt className="text-muted whitespace-nowrap">{t('banner.totalRooms')}</dt>
                <dd className="font-bold text-fg">{roomTypes.reduce((sum, rt) => sum + rt.totalRooms, 0)}</dd>
              </div>
              <div className="w-px h-8 bg-fg/10" aria-hidden="true" />
              <div className="text-center">
                <dt className="text-muted whitespace-nowrap">{t('banner.roomTypes')}</dt>
                <dd className="font-bold text-fg">{roomTypes.length}</dd>
              </div>
            </dl>
          </div>
        )}

        {!selectedProperty ? (
          <Card>
            <CardContent className="py-12 text-center">
              <Bed className="w-12 h-12 mx-auto text-muted mb-4" />
              <p className="text-muted">{t('list.selectProperty')}</p>
            </CardContent>
          </Card>
        ) : isLoading ? (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {[1, 2, 3].map((i) => (
              <Card key={i} className="animate-pulse overflow-hidden">
                <CardContent className="p-0">
                  <div className="h-44 bg-fg/10" />
                  <div className="p-4 space-y-3">
                    <div className="h-5 bg-fg/10 rounded w-3/4" />
                    <div className="h-4 bg-fg/10 rounded w-1/2" />
                    <div className="h-4 bg-fg/10 rounded w-2/3" />
                  </div>
                </CardContent>
              </Card>
            ))}
          </div>
        ) : roomTypes.length === 0 ? (
          <Card>
            <CardContent className="py-12 text-center">
              <Bed className="w-12 h-12 mx-auto text-muted mb-4" />
              <p className="text-muted mb-4">{t('list.empty')}</p>
              <Button onClick={() => setIsCreateModalOpen(true)}>
                <Plus className="w-4 h-4 mr-2" />
                {t('list.addFirst')}
              </Button>
            </CardContent>
          </Card>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {roomTypes.map((roomType) => (
              <Card key={roomType.id} className="overflow-hidden rounded-xl hover:shadow-md transition-all">
                {/* Hero Image */}
                <div className="relative h-44 overflow-hidden bg-acc-soft/60">
                  {roomType.images[0] ? (
                    <img
                      src={resizedImage(roomType.images[0].url, 800)}
                      alt={roomType.name}
                      className="w-full h-full object-cover"
                    />
                  ) : (
                    <div className="w-full h-full flex items-center justify-center">
                      <Bed className="w-16 h-16 text-acc/30" />
                    </div>
                  )}
                  
                  {/* Photo Count Badge */}
                  <div className="absolute bottom-3 left-3 flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-black/50 text-white text-xs font-medium backdrop-blur-sm">
                    <Image className="w-3 h-3" />
                    <span>{t('card.photos', { count: roomType.images.length })}</span>
                  </div>
                  
                  {/* Edit Button */}
                  <div className="absolute top-3 left-3">
                    <Button 
                      size="sm" 
                      variant="secondary" 
                      className="bg-panel/90 hover:bg-panel shadow-sm"
                      onClick={() => openEditModal(roomType)}
                    >
                      <Edit className="w-3 h-3 mr-1" />
                      {tc('actions.edit')}
                    </Button>
                  </div>
                </div>
                
                {/* Content */}
                <CardContent className="p-4 space-y-3">
                  {/* Name & Price */}
                  <div className="flex items-start justify-between">
                    <div className="min-w-0">
                      <h4 className="font-semibold text-fg text-base">{roomType.name}</h4>
                      {roomType.description && (
                        <p className="text-sm text-muted mt-0.5 line-clamp-1">{roomType.description}</p>
                      )}
                    </div>
                    <div className="text-right shrink-0 ml-2">
                      <span className="font-bold text-acc text-lg">
                        {labels.money(roomType.pricing[0]?.weekdayPrice || 0)}
                      </span>
                      <span className="text-xs text-muted block">{t('card.perNight')}</span>
                    </div>
                  </div>
                  
                  {/* Specs Grid */}
                  <div className="grid grid-cols-3 gap-2 p-2.5 rounded-lg bg-fg/[0.03] text-center">
                    <div>
                      <p className="text-[10px] text-muted uppercase font-semibold tracking-wide">{t('card.inventory')}</p>
                      <p className="font-bold text-fg">{t('card.roomCount', { count: roomType.totalRooms })}</p>
                    </div>
                    <div>
                      <p className="text-[10px] text-muted uppercase font-semibold tracking-wide">{t('card.area')}</p>
                      <p className="font-bold text-fg">{roomType.area ? `${roomType.area} m²` : '—'}</p>
                    </div>
                    <div
                      title={t('card.capacityTitle', {
                        count: roomType.maxOccupancy,
                        adults: roomType.maxAdults,
                        children: roomType.maxChildren,
                        base: roomType.baseOccupancy,
                      })}
                    >
                      <p className="text-[10px] text-muted uppercase font-semibold tracking-wide">{t('card.capacity')}</p>
                      <p className="font-bold text-fg">{t('card.capacityGuests', { count: roomType.maxOccupancy })}</p>
                      <p className="text-[11px] text-muted">{t('card.capacityDetail', { adults: roomType.maxAdults, children: roomType.maxChildren })}</p>
                    </div>
                  </div>
                  
                  {/* Bed Type */}
                  <div className="flex items-center gap-2 text-sm text-muted">
                    {roomType.bedType !== 'SINGLE' && roomType.bedType !== 'TWIN' && roomType.bedType !== 'BUNK' ? (
                      <BedDouble className="w-4 h-4 text-acc" />
                    ) : (
                      <Bed className="w-4 h-4 text-acc" />
                    )}
                    <span>{bedTypeLabel(roomType.bedType)}</span>
                  </div>
                  
                  {/* Amenities */}
                  {roomType.amenities.length > 0 && (
                    <div className="space-y-1.5">
                      <p className="text-[10px] text-muted uppercase font-semibold tracking-wide">{t('card.amenities')}</p>
                      <div className="flex flex-wrap gap-1.5">
                        {roomType.amenities.slice(0, 4).map((a) => {
                          const Icon = getIcon(a.amenity.icon)
                          return (
                            <span
                              key={a.amenity.id}
                              className="flex items-center gap-1 px-2 py-1 rounded-full bg-fg/5 text-fg text-xs"
                            >
                              <Icon className="w-3 h-3 text-muted" aria-hidden="true" />
                              <span>{amenityName(a.amenity.slug, a.amenity.name, labels.locale)}</span>
                            </span>
                          )
                        })}
                        {roomType.amenities.length > 4 && (
                          <span className="px-2 py-1 rounded-full bg-fg/5 text-muted text-xs">
                            +{roomType.amenities.length - 4}
                          </span>
                        )}
                      </div>
                    </div>
                  )}
                  
                  {/* Status */}
                  {roomType.planLockedAt && (
                    <Badge variant="danger" className="mt-2 mr-1.5">{t('card.planLocked')}</Badge>
                  )}
                  {!roomType.isActive && (
                    <Badge variant="secondary" className="mt-2">{t('card.inactive')}</Badge>
                  )}
                </CardContent>
              </Card>
            ))}
          </div>
        )}
          </>
        )}
      </PageContainer>

      {/* Create Modal */}
      <Modal showHeader isOpen={isCreateModalOpen} onClose={() => setIsCreateModalOpen(false)} title={t('header.add')}>
        <ModalBody className="space-y-4">
          <Input
            label={t('form.name')}
            tooltip={t('form.nameTooltip')}
            value={formData.name}
            onChange={(e) => setFormData({ ...formData, name: e.target.value })}
            placeholder={t('form.namePlaceholder')}
            required
          />
          <div>
            <div className="flex items-center justify-between mb-1.5">
              <label className="text-small font-medium text-fg flex items-center gap-1.5">
                <span>{t('form.description')}</span>
                <FieldTooltip content={t('form.descriptionTooltip')} />
              </label>
              <button
                type="button"
                onClick={() => setIsAiModalOpen(true)}
                className="inline-flex items-center gap-1.5 text-xs font-medium text-acc hover:text-acc/80 transition-colors"
              >
                <Sparkles className="w-3.5 h-3.5" />
                Viết bằng AI
              </button>
            </div>
            <Textarea
              value={formData.description}
              onChange={(e) => setFormData({ ...formData, description: e.target.value })}
              placeholder={t('form.descriptionPlaceholder')}
              rows={3}
            />
          </div>
          <EnglishCopy filled={Boolean(formData.en.name || formData.en.description)}>
            <Input
              label={t('form.name')}
              value={formData.en.name}
              onChange={(e) => setFormData({ ...formData, en: { ...formData.en, name: e.target.value } })}
              placeholder={formData.name}
            />
            <Textarea
              label={t('form.description')}
              value={formData.en.description}
              onChange={(e) => setFormData({ ...formData, en: { ...formData.en, description: e.target.value } })}
              placeholder={formData.description}
              rows={3}
            />
          </EnglishCopy>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <Select
              label={t('form.bedType')}
              tooltip={t('form.bedTypeTooltip')}
              value={formData.bedType}
              onChange={(e) => setFormData({ ...formData, bedType: e.target.value })}
            >
              {BED_TYPES.map((value) => (
                <option key={value} value={value}>{t(`bedType.${value}`)}</option>
              ))}
            </Select>
            <Input
              label={t('form.area')}
              tooltip={t('form.areaTooltip')}
              type="number"
              value={formData.area}
              onChange={(e) => setFormData({ ...formData, area: e.target.value })}
              placeholder="25"
            />
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <NumberInput
              label={t('form.totalRooms')}
              tooltip={t('form.totalRoomsTooltip')}
              value={formData.totalRooms}
              onValueChange={(v) => setFormData({ ...formData, totalRooms: v })}
            />
          </div>
          {capacityFieldset}
          {amenityFieldset}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <NumberInput
              label={t('form.weekdayPrice')}
              tooltip={t('form.weekdayPriceTooltip')}
              value={formData.weekdayPrice}
              onValueChange={(v) => setFormData({ ...formData, weekdayPrice: v })}
              placeholder="500000"
            />
            <NumberInput
              label={t('form.weekendPrice')}
              tooltip={t('form.weekendPriceTooltip')}
              value={formData.weekendPrice}
              onValueChange={(v) => setFormData({ ...formData, weekendPrice: v })}
              placeholder="650000"
            />
          </div>

          <SeasonalPackageFields
            value={{
              seasonalRates: formData.seasonalRates,
              breakfastSurcharge: formData.breakfastSurcharge,
              longStayDiscountPercent: formData.longStayDiscountPercent,
              longStayMinNights: formData.longStayMinNights,
            }}
            onChange={(next) => setFormData({ ...formData, ...next })}
            onOpenAiPricing={() => {
              setIsCreateModalOpen(false)
              setActiveTab('pricing')
            }}
          />
        </ModalBody>
        <ModalFooter>
          <Button variant="secondary" onClick={() => setIsCreateModalOpen(false)}>
            {tc('actions.cancel')}
          </Button>
          <Button onClick={handleCreate} disabled={isSaving || !formData.name || !!formProblem}>
            {isSaving ? tc('actions.saving') : t('create.submit')}
          </Button>
        </ModalFooter>
      </Modal>

      {/* Edit Modal */}
      <Modal showHeader isOpen={isEditModalOpen} onClose={() => setIsEditModalOpen(false)} title={t('edit.title')}>
        <ModalBody className="space-y-4">
          {selectedRoomType && selectedProperty && (
            <RoomTypePhotos
              propertyId={selectedProperty}
              roomTypeId={selectedRoomType.id}
              photos={selectedRoomType.images}
              onChange={(images) => {
                // Saved already: show it in the dialog and on the card behind it.
                setSelectedRoomType((current) => (current ? { ...current, images } : current))
                setRoomTypes((list) => list.map((rt) => (rt.id === selectedRoomType.id ? { ...rt, images } : rt)))
              }}
            />
          )}
          <Input
            label={t('form.name')}
            tooltip={t('form.nameTooltip')}
            value={formData.name}
            onChange={(e) => setFormData({ ...formData, name: e.target.value })}
            required
          />
          <div>
            <div className="flex items-center justify-between mb-1.5">
              <label className="text-small font-medium text-fg flex items-center gap-1.5">
                <span>{t('form.description')}</span>
                <FieldTooltip content={t('form.descriptionTooltip')} />
              </label>
              <button
                type="button"
                onClick={() => setIsAiModalOpen(true)}
                className="inline-flex items-center gap-1.5 text-xs font-medium text-acc hover:text-acc/80 transition-colors"
              >
                <Sparkles className="w-3.5 h-3.5" />
                Viết bằng AI
              </button>
            </div>
            <Textarea
              value={formData.description}
              onChange={(e) => setFormData({ ...formData, description: e.target.value })}
              rows={3}
            />
          </div>
          <EnglishCopy filled={Boolean(formData.en.name || formData.en.description)}>
            <Input
              label={t('form.name')}
              value={formData.en.name}
              onChange={(e) => setFormData({ ...formData, en: { ...formData.en, name: e.target.value } })}
              placeholder={formData.name}
            />
            <Textarea
              label={t('form.description')}
              value={formData.en.description}
              onChange={(e) => setFormData({ ...formData, en: { ...formData.en, description: e.target.value } })}
              placeholder={formData.description}
              rows={3}
            />
          </EnglishCopy>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <Select
              label={t('form.bedType')}
              tooltip={t('form.bedTypeTooltip')}
              value={formData.bedType}
              onChange={(e) => setFormData({ ...formData, bedType: e.target.value })}
            >
              {BED_TYPES.map((value) => (
                <option key={value} value={value}>{t(`bedType.${value}`)}</option>
              ))}
            </Select>
            <Input
              label={t('form.area')}
              tooltip={t('form.areaTooltip')}
              type="number"
              value={formData.area}
              onChange={(e) => setFormData({ ...formData, area: e.target.value })}
            />
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <NumberInput
              label={t('form.totalRooms')}
              tooltip={t('form.totalRoomsTooltip')}
              value={formData.totalRooms}
              onValueChange={(v) => setFormData({ ...formData, totalRooms: v })}
              disabled={!!selectedRoomType && roomsOf(selectedRoomType.id).length > 0}
              hint={selectedRoomType && roomsOf(selectedRoomType.id).length > 0 ? t('form.totalRoomsListed') : undefined}
            />
          </div>
          {capacityFieldset}
          {amenityFieldset}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <NumberInput
              label={t('form.weekdayPrice')}
              tooltip={t('form.weekdayPriceTooltip')}
              value={formData.weekdayPrice}
              onValueChange={(v) => setFormData({ ...formData, weekdayPrice: v })}
            />
            <NumberInput
              label={t('form.weekendPrice')}
              tooltip={t('form.weekendPriceTooltip')}
              value={formData.weekendPrice}
              onValueChange={(v) => setFormData({ ...formData, weekendPrice: v })}
            />
          </div>

          <SeasonalPackageFields
            value={{
              seasonalRates: formData.seasonalRates,
              breakfastSurcharge: formData.breakfastSurcharge,
              longStayDiscountPercent: formData.longStayDiscountPercent,
              longStayMinNights: formData.longStayMinNights,
            }}
            onChange={(next) => setFormData({ ...formData, ...next })}
            onOpenAiPricing={() => {
              setIsEditModalOpen(false)
              setActiveTab('pricing')
            }}
          />
        </ModalBody>
        <ModalFooter>
          <Button variant="secondary" onClick={() => setIsEditModalOpen(false)}>
            {tc('actions.cancel')}
          </Button>
          <Button onClick={handleUpdate} disabled={isSaving || !formData.name || !!formProblem}>
            {isSaving ? tc('actions.saving') : t('edit.submit')}
          </Button>
        </ModalFooter>
      </Modal>

      {/* Maintenance Modal */}
      <Modal showHeader isOpen={isMaintenanceModalOpen} onClose={() => setIsMaintenanceModalOpen(false)} title={t('maintenance.add')}>
        <ModalBody className="space-y-4">
          <Select
            label={t('maintenance.form.roomType')}
            value={maintenanceForm.roomTypeId}
            onChange={(e) => setMaintenanceForm({ ...maintenanceForm, roomTypeId: e.target.value, roomId: '' })}
          >
            <option value="">{t('maintenance.form.chooseRoomType')}</option>
            {roomTypes.map((rt) => (
              <option key={rt.id} value={rt.id}>{rt.name}</option>
            ))}
          </Select>
          {maintenanceForm.roomTypeId && roomsOf(maintenanceForm.roomTypeId).length > 0 && (
            <Select
              label={t('maintenance.form.room')}
              value={maintenanceForm.roomId}
              onChange={(e) => setMaintenanceForm({ ...maintenanceForm, roomId: e.target.value })}
            >
              <option value="">{t('maintenance.form.anyRoom')}</option>
              {roomsOf(maintenanceForm.roomTypeId).filter((r) => r.isActive).map((r) => (
                <option key={r.id} value={r.id}>{r.number}</option>
              ))}
            </Select>
          )}
          <div className="grid grid-cols-2 gap-4">
            <Input
              label={t('maintenance.form.startDate')}
              type="date"
              value={maintenanceForm.startDate}
              onChange={(e) => setMaintenanceForm({ ...maintenanceForm, startDate: e.target.value })}
            />
            <Input
              label={t('maintenance.form.endDate')}
              type="date"
              value={maintenanceForm.endDate}
              onChange={(e) => setMaintenanceForm({ ...maintenanceForm, endDate: e.target.value })}
              min={maintenanceForm.startDate}
            />
          </div>
          <Input
            label={t('maintenance.form.reason')}
            value={maintenanceForm.reason}
            onChange={(e) => setMaintenanceForm({ ...maintenanceForm, reason: e.target.value })}
            placeholder={t('maintenance.form.reasonPlaceholder')}
          />
          <Textarea
            label={t('maintenance.form.notes')}
            value={maintenanceForm.notes}
            onChange={(e) => setMaintenanceForm({ ...maintenanceForm, notes: e.target.value })}
            placeholder={t('maintenance.form.notesPlaceholder')}
            rows={2}
          />
          <div className="bg-warn-soft border border-warn/30 rounded-lg p-3 text-sm text-warn">
            <AlertCircle className="w-4 h-4 inline mr-2" />
            {t('maintenance.form.warning')}
          </div>
        </ModalBody>
        <ModalFooter>
          <Button variant="secondary" onClick={() => setIsMaintenanceModalOpen(false)}>
            {tc('actions.cancel')}
          </Button>
          <Button onClick={handleCreateMaintenance} disabled={isSaving || !maintenanceForm.roomTypeId}>
            {isSaving ? tc('actions.saving') : t('maintenance.form.submit')}
          </Button>
        </ModalFooter>
      </Modal>

      {/* AI Content Writer Modal */}
      <AiWriterModal
        isOpen={isAiModalOpen}
        onClose={() => setIsAiModalOpen(false)}
        propertyId={selectedProperty}
        contentType="ROOM_DESCRIPTION"
        initialRoomName={formData.name}
        initialArea={formData.area ? parseFloat(formData.area) : null}
        initialBedType={formData.bedType}
        onApply={handleApplyAiRoom}
      />
    </div>
  )
}
