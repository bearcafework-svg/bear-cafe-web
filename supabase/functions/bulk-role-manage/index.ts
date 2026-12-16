import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { discordFetch } from "../_shared/discord-fetch.ts";
import { getGuildRoles } from "../_shared/guild-roles-cache.ts";

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};

const BATCH_SIZE = 25; // 25 members per invocation chunk to keep execution well under 10s
const DELAY_BETWEEN_CALLS_MS = 120; // 120ms between Discord API calls to smoothly respect rate limits

/**
 * Reliably dispatch the next `run_worker` batch using EdgeRuntime.waitUntil()
 * so Supabase Edge Runtime does NOT kill the outgoing fetch when returning a Response.
 */
function dispatchNextWorker(
  supabaseUrl: string,
  supabaseServiceKey: string,
  jobId: string,
  batchOffset: number,
) {
  const work = (async () => {
    for (let attempt = 1; attempt <= 2; attempt++) {
      try {
        const res = await fetch(`${supabaseUrl}/functions/v1/bulk-role-manage`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'Authorization': `Bearer ${supabaseServiceKey}`,
          },
          body: JSON.stringify({
            action: 'run_worker',
            job_id: jobId,
            batch_offset: batchOffset,
          }),
        });
        if (res.ok) return;
        console.warn(`[bulk-role-manage] worker invoke attempt ${attempt} HTTP ${res.status}`);
      } catch (e) {
        console.error(`[bulk-role-manage] worker invoke attempt ${attempt} failed:`, e);
      }
      if (attempt < 2) await new Promise((r) => setTimeout(r, 800));
    }
  })();

  const edgeRuntime = (globalThis as unknown as {
    EdgeRuntime?: { waitUntil?: (p: Promise<unknown>) => void };
  }).EdgeRuntime;

  if (edgeRuntime?.waitUntil) {
    edgeRuntime.waitUntil(work);
  }
}

