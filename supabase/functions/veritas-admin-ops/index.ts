import { serve } from 'https://deno.land/std@0.224.0/http/server.ts';
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.45.0';
import { authenticateRequest, getServiceClient, randomTokenHex, sha256Hex } from '../_shared/auth.ts';
import { handlePreflight, jsonResponse } from '../_shared/cors.ts';

const HANDOFF_TTL_MS = 60 * 1000; // 60 seconds, single-use
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const HEX_64_RE = /^[0-9a-f]{64}$/i;

function isSuperAdminProfile(profile: { role?: string; active?: boolean; permissions?: Record<string, boolean> | null } | null | undefined): boolean {
  return Boolean(
    profile &&
      profile.active === true &&
      profile.role === 'admin' &&
      profile.permissions?.['platform.super_admin'] === true
  );
}

function resolveRedirectPathForRole(role: string): '/admin' | '/account' {
  return role === 'admin' || role === 'head' ? '/admin' : '/account';
}

function isAuthUserBannedOrDeleted(authUser: { banned_until?: string | null; deleted_at?: string | null } | null | undefined): boolean {
  if (!authUser) return true;
  if (authUser.deleted_at) return true;
  if (authUser.banned_until) {
    const until = Date.parse(authUser.banned_until);
    if (Number.isFinite(until) && until > Date.now()) return true;
  }
  return false;
}

