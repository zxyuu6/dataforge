'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { useAuth } from '@/lib/auth-context';
import { ArrowRight, Lock, Mail, ShieldAlert, UserCheck } from 'lucide-react';

export default function LoginPage() {
  const { login, isLoading } = useAuth();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    try {
      await login(email, password);
    } catch (err: any) {
      setError(err.message || 'Failed to authenticate. Please check credentials.');
    }
  };

  const fillQuickCredentials = (demoEmail: string, demoPass: string) => {
    setEmail(demoEmail);
    setPassword(demoPass);
    setError(null);
  };

  return (
    <div className="min-h-screen bg-graphite-950 flex items-center justify-center p-4 selection:bg-emerald-500 selection:text-white">
      <div className="w-full max-w-md bg-graphite-900 border border-graphite-800 rounded-3xl p-8 shadow-2xl relative overflow-hidden">
        <div className="text-center mb-8">
          <div className="w-12 h-12 rounded-2xl bg-emerald-500/10 border border-emerald-500/30 flex items-center justify-center text-emerald-400 font-black text-xl mx-auto mb-3">
            DF
          </div>
          <h2 className="text-xl font-bold text-warm-50 tracking-tight">Sign in to DATAFORGE AI</h2>
          <p className="text-xs text-graphite-400 mt-1">Access your isolated data intelligence workspace</p>
        </div>

        <div className="mb-6 p-3 rounded-xl bg-graphite-850 border border-graphite-700/60">
          <p className="text-[10px] uppercase font-bold tracking-wider text-graphite-400 mb-2 flex items-center gap-1.5">
            <UserCheck className="w-3.5 h-3.5 text-emerald-400" />
            Quick Demo Accounts (1-Click)
          </p>
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => fillQuickCredentials('admin@dataforge.ai', 'Admin@DataForge2026!')}
              className="px-2.5 py-1.5 rounded-lg bg-graphite-800 hover:bg-graphite-700 text-left border border-graphite-700 text-[11px] text-warm-50"
            >
              <div className="font-semibold text-emerald-400">System Admin</div>
              <div className="text-[10px] text-graphite-400">Full Platform Access</div>
            </button>
            <button
              type="button"
              onClick={() => fillQuickCredentials('analyst@dataforge.ai', 'Analyst@DataForge2026!')}
              className="px-2.5 py-1.5 rounded-lg bg-graphite-800 hover:bg-graphite-700 text-left border border-graphite-700 text-[11px] text-warm-50"
            >
              <div className="font-semibold text-cyan-400">Data Analyst</div>
              <div className="text-[10px] text-graphite-400">Standard User Flow</div>
            </button>
          </div>
        </div>

        {error && (
          <div className="mb-5 p-3 rounded-xl bg-red-500/10 border border-red-500/30 flex items-center gap-2 text-xs text-red-400">
            <ShieldAlert className="w-4 h-4 flex-shrink-0" />
            <span>{error}</span>
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="block text-xs font-semibold text-graphite-300 mb-1.5">Work Email</label>
            <div className="relative">
              <Mail className="w-4 h-4 text-graphite-500 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="name@company.com"
                className="w-full pl-9 pr-3 py-2.5 bg-graphite-950 border border-graphite-700 rounded-xl text-xs text-warm-50 focus:outline-none focus:border-emerald-500"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-graphite-300 mb-1.5">Password</label>
            <div className="relative">
              <Lock className="w-4 h-4 text-graphite-500 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="password"
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="••••••••••••"
                className="w-full pl-9 pr-3 py-2.5 bg-graphite-950 border border-graphite-700 rounded-xl text-xs text-warm-50 focus:outline-none focus:border-emerald-500"
              />
            </div>
          </div>

          <button
            type="submit"
            disabled={isLoading}
            className="w-full py-2.5 px-4 rounded-xl bg-emerald-500 hover:bg-emerald-600 text-graphite-950 text-xs font-bold flex items-center justify-center gap-2 shadow-md shadow-emerald-500/20 disabled:opacity-50 mt-2"
          >
            {isLoading ? <span>Authenticating...</span> : (<><span>Sign In to Workspace</span><ArrowRight className="w-4 h-4" /></>)}
          </button>
        </form>

        <div className="mt-6 text-center text-xs text-graphite-400">
          Don't have an account yet? <Link href="/register" className="text-emerald-400 font-semibold hover:underline">Register here</Link>
        </div>
      </div>
    </div>
  );
}
