import { notFound, redirect } from 'next/navigation';
import { workspaceUrl } from '@/lib/workspaces';
import { requireHubUser } from '@/lib/hub-session';

export const dynamic = 'force-dynamic';

export default async function WorkspaceRedirect({ params }: { params: Promise<{ workspace: string }> }) {
  const { workspace } = await params;
  if (workspace !== 'sale' && workspace !== 'egp' && workspace !== 'doc') notFound();
  const user = await requireHubUser(workspace);
  if (!user.permissions[`workspace_${workspace}`]) redirect('/');
  redirect(workspaceUrl(workspace));
}
