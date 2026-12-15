'use strict';
const $=(s,e=document)=>e.querySelector(s),$$=(s,e=document)=>[...e.querySelectorAll(s)];
const E=s=>String(s??'').replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
const pad=n=>String(n).padStart(2,'0');
const day=t=>{const d=new Date(t);return d.getFullYear()+'-'+pad(d.getMonth()+1)+'-'+pad(d.getDate())};
const fmt=t=>new Date(t).toLocaleString('pt-BR',{dateStyle:'short',timeStyle:'short'});
const fmtD=t=>new Date(t).toLocaleDateString('pt-BR');
const monthName=t=>new Date(t).toLocaleDateString('pt-BR',{month:'long',year:'numeric'});
const WD=['Domingo','Segunda','Terça','Quarta','Quinta','Sexta','Sábado'];
const GROUPS=['Peito','Costas','Pernas','Ombros','Bíceps','Tríceps','Abdômen','Glúteos','Cardio','Outro'];
const MEAS=['Peso (kg)','Cintura (cm)','Braço (cm)','Peito (cm)','Perna (cm)','Outra…'];
const STORES=['photos','workouts','sessions','measures','notes','goals','albums','meta'];
const NAV=[['home','Início','M3 11l9-8 9 8v10H3z'],['photos','Minha evolução','M4 7h4l2-3h4l2 3h4v12H4zM12 16a3 3 0 100-6 3 3 0 000 6'],['workouts','Treinos','M6 8v8M18 8v8M3 10v4M21 10v4M6 12h12'],['measures','Medidas','M3 17l6-6 4 4 8-8'],['calendar','Calendário','M4 5h16v15H4zM4 10h16M8 3v4M16 3v4'],['diary','Diário','M6 3h12v18H6zM9 8h6M9 12h6'],['goals','Metas','M12 21a9 9 0 100-18 9 9 0 000 18zM12 16a4 4 0 100-8 4 4 0 000 8'],['settings','Configurações','M4 6h16M4 12h16M4 18h16']];
const S={pf:{},cal:new Date(),mt:'',q:'',nq:''};
let URLS=[];const url=b=>{const u=URL.createObjectURL(b);URLS.push(u);return u};
const toast=m=>{const t=$('#toast');t.textContent=m;t.className='show';clearTimeout(toast.t);toast.t=setTimeout(()=>t.className='',2600)};
const err=x=>{console.error(x);toast('Erro: '+(x.message||x))};
const empty=(t,m)=>`<div class="empty"><h2>${t}</h2><p>${m}</p></div>`;

/* ---------- IndexedDB (camada isolada: trocar por API de backend no futuro) ---------- */
const DB={db:null,
open(){return new Promise((res,rej)=>{const r=indexedDB.open('fittrack',1);
r.onupgradeneeded=()=>{for(const s of STORES)r.result.createObjectStore(s,{keyPath:'id',autoIncrement:s!=='meta'})};
r.onsuccess=()=>{this.db=r.result;res()};r.onerror=()=>rej(r.error)})},
tx(s,m,f){return new Promise((res,rej)=>{const t=this.db.transaction(s,m);const q=f(t.objectStore(s));t.oncomplete=()=>res(q.result);t.onerror=()=>rej(t.error);t.onabort=()=>rej(t.error)})},
all(s){return this.tx(s,'readonly',o=>o.getAll())},get(s,id){return this.tx(s,'readonly',o=>o.get(id))},
put(s,v){return this.tx(s,'readwrite',o=>o.put(v))},del(s,id){return this.tx(s,'readwrite',o=>o.delete(id))},clear(s){return this.tx(s,'readwrite',o=>o.clear())}};

