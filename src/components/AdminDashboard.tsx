'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircleIcon,
  CheckCircleIcon,
  CheckIcon,
  ClockIcon,
  CopyIcon,
  DownloadIcon,
  EyeIcon,
  EyeOffIcon,
  GridIcon,
  KeyIcon,
  ListIcon,
  LockIcon,
  LogOutIcon,
  PencilIcon,
  PlusIcon,
  RefreshIcon,
  SearchIcon,
  ShieldIcon,
  SparklesIcon,
  TrashIcon,
  UndoIcon,
  UnlockIcon,
  UploadCloudIcon,
  UploadIcon,
  XIcon,
} from './Icons';

export type AppConfig = {
  app_id: string;
  display_name: string;
  is_locked: boolean;
  access_pin: string;
  updated_at: string;
};

type AppDraft = {
  display_name?: string;
  is_locked?: boolean;
  access_pin?: string;
};

type FilterMode = 'all' | 'locked' | 'open' | 'modified';
type ViewMode = 'cards' | 'table';

type Toast = {
  id: number;
  kind: 'success' | 'error' | 'info';
  message: string;
};

function generateSecurePin(length = 6): string {
  const digits = '0123456789';
  const buf = new Uint32Array(length);
  if (typeof window !== 'undefined' && window.crypto?.getRandomValues) {
    window.crypto.getRandomValues(buf);
    return Array.from(buf, (n) => digits[n % digits.length]).join('');
  }
  return String(Date.now()).slice(-length);
}