serve(async (req: Request) => {
  const allowedOrigins = Deno.env.get('ALLOWED_ORIGINS');
  if (req.method === 'OPTIONS') {
    return handlePreflight(req, allowedOrigins);
  }
  if (req.method !== 'POST') {
    return jsonResponse(req, { error: 'Method not allowed.' }, 405, allowedOrigins);
  }

  let body: any = {};
  try {
    body = await req.json();
  } catch {
    return jsonResponse(req, { error: 'Invalid JSON request body.' }, 400, allowedOrigins);
  }

  const action = String(body.action || '').trim();

  // Single-use handoff exchange: authenticated exclusively by the 256-bit opaque handoff code
  // (stored as SHA-256 hash in impersonation_handoffs) so the new tab never touches the initiator's session.
  if (action === 'consume_impersonation_handoff') {
    const rawCode = String(body.handoff_code || '').trim();
    if (!HEX_64_RE.test(rawCode)) {
      return jsonResponse(req, { error: 'Invalid or malformed impersonation handoff.' }, 400, allowedOrigins);
    }

    const serviceClient = getServiceClient();
    const codeHash = await sha256Hex(rawCode);
    const nowIso = new Date().toISOString();

    // Atomically consume the single-use handoff row (prevents race/replay).
    const { data: handoff, error: claimErr } = await serviceClient
      .from('impersonation_handoffs')
      .update({ consumed_at: nowIso })
      .eq('code_hash', codeHash)
      .is('consumed_at', null)
      .gt('expires_at', nowIso)
      .select('id, initiator_user_id, initiator_email, target_user_id, target_email, target_role, redirect_path')
      .maybeSingle();

    if (claimErr || !handoff) {
      return jsonResponse(
        req,
        { error: 'This Sign in as link has expired or has already been used.' },
        410,
        allowedOrigins
      );
    }

    // Re-verify initiator is still an active Platform Super Admin.
    const { data: initiatorProfile } = await serviceClient
      .from('profiles')
      .select('id, role, active, permissions')
      .eq('id', handoff.initiator_user_id)
      .maybeSingle();
    if (!isSuperAdminProfile(initiatorProfile)) {
      return jsonResponse(req, { error: 'Initiating Super Admin account is no longer authorized.' }, 403, allowedOrigins);
    }
    const { data: initiatorAuthData, error: initiatorAuthErr } =
      await serviceClient.auth.admin.getUserById(handoff.initiator_user_id);
    if (initiatorAuthErr || isAuthUserBannedOrDeleted(initiatorAuthData?.user)) {
      return jsonResponse(req, { error: 'Initiating Super Admin account is disabled, suspended, or deleted.' }, 403, allowedOrigins);
    }

    // Re-verify target account is still active and not banned or deleted.
    const { data: targetProfile } = await serviceClient
      .from('profiles')
      .select('id, email, full_name, department, position, role, active')
      .eq('id', handoff.target_user_id)
      .maybeSingle();
    if (!targetProfile || targetProfile.active !== true) {
      return jsonResponse(req, { error: 'Target account is inactive or no longer exists.' }, 403, allowedOrigins);
    }

    const { data: targetAuthData, error: targetAuthErr } =
      await serviceClient.auth.admin.getUserById(targetProfile.id);
    if (targetAuthErr || isAuthUserBannedOrDeleted(targetAuthData?.user)) {
      return jsonResponse(req, { error: 'Target account is disabled, suspended, or deleted.' }, 403, allowedOrigins);
    }

    const targetEmail = String(targetAuthData.user.email || targetProfile.email || '').trim().toLowerCase();
    if (!targetEmail) {
      return jsonResponse(req, { error: 'Target account does not have a valid email address.' }, 400, allowedOrigins);
    }

    // Mint a genuine one-time Supabase Auth link token server-side (never sends email, never alters password).
    const { data: linkData, error: linkErr } = await serviceClient.auth.admin.generateLink({
      type: 'magiclink',
      email: targetEmail
    });
    const tokenHash = linkData?.properties?.hashed_token;
    if (linkErr || !tokenHash) {
      return jsonResponse(
        req,
        { error: linkErr?.message || 'Could not generate authenticated session for target account.' },
        500,
        allowedOrigins
      );
    }

    // Exchange the one-time token_hash server-side using a non-persistent anon client
    // to produce a genuine access_token + refresh_token strictly for the target user.
    const supabaseUrl = Deno.env.get('SUPABASE_URL') || '';
    const supabaseAnonKey = Deno.env.get('SUPABASE_ANON_KEY') || '';
    if (!supabaseUrl || !supabaseAnonKey) {
      return jsonResponse(req, { error: 'Missing Supabase runtime configuration.' }, 500, allowedOrigins);
    }

    const exchangeClient = createClient(supabaseUrl, supabaseAnonKey, {
      auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false }
    });
    const { data: otpData, error: otpErr } = await exchangeClient.auth.verifyOtp({
      token_hash: tokenHash,
      type: 'magiclink'
    });

    if (otpErr || !otpData?.session?.access_token || !otpData?.session?.refresh_token || otpData.user?.id !== targetProfile.id) {
      return jsonResponse(
        req,
        { error: otpErr?.message || 'Could not establish target user session.' },
        500,
        allowedOrigins
      );
    }

    const redirectPath = resolveRedirectPathForRole(targetProfile.role);

    // Record start ONLY in the private Super-Admin-only impersonation_sessions table
    // so ordinary users and regular admins never see Super Admin identity metadata.
    const { data: impSession, error: impSessionErr } = await serviceClient
      .from('impersonation_sessions')
      .insert({
        handoff_id: handoff.id,
        initiator_user_id: handoff.initiator_user_id,
        initiator_email: handoff.initiator_email,
        target_user_id: targetProfile.id,
        target_email: targetEmail,
        target_full_name: targetProfile.full_name || targetEmail,
        target_role: targetProfile.role,
        target_department: targetProfile.department || '',
        redirect_path: redirectPath,
        status: 'active',
        started_at: new Date().toISOString()
      })
      .select('id')
      .maybeSingle();

    if (impSessionErr || !impSession?.id) {
      return jsonResponse(req, { error: 'Could not record the start of the impersonation session.' }, 500, allowedOrigins);
    }

    return jsonResponse(
      req,
      {
        ok: true,
        impersonation_session_id: impSession.id,
        redirect_path: redirectPath,
        session: {
          access_token: otpData.session.access_token,
          refresh_token: otpData.session.refresh_token
        },
        target: {
          id: targetProfile.id,
          email: targetEmail,
          full_name: targetProfile.full_name || targetEmail,
          role: targetProfile.role,
          department: targetProfile.department || '',
          position: targetProfile.position || ''
        }
      },
      200,
      allowedOrigins
    );
  }

  // All other actions require an authenticated, active session.
  const auth = await authenticateRequest(req);
  if (!auth.ctx) {
    return jsonResponse(req, { error: auth.error }, auth.status || 401, allowedOrigins);
  }
  const { ctx } = auth;

  // Ending an impersonation session may be called by the target session itself on sign-out/close,
  // or by the initiating Super Admin.
  if (action === 'end_impersonation_session') {
    const sessionRecordId = String(body.session_record_id || '').trim();
    if (!UUID_RE.test(sessionRecordId)) {
      return jsonResponse(req, { error: 'Valid session_record_id is required.' }, 400, allowedOrigins);
    }

    const endReason = ['manual_sign_out', 'tab_closed', 'super_admin_revoked'].includes(String(body.end_reason || ''))
      ? String(body.end_reason)
      : 'manual_sign_out';

    const { data: existing } = await ctx.serviceClient
      .from('impersonation_sessions')
      .select('id, initiator_user_id, target_user_id, status')
      .eq('id', sessionRecordId)
      .maybeSingle();

    if (!existing) {
      return jsonResponse(req, { ok: true }, 200, allowedOrigins);
    }

    const allowedToEnd =
      existing.target_user_id === ctx.userId ||
      (isSuperAdminProfile(ctx.profile) && existing.initiator_user_id === ctx.userId);
    if (!allowedToEnd) {
      return jsonResponse(req, { error: 'Not authorized to end this session record.' }, 403, allowedOrigins);
    }

    if (existing.status === 'active') {
      const { error: endErr } = await ctx.serviceClient
        .from('impersonation_sessions')
        .update({
          status: 'ended',
          ended_at: new Date().toISOString(),
          end_reason: endReason
        })
        .eq('id', existing.id)
        .eq('status', 'active');
      if (endErr) {
        return jsonResponse(req, { error: 'Could not record the end of the impersonation session.' }, 500, allowedOrigins);
      }
    }

    return jsonResponse(req, { ok: true }, 200, allowedOrigins);
  }

  if (ctx.profile.role !== 'admin') {
    return jsonResponse(req, { error: 'Executive Board administrator access required.' }, 403, allowedOrigins);
  }

  if (action === 'create_impersonation_handoff') {
    if (!isSuperAdminProfile(ctx.profile)) {
      return jsonResponse(
        req,
        { error: 'Platform Super Admin access is required to use Sign in as.' },
        403,
        allowedOrigins
      );
    }

    const targetId = String(body.target_user_id || '').trim();
    if (!UUID_RE.test(targetId)) {
      return jsonResponse(req, { error: 'A valid target_user_id is required.' }, 400, allowedOrigins);
    }
    if (targetId === ctx.userId) {
      return jsonResponse(req, { error: 'You are already signed in as this account.' }, 400, allowedOrigins);
    }

    const { data: targetProfile, error: targetProfErr } = await ctx.serviceClient
      .from('profiles')
      .select('id, email, full_name, department, position, role, active')
      .eq('id', targetId)
      .maybeSingle();

    if (targetProfErr || !targetProfile) {
      return jsonResponse(req, { error: 'Target account profile was not found.' }, 404, allowedOrigins);
    }
    if (targetProfile.active !== true) {
      return jsonResponse(req, { error: 'Disabled or suspended accounts cannot be impersonated.' }, 403, allowedOrigins);
    }
    if (!['member', 'head', 'admin'].includes(String(targetProfile.role || ''))) {
      return jsonResponse(req, { error: 'Target account role is not eligible for impersonation.' }, 403, allowedOrigins);
    }

    const { data: targetAuthData, error: targetAuthErr } =
      await ctx.serviceClient.auth.admin.getUserById(targetId);
    if (targetAuthErr || isAuthUserBannedOrDeleted(targetAuthData?.user)) {
      return jsonResponse(req, { error: 'Target account is disabled, suspended, or deleted.' }, 403, allowedOrigins);
    }

    const targetEmail = String(targetAuthData.user.email || targetProfile.email || '').trim().toLowerCase();
    if (!targetEmail) {
      return jsonResponse(req, { error: 'Target account has no valid email address.' }, 400, allowedOrigins);
    }

    const handoffCode = randomTokenHex(32); // 64 hex chars (256-bit entropy)
    const codeHash = await sha256Hex(handoffCode);
    const expiresAt = new Date(Date.now() + HANDOFF_TTL_MS).toISOString();
    const redirectPath = resolveRedirectPathForRole(targetProfile.role);

    const { error: insertErr } = await ctx.serviceClient
      .from('impersonation_handoffs')
      .insert({
        code_hash: codeHash,
        initiator_user_id: ctx.userId,
        initiator_email: ctx.email,
        target_user_id: targetProfile.id,
        target_email: targetEmail,
        target_role: targetProfile.role,
        redirect_path: redirectPath,
        expires_at: expiresAt
      });

    if (insertErr) {
      return jsonResponse(
        req,
        { error: insertErr.message || 'Could not create single-use impersonation handoff.' },
        500,
        allowedOrigins
      );
    }

    return jsonResponse(
      req,
      {
        ok: true,
        handoff_code: handoffCode,
        expires_at: expiresAt,
        redirect_path: redirectPath,
        target: {
          id: targetProfile.id,
          email: targetEmail,
          full_name: targetProfile.full_name || targetEmail,
          role: targetProfile.role,
          department: targetProfile.department || '',
          position: targetProfile.position || ''
        }
      },
      200,
      allowedOrigins
    );
  }

  if (action === 'list_impersonation_sessions') {
    if (!isSuperAdminProfile(ctx.profile)) {
      return jsonResponse(
        req,
        { error: 'Platform Super Admin access is required to view impersonation logs.' },
        403,
        allowedOrigins
      );
    }

    const { data, error } = await ctx.serviceClient
      .from('impersonation_sessions')
      .select('id, initiator_email, target_user_id, target_email, target_full_name, target_role, target_department, redirect_path, status, started_at, ended_at, end_reason')
      .order('started_at', { ascending: false })
      .limit(50);

    if (error) {
      return jsonResponse(req, { error: error.message }, 400, allowedOrigins);
    }
    return jsonResponse(req, { ok: true, sessions: data || [] }, 200, allowedOrigins);
  }

  if (action === 'update_account') {
    if (!isSuperAdminProfile(ctx.profile)) {
      return jsonResponse(req, { error: 'Platform Super Admin access required to modify account roles or permissions.' }, 403, allowedOrigins);
    }

    const targetId = String(body.target_user_id || '').trim();
    if (!targetId) {
      return jsonResponse(req, { error: 'target_user_id is required.' }, 400, allowedOrigins);
    }
    if (targetId === ctx.userId && body.active === false) {
      return jsonResponse(req, { error: 'You cannot suspend your own active administrator account.' }, 400, allowedOrigins);
    }
    if (
      targetId === ctx.userId &&
      body.permissions &&
      typeof body.permissions === 'object' &&
      body.permissions['platform.super_admin'] === false
    ) {
      return jsonResponse(req, { error: 'You cannot remove your own Platform Super Admin permission.' }, 400, allowedOrigins);
    }

    const patch: Record<string, unknown> = {};
    if (['member', 'head', 'admin'].includes(body.role)) patch.role = body.role;
    if (typeof body.active === 'boolean') patch.active = body.active;
    if (typeof body.department === 'string') patch.department = body.department.trim();
    if (typeof body.position === 'string') patch.position = body.position.trim();
    if (typeof body.section === 'string') patch.section = body.section.trim();
    if (['member', 'co_head', 'head', 'executive'].includes(body.eb_rank)) patch.eb_rank = body.eb_rank;
    if (body.permissions && typeof body.permissions === 'object') patch.permissions = body.permissions;
    if (typeof body.suspended_reason === 'string') patch.suspended_reason = body.suspended_reason.trim();

    const { data: updated, error: updErr } = await ctx.serviceClient
      .from('profiles')
      .update(patch)
      .eq('id', targetId)
      .select('id, email, full_name, department, position, role, eb_rank, section, permissions, active, suspended_reason')
      .single();

    if (updErr) {
      return jsonResponse(req, { error: updErr.message }, 400, allowedOrigins);
    }

    // Enforce Supabase Auth session suspension/reactivation cleanly without altering the user's password!
    if (typeof body.active === 'boolean') {
      await ctx.serviceClient.auth.admin.updateUserById(targetId, {
        ban_duration: body.active ? 'none' : '876000h'
      });
    }

    await ctx.serviceClient.from('audit_log').insert({
      user_id: ctx.userId,
      user_email: ctx.email,
      action: 'admin_account_updated',
      details: { target_user_id: targetId, target_email: updated.email, patch }
    });

    if (typeof body.active === 'boolean' && body.active === false) {
      await ctx.serviceClient.from('security_events').insert({
        actor_user_id: ctx.userId,
        actor_email: ctx.email,
        event_type: 'account_suspended',
        severity: 'warning',
        summary: `Suspended account ${updated.email}${patch.suspended_reason ? `: ${patch.suspended_reason}` : ''}`,
        metadata: { target_user_id: targetId }
      });
    }

    return jsonResponse(req, { ok: true, profile: updated }, 200, allowedOrigins);
  }

  if (action === 'send_password_recovery') {
    const email = String(body.email || '').trim().toLowerCase();
    const redirectTo = String(body.redirect_to || '').trim() || undefined;
    if (!email) {
      return jsonResponse(req, { error: 'Target user email is required.' }, 400, allowedOrigins);
    }

    // Trigger standard Supabase recovery email without exposing or setting any password
    const { error } = await ctx.serviceClient.auth.resetPasswordForEmail(email, {
      redirectTo
    });
    if (error) {
      return jsonResponse(req, { error: error.message }, 400, allowedOrigins);
    }

    await ctx.serviceClient.from('audit_log').insert({
      user_id: ctx.userId,
      user_email: ctx.email,
      action: 'admin_triggered_password_recovery',
      details: { target_email: email }
    });

    return jsonResponse(req, { ok: true, message: `Password recovery email requested for ${email}.` }, 200, allowedOrigins);
  }

  return jsonResponse(req, { error: `Unknown admin ops action "${action}".` }, 400, allowedOrigins);
});