/* ---------- utilidades ---------- */
async function shrink(file,max){const bm=await createImageBitmap(file);const s=Math.min(1,max/Math.max(bm.width,bm.height));
const c=document.createElement('canvas');c.width=Math.round(bm.width*s);c.height=Math.round(bm.height*s);c.getContext('2d').drawImage(bm,0,0,c.width,c.height);
return new Promise(r=>c.toBlob(r,'image/jpeg',.88))}
const b2d=b=>new Promise(r=>{const f=new FileReader();f.onload=()=>r(f.result);f.readAsDataURL(b)});
function open(html,cls=''){const d=$('#dlg');if(d.open)d.close();d.className=cls;d.innerHTML=html;d.showModal();return d}
function modal(title,fields,save,extra=''){
const inp=f=>f.o?`<select name="${f.n}">${f.o.map(o=>`<option ${o==f.v?'selected':''}>${E(o)}</option>`).join('')}</select>`:
f.t==='textarea'?`<textarea name="${f.n}" rows="4" ${f.r?'required':''}>${E(f.v)}</textarea>`:
`<input name="${f.n}" type="${f.t||'text'}" value="${E(f.v)}" ${f.r?'required':''} ${f.a||''}>`;
const d=open(`<form><h2>${title}</h2>${fields.map(f=>`<label>${f.l}${inp(f)}</label>`).join('')}${extra}<div class="row"><button type="button" class="ghost" data-act="close">Cancelar</button><button class="pri">Salvar</button></div></form>`);
$('form',d).onsubmit=async e=>{e.preventDefault();try{await save(Object.fromEntries(new FormData(e.target)),e.target);d.close()}catch(x){err(x)}}}
const del=async(s,id,msg)=>{if(!confirm(msg||'Excluir este registro? Esta ação não pode ser desfeita.'))return;await DB.del(s,id);toast('Excluído.');render()};
const gp=(g,se,ph)=>{const c=g.type==='Treinos realizados'?se.filter(s=>s.ts>=g.created).length:g.type==='Fotos registradas'?ph.filter(p=>p.ts>=g.created).length:+g.cur||0;return{c,pct:Math.min(100,Math.round(c/(+g.target||1)*100))}};
const goalHTML=(g,se,ph,act)=>{const{c,pct}=gp(g,se,ph);return `<div class="card"><div class="ph" style="margin:0"><div><b>${E(g.title)}</b><small>${g.type}</small></div>${act?`<div><button class="ic" data-act="editG" data-id="${g.id}" aria-label="Editar meta">✎</button><button class="ic" data-act="delG" data-id="${g.id}" aria-label="Excluir meta">✕</button></div>`:''}</div><div class="bar"><i style="width:${pct}%"></i></div><small>${c} de ${g.target} ${E(g.unit||'')} · ${pct}%</small></div>`};

/* ---------- gráficos SVG ---------- */
function line(pts){const W=320,H=140,p=26;const xs=pts.map(a=>a.x),ys=pts.map(a=>a.y);const x0=Math.min(...xs),x1=Math.max(...xs),y0=Math.min(...ys),y1=Math.max(...ys);
const X=v=>x1==x0?W/2:p+(v-x0)/(x1-x0)*(W-2*p),Y=v=>y1==y0?H/2:H-p-(v-y0)/(y1-y0)*(H-2*p);
return `<svg viewBox="0 0 ${W} ${H}" class="chart" role="img" aria-label="Gráfico de evolução"><polyline fill="none" stroke="var(--ac)" stroke-width="2" points="${pts.map(a=>X(a.x)+','+Y(a.y)).join(' ')}"/>${pts.map(a=>`<circle cx="${X(a.x)}" cy="${Y(a.y)}" r="5" fill="var(--ac)"><title>${E(a.t)}</title></circle>`).join('')}<text x="2" y="12" class="ct">${y1}</text><text x="2" y="${H-4}" class="ct">${y0}</text></svg>`}
function bars(v){const m=Math.max(1,...v.map(a=>a.n));return `<svg viewBox="0 0 300 120" class="chart" role="img" aria-label="Treinos por mês">${v.map((a,i)=>`<rect x="${i*50+10}" y="${90-a.n/m*80}" width="30" height="${Math.max(2,a.n/m*80)}" rx="6" fill="var(--ac)"><title>${a.n} treino(s)</title></rect><text x="${i*50+25}" y="108" text-anchor="middle" class="ct">${a.l}</text>`).join('')}</svg>`}

