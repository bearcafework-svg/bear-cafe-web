import { serve } from "https://deno.land/std@0.190.0/http/server.ts";
import { createClient, SupabaseClient } from "https://esm.sh/@supabase/supabase-js@2";
import { requireStaffOrServiceAuth } from "../_shared/staff-auth.ts";

const corsHeaders: Record<string, string> = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

const SLOT_MS = 30_000;
const GRACE_MS = 5_000;
const MAX_VIOLATIONS = 3; // > 3 (4th violation) triggers auto-submit

function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
}

function createAdminClient(): SupabaseClient {
  const url = (Deno.env.get("SUPABASE_URL") ?? "").trim();
  const key = (Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "").trim();
  return createClient(url, key, {
    auth: { autoRefreshToken: false, persistSession: false },
  });
}

function generateSecretHex(bytes = 32): string {
  const arr = new Uint8Array(bytes);
  crypto.getRandomValues(arr);
  return Array.from(arr, (b) => b.toString(16).padStart(2, "0")).join("");
}

async function computeRaw6DigitCode(secret: string, slot: number): Promise<number> {
  const enc = new TextEncoder();
  const key = await crypto.subtle.importKey(
    "raw",
    enc.encode(secret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"],
  );
  const sig = await crypto.subtle.sign("HMAC", key, enc.encode(String(slot)));
  const view = new DataView(sig);
  const num = view.getUint32(0, false);
  return num % 1_000_000;
}

interface ActiveSessionRow {
  id: string;
  exam_set_id: string;
  session_label: string | null;
  code_secret: string;
  status: string;
  started_by: string | null;
  started_by_name: string | null;
  started_at: string;
}

/**
 * Computes collision-free 6-digit codes for all active sessions in a given 30s slot.
 * Active sessions MUST be ordered deterministically (started_at ASC, id ASC).
 */
async function computeSlotCodesMap(
  activeSessions: ActiveSessionRow[],
  slot: number,
): Promise<Map<string, string>> {
  const used = new Set<number>();
  const map = new Map<string, string>();

  for (const s of activeSessions) {
    let codeNum = await computeRaw6DigitCode(s.code_secret, slot);
    while (used.has(codeNum)) {
      codeNum = (codeNum + 1) % 1_000_000;
    }
    used.add(codeNum);
    map.set(s.id, String(codeNum).padStart(6, "0"));
  }
  return map;
}

function shuffleArray<T>(input: T[]): T[] {
  const arr = [...input];
  for (let i = arr.length - 1; i > 0; i--) {
    const rand = new Uint32Array(1);
    crypto.getRandomValues(rand);
    const j = rand[0] % (i + 1);
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

async function logAudit(
  sb: SupabaseClient,
  actorUserId: string | null,
  actorName: string,
  action: string,
  targetType: string,
  targetId: string | null,
  targetLabel: string | null,
  details: Record<string, unknown> = {},
) {
  await sb.from("exam_audit_logs").insert({
    actor_user_id: actorUserId,
    actor_name: actorName,
    action,
    target_type: targetType,
    target_id: targetId,
    target_label: targetLabel,
    details,
  });
}

function sanitizeChoiceArray(raw: unknown): string[] | null {
  if (!Array.isArray(raw) || raw.length !== 4) return null;
  const cleaned = raw.map((c) => (typeof c === "string" ? c.trim() : ""));
  if (cleaned.some((c) => !c)) return null;
  return cleaned;
}

function sanitizeImageUrl(raw: unknown): string | null {
  if (raw === null || raw === undefined || raw === "") return null;
  if (typeof raw !== "string") return null;
  const trimmed = raw.trim();
  if (!/^https?:\/\//i.test(trimmed)) return null;
  return trimmed;
}

async function finalizeAttempt(
  sb: SupabaseClient,
  attempt: Record<string, any>,
  finalStatus: "submitted" | "auto_submitted_timeout" | "auto_submitted_violation",
  overrideAnswers?: Record<string, number>,
) {
  const answers: Record<string, number> =
    overrideAnswers && typeof overrideAnswers === "object"
      ? overrideAnswers
      : (attempt.answers && typeof attempt.answers === "object" ? attempt.answers : {});

  const [{ data: questions }, { data: examSet }] = await Promise.all([
    sb
      .from("exam_questions")
      .select("id, correct_index")
      .eq("exam_set_id", attempt.exam_set_id),
    sb
      .from("exam_sets")
      .select("pass_percentage")
      .eq("id", attempt.exam_set_id)
      .maybeSingle(),
  ]);

  const correctById = new Map<string, number>();
  for (const q of questions ?? []) {
    correctById.set(q.id, Number(q.correct_index));
  }

  const questionOrder: string[] = Array.isArray(attempt.question_order)
    ? attempt.question_order
    : Array.from(correctById.keys());
  const choiceOrders: Record<string, number[]> =
    attempt.choice_orders && typeof attempt.choice_orders === "object"
      ? attempt.choice_orders
      : {};

  let score = 0;
  for (const qid of questionOrder) {
    const selectedDisplayIdx = answers[qid];
    if (typeof selectedDisplayIdx !== "number" || selectedDisplayIdx < 0 || selectedDisplayIdx > 3) {
      continue;
    }
    const order = Array.isArray(choiceOrders[qid]) && choiceOrders[qid].length === 4
      ? choiceOrders[qid]
      : [0, 1, 2, 3];
    const originalChoiceIdx = order[selectedDisplayIdx];
    if (originalChoiceIdx === correctById.get(qid)) {
      score += 1;
    }
  }

  const totalQuestions = questionOrder.length;
  const percentage = totalQuestions > 0
    ? Math.round((score / totalQuestions) * 10000) / 100
    : 0;
  const passThreshold = typeof examSet?.pass_percentage === "number" ? examSet.pass_percentage : 70;
  const passed = percentage >= passThreshold;
  const nowIso = new Date().toISOString();

  await sb
    .from("exam_attempts")
    .update({
      status: finalStatus,
      answers,
      total_questions: totalQuestions,
      score,
      percentage,
      passed,
      submitted_at: nowIso,
      last_active_at: nowIso,
    })
    .eq("id", attempt.id)
    .eq("status", "in_progress");

  return { submitted_at: nowIso, status: finalStatus };
}

async function buildMemberAttemptPayload(
  sb: SupabaseClient,
  attempt: Record<string, any>,
) {
  const [{ data: examSet }, { data: questions }] = await Promise.all([
    sb
      .from("exam_sets")
      .select("id, title, description, time_limit_minutes")
      .eq("id", attempt.exam_set_id)
      .maybeSingle(),
    sb
      .from("exam_questions")
      .select("id, question_text, image_url, choices")
      .eq("exam_set_id", attempt.exam_set_id),
  ]);

  const qById = new Map<string, any>();
  for (const q of questions ?? []) {
    qById.set(q.id, q);
  }

  const questionOrder: string[] = Array.isArray(attempt.question_order)
    ? attempt.question_order
    : [];
  const choiceOrders: Record<string, number[]> =
    attempt.choice_orders && typeof attempt.choice_orders === "object"
      ? attempt.choice_orders
      : {};

  // Strictly omit correct_index from member payload!
  const sanitizedQuestions = questionOrder
    .map((qid) => {
      const q = qById.get(qid);
      if (!q) return null;
      const rawChoices: string[] = Array.isArray(q.choices) ? q.choices : [];
      const order = Array.isArray(choiceOrders[qid]) && choiceOrders[qid].length === 4
        ? choiceOrders[qid]
        : [0, 1, 2, 3];
      const orderedChoices = order.map((origIdx) => rawChoices[origIdx] ?? "");
      return {
        id: q.id,
        question_text: q.question_text,
        image_url: q.image_url ?? null,
        choices: orderedChoices,
      };
    })
    .filter(Boolean);

  return {
    attempt_id: attempt.id,
    exam_title: examSet?.title ?? "แบบทดสอบ",
    exam_description: examSet?.description ?? "",
    time_limit_minutes: examSet?.time_limit_minutes ?? null,
    started_at: attempt.started_at,
    expires_at: attempt.expires_at ?? null,
    current_question_index: attempt.current_question_index ?? 0,
    answers: attempt.answers ?? {},
    violation_count: attempt.violation_count ?? 0,
    max_violations: MAX_VIOLATIONS,
    server_now: new Date().toISOString(),
    questions: sanitizedQuestions,
  };
}

serve(async (req: Request) => {
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders });
  }
  if (req.method !== "POST") {
    return json({ error: "Method not allowed" }, 405);
  }

  let body: Record<string, any>;
  try {
    body = await req.json();
  } catch {
    return json({ error: "Invalid JSON body" }, 400);
  }

  const action = String(body?.action ?? "").trim();
  if (!action) {
    return json({ error: "Missing action" }, 400);
  }

  const sb = createAdminClient();
  const isAdminAction = action.startsWith("admin_");
  const isMemberAction = action.startsWith("member_");

  if (!isAdminAction && !isMemberAction) {
    return json({ error: "Unknown action" }, 400);
  }

  // =========================================================================
  // ADMIN ACTIONS (Owner / Admin / Moderator / Custom Permission: 'exams')
  // =========================================================================
  if (isAdminAction) {
    const auth = await requireStaffOrServiceAuth(req, corsHeaders, {
      allowedPages: ["exams"],
      allowServiceRole: true,
    });
    if (!auth.ok) return auth.response;

    const actorId = auth.profileId || auth.userId;
    const actorName = auth.operatorName;

    // 1. List exam sets with question counts & active session indicator
    if (action === "admin_list_sets") {
      const [{ data: sets, error }, { data: qRows }, { data: activeSessions }] = await Promise.all([
        sb
          .from("exam_sets")
          .select("*")
          .eq("is_archived", false)
          .order("created_at", { ascending: false }),
        sb.from("exam_questions").select("exam_set_id"),
        sb.from("exam_sessions").select("id, exam_set_id").eq("status", "active"),
      ]);
      if (error) return json({ error: error.message }, 500);

      const qCount = new Map<string, number>();
      for (const r of qRows ?? []) {
        qCount.set(r.exam_set_id, (qCount.get(r.exam_set_id) ?? 0) + 1);
      }
      const activeSetIds = new Set((activeSessions ?? []).map((s) => s.exam_set_id));

      return json({
        sets: (sets ?? []).map((s) => ({
          ...s,
          question_count: qCount.get(s.id) ?? 0,
          has_active_session: activeSetIds.has(s.id),
        })),
      });
    }

    // 2. Create or update exam set
    if (action === "admin_save_set") {
      const id = typeof body.id === "string" && body.id ? body.id : null;
      const title = String(body.title ?? "").trim();
      const description = String(body.description ?? "").trim();
      const rawLimit = body.time_limit_minutes;
      const timeLimit =
        rawLimit === null || rawLimit === undefined || rawLimit === ""
          ? null
          : Math.max(1, Math.min(300, Math.floor(Number(rawLimit))));
      const passPercentage = Math.max(
        0,
        Math.min(100, Math.floor(Number(body.pass_percentage ?? 70))),
      );
      const shuffleQuestions = Boolean(body.shuffle_questions ?? true);
      const shuffleChoices = Boolean(body.shuffle_choices ?? true);

      if (!title) return json({ error: "กรุณาระบุชื่อชุดข้อสอบ" }, 400);

      if (id) {
        const { data: before } = await sb.from("exam_sets").select("*").eq("id", id).maybeSingle();
        const { data, error } = await sb
          .from("exam_sets")
          .update({
            title,
            description,
            time_limit_minutes: timeLimit,
            pass_percentage: passPercentage,
            shuffle_questions: shuffleQuestions,
            shuffle_choices: shuffleChoices,
            updated_by: actorId,
            updated_at: new Date().toISOString(),
          })
          .eq("id", id)
          .select("*")
          .single();
        if (error) return json({ error: error.message }, 500);

        await logAudit(sb, actorId, actorName, "update_set", "exam_set", data.id, data.title, {
          before: before ? { title: before.title, time_limit_minutes: before.time_limit_minutes, pass_percentage: before.pass_percentage } : null,
          after: { title: data.title, time_limit_minutes: data.time_limit_minutes, pass_percentage: data.pass_percentage },
        });
        return json({ set: data });
      } else {
        const { data, error } = await sb
          .from("exam_sets")
          .insert({
            title,
            description,
            time_limit_minutes: timeLimit,
            pass_percentage: passPercentage,
            shuffle_questions: shuffleQuestions,
            shuffle_choices: shuffleChoices,
            created_by: actorId,
            updated_by: actorId,
          })
          .select("*")
          .single();
        if (error) return json({ error: error.message }, 500);

        await logAudit(sb, actorId, actorName, "create_set", "exam_set", data.id, data.title, {
          time_limit_minutes: timeLimit,
          pass_percentage: passPercentage,
        });
        return json({ set: data });
      }
    }

    // 3. Delete (archive if has attempts, or hard delete if clean) exam set
    if (action === "admin_delete_set") {
      const id = String(body.id ?? "").trim();
      if (!id) return json({ error: "Missing set id" }, 400);

      const { data: existing } = await sb.from("exam_sets").select("id, title").eq("id", id).maybeSingle();
      if (!existing) return json({ error: "ไม่พบชุดข้อสอบ" }, 404);

      // Stop any active sessions for this set
      await sb
        .from("exam_sessions")
        .update({ status: "stopped", stopped_at: new Date().toISOString(), stopped_by: actorId })
        .eq("exam_set_id", id)
        .eq("status", "active");

      const { count: attemptCount } = await sb
        .from("exam_attempts")
        .select("id", { count: "exact", head: true })
        .eq("exam_set_id", id);

      if ((attemptCount ?? 0) > 0) {
        // Soft archive so historical exam results remain intact
        const { error } = await sb
          .from("exam_sets")
          .update({ is_archived: true, updated_by: actorId, updated_at: new Date().toISOString() })
          .eq("id", id);
        if (error) return json({ error: error.message }, 500);
      } else {
        const { error } = await sb.from("exam_sets").delete().eq("id", id);
        if (error) return json({ error: error.message }, 500);
      }

      await logAudit(sb, actorId, actorName, "delete_set", "exam_set", id, existing.title, {
        archived_due_to_history: (attemptCount ?? 0) > 0,
      });
      return json({ ok: true });
    }

    // 4. List questions in an exam set
    if (action === "admin_list_questions") {
      const examSetId = String(body.exam_set_id ?? "").trim();
      if (!examSetId) return json({ error: "Missing exam_set_id" }, 400);

      const { data, error } = await sb
        .from("exam_questions")
        .select("*")
        .eq("exam_set_id", examSetId)
        .order("sort_order", { ascending: true })
        .order("created_at", { ascending: true });
      if (error) return json({ error: error.message }, 500);
      return json({ questions: data ?? [] });
    }

    // 5. Create or update question
    if (action === "admin_save_question") {
      const id = typeof body.id === "string" && body.id ? body.id : null;
      const examSetId = String(body.exam_set_id ?? "").trim();
      const questionText = String(body.question_text ?? "").trim();
      const imageUrl = sanitizeImageUrl(body.image_url);
      const choices = sanitizeChoiceArray(body.choices);
      const correctIndex = Number(body.correct_index);

      if (!examSetId) return json({ error: "Missing exam_set_id" }, 400);
      if (!questionText) return json({ error: "กรุณากรอกข้อความคำถาม" }, 400);
      if (!choices) return json({ error: "ต้องมีตัวเลือกครบ 4 ข้อและไม่เป็นค่าว่าง" }, 400);
      if (!Number.isInteger(correctIndex) || correctIndex < 0 || correctIndex > 3) {
        return json({ error: "correct_index ต้องอยู่ระหว่าง 0-3" }, 400);
      }

      if (id) {
        const { data: before } = await sb.from("exam_questions").select("*").eq("id", id).maybeSingle();
        const { data, error } = await sb
          .from("exam_questions")
          .update({
            question_text: questionText,
            image_url: imageUrl,
            choices,
            correct_index: correctIndex,
            updated_at: new Date().toISOString(),
          })
          .eq("id", id)
          .select("*")
          .single();
        if (error) return json({ error: error.message }, 500);

        await logAudit(sb, actorId, actorName, "update_question", "exam_question", data.id, questionText.slice(0, 80), {
          exam_set_id: examSetId,
          before_question: before?.question_text?.slice(0, 80) ?? null,
          correct_index: correctIndex,
        });
        return json({ question: data });
      } else {
        const { count } = await sb
          .from("exam_questions")
          .select("id", { count: "exact", head: true })
          .eq("exam_set_id", examSetId);

        const { data, error } = await sb
          .from("exam_questions")
          .insert({
            exam_set_id: examSetId,
            sort_order: count ?? 0,
            question_text: questionText,
            image_url: imageUrl,
            choices,
            correct_index: correctIndex,
          })
          .select("*")
          .single();
        if (error) return json({ error: error.message }, 500);

        await logAudit(sb, actorId, actorName, "create_question", "exam_question", data.id, questionText.slice(0, 80), {
          exam_set_id: examSetId,
        });
        return json({ question: data });
      }
    }

    // 6. Delete question
    if (action === "admin_delete_question") {
      const id = String(body.id ?? "").trim();
      if (!id) return json({ error: "Missing question id" }, 400);

      const { data: existing } = await sb
        .from("exam_questions")
        .select("id, exam_set_id, question_text")
        .eq("id", id)
        .maybeSingle();
      if (!existing) return json({ error: "ไม่พบคำถาม" }, 404);

      const { error } = await sb.from("exam_questions").delete().eq("id", id);
      if (error) return json({ error: error.message }, 500);

      await logAudit(
        sb,
        actorId,
        actorName,
        "delete_question",
        "exam_question",
        id,
        existing.question_text.slice(0, 80),
        { exam_set_id: existing.exam_set_id },
      );
      return json({ ok: true });
    }

    // 7. Import JSON (new_set OR append_questions)
    if (action === "admin_import_json") {
      const mode = body.mode === "append_questions" ? "append_questions" : "new_set";
      const rawQuestions = Array.isArray(body.questions) ? body.questions : [];

      if (rawQuestions.length === 0) {
        return json({ error: "กรุณาระบุรายการคำถามอย่างน้อย 1 ข้อ" }, 400);
      }
      if (rawQuestions.length > 200) {
        return json({ error: "นำเข้าได้สูงสุด 200 ข้อต่อครั้ง" }, 400);
      }

      const validatedQuestions: Array<{
        question_text: string;
        image_url: string | null;
        choices: string[];
        correct_index: number;
      }> = [];

      for (let i = 0; i < rawQuestions.length; i++) {
        const q = rawQuestions[i];
        const qText = typeof q?.question_text === "string" ? q.question_text.trim() : "";
        const choices = sanitizeChoiceArray(q?.choices);
        const correctIdx = Number(q?.correct_index);
        if (!qText || !choices || !Number.isInteger(correctIdx) || correctIdx < 0 || correctIdx > 3) {
          return json({ error: `ข้อที่ ${i + 1} ข้อมูลไม่ครบหรือไม่ถูกต้อง (ต้องมีคำถาม, 4 ตัวเลือก, correct_index 0-3)` }, 400);
        }
        validatedQuestions.push({
          question_text: qText,
          image_url: sanitizeImageUrl(q?.image_url),
          choices,
          correct_index: correctIdx,
        });
      }

      if (mode === "new_set") {
        const title = String(body.title ?? "").trim();
        if (!title) return json({ error: "กรุณาระบุชื่อชุดข้อสอบ (title)" }, 400);
        const description = String(body.description ?? "").trim();
        const rawLimit = body.time_limit_minutes;
        const timeLimit =
          rawLimit === null || rawLimit === undefined || rawLimit === ""
            ? null
            : Math.max(1, Math.min(300, Math.floor(Number(rawLimit))));
        const passPercentage = Math.max(0, Math.min(100, Math.floor(Number(body.pass_percentage ?? 70))));
        const shuffleQuestions = Boolean(body.shuffle_questions ?? true);
        const shuffleChoices = Boolean(body.shuffle_choices ?? true);

        const { data: newSet, error: setErr } = await sb
          .from("exam_sets")
          .insert({
            title,
            description,
            time_limit_minutes: timeLimit,
            pass_percentage: passPercentage,
            shuffle_questions: shuffleQuestions,
            shuffle_choices: shuffleChoices,
            created_by: actorId,
            updated_by: actorId,
          })
          .select("*")
          .single();
        if (setErr) return json({ error: setErr.message }, 500);

        const rows = validatedQuestions.map((q, idx) => ({
          exam_set_id: newSet.id,
          sort_order: idx,
          question_text: q.question_text,
          image_url: q.image_url,
          choices: q.choices,
          correct_index: q.correct_index,
        }));

        const { error: qErr } = await sb.from("exam_questions").insert(rows);
        if (qErr) {
          await sb.from("exam_sets").delete().eq("id", newSet.id);
          return json({ error: qErr.message }, 500);
        }

        await logAudit(sb, actorId, actorName, "import_json_set", "exam_set", newSet.id, newSet.title, {
          imported_count: rows.length,
        });

        return json({ set: newSet, imported_count: rows.length });
      } else {
        const targetSetId = String(body.exam_set_id ?? "").trim();
        if (!targetSetId) return json({ error: "กรุณาเลือกชุดข้อสอบปลายทาง" }, 400);

        const { data: targetSet } = await sb
          .from("exam_sets")
          .select("id, title")
          .eq("id", targetSetId)
          .maybeSingle();
        if (!targetSet) return json({ error: "ไม่พบชุดข้อสอบปลายทาง" }, 404);

        const { count: existingCount } = await sb
          .from("exam_questions")
          .select("id", { count: "exact", head: true })
          .eq("exam_set_id", targetSetId);
        const baseOrder = existingCount ?? 0;

        const rows = validatedQuestions.map((q, idx) => ({
          exam_set_id: targetSetId,
          sort_order: baseOrder + idx,
          question_text: q.question_text,
          image_url: q.image_url,
          choices: q.choices,
          correct_index: q.correct_index,
        }));

        const { error: qErr } = await sb.from("exam_questions").insert(rows);
        if (qErr) return json({ error: qErr.message }, 500);

        await logAudit(sb, actorId, actorName, "import_json_questions", "exam_set", targetSet.id, targetSet.title, {
          imported_count: rows.length,
        });

        return json({ ok: true, imported_count: rows.length });
      }
    }

    // 8. Start rotating 6-digit code session
    if (action === "admin_start_session") {
      const examSetId = String(body.exam_set_id ?? "").trim();
      const sessionLabel = typeof body.session_label === "string" ? body.session_label.trim() || null : null;
      if (!examSetId) return json({ error: "กรุณาเลือกชุดข้อสอบ" }, 400);

      const [{ data: examSet }, { count: qCount }] = await Promise.all([
        sb.from("exam_sets").select("id, title").eq("id", examSetId).eq("is_archived", false).maybeSingle(),
        sb.from("exam_questions").select("id", { count: "exact", head: true }).eq("exam_set_id", examSetId),
      ]);

      if (!examSet) return json({ error: "ไม่พบชุดข้อสอบ" }, 404);
      if ((qCount ?? 0) === 0) {
        return json({ error: "ชุดข้อสอบนี้ยังไม่มีคำถาม กรุณาเพิ่มคำถามอย่างน้อย 1 ข้อก่อนเริ่มรันรหัส" }, 400);
      }

      const secret = generateSecretHex(32);
      const { data: session, error } = await sb
        .from("exam_sessions")
        .insert({
          exam_set_id: examSetId,
          session_label: sessionLabel,
          code_secret: secret,
          status: "active",
          started_by: actorId,
          started_by_name: actorName,
        })
        .select("*")
        .single();
      if (error) return json({ error: error.message }, 500);

      await logAudit(sb, actorId, actorName, "start_session", "exam_session", session.id, examSet.title, {
        session_label: sessionLabel,
      });
      return json({ session_id: session.id });
    }

    // 9. Stop rotating 6-digit code session (existing takers may continue until submit)
    if (action === "admin_stop_session") {
      const sessionId = String(body.session_id ?? "").trim();
      if (!sessionId) return json({ error: "Missing session_id" }, 400);

      const { data: existing } = await sb
        .from("exam_sessions")
        .select("id, exam_set_id, session_label, exam_sets(title)")
        .eq("id", sessionId)
        .maybeSingle();
      if (!existing) return json({ error: "ไม่พบรอบสอบ" }, 404);

      const { error } = await sb
        .from("exam_sessions")
        .update({
          status: "stopped",
          stopped_at: new Date().toISOString(),
          stopped_by: actorId,
        })
        .eq("id", sessionId);
      if (error) return json({ error: error.message }, 500);

      const setTitle = (existing as any)?.exam_sets?.title ?? existing.session_label ?? sessionId;
      await logAudit(sb, actorId, actorName, "stop_session", "exam_session", sessionId, setTitle, {
        session_label: existing.session_label,
      });
      return json({ ok: true });
    }

    // 10. Get active rotating codes + live in-progress attempts
    if (action === "admin_get_live_state") {
      const now = Date.now();
      const slot = Math.floor(now / SLOT_MS);
      const expiresAtMs = (slot + 1) * SLOT_MS;

      const [{ data: activeSessions }, { data: liveAttempts }, { data: allSets }] = await Promise.all([
        sb
          .from("exam_sessions")
          .select("id, exam_set_id, session_label, code_secret, status, started_by, started_by_name, started_at")
          .eq("status", "active")
          .order("started_at", { ascending: true })
          .order("id", { ascending: true }),
        sb
          .from("exam_attempts")
          .select("id, session_id, exam_set_id, user_id, discord_id, username, discord_username, avatar_url, status, current_question_index, total_questions, violation_count, violation_events, started_at, expires_at, last_active_at")
          .eq("status", "in_progress")
          .order("started_at", { ascending: false }),
        sb.from("exam_sets").select("id, title"),
      ]);

      const setTitleMap = new Map<string, string>();
      for (const s of allSets ?? []) setTitleMap.set(s.id, s.title);

      const sessionsList = (activeSessions ?? []) as ActiveSessionRow[];
      const codesMap = await computeSlotCodesMap(sessionsList, slot);

      // Map session_id -> proctor_name & session_label (including stopped sessions if takers are still finishing)
      const sessionMetaMap = new Map<string, { proctor_name: string; session_label: string | null }>();
      for (const s of sessionsList) {
        sessionMetaMap.set(s.id, {
          proctor_name: s.started_by_name || "ทีมงาน",
          session_label: s.session_label,
        });
      }
      const missingSessionIds = Array.from(
        new Set((liveAttempts ?? []).map((a) => a.session_id).filter((id) => id && !sessionMetaMap.has(id))),
      );
      if (missingSessionIds.length > 0) {
        const { data: extraSessions } = await sb
          .from("exam_sessions")
          .select("id, started_by_name, session_label")
          .in("id", missingSessionIds);
        for (const s of extraSessions ?? []) {
          sessionMetaMap.set(s.id, {
            proctor_name: s.started_by_name || "ทีมงาน",
            session_label: s.session_label,
          });
        }
      }

      // Count participants per active session
      const sessionIds = sessionsList.map((s) => s.id);
      const participantCountMap = new Map<string, number>();
      if (sessionIds.length > 0) {
        const { data: sessionAttempts } = await sb
          .from("exam_attempts")
          .select("session_id")
          .in("session_id", sessionIds);
        for (const a of sessionAttempts ?? []) {
          participantCountMap.set(a.session_id, (participantCountMap.get(a.session_id) ?? 0) + 1);
        }
      }

      return json({
        server_now_ms: now,
        slot_expires_at_ms: expiresAtMs,
        slot_duration_ms: SLOT_MS,
        active_sessions: sessionsList.map((s) => ({
          id: s.id,
          exam_set_id: s.exam_set_id,
          exam_title: setTitleMap.get(s.exam_set_id) ?? "ชุดข้อสอบ",
          session_label: s.session_label,
          started_by_name: s.started_by_name || "ทีมงาน",
          started_at: s.started_at,
          current_code: codesMap.get(s.id) ?? "000000",
          participant_count: participantCountMap.get(s.id) ?? 0,
        })),
        live_attempts: (liveAttempts ?? []).map((a) => {
          const meta = sessionMetaMap.get(a.session_id);
          const events = Array.isArray(a.violation_events) ? a.violation_events : [];
          const latestEvent = events.length > 0 ? events[events.length - 1] : null;
          return {
            ...a,
            exam_title: setTitleMap.get(a.exam_set_id) ?? "ชุดข้อสอบ",
            proctor_name: meta?.proctor_name ?? "ทีมงาน",
            session_label: meta?.session_label ?? null,
            latest_violation_type: latestEvent?.type ?? null,
          };
        }),
      });
    }

    // 11. Get summary & attempt history (full DB summary with exam_set / proctor / date filters)
    if (action === "admin_get_results") {
      const examSetId = typeof body.exam_set_id === "string" && body.exam_set_id && body.exam_set_id !== "all"
        ? body.exam_set_id
        : null;
      const proctorFilter = typeof body.proctor_name === "string" && body.proctor_name && body.proctor_name !== "all"
        ? body.proctor_name.trim()
        : null;
      const dateFrom = typeof body.date_from === "string" && /^\d{4}-\d{2}-\d{2}$/.test(body.date_from)
        ? `${body.date_from}T00:00:00+07:00`
        : null;
      const dateTo = typeof body.date_to === "string" && /^\d{4}-\d{2}-\d{2}$/.test(body.date_to)
        ? `${body.date_to}T23:59:59.999+07:00`
        : null;
      const limit = Math.max(1, Math.min(200, Number(body.limit ?? 150)));

      const [{ data: sets }, { data: allSessions }] = await Promise.all([
        sb.from("exam_sets").select("id, title"),
        sb.from("exam_sessions").select("id, started_by_name, session_label"),
      ]);

      const setTitleMap = new Map<string, string>();
      for (const s of sets ?? []) setTitleMap.set(s.id, s.title);

      const sessionMetaMap = new Map<string, { proctor_name: string; session_label: string | null }>();
      const proctorSet = new Set<string>();
      const matchingProctorSessionIds: string[] = [];

      for (const s of allSessions ?? []) {
        const proctorName = (s.started_by_name || "ทีมงาน").trim();
        proctorSet.add(proctorName);
        sessionMetaMap.set(s.id, { proctor_name: proctorName, session_label: s.session_label });
        if (proctorFilter && proctorName === proctorFilter) {
          matchingProctorSessionIds.push(s.id);
        }
      }

      const proctors = Array.from(proctorSet).sort((a, b) => a.localeCompare(b, "th"));

      if (proctorFilter && matchingProctorSessionIds.length === 0) {
        return json({
          proctors,
          summary: {
            total_attempts: 0,
            passed_count: 0,
            failed_count: 0,
            pass_rate: 0,
            violation_auto_submit_count: 0,
            avg_duration_seconds: 0,
          },
          results: [],
        });
      }

      const applyFilters = (q: any) => {
        let next = q.neq("status", "in_progress");
        if (examSetId) next = next.eq("exam_set_id", examSetId);
        if (proctorFilter) next = next.in("session_id", matchingProctorSessionIds);
        if (dateFrom) next = next.gte("submitted_at", dateFrom);
        if (dateTo) next = next.lte("submitted_at", dateTo);
        return next;
      };

      const [summaryRes, rowsRes] = await Promise.all([
        applyFilters(
          sb.from("exam_attempts").select("passed, status, started_at, submitted_at"),
        ),
        applyFilters(
          sb
            .from("exam_attempts")
            .select("id, session_id, exam_set_id, user_id, discord_id, username, discord_username, avatar_url, status, total_questions, score, percentage, passed, violation_count, started_at, submitted_at"),
        )
          .order("submitted_at", { ascending: false })
          .limit(limit),
      ]);

      if (summaryRes.error) return json({ error: summaryRes.error.message }, 500);
      if (rowsRes.error) return json({ error: rowsRes.error.message }, 500);

      const allMatching = summaryRes.data ?? [];
      const totalAttempts = allMatching.length;
      const passedCount = allMatching.filter((r: any) => r.passed === true).length;
      const failedCount = totalAttempts - passedCount;
      const violationSubmitCount = allMatching.filter(
        (r: any) => r.status === "auto_submitted_violation",
      ).length;

      let durationSum = 0;
      let durationCount = 0;
      for (const r of allMatching) {
        if (r.started_at && r.submitted_at) {
          const secs = Math.max(
            0,
            Math.round((new Date(r.submitted_at).getTime() - new Date(r.started_at).getTime()) / 1000),
          );
          durationSum += secs;
          durationCount += 1;
        }
      }
      const avgDurationSeconds = durationCount > 0 ? Math.round(durationSum / durationCount) : 0;

      const rows = (rowsRes.data ?? []).map((a: any) => {
        const meta = sessionMetaMap.get(a.session_id);
        const durationSeconds = a.started_at && a.submitted_at
          ? Math.max(0, Math.round((new Date(a.submitted_at).getTime() - new Date(a.started_at).getTime()) / 1000))
          : null;
        return {
          ...a,
          exam_title: setTitleMap.get(a.exam_set_id) ?? "ชุดข้อสอบ",
          proctor_name: meta?.proctor_name ?? "ทีมงาน",
          session_label: meta?.session_label ?? null,
          duration_seconds: durationSeconds,
        };
      });

      return json({
        proctors,
        summary: {
          total_attempts: totalAttempts,
          passed_count: passedCount,
          failed_count: failedCount,
          pass_rate: totalAttempts > 0 ? Math.round((passedCount / totalAttempts) * 10000) / 100 : 0,
          violation_auto_submit_count: violationSubmitCount,
          avg_duration_seconds: avgDurationSeconds,
        },
        results: rows,
      });
    }

    // 11b. Get single attempt answer breakdown (wrong/right + correct answer key — admin only)
    if (action === "admin_get_attempt_detail") {
      const attemptId = String(body.attempt_id ?? "").trim();
      if (!attemptId) return json({ error: "Missing attempt_id" }, 400);

      const { data: attempt, error: attErr } = await sb
        .from("exam_attempts")
        .select("*")
        .eq("id", attemptId)
        .maybeSingle();
      if (attErr) return json({ error: attErr.message }, 500);
      if (!attempt) return json({ error: "ไม่พบข้อมูลผลสอบ" }, 404);

      const [{ data: examSet }, { data: session }, { data: questions }] = await Promise.all([
        sb.from("exam_sets").select("id, title, pass_percentage").eq("id", attempt.exam_set_id).maybeSingle(),
        sb.from("exam_sessions").select("id, started_by_name, session_label").eq("id", attempt.session_id).maybeSingle(),
        sb.from("exam_questions").select("id, question_text, image_url, choices, correct_index").eq("exam_set_id", attempt.exam_set_id),
      ]);

      const qById = new Map<string, any>();
      for (const q of questions ?? []) qById.set(q.id, q);

      const questionOrder: string[] = Array.isArray(attempt.question_order)
        ? attempt.question_order
        : Array.from(qById.keys());
      const choiceOrders: Record<string, number[]> =
        attempt.choice_orders && typeof attempt.choice_orders === "object"
          ? attempt.choice_orders
          : {};
      const answers: Record<string, number> =
        attempt.answers && typeof attempt.answers === "object"
          ? attempt.answers
          : {};

      const items = questionOrder.map((qid, idx) => {
        const q = qById.get(qid);
        if (!q) {
          return {
            number: idx + 1,
            question_id: qid,
            question_text: "(คำถามนี้ถูกลบออกจากชุดข้อสอบแล้ว)",
            image_url: null,
            choices: [],
            selected_original_index: null,
            selected_text: null,
            correct_index: null,
            correct_text: null,
            is_correct: false,
            unanswered: true,
          };
        }

        const rawChoices: string[] = Array.isArray(q.choices) ? q.choices : [];
        const order = Array.isArray(choiceOrders[qid]) && choiceOrders[qid].length === 4
          ? choiceOrders[qid]
          : [0, 1, 2, 3];
        const selectedDisplayIdx = answers[qid];
        const hasAnswer =
          typeof selectedDisplayIdx === "number" &&
          selectedDisplayIdx >= 0 &&
          selectedDisplayIdx <= 3;
        const selectedOrigIdx = hasAnswer ? order[selectedDisplayIdx] : null;
        const correctIdx = Number(q.correct_index);
        const isCorrect = selectedOrigIdx !== null && selectedOrigIdx === correctIdx;

        return {
          number: idx + 1,
          question_id: q.id,
          question_text: q.question_text,
          image_url: q.image_url ?? null,
          choices: rawChoices,
          selected_original_index: selectedOrigIdx,
          selected_text: selectedOrigIdx !== null ? (rawChoices[selectedOrigIdx] ?? null) : null,
          correct_index: correctIdx,
          correct_text: rawChoices[correctIdx] ?? null,
          is_correct: isCorrect,
          unanswered: !hasAnswer,
        };
      });

      const durationSeconds = attempt.started_at && attempt.submitted_at
        ? Math.max(0, Math.round((new Date(attempt.submitted_at).getTime() - new Date(attempt.started_at).getTime()) / 1000))
        : null;

      return json({
        attempt: {
          id: attempt.id,
          exam_title: examSet?.title ?? "ชุดข้อสอบ",
          proctor_name: session?.started_by_name ?? "ทีมงาน",
          session_label: session?.session_label ?? null,
          username: attempt.username,
          discord_username: attempt.discord_username,
          discord_id: attempt.discord_id,
          avatar_url: attempt.avatar_url,
          status: attempt.status,
          score: attempt.score,
          total_questions: attempt.total_questions,
          percentage: attempt.percentage,
          passed: attempt.passed,
          violation_count: attempt.violation_count,
          duration_seconds: durationSeconds,
          submitted_at: attempt.submitted_at,
        },
        items,
      });
    }

    // 12. Get audit logs
    if (action === "admin_get_audit_logs") {
      const limit = Math.max(1, Math.min(200, Number(body.limit ?? 100)));
      const { data, error } = await sb
        .from("exam_audit_logs")
        .select("*")
        .order("created_at", { ascending: false })
        .limit(limit);
      if (error) return json({ error: error.message }, 500);
      return json({ logs: data ?? [] });
    }

    return json({ error: "Unknown admin action" }, 400);
  }

  // =========================================================================
  // MEMBER ACTIONS (Any authenticated Discord user)
  // =========================================================================
  const memberAuth = await requireStaffOrServiceAuth(req, corsHeaders, {
    allowAnyAuthenticated: true,
    allowServiceRole: false,
  });
  if (!memberAuth.ok) return memberAuth.response;

  const userId = memberAuth.userId!;

  // Load user's profile info
  const { data: userProfile } = await sb
    .from("profiles")
    .select("id, username, discord_username, discord_id, avatar_url, is_banned")
    .eq("id", userId)
    .maybeSingle();

  if (userProfile?.is_banned) {
    return json({ error: "บัญชีของคุณถูกระงับการใช้งาน" }, 403);
  }

  // 1. Check active in-progress attempt (handles refresh recovery + counts page_refresh violation)
  if (action === "member_check_active_attempt") {
    const countAsRefresh = Boolean(body.count_as_refresh ?? false);
    const { data: attempt } = await sb
      .from("exam_attempts")
      .select("*")
      .eq("user_id", userId)
      .eq("status", "in_progress")
      .order("started_at", { ascending: false })
      .limit(1)
      .maybeSingle();

    if (!attempt) {
      return json({ active: false });
    }

    // Check if expired
    if (attempt.expires_at && new Date(attempt.expires_at).getTime() <= Date.now()) {
      const fin = await finalizeAttempt(sb, attempt, "auto_submitted_timeout");
      return json({
        active: false,
        auto_submitted: true,
        reason: "timeout",
        submitted_at: fin.submitted_at,
      });
    }

    if (countAsRefresh) {
      const nextCount = Number(attempt.violation_count ?? 0) + 1;
      const events = Array.isArray(attempt.violation_events) ? [...attempt.violation_events] : [];
      events.push({ type: "page_refresh", at: new Date().toISOString() });

      await sb
        .from("exam_attempts")
        .update({
          violation_count: nextCount,
          violation_events: events,
          last_active_at: new Date().toISOString(),
        })
        .eq("id", attempt.id);

      attempt.violation_count = nextCount;
      attempt.violation_events = events;

      if (nextCount > MAX_VIOLATIONS) {
        const fin = await finalizeAttempt(sb, attempt, "auto_submitted_violation");
        return json({
          active: false,
          auto_submitted: true,
          reason: "violation",
          submitted_at: fin.submitted_at,
        });
      }
    }

    const payload = await buildMemberAttemptPayload(sb, attempt);
    return json({ active: true, ...payload });
  }

  // 2. Join an active exam session by 6-digit rotating code
  if (action === "member_join_by_code") {
    const rawCode = String(body.code ?? "").replace(/\D/g, "").trim();
    if (rawCode.length !== 6) {
      return json({ error: "กรุณากรอกรหัส 6 หลักให้ครบถ้วน" }, 400);
    }

    // Check if user already has an in-progress attempt
    const { data: existingInProgress } = await sb
      .from("exam_attempts")
      .select("id")
      .eq("user_id", userId)
      .eq("status", "in_progress")
      .limit(1)
      .maybeSingle();
    if (existingInProgress) {
      return json({ error: "คุณมีแบบทดสอบที่กำลังทำค้างอยู่ กรุณาทำต่อให้เสร็จก่อน" }, 409);
    }

    const { data: activeSessions } = await sb
      .from("exam_sessions")
      .select("id, exam_set_id, session_label, code_secret, status, started_by, started_by_name, started_at")
      .eq("status", "active")
      .order("started_at", { ascending: true })
      .order("id", { ascending: true });

    const sessionsList = (activeSessions ?? []) as ActiveSessionRow[];
    if (sessionsList.length === 0) {
      return json({ error: "ขณะนี้ยังไม่มีรอบทดสอบที่เปิดรับรหัส กรุณารอทีมงานเปิดรหัส" }, 404);
    }

    const now = Date.now();
    const currentSlot = Math.floor(now / SLOT_MS);
    const msIntoSlot = now % SLOT_MS;

    const currentCodes = await computeSlotCodesMap(sessionsList, currentSlot);
    let matchedSession: ActiveSessionRow | null = null;
    for (const s of sessionsList) {
      if (currentCodes.get(s.id) === rawCode) {
        matchedSession = s;
        break;
      }
    }

    // 5-second grace window for previous 30s slot
    if (!matchedSession && msIntoSlot < GRACE_MS) {
      const prevCodes = await computeSlotCodesMap(sessionsList, currentSlot - 1);
      for (const s of sessionsList) {
        if (prevCodes.get(s.id) === rawCode) {
          matchedSession = s;
          break;
        }
      }
    }

    if (!matchedSession) {
      return json({ error: "รหัส 6 หลักไม่ถูกต้องหรือหมดอายุแล้ว กรุณาขอรหัสล่าสุดจากทีมงาน" }, 403);
    }

    // Check if user already attempted this session
    const { data: priorAttempt } = await sb
      .from("exam_attempts")
      .select("id, status")
      .eq("session_id", matchedSession.id)
      .eq("user_id", userId)
      .maybeSingle();

    if (priorAttempt) {
      return json({ error: "คุณได้ทำแบบทดสอบในรอบนี้ไปแล้ว (จำกัด 1 ครั้งต่อรอบสอบ)" }, 409);
    }

    // Load exam set & questions
    const [{ data: examSet }, { data: questions }] = await Promise.all([
      sb
        .from("exam_sets")
        .select("*")
        .eq("id", matchedSession.exam_set_id)
        .single(),
      sb
        .from("exam_questions")
        .select("id, sort_order")
        .eq("exam_set_id", matchedSession.exam_set_id)
        .order("sort_order", { ascending: true })
        .order("created_at", { ascending: true }),
    ]);

    if (!examSet || !questions || questions.length === 0) {
      return json({ error: "ชุดข้อสอบนี้ยังไม่มีคำถาม" }, 400);
    }

    const baseIds = questions.map((q) => q.id);
    const questionOrder = examSet.shuffle_questions ? shuffleArray(baseIds) : baseIds;
    const choiceOrders: Record<string, number[]> = {};
    for (const qid of questionOrder) {
      choiceOrders[qid] = examSet.shuffle_choices ? shuffleArray([0, 1, 2, 3]) : [0, 1, 2, 3];
    }

    const startedAt = new Date();
    const expiresAt = examSet.time_limit_minutes
      ? new Date(startedAt.getTime() + examSet.time_limit_minutes * 60_000).toISOString()
      : null;

    const { data: createdAttempt, error: createErr } = await sb
      .from("exam_attempts")
      .insert({
        session_id: matchedSession.id,
        exam_set_id: matchedSession.exam_set_id,
        user_id: userId,
        discord_id: userProfile?.discord_id ?? null,
        username: userProfile?.username ?? memberAuth.operatorName ?? "ผู้ใช้",
        discord_username: userProfile?.discord_username ?? null,
        avatar_url: userProfile?.avatar_url ?? null,
        status: "in_progress",
        question_order: questionOrder,
        choice_orders: choiceOrders,
        answers: {},
        current_question_index: 0,
        total_questions: questionOrder.length,
        started_at: startedAt.toISOString(),
        expires_at: expiresAt,
        last_active_at: startedAt.toISOString(),
      })
      .select("*")
      .single();

    if (createErr) {
      return json({ error: createErr.message }, 500);
    }

    const payload = await buildMemberAttemptPayload(sb, createdAttempt);
    return json({ ok: true, ...payload });
  }

  // 3. Save progress (updates current question index & answers for Live Monitor + recovery)
  if (action === "member_save_progress") {
    const attemptId = String(body.attempt_id ?? "").trim();
    const currentIndex = Math.max(0, Math.floor(Number(body.current_question_index ?? 0)));
    const answers = body.answers && typeof body.answers === "object" ? body.answers : {};

    if (!attemptId) return json({ error: "Missing attempt_id" }, 400);

    const { data: attempt } = await sb
      .from("exam_attempts")
      .select("*")
      .eq("id", attemptId)
      .eq("user_id", userId)
      .maybeSingle();

    if (!attempt) return json({ error: "ไม่พบข้อมูลการสอบ" }, 404);
    if (attempt.status !== "in_progress") {
      return json({ ok: false, already_submitted: true, status: attempt.status });
    }

    if (attempt.expires_at && new Date(attempt.expires_at).getTime() <= Date.now()) {
      const fin = await finalizeAttempt(sb, attempt, "auto_submitted_timeout", answers);
      return json({ ok: false, auto_submitted: true, reason: "timeout", submitted_at: fin.submitted_at });
    }

    await sb
      .from("exam_attempts")
      .update({
        current_question_index: Math.min(currentIndex, Math.max(0, (attempt.total_questions ?? 1) - 1)),
        answers,
        last_active_at: new Date().toISOString(),
      })
      .eq("id", attemptId)
      .eq("status", "in_progress");

    return json({ ok: true });
  }

  // 4. Report anti-cheat violation (tab_switch / window_blur / fullscreen_exit / copy_attempt / print_screen)
  if (action === "member_report_violation") {
    const attemptId = String(body.attempt_id ?? "").trim();
    const violationType = String(body.violation_type ?? "tab_switch").slice(0, 40);
    const answers = body.answers && typeof body.answers === "object" ? body.answers : undefined;

    if (!attemptId) return json({ error: "Missing attempt_id" }, 400);

    const { data: attempt } = await sb
      .from("exam_attempts")
      .select("*")
      .eq("id", attemptId)
      .eq("user_id", userId)
      .maybeSingle();

    if (!attempt) return json({ error: "ไม่พบข้อมูลการสอบ" }, 404);
    if (attempt.status !== "in_progress") {
      return json({
        ok: true,
        already_submitted: true,
        violation_count: attempt.violation_count,
      });
    }

    const nextCount = Number(attempt.violation_count ?? 0) + 1;
    const events = Array.isArray(attempt.violation_events) ? [...attempt.violation_events] : [];
    events.push({ type: violationType, at: new Date().toISOString() });

    await sb
      .from("exam_attempts")
      .update({
        violation_count: nextCount,
        violation_events: events,
        ...(answers ? { answers } : {}),
        last_active_at: new Date().toISOString(),
      })
      .eq("id", attemptId)
      .eq("status", "in_progress");

    if (nextCount > MAX_VIOLATIONS) {
      const fin = await finalizeAttempt(sb, { ...attempt, answers: answers ?? attempt.answers }, "auto_submitted_violation", answers);
      return json({
        ok: true,
        violation_count: nextCount,
        max_violations: MAX_VIOLATIONS,
        auto_submitted: true,
        reason: "violation",
        submitted_at: fin.submitted_at,
      });
    }

    return json({
      ok: true,
      violation_count: nextCount,
      max_violations: MAX_VIOLATIONS,
      auto_submitted: false,
    });
  }

  // 5. Submit exam attempt (grades server-side, NEVER returns score to member!)
  if (action === "member_submit_attempt") {
    const attemptId = String(body.attempt_id ?? "").trim();
    const answers = body.answers && typeof body.answers === "object" ? body.answers : {};
    const reason = body.reason === "timeout" ? "auto_submitted_timeout" : "submitted";

    if (!attemptId) return json({ error: "Missing attempt_id" }, 400);

    const { data: attempt } = await sb
      .from("exam_attempts")
      .select("*")
      .eq("id", attemptId)
      .eq("user_id", userId)
      .maybeSingle();

    if (!attempt) return json({ error: "ไม่พบข้อมูลการสอบ" }, 404);
    if (attempt.status !== "in_progress") {
      return json({
        ok: true,
        submitted_at: attempt.submitted_at ?? new Date().toISOString(),
        status: attempt.status,
      });
    }

    const fin = await finalizeAttempt(sb, attempt, reason, answers);
    // Strictly return confirmation only — NO score, NO percentage, NO passed!
    return json({
      ok: true,
      submitted_at: fin.submitted_at,
      status: fin.status,
    });
  }

  return json({ error: "Unknown member action" }, 400);
});
