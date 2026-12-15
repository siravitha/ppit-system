import { NextRequest, NextResponse } from 'next/server';
import { authBackend, hubHeaders, hubOrigin, sessionName, sessionPattern } from '@/lib/hub-session';

const postActions = new Set([
  'login', 'login-card', 'passkeys/login/options', 'passkeys/login/verify', 'logout',
]);
const sessionActions = new Set(['login', 'login-card', 'passkeys/login/verify']);

async function forward(request: NextRequest, action: string) {
  const headers = new Headers(hubHeaders());
  const token = request.cookies.get(sessionName)?.value;
  if (token && sessionPattern.test(token)) headers.set('cookie', `${sessionName}=${token}`);
  const contentType = request.headers.get('content-type');
  if (contentType) headers.set('content-type', contentType);

  const upstream = await fetch(new URL(`/api/auth/${action}`, authBackend), {
    method: request.method,
    headers,
    body: request.method === 'POST' && action !== 'logout' ? await request.text() : undefined,
    cache: 'no-store',
    redirect: 'manual',
    signal: AbortSignal.timeout(15000),
  });
  const cookies = upstream.headers.getSetCookie();
  if (upstream.ok && sessionActions.has(action) && !cookies.some((value) => value.startsWith(`${sessionName}=`))) {
    return NextResponse.json({ error: 'ระบบเข้าสู่ระบบยังไม่พร้อมใช้งาน' }, {
      status: 503,
      headers: { 'Cache-Control': 'no-store' },
    });
  }
  const output = action === 'logout' && upstream.ok
    ? NextResponse.redirect(new URL('/login', hubOrigin), 303)
    : new NextResponse(upstream.body, { status: upstream.status });
  output.headers.set('cache-control', 'no-store');
  if (upstream.headers.has('content-type')) output.headers.set('content-type', upstream.headers.get('content-type')!);
  for (const cookie of cookies) output.headers.append('set-cookie', cookie);
  return output;
}

type Context = { params: Promise<{ action: string[] }> };

export async function GET(request: NextRequest, { params }: Context) {
  const action = (await params).action.join('/');
  if (action !== 'passkeys/status') return new Response(null, { status: 404 });
  return forward(request, action);
}

export async function POST(request: NextRequest, { params }: Context) {
  const action = (await params).action.join('/');
  if (!postActions.has(action)) return new Response(null, { status: 404 });
  if (request.headers.get('origin') !== new URL(hubOrigin).origin) {
    return NextResponse.json({ error: 'การยืนยันที่มาของคำขอไม่สำเร็จ' }, { status: 403 });
  }
  return forward(request, action);
}