/* ---------- telas ---------- */
const V={
async home(){
const [ph,se,me,no,wk,gl,pr]=await Promise.all([...['photos','sessions','measures','notes','workouts','goals'].map(s=>DB.all(s)),DB.get('meta','profile')]);
const days=new Set([...ph,...se,...me,...no].map(a=>day(a.ts)));
let st=0,d=new Date();if(!days.has(day(d)))d.setDate(d.getDate()-1);while(days.has(day(d))){st++;d.setDate(d.getDate()-1)}
const now=Date.now(),mk=day(now).slice(0,7),ms=se.filter(s=>day(s.ts).slice(0,7)==mk).length;
const last=[...se].sort((a,b)=>b.ts-a.ts)[0],lp=[...ph].sort((a,b)=>b.ts-a.ts)[0];
let next='';for(let i=0;i<7&&!next;i++){const wd=(new Date().getDay()+i)%7,w=wk.find(w=>w.wd===wd);if(w)next=`${E(w.name)}<small>${i?i==1?'Amanhã':WD[wd]:'Hoje'}</small>`}
const mo=[];for(let i=5;i>=0;i--){const t=new Date();t.setDate(1);t.setMonth(t.getMonth()-i);const k=day(t).slice(0,7);mo.push({l:t.toLocaleDateString('pt-BR',{month:'short'}),n:se.filter(s=>day(s.ts).slice(0,7)==k).length})}
return `<header class="ph"><div><h1>Olá, ${E(pr?.name||'atleta')}</h1><small>${new Date().toLocaleDateString('pt-BR',{dateStyle:'full'})}</small></div><div class="row" style="margin:0"><button class="pri" data-act="addPhoto">+ Foto</button><a href="#workouts"><button>Registrar treino</button></a></div></header>
<section class="card hero"><div style="flex:1"><h2>Minha evolução</h2>${lp?`<small>Último registro em ${fmt(lp.ts)}</small>`:'<p class="mu">Adicione sua primeira foto para acompanhar a evolução.</p>'}<div class="row"><a href="#photos"><button>Abrir galeria</button></a></div></div>${lp?`<img src="${url(lp.thumb||lp.blob)}" alt="Foto mais recente">`:''}</section>
<div class="grid"><div class="card stat"><b>${se.length}</b>treinos realizados</div><div class="card stat"><b>${days.size}</b>dias registrados</div><div class="card stat"><b>${st}</b>dias seguidos</div><div class="card stat"><b>${ms}</b>treinos neste mês</div></div>
<div class="grid" style="margin-top:14px"><div class="card"><h2>Último treino</h2>${last?`${E(last.name)}<small>${fmt(last.ts)}</small>`:'<span class="mu">Nenhum treino ainda.</span>'}</div><div class="card"><h2>Próximo treino</h2>${next||'<span class="mu">Defina um dia da semana em uma ficha.</span>'}</div></div>
<section class="card" style="margin-top:14px"><h2>Treinos por mês</h2>${bars(mo)}</section>
<section><h2>Metas</h2>${gl.length?gl.slice(0,3).map(g=>goalHTML(g,se,ph)).join(''):empty('Sem metas','Crie metas na aba Metas.')}</section>`},

async photos(){
const all=(await DB.all('photos')).sort((a,b)=>b.ts-a.ts),al=await DB.all('albums'),f=S.pf;
const yrs=[...new Set(all.map(p=>new Date(p.ts).getFullYear()))];
const l=all.filter(p=>{const d=new Date(p.ts);return(!f.y||d.getFullYear()==f.y)&&(!f.m||d.getMonth()+1==f.m)&&(!f.a||p.album==f.a)&&(!f.from||day(p.ts)>=f.from)&&(!f.to||day(p.ts)<=f.to)});
const sel=(k,ph,o)=>`<select data-f="pf.${k}" aria-label="${ph}"><option value="">${ph}</option>${o.map(([v,t])=>`<option value="${E(v)}" ${f[k]==v?'selected':''}>${E(t)}</option>`).join('')}</select>`;
let g='',cur='';for(const p of l){const k=monthName(p.ts);if(k!=cur){if(cur)g+='</div>';g+=`<h3>${k}</h3><div class="pg">`;cur=k}
g+=`<button class="pi" data-act="view" data-id="${p.id}"><img loading="lazy" decoding="async" src="${url(p.thumb||p.blob)}" alt="Foto de ${fmtD(p.ts)}"><span>${fmtD(p.ts)}</span></button>`}
if(cur)g+='</div>';
return `<header class="ph"><div><h1>Minha evolução</h1><small>${all.length} registro(s) · ${new Set(all.map(p=>day(p.ts))).size} dia(s)</small></div><div class="row" style="margin:0"><button class="pri" data-act="addPhoto">+ Adicionar foto</button><button data-act="compare">Comparar evolução</button><button class="ghost" data-act="newAlbum">Novo álbum</button></div></header>
${all.length?`<div class="filters">${sel('y','Ano',yrs.map(y=>[y,y]))}${sel('m','Mês',Array.from({length:12},(_,i)=>[i+1,new Date(2000,i).toLocaleDateString('pt-BR',{month:'long'})]))}${sel('a','Álbum',al.map(a=>[a.name,a.name]))}<input type="date" data-f="pf.from" value="${f.from||''}" aria-label="De"><input type="date" data-f="pf.to" value="${f.to||''}" aria-label="Até"></div>
${l.length?g:empty('Nada neste filtro','Ajuste ou limpe os filtros.')}`:empty('Sua linha do tempo começa aqui','Tire uma foto ou escolha uma da galeria. Cada registro fica salvo com data e hora, sem substituir os anteriores.')}`},

async workouts(){
const wk=await DB.all('workouts'),se=(await DB.all('sessions')).sort((a,b)=>b.ts-a.ts),q=S.q.toLowerCase();
const cards=wk.map(w=>{const ex=w.ex.filter(e=>!q||(e.name+e.group).toLowerCase().includes(q));if(q&&!ex.length)return'';
return `<section class="card"><div class="ph" style="margin:0"><h2>${E(w.name)}</h2><small>${w.wd!==''?WD[w.wd]:''}</small></div>${ex.map(e=>`<div class="ex"><div><b>${E(e.name)}</b><small>${E(e.group)} · ${E(e.sets)}×${E(e.reps)} · ${e.load||0} kg · descanso ${e.rest||0}s</small>${e.note?`<small>${E(e.note)}</small>`:''}</div><button class="ic" data-act="editE" data-w="${w.id}" data-e="${e.id}" aria-label="Editar exercício">✎</button><button class="ic" data-act="delE" data-w="${w.id}" data-e="${e.id}" aria-label="Excluir exercício">✕</button></div>`).join('')||'<p class="mu">Sem exercícios. Adicione o primeiro.</p>'}
<div class="row"><button class="pri" data-act="start" data-w="${w.id}">Iniciar treino</button><button data-act="addE" data-w="${w.id}">+ Exercício</button><button class="ghost" data-act="editW" data-w="${w.id}">Editar ficha</button><button class="ghost" data-act="delW" data-w="${w.id}">Excluir</button></div></section>`}).join('');
return `<header class="ph"><h1>Treinos</h1><button class="pri" data-act="newW">Nova ficha</button></header>
<input class="search" data-f="q" placeholder="Pesquisar exercício ou grupo muscular" value="${E(S.q)}" aria-label="Pesquisar exercícios">
${wk.length?cards||empty('Nenhum exercício encontrado','Tente outro termo.'):empty('Nenhuma ficha criada','Crie sua primeira ficha e adicione exercícios.')}
<h2 style="margin-top:24px">Histórico</h2>${se.length?se.map(s=>`<div class="card ex"><div><b>${E(s.name)}</b><small>${fmt(s.ts)} · ${s.ex.filter(e=>e.done).length}/${s.ex.length} concluídos</small><small>${s.ex.filter(e=>e.done).map(e=>E(e.name)+' '+e.load+' kg').join(', ')}</small></div><button class="ic" data-act="delS" data-id="${s.id}" aria-label="Excluir sessão">✕</button></div>`).join(''):empty('Sem sessões','Ao finalizar um treino, ele aparece aqui.')}`},

async measures(){
const ms=(await DB.all('measures')).sort((a,b)=>a.ts-b.ts),types=[...new Set(ms.map(m=>m.type))],t=types.includes(S.mt)?S.mt:types[0];
return `<header class="ph"><h1>Medidas</h1><button class="pri" data-act="addM">Novo registro</button></header>
${ms.length?`<div class="chips">${types.map(x=>`<button class="${x==t?'on':''}" data-act="mt" data-t="${E(x)}">${E(x)}</button>`).join('')}</div>
<section class="card"><h2>${E(t)}</h2>${line(ms.filter(m=>m.type==t).map(m=>({x:m.ts,y:m.v,t:fmtD(m.ts)+': '+m.v})))}</section>
${[...ms].reverse().map(m=>`<div class="card ex"><div><b>${E(m.type)}: ${m.v}</b><small>${fmtD(m.ts)}</small></div><button class="ic" data-act="delM" data-id="${m.id}" aria-label="Excluir">✕</button></div>`).join('')}`:empty('Nenhuma medida registrada','Registre peso ou medidas corporais. Os gráficos usam apenas os valores que você inserir.')}`},

async calendar(){
const [ph,se,rest]=await Promise.all([DB.all('photos'),DB.all('sessions'),DB.get('meta','rest')]);
const c=S.cal,y=c.getFullYear(),m=c.getMonth(),first=new Date(y,m,1).getDay(),n=new Date(y,m+1,0).getDate();
const R=new Set(rest?.days||[]),W=new Set(se.map(s=>day(s.ts))),P=new Set(ph.map(p=>day(p.ts)));
let cells='';for(let i=0;i<first;i++)cells+='<i></i>';
for(let d=1;d<=n;d++){const k=`${y}-${pad(m+1)}-${pad(d)}`;cells+=`<button class="dy${k===day(Date.now())?' today':''}" data-act="day" data-d="${k}" aria-label="Dia ${d}"><span>${d}</span><em>${W.has(k)?'<u class="w"></u>':''}${P.has(k)?'<u class="p"></u>':''}${R.has(k)?'<u class="r"></u>':''}</em></button>`}
return `<header class="ph"><h1>Calendário</h1><div class="row" style="margin:0"><button data-act="cm" data-n="-1" aria-label="Mês anterior">‹</button><b style="padding:10px;text-transform:capitalize">${monthName(c)}</b><button data-act="cm" data-n="1" aria-label="Próximo mês">›</button></div></header>
<section class="card"><div class="cal">${WD.map(w=>`<small>${w.slice(0,3)}</small>`).join('')}${cells}</div><div class="row"><small><u class="w" style="display:inline-block"></u> Treino</small><small><u class="p" style="display:inline-block"></u> Foto</small><small><u class="r" style="display:inline-block"></u> Descanso planejado</small></div></section>`},

async diary(){
const no=(await DB.all('notes')).sort((a,b)=>b.ts-a.ts),q=S.nq.toLowerCase(),l=no.filter(n=>n.text.toLowerCase().includes(q));
return `<header class="ph"><h1>Diário</h1><button class="pri" data-act="addN">Nova anotação</button></header>
<input class="search" data-f="nq" placeholder="Pesquisar anotações" value="${E(S.nq)}" aria-label="Pesquisar anotações">
${l.length?l.map(n=>`<div class="card"><small>${fmt(n.ts)}</small><p style="white-space:pre-wrap">${E(n.text)}</p><button class="ic" data-act="editN" data-id="${n.id}" aria-label="Editar">✎</button><button class="ic" data-act="delN" data-id="${n.id}" aria-label="Excluir">✕</button></div>`).join(''):empty(no.length?'Nada encontrado':'Diário vazio','Escreva como foi o treino, dificuldades e conquistas.')}`},

async goals(){
const [gl,se,ph]=await Promise.all([DB.all('goals'),DB.all('sessions'),DB.all('photos')]);
return `<header class="ph"><h1>Metas</h1><button class="pri" data-act="addG">Nova meta</button></header>${gl.length?gl.map(g=>goalHTML(g,se,ph,1)).join(''):empty('Nenhuma meta','Defina metas de treinos, fotos ou algo que você queira acompanhar manualmente.')}`},

async settings(){
const [pr,ph]=await Promise.all([DB.get('meta','profile'),DB.all('photos')]);const est=await navigator.storage?.estimate?.().catch(()=>0);
return `<header class="ph"><h1>Configurações</h1></header>
<form class="card" data-form="profile"><h2>Perfil</h2>${pr?.avatar?`<img class="avatar" src="${pr.avatar}" alt="Foto de perfil">`:''}<label>Foto de perfil<input type="file" name="av" accept="image/*"></label><label>Nome<input name="name" value="${E(pr?.name)}"></label><label>Início do acompanhamento<input type="date" name="start" value="${E(pr?.start)}"></label><label>Tema<select name="theme"><option value="dark" ${pr?.theme!=='light'?'selected':''}>Escuro</option><option value="light" ${pr?.theme==='light'?'selected':''}>Claro</option></select></label><button class="pri">Salvar perfil</button></form>
<section class="card"><h2>Dados e backup</h2><p class="mu">Tudo fica salvo apenas neste dispositivo. Faça backups com frequência.${est?.usage?` Espaço usado: ${(est.usage/1048576).toFixed(1)} MB.`:''}</p><div class="row"><button class="pri" data-act="export">Exportar backup completo</button></div><label style="margin-top:12px">Restaurar backup (.json)<input type="file" accept=".json,application/json" data-restore></label></section>
<section class="card"><h2>Fotografias</h2><p class="mu">${ph.length} foto(s) armazenada(s).</p><button class="danger" data-act="wipePhotos">Excluir todas as fotos</button></section>
<section class="card danger"><h2>Zona de risco</h2><p class="mu">Apaga todos os dados do app neste dispositivo.</p><button data-act="wipeAll">Apagar tudo</button></section>`}};