Deno.serve(async (req): Promise<Response> => {
  if (req.method === 'OPTIONS') {
    return new Response(null, { headers: corsHeaders });
  }

  try {
    const authHeader = req.headers.get('Authorization');
    if (!authHeader) {
      return new Response(JSON.stringify({ error: 'Missing authorization header' }),
        { status: 401, headers: { ...corsHeaders, 'Content-Type': 'application/json' } });
    }

    const supabaseUrl = Deno.env.get('SUPABASE_URL')!;
    const supabaseServiceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;
    const supabase = createClient(supabaseUrl, supabaseServiceKey);

    const token = authHeader.replace('Bearer ', '');
    const isServiceRole = token === supabaseServiceKey;

    let profileId: string | null = null;

    if (!isServiceRole) {
      // Verify JWT
      const { data: { user }, error: authError } = await supabase.auth.getUser(token);
      if (authError || !user) {
        return new Response(JSON.stringify({ error: 'Invalid token' }),
          { status: 401, headers: { ...corsHeaders, 'Content-Type': 'application/json' } });
      }

      // Check admin access
      const discordId = user.user_metadata?.discord_id || user.user_metadata?.provider_id;
      if (!discordId) {
        return new Response(JSON.stringify({ error: 'No Discord ID found' }),
          { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } });
      }

      const { data: profile } = await supabase.from('profiles').select('id').eq('discord_id', discordId).single();
      if (!profile) {
        return new Response(JSON.stringify({ error: 'Profile not found' }),
          { status: 404, headers: { ...corsHeaders, 'Content-Type': 'application/json' } });
      }
      profileId = profile.id;

      const { data: hasAccess } = await supabase.rpc('has_page_access', {
        _user_id: profile.id,
        _page: 'bulk-role-manage',
      });
      if (!hasAccess) {
        return new Response(JSON.stringify({ error: 'Access denied' }),
          { status: 403, headers: { ...corsHeaders, 'Content-Type': 'application/json' } });
      }
    }

    const botToken = Deno.env.get('DISCORD_BOT_TOKEN');
    const guildId = Deno.env.get('DISCORD_GUILD_ID');
    if (!botToken || !guildId) {
      return new Response(JSON.stringify({ error: 'Discord configuration missing' }),
        { status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' } });
    }

    const body = await req.json();
    const { action } = body;

    // ════════════════════════════════════════════════════════════════
    // Action 1: search - find members with a specific role
    // ════════════════════════════════════════════════════════════════
    if (action === 'search') {
      const { searchRoleId } = body;
      if (!searchRoleId) {
        return new Response(JSON.stringify({ error: 'Missing searchRoleId' }),
          { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } });
      }

      // Fetch all guild members (paginated, max 1000 per request)
      const allMembers: any[] = [];
      let after = '0';
      let hasMore = true;

      while (hasMore) {
        const res = await discordFetch(
          `https://discord.com/api/v10/guilds/${guildId}/members?limit=1000&after=${after}`,
          { headers: { 'Authorization': `Bot ${botToken}` } }
        );

        if (!res.ok) {
          const errText = await res.text();
          console.error('Member list error:', res.status, errText);
          return new Response(JSON.stringify({ error: 'ไม่สามารถดึงรายชื่อสมาชิกได้' }),
            { status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' } });
        }

        const members = await res.json();
        if (members.length === 0) {
          hasMore = false;
        } else {
          allMembers.push(...members);
          after = members[members.length - 1].user.id;
          if (members.length < 1000) hasMore = false;
        }
      }

      // Filter members who have the search role
      const matchedMembers = allMembers
        .filter((m: any) => m.roles?.includes(searchRoleId))
        .map((m: any) => ({
          id: m.user?.id,
          username: m.user?.username || m.user?.global_name || 'Unknown',
          avatar: m.user?.avatar
            ? `https://cdn.discordapp.com/avatars/${m.user.id}/${m.user.avatar}.png?size=64`
            : null,
          roles: m.roles || [],
        }));

      // Get guild roles for display
      const guildRoles = await getGuildRoles(guildId, botToken).catch(() => []);

      return new Response(JSON.stringify({
        members: matchedMembers,
        totalGuildMembers: allMembers.length,
        guildRoles: guildRoles.map((r: any) => ({
          id: r.id,
          name: r.name,
          color: r.color === 0 ? null : `#${r.color.toString(16).padStart(6, '0')}`,
          managed: r.managed || false,
        })).filter((r: any) => r.name !== '@everyone'),
      }), { status: 200, headers: { ...corsHeaders, 'Content-Type': 'application/json' } });
    }

    // ════════════════════════════════════════════════════════════════
    // Action 2: start_job — Create a background job and kick off worker
    // ════════════════════════════════════════════════════════════════
    if (action === 'start_job') {
      const { targetRoleId, targetRoleName, memberIds, memberRolesMap, mode, searchRoleId } = body;
      if (!targetRoleId || !memberIds || !Array.isArray(memberIds) || memberIds.length === 0) {
        return new Response(JSON.stringify({ error: 'Missing targetRoleId or memberIds' }),
          { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } });
      }
      if (mode !== 'add' && mode !== 'remove') {
        return new Response(JSON.stringify({ error: 'Invalid mode, must be "add" or "remove"' }),
          { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } });
      }

      const { data: job, error: jobErr } = await supabase
        .from('bulk_role_jobs')
        .insert({
          initiated_by: profileId,
          action_type: mode,
          search_role_id: searchRoleId || null,
          target_role_id: targetRoleId.trim(),
          target_role_name: targetRoleName || null,
          total_members: memberIds.length,
          processed_count: 0,
          success_count: 0,
          skip_count: 0,
          fail_count: 0,
          status: 'running',
          errors: [],
          member_ids: memberIds,
          member_roles_map: memberRolesMap || {},
          started_at: new Date().toISOString(),
        })
        .select()
        .single();

      if (jobErr || !job) {
        console.error('Failed to create bulk_role_job:', jobErr);
        return new Response(JSON.stringify({ error: 'Failed to create background job' }),
          { status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' } });
      }

      // Reliably kick off first worker batch via EdgeRuntime.waitUntil
      dispatchNextWorker(supabaseUrl, supabaseServiceKey, job.id, 0);

      return new Response(JSON.stringify({
        success: true,
        job_id: job.id,
        total_members: memberIds.length,
        message: 'เริ่มต้นงานเบื้องหลังเรียบร้อยแล้ว',
      }), { status: 202, headers: { ...corsHeaders, 'Content-Type': 'application/json' } });
    }

    // ════════════════════════════════════════════════════════════════
    // Action 2.5: resume_job — Re-kick a stalled background job from its current offset
    // ════════════════════════════════════════════════════════════════
    if (action === 'resume_job') {
      const { job_id } = body;
      if (!job_id) {
        return new Response(JSON.stringify({ error: 'Missing job_id' }),
          { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } });
      }

      const { data: job, error: jobErr } = await supabase
        .from('bulk_role_jobs')
        .select('*')
        .eq('id', job_id)
        .single();

      if (jobErr || !job) {
        return new Response(JSON.stringify({ error: 'Job not found' }),
          { status: 404, headers: { ...corsHeaders, 'Content-Type': 'application/json' } });
      }

      if (job.status !== 'running') {
        return new Response(JSON.stringify({ success: false, message: `Job is already ${job.status}`, job }),
          { status: 200, headers: { ...corsHeaders, 'Content-Type': 'application/json' } });
      }

      const totalMembers = Array.isArray(job.member_ids) ? job.member_ids.length : job.total_members || 0;
      const resumeOffset = Math.max(0, Number(job.processed_count || 0));

      if (resumeOffset >= totalMembers) {
        await supabase
          .from('bulk_role_jobs')
          .update({ status: 'completed', completed_at: new Date().toISOString() })
          .eq('id', job.id);
        return new Response(JSON.stringify({ success: true, already_completed: true }),
          { status: 200, headers: { ...corsHeaders, 'Content-Type': 'application/json' } });
      }

      dispatchNextWorker(supabaseUrl, supabaseServiceKey, job.id, resumeOffset);

      return new Response(JSON.stringify({
        success: true,
        job_id: job.id,
        resumed_from: resumeOffset,
        total_members: totalMembers,
      }), { status: 202, headers: { ...corsHeaders, 'Content-Type': 'application/json' } });
    }

    // ════════════════════════════════════════════════════════════════
    // Action 3: get_job — Poll job status
    // ════════════════════════════════════════════════════════════════
    if (action === 'get_job') {
      const { job_id } = body;
      if (!job_id) {
        return new Response(JSON.stringify({ error: 'Missing job_id' }),
          { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } });
      }

      const { data: job, error: jobErr } = await supabase
        .from('bulk_role_jobs')
        .select('*')
        .eq('id', job_id)
        .single();

      if (jobErr || !job) {
        return new Response(JSON.stringify({ error: 'Job not found' }),
          { status: 404, headers: { ...corsHeaders, 'Content-Type': 'application/json' } });
      }

      return new Response(JSON.stringify({ job }),
        { status: 200, headers: { ...corsHeaders, 'Content-Type': 'application/json' } });
    }

    // ════════════════════════════════════════════════════════════════
    // Action 4: cancel_job — Stop an active job
    // ════════════════════════════════════════════════════════════════
    if (action === 'cancel_job') {
      const { job_id } = body;
      if (!job_id) {
        return new Response(JSON.stringify({ error: 'Missing job_id' }),
          { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } });
      }

      await supabase
        .from('bulk_role_jobs')
        .update({ status: 'cancelled', completed_at: new Date().toISOString() })
        .eq('id', job_id)
        .eq('status', 'running');

      return new Response(JSON.stringify({ success: true, message: 'ยกเลิกงานเรียบร้อยแล้ว' }),
        { status: 200, headers: { ...corsHeaders, 'Content-Type': 'application/json' } });
    }

    // ════════════════════════════════════════════════════════════════
    // Action 5: run_worker — Internal chunk worker (Page/Chunk per Invocation)
    // ════════════════════════════════════════════════════════════════
    if (action === 'run_worker') {
      const { job_id, batch_offset = 0 } = body;
      if (!job_id) {
        return new Response(JSON.stringify({ error: 'Missing job_id' }),
          { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } });
      }

      const { data: job, error: jobErr } = await supabase
        .from('bulk_role_jobs')
        .select('*')
        .eq('id', job_id)
        .single();

      if (jobErr || !job) {
        console.error('[worker] Job not found:', job_id);
        return new Response(JSON.stringify({ error: 'Job not found' }),
          { status: 404, headers: { ...corsHeaders, 'Content-Type': 'application/json' } });
      }

      // If job cancelled or completed, stop processing
      if (job.status !== 'running') {
        console.log(`[worker] Job ${job_id} is in status "${job.status}", stopping worker.`);
        return new Response(JSON.stringify({ message: 'Job not running', status: job.status }),
          { status: 200, headers: { ...corsHeaders, 'Content-Type': 'application/json' } });
      }

      // Guard against duplicate/overlapping worker invocation on the same offset
      if (batch_offset < (job.processed_count || 0)) {
        console.log(`[worker] Job ${job_id} offset ${batch_offset} already processed (${job.processed_count}), skipping.`);
        return new Response(JSON.stringify({ message: 'Batch already processed', processed: job.processed_count }),
          { status: 200, headers: { ...corsHeaders, 'Content-Type': 'application/json' } });
      }

      const memberIds: string[] = job.member_ids || [];
      const memberRolesMap: Record<string, string[]> = job.member_roles_map || {};
      const targetRoleId: string = job.target_role_id;
      const mode: 'add' | 'remove' = job.action_type;

      const batch = memberIds.slice(batch_offset, batch_offset + BATCH_SIZE);

      let successCount = job.success_count || 0;
      let skipCount = job.skip_count || 0;
      let failCount = job.fail_count || 0;
      const errors: Array<{ id: string; error: string }> = Array.isArray(job.errors) ? job.errors : [];

      for (const memberId of batch) {
        // Pre-check using cached roles if available
        const currentRoles = memberRolesMap[memberId];
        if (currentRoles && Array.isArray(currentRoles)) {
          if (mode === 'add' && currentRoles.includes(targetRoleId)) {
            skipCount++;
            continue; // Skip without any Discord API request!
          }
          if (mode === 'remove' && !currentRoles.includes(targetRoleId)) {
            skipCount++;
            continue; // Skip without any Discord API request!
          }
        }

        // Direct Role API Call:
        // Add: PUT /guilds/{guildId}/members/{memberId}/roles/{targetRoleId}
        // Remove: DELETE /guilds/{guildId}/members/{memberId}/roles/{targetRoleId}
        try {
          const endpoint = `https://discord.com/api/v10/guilds/${guildId}/members/${memberId}/roles/${targetRoleId}`;
          const res = await discordFetch(endpoint, {
            method: mode === 'add' ? 'PUT' : 'DELETE',
            headers: {
              'Authorization': `Bot ${botToken}`,
              'Audit-Log-Reason': `Bear Cafe Admin Bulk Role ${mode}`,
            },
          });

          if (res.status === 204 || res.ok) {
            successCount++;
          } else {
            const errText = await res.text().catch(() => '');
            failCount++;
            if (errors.length < 50) {
              errors.push({ id: memberId, error: `HTTP ${res.status}: ${errText}` });
            }
          }
        } catch (e: any) {
          failCount++;
          if (errors.length < 50) {
            errors.push({ id: memberId, error: e?.message || 'Network error' });
          }
        }

        // Delay between calls to smoothly respect Discord limits
        await new Promise((r) => setTimeout(r, DELAY_BETWEEN_CALLS_MS));
      }

      const nextOffset = batch_offset + batch.length;
      const isCompleted = nextOffset >= memberIds.length;

      // Update job progress
      await supabase
        .from('bulk_role_jobs')
        .update({
          processed_count: Math.min(memberIds.length, nextOffset),
          success_count: successCount,
          skip_count: skipCount,
          fail_count: failCount,
          errors,
          status: isCompleted ? 'completed' : 'running',
          completed_at: isCompleted ? new Date().toISOString() : null,
        })
        .eq('id', job_id);

      // If more members remain, reliably dispatch next batch via EdgeRuntime.waitUntil
      if (!isCompleted) {
        dispatchNextWorker(supabaseUrl, supabaseServiceKey, job.id, nextOffset);
      } else {
        console.log(`[worker] Job ${job_id} completed successfully. Total: ${memberIds.length}, Success: ${successCount}, Skip: ${skipCount}, Fail: ${failCount}`);
      }

      return new Response(JSON.stringify({
        success: true,
        job_id,
        processed: nextOffset,
        total: memberIds.length,
        is_completed: isCompleted,
      }), { status: 200, headers: { ...corsHeaders, 'Content-Type': 'application/json' } });
    }

    // ════════════════════════════════════════════════════════════════
    // Action 6: execute — Direct immediate execution with Direct Role API
    // ════════════════════════════════════════════════════════════════
    if (action === 'execute') {
      const { targetRoleId, memberIds, mode, memberRolesMap = {} } = body;
      if (!targetRoleId || !memberIds || !Array.isArray(memberIds) || memberIds.length === 0) {
        return new Response(JSON.stringify({ error: 'Missing targetRoleId or memberIds' }),
          { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } });
      }

      let successCount = 0;
      let skipCount = 0;
      let failCount = 0;
      const errors: string[] = [];

      for (const memberId of memberIds) {
        // Skip check using cached roles
        const currentRoles = memberRolesMap[memberId];
        if (currentRoles && Array.isArray(currentRoles)) {
          if (mode === 'add' && currentRoles.includes(targetRoleId)) {
            skipCount++;
            continue;
          }
          if (mode === 'remove' && !currentRoles.includes(targetRoleId)) {
            skipCount++;
            continue;
          }
        }

        try {
          const endpoint = `https://discord.com/api/v10/guilds/${guildId}/members/${memberId}/roles/${targetRoleId}`;
          const res = await discordFetch(endpoint, {
            method: mode === 'add' ? 'PUT' : 'DELETE',
            headers: {
              'Authorization': `Bot ${botToken}`,
              'Audit-Log-Reason': `Bear Cafe Admin Bulk Role ${mode}`,
            },
          });

          if (res.status === 204 || res.ok) {
            successCount++;
          } else {
            const errText = await res.text().catch(() => '');
            failCount++;
            errors.push(`${memberId}: ${errText}`);
          }
        } catch (e: any) {
          failCount++;
          errors.push(`${memberId}: ${e?.message || 'Error'}`);
        }

        await new Promise((r) => setTimeout(r, DELAY_BETWEEN_CALLS_MS));
      }

      return new Response(JSON.stringify({
        success: true,
        mode,
        successCount,
        skipCount,
        failCount,
        errors: errors.slice(0, 10),
        message: `${mode === 'add' ? 'เพิ่ม' : 'ถอด'}ยศสำเร็จ ${successCount} คน (ข้ามคนเดิม ${skipCount} คน)${failCount > 0 ? ` ล้มเหลว ${failCount} คน` : ''}`,
      }), { status: 200, headers: { ...corsHeaders, 'Content-Type': 'application/json' } });
    }

    return new Response(JSON.stringify({ error: 'Invalid action' }),
      { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } });

  } catch (error: any) {
    console.error('Error in bulk-role-manage:', error);
    return new Response(JSON.stringify({ error: error?.message || 'Internal server error' }),
      { status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' } });
  }
});
