'use client'

import { useRouter } from 'next/navigation'
import { useTranslations } from 'next-intl'
import { PageContainer, TitleBlock } from '@/components/layout'
import { Button, Loading } from '@/components/ui'
import { Settings } from 'lucide-react'
import { useWorkspace } from '@/lib/hooks/use-workspace'
import { routes } from '@/lib/utils/routes'
import { useCan } from '@/components/layout/workspace-context'
import { WorkspaceSettingsPanel } from '@/components/workspace/workspace-settings-panel'

export default function WorkspaceSettingsPage() {
  const t = useTranslations('dash.workspace')
  const router = useRouter()
  const { workspace, loading: wsLoading } = useWorkspace()
  const allowed = useCan('workspace_settings')

  if (wsLoading) return <Loading className="py-24" />

  if (!workspace) {
    return (
      <PageContainer>
        <div className="rounded-box border border-line bg-panel px-6 py-16 text-center">
          <Settings className="w-6 h-6 text-muted mx-auto mb-4" />
          <p className="text-body text-fg mb-2">{t('noWorkspace.title')}</p>
          <p className="text-small text-muted mb-6">{t('noWorkspace.hint')}</p>
          <Button onClick={() => router.push(routes.workspaces())}>
            {t('noWorkspace.goTo')}
          </Button>
        </div>
      </PageContainer>
    )
  }

  return (
    <PageContainer>
      <TitleBlock
        title={t('settings.title')}
        lead={t('settings.description', { name: workspace.name })}
      />
      <div className="mt-6">
        <WorkspaceSettingsPanel
          workspaceId={workspace.id}
          workspaceName={workspace.name}
          allowed={allowed}
        />
      </div>
    </PageContainer>
  )
}