/* ---------- ações ---------- */
const A={
close:()=>$('#dlg').close(),
cm:d=>{S.cal=new Date(S.cal.getFullYear(),S.cal.getMonth()+ +d.n,1);return render()},
mt:d=>{S.mt=d.t;return render()},
async addPhoto(){const al=(await DB.all('albums')).map(a=>a.name);
modal('Adicionar foto',[{n:'desc',l:'Descrição (opcional)',t:'textarea'},{n:'album',l:'Álbum',o:['Sem álbum',...al]}],async(f,form)=>{
const files=[...form.elements.g.files,...form.elements.c.files].filter(x=>x.type.startsWith('image/'));if(!files.length)throw new Error('Selecione ou tire uma foto.');
let i=0;for(const file of files){await DB.put('photos',{ts:Date.now()+i++,blob:await shrink(file,1600),thumb:await shrink(file,400),desc:f.desc.trim(),album:f.album==='Sem álbum'?'':f.album})}
toast(files.length+' foto(s) salva(s).');render()},
`<label>Galeria<input type="file" name="g" accept="image/*" multiple></label><label>Câmera<input type="file" name="c" accept="image/*" capture="environment"></label>`)},
newAlbum:()=>modal('Novo álbum',[{n:'name',l:'Nome',r:1}],async f=>{await DB.put('albums',{name:f.name.trim()});toast('Álbum criado.')}),
async view(d){const p=await DB.get('photos',+d.id);open(`<img class="big" src="${url(p.blob)}" alt="Foto de ${fmtD(p.ts)}"><p><b>${fmt(p.ts)}</b>${p.album?' · '+E(p.album):''}</p><p>${E(p.desc)||'<span class="mu">Sem descrição</span>'}</p><div class="row"><button class="ghost" data-act="close">Fechar</button><button data-act="editP" data-id="${p.id}">Editar</button><button class="danger" data-act="delP" data-id="${p.id}">Excluir</button></div>`,'wide')},
async editP(d){const p=await DB.get('photos',+d.id),al=(await DB.all('albums')).map(a=>a.name);
modal('Editar foto',[{n:'desc',l:'Descrição',t:'textarea',v:p.desc},{n:'album',l:'Álbum',o:['Sem álbum',...al],v:p.album||'Sem álbum'}],async f=>{p.desc=f.desc.trim();p.album=f.album==='Sem álbum'?'':f.album;await DB.put('photos',p);toast('Foto atualizada.');render()})},
delP:d=>{$('#dlg').close();return del('photos',+d.id,'Excluir esta foto permanentemente?')},
async compare(){const ps=(await DB.all('photos')).sort((a,b)=>a.ts-b.ts);if(ps.length<2)return toast('Adicione ao menos 2 fotos para comparar.');
const opt=i=>ps.map((p,k)=>`<option value="${p.id}" ${k===i?'selected':''}>${fmt(p.ts)}</option>`).join('');
const side=(i)=>`<div class="cs"><select aria-label="Foto">${opt(i)}</select><div class="cv"><img alt="Foto selecionada"></div><label>Zoom<input type="range" min="100" max="300" value="100" data-t="z"></label><label>Horizontal<input type="range" min="-100" max="100" value="0" data-t="x"></label><label>Vertical<input type="range" min="-100" max="100" value="0" data-t="y"></label></div>`;
const d=open(`<h2>Comparar evolução</h2><div class="cmp">${side(0)}${side(ps.length-1)}</div><div class="row"><button class="pri" data-act="close">Fechar</button></div>`,'wide');
const src=s=>{$('img',s).src=url(ps.find(p=>p.id==$('select',s).value).blob)},tf=s=>{const v=t=>$(`[data-t=${t}]`,s).value;$('img',s).style.transform=`translate(${v('x')}%,${v('y')}%) scale(${v('z')/100})`};
$$('.cs',d).forEach(s=>{src(s);s.oninput=e=>{if(e.target.tagName==='SELECT')src(s);tf(s)}})},
newW:()=>A.formW(),editW:async d=>A.formW(await DB.get('workouts',+d.w)),
formW(w){modal(w?'Editar ficha':'Nova ficha',[{n:'name',l:'Nome da ficha',v:w?.name,r:1},{n:'wd',l:'Dia da semana',o:['Sem dia fixo',...WD],v:w&&w.wd!==''?WD[w.wd]:'Sem dia fixo'}],async f=>{const o=w||{ex:[]};o.name=f.name.trim();o.wd=f.wd==='Sem dia fixo'?'':WD.indexOf(f.wd);await DB.put('workouts',o);toast('Ficha salva.');render()})},
delW:d=>del('workouts',+d.w,'Excluir esta ficha e seus exercícios?'),
addE:d=>A.formE(+d.w),editE:d=>A.formE(+d.w,+d.e),
async formE(wid,eid){const w=await DB.get('workouts',wid),e=w.ex.find(x=>x.id===eid)||{};
modal(eid?'Editar exercício':'Novo exercício',[{n:'name',l:'Nome',v:e.name,r:1},{n:'group',l:'Grupo muscular',o:GROUPS,v:e.group},{n:'sets',l:'Séries',t:'number',v:e.sets||3,r:1,a:'min=1'},{n:'reps',l:'Repetições',v:e.reps||'10',r:1},{n:'load',l:'Carga (kg)',t:'number',v:e.load??0,a:'step=any min=0'},{n:'rest',l:'Descanso (segundos)',t:'number',v:e.rest??60,a:'min=0'},{n:'note',l:'Observações',t:'textarea',v:e.note}],async f=>{
const o={id:e.id||Date.now(),name:f.name.trim(),group:f.group,sets:f.sets,reps:f.reps,load:+f.load||0,rest:+f.rest||0,note:f.note.trim()};
if(eid)w.ex[w.ex.findIndex(x=>x.id===eid)]=o;else w.ex.push(o);await DB.put('workouts',w);toast('Exercício salvo.');render()})},
async delE(d){if(!confirm('Excluir este exercício?'))return;const w=await DB.get('workouts',+d.w);w.ex=w.ex.filter(x=>x.id!==+d.e);await DB.put('workouts',w);render()},
async start(d){const w=await DB.get('workouts',+d.w);if(!w.ex.length)return toast('Adicione exercícios antes de iniciar.');
const dl=open(`<form><h2>${E(w.name)}</h2>${w.ex.map((e,i)=>`<div class="ex"><label class="chk"><input type="checkbox" name="d${i}"><span><b>${E(e.name)}</b><small>${E(e.sets)}×${E(e.reps)} · descanso ${e.rest||0}s</small></span></label><input type="number" step="any" min="0" name="l${i}" value="${e.load||0}" aria-label="Carga em kg"></div>`).join('')}<div class="row"><button type="button" class="ghost" data-act="close">Cancelar</button><button class="pri">Finalizar treino</button></div></form>`);
$('form',dl).onsubmit=async ev=>{ev.preventDefault();try{const f=new FormData(ev.target);
await DB.put('sessions',{ts:Date.now(),wid:w.id,name:w.name,ex:w.ex.map((e,i)=>({name:e.name,group:e.group,sets:e.sets,reps:e.reps,load:+f.get('l'+i)||0,done:f.has('d'+i)}))});dl.close();toast('Treino salvo.');render()}catch(x){err(x)}}},
delS:d=>del('sessions',+d.id),
addM:()=>modal('Novo registro',[{n:'type',l:'Medida',o:MEAS},{n:'custom',l:'Nome (se "Outra…")'},{n:'v',l:'Valor',t:'number',r:1,a:'step=any'},{n:'date',l:'Data',t:'date',v:day(Date.now()),r:1}],async f=>{
const type=f.type==='Outra…'?f.custom.trim():f.type;if(!type)throw new Error('Informe o nome da medida.');
await DB.put('measures',{type,v:+f.v,ts:new Date(f.date+'T12:00').getTime()});S.mt=type;toast('Medida salva.');render()}),
delM:d=>del('measures',+d.id),
async day(d){const k=d.d,[ph,se,no,rest]=await Promise.all([DB.all('photos'),DB.all('sessions'),DB.all('notes'),DB.get('meta','rest')]);
const P=ph.filter(p=>day(p.ts)==k),W=se.filter(s=>day(s.ts)==k),N=no.filter(n=>day(n.ts)==k),isR=rest?.days?.includes(k);
open(`<h2>${fmtD(k+'T12:00')}</h2>${isR?'<p class="mu">Dia de descanso planejado.</p>':''}${W.map(s=>`<p><b>${E(s.name)}</b><small>${s.ex.filter(e=>e.done).length}/${s.ex.length} exercícios</small></p>`).join('')}${P.length?`<div class="pg">${P.map(p=>`<button class="pi" data-act="view" data-id="${p.id}"><img src="${url(p.thumb||p.blob)}" alt="Foto"></button>`).join('')}</div>`:''}${N.map(n=>`<p style="white-space:pre-wrap">${E(n.text)}</p>`).join('')}${!(P.length+W.length+N.length)?'<p class="mu">Sem registros neste dia.</p>':''}<div class="row"><button class="ghost" data-act="close">Fechar</button><button data-act="rest" data-d="${k}">${isR?'Remover descanso':'Marcar descanso'}</button></div>`)},
async rest(d){const r=(await DB.get('meta','rest'))||{id:'rest',days:[]};r.days=r.days.includes(d.d)?r.days.filter(x=>x!==d.d):[...r.days,d.d];await DB.put('meta',r);$('#dlg').close();render()},
addN:()=>A.formN(),editN:async d=>A.formN(await DB.get('notes',+d.id)),
formN(n){modal(n?'Editar anotação':'Nova anotação',[{n:'text',l:'Anotação',t:'textarea',v:n?.text,r:1}],async f=>{const o=n||{ts:Date.now()};o.text=f.text.trim();await DB.put('notes',o);toast('Anotação salva.');render()})},
delN:d=>del('notes',+d.id),
addG:()=>A.formG(),editG:async d=>A.formG(await DB.get('goals',+d.id)),
formG(g){modal(g?'Editar meta':'Nova meta',[{n:'title',l:'Título',v:g?.title,r:1},{n:'type',l:'Tipo',o:['Treinos realizados','Fotos registradas','Manual'],v:g?.type},{n:'target',l:'Objetivo (quantidade)',t:'number',v:g?.target,r:1,a:'min=1 step=any'},{n:'cur',l:'Atual (só para meta manual)',t:'number',v:g?.cur||0,a:'step=any'},{n:'unit',l:'Unidade (opcional)',v:g?.unit}],async f=>{
await DB.put('goals',{...(g||{created:Date.now()}),title:f.title.trim(),type:f.type,target:+f.target,cur:+f.cur||0,unit:f.unit.trim()});toast('Meta salva.');render()})},
delG:d=>del('goals',+d.id),
async export(){const out={app:'fittrack',v:1,at:Date.now(),data:{}};
for(const s of STORES){let a=await DB.all(s);if(s==='photos')a=await Promise.all(a.map(async p=>({...p,blob:await b2d(p.blob),thumb:p.thumb&&await b2d(p.thumb)})));out.data[s]=a}
const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([JSON.stringify(out)],{type:'application/json'}));a.download=`fittrack-backup-${day(Date.now())}.json`;a.click();toast('Backup exportado.')},
async wipePhotos(){if(confirm('Excluir TODAS as fotos? Exporte um backup antes.')){await DB.clear('photos');toast('Fotos excluídas.');render()}},
async wipeAll(){if(prompt('Isso apaga tudo. Digite APAGAR para confirmar.')==='APAGAR'){for(const s of STORES)await DB.clear(s);toast('Dados apagados.');render()}}};

