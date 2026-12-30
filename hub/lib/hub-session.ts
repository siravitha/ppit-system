import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';

export const hubOrigin = process.env.PPIT_HUB_ORIGIN || 'http://localhost:3000';
export const authBackend = process.env.PPIT_AUTH_BACKEND_ORIGIN || 'http://127.0.0.1:3002';
export const sessionName = 'ppit_hub_session';
export const sessionPattern = /^[A-Za-z0-9_.-]+$/;

export function hubHeaders() {
  const origin = new URL(hubOrigin);
  return {
    'x-ppit-hub-key': process.env.PPIT_HUB_AUTH_KEY || '',
    'x-forwarded-host': origin.host,
    'x-forwarded-proto': origin.protocol.slice(0, -1),
  };
}

interface HubUser {
  full_name: string;
  role: string;
  permissions: Record<string, boolean>;
  must_change_password: boolean;
}

export async function hubUser(): Promise<HubUser | null> {
  const token = (await cookies()).get(sessionName)?.value;
  if (!token || !sessionPattern.test(token)) return null;
  const response = await fetch(new URL('/api/auth/me', authBackend), {
    headers: { ...hubHeaders(), cookie: `${sessionName}=${token}` },
    cache: 'no-store',
    signal: AbortSignal.timeout(5000),
  });
  if (response.status === 401 || response.status === 403) return null;
  if (!response.ok) throw new Error('PPIT authentication service unavailable');
  return (await response.json()).user;
}

export async function requireHubUser(nextWorkspace?: 'sale' | 'doc' | 'egp') {
  const user = await hubUser();
  if (!user) redirect(nextWorkspace ? `/login?next=${nextWorkspace}` : '/login');
  return user;
}
