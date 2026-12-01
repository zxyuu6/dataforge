'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { useAuth } from '@/lib/auth-context';
import { ArrowRight, Lock, Mail, ShieldAlert, User } from 'lucide-react';

export default function RegisterPage() {
  const { register, isLoading } = useAuth();
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [role, setRole] = useState<'user' | 'admin'>('user');
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    try {
      await register(name, email, password, role);
    } catch (err: any) {
      setError(err.message || 'Failed to create account.');
    }
  };

  return (
    <div className="min-h-screen bg-graphite-950 flex items-center justify-center p-4 selection:bg-emerald-500 selection:text-white">
      <div className="w-full max-w-md bg-graphite-900 border border-graphite-800 rounded-3xl p-8 shadow-2xl">
        <div className="text-center mb-6">
          <div className="w-12 h-12 rounded-2xl bg-emerald-500/10 border border-emerald-500/30 flex items-center justify-center text-emerald-400 font-black text-xl mx-auto mb-3">
            DF
          </div>
          <h2 className="text-xl font-bold text-warm-50 tracking-tight">Create DATAFORGE Account</h2>
          <p className="text-xs text-graphite-400 mt-1">Empower your team with AI-driven intelligence</p>
        </div>

        {error && (
          <div className="mb-5 p-3 rounded-xl bg-red-500/10 border border-red-500/30 flex items-center gap-2 text-xs text-red-400">
            <ShieldAlert className="w-4 h-4 flex-shrink-0" />
            <span>{error}</span>
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="block text-xs font-semibold text-graphite-300 mb-1.5">Full Name</label>
            <div className="relative">
              <User className="w-4 h-4 text-graphite-500 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Nama Lengkap"
                className="w-full pl-9 pr-3 py-2.5 bg-graphite-950 border border-graphite-700 rounded-xl text-xs text-warm-50 focus:outline-none focus:border-emerald-500"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-graphite-300 mb-1.5">Work Email</label>
            <div className="relative">
              <Mail className="w-4 h-4 text-graphite-500 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="email@instansi.id"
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
                placeholder="Minimal 8 karakter"
                className="w-full pl-9 pr-3 py-2.5 bg-graphite-950 border border-graphite-700 rounded-xl text-xs text-warm-50 focus:outline-none focus:border-emerald-500"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-graphite-300 mb-1.5">Account Role</label>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => setRole('user')}
                className={`py-2 px-3 rounded-xl text-xs font-medium border text-left ${
                  role === 'user' ? 'bg-emerald-500/15 border-emerald-500/40 text-emerald-300' : 'bg-graphite-950 border-graphite-700 text-graphite-400'
                }`}
              >
                <div className="font-semibold">Data Analyst</div>
                <div className="text-[10px] text-graphite-400">Personal Workspace</div>
              </button>
              <button
                type="button"
                onClick={() => setRole('admin')}
                className={`py-2 px-3 rounded-xl text-xs font-medium border text-left ${
                  role === 'admin' ? 'bg-emerald-500/15 border-emerald-500/40 text-emerald-300' : 'bg-graphite-950 border-graphite-700 text-graphite-400'
                }`}
              >
                <div className="font-semibold">Platform Admin</div>
                <div className="text-[10px] text-graphite-400">Catalog & Moderation</div>
              </button>
            </div>
          </div>

          <button
            type="submit"
            disabled={isLoading}
            className="w-full py-2.5 px-4 rounded-xl bg-emerald-500 hover:bg-emerald-600 text-graphite-950 text-xs font-bold flex items-center justify-center gap-2 shadow-md shadow-emerald-500/20 disabled:opacity-50 mt-2"
          >
            {isLoading ? <span>Creating Account...</span> : (<><span>Create Workspace & Start</span><ArrowRight className="w-4 h-4" /></>)}
          </button>
        </form>

        <div className="mt-6 text-center text-xs text-graphite-400">
          Already registered? <Link href="/login" className="text-emerald-400 font-semibold hover:underline">Sign in</Link>
        </div>
      </div>
    </div>
  );
}
