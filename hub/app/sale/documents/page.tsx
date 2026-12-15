import { redirect } from 'next/navigation';
import { workspaceUrl } from '@/lib/workspaces';
import { requireHubUser } from '@/lib/hub-session';

export const dynamic = 'force-dynamic';

export default async function SalesDocumentsRedirect() {
  const user = await requireHubUser();
  if (!user.permissions.workspace_sale || !user.permissions.page_sale) redirect('/');
  redirect(workspaceUrl('sale', 'sale_quotations'));
}
