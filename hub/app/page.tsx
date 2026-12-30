import { ArrowUpRight, Files, Landmark, ShieldCheck, ShoppingBag } from 'lucide-react';
import { workspaceUrl, workspaces } from '@/lib/workspaces';
import { requireHubUser } from '@/lib/hub-session';

export const dynamic = 'force-dynamic';

const shortcuts = [
  { workspace: 'sale', icon: ShoppingBag, accent: 'bg-indigo-50 text-indigo-700' },
  { workspace: 'egp', icon: Landmark, accent: 'bg-sky-50 text-sky-700' },
  { workspace: 'doc', icon: Files, accent: 'bg-emerald-50 text-emerald-700' },
] as const;

const ROLE_LABELS: Record<string, string> = {
  admin: 'ผู้ดูแลระบบ',
  approver: 'ผู้อนุมัติ',
  viewer: 'ผู้ดูข้อมูล',
};

export default async function Home() {
  const user = await requireHubUser();
  const visible = shortcuts.filter(({ workspace }) => user.permissions[`workspace_${workspace}`]);
  const roleLabel = ROLE_LABELS[user.role] || 'ผู้ใช้งาน';
  return (
    <main className="mx-auto w-full max-w-6xl px-5 py-12 sm:px-8 sm:py-20">
      <header className="rounded-2xl bg-gradient-to-br from-[#0b132b] via-[#111c3a] to-indigo-950 px-6 py-9 text-white sm:px-10 sm:py-12">
        <h1 className="text-3xl font-bold tracking-tight sm:text-4xl">PPIT-System</h1>
        <div className="mt-3 flex flex-wrap items-center gap-2.5">
          <p className="text-base text-slate-200">{user.full_name}</p>
          <span className="inline-flex items-center rounded-full bg-white/15 px-2.5 py-0.5 text-xs font-semibold text-white ring-1 ring-inset ring-white/25">
            {roleLabel}
          </span>
        </div>
      </header>

      {user.must_change_password && (
        <div
          role="alert"
          className="mt-5 rounded-xl border border-amber-300 bg-amber-50 px-4 py-3 text-sm font-medium text-amber-900"
        >
          เพื่อความปลอดภัย กรุณาเข้าสู่ระบบงานใดก็ได้เพื่อตั้งรหัสผ่านใหม่ก่อนเริ่มใช้งาน
        </div>
      )}

      <nav aria-label="ระบบ PPIT" className="mt-6 grid gap-4 md:grid-cols-3">
        {visible.map(({ workspace, icon: Icon, accent }) => {
          const { name, description } = workspaces[workspace];
          return (
            <a
              key={workspace}
              href={workspaceUrl(workspace)}
              className="group flex min-h-44 flex-col items-start rounded-2xl border border-slate-200 bg-white p-6 shadow-sm transition hover:border-indigo-300 hover:shadow-md focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-indigo-600"
            >
              <div className="flex w-full items-start justify-between">
                <span className={`grid size-11 place-items-center rounded-xl ${accent}`}>
                  <Icon className="size-5" aria-hidden="true" />
                </span>
                <ArrowUpRight className="size-5 text-slate-500 group-hover:text-indigo-700" aria-hidden="true" />
              </div>
              <h2 className="mt-5 text-xl font-bold">{name}</h2>
              <p className="mt-1 text-sm leading-relaxed text-slate-600">{description}</p>
            </a>
          );
        })}
      </nav>
      {!visible.length && <p className="mt-4 text-slate-700">บัญชีนี้ยังไม่ได้รับสิทธิ์เข้าระบบ กรุณาติดต่อผู้ดูแล</p>}
      <div className="mt-6 flex flex-wrap items-center gap-3">
        {user.role === 'admin' && (
          <a href="/access" className="inline-flex min-h-11 items-center gap-2 rounded-xl border border-indigo-200 bg-white px-4 py-2 text-sm font-semibold text-indigo-800 hover:bg-indigo-50 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-indigo-600">
            <ShieldCheck className="size-5" aria-hidden="true" />
            จัดการบัญชีและสิทธิ์
          </a>
        )}
        <form method="post" action="/api/auth/logout">
          <button type="submit" className="min-h-11 rounded-xl border border-slate-200 bg-white px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-100">
            ออกจากระบบ
          </button>
        </form>
      </div>
    </main>
  );
}
