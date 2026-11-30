'use client'

import { useParams } from 'next/navigation'
import { useTranslations } from 'next-intl'
import { PageContainer, TitleBlock } from '@/components/layout'
import { Loading } from '@/components/ui'
import { useWorkspace } from '@/lib/hooks/use-workspace'
import { useCan } from '@/components/layout/workspace-context'
import { MembersPanel } from '@/components/workspace/members-panel'

export default function MembersPage() {
  const t = useTranslations('dash.members')
  const params = useParams<{ slug: string }>()
  const { workspace, loading: wsLoading } = useWorkspace()
  const allowed = useCan('members_manage')

  if (wsLoading || !workspace) {
    return (
      <div className="flex items-center justify-center py-24">
        <Loading size="lg" />
      </div>
    )
  }

  return (
    <PageContainer>
      <TitleBlock title={t('title')} lead={t('lead')} />
      <div className="mt-6">
        <MembersPanel
          workspaceId={workspace.id}
          workspaceSlug={params.slug}
          allowed={allowed}
        />
      </div>
    </PageContainer>
  )
}
