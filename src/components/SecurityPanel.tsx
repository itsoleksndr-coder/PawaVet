import { useState } from "react";
import { request } from "../api-client";
type Snapshot = { generatedAt: string; aiTriage: string; findings: {code: string; severity: string; description: string; recommendation: string}[] };
export function SecurityPanel() {
  const [snapshot,setSnapshot]=useState<Snapshot|null>(null);
  const [answer,setAnswer]=useState("");
  const [error,setError]=useState("");
  const [busy,setBusy]=useState(false);
  async function run(triage=false) {
    setBusy(true); setError(""); setAnswer("");
    try {
      if(triage){const r=await request<{snapshot:Snapshot; recommendation:string}>("/api/security/agent/triage","POST",{},20000);setSnapshot(r.snapshot);setAnswer(r.recommendation);}
      else setSnapshot(await request<Snapshot>("/api/security/agent/status"));
    } catch(e){setError(e instanceof Error?e.message:"Security check unavailable.");} finally{setBusy(false);}
  }
  return <section className="space-y-4"><h2 className="text-2xl font-bold">Security monitor</h2><p>Read-only, on-demand checks. This is not continuous monitoring or proof of an intrusion.</p><div className="flex flex-wrap gap-3"><button disabled={busy} onClick={()=>void run()} className="rounded bg-teal-700 px-4 py-2">Run security check</button><button disabled={busy||snapshot?.aiTriage!=="available"} onClick={()=>void run(true)} className="rounded bg-slate-700 px-4 py-2">AI triage</button></div>{error&&<p role="alert">{error}</p>}{snapshot&&<div aria-live="polite"><p>Checked: {snapshot.generatedAt}</p>{snapshot.findings.length===0?<p>No findings in the checked signals.</p>:snapshot.findings.map(f=><article key={f.code} className="p-3 border border-slate-700 rounded"><strong>{f.severity}: {f.code}</strong><p>{f.description}</p><p>{f.recommendation}</p></article>)}</div>}{answer&&<p className="whitespace-pre-wrap">{answer}</p>}</section>;
}
