export const workspaces = {
  sale: {
    name: 'PPIT Sale',
    description: 'งานขาย ใบเสนอราคา และเอกสารขาย',
    port: 3001,
    origin: process.env.PPIT_SALE_ORIGIN,
  },
  egp: {
    name: 'PPIT e-GP',
    description: 'ติดตามประกาศจัดซื้อจัดจ้างภาครัฐ',
    port: 3003,
    origin: process.env.PPIT_EGP_ORIGIN,
  },
  doc: {
    name: 'PPIT Doc',
    description: 'ทะเบียนหนังสือ เอกสารออก และสัญญา',
    port: 3002,
    origin: process.env.PPIT_DOC_ORIGIN,
  },
} as const;

export function workspaceUrl(workspace: keyof typeof workspaces, page?: string) {
  const { origin, port } = workspaces[workspace];
  const url = new URL('/', origin || `http://localhost:${port}`);
  if (page) url.searchParams.set('page', page);
  return url.toString();
}
