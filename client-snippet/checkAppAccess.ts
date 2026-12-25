const ADMIN_URL = process.env.NEXT_PUBLIC_ACCESS_CONTROL_URL || 'https://ap-master-admin.vercel.app';
const APP_ID = process.env.NEXT_PUBLIC_APP_ID || 'replace-with-app-id';

export async function isAppLocked(): Promise<boolean> {
  try {
    const res = await fetch(`${ADMIN_URL}/api/check-access?app=${encodeURIComponent(APP_ID)}`, {
      cache: 'no-store',
    });
    if (!res.ok) return true; // fail closed
    const data = await res.json();
    return Boolean(data.isLocked);
  } catch {
    return true;
  }
}

export async function verifyAppPin(pin: string): Promise<boolean> {
  try {
    const res = await fetch(`${ADMIN_URL}/api/verify-pin`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ appId: APP_ID, pin }),
    });
    if (!res.ok) return false;
    const data = await res.json();
    return Boolean(data.valid);
  } catch {
    return false;
  }
}
