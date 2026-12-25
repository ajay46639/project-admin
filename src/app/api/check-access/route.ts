import { NextRequest, NextResponse } from 'next/server';
import { getSupabaseAdmin, corsHeaders } from '@/lib/supabaseAdmin';

export async function OPTIONS() {
  return NextResponse.json({}, { headers: corsHeaders });
}

export async function GET(req: NextRequest) {
  const appId = req.nextUrl.searchParams.get('app')?.trim();
  if (!appId) {
    return NextResponse.json({ isLocked: true, error: 'Missing app parameter' }, { status: 400, headers: corsHeaders });
  }

  try {
    const supabase = getSupabaseAdmin();
    const { data, error } = await supabase
      .from('app_security_config')
      .select('is_locked')
      .eq('app_id', appId)
      .single();

    if (error || !data) {
      // Fail-closed: if app isn't found or DB hiccups, keep locked
      return NextResponse.json({ isLocked: true }, { headers: corsHeaders });
    }

    return NextResponse.json({ isLocked: Boolean(data.is_locked) }, { headers: corsHeaders });
  } catch {
    return NextResponse.json({ isLocked: true }, { headers: corsHeaders });
  }
}
