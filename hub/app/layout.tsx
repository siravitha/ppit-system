import type { Metadata } from 'next';
import type { ReactNode } from 'react';
import './globals.css';

export const metadata: Metadata = {
  title: 'PPIT-System',
  description: 'ทางเข้า PPIT Sale, PPIT e-GP และ PPIT Doc',
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="th">
      <body className="min-h-screen bg-[#f4f6fa] text-slate-900 antialiased">{children}</body>
    </html>
  );
}
