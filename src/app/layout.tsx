import './globals.css';
import type { Metadata } from 'next';

export const metadata: Metadata = {
  title: 'AP Master Vault — Access & PIN Manager',
  description: 'Centralized password manager style dashboard for app lock controls and PINs',
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className="dark">
      <body className="min-h-screen bg-[#09090b] text-zinc-100 antialiased selection:bg-indigo-500/30 selection:text-indigo-200">
        {children}
      </body>
    </html>
  );
}
