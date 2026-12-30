import { NextRequest, NextResponse } from 'next/server';
import { authBackend, hubHeaders, hubOrigin, hubUser } from '@/lib/hub-session';
import { workspaceUrl } from '@/lib/workspaces';

export async function GET(request: NextRequest) {
  const rawNext = request.nextUrl.searchParams.get('next');
  const validNext = rawNext === 'sale' || rawNext === 'doc' || rawNext === 'egp' ? rawNext : null;
  const user = await hubUser();
  if (user) {
    if (validNext && user.permissions[`workspace_${validNext}`]) {
      return NextResponse.redirect(new URL(workspaceUrl(validNext)));
    }
    return NextResponse.redirect(new URL('/', hubOrigin));
  }
  const upstream = await fetch(new URL('/__hub/login', authBackend), {
    headers: hubHeaders(),
    cache: 'no-store',
    signal: AbortSignal.timeout(10000),
  });
  if (!upstream.ok) return new Response('ระบบเข้าสู่ระบบยังไม่พร้อมใช้งาน', { status: 503 });
  return new Response(upstream.body, {
    headers: {
      'Content-Type': 'text/html; charset=utf-8',
      'Cache-Control': 'no-store',
      'X-Frame-Options': 'DENY',
    },
  });
}
