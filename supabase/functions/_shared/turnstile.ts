const turnstileVerifyEndpoint = 'https://challenges.cloudflare.com/turnstile/v0/siteverify';

export interface TurnstileVerificationResult {
  success: boolean;
  error?: string;
}

export async function verifyTurnstile(token: string | undefined | null): Promise<TurnstileVerificationResult> {
  const allowDevBypass = Deno.env.get('ALLOW_TURNSTILE_DEV_BYPASS') === 'true';

  // Only allow bypass tokens when explicitly enabled for local/dev environments
  if (allowDevBypass && token === 'TURNSTILE_BYPASS_DEV') {
    console.log('[Turnstile] Dev bypass token allowed via ALLOW_TURNSTILE_DEV_BYPASS');
    return { success: true };
  }

  const secretKey = Deno.env.get('TURNSTILE_SECRET_KEY');

  // Fail closed when secret key is missing unless explicit dev bypass is enabled
  if (!secretKey) {
    if (allowDevBypass) {
      console.warn('[Turnstile] TURNSTILE_SECRET_KEY not configured, allowing due to ALLOW_TURNSTILE_DEV_BYPASS');
      return { success: true };
    }
    console.error('[Turnstile] TURNSTILE_SECRET_KEY not configured');
    return { success: false, error: 'Turnstile not configured' };
  }

  if (!token || typeof token !== 'string' || !token.trim()) {
    return { success: false, error: 'Missing Turnstile token' };
  }

  try {
    const formData = new FormData();
    formData.append('secret', secretKey);
    formData.append('response', token.trim());

    const response = await fetch(turnstileVerifyEndpoint, {
      method: 'POST',
      body: formData,
    });

    if (!response.ok) {
      console.error('[Turnstile] Verification request failed:', response.status);
      return { success: false, error: 'Turnstile verification unavailable' };
    }

    const data = await response.json();
    if (!data.success) {
      console.warn('[Turnstile] Rejected:', data['error-codes']);
      return { success: false, error: 'Turnstile rejected' };
    }

    return { success: true };
  } catch (error) {
    console.error('[Turnstile] Verification error:', error);
    return { success: false, error: 'Turnstile verification error' };
  }
}
