import { NextRequest, NextResponse } from 'next/server';
import { getSupabaseAdmin, corsHeaders } from '@/lib/supabaseAdmin';

export async function OPTIONS() {
  return NextResponse.json({}, { headers: corsHeaders });
}

export async function POST(req: NextRequest) {
  try {
    const { appId, pin } = await req.json();
    if (!appId || typeof pin !== 'string') {
      return NextResponse.json({ valid: false, error: 'Invalid payload' }, { status: 400, headers: corsHeaders });
    }

    const supabase = getSupabaseAdmin();
    const { data, error } = await supabase
      .from('app_security_config')
      .select('is_locked, access_pin')
      .eq('app_id', String(appId).trim())
      .single();

    if (error || !data) {
      return NextResponse.json({ valid: false }, { status: 404, headers: corsHeaders });
    }

    if (!data.is_locked) {
      return NextResponse.json({ valid: true, bypassed: true }, { headers: corsHeaders });
    }

    const valid = data.access_pin === pin.trim();
    return NextResponse.json({ valid }, { status: valid ? 200 : 401, headers: corsHeaders });
  } catch {
    return NextResponse.json({ valid: false }, { status: 500, headers: corsHeaders });
  }
}
