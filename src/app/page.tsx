'use client';

import { useState } from 'react';

type AppConfig = {
  app_id: string;
  display_name: string;
  is_locked: boolean;
  access_pin: string;
  updated_at: string;
};

export default function AdminDashboard() {
  const [password, setPassword] = useState('');
  const [authenticated, setAuthenticated] = useState(false);
  const [apps, setApps] = useState<AppConfig[]>([]);
  const [error, setError] = useState('');
  const [newAppId, setNewAppId] = useState('');
  const [newName, setNewName] = useState('');
  const [newPin, setNewPin] = useState('');

  async function loadApps(pw: string) {
    setError('');
    const res = await fetch('/api/admin/apps', {
      headers: { Authorization: `Bearer ${pw}` },
      cache: 'no-store',
    });
    if (!res.ok) {
      setError('Invalid master password.');
      return;
    }
    const data = await res.json();
    setApps(data.apps || []);
    setAuthenticated(true);
  }

  async function updateApp(app: AppConfig, patch: Partial<AppConfig>) {
    const updated = { ...app, ...patch };
    const res = await fetch('/api/admin/apps', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${password}`,
      },
      body: JSON.stringify(updated),
    });
    if (res.ok) {
      const data = await res.json();
      setApps((prev) => prev.map((a) => (a.app_id === app.app_id ? data.app : a)));
    }
  }

  async function addApp(e: React.FormEvent) {
    e.preventDefault();
    if (!newAppId || !newPin) return;
    const res = await fetch('/api/admin/apps', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${password}`,
      },
      body: JSON.stringify({
        app_id: newAppId,
        display_name: newName || newAppId,
        is_locked: true,
        access_pin: newPin,
      }),
    });
    if (res.ok) {
      setNewAppId('');
      setNewName('');
      setNewPin('');
      loadApps(password);
    }
  }

  if (!authenticated) {
    return (
      <main className="min-h-screen flex items-center justify-center p-6">
        <div className="w-full max-w-sm border border-neutral-800 bg-neutral-900 rounded-xl p-6 space-y-4">
          <h1 className="text-xl font-semibold">AP Master Control</h1>
          <input
            type="password"
            placeholder="Master Password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            onKeyDown={(e) => e.key === 'Enter' && loadApps(password)}
            className="w-full rounded-lg bg-neutral-950 border border-neutral-800 px-3 py-2 outline-none focus:border-white"
          />
          {error && <p className="text-sm text-red-400">{error}</p>}
          <button
            onClick={() => loadApps(password)}
            className="w-full rounded-lg bg-white text-black font-medium py-2 hover:bg-neutral-200 transition"
          >
            Unlock Dashboard
          </button>
        </div>
      </main>
    );
  }

  return (
    <main className="max-w-4xl mx-auto p-6 space-y-8">
      <div className="flex items-center justify-between border-b border-neutral-800 pb-4">
        <div>
          <h1 className="text-2xl font-semibold">Master Access Panel</h1>
          <p className="text-sm text-neutral-400">Toggle security or rotate PINs across all Vercel, Render & Supabase apps.</p>
        </div>
        <button
          onClick={() => loadApps(password)}
          className="text-sm border border-neutral-700 rounded-lg px-3 py-1.5 hover:bg-neutral-800"
        >
          Refresh
        </button>
      </div>

      <div className="grid gap-4 md:grid-cols-2">
        {apps.map((app) => (
          <div key={app.app_id} className="border border-neutral-800 bg-neutral-900 rounded-xl p-5 space-y-4">
            <div className="flex items-center justify-between">
              <div>
                <h2 className="font-semibold text-lg">{app.display_name}</h2>
                <p className="text-xs text-neutral-500 font-mono">{app.app_id}</p>
              </div>
              <button
                onClick={() => updateApp(app, { is_locked: !app.is_locked })}
                className={`px-3 py-1 rounded-full text-xs font-medium transition ${
                  app.is_locked
                    ? 'bg-red-500/20 text-red-300 border border-red-500/40'
                    : 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/40'
                }`}
              >
                {app.is_locked ? 'LOCKED' : 'OPEN (NO PIN)'}
              </button>
            </div>

            <div className="flex gap-2">
              <input
                type="text"
                defaultValue={app.access_pin}
                onBlur={(e) => {
                  if (e.target.value !== app.access_pin) {
                    updateApp(app, { access_pin: e.target.value });
                  }
                }}
                className="flex-1 rounded-lg bg-neutral-950 border border-neutral-800 px-3 py-1.5 text-sm font-mono outline-none focus:border-white"
              />
              <button
                onClick={() => updateApp(app, { is_locked: !app.is_locked })}
                className="text-xs border border-neutral-700 rounded-lg px-3 py-1.5 hover:bg-neutral-800"
              >
                {app.is_locked ? 'Remove Lock' : 'Enable Lock'}
              </button>
            </div>
          </div>
        ))}
      </div>

      <form onSubmit={addApp} className="border border-neutral-800 bg-neutral-900 rounded-xl p-5 space-y-3">
        <h3 className="font-medium">+ Register New App</h3>
        <div className="grid gap-3 md:grid-cols-4">
          <input
            placeholder="app_id (e.g. my-app)"
            value={newAppId}
            onChange={(e) => setNewAppId(e.target.value)}
            className="rounded-lg bg-neutral-950 border border-neutral-800 px-3 py-2 text-sm font-mono"
          />
          <input
            placeholder="Display Name"
            value={newName}
            onChange={(e) => setNewName(e.target.value)}
            className="rounded-lg bg-neutral-950 border border-neutral-800 px-3 py-2 text-sm"
          />
          <input
            placeholder="Initial PIN"
            value={newPin}
            onChange={(e) => setNewPin(e.target.value)}
            className="rounded-lg bg-neutral-950 border border-neutral-800 px-3 py-2 text-sm font-mono"
          />
          <button type="submit" className="rounded-lg bg-white text-black font-medium text-sm py-2 hover:bg-neutral-200">
            Add App
          </button>
        </div>
      </form>
    </main>
  );
}
