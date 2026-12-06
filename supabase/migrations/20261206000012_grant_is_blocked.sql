-- Fix: reading profile photos failed with "permission denied for function is_blocked", which left
-- onboarding blank. Migration 0009's photo policies call private.is_blocked, but signed-in users were
-- never allowed to execute it (the other helpers used by policies were granted the same way).
-- Schema `private` isn't exposed through the API, so this only lets policies use it.
grant execute on function private.is_blocked(uuid, uuid) to authenticated;
