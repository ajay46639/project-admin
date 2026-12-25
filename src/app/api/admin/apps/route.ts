import { NextRequest, NextResponse } from 'next/server';
import { getSupabaseAdmin } from '@/lib/supabaseAdmin';

function isAuthorized(req: NextRequest) {
  const secret = process.env.ADMIN_MASTER_PASSWORD;
  const authHeader = req.headers.get('authorization');
  return Boolean(secret && authHeader === `Bearer ${secret}`);
}

export async function GET(req: NextRequest) {
  if (!isAuthorized(req)) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  const supabase = getSupabaseAdmin();
  const { data, error } = await supabase
    .from('app_security_config')
    .select('app_id, display_name, is_locked, access_pin, updated_at')
    .order('display_name', { ascending: true });

  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json({ apps: data });
}

export async function POST(req: NextRequest) {
  if (!isAuthorized(req)) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  const body = await req.json();
  const { app_id, display_name, is_locked, access_pin } = body;

  if (!app_id || !access_pin) {
    return NextResponse.json({ error: 'app_id and access_pin are required' }, { status: 400 });
  }

  const supabase = getSupabaseAdmin();
  const { data, error } = await supabase
    .from('app_security_config')
    .upsert(
      {
        app_id: String(app_id).trim().toLowerCase(),
        display_name: String(display_name || app_id).trim(),
        is_locked: Boolean(is_locked ?? true),
        access_pin: String(access_pin).trim(),
        updated_at: new Date().toISOString(),
      },
      { onConflict: 'app_id' }
    )
    .select()
    .single();

  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json({ app: data });
}
