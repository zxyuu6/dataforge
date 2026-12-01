import type { Metadata } from 'next';
import './globals.css';
import { AuthProvider } from '@/lib/auth-context';

export const metadata: Metadata = {
  title: 'DATAFORGE AI — Universal AI-Powered Data Intelligence',
  description: 'Universal AI-Powered Data Intelligence & Business Intelligence Platform for multidomain analytics, automated dashboards, and verifiable AI insights.',
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className="dark">
      <body className="min-h-screen bg-graphite-900 text-graphite-100 antialiased selection:bg-emerald-500 selection:text-white">
        <AuthProvider>{children}</AuthProvider>
      </body>
    </html>
  );
}
