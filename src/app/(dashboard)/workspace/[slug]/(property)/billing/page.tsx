import { redirect } from 'next/navigation'
import { routes } from '@/lib/utils/routes'

export default async function BillingRedirectPage({
  params,
}: {
  params: Promise<{ slug: string }>
}) {
  const { slug } = await params
  redirect(`${routes.workspace(slug)}?accountModal=billing`)
}
