import { createClient } from '@supabase/supabase-js';
import { NextRequest, NextResponse } from 'next/server';

export async function POST(req: NextRequest) {
  try {
    const { email, password, username, employeeId, role } = await req.json();

    if (!email || !password || !username || !employeeId || !role) {
      return NextResponse.json({ error: 'All fields are required.' }, { status: 400 });
    }

    const supabaseAdmin = createClient(
      process.env.NEXT_PUBLIC_SUPABASE_URL || process.env.SUPABASE_URL!,
      process.env.SUPABASE_SERVICE_ROLE_KEY!,
      { auth: { autoRefreshToken: false, persistSession: false } }
    );

    // Create the auth user via admin API (no email confirmation required)
    const { data, error } = await supabaseAdmin.auth.admin.createUser({
      email: email.trim().toLowerCase(),
      password,
      email_confirm: true,
      user_metadata: {
        username: username.trim(),
        employee_id: employeeId.trim(),
        role,
      },
    });

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 400 });
    }

    if (!data.user) {
      return NextResponse.json({ error: 'User creation failed.' }, { status: 500 });
    }

    // Upsert user profile
    const { error: profileError } = await supabaseAdmin
      .from('user_profiles')
      .upsert(
        {
          id: data.user.id,
          username: username.trim(),
          employee_id: employeeId.trim(),
          role,
          email: email.trim().toLowerCase(),
        },
        { onConflict: 'id' }
      );

    if (profileError) {
      console.error('Profile upsert error:', profileError);
      // Don't fail — auth user was created, profile can be patched
    }

    return NextResponse.json({ user: { id: data.user.id } }, { status: 200 });
  } catch (err: any) {
    console.error('create-user API error:', err);
    return NextResponse.json({ error: err?.message || 'Internal server error.' }, { status: 500 });
  }
}
