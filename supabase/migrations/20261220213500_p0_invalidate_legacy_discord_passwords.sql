-- ============================================================================
-- P0 Security Hardening Migration (Part 2):
-- [CRIT-01] Invalidate legacy deterministic Discord passwords in auth.users
--
-- IMPORTANT DEPLOYMENT ORDER:
--   1. Deploy the updated `discord-auth` Edge Function FIRST (which now uses
--      admin.generateLink + verifyOtp instead of deterministic passwords).
--   2. Run THIS migration to replace every legacy deterministic password
--      (`discord_auth_<id>_bear`) with a random cryptographic hash so direct
--      email/password sign-in can NEVER be used to take over any account.
-- ============================================================================

UPDATE auth.users
SET
  encrypted_password = extensions.crypt(
    gen_random_uuid()::text || gen_random_uuid()::text,
    extensions.gen_salt('bf')
  ),
  updated_at = now()
WHERE email LIKE 'discord_%@bear-cafe.internal';
