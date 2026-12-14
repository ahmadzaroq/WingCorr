import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';

declare const Deno: {
  serve: (handler: (req: Request) => Promise<Response>) => void;
  env: {
    get: (key: string) => string | undefined;
  };
};

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders });
  }

  try {
    const supabaseUrl = Deno.env.get('SUPABASE_URL')!;
    const serviceRoleKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;

    // Use service role client (admin privileges)
    const adminClient = createClient(supabaseUrl, serviceRoleKey, {
      auth: {
        autoRefreshToken: false,
        persistSession: false,
      },
    });

    // Check if Zaroq already exists in user_profiles
    const { data: existingProfile } = await adminClient
      .from('user_profiles')
      .select('id, username')
      .eq('username', 'Zaroq')
      .maybeSingle();

    if (existingProfile) {
      // Verify the auth user also exists
      const { data: authUser } = await adminClient.auth.admin.getUserById(existingProfile.id);
      if (authUser?.user) {
        return new Response(
          JSON.stringify({ success: true, message: 'Zaroq admin account already exists.' }),
          { headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
        );
      }
      // Profile exists but no auth user — delete orphaned profile first
      await adminClient.from('user_profiles').delete().eq('username', 'Zaroq');
    }

    // Create the admin user via Supabase Admin API
    const { data: newUser, error: createError } = await adminClient.auth.admin.createUser({
      email: 'zaroq@structcorr.aero',
      password: 'Admin@2026!',
      email_confirm: true,
      user_metadata: {
        username: 'Zaroq',
        employee_id: 'EMP-001',
        role: 'admin',
      },
    });

    if (createError) {
      // If user already exists in auth, just ensure profile is correct
      if (createError.message?.includes('already been registered') || createError.message?.includes('already exists')) {
        // Find the existing auth user by email
        const { data: listData } = await adminClient.auth.admin.listUsers();
        const existingAuthUser = listData?.users?.find((u) => u.email === 'zaroq@structcorr.aero');

        if (existingAuthUser) {
          // Upsert the profile
          const { error: upsertError } = await adminClient.from('user_profiles').upsert(
            {
              id: existingAuthUser.id,
              username: 'Zaroq',
              employee_id: 'EMP-001',
              role: 'admin',
            },
            { onConflict: 'id' }
          );

          if (upsertError) {
            throw new Error(`Profile upsert failed: ${upsertError.message}`);
          }

          return new Response(
            JSON.stringify({ success: true, message: 'Zaroq admin profile restored from existing auth user.' }),
            { headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
          );
        }
      }
      throw new Error(`Failed to create admin user: ${createError.message}`);
    }

    // The handle_new_user trigger should have created the profile automatically.
    // Verify and upsert as fallback.
    if (newUser?.user) {
      const { data: profileCheck } = await adminClient
        .from('user_profiles')
        .select('id')
        .eq('id', newUser.user.id)
        .maybeSingle();

      if (!profileCheck) {
        // Trigger didn't fire — insert manually
        const { error: insertError } = await adminClient.from('user_profiles').insert({
          id: newUser.user.id,
          username: 'Zaroq',
          employee_id: 'EMP-001',
          role: 'admin',
        });

        if (insertError) {
          throw new Error(`Profile insert failed: ${insertError.message}`);
        }
      }
    }

    return new Response(
      JSON.stringify({
        success: true,
        message: 'Zaroq admin account created successfully.',
        userId: newUser?.user?.id,
      }),
      { headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
    );
  } catch (err: any) {
    return new Response(
      JSON.stringify({ success: false, error: err.message }),
      { status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
    );
  }
});
