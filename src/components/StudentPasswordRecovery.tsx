import React, { useCallback, useEffect, useState } from "react";
import { CheckCircle2, Clock3, Copy, Eye, EyeOff, KeyRound, RefreshCw, ShieldCheck } from "lucide-react";
import { supabaseService } from "../services/supabaseService";
import { ClassRoom } from "../types";

type RecoveryMode = "public" | "student" | "admin";
interface Props { mode: RecoveryMode; classes?: ClassRoom[]; }
interface RecoveryRequest { id:string; status:string; created_at:string; students?: { first_name:string; last_name:string; student_number?:string; email?:string } | null; }

export const StudentPasswordRecovery: React.FC<Props> = ({ mode }) => {
  const [email,setEmail]=useState("");
  const [step,setStep]=useState<"request"|"change">(()=>new URLSearchParams(window.location.search).get("step")==="change"?"change":"request");
  const [code,setCode]=useState("");
  const [password,setPassword]=useState("");
  const [confirm,setConfirm]=useState("");
  const [showPassword,setShowPassword]=useState(false);
  const [showConfirm,setShowConfirm]=useState(false);
  const [requests,setRequests]=useState<RecoveryRequest[]>([]);
  const [issuedCode,setIssuedCode]=useState("");
  const [message,setMessage]=useState("");
  const [error,setError]=useState("");
  const [busy,setBusy]=useState(false);

  const call = async (payload: Record<string,unknown>) => {
    const client=supabaseService.getClient();
    if(!client) throw new Error("Connexion Supabase indisponible.");
    const {data,error}=await client.functions.invoke("student-password-recovery",{body:payload});
    if(error) throw new Error(data?.error || error.message || "Requête impossible.");
    if(data?.error) throw new Error(data.error);
    return data;
  };
  const refresh = useCallback(async()=>{
    setBusy(true); setError("");
    try { const data=await call({action:"list"}); setRequests(data.requests || []); }
    catch(e){setError(e instanceof Error?e.message:"Chargement impossible.");}
    finally{setBusy(false);}
  },[]);
  useEffect(()=>{if(mode==="admin") void refresh();},[mode,refresh]);
  useEffect(()=>{if(mode!=="student") return; const client=supabaseService.getClient(); if(client) void client.auth.getUser().then(({data})=>setEmail(data.user?.email || ""));},[mode]);

  const submitRequest=async(e?:React.FormEvent)=>{
    e?.preventDefault();setBusy(true);setError("");setMessage("");
    try{
      const data=await call({action:"request",...(mode==="public"?{email:email.trim().toLowerCase()}:{})});
      setMessage(data.message || "Demande transmise.");
      setStep("change");
    }catch(e){setError(e instanceof Error?e.message:"Demande impossible.");}
    finally{setBusy(false);}
  };
  const finish=async(e:React.FormEvent)=>{
    e.preventDefault();setBusy(true);setError("");setMessage("");
    if(password.length<8 || password!==confirm){setBusy(false);setError(password!==confirm?"Les mots de passe ne correspondent pas.":"8 caractères minimum.");return;}
    try{
      const data=await call({action:"complete",code:code.replace(/\s/g,"").toUpperCase(),password});
      if(data?.ok!==true) throw new Error(data?.error || "Le mot de passe n’a pas pu être modifié.");
      window.location.replace(`${window.location.pathname}?password-reset=success`);
    }catch(e){setError(e instanceof Error?e.message:"Modification impossible.");}
    finally{setBusy(false);}
  };
  const approve=async(id:string)=>{
    setBusy(true);setError("");setIssuedCode("");
    try{const data=await call({action:"approve",request_id:id});setIssuedCode(data.code);setMessage("Demande approuvée. Remettez ce code à l’élève en personne. Il expire dans 30 minutes.");await refresh();}
    catch(e){setError(e instanceof Error?e.message:"Approbation impossible.");}
    finally{setBusy(false);}
  };
  const reject=async(id:string)=>{
    setBusy(true);setError("");
    try{await call({action:"reject",request_id:id,reason:"Identité non vérifiée"});await refresh();}
    catch(e){setError(e instanceof Error?e.message:"Refus impossible.");}
    finally{setBusy(false);}
  };
  const alert = error ? <p role="alert" className="rounded-lg bg-rose-50 p-3 text-sm text-rose-700">{error}</p> : message ? <p role="status" className="rounded-lg bg-emerald-50 p-3 text-sm text-emerald-800">{message}</p> : null;

  if(mode==="admin") return <section className="mt-6 rounded-2xl border border-slate-200 bg-white p-4 sm:p-5 space-y-4">
    <div className="flex items-center justify-between gap-3"><div><h3 className="font-bold text-slate-900 flex items-center gap-2"><ShieldCheck className="h-5 w-5 text-emerald-700"/>Réinitialisation des mots de passe élèves</h3><p className="text-xs text-slate-500 mt-1">Vérifiez l’identité en personne avant toute approbation.</p></div><button onClick={()=>void refresh()} disabled={busy} className="rounded-lg border px-3 py-2 text-xs font-semibold"><RefreshCw className="inline h-4 w-4 mr-1"/>Actualiser</button></div>
    {alert}
    {issuedCode && <div className="rounded-xl border border-emerald-300 bg-emerald-50 p-4"><p className="text-xs font-bold text-emerald-900">Code temporaire — à communiquer en présentiel</p><div className="mt-2 flex items-center gap-2"><code className="text-xl font-black tracking-[0.18em] text-emerald-950">{issuedCode}</code><button onClick={()=>void navigator.clipboard.writeText(issuedCode)} className="rounded-lg bg-white p-2" aria-label="Copier le code"><Copy className="h-4 w-4"/></button></div><p className="mt-2 text-xs text-emerald-800">Usage unique • expiration dans 30 minutes. Ce code ne sera plus affiché après fermeture.</p></div>}
    {requests.length===0?<p className="text-sm text-slate-500">Aucune demande en attente.</p>:requests.map(r=><div key={r.id} className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-xl border border-slate-200 p-3"><div><p className="font-semibold text-sm">{r.students?.first_name} {r.students?.last_name} <span className="font-normal text-slate-500">#{r.students?.student_number || "—"}</span></p><p className="text-xs text-slate-500">{r.students?.email} • {new Date(r.created_at).toLocaleString()}</p><span className="text-[11px] text-amber-700">{r.status==="pending"?"À vérifier":"Code déjà émis"}</span></div>{r.status==="pending"&&<div className="flex gap-2"><button disabled={busy} onClick={()=>void approve(r.id)} className="rounded-lg bg-emerald-700 px-3 py-2 text-xs font-bold text-white">Approuver + code</button><button disabled={busy} onClick={()=>void reject(r.id)} className="rounded-lg border border-rose-200 px-3 py-2 text-xs font-semibold text-rose-700">Refuser</button></div>}</div>)}
  </section>;

  if(mode==="student") return <section className="rounded-2xl border border-slate-200 bg-white p-4 space-y-3"><h3 className="font-bold text-slate-900 flex items-center gap-2"><KeyRound className="h-4 w-4"/>Sécurité du compte</h3><p className="text-sm text-slate-600">Vous souhaitez changer votre mot de passe ? Envoyez une demande. Après vérification par l’administrateur, un code vous sera remis en personne.</p>{alert}<button disabled={busy} onClick={()=>void submitRequest()} className="rounded-xl bg-[#072a3f] px-4 py-3 text-sm font-semibold text-white disabled:opacity-60">{busy?"Envoi…":"Demander un changement de mot de passe"}</button></section>;

  return <div className="space-y-5">
    {step==="request" && <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 space-y-3"><h3 className="font-bold text-slate-900">Demander une réinitialisation</h3><p className="text-xs text-slate-600">Saisissez l’adresse e-mail associée à votre compte. Elle sert uniquement à identifier votre dossier : aucun e-mail ne sera envoyé. L’administrateur vérifiera votre identité avant d’approuver la demande.</p>{alert}<form onSubmit={submitRequest} className="space-y-3"><input required type="email" value={email} onChange={e=>setEmail(e.target.value)} placeholder="Adresse e-mail d’identification" className="w-full rounded-lg border p-3 text-sm"/><button disabled={busy || !email.trim()} className="w-full rounded-lg bg-[#072a3f] p-3 text-sm font-bold text-white">{busy?"Envoi…":"Envoyer la demande"}</button></form><div className="flex flex-col items-center gap-2 text-center text-xs text-slate-600"><p>Vous avez déjà reçu votre code ? <a className="font-semibold text-emerald-700 underline underline-offset-2" href="?view=password-recovery&step=change">Ouvrir le formulaire de validation du code et de changement du mot de passe</a>.</p><a className="font-semibold text-[#072a3f] underline underline-offset-2" href="/">Retour à la page de connexion</a></div></div>}
    {step==="change" && <div className="rounded-xl border border-slate-200 p-4 space-y-3"><h3 className="font-bold text-slate-900 flex items-center gap-2"><Clock3 className="h-4 w-4"/>J’ai reçu mon code temporaire</h3><form onSubmit={finish} className="space-y-3"><input required maxLength={10} value={code} onChange={e=>setCode(e.target.value.toUpperCase())} placeholder="Code remis par l’administrateur" className="w-full rounded-lg border p-3 font-mono tracking-widest"/><div className="relative"><input required minLength={8} type={showPassword?"text":"password"} autoComplete="new-password" value={password} onChange={e=>setPassword(e.target.value)} placeholder="Nouveau mot de passe (8 caractères min.)" className="w-full rounded-lg border p-3 pr-12 text-sm"/><button type="button" onClick={()=>setShowPassword(v=>!v)} className="absolute inset-y-0 right-0 flex items-center px-3 text-slate-500" aria-label={showPassword?"Masquer le mot de passe":"Afficher le mot de passe"} aria-pressed={showPassword}>{showPassword?<EyeOff className="h-5 w-5"/>:<Eye className="h-5 w-5"/>}</button></div><div className="relative"><input required minLength={8} type={showConfirm?"text":"password"} autoComplete="new-password" value={confirm} onChange={e=>setConfirm(e.target.value)} placeholder="Confirmer le mot de passe" className="w-full rounded-lg border p-3 pr-12 text-sm"/><button type="button" onClick={()=>setShowConfirm(v=>!v)} className="absolute inset-y-0 right-0 flex items-center px-3 text-slate-500" aria-label={showConfirm?"Masquer la confirmation":"Afficher la confirmation"} aria-pressed={showConfirm}>{showConfirm?<EyeOff className="h-5 w-5"/>:<Eye className="h-5 w-5"/>}</button></div><button disabled={busy} className="w-full rounded-lg bg-emerald-700 p-3 text-sm font-bold text-white">{busy?"Validation…":"Définir mon nouveau mot de passe"}</button></form><div className="flex flex-col items-center gap-2 text-center text-xs text-slate-600"><p>Vous n’avez pas encore demandé de réinitialisation ? <a className="font-semibold text-[#072a3f] underline underline-offset-2" href="?view=password-recovery">Revenir au formulaire de demande</a>.</p><a className="font-semibold text-[#072a3f] underline underline-offset-2" href="/">Retour à la page de connexion</a></div></div>}
  </div>;
};
