let token="";const $=id=>document.getElementById(id);const api=async(path,method="GET",body)=>{const r=await fetch(path,{method,headers:{"Authorization":"Bearer "+token,"Content-Type":"application/json"},body:body===undefined?undefined:JSON.stringify(body),cache:"no-store"});let j={};try{j=await r.json()}catch{}if(!r.ok)throw Error(j.error||j.message||"درخواست ناموفق بود: "+r.status);return j};const msg=s=>$("message").textContent=s;const list=v=>v.split(",").map(x=>x.trim()).filter(Boolean);
async function refresh(){const [m,e,a]=await Promise.all([api("/api/owner/modules"),api("/api/owner/revenue-engines"),api("/api/owner/audit")]);$("modules").textContent=JSON.stringify(m.modules||[],null,2);$("engines").textContent=JSON.stringify(e.revenueEngines||[],null,2);$("audit").textContent=JSON.stringify(a.events||[],null,2)}
$("connect").onclick=async()=>{token=$("token").value.trim();try{const p=await api("/api/owner/profile");$("panel").classList.remove("hidden");msg("اتصال موفق: "+p.product+" — مالک "+p.ownerId);await refresh()}catch(e){$("panel").classList.add("hidden");msg(e.message)}};
$("disconnect").onclick=()=>{token="";$("token").value="";$("panel").classList.add("hidden");msg("اتصال قطع شد.")};
$("addModule").onclick=async()=>{try{await api("/api/owner/modules","POST",{module_key:$("moduleKey").value,name:$("moduleName").value,category:$("moduleCategory").value,description:$("moduleDescription").value,dependencies:list($("moduleDeps").value)});msg("ماژول به‌صورت پیش‌نویس ثبت شد.");await refresh()}catch(e){msg(e.message)}};
$("addEngine").onclick=async()=>{try{await api("/api/owner/revenue-engines","POST",{engine_key:$("engineKey").value,name:$("engineName").value,revenue_model:$("engineModel").value,pricing_unit:$("engineUnit").value,linked_module_keys:list($("engineLinks").value)});msg("موتور درآمدی به‌صورت پیش‌نویس ثبت شد.");await refresh()}catch(e){msg(e.message)}};
$("analyze").onclick=async()=>{try{$("ai").textContent=JSON.stringify(await api("/api/ai-command/analyze","POST",{}),null,2);await refresh()}catch(e){msg(e.message)}};
$("findings").onclick=async()=>{try{$("ai").textContent=JSON.stringify(await api("/api/ai-command/findings"),null,2)}catch(e){msg(e.message)}};

async function setStatus(kind){
 const isModule=kind==="module",key=$(isModule?"moduleStatusKey":"engineStatusKey").value.trim(),status=$(isModule?"moduleStatus":"engineStatus").value;
 if(!key){msg("شناسه را وارد کنید.");return;}
 if(status==="enabled"&&!window.confirm("فعال‌سازی این مورد را پس از بررسی کامل تأیید می‌کنید؟"))return;
 const route="/api/owner/"+(isModule?"modules/":"revenue-engines/")+encodeURIComponent(key);
 try{await api(route,"PATCH",{status,owner_approved:status==="enabled"});msg("وضعیت ثبت شد: "+key+" — "+status);await refresh();}
 catch(e){msg(e.message);}
}
$("setModuleStatus").onclick=()=>setStatus("module");
$("setEngineStatus").onclick=()=>setStatus("engine");
