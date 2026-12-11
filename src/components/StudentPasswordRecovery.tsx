import React, { useEffect, useState } from "react";
import { CheckCircle2, Clock3, KeyRound, Loader2, Mail } from "lucide-react";
import { supabaseService } from "../services/supabaseService";

type RecoveryMode = "public" | "student" | "admin";
interface Props { mode: RecoveryMode; classes?: unknown[]; }

export const StudentPasswordRecovery: React.FC<Props> = ({ mode }) => {
  const [email,setEmail]=useState("");
  const [code,setCode]=useState("");
  const [password,setPassword]=useState("");
  const [confirm,setConfirm]=useState("");
  const [step,setStep]=useState<"request"|"change">("request");
  const [message,setMessage]=useState("");
  const [error,setError]=useState("");
  const [busy,setBusy]=useState(false);

  useEffect(()=>{
    if(mode!=="student") return;
    const client=supabaseService.getClient();
    if(!client) return;
    void client.auth.getUser().then(({data})=>setEmail(data.user?.email || ""));
  },[mode]);

  const requestReset=async(e:React.FormEvent)=>{
    e.preventDefault(); setBusy(true); setError(""); setMessage("");
    const client=supabaseService.getClient();
    if(!client){setError("Connexion Supabase indisponible.");setBusy(false);return;}
    try{
      const normalized=email.trim().toLowerCase();
      const {error}=await client.auth.resetPasswordForEmail(normalized,{
        redirectTo: window.location.origin + window.location.pathname
      });
      if(error) throw error;
      setEmail(normalized);
      setStep("change");
      setMessage("Si cette adresse correspond à un compte, un code de vérification vient d’être envoyé. Consultez votre boîte e-mail et les courriers indésirables.");
    }catch(err){setError(err instanceof Error?err.message:"Impossible d’envoyer l’e-mail de réinitialisation.");}
    finally{setBusy(false);}
  };

  const finish=async(e:React.FormEvent)=>{
    e.preventDefault(); setBusy(true); setError(""); setMessage("");
    if(password.length<8 || password!==confirm){
      setBusy(false);
      setError(password!==confirm?"Les mots de passe ne correspondent pas.":"8 caractères minimum.");
      return;
    }
    const client=supabaseService.getClient();
    if(!client){setError("Connexion Supabase indisponible.");setBusy(false);return;}
    try{
      const {error:verifyError}=await client.auth.verifyOtp({
        email:email.trim().toLowerCase(),
        token:code.trim(),
        type:"recovery"
      });
      if(verifyError) throw verifyError;
      const {error:updateError}=await client.auth.updateUser({password});
      if(updateError) throw updateError;
      setMessage("Votre mot de passe a été modifié. Vous pouvez maintenant vous connecter.");
      setCode("");setPassword("");setConfirm("");
      await client.auth.signOut();
      setStep("request");
    }catch(err){setError(err instanceof Error?err.message:"Code invalide ou expiré. Demandez un nouveau code.");}
    finally{setBusy(false);}
  };

  if(mode==="admin") return null;
  const alert=error
    ? <p role="alert" className="rounded-lg bg-rose-50 p-3 text-sm text-rose-700">{error}</p>
    : message ? <p role="status" className="rounded-lg bg-emerald-50 p-3 text-sm text-emerald-800">{message}</p> : null;

  return <div className="space-y-5">
    {step==="request" ? <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 space-y-3">
      <h3 className="font-bold text-slate-900 flex items-center gap-2"><Mail className="h-4 w-4"/>Réinitialiser mon mot de passe</h3>
      <p className="text-sm text-slate-600">Saisissez l’adresse e-mail associée à votre compte. Vous recevrez un code temporaire pour choisir un nouveau mot de passe.</p>
      {alert}
      <form onSubmit={requestReset} className="space-y-3">
        <input required type="email" autoComplete="email" inputMode="email" value={email} onChange={e=>setEmail(e.target.value)} placeholder="Votre adresse e-mail" className="w-full rounded-lg border border-slate-300 bg-white p-3 text-sm" readOnly={mode==="student"}/>
        <button disabled={busy || !email.trim()} className="w-full rounded-lg bg-[#072a3f] p-3 text-sm font-bold text-white disabled:opacity-60">{busy?<><Loader2 className="mr-2 inline h-4 w-4 animate-spin"/>Envoi…</>:"Envoyer le code par e-mail"}</button>
      </form>
    </div> : <div className="rounded-xl border border-slate-200 bg-white p-4 space-y-3">
      <h3 className="font-bold text-slate-900 flex items-center gap-2"><KeyRound className="h-4 w-4"/>Choisir un nouveau mot de passe</h3>
      <p className="text-sm text-slate-600">Un code a été envoyé à <strong>{email}</strong>. Saisissez-le ci-dessous, puis choisissez votre nouveau mot de passe.</p>
      {alert}
      <form onSubmit={finish} className="space-y-3">
        <input required inputMode="numeric" autoComplete="one-time-code" maxLength={8} value={code} onChange={e=>setCode(e.target.value.replace(/\s/g,""))} placeholder="Code reçu par e-mail" className="w-full rounded-lg border border-slate-300 p-3 font-mono tracking-widest"/>
        <input required minLength={8} type="password" autoComplete="new-password" value={password} onChange={e=>setPassword(e.target.value)} placeholder="Nouveau mot de passe (8 caractères min.)" className="w-full rounded-lg border border-slate-300 p-3 text-sm"/>
        <input required minLength={8} type="password" autoComplete="new-password" value={confirm} onChange={e=>setConfirm(e.target.value)} placeholder="Confirmer le mot de passe" className="w-full rounded-lg border border-slate-300 p-3 text-sm"/>
        <button disabled={busy} className="w-full rounded-lg bg-emerald-700 p-3 text-sm font-bold text-white disabled:opacity-60">{busy?"Validation…":"Enregistrer le nouveau mot de passe"}</button>
      </form>
      <button type="button" disabled={busy} onClick={()=>{setStep("request");setCode("");setPassword("");setConfirm("");setMessage("");setError("");}} className="text-sm font-semibold text-slate-600 underline">Renvoyer un code / changer d’adresse</button>
    </div>}
  </div>;
};
