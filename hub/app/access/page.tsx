import { redirect } from 'next/navigation';
import { workspaceUrl } from '@/lib/workspaces';
import { requireHubUser } from '@/lib/hub-session';

export const dynamic = 'force-dynamic';

export default async function AccountManagement() {
  const user = await requireHubUser();
  if (user.role !== 'admin') redirect('/');
  redirect(workspaceUrl('doc', 'access_admin'));
}
