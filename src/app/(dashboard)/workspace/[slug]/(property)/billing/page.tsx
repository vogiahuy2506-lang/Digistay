'use client'

import { useTranslations } from 'next-intl'
import { PageContainer, TitleBlock } from '@/components/layout'
import { Loading } from '@/components/ui'
import { useWorkspace } from '@/lib/hooks/use-workspace'
import { useCan } from '@/components/layout/workspace-context'
import { BillingPanel } from '@/components/workspace/billing-panel'

export default function BillingPage() {
  const t = useTranslations('dash.billing')
  const { workspace, loading: wsLoading } = useWorkspace()
  const allowed = useCan('billing_manage')

  if (wsLoading || !workspace) return <Loading className="py-24" />

  return (
    <PageContainer>
      <TitleBlock title={t('title')} lead={t('lead', { workspace: workspace.name })} />
      <div className="mt-8">
        <BillingPanel
          workspaceId={workspace.id}
          workspaceSlug={workspace.slug}
          allowed={allowed}
        />
      </div>
    </PageContainer>
  )
}