const F={async profile(e){const f=new FormData(e.target),old=(await DB.get('meta','profile'))||{id:'profile'},av=f.get('av');
if(av&&av.size)old.avatar=await b2d(await shrink(av,256));old.name=f.get('name').trim();old.start=f.get('start');old.theme=f.get('theme');
await DB.put('meta',old);document.documentElement.dataset.theme=old.theme;toast('Perfil salvo.');render()}};

/* ---------- eventos ---------- */
document.addEventListener('click',e=>{const b=e.target.closest('[data-act]');if(b)Promise.resolve().then(()=>A[b.dataset.act](b.dataset)).catch(err)});
document.addEventListener('submit',e=>{const f=e.target.dataset?.form;if(f){e.preventDefault();F[f](e).catch(err)}});
document.addEventListener('input',e=>{const k=e.target.dataset?.f;if(!k)return;
if(k.startsWith('pf.'))S.pf[k.slice(3)]=e.target.value;else S[k]=e.target.value;
render().then(()=>{const el=$(`[data-f="${k}"]`);if(el&&el.type==='text'||el&&el.type==='search'||el&&el.classList.contains('search')){el.focus();el.setSelectionRange?.(1e6,1e6)}})});
document.addEventListener('change',async e=>{if(!e.target.dataset?.restore)return;const file=e.target.files[0];if(!file)return;
try{const j=JSON.parse(await file.text());if(j.app!=='fittrack'||!j.data)throw new Error('Arquivo de backup inválido.');
if(!confirm('Restaurar substitui os dados atuais por este backup. Continuar?'))return;
for(const s of STORES){await DB.clear(s);for(let r of j.data[s]||[]){if(s==='photos'){r={...r,blob:await(await fetch(r.blob)).blob()};if(r.thumb)r.thumb=await(await fetch(r.thumb)).blob()}await DB.put(s,r)}}
toast('Backup restaurado.');await init()}catch(x){err(x)}});
window.addEventListener('hashchange',()=>{render();$('#view').focus()});

async function render(){URLS.forEach(u=>URL.revokeObjectURL(u));URLS=[];const v=location.hash.slice(1),k=V[v]?v:'home';
$$('#nav a').forEach(a=>a.setAttribute('aria-current',a.dataset.v===k?'page':'false'));
try{$('#view').innerHTML=await V[k]()}catch(x){console.error(x);$('#view').innerHTML=empty('Algo deu errado',E(x.message))}}
async function init(){
$('#nav').innerHTML='<b class="logo">FIT<span>TRACK</span></b>'+NAV.map(([k,l,p])=>`<a href="#${k}" data-v="${k}" title="${l}"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="${p}"/></svg><span>${l}</span></a>`).join('');
try{if(!DB.db)await DB.open();const pr=await DB.get('meta','profile');if(pr?.theme)document.documentElement.dataset.theme=pr.theme;navigator.storage?.persist?.()}
catch(x){$('#view').innerHTML=empty('Armazenamento indisponível','Seu navegador bloqueou o IndexedDB (modo privado?). Abra o app em uma janela normal.');return}
render()}
if('serviceWorker'in navigator&&location.protocol.startsWith('http'))navigator.serviceWorker.register('sw.js').catch(()=>{});
init();
