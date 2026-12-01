'use client';

import React from 'react';
import AppShell from '@/components/layout/AppShell';
import { useAuth } from '@/lib/auth-context';
import { User } from 'lucide-react';

export default function SettingsPage() {
  const { user } = useAuth();

  return (
    <AppShell title="Platform Settings" subtitle="Account preferences and tenant configuration">
      <div className="max-w-3xl mx-auto space-y-6">
        <div className="p-6 rounded-2xl bg-graphite-950 border border-graphite-800">
          <h3 className="text-sm font-bold text-warm-50 mb-4 flex items-center gap-2">
            <User className="w-4 h-4 text-emerald-400" />
            <span>Profile & Account</span>
          </h3>
          <div className="space-y-4 text-xs">
            <div>
              <label className="text-graphite-400 block mb-1">Full Name</label>
              <input type="text" disabled value={user?.name || ''} className="w-full px-3 py-2 bg-graphite-900 border border-graphite-800 rounded-lg text-warm-50 cursor-not-allowed" />
            </div>
            <div>
              <label className="text-graphite-400 block mb-1">Email Address</label>
              <input type="email" disabled value={user?.email || ''} className="w-full px-3 py-2 bg-graphite-900 border border-graphite-800 rounded-lg text-warm-50 cursor-not-allowed" />
            </div>
            <div>
              <label className="text-graphite-400 block mb-1">Role & Authority</label>
              <span className="inline-block px-2.5 py-1 rounded bg-graphite-850 border border-graphite-700 text-emerald-400 font-mono uppercase text-[11px]">
                {user?.role}
              </span>
            </div>
          </div>
        </div>
      </div>
    </AppShell>
  );
}
