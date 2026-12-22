const $ = id => document.getElementById(id);
const DB_NAME = "taf-runner-db", STORE = "runs";
let db, watchId = null, running = false, paused = false, startedAt = 0, elapsedBeforePause = 0;
let timer = null, points = [], totalMeters = 0, lastSplitKm = 0, lastSplitAt = 0, lastPosition = null, distanceAnchor = null;
let currentRunId = null;

function openDB() {
  return new Promise((resolve,reject) => {
    const req = indexedDB.open(DB_NAME,1);
    req.onupgradeneeded = () => req.result.createObjectStore(STORE,{keyPath:"id"});
    req.onsuccess = () => resolve(req.result); req.onerror = () => reject(req.error);
  });
}
function tx(mode="readonly"){ return db.transaction(STORE,mode).objectStore(STORE); }
function saveRun(run){ return new Promise((res,rej)=>{const r=tx("readwrite").put(run);r.onsuccess=()=>res();r.onerror=()=>rej(r.error);});}
function getRuns(){return new Promise((res,rej)=>{const r=tx().getAll();r.onsuccess=()=>res(r.result.sort((a,b)=>b.startedAt-a.startedAt));r.onerror=()=>rej(r.error);});}
function fmtTime(ms){let s=Math.floor(ms/1000),h=Math.floor(s/3600),m=Math.floor((s%3600)/60),ss=s%60;return [h,m,ss].map(n=>String(n).padStart(2,"0")).join(":");}
function fmtPace(ms,km){if(km<=0)return "--:-- /km";let s=Math.round(ms/1000/km);return `${String(Math.floor(s/60)).padStart(2,"0")}:${String(s%60).padStart(2,"0")} /km`;}
function currentElapsed(){return elapsedBeforePause+(running&&!paused?Date.now()-startedAt:0);}
function updateUI(){
  const elapsed=currentElapsed(), km=totalMeters/1000;
  $("distance").textContent=km.toFixed(2).replace(".",",");
  $("elapsed").textContent=fmtTime(elapsed); $("pace").textContent=fmtPace(elapsed,km);
  $("speed").textContent=km>0&&elapsed>0?(km/(elapsed/3600000)).toFixed(1).replace(".",",")+" km/h":"0,0 km/h";
  $("points").textContent=points.length;
}
function setStatus(msg){$("status").textContent=msg;}
function distance(a,b){const R=6371000,rad=x=>x*Math.PI/180,dLat=rad(b.latitude-a.latitude),dLon=rad(b.longitude-a.longitude);
  const x=Math.sin(dLat/2)**2+Math.cos(rad(a.latitude))*Math.cos(rad(b.latitude))*Math.sin(dLon/2)**2;
  return 2*R*Math.atan2(Math.sqrt(x),Math.sqrt(1-x));}
