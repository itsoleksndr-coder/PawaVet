import React,{useEffect,useState} from "react";
import {request} from "../api-client";
import {useData} from "../context/DataContext";
type Task={id:string;pet_id:string;title:string;due_date:string;completed:boolean};
export function OwnerCarePanel(){
 const {pets}=useData();
 const [tasks,setTasks]=useState<Task[]>([]);
 const [active,setActive]=useState(false);
 const [error,setError]=useState("");
 const [busy,setBusy]=useState(false);
 async function refresh(){
  try{
   const [care,billing]=await Promise.all([request<{tasks:Task[]}>("/api/owner/care"),request<{active:boolean}>("/api/billing/status")]);
   setTasks(care.tasks);setActive(billing.active);setError("");
  }catch(e){setError(e instanceof Error?e.message:"Unable to load care plan.");}
 }
 useEffect(()=>{void refresh()},[]);
 async function act(fn:()=>Promise<unknown>){setBusy(true);try{await fn();await refresh();}catch(e){setError(e instanceof Error?e.message:"Unable to save.");}finally{setBusy(false);}}
 return <section className="p-6 bg-slate-900 rounded-2xl space-y-4">
  <h2 className="text-2xl font-bold">PawaVet Plus · Care calendar</h2>
  <p>Organize your own vaccination, grooming, medication refill and wellness dates. These are personal notes, not veterinary recommendations or automatic notifications.</p>
  {!active && <p className="text-amber-300">Active $4.99 monthly subscription required to add or complete tasks. Existing tasks remain readable. Open Subscription to manage your plan.</p>}
  {error&&<p role="alert" className="text-rose-300">{error}</p>}
  <form className="grid gap-3" onSubmit={e=>{e.preventDefault();const form=e.currentTarget;const f=new FormData(form);void act(async()=>{await request("/api/owner/care","POST",{petId:String(f.get("petId")),title:String(f.get("title")),dueDate:String(f.get("dueDate"))});form.reset();});}}>
   <label>Pet<select name="petId" required className="block w-full bg-slate-950 p-2"><option value="">Choose pet</option>{pets.map(p=><option key={p.id} value={p.id}>{p.name}</option>)}</select></label>
   <label>Care task<input name="title" required maxLength={200} className="block w-full bg-slate-950 p-2"/></label>
   <label>Due date<input name="dueDate" type="date" required className="block w-full bg-slate-950 p-2"/></label>
   <button disabled={busy||!active||!pets.length} className="p-2 rounded bg-teal-600 disabled:opacity-50">Add care task</button>
  </form>
  <ul className="space-y-2">{tasks.map(t=><li key={t.id} className="p-3 rounded bg-slate-950 flex gap-3 items-center"><input aria-label={"Complete "+t.title} type="checkbox" checked={t.completed} disabled={!active||busy} onChange={e=>{const completed=e.target.checked;void act(()=>request("/api/owner/care/"+t.id,"PATCH",{completed}));}}/><span>{pets.find(p=>p.id===t.pet_id)?.name||"Pet"} · {t.title} · {String(t.due_date).slice(0,10)}</span></li>)}</ul>
  <button onClick={()=>void refresh()} className="underline">Refresh</button>
 </section>;
}