async function copyText(text: string): Promise<boolean> {
  try {
    if (navigator.clipboard && window.isSecureContext) {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch {
    // Fallback below
  }
  try {
    const textarea = document.createElement('textarea');
    textarea.value = text;
    textarea.style.position = 'fixed';
    textarea.style.left = '-9999px';
    textarea.style.top = '-9999px';
    document.body.appendChild(textarea);
    textarea.focus();
    textarea.select();
    const ok = document.execCommand('copy');
    document.body.removeChild(textarea);
    return ok;
  } catch {
    return false;
  }
}

function formatRelativeTime(iso: string): string {
  const time = new Date(iso).getTime();
  if (Number.isNaN(time)) return 'Just now';
  const diffSec = Math.floor((Date.now() - time) / 1000);
  if (diffSec < 45) return 'Just now';
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return `${diffMin}m ago`;
  const diffHr = Math.floor(diffMin / 60);
  if (diffHr < 24) return `${diffHr}h ago`;
  const diffDay = Math.floor(diffHr / 24);
  if (diffDay < 30) return `${diffDay}d ago`;
  return new Date(iso).toLocaleDateString(undefined, {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });
}

function getInitials(name: string): string {
  const words = name.trim().split(/[\s-_]+/).filter(Boolean);
  if (words.length === 0) return 'AP';
  if (words.length === 1) return words[0].slice(0, 2).toUpperCase();
  return (words[0][0] + words[1][0]).toUpperCase();
}

const AVATAR_TONES = [
  'bg-indigo-500/15 text-indigo-300 border-indigo-500/30',
  'bg-sky-500/15 text-sky-300 border-sky-500/30',
  'bg-violet-500/15 text-violet-300 border-violet-500/30',
  'bg-cyan-500/15 text-cyan-300 border-cyan-500/30',
  'bg-teal-500/15 text-teal-300 border-teal-500/30',
  'bg-amber-500/15 text-amber-300 border-amber-500/30',
];

function getAvatarTone(appId: string): string {
  let hash = 0;
  for (let i = 0; i < appId.length; i++) {
    hash = (hash * 31 + appId.charCodeAt(i)) | 0;
  }
  return AVATAR_TONES[Math.abs(hash) % AVATAR_TONES.length];
}

function isSameAsServer(serverApp: AppConfig | undefined, merged: AppConfig): boolean {
  if (!serverApp) return false;
  return (
    serverApp.display_name === merged.display_name &&
    serverApp.is_locked === merged.is_locked &&
    serverApp.access_pin === merged.access_pin
  );
}

function normalizeAppId(value: string): string {
  return value.trim().toLowerCase().replace(/\s+/g, '-');
}

export default function AdminDashboard() {
  const [password, setPassword] = useState('');
  const [showMasterPw, setShowMasterPw] = useState(false);
  const [authenticated, setAuthenticated] = useState(false);
  const [authLoading, setAuthLoading] = useState(false);
  const [authError, setAuthError] = useState('');

  const [apps, setApps] = useState<AppConfig[]>([]);
  const [drafts, setDrafts] = useState<Record<string, AppDraft>>({});
  const [pendingNewApps, setPendingNewApps] = useState<AppConfig[]>([]);
  const [lastFetchedAt, setLastFetchedAt] = useState<Date | null>(null);

  const [fetching, setFetching] = useState(false);
  const [applyingAll, setApplyingAll] = useState(false);
  const [applyingIds, setApplyingIds] = useState<Record<string, boolean>>({});
  const [confirmFetchOpen, setConfirmFetchOpen] = useState(false);

  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState<FilterMode>('all');
  const [viewMode, setViewMode] = useState<ViewMode>('cards');
  const [revealAll, setRevealAll] = useState(false);
  const [revealedIds, setRevealedIds] = useState<Record<string, boolean>>({});

  const [editingId, setEditingId] = useState<string | null>(null);
  const [editNameValue, setEditNameValue] = useState('');
  const [editPinValue, setEditPinValue] = useState('');
  const [editPinVisible, setEditPinVisible] = useState(true);

  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const copyTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const [addModalOpen, setAddModalOpen] = useState(false);
  const [newAppId, setNewAppId] = useState('');
  const [newName, setNewName] = useState('');
  const [newPin, setNewPin] = useState('');
  const [newPinVisible, setNewPinVisible] = useState(true);
  const [newLocked, setNewLocked] = useState(true);
  const [addingApp, setAddingApp] = useState(false);
  const [addError, setAddError] = useState('');

  const [deleteTarget, setDeleteTarget] = useState<{ app: AppConfig; isNew: boolean } | null>(null);
  const [deleteConfirmInput, setDeleteConfirmInput] = useState('');
  const [deletingApp, setDeletingApp] = useState(false);
  const [deleteError, setDeleteError] = useState('');

  const [toasts, setToasts] = useState<Toast[]>([]);
  const toastIdRef = useRef(0);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const pushToast = useCallback((message: string, kind: Toast['kind'] = 'success') => {
    const id = ++toastIdRef.current;
    setToasts((prev) => [...prev.slice(-3), { id, kind, message }]);
    setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 3000);
  }, []);

  const dismissToast = useCallback((id: number) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const serverMap = useMemo(() => {
    const map = new Map<string, AppConfig>();
    for (const app of apps) map.set(app.app_id, app);
    return map;
  }, [apps]);

  const effectiveApps = useMemo(() => {
    const list: Array<{ app: AppConfig; isNew: boolean; isDirty: boolean; serverApp?: AppConfig }> = [];

    for (const pending of pendingNewApps) {
      const draft = drafts[pending.app_id];
      const merged: AppConfig = draft ? { ...pending, ...draft } : pending;
      list.push({ app: merged, isNew: true, isDirty: true });
    }

    for (const serverApp of apps) {
      const draft = drafts[serverApp.app_id];
      const merged: AppConfig = draft ? { ...serverApp, ...draft } : serverApp;
      const dirty = !isSameAsServer(serverApp, merged);
      list.push({ app: merged, isNew: false, isDirty: dirty, serverApp });
    }

    return list;
  }, [apps, drafts, pendingNewApps]);

  const dirtyEntries = useMemo(
    () => effectiveApps.filter((item) => item.isDirty),
    [effectiveApps]
  );

  const dirtyCount = dirtyEntries.length;

  const stats = useMemo(() => {
    const total = effectiveApps.length;
    let locked = 0;
    let open = 0;
    for (const item of effectiveApps) {
      if (item.app.is_locked) locked++;
      else open++;
    }
    return { total, locked, open, modified: dirtyCount };
  }, [effectiveApps, dirtyCount]);

  const filteredEntries = useMemo(() => {
    const q = search.trim().toLowerCase();
    return effectiveApps.filter(({ app, isDirty }) => {
      if (filter === 'locked' && !app.is_locked) return false;
      if (filter === 'open' && app.is_locked) return false;
      if (filter === 'modified' && !isDirty) return false;
      if (!q) return true;
      return (
        app.display_name.toLowerCase().includes(q) ||
        app.app_id.toLowerCase().includes(q)
      );
    });
  }, [effectiveApps, search, filter]);

  const fetchApps = useCallback(
    async (pw: string, options?: { isUnlock?: boolean; silent?: boolean }) => {
      if (!pw) return;
      if (options?.isUnlock) {
        setAuthLoading(true);
        setAuthError('');
      } else {
        setFetching(true);
      }

      try {
        const res = await fetch('/api/admin/apps', {
          headers: { Authorization: `Bearer ${pw}` },
          cache: 'no-store',
        });

        if (!res.ok) {
          if (res.status === 401) {
            if (options?.isUnlock) {
              setAuthError('Invalid master password. Please try again.');
            } else {
              pushToast('Session unauthorized. Check master password.', 'error');
            }
          } else {
            const payload = await res.json().catch(() => null);
            const msg = payload?.error || `Failed to fetch apps (${res.status})`;
            if (options?.isUnlock) setAuthError(msg);
            else pushToast(msg, 'error');
          }
          return;
        }

        const data = await res.json();
        const fetched: AppConfig[] = Array.isArray(data.apps) ? data.apps : [];
        setApps(fetched);
        setDrafts({});
        setPendingNewApps([]);
        setEditingId(null);
        setConfirmFetchOpen(false);
        setLastFetchedAt(new Date());
        setAuthenticated(true);

        if (!options?.isUnlock && !options?.silent) {
          pushToast(`Fetched ${fetched.length} app${fetched.length === 1 ? '' : 's'} from vault.`, 'info');
        }
      } catch {
        const msg = 'Network error while contacting server.';
        if (options?.isUnlock) setAuthError(msg);
        else pushToast(msg, 'error');
      } finally {
        setAuthLoading(false);
        setFetching(false);
      }
    },
    [pushToast]
  );

  const persistSingleApp = useCallback(
    async (app: AppConfig): Promise<{ ok: boolean; saved?: AppConfig; error?: string }> => {
      const cleanId = normalizeAppId(app.app_id);
      const cleanPin = app.access_pin.trim();
      const cleanName = app.display_name.trim() || cleanId;

      if (!cleanId) return { ok: false, error: 'App ID is required.' };
      if (!cleanPin) return { ok: false, error: `PIN cannot be empty for ${cleanName}.` };

      try {
        const res = await fetch('/api/admin/apps', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${password}`,
          },
          body: JSON.stringify({
            app_id: cleanId,
            display_name: cleanName,
            is_locked: Boolean(app.is_locked),
            access_pin: cleanPin,
          }),
        });

        const data = await res.json().catch(() => null);
        if (!res.ok || !data?.app) {
          return { ok: false, error: data?.error || `Failed to save ${cleanId}` };
        }
        return { ok: true, saved: data.app as AppConfig };
      } catch {
        return { ok: false, error: `Network error saving ${cleanId}` };
      }
    },
    [password]
  );

  const mergeSavedApp = useCallback((saved: AppConfig) => {
    setApps((prev) => {
      const exists = prev.some((a) => a.app_id === saved.app_id);
      const next = exists
        ? prev.map((a) => (a.app_id === saved.app_id ? saved : a))
        : [...prev, saved];
      return next.sort((a, b) => a.display_name.localeCompare(b.display_name));
    });
    setPendingNewApps((prev) => prev.filter((a) => a.app_id !== saved.app_id));
    setDrafts((prev) => {
      const copy = { ...prev };
      delete copy[saved.app_id];
      return copy;
    });
  }, []);

  const handleApplySingle = useCallback(
    async (app: AppConfig) => {
      setApplyingIds((prev) => ({ ...prev, [app.app_id]: true }));
      const result = await persistSingleApp(app);
      setApplyingIds((prev) => ({ ...prev, [app.app_id]: false }));

      if (result.ok && result.saved) {
        mergeSavedApp(result.saved);
        if (editingId === app.app_id) setEditingId(null);
        setLastFetchedAt(new Date());
        pushToast(`Applied changes for ${result.saved.display_name}.`, 'success');
      } else {
        pushToast(result.error || 'Could not apply changes.', 'error');
      }
    },
    [persistSingleApp, mergeSavedApp, editingId, pushToast]
  );

  const handleApplyAll = useCallback(async () => {
    if (dirtyEntries.length === 0) return;

    // Validate before uploading
    for (const entry of dirtyEntries) {
      if (!entry.app.access_pin.trim()) {
        pushToast(`PIN cannot be empty for ${entry.app.display_name}.`, 'error');
        return;
      }
    }

    setApplyingAll(true);
    const results = await Promise.all(
      dirtyEntries.map(async (entry) => ({
        id: entry.app.app_id,
        res: await persistSingleApp(entry.app),
      }))
    );
    setApplyingAll(false);

    let okCount = 0;
    const errors: string[] = [];
    for (const item of results) {
      if (item.res.ok && item.res.saved) {
        mergeSavedApp(item.res.saved);
        okCount++;
      } else {
        errors.push(item.res.error || item.id);
      }
    }

    if (okCount > 0) {
      setLastFetchedAt(new Date());
      setEditingId(null);
      pushToast(`Applied ${okCount} change${okCount === 1 ? '' : 's'} to vault.`, 'success');
    }
    if (errors.length > 0) {
      pushToast(errors[0], 'error');
    }
  }, [dirtyEntries, persistSingleApp, mergeSavedApp, pushToast]);

  // Warn before closing tab with unsaved edits
  useEffect(() => {
    if (!authenticated || dirtyCount === 0) return;
    const onBeforeUnload = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      e.returnValue = '';
    };
    window.addEventListener('beforeunload', onBeforeUnload);
    return () => window.removeEventListener('beforeunload', onBeforeUnload);
  }, [authenticated, dirtyCount]);

  // Ctrl/Cmd + S to apply changes
  useEffect(() => {
    if (!authenticated) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's') {
        if (dirtyCount > 0 && !applyingAll) {
          e.preventDefault();
          void handleApplyAll();
        }
      }
      if (e.key === 'Escape') {
        if (deleteTarget && !deletingApp) {
          setDeleteTarget(null);
          setDeleteConfirmInput('');
          setDeleteError('');
        } else if (addModalOpen) setAddModalOpen(false);
        else if (editingId) setEditingId(null);
        else if (confirmFetchOpen) setConfirmFetchOpen(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [authenticated, dirtyCount, applyingAll, handleApplyAll, addModalOpen, editingId, confirmFetchOpen, deleteTarget, deletingApp]);

  function stageDraft(appId: string, patch: AppDraft) {
    const serverApp = serverMap.get(appId);
    const pendingNew = pendingNewApps.find((a) => a.app_id === appId);
    const base = serverApp || pendingNew;
    if (!base) return;

    setDrafts((prev) => {
      const nextDraft: AppDraft = { ...(prev[appId] || {}), ...patch };
      const merged: AppConfig = { ...base, ...nextDraft };
      if (serverApp && isSameAsServer(serverApp, merged)) {
        const copy = { ...prev };
        delete copy[appId];
        return copy;
      }
      return { ...prev, [appId]: nextDraft };
    });
  }

  function revertApp(appId: string) {
    setDrafts((prev) => {
      const copy = { ...prev };
      delete copy[appId];
      return copy;
    });
    setPendingNewApps((prev) => prev.filter((a) => a.app_id !== appId));
    if (editingId === appId) setEditingId(null);
    pushToast('Reverted unsaved changes.', 'info');
  }

  function discardAll() {
    setDrafts({});
    setPendingNewApps([]);
    setEditingId(null);
    setConfirmFetchOpen(false);
    pushToast('Discarded all unsaved changes.', 'info');
  }

  function startEdit(app: AppConfig) {
    setEditingId(app.app_id);
    setEditNameValue(app.display_name);
    setEditPinValue(app.access_pin);
    setEditPinVisible(true);
  }

  function commitInlineEdit(app: AppConfig) {
    const cleanPin = editPinValue.trim();
    const cleanName = editNameValue.trim() || app.app_id;
    if (!cleanPin) {
      pushToast('PIN cannot be empty.', 'error');
      return;
    }
    if (cleanPin === app.access_pin && cleanName === app.display_name) {
      setEditingId(null);
      return;
    }
    stageDraft(app.app_id, {
      display_name: cleanName,
      access_pin: cleanPin,
    });
    setEditingId(null);
    pushToast(`Staged edit for ${cleanName}. Click Apply Changes to save.`, 'info');
  }

  function toggleReveal(appId: string) {
    setRevealedIds((prev) => ({
      ...prev,
      [appId]: !prev[appId],
    }));
  }

  function isPinVisible(appId: string): boolean {
    if (revealAll) return true;
    return Boolean(revealedIds[appId]);
  }

  async function handleCopy(key: string, value: string, label: string) {
    const ok = await copyText(value);
    if (!ok) {
      pushToast(`Could not copy ${label}.`, 'error');
      return;
    }
    setCopiedKey(key);
    if (copyTimerRef.current) clearTimeout(copyTimerRef.current);
    copyTimerRef.current = setTimeout(() => setCopiedKey(null), 1600);
    pushToast(`Copied ${label}.`, 'success');
  }

  function handleFetchClick() {
    if (dirtyCount > 0) {
      setConfirmFetchOpen(true);
      return;
    }
    void fetchApps(password);
  }

  function handleExportJson() {
    const payload = effectiveApps.map(({ app }) => ({
      app_id: app.app_id,
      display_name: app.display_name,
      is_locked: app.is_locked,
      access_pin: app.access_pin,
    }));
    const blob = new Blob([JSON.stringify({ apps: payload }, null, 2)], {
      type: 'application/json',
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `ap-master-vault-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
    pushToast(`Exported ${payload.length} app${payload.length === 1 ? '' : 's'} to JSON.`, 'info');
  }

  async function handleImportFile(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    try {
      const text = await file.text();
      const parsed = JSON.parse(text);
      const list: unknown[] = Array.isArray(parsed)
        ? parsed
        : Array.isArray(parsed?.apps)
          ? parsed.apps
          : [];

      if (list.length === 0) {
        pushToast('No app entries found in uploaded JSON.', 'error');
        return;
      }

      let stagedUpdates = 0;
      let stagedNew = 0;
      const nextNew: AppConfig[] = [];
      const nextDrafts: Record<string, AppDraft> = { ...drafts };

      for (const item of list) {
        if (!item || typeof item !== 'object') continue;
        const raw = item as Record<string, unknown>;
        const rawId = typeof raw.app_id === 'string' ? normalizeAppId(raw.app_id) : '';
        const rawPin = raw.access_pin !== undefined ? String(raw.access_pin).trim() : '';
        if (!rawId || !rawPin) continue;

        const cleanName =
          typeof raw.display_name === 'string' && raw.display_name.trim()
            ? raw.display_name.trim()
            : rawId;
        const isLocked = typeof raw.is_locked === 'boolean' ? raw.is_locked : true;

        const existing = serverMap.get(rawId);
        if (existing) {
          const merged: AppConfig = {
            ...existing,
            display_name: cleanName,
            is_locked: isLocked,
            access_pin: rawPin,
          };
          if (!isSameAsServer(existing, merged)) {
            nextDrafts[rawId] = {
              display_name: cleanName,
              is_locked: isLocked,
              access_pin: rawPin,
            };
            stagedUpdates++;
          }
        } else {
          if (
            !pendingNewApps.some((p) => p.app_id === rawId) &&
            !nextNew.some((p) => p.app_id === rawId)
          ) {
            nextNew.push({
              app_id: rawId,
              display_name: cleanName,
              is_locked: isLocked,
              access_pin: rawPin,
              updated_at: new Date().toISOString(),
            });
            stagedNew++;
          }
        }
      }

      if (stagedUpdates === 0 && stagedNew === 0) {
        pushToast('Uploaded file matches current vault — no changes detected.', 'info');
        return;
      }

      setDrafts(nextDrafts);
      if (nextNew.length > 0) {
        setPendingNewApps((prev) => [...nextNew, ...prev]);
      }
      pushToast(
        `Staged ${stagedNew} new and ${stagedUpdates} updated app${stagedUpdates + stagedNew === 1 ? '' : 's'}. Click Apply Changes to upload.`,
        'success'
      );
    } catch {
      pushToast('Invalid JSON file. Expected an array or { "apps": [...] }.', 'error');
    }
  }

  async function handleAddApp(e: React.FormEvent) {
    e.preventDefault();
    setAddError('');
    const cleanId = normalizeAppId(newAppId);
    const cleanName = newName.trim() || cleanId;
    const cleanPin = newPin.trim();

    if (!cleanId) {
      setAddError('Please enter a valid app ID.');
      return;
    }
    if (!cleanPin) {
      setAddError('Please enter or generate an access PIN.');
      return;
    }

    setAddingApp(true);
    const res = await persistSingleApp({
      app_id: cleanId,
      display_name: cleanName,
      is_locked: newLocked,
      access_pin: cleanPin,
      updated_at: new Date().toISOString(),
    });
    setAddingApp(false);

    if (!res.ok || !res.saved) {
      setAddError(res.error || 'Failed to register app.');
      return;
    }

    mergeSavedApp(res.saved);
    setLastFetchedAt(new Date());
    setNewAppId('');
    setNewName('');
    setNewPin('');
    setNewLocked(true);
    setAddModalOpen(false);
    pushToast(`Added ${res.saved.display_name} to vault.`, 'success');
  }

  function openDeleteModal(app: AppConfig, isNew: boolean) {
    setDeleteTarget({ app, isNew });
    setDeleteConfirmInput('');
    setDeleteError('');
  }

  function closeDeleteModal() {
    if (deletingApp) return;
    setDeleteTarget(null);
    setDeleteConfirmInput('');
    setDeleteError('');
  }

  async function handleConfirmDelete(e: React.FormEvent) {
    e.preventDefault();
    if (!deleteTarget) return;

    const { app, isNew } = deleteTarget;
    if (!isNew && deleteConfirmInput.trim().toLowerCase() !== app.app_id.toLowerCase()) {
      setDeleteError(`Please type "${app.app_id}" to confirm deletion.`);
      return;
    }

    if (isNew) {
      setPendingNewApps((prev) => prev.filter((a) => a.app_id !== app.app_id));
      setDrafts((prev) => {
        const copy = { ...prev };
        delete copy[app.app_id];
        return copy;
      });
      setRevealedIds((prev) => {
        const copy = { ...prev };
        delete copy[app.app_id];
        return copy;
      });
      if (editingId === app.app_id) setEditingId(null);
      setDeleteTarget(null);
      setDeleteConfirmInput('');
      setDeleteError('');
      pushToast(`Removed unsaved app ${app.display_name}.`, 'info');
      return;
    }

    setDeletingApp(true);
    setDeleteError('');
    try {
      const res = await fetch(`/api/admin/apps?app_id=${encodeURIComponent(app.app_id)}`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${password}` },
      });
      const data = await res.json().catch(() => null);
      if (!res.ok) {
        setDeleteError(data?.error || `Failed to delete ${app.app_id}.`);
        return;
      }

      setApps((prev) => prev.filter((a) => a.app_id !== app.app_id));
      setDrafts((prev) => {
        const copy = { ...prev };
        delete copy[app.app_id];
        return copy;
      });
      setRevealedIds((prev) => {
        const copy = { ...prev };
        delete copy[app.app_id];
        return copy;
      });
      if (editingId === app.app_id) setEditingId(null);
      setLastFetchedAt(new Date());
      setDeleteTarget(null);
      setDeleteConfirmInput('');
      setDeleteError('');
      pushToast(`Deleted ${app.display_name}.`, 'success');
    } catch {
      setDeleteError('Network error while deleting project.');
    } finally {
      setDeletingApp(false);
    }
  }

  function handleLockVault() {
    setAuthenticated(false);
    setPassword('');
    setApps([]);
    setDrafts({});
    setPendingNewApps([]);
    setRevealedIds({});
    setRevealAll(false);
    setEditingId(null);
    setSearch('');
    setFilter('all');
    setAuthError('');
    setConfirmFetchOpen(false);
    setDeleteTarget(null);
    setDeleteConfirmInput('');
    setDeleteError('');
  }

  // ------------------------------------------------------------------
  // UNLOCK SCREEN
  // ------------------------------------------------------------------
  if (!authenticated) {
    return (
      <main className="vault-bg min-h-screen flex items-center justify-center p-6">
        <div className="w-full max-w-md animate-modal-in">
          <div className="rounded-2xl border border-zinc-800/90 bg-zinc-900/80 backdrop-blur-xl shadow-2xl shadow-black/50 p-7 space-y-6">
            <div className="flex flex-col items-center text-center space-y-3">
              <div className="h-12 w-12 rounded-xl bg-indigo-500/15 border border-indigo-500/30 text-indigo-300 flex items-center justify-center shadow-inner">
                <ShieldIcon width={24} height={24} />
              </div>
              <div>
                <h1 className="text-xl font-semibold tracking-tight text-zinc-50">
                  AP Master Vault
                </h1>
                <p className="text-sm text-zinc-400 mt-1">
                  Centralized access control & PIN management
                </p>
              </div>
            </div>

            <form
              onSubmit={(e) => {
                e.preventDefault();
                void fetchApps(password, { isUnlock: true });
              }}
              className="space-y-4"
            >
              <div className="space-y-1.5">
                <label htmlFor="master-password" className="text-xs font-medium text-zinc-400">
                  Master Password
                </label>
                <div className="relative">
                  <span className="absolute left-3 top-1/2 -translate-y-1/2 text-zinc-500 pointer-events-none">
                    <KeyIcon width={15} height={15} />
                  </span>
                  <input
                    id="master-password"
                    type={showMasterPw ? 'text' : 'password'}
                    autoFocus
                    autoComplete="current-password"
                    placeholder="Enter master password"
                    value={password}
                    onChange={(e) => {
                      setPassword(e.target.value);
                      if (authError) setAuthError('');
                    }}
                    className="w-full rounded-xl bg-zinc-950/90 border border-zinc-800 pl-9 pr-10 py-2.5 text-sm text-zinc-100 placeholder:text-zinc-600 outline-none transition focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20"
                  />
                  <button
                    type="button"
                    onClick={() => setShowMasterPw((v) => !v)}
                    aria-label={showMasterPw ? 'Hide password' : 'Show password'}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 rounded-md text-zinc-500 hover:text-zinc-200 hover:bg-zinc-800/80 transition"
                  >
                    {showMasterPw ? <EyeOffIcon width={15} height={15} /> : <EyeIcon width={15} height={15} />}
                  </button>
                </div>
              </div>

              {authError && (
                <div className="flex items-center gap-2 rounded-lg border border-red-500/30 bg-red-500/10 px-3 py-2 text-xs text-red-300">
                  <AlertCircleIcon width={14} height={14} className="shrink-0" />
                  <span>{authError}</span>
                </div>
              )}

              <button
                type="submit"
                disabled={authLoading || !password}
                className="w-full rounded-xl bg-indigo-500 hover:bg-indigo-400 disabled:bg-zinc-800 disabled:text-zinc-500 text-white font-medium text-sm py-2.5 transition flex items-center justify-center gap-2 shadow-lg shadow-indigo-500/15"
              >
                {authLoading ? (
                  <>
                    <RefreshIcon width={15} height={15} className="animate-spin" />
                    Verifying...
                  </>
                ) : (
                  <>
                    <UnlockIcon width={15} height={15} />
                    Unlock Vault
                  </>
                )}
              </button>
            </form>

            <p className="text-[11px] text-center text-zinc-500 leading-relaxed border-t border-zinc-800/80 pt-4">
              Protected by Bearer token authentication. Master password is kept in memory only and cleared when locked.
            </p>
          </div>
        </div>
      </main>
    );
  }

  // ------------------------------------------------------------------
  // DASHBOARD
  // ------------------------------------------------------------------
  return (
    <div className="vault-bg min-h-screen pb-24">
      <input
        ref={fileInputRef}
        type="file"
        accept=".json,application/json"
        className="hidden"
        onChange={handleImportFile}
      />

      {/* Sticky Top Header */}
      <header className="sticky top-0 z-30 border-b border-zinc-800/80 bg-zinc-950/80 backdrop-blur-xl">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <div className="h-9 w-9 rounded-lg bg-indigo-500/15 border border-indigo-500/30 text-indigo-300 flex items-center justify-center shrink-0">
              <ShieldIcon width={18} height={18} />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <h1 className="text-sm sm:text-base font-semibold tracking-tight text-zinc-50 truncate">
                  AP Master Vault
                </h1>
                {dirtyCount > 0 ? (
                  <span className="hidden sm:inline-flex items-center gap-1 rounded-full bg-amber-500/15 border border-amber-500/30 px-2 py-0.5 text-[11px] font-medium text-amber-300 tabular-nums">
                    <span className="h-1.5 w-1.5 rounded-full bg-amber-400" />
                    {dirtyCount} unsaved
                  </span>
                ) : (
                  <span className="hidden sm:inline-flex items-center gap-1 rounded-full bg-emerald-500/10 border border-emerald-500/25 px-2 py-0.5 text-[11px] font-medium text-emerald-300">
                    <span className="h-1.5 w-1.5 rounded-full bg-emerald-400" />
                    Synced
                  </span>
                )}
              </div>
              <p className="text-[11px] text-zinc-500 truncate hidden sm:block">
                {lastFetchedAt
                  ? `Last synced ${lastFetchedAt.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}`
                  : 'Connected to Supabase'}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
            <button
              type="button"
              onClick={handleFetchClick}
              disabled={fetching || applyingAll}
              title="Fetch latest apps & PINs from database"
              className="inline-flex items-center gap-1.5 rounded-lg border border-zinc-800 bg-zinc-900/90 hover:bg-zinc-800 hover:border-zinc-700 px-2.5 sm:px-3 py-1.5 text-xs font-medium text-zinc-200 transition disabled:opacity-50"
            >
              <RefreshIcon width={14} height={14} className={fetching ? 'animate-spin' : ''} />
              <span className="hidden sm:inline">{fetching ? 'Fetching...' : 'Fetch'}</span>
            </button>

            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              title="Upload JSON config file to stage updates"
              className="inline-flex items-center gap-1.5 rounded-lg border border-zinc-800 bg-zinc-900/90 hover:bg-zinc-800 hover:border-zinc-700 px-2.5 sm:px-3 py-1.5 text-xs font-medium text-zinc-200 transition"
            >
              <UploadIcon width={14} height={14} />
              <span className="hidden md:inline">Upload JSON</span>
            </button>

            <button
              type="button"
              onClick={handleExportJson}
              title="Export vault backup as JSON"
              className="inline-flex items-center justify-center rounded-lg border border-zinc-800 bg-zinc-900/90 hover:bg-zinc-800 hover:border-zinc-700 p-1.5 text-zinc-300 hover:text-zinc-100 transition"
              aria-label="Export JSON"
            >
              <DownloadIcon width={14} height={14} />
            </button>

            <button
              type="button"
              onClick={() => void handleApplyAll()}
              disabled={dirtyCount === 0 || applyingAll}
              title="Upload & apply all unsaved changes (Ctrl+S)"
              className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 sm:px-3.5 py-1.5 text-xs font-medium transition tabular-nums ${
                dirtyCount > 0
                  ? 'bg-emerald-500 hover:bg-emerald-400 text-zinc-950 shadow-md shadow-emerald-500/20'
                  : 'border border-zinc-800 bg-zinc-900/50 text-zinc-500 cursor-not-allowed'
              }`}
            >
              {applyingAll ? (
                <RefreshIcon width={14} height={14} className="animate-spin" />
              ) : (
                <UploadCloudIcon width={14} height={14} />
              )}
              <span>
                Apply Changes{dirtyCount > 0 ? ` (${dirtyCount})` : ''}
              </span>
            </button>

            <button
              type="button"
              onClick={() => {
                setAddError('');
                setAddModalOpen(true);
              }}
              className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-500 hover:bg-indigo-400 px-2.5 sm:px-3 py-1.5 text-xs font-medium text-white transition shadow-md shadow-indigo-500/15"
            >
              <PlusIcon width={14} height={14} />
              <span className="hidden sm:inline">Add App</span>
            </button>

            <button
              type="button"
              onClick={handleLockVault}
              title="Lock vault and sign out"
              aria-label="Lock vault"
              className="inline-flex items-center justify-center rounded-lg border border-zinc-800 bg-zinc-900/90 hover:bg-red-500/15 hover:border-red-500/30 hover:text-red-300 p-1.5 text-zinc-400 transition"
            >
              <LogOutIcon width={14} height={14} />
            </button>
          </div>
        </div>
      </header>

      <main className="max-w-6xl mx-auto px-4 sm:px-6 pt-6 space-y-5">
        {/* Inline confirmation banner if fetching while dirty */}
        {confirmFetchOpen && (
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-xl border border-amber-500/30 bg-amber-500/10 px-4 py-3 text-sm text-amber-200 animate-fade-in">
            <div className="flex items-center gap-2.5">
              <AlertCircleIcon width={16} height={16} className="shrink-0 text-amber-400" />
              <span>
                You have <strong>{dirtyCount}</strong> unsaved change{dirtyCount === 1 ? '' : 's'}. Fetching from the server will overwrite your local drafts.
              </span>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => setConfirmFetchOpen(false)}
                className="rounded-lg border border-amber-500/30 px-3 py-1 text-xs font-medium text-amber-100 hover:bg-amber-500/10 transition"
              >
                Keep Editing
              </button>
              <button
                type="button"
                onClick={() => void fetchApps(password)}
                className="rounded-lg bg-amber-400 hover:bg-amber-300 px-3 py-1 text-xs font-semibold text-zinc-950 transition"
              >
                Discard & Fetch
              </button>
            </div>
          </div>
        )}

        {/* Stats Row */}
        <section className="grid grid-cols-2 lg:grid-cols-4 gap-3">
          <div className="rounded-xl border border-zinc-800/90 bg-zinc-900/60 p-4">
            <div className="flex items-center justify-between text-zinc-400 text-xs">
              <span>Total Apps</span>
              <KeyIcon width={14} height={14} className="text-indigo-400" />
            </div>
            <p className="mt-1.5 text-2xl font-semibold text-zinc-50 tabular-nums">{stats.total}</p>
          </div>
          <div className="rounded-xl border border-zinc-800/90 bg-zinc-900/60 p-4">
            <div className="flex items-center justify-between text-zinc-400 text-xs">
              <span>Locked (PIN Required)</span>
              <LockIcon width={14} height={14} className="text-rose-400" />
            </div>
            <p className="mt-1.5 text-2xl font-semibold text-rose-300 tabular-nums">{stats.locked}</p>
          </div>
          <div className="rounded-xl border border-zinc-800/90 bg-zinc-900/60 p-4">
            <div className="flex items-center justify-between text-zinc-400 text-xs">
              <span>Open Access</span>
              <UnlockIcon width={14} height={14} className="text-emerald-400" />
            </div>
            <p className="mt-1.5 text-2xl font-semibold text-emerald-300 tabular-nums">{stats.open}</p>
          </div>
          <div
            className={`rounded-xl border p-4 transition ${
              stats.modified > 0
                ? 'border-amber-500/40 bg-amber-500/10'
                : 'border-zinc-800/90 bg-zinc-900/60'
            }`}
          >
            <div className="flex items-center justify-between text-zinc-400 text-xs">
              <span className={stats.modified > 0 ? 'text-amber-300' : ''}>Pending Changes</span>
              <UploadCloudIcon
                width={14}
                height={14}
                className={stats.modified > 0 ? 'text-amber-400' : 'text-zinc-500'}
              />
            </div>
            <p
              className={`mt-1.5 text-2xl font-semibold tabular-nums ${
                stats.modified > 0 ? 'text-amber-200' : 'text-zinc-400'
              }`}
            >
              {stats.modified}
            </p>
          </div>
        </section>

        {/* Search & Filter Toolbar */}
        <section className="flex flex-col md:flex-row md:items-center justify-between gap-3 rounded-xl border border-zinc-800/90 bg-zinc-900/50 p-2.5">
          <div className="relative flex-1 max-w-md">
            <span className="absolute left-3 top-1/2 -translate-y-1/2 text-zinc-500 pointer-events-none">
              <SearchIcon width={15} height={15} />
            </span>
            <input
              type="text"
              placeholder="Search by app name or app_id..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="w-full rounded-lg bg-zinc-950/80 border border-zinc-800 pl-9 pr-8 py-1.5 text-sm text-zinc-100 placeholder:text-zinc-500 outline-none transition focus:border-indigo-500"
            />
            {search && (
              <button
                type="button"
                onClick={() => setSearch('')}
                aria-label="Clear search"
                className="absolute right-2 top-1/2 -translate-y-1/2 p-0.5 rounded text-zinc-500 hover:text-zinc-200"
              >
                <XIcon width={14} height={14} />
              </button>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {/* Filter Pills */}
            <div className="inline-flex items-center rounded-lg border border-zinc-800 bg-zinc-950/80 p-0.5">
              {(
                [
                  { id: 'all', label: 'All', count: stats.total },
                  { id: 'locked', label: 'Locked', count: stats.locked },
                  { id: 'open', label: 'Open', count: stats.open },
                  { id: 'modified', label: 'Unsaved', count: stats.modified },
                ] as const
              ).map((tab) => {
                const active = filter === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setFilter(tab.id)}
                    className={`rounded-md px-2.5 py-1 text-xs font-medium transition tabular-nums ${
                      active
                        ? 'bg-zinc-800 text-zinc-50 shadow-sm'
                        : 'text-zinc-400 hover:text-zinc-200'
                    }`}
                  >
                    {tab.label}
                    {tab.id === 'modified' && tab.count > 0 ? (
                      <span className="ml-1 text-amber-300">{tab.count}</span>
                    ) : (
                      <span className="ml-1 text-zinc-500">{tab.count}</span>
                    )}
                  </button>
                );
              })}
            </div>

            {/* Reveal All Toggle */}
            <button
              type="button"
              onClick={() => setRevealAll((v) => !v)}
              className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-medium transition ${
                revealAll
                  ? 'border-indigo-500/40 bg-indigo-500/15 text-indigo-200'
                  : 'border-zinc-800 bg-zinc-950/80 text-zinc-300 hover:bg-zinc-800'
              }`}
              title={revealAll ? 'Mask all PINs' : 'Reveal all PINs'}
            >
              {revealAll ? <EyeOffIcon width={14} height={14} /> : <EyeIcon width={14} height={14} />}
              <span className="hidden sm:inline">{revealAll ? 'Hide PINs' : 'Reveal All'}</span>
            </button>

            {/* View Toggle */}
            <div className="inline-flex items-center rounded-lg border border-zinc-800 bg-zinc-950/80 p-0.5">
              <button
                type="button"
                onClick={() => setViewMode('cards')}
                aria-label="Card view"
                title="Card view"
                className={`rounded-md p-1.5 transition ${
                  viewMode === 'cards' ? 'bg-zinc-800 text-zinc-50' : 'text-zinc-500 hover:text-zinc-200'
                }`}
              >
                <GridIcon width={14} height={14} />
              </button>
              <button
                type="button"
                onClick={() => setViewMode('table')}
                aria-label="Table view"
                title="Table view"
                className={`rounded-md p-1.5 transition ${
                  viewMode === 'table' ? 'bg-zinc-800 text-zinc-50' : 'text-zinc-500 hover:text-zinc-200'
                }`}
              >
                <ListIcon width={14} height={14} />
              </button>
            </div>
          </div>
        </section>

        {/* Empty State */}
        {filteredEntries.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-zinc-800 bg-zinc-900/30 p-12 text-center space-y-3">
            <div className="mx-auto h-10 w-10 rounded-xl bg-zinc-900 border border-zinc-800 text-zinc-500 flex items-center justify-center">
              <SearchIcon width={18} height={18} />
            </div>
            <div>
              <p className="text-sm font-medium text-zinc-200">No apps match your view</p>
              <p className="text-xs text-zinc-500 mt-1">
                {apps.length === 0 && pendingNewApps.length === 0
                  ? 'Register your first app or upload a JSON configuration to get started.'
                  : 'Try clearing the search query or switching filters.'}
              </p>
            </div>
            <div className="flex items-center justify-center gap-2 pt-1">
              {(search || filter !== 'all') && (
                <button
                  type="button"
                  onClick={() => {
                    setSearch('');
                    setFilter('all');
                  }}
                  className="rounded-lg border border-zinc-700 px-3 py-1.5 text-xs font-medium text-zinc-200 hover:bg-zinc-800 transition"
                >
                  Clear Filters
                </button>
              )}
              <button
                type="button"
                onClick={() => {
                  setAddError('');
                  setAddModalOpen(true);
                }}
                className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-500 hover:bg-indigo-400 px-3 py-1.5 text-xs font-medium text-white transition"
              >
                <PlusIcon width={14} height={14} />
                Add App
              </button>
            </div>
          </div>
        ) : viewMode === 'cards' ? (
          /* ------------------------------------------------------------------ */
          /* CARD VAULT VIEW                                                    */
          /* ------------------------------------------------------------------ */
          <section className="grid gap-4 md:grid-cols-2">
            {filteredEntries.map(({ app, isDirty, isNew }) => {
              const visible = isPinVisible(app.app_id);
              const isEditing = editingId === app.app_id;
              const isSaving = Boolean(applyingIds[app.app_id]);
              const idCopied = copiedKey === `id:${app.app_id}`;
              const pinCopied = copiedKey === `pin:${app.app_id}`;

              return (
                <article
                  key={app.app_id}
                  className={`group rounded-2xl border bg-zinc-900/75 backdrop-blur-sm p-5 space-y-4 transition ${
                    isDirty
                      ? 'border-amber-500/45 shadow-lg shadow-amber-500/5'
                      : 'border-zinc-800/90 hover:border-zinc-700/90'
                  }`}
                >
                  {/* Top Row: Avatar, Name, App ID + Copy, Lock Toggle */}
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex items-start gap-3 min-w-0">
                      <div
                        className={`h-10 w-10 rounded-xl border flex items-center justify-center text-xs font-semibold tracking-wider shrink-0 ${getAvatarTone(
                          app.app_id
                        )}`}
                      >
                        {getInitials(app.display_name)}
                      </div>
                      <div className="min-w-0 space-y-1">
                        <div className="flex items-center gap-2 flex-wrap">
                          <h2 className="font-semibold text-[15px] text-zinc-50 truncate">
                            {app.display_name}
                          </h2>
                          {isNew ? (
                            <span className="rounded-full bg-indigo-500/15 border border-indigo-500/35 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-indigo-300">
                              New
                            </span>
                          ) : isDirty ? (
                            <span className="rounded-full bg-amber-500/15 border border-amber-500/35 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-amber-300">
                              Unsaved
                            </span>
                          ) : null}
                        </div>

                        {/* App ID with direct copy button */}
                        <div className="flex items-center gap-1.5">
                          <code className="rounded-md bg-zinc-950/90 border border-zinc-800 px-2 py-0.5 text-[11px] font-mono text-zinc-400 truncate max-w-[200px]">
                            {app.app_id}
                          </code>
                          <button
                            type="button"
                            onClick={() => void handleCopy(`id:${app.app_id}`, app.app_id, 'App ID')}
                            title="Copy App ID"
                            aria-label={`Copy App ID for ${app.display_name}`}
                            className={`inline-flex items-center gap-1 rounded-md border px-1.5 py-0.5 text-[11px] transition ${
                              idCopied
                                ? 'border-emerald-500/40 bg-emerald-500/15 text-emerald-300'
                                : 'border-zinc-800 bg-zinc-950/60 text-zinc-400 hover:text-zinc-100 hover:border-zinc-700'
                            }`}
                          >
                            {idCopied ? <CheckIcon width={12} height={12} /> : <CopyIcon width={12} height={12} />}
                            <span>{idCopied ? 'Copied' : 'ID'}</span>
                          </button>
                        </div>
                      </div>
                    </div>

                    {/* Lock Status Toggle Pill */}
                    <button
                      type="button"
                      onClick={() => stageDraft(app.app_id, { is_locked: !app.is_locked })}
                      title={app.is_locked ? 'Click to set Open (No PIN)' : 'Click to Lock with PIN'}
                      className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] font-semibold tracking-wide transition shrink-0 ${
                        app.is_locked
                          ? 'bg-rose-500/15 text-rose-300 border-rose-500/35 hover:bg-rose-500/25'
                          : 'bg-emerald-500/15 text-emerald-300 border-emerald-500/35 hover:bg-emerald-500/25'
                      }`}
                    >
                      {app.is_locked ? <LockIcon width={12} height={12} /> : <UnlockIcon width={12} height={12} />}
                      {app.is_locked ? 'LOCKED' : 'OPEN'}
                    </button>
                  </div>

                  {/* Credential Box */}
                  {isEditing ? (
                    <div className="rounded-xl border border-indigo-500/40 bg-zinc-950/90 p-3 space-y-2.5">
                      <div className="flex items-center justify-between">
                        <span className="text-[11px] font-medium uppercase tracking-wider text-indigo-300">
                          Editing Credentials
                        </span>
                        <button
                          type="button"
                          onClick={() => setEditPinValue(generateSecurePin(6))}
                          className="inline-flex items-center gap-1 rounded-md border border-zinc-700 bg-zinc-900 hover:bg-zinc-800 px-2 py-0.5 text-[11px] text-zinc-200 transition"
                        >
                          <SparklesIcon width={12} height={12} className="text-indigo-300" />
                          Generate PIN
                        </button>
                      </div>

                      <div className="space-y-2">
                        <div>
                          <label className="block text-[11px] text-zinc-500 mb-1">Display Name</label>
                          <input
                            type="text"
                            value={editNameValue}
                            onChange={(e) => setEditNameValue(e.target.value)}
                            onKeyDown={(e) => {
                              if (e.key === 'Enter') commitInlineEdit(app);
                              if (e.key === 'Escape') setEditingId(null);
                            }}
                            className="w-full rounded-lg bg-zinc-900 border border-zinc-800 px-2.5 py-1.5 text-sm text-zinc-100 outline-none focus:border-indigo-500"
                          />
                        </div>

                        <div>
                          <label className="block text-[11px] text-zinc-500 mb-1">Access PIN</label>
                          <div className="relative">
                            <input
                              type={editPinVisible ? 'text' : 'password'}
                              autoFocus
                              value={editPinValue}
                              onChange={(e) => setEditPinValue(e.target.value)}
                              onKeyDown={(e) => {
                                if (e.key === 'Enter') commitInlineEdit(app);
                                if (e.key === 'Escape') setEditingId(null);
                              }}
                              placeholder="Enter new PIN"
                              className="w-full rounded-lg bg-zinc-900 border border-zinc-800 pl-2.5 pr-9 py-1.5 text-sm font-mono text-zinc-100 outline-none focus:border-indigo-500"
                            />
                            <button
                              type="button"
                              onClick={() => setEditPinVisible((v) => !v)}
                              aria-label={editPinVisible ? 'Hide PIN' : 'Show PIN'}
                              className="absolute right-2 top-1/2 -translate-y-1/2 p-1 text-zinc-400 hover:text-zinc-100 transition"
                            >
                              {editPinVisible ? <EyeOffIcon width={14} height={14} /> : <EyeIcon width={14} height={14} />}
                            </button>
                          </div>
                        </div>
                      </div>

                      <div className="flex items-center justify-end gap-2 pt-1">
                        <button
                          type="button"
                          onClick={() => setEditingId(null)}
                          className="rounded-lg border border-zinc-700 px-2.5 py-1 text-xs font-medium text-zinc-300 hover:bg-zinc-800 transition"
                        >
                          Cancel
                        </button>
                        <button
                          type="button"
                          onClick={() => commitInlineEdit(app)}
                          className="inline-flex items-center gap-1 rounded-lg bg-indigo-500 hover:bg-indigo-400 px-3 py-1 text-xs font-medium text-white transition"
                        >
                          <CheckIcon width={13} height={13} />
                          Stage Edit
                        </button>
                      </div>
                    </div>
                  ) : (
                    <div className="rounded-xl border border-zinc-800 bg-zinc-950/90 px-3 py-2.5">
                      <div className="flex items-center justify-between gap-2">
                        <div className="min-w-0 flex items-center gap-2.5">
                          <span className="text-[10px] font-semibold uppercase tracking-wider text-zinc-500 shrink-0">
                            PIN
                          </span>
                          <span
                            className={`font-mono text-sm truncate tabular-nums ${
                              visible ? 'text-zinc-50 tracking-wider' : 'text-zinc-400 tracking-[0.22em]'
                            }`}
                          >
                            {visible ? app.access_pin : '••••••••'}
                          </span>
                        </div>

                        <div className="flex items-center gap-1 shrink-0">
                          <button
                            type="button"
                            onClick={() => toggleReveal(app.app_id)}
                            title={visible ? 'Hide PIN' : 'View PIN'}
                            aria-label={visible ? `Hide PIN for ${app.display_name}` : `View PIN for ${app.display_name}`}
                            className={`p-1.5 rounded-lg border transition ${
                              visible
                                ? 'border-indigo-500/40 bg-indigo-500/15 text-indigo-300'
                                : 'border-transparent text-zinc-400 hover:text-zinc-100 hover:bg-zinc-800'
                            }`}
                          >
                            {visible ? <EyeOffIcon width={15} height={15} /> : <EyeIcon width={15} height={15} />}
                          </button>

                          <button
                            type="button"
                            onClick={() => void handleCopy(`pin:${app.app_id}`, app.access_pin, `PIN for ${app.display_name}`)}
                            title="Copy PIN"
                            aria-label={`Copy PIN for ${app.display_name}`}
                            className={`p-1.5 rounded-lg border transition ${
                              pinCopied
                                ? 'border-emerald-500/40 bg-emerald-500/15 text-emerald-300'
                                : 'border-transparent text-zinc-400 hover:text-zinc-100 hover:bg-zinc-800'
                            }`}
                          >
                            {pinCopied ? <CheckIcon width={15} height={15} /> : <CopyIcon width={15} height={15} />}
                          </button>

                          <button
                            type="button"
                            onClick={() => startEdit(app)}
                            title="Edit PIN"
                            aria-label={`Edit PIN for ${app.display_name}`}
                            className="inline-flex items-center gap-1 rounded-lg border border-zinc-800 bg-zinc-900 hover:bg-zinc-800 hover:border-zinc-700 px-2 py-1 text-xs font-medium text-zinc-200 transition ml-0.5"
                          >
                            <PencilIcon width={12} height={12} />
                            <span>Edit PIN</span>
                          </button>
                        </div>
                      </div>
                    </div>
                  )}

                  {/* Footer Meta & Quick Actions */}
                  <div className="flex items-center justify-between gap-2 pt-0.5 text-xs">
                    <span className="inline-flex items-center gap-1.5 text-zinc-500">
                      <ClockIcon width={12} height={12} />
                      <span>Updated {formatRelativeTime(app.updated_at)}</span>
                    </span>

                    <div className="flex items-center gap-1.5">
                      {isDirty ? (
                        <>
                          <button
                            type="button"
                            onClick={() => revertApp(app.app_id)}
                            disabled={isSaving}
                            className="inline-flex items-center gap-1 rounded-lg border border-zinc-700 px-2 py-1 text-[11px] font-medium text-zinc-300 hover:bg-zinc-800 transition"
                          >
                            <UndoIcon width={12} height={12} />
                            Revert
                          </button>
                          <button
                            type="button"
                            onClick={() => void handleApplySingle(app)}
                            disabled={isSaving}
                            className="inline-flex items-center gap-1 rounded-lg bg-emerald-500 hover:bg-emerald-400 px-2.5 py-1 text-[11px] font-semibold text-zinc-950 transition disabled:opacity-60"
                          >
                            {isSaving ? (
                              <RefreshIcon width={12} height={12} className="animate-spin" />
                            ) : (
                              <UploadCloudIcon width={12} height={12} />
                            )}
                            Apply
                          </button>
                        </>
                      ) : (
                        <button
                          type="button"
                          onClick={() => startEdit(app)}
                          className="text-[11px] text-zinc-500 hover:text-zinc-200 transition mr-1"
                        >
                          Rotate PIN →
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => openDeleteModal(app, isNew)}
                        disabled={isSaving}
                        title={isNew ? 'Remove unsaved project' : `Delete ${app.display_name}`}
                        aria-label={`Delete ${app.display_name}`}
                        className="p-1.5 rounded-lg border border-transparent text-zinc-500 hover:text-rose-300 hover:border-rose-500/35 hover:bg-rose-500/10 transition disabled:opacity-50"
                      >
                        <TrashIcon width={13} height={13} />
                      </button>
                    </div>
                  </div>
                </article>
              );
            })}
          </section>
        ) : (
          /* ------------------------------------------------------------------ */
          /* TABLE VAULT VIEW                                                   */
          /* ------------------------------------------------------------------ */
          <section className="rounded-2xl border border-zinc-800/90 bg-zinc-900/75 overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-zinc-800/90 bg-zinc-950/60 text-[11px] font-semibold uppercase tracking-wider text-zinc-500">
                    <th className="py-3 px-4">Application</th>
                    <th className="py-3 px-4">App ID</th>
                    <th className="py-3 px-4">Status</th>
                    <th className="py-3 px-4">Access PIN</th>
                    <th className="py-3 px-4 hidden lg:table-cell">Updated</th>
                    <th className="py-3 px-4 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-zinc-800/70">
                  {filteredEntries.map(({ app, isDirty, isNew }) => {
                    const visible = isPinVisible(app.app_id);
                    const isEditing = editingId === app.app_id;
                    const isSaving = Boolean(applyingIds[app.app_id]);
                    const idCopied = copiedKey === `id:${app.app_id}`;
                    const pinCopied = copiedKey === `pin:${app.app_id}`;

                    return (
                      <tr
                        key={app.app_id}
                        className={`transition ${
                          isDirty ? 'bg-amber-500/5' : 'hover:bg-zinc-800/35'
                        }`}
                      >
                        <td className="py-3 px-4">
                          <div className="flex items-center gap-2.5 min-w-[160px]">
                            <div
                              className={`h-8 w-8 rounded-lg border flex items-center justify-center text-[11px] font-semibold shrink-0 ${getAvatarTone(
                                app.app_id
                              )}`}
                            >
                              {getInitials(app.display_name)}
                            </div>
                            <div className="flex items-center gap-2 min-w-0">
                              <span className="text-sm font-medium text-zinc-100 truncate">
                                {app.display_name}
                              </span>
                              {isNew ? (
                                <span className="rounded-full bg-indigo-500/15 border border-indigo-500/35 px-1.5 py-0.5 text-[10px] font-semibold text-indigo-300">
                                  New
                                </span>
                              ) : isDirty ? (
                                <span className="rounded-full bg-amber-500/15 border border-amber-500/35 px-1.5 py-0.5 text-[10px] font-semibold text-amber-300">
                                  Unsaved
                                </span>
                              ) : null}
                            </div>
                          </div>
                        </td>

                        <td className="py-3 px-4">
                          <div className="inline-flex items-center gap-1.5">
                            <code className="rounded bg-zinc-950 border border-zinc-800 px-2 py-0.5 text-xs font-mono text-zinc-300">
                              {app.app_id}
                            </code>
                            <button
                              type="button"
                              onClick={() => void handleCopy(`id:${app.app_id}`, app.app_id, 'App ID')}
                              title="Copy App ID"
                              aria-label={`Copy App ID for ${app.display_name}`}
                              className={`p-1 rounded-md transition ${
                                idCopied
                                  ? 'text-emerald-300 bg-emerald-500/15'
                                  : 'text-zinc-500 hover:text-zinc-100 hover:bg-zinc-800'
                              }`}
                            >
                              {idCopied ? <CheckIcon width={13} height={13} /> : <CopyIcon width={13} height={13} />}
                            </button>
                          </div>
                        </td>

                        <td className="py-3 px-4">
                          <button
                            type="button"
                            onClick={() => stageDraft(app.app_id, { is_locked: !app.is_locked })}
                            className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-[11px] font-semibold transition ${
                              app.is_locked
                                ? 'bg-rose-500/15 text-rose-300 border-rose-500/35 hover:bg-rose-500/25'
                                : 'bg-emerald-500/15 text-emerald-300 border-emerald-500/35 hover:bg-emerald-500/25'
                            }`}
                          >
                            {app.is_locked ? <LockIcon width={11} height={11} /> : <UnlockIcon width={11} height={11} />}
                            {app.is_locked ? 'LOCKED' : 'OPEN'}
                          </button>
                        </td>

                        <td className="py-3 px-4">
                          {isEditing ? (
                            <div className="flex items-center gap-1.5 min-w-[210px]">
                              <div className="relative flex-1">
                                <input
                                  type={editPinVisible ? 'text' : 'password'}
                                  autoFocus
                                  value={editPinValue}
                                  onChange={(e) => setEditPinValue(e.target.value)}
                                  onKeyDown={(e) => {
                                    if (e.key === 'Enter') commitInlineEdit(app);
                                    if (e.key === 'Escape') setEditingId(null);
                                  }}
                                  className="w-full rounded-lg bg-zinc-950 border border-indigo-500/60 pl-2.5 pr-7 py-1 text-xs font-mono text-zinc-100 outline-none"
                                />
                                <button
                                  type="button"
                                  onClick={() => setEditPinVisible((v) => !v)}
                                  className="absolute right-1.5 top-1/2 -translate-y-1/2 text-zinc-400 hover:text-zinc-100"
                                  aria-label="Toggle PIN visibility"
                                >
                                  {editPinVisible ? <EyeOffIcon width={12} height={12} /> : <EyeIcon width={12} height={12} />}
                                </button>
                              </div>
                              <button
                                type="button"
                                onClick={() => setEditPinValue(generateSecurePin(6))}
                                title="Generate PIN"
                                className="p-1.5 rounded-md border border-zinc-700 bg-zinc-900 text-indigo-300 hover:bg-zinc-800"
                              >
                                <SparklesIcon width={12} height={12} />
                              </button>
                              <button
                                type="button"
                                onClick={() => commitInlineEdit(app)}
                                title="Stage edit"
                                className="p-1.5 rounded-md bg-indigo-500 text-white hover:bg-indigo-400"
                              >
                                <CheckIcon width={12} height={12} />
                              </button>
                              <button
                                type="button"
                                onClick={() => setEditingId(null)}
                                title="Cancel"
                                className="p-1.5 rounded-md border border-zinc-700 text-zinc-400 hover:bg-zinc-800"
                              >
                                <XIcon width={12} height={12} />
                              </button>
                            </div>
                          ) : (
                            <div className="inline-flex items-center gap-1">
                              <span
                                className={`font-mono text-xs tabular-nums min-w-[78px] ${
                                  visible ? 'text-zinc-100 tracking-wider' : 'text-zinc-400 tracking-[0.2em]'
                                }`}
                              >
                                {visible ? app.access_pin : '••••••••'}
                              </span>
                              <button
                                type="button"
                                onClick={() => toggleReveal(app.app_id)}
                                title={visible ? 'Hide PIN' : 'View PIN'}
                                aria-label={visible ? 'Hide PIN' : 'View PIN'}
                                className={`p-1 rounded-md transition ${
                                  visible
                                    ? 'text-indigo-300 bg-indigo-500/15'
                                    : 'text-zinc-500 hover:text-zinc-100 hover:bg-zinc-800'
                                }`}
                              >
                                {visible ? <EyeOffIcon width={14} height={14} /> : <EyeIcon width={14} height={14} />}
                              </button>
                              <button
                                type="button"
                                onClick={() => void handleCopy(`pin:${app.app_id}`, app.access_pin, `PIN for ${app.display_name}`)}
                                title="Copy PIN"
                                aria-label="Copy PIN"
                                className={`p-1 rounded-md transition ${
                                  pinCopied
                                    ? 'text-emerald-300 bg-emerald-500/15'
                                    : 'text-zinc-500 hover:text-zinc-100 hover:bg-zinc-800'
                                }`}
                              >
                                {pinCopied ? <CheckIcon width={14} height={14} /> : <CopyIcon width={14} height={14} />}
                              </button>
                            </div>
                          )}
                        </td>

                        <td className="py-3 px-4 text-xs text-zinc-500 hidden lg:table-cell whitespace-nowrap">
                          {formatRelativeTime(app.updated_at)}
                        </td>

                        <td className="py-3 px-4 text-right">
                          <div className="inline-flex items-center justify-end gap-1.5">
                            {isDirty && (
                              <>
                                <button
                                  type="button"
                                  onClick={() => revertApp(app.app_id)}
                                  title="Revert"
                                  className="p-1.5 rounded-lg border border-zinc-700 text-zinc-300 hover:bg-zinc-800 transition"
                                >
                                  <UndoIcon width={13} height={13} />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => void handleApplySingle(app)}
                                  disabled={isSaving}
                                  className="inline-flex items-center gap-1 rounded-lg bg-emerald-500 hover:bg-emerald-400 px-2 py-1 text-[11px] font-semibold text-zinc-950 transition"
                                >
                                  {isSaving ? (
                                    <RefreshIcon width={12} height={12} className="animate-spin" />
                                  ) : (
                                    <UploadCloudIcon width={12} height={12} />
                                  )}
                                  Apply
                                </button>
                              </>
                            )}
                            <button
                              type="button"
                              onClick={() => startEdit(app)}
                              className="inline-flex items-center gap-1 rounded-lg border border-zinc-800 bg-zinc-900 hover:bg-zinc-800 px-2.5 py-1 text-xs font-medium text-zinc-200 transition"
                            >
                              <PencilIcon width={12} height={12} />
                              Edit PIN
                            </button>
                            <button
                              type="button"
                              onClick={() => openDeleteModal(app, isNew)}
                              disabled={isSaving}
                              title={isNew ? 'Remove unsaved project' : `Delete ${app.display_name}`}
                              aria-label={`Delete ${app.display_name}`}
                              className="p-1.5 rounded-lg border border-zinc-800 bg-zinc-900 text-zinc-500 hover:text-rose-300 hover:border-rose-500/35 hover:bg-rose-500/10 transition disabled:opacity-50"
                            >
                              <TrashIcon width={13} height={13} />
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </section>
        )}
      </main>

      {/* Floating Sticky Apply Bar when changes exist */}
      {dirtyCount > 0 && (
        <div className="fixed bottom-5 left-1/2 -translate-x-1/2 z-40 w-[calc(100%-2rem)] max-w-xl animate-toast-in">
          <div className="flex items-center justify-between gap-3 rounded-2xl border border-amber-500/40 bg-zinc-900/95 backdrop-blur-xl px-4 py-3 shadow-2xl shadow-black/70">
            <div className="flex items-center gap-2.5 min-w-0">
              <span className="h-2 w-2 rounded-full bg-amber-400 shrink-0" />
              <p className="text-xs sm:text-sm text-zinc-100 truncate">
                <strong className="tabular-nums">{dirtyCount}</strong> unsaved change
                {dirtyCount === 1 ? '' : 's'} ready to upload
              </p>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={discardAll}
                disabled={applyingAll}
                className="rounded-lg border border-zinc-700 hover:bg-zinc-800 px-3 py-1.5 text-xs font-medium text-zinc-300 transition"
              >
                Discard
              </button>
              <button
                type="button"
                onClick={() => void handleApplyAll()}
                disabled={applyingAll}
                className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-500 hover:bg-emerald-400 px-3.5 py-1.5 text-xs font-semibold text-zinc-950 transition disabled:opacity-60"
              >
                {applyingAll ? (
                  <RefreshIcon width={14} height={14} className="animate-spin" />
                ) : (
                  <UploadCloudIcon width={14} height={14} />
                )}
                Apply Changes
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Register New App Modal */}
      {addModalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-sm p-4 animate-fade-in"
          onClick={() => setAddModalOpen(false)}
        >
          <div
            className="w-full max-w-md rounded-2xl border border-zinc-800 bg-zinc-900 p-6 shadow-2xl space-y-5 animate-modal-in"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <div className="h-9 w-9 rounded-lg bg-indigo-500/15 border border-indigo-500/30 text-indigo-300 flex items-center justify-center">
                  <PlusIcon width={18} height={18} />
                </div>
                <div>
                  <h2 className="text-base font-semibold text-zinc-50">Register New App</h2>
                  <p className="text-xs text-zinc-400">Add a project and its initial access PIN</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setAddModalOpen(false)}
                aria-label="Close modal"
                className="p-1.5 rounded-lg text-zinc-500 hover:text-zinc-200 hover:bg-zinc-800 transition"
              >
                <XIcon width={16} height={16} />
              </button>
            </div>

            <form onSubmit={handleAddApp} className="space-y-4">
              <div className="space-y-1.5">
                <label htmlFor="new-app-id" className="text-xs font-medium text-zinc-300">
                  App ID
                </label>
                <input
                  id="new-app-id"
                  type="text"
                  autoFocus
                  placeholder="e.g. my-saas-app"
                  value={newAppId}
                  onChange={(e) => setNewAppId(e.target.value)}
                  className="w-full rounded-xl bg-zinc-950 border border-zinc-800 px-3 py-2 text-sm font-mono text-zinc-100 placeholder:text-zinc-600 outline-none focus:border-indigo-500"
                />
                {newAppId.trim() && (
                  <p className="text-[11px] text-zinc-500">
                    Stored as <code className="text-zinc-300 font-mono">{normalizeAppId(newAppId)}</code>
                  </p>
                )}
              </div>

              <div className="space-y-1.5">
                <label htmlFor="new-app-name" className="text-xs font-medium text-zinc-300">
                  Display Name
                </label>
                <input
                  id="new-app-name"
                  type="text"
                  placeholder="e.g. My SaaS App"
                  value={newName}
                  onChange={(e) => setNewName(e.target.value)}
                  className="w-full rounded-xl bg-zinc-950 border border-zinc-800 px-3 py-2 text-sm text-zinc-100 placeholder:text-zinc-600 outline-none focus:border-indigo-500"
                />
              </div>

              <div className="space-y-1.5">
                <div className="flex items-center justify-between">
                  <label htmlFor="new-app-pin" className="text-xs font-medium text-zinc-300">
                    Initial Access PIN
                  </label>
                  <button
                    type="button"
                    onClick={() => setNewPin(generateSecurePin(6))}
                    className="inline-flex items-center gap-1 text-[11px] font-medium text-indigo-300 hover:text-indigo-200 transition"
                  >
                    <SparklesIcon width={12} height={12} />
                    Generate 6-digit PIN
                  </button>
                </div>
                <div className="relative">
                  <input
                    id="new-app-pin"
                    type={newPinVisible ? 'text' : 'password'}
                    placeholder="e.g. 482910"
                    value={newPin}
                    onChange={(e) => setNewPin(e.target.value)}
                    className="w-full rounded-xl bg-zinc-950 border border-zinc-800 pl-3 pr-9 py-2 text-sm font-mono text-zinc-100 placeholder:text-zinc-600 outline-none focus:border-indigo-500"
                  />
                  <button
                    type="button"
                    onClick={() => setNewPinVisible((v) => !v)}
                    aria-label={newPinVisible ? 'Hide PIN' : 'Show PIN'}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-zinc-500 hover:text-zinc-200"
                  >
                    {newPinVisible ? <EyeOffIcon width={14} height={14} /> : <EyeIcon width={14} height={14} />}
                  </button>
                </div>
              </div>

              <div className="flex items-center justify-between rounded-xl border border-zinc-800 bg-zinc-950/70 px-3 py-2.5">
                <div>
                  <p className="text-xs font-medium text-zinc-200">Initial Access State</p>
                  <p className="text-[11px] text-zinc-500">
                    {newLocked ? 'Users must enter PIN to access' : 'App opens without PIN prompt'}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setNewLocked((v) => !v)}
                  className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-1 text-[11px] font-semibold transition ${
                    newLocked
                      ? 'bg-rose-500/15 text-rose-300 border-rose-500/35'
                      : 'bg-emerald-500/15 text-emerald-300 border-emerald-500/35'
                  }`}
                >
                  {newLocked ? <LockIcon width={12} height={12} /> : <UnlockIcon width={12} height={12} />}
                  {newLocked ? 'LOCKED' : 'OPEN'}
                </button>
              </div>

              {addError && (
                <div className="flex items-center gap-2 rounded-lg border border-red-500/30 bg-red-500/10 px-3 py-2 text-xs text-red-300">
                  <AlertCircleIcon width={14} height={14} className="shrink-0" />
                  <span>{addError}</span>
                </div>
              )}

              <div className="flex items-center justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setAddModalOpen(false)}
                  className="rounded-xl border border-zinc-700 px-3.5 py-2 text-xs font-medium text-zinc-300 hover:bg-zinc-800 transition"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={addingApp}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-500 hover:bg-indigo-400 px-4 py-2 text-xs font-semibold text-white transition disabled:opacity-60"
                >
                  {addingApp ? (
                    <RefreshIcon width={14} height={14} className="animate-spin" />
                  ) : (
                    <UploadCloudIcon width={14} height={14} />
                  )}
                  Add & Upload App
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Delete Confirmation Modal */}
      {deleteTarget && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-sm p-4 animate-fade-in"
          onClick={closeDeleteModal}
        >
          <div
            className="w-full max-w-md rounded-2xl border border-rose-500/35 bg-zinc-900 p-6 shadow-2xl space-y-5 animate-modal-in"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-3">
                <div className="h-10 w-10 rounded-xl bg-rose-500/15 border border-rose-500/35 text-rose-300 flex items-center justify-center shrink-0">
                  <TrashIcon width={18} height={18} />
                </div>
                <div>
                  <h2 className="text-base font-semibold text-zinc-50">
                    {deleteTarget.isNew ? 'Remove Pending Project?' : 'Delete Project?'}
                  </h2>
                  <p className="text-xs text-zinc-400 mt-0.5">
                    {deleteTarget.app.display_name}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={closeDeleteModal}
                disabled={deletingApp}
                aria-label="Close modal"
                className="p-1.5 rounded-lg text-zinc-500 hover:text-zinc-200 hover:bg-zinc-800 transition disabled:opacity-50"
              >
                <XIcon width={16} height={16} />
              </button>
            </div>

            <form onSubmit={handleConfirmDelete} className="space-y-4">
              <div className="rounded-xl border border-rose-500/25 bg-rose-500/10 p-3 text-xs text-rose-200/90 leading-relaxed space-y-1.5">
                {deleteTarget.isNew ? (
                  <p>
                    This will remove the unsaved draft for{' '}
                    <code className="font-mono font-semibold text-rose-100">{deleteTarget.app.app_id}</code>{' '}
                    from your staging list. Nothing has been uploaded to the server yet.
                  </p>
                ) : (
                  <>
                    <p>
                      This will permanently delete{' '}
                      <code className="font-mono font-semibold text-rose-100">{deleteTarget.app.app_id}</code>{' '}
                      and its access PIN from the database.
                    </p>
                    <p className="text-rose-300/80">
                      Any live app checking this ID will fail closed (stay locked) until re-registered.
                    </p>
                  </>
                )}
              </div>

              {!deleteTarget.isNew && (
                <div className="space-y-1.5">
                  <label htmlFor="delete-confirm-id" className="text-xs font-medium text-zinc-300">
                    Type{' '}
                    <code className="rounded bg-zinc-950 border border-zinc-800 px-1.5 py-0.5 font-mono text-rose-300">
                      {deleteTarget.app.app_id}
                    </code>{' '}
                    to confirm
                  </label>
                  <input
                    id="delete-confirm-id"
                    type="text"
                    autoFocus
                    autoComplete="off"
                    placeholder={deleteTarget.app.app_id}
                    value={deleteConfirmInput}
                    onChange={(e) => {
                      setDeleteConfirmInput(e.target.value);
                      if (deleteError) setDeleteError('');
                    }}
                    className="w-full rounded-xl bg-zinc-950 border border-zinc-800 px-3 py-2 text-sm font-mono text-zinc-100 placeholder:text-zinc-600 outline-none transition focus:border-rose-500 focus:ring-2 focus:ring-rose-500/20"
                  />
                </div>
              )}

              {deleteError && (
                <div className="flex items-center gap-2 rounded-lg border border-red-500/30 bg-red-500/10 px-3 py-2 text-xs text-red-300">
                  <AlertCircleIcon width={14} height={14} className="shrink-0" />
                  <span>{deleteError}</span>
                </div>
              )}

              <div className="flex items-center justify-end gap-2 pt-1">
                <button
                  type="button"
                  onClick={closeDeleteModal}
                  disabled={deletingApp}
                  className="rounded-xl border border-zinc-700 px-3.5 py-2 text-xs font-medium text-zinc-300 hover:bg-zinc-800 transition disabled:opacity-50"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={
                    deletingApp ||
                    (!deleteTarget.isNew &&
                      deleteConfirmInput.trim().toLowerCase() !== deleteTarget.app.app_id.toLowerCase())
                  }
                  className="inline-flex items-center gap-1.5 rounded-xl bg-rose-500 hover:bg-rose-400 disabled:bg-zinc-800 disabled:text-zinc-500 px-4 py-2 text-xs font-semibold text-white transition"
                >
                  {deletingApp ? (
                    <>
                      <RefreshIcon width={14} height={14} className="animate-spin" />
                      Deleting...
                    </>
                  ) : (
                    <>
                      <TrashIcon width={14} height={14} />
                      {deleteTarget.isNew ? 'Remove Draft' : 'Delete Project'}
                    </>
                  )}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Toast Stack */}
      <div className="fixed top-[4.5rem] right-4 sm:right-6 z-50 flex flex-col gap-2 pointer-events-none max-w-xs w-[calc(100%-2rem)]">
        {toasts.map((toast) => (
          <div
            key={toast.id}
            className={`pointer-events-auto flex items-center justify-between gap-2 rounded-xl border px-3.5 py-2.5 text-xs shadow-xl backdrop-blur-xl animate-toast-in ${
              toast.kind === 'error'
                ? 'border-red-500/40 bg-zinc-900/95 text-red-200'
                : toast.kind === 'info'
                  ? 'border-indigo-500/35 bg-zinc-900/95 text-zinc-100'
                  : 'border-emerald-500/35 bg-zinc-900/95 text-emerald-200'
            }`}
          >
            <div className="flex items-center gap-2 min-w-0">
              {toast.kind === 'error' ? (
                <AlertCircleIcon width={14} height={14} className="shrink-0 text-red-400" />
              ) : toast.kind === 'info' ? (
                <ShieldIcon width={14} height={14} className="shrink-0 text-indigo-400" />
              ) : (
                <CheckCircleIcon width={14} height={14} className="shrink-0 text-emerald-400" />
              )}
              <span className="truncate">{toast.message}</span>
            </div>
            <button
              type="button"
              onClick={() => dismissToast(toast.id)}
              className="text-zinc-500 hover:text-zinc-200 shrink-0"
              aria-label="Dismiss notification"
            >
              <XIcon width={13} height={13} />
            </button>
          </div>
        ))}
      </div>
    </div>
  );
}
