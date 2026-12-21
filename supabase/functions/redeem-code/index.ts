import { serve } from 'https://deno.land/std@0.168.0/http/server.ts'
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.7.1'
import { checkRateLimit, getClientIp } from '../_shared/rate-limit.ts'

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Content-Type': 'application/json',
}

function json(body: Record<string, unknown>, status = 200, extraHeaders?: Record<string, string>) {
  return new Response(JSON.stringify(body), { status, headers: { ...corsHeaders, ...extraHeaders } })
}

serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders })
  }

  try {
    const authHeader = req.headers.get('Authorization') ?? ''
    const token = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : ''
    if (!token) {
      return json({ ok: false, error: 'unauthorized' }, 401)
    }

    const sb = createClient(
      Deno.env.get('SUPABASE_URL') ?? '',
      Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? '',
    )

    const { data: { user }, error: authError } = await sb.auth.getUser(token)
    if (authError || !user) {
      return json({ ok: false, error: 'unauthorized' }, 401)
    }

    const clientIp = getClientIp(req)
    const rateCheck = checkRateLimit(`redeem-code:${user.id}:${clientIp}`, 10, 60_000)
    if (!rateCheck.allowed) {
      return json(
        { ok: false, error: 'rate_limited', retryAfterSeconds: rateCheck.retryAfterSeconds },
        429,
        { 'Retry-After': String(rateCheck.retryAfterSeconds ?? 60) },
      )
    }

    const { data: profile, error: profileError } = await sb
      .from('profiles')
      .select('discord_id')
      .eq('id', user.id)
      .maybeSingle()

    const userId = profile?.discord_id ?? null
    if (profileError || !userId) {
      return json({ ok: false, error: 'profile_not_found' }, 403)
    }

    const body = await req.json().catch(() => ({}))
    const code = typeof body?.code === 'string' ? body.code : ''
    const trimmedCode = code.trim().toUpperCase()
    if (!trimmedCode || trimmedCode.length > 64) {
      return json({ ok: false, error: 'missing_code' }, 400)
    }

    // Atomically lock redeem_codes, enforce max_uses, and insert redeem_logs first
    // (prevents TOCTOU race condition / double redemption)
    const { data: claimResult, error: claimErr } = await sb.rpc('claim_redeem_code_slot', {
      _discord_id: userId,
      _code: trimmedCode,
    })

    if (claimErr) {
      return json({ ok: false, error: claimErr.message }, 500)
    }

    if (!claimResult?.ok) {
      return json({ ok: false, error: claimResult?.error ?? 'invalid_code' })
    }

    const codeData = claimResult as {
      code: string
      reward_type: string
      points?: number | null
      gacha_coins?: number | null
      role_id?: string | null
    }

    // Get current user points & gacha_coins
    const { data: userRow } = await sb
      .from('user_points')
      .select('points, max_cap, gacha_coins')
      .eq('discord_id', userId)
      .maybeSingle()

    let currentPoints = userRow?.points ?? 0
    const currentCap = Math.max(userRow?.max_cap ?? 750, 750)
    let currentGachaCoins = Number(userRow?.gacha_coins ?? 0)

    const granted: { pointsAdded?: number; gachaCoinsAdded?: number; roleGranted?: string } = {}
    let shouldUpsertUserPoints = false

    // Add points
    const pointsToAdd = Number(codeData.points ?? 0)
    if ((codeData.reward_type === 'points' || codeData.reward_type === 'both') && pointsToAdd > 0) {
      granted.pointsAdded = pointsToAdd
      currentPoints = Math.min(currentPoints + pointsToAdd, currentCap)
      shouldUpsertUserPoints = true
    }

    // Add gacha coins (uncapped, consistent with coinGachaService / starCoin)
    const coinsToAdd = Number(codeData.gacha_coins ?? 0)
    if ((codeData.reward_type === 'gacha_coins' || codeData.reward_type === 'both') && coinsToAdd > 0) {
      granted.gachaCoinsAdded = coinsToAdd
      currentGachaCoins = currentGachaCoins + coinsToAdd
      shouldUpsertUserPoints = true
    }

    if (shouldUpsertUserPoints) {
      await sb.from('user_points').upsert({
        discord_id: userId,
        points: currentPoints,
        max_cap: currentCap,
        gacha_coins: currentGachaCoins,
        updated_at: new Date().toISOString(),
      }, { onConflict: 'discord_id' })
    }

    // Role grant
    if ((codeData.reward_type === 'role' || codeData.reward_type === 'both') && codeData.role_id) {
      granted.roleGranted = codeData.role_id
    }

    // Persist reward_details onto the atomically created redeem_logs row
    await sb
      .from('redeem_logs')
      .update({ reward_details: granted })
      .eq('discord_id', userId)
      .eq('code', codeData.code)

    return json({
      ok: true,
      userId,
      code: codeData.code,
      granted,
      pointsNow: currentPoints,
      gachaCoinsNow: currentGachaCoins,
    })
  } catch (err: any) {
    return json({ ok: false, error: err.message }, 500)
  }
})
