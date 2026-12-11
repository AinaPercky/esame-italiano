import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "npm:@supabase/supabase-js@2";

const headers = { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "authorization, apikey, content-type", "Access-Control-Allow-Methods": "POST, OPTIONS", "Content-Type": "application/json" };
const reply = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers });
const clean = (v: unknown) => typeof v === "string" ? v.trim().replace(/\s+/g, " ").toLowerCase() : "";
const digest = async (s: string) => Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(s)))).map(v => v.toString(16).padStart(2,"0")).join("");
const newCode = () => {
  const alphabet = "23456789ABCDEFGHJKLMNPQRSTUVWXYZ";
  return Array.from(crypto.getRandomValues(new Uint8Array(10)), n => alphabet[n % alphabet.length]).join("");
};

Deno.serve(async req => {
  if (req.method === "OPTIONS") return new Response("ok", { headers });
  if (req.method !== "POST") return reply({ error: "Méthode non autorisée." }, 405);
  const url = Deno.env.get("SUPABASE_URL")!;
  const secret = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
  const anon = Deno.env.get("SUPABASE_ANON_KEY")!;
  if (!url || !secret || !anon) return reply({ error: "Configuration serveur incomplète." }, 503);
  const db = createClient(url, secret, { auth: { persistSession: false } });
  const auth = createClient(url, anon, { auth: { persistSession: false } });
  const bearer = req.headers.get("Authorization") || "";
  const token = bearer.startsWith("Bearer ") ? bearer.slice(7) : "";
  const { data: callerData } = token ? await auth.auth.getUser(token) : { data: { user: null } };
  const caller = callerData.user;
  const isAdmin = async () => {
    if (!caller) return false;
    const callerClient = createClient(url, anon, { global: { headers: { Authorization: `Bearer ${token}` } }, auth: { persistSession: false } });
    const { data, error } = await callerClient.rpc("get_current_staff_context");
    return !error && data?.role === "admin";
  };
  let claimedId: string | null = null;
  let passwordChanged = false;
  try {
    const b = await req.json();
    if (b.action === "request") {
      let student = null;
      if (caller?.email) {
        const { data } = await db.from("students").select("id").ilike("email", caller.email).maybeSingle();
        student = data;
      } else {
        const first = clean(b.first_name), last = clean(b.last_name), number = String(b.student_number || "").trim(), classId = String(b.class_id || "");
        if (first.length >= 2 && last.length >= 2 && number && /^[0-9a-f-]{36}$/i.test(classId)) {
          const { data } = await db.from("students").select("id").eq("class_id", classId).ilike("first_name", first).ilike("last_name", last).eq("student_number", number).maybeSingle();
          student = data;
        }
      }
      if (student?.id) {
        const { data: pending } = await db.from("student_password_recovery_requests").select("id").eq("student_id", student.id).in("status", ["pending","approved","processing"]).gte("created_at", new Date(Date.now()-900000).toISOString()).limit(1);
        if (!pending?.length) await db.from("student_password_recovery_requests").insert({ student_id: student.id });
      }
      return reply({ message: "Si les informations correspondent à un compte, la demande a été transmise. Présentez-vous en personne pour vérifier votre identité." });
    }
    if (b.action === "list") {
      if (!(await isAdmin())) return reply({ error: "Accès réservé à l’administrateur." }, 403);
      const { data, error } = await db.from("student_password_recovery_requests").select("id,student_id,status,created_at,expires_at,students(first_name,last_name,student_number,email)").in("status", ["pending","approved"]).order("created_at", { ascending: false }).limit(100);
      if (error) throw error;
      return reply({ requests: data || [] });
    }
    if (b.action === "approve" || b.action === "reject") {
      if (!(await isAdmin())) return reply({ error: "Accès réservé à l’administrateur." }, 403);
      const id = String(b.request_id || "");
      if (b.action === "reject") {
        const { data, error } = await db.from("student_password_recovery_requests").update({ status: "rejected", reviewed_at: new Date().toISOString(), rejection_reason: String(b.reason || "Identité non vérifiée").slice(0,300) }).eq("id",id).eq("status","pending").select("id").maybeSingle();
        if (error) throw error;
        if (!data) return reply({ error: "Demande déjà traitée." }, 409);
        return reply({ ok: true });
      }
      const code = newCode();
      const { data, error } = await db.from("student_password_recovery_requests").update({ status:"approved", reviewed_at:new Date().toISOString(), approved_by:caller!.id, code_hash:await digest(code), expires_at:new Date(Date.now()+1800000).toISOString(), attempts:0 }).eq("id",id).eq("status","pending").select("id").maybeSingle();
      if (error) throw error;
      if (!data) return reply({ error: "Demande déjà traitée." }, 409);
      return reply({ ok:true, code });
    }
    if (b.action === "complete") {
      const code = String(b.code || "").trim().toUpperCase(), password = String(b.password || "");
      if (!/^[2-9A-HJ-NP-Z]{10}$/.test(code) || password.length < 8 || password.length > 128) return reply({ error: "Code invalide ou mot de passe trop court (8 caractères minimum)." }, 400);
      const codeHash = await digest(code);
      const { data: reqRow, error } = await db.from("student_password_recovery_requests").select("id,student_id,attempts").eq("status","approved").eq("code_hash",codeHash).gt("expires_at",new Date().toISOString()).maybeSingle();
      if (error) throw error;
      if (!reqRow || reqRow.attempts >= 5) return reply({ error: "Code invalide, expiré ou déjà utilisé." }, 400);
      const { data: claimed, error: claimError } = await db.from("student_password_recovery_requests").update({ status:"processing", attempts:reqRow.attempts+1 }).eq("id",reqRow.id).eq("status","approved").eq("code_hash",codeHash).select("id").maybeSingle();
      if (claimError) throw claimError;
      if (!claimed) return reply({ error: "Code déjà utilisé." }, 409);
      claimedId = reqRow.id;
      const { data: student, error: studentError } = await db.from("students").select("email").eq("id",reqRow.student_id).single();
      if (studentError || !student?.email) throw new Error("Compte étudiant introuvable.");
      let user = null;
      for (let page=1; page<=10 && !user; page++) {
        const { data, error: listError } = await db.auth.admin.listUsers({ page, perPage:1000 });
        if (listError) throw listError;
        user = data.users.find(u => clean(u.email) === clean(student.email)) || null;
        if (data.users.length < 1000) break;
      }
      if (!user) throw new Error("Compte Auth étudiant introuvable.");
      const { error: updateError } = await db.auth.admin.updateUserById(user.id, { password });
      if (updateError) throw updateError;
      passwordChanged = true;
      await db.from("student_password_recovery_requests").update({ status:"used", code_hash:null, consumed_at:new Date().toISOString() }).eq("id",reqRow.id).eq("status","processing");
      return reply({ ok:true, message:"Mot de passe modifié. Vous pouvez maintenant vous connecter." });
    }
    return reply({ error: "Action inconnue." }, 400);
  } catch (e) {
    if (claimedId && !passwordChanged) await db.from("student_password_recovery_requests").update({ status:"approved" }).eq("id",claimedId).eq("status","processing");
    console.error("student-password-recovery", e);
    return reply({ error: "Erreur serveur. Contactez l’administrateur." }, 500);
  }
});
