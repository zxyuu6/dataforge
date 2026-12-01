'use client';

import React from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import {
  LayoutDashboard,
  FolderGit2,
  Globe2,
  Share2,
  BotMessageSquare,
  BarChart3,
  TrendingUp,
  FileText,
  Settings,
  ShieldCheck,
  LogOut,
  Sparkles,
  X
} from 'lucide-react';
import { useAuth } from '@/lib/auth-context';

const navItems = [
  { label: 'Overview', href: '/overview', icon: LayoutDashboard },
  { label: 'My Workspace', href: '/workspace', icon: FolderGit2 },
  { label: 'Public Insights', href: '/public-insights', icon: Globe2 },
  { label: 'Community Gallery', href: '/community-gallery', icon: Share2 },
  { label: 'AI Data Analyst', href: '/ai-analyst', icon: BotMessageSquare, badge: 'AI' },
  { label: 'Dashboard Builder', href: '/dashboards', icon: BarChart3 },
  { label: 'Predictive Analytics', href: '/analytics', icon: TrendingUp },
  { label: 'Reports', href: '/reports', icon: FileText },
  { label: 'Settings', href: '/settings', icon: Settings },
  { label: 'Privacy & Security', href: '/settings/security', icon: ShieldCheck },
];

export default function Sidebar({ mobileOpen, onClose }: { mobileOpen?: boolean; onClose?: () => void }) {
  const pathname = usePathname();
  const { user, logout } = useAuth();

  return (
    <>
      {mobileOpen && (
        <div
          className="fixed inset-0 bg-black/60 z-30 lg:hidden"
          onClick={onClose}
        />
      )}
      <aside
        className={`fixed left-0 top-0 bottom-0 w-64 bg-graphite-950 border-r border-graphite-800 flex flex-col z-40 select-none transition-transform duration-200 ${
          mobileOpen ? 'translate-x-0' : '-translate-x-full lg:translate-x-0'
        }`}
      >
        <div className="h-16 px-5 flex items-center justify-between border-b border-graphite-800">
          <Link href="/overview" onClick={onClose} className="flex items-center gap-3 group">
            <div className="w-9 h-9 rounded-lg bg-emerald-500/10 border border-emerald-500/30 flex items-center justify-center text-emerald-400 font-black text-lg tracking-wider group-hover:scale-105 transition-all">
              DF
            </div>
            <div>
              <div className="flex items-center gap-1.5">
                <span className="font-bold text-sm tracking-widest text-warm-50">DATAFORGE</span>
                <span className="text-[10px] px-1.5 py-0.5 rounded bg-emerald-500/20 text-emerald-400 font-semibold uppercase">
                  AI
                </span>
              </div>
              <p className="text-[10px] text-graphite-400 font-mono tracking-tighter">DATA INTELLIGENCE</p>
            </div>
          </Link>
          <button onClick={onClose} className="lg:hidden text-graphite-400 hover:text-warm-50">
            <X className="w-4 h-4" />
          </button>
          <div className="hidden lg:block w-2 h-2 rounded-full bg-emerald-500 animate-pulse" title="Core Engine Online" />
        </div>

        <div className="flex-1 py-4 px-3 overflow-y-auto space-y-1">
          <div className="px-3 pb-2 text-[10px] font-semibold tracking-wider text-graphite-500 uppercase">
            Platform Ecosystem
          </div>
          {navItems.map((item) => {
            const Icon = item.icon;
            const isActive = item.href === '/settings'
              ? pathname === '/settings'
              : pathname === item.href || pathname.startsWith(`${item.href}/`);
            return (
              <Link
                key={item.href}
                href={item.href}
                onClick={onClose}
                className={`flex items-center justify-between px-3 py-2.5 rounded-lg text-xs font-medium transition-all group ${
                  isActive
                    ? 'bg-emerald-500/15 text-emerald-400 border border-emerald-500/30 shadow-sm'
                    : 'text-graphite-300 hover:text-warm-50 hover:bg-graphite-850 border border-transparent'
                }`}
              >
                <div className="flex items-center gap-3">
                  <Icon
                    className={`w-4 h-4 transition-colors ${
                      isActive ? 'text-emerald-400' : 'text-graphite-400 group-hover:text-warm-50'
                    }`}
                  />
                  <span>{item.label}</span>
                </div>
                {item.badge && (
                  <span className="text-[9px] px-1.5 py-0.5 rounded-full bg-emerald-500/20 text-emerald-400 font-mono font-semibold flex items-center gap-1">
                    <Sparkles className="w-2.5 h-2.5" />
                    {item.badge}
                  </span>
                )}
              </Link>
            );
          })}
        </div>

        <div className="p-3 border-t border-graphite-800 bg-graphite-900/60">
          <div className="p-2.5 rounded-lg bg-graphite-850 border border-graphite-800 flex items-center justify-between">
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="w-8 h-8 rounded-full bg-emerald-500/20 border border-emerald-500/40 flex items-center justify-center text-emerald-300 font-bold text-xs uppercase flex-shrink-0">
                {user ? user.name.slice(0, 2) : 'DF'}
              </div>
              <div className="min-w-0 flex-1">
                <p className="text-xs font-medium text-warm-50 truncate">{user ? user.name : 'Data Analyst'}</p>
                <div className="flex items-center gap-1.5">
                  <span className="text-[9px] uppercase font-mono px-1 bg-graphite-700 text-graphite-300 rounded">
                    {user ? user.role : 'user'}
                  </span>
                  <span className="text-[10px] text-graphite-400 truncate">{user?.email}</span>
                </div>
              </div>
            </div>
            <button
              onClick={() => logout()}
              title="Sign Out"
              className="p-1.5 text-graphite-400 hover:text-red-400 hover:bg-red-500/10 rounded-md transition-colors"
            >
              <LogOut className="w-4 h-4" />
            </button>
          </div>
        </div>
      </aside>
    </>
  );
}