function onPosition(pos){
  const c=pos.coords, p={latitude:c.latitude,longitude:c.longitude,accuracy:c.accuracy,altitude:c.altitude,timestamp:pos.timestamp,speed:c.speed};
  $("gpsAccuracy").textContent=`Precisão: ${Math.round(c.accuracy)} m`;
  $("altitude").textContent=c.altitude==null?"--":`${Math.round(c.altitude)} m`;
  // Guarda todos os pontos brutos para auditoria, mas calcula distância com filtro
  // conservador contra deriva GPS. Só começa a medir com precisão <= 15 m.
  points.push(p);
  if(c.accuracy<=15){
    if(!distanceAnchor){
      distanceAnchor=p;
    } else {
      const delta=distance(distanceAnchor,p), dt=(p.timestamp-distanceAnchor.timestamp)/1000;
      // Exige deslocamento acumulado de 8 m para rejeitar oscilações observadas
      // no teste parado. Rejeita também velocidades impossíveis e leituras antigas.
      if(dt>0 && dt<=20 && delta>=8 && delta/dt<=7){
        totalMeters+=delta;
        distanceAnchor=p;
      } else if(dt>20){
        // Após uma lacuna longa, reancora sem inventar distância.
        distanceAnchor=p;
      }
    }
  }
  lastPosition=p; updateUI();
  const km=Math.floor(totalMeters/1000);
  if(km>lastSplitKm){
    const elapsed=currentElapsed(), splitMs=elapsed-lastSplitAt;
    $("split").textContent=`${km} km: ${fmtTime(splitMs)}`;
    lastSplitKm=km;lastSplitAt=elapsed;
  }
  setStatus("GPS registrando. Mantenha o aplicativo aberto durante a atividade.");
}
function onGeoError(err){
  const msgs={1:"Permissão de localização negada. Autorize o acesso à localização para o Safari e tente novamente.",2:"Sinal GPS indisponível. Tente em área aberta.",3:"Tempo esgotado aguardando GPS. Tente novamente em área aberta."};
  // Encerra a tentativa com erro: não deixa o cronômetro rodando nem salva treino vazio.
  if(watchId!==null)navigator.geolocation.clearWatch(watchId);
  watchId=null;
  if(timer)clearInterval(timer);
  timer=null; running=false; paused=false; elapsedBeforePause=0;
  resetControls();
  setStatus(msgs[err.code]||"Não foi possível obter a localização. A tentativa foi cancelada e nenhum treino foi salvo.");
}
function start(){
  if(!("geolocation" in navigator)){setStatus("Este navegador não oferece geolocalização.");return;}
  if(!window.isSecureContext){setStatus("GPS exige conexão segura HTTPS. Publique no GitHub Pages.");return;}
  if(running&&paused){paused=false;startedAt=Date.now();$("pause").textContent="Pausar";setStatus("Corrida retomada.");return;}
  points=[];totalMeters=0;lastSplitKm=0;lastSplitAt=0;lastPosition=null;distanceAnchor=null;elapsedBeforePause=0;
  startedAt=Date.now();running=true;paused=false;
  $("start").disabled=true;$("pause").disabled=false;$("finish").disabled=false;
  setStatus("Solicitando GPS… aguarde a primeira posição.");
  watchId=navigator.geolocation.watchPosition(onPosition,onGeoError,{enableHighAccuracy:true,maximumAge:0,timeout:20000});
  timer=setInterval(updateUI,500);
}
function pause(){
  if(!running)return;
  if(!paused){elapsedBeforePause+=Date.now()-startedAt;paused=true;if(watchId!==null)navigator.geolocation.clearWatch(watchId);watchId=null;$("pause").textContent="Retomar";setStatus("Corrida pausada.");}
  else {paused=false;startedAt=Date.now();watchId=navigator.geolocation.watchPosition(onPosition,onGeoError,{enableHighAccuracy:true,maximumAge:0,timeout:20000});$("pause").textContent="Pausar";setStatus("Corrida retomada.");}
  updateUI();
}
async function finish(){
  if(!running)return;
  const elapsed=currentElapsed(); if(watchId!==null)navigator.geolocation.clearWatch(watchId);
  if(timer)clearInterval(timer);timer=null;running=false;paused=false;
  if(points.length===0 || totalMeters<=0){
    resetControls();setStatus("Nenhum ponto GPS válido foi registrado. A atividade não foi salva.");return;
  }
  const run={id:crypto.randomUUID?crypto.randomUUID():String(Date.now()),startedAt:Date.now()-elapsed,elapsedMs:elapsed,distanceMeters:totalMeters,points,source:"GPS do aparelho",version:1};
  await saveRun(run); resetControls(); setStatus("Corrida salva neste aparelho. Exporte o relatório para compartilhar ou guardar backup.");
  await renderHistory();
}
function resetControls(){$("start").disabled=false;$("pause").disabled=true;$("finish").disabled=true;$("pause").textContent="Pausar";updateUI();}
function download(name,content,type){const blob=new Blob([content],{type}),url=URL.createObjectURL(blob),a=document.createElement("a");a.href=url;a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);}
function dateLabel(ts){return new Date(ts).toLocaleString("pt-BR");}
function exportJSON(run){download(`taf-runner-${new Date(run.startedAt).toISOString().slice(0,10)}.json`,JSON.stringify(run,null,2),"application/json");}
function exportCSV(run){
  const rows=[["timestamp","latitude","longitude","accuracy_m","altitude_m","speed_m_s"],...run.points.map(p=>[new Date(p.timestamp).toISOString(),p.latitude,p.longitude,p.accuracy,p.altitude??"",p.speed??""])];
  download(`taf-runner-gps-${run.id}.csv`,rows.map(r=>r.map(v=>`"${String(v).replaceAll('"','""')}"`).join(",")).join("\n"),"text/csv;charset=utf-8");
}
async function renderHistory(){
  const runs=await getRuns(),box=$("history");
  if(!runs.length){box.innerHTML='<p class="muted">Nenhuma corrida salva ainda.</p>';return;}
  box.innerHTML="";
  for(const r of runs){
    const el=document.createElement("article");el.className="history-item";
    const title=document.createElement("strong");title.textContent=`${(r.distanceMeters/1000).toFixed(2).replace(".",",")} km • ${fmtTime(r.elapsedMs)}`;
    const sub=document.createElement("div");sub.className="sub";sub.textContent=`${dateLabel(r.startedAt)} • ${fmtPace(r.elapsedMs,r.distanceMeters/1000)} • ${r.points.length} pontos GPS`;
    const j=document.createElement("button");j.textContent="JSON";j.onclick=()=>exportJSON(r);
    const c=document.createElement("button");c.textContent="CSV GPS";c.onclick=()=>exportCSV(r);
    el.append(title,sub,j,c);box.append(el);
  }
}
$("start").onclick=start;$("pause").onclick=pause;$("finish").onclick=finish;
$("exportAll").onclick=async()=>{const runs=await getRuns();download("taf-runner-historico.json",JSON.stringify(runs,null,2),"application/json");};
$("connection").textContent=navigator.onLine?"Online":"Offline";
addEventListener("online",()=>$("connection").textContent="Online");
addEventListener("offline",()=>$("connection").textContent="Offline");
if("serviceWorker" in navigator && location.protocol.startsWith("http"))navigator.serviceWorker.register("./sw.js").catch(()=>{});
openDB().then(async d=>{db=d;await renderHistory();}).catch(()=>setStatus("Não foi possível inicializar o armazenamento local."));
