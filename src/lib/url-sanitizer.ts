/**
 * Validates that a URL uses an allowed HTTP(S) protocol to prevent
 * `javascript:`, `data:`, `vbscript:`, and other dangerous URI schemes.
 *
 * Returns a normalized href string when valid, or `null` otherwise.
 */
export function sanitizeHttpUrl(raw: string | null | undefined): string | null {
  if (!raw || typeof raw !== 'string') return null;
  const trimmed = raw.trim();
  if (!trimmed) return null;

  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
      return parsed.toString();
    }
    return null;
  } catch {
    return null;
  }
}

/**
 * Validates that a Discord invite URL uses `https:` and points to a legitimate
 * Discord invite host (`discord.gg`, `discord.com/invite`, `discordapp.com/invite`).
 */
export function sanitizeDiscordInviteUrl(raw: string | null | undefined): string | null {
  const safe = sanitizeHttpUrl(raw);
  if (!safe) return null;

  try {
    const parsed = new URL(safe);
    if (parsed.protocol !== 'https:') return null;
    const host = parsed.hostname.toLowerCase();
    if (host === 'discord.gg' || host === 'www.discord.gg') {
      return parsed.pathname.length > 1 ? parsed.toString() : null;
    }
    if (
      (host === 'discord.com' ||
        host === 'www.discord.com' ||
        host === 'discordapp.com' ||
        host === 'www.discordapp.com') &&
      parsed.pathname.startsWith('/invite/') &&
      parsed.pathname.length > '/invite/'.length
    ) {
      return parsed.toString();
    }
    return null;
  } catch {
    return null;
  }
}
