import { NextResponse } from 'next/server';
import { authBackend, hubHeaders, hubOrigin, hubUser } from '@/lib/hub-session';

export async function GET() {
  if (await hubUser()) return NextResponse.redirect(new URL('/', hubOrigin));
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
