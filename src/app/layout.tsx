import './globals.css';
import type { Metadata } from 'next';

export const metadata: Metadata = {
  title: 'AP Master Access Control',
  description: 'Centralized PIN & Lock Dashboard',
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body className="bg-neutral-950 text-neutral-100 antialiased">{children}</body>
    </html>
  );
}
