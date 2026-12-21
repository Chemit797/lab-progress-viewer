'use strict';
(() => {
const el=id=>document.getElementById(id);
const h=x=>String(x??'—').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const compact=x=>Array.isArray(x)?x.join('、'):x&&typeof x==='object'?JSON.stringify(x):x;
const num=x=>x!==''&&x!==null&&x!==undefined&&Number.isFinite(+x)&&typeof x!=='boolean';
const fmt=(x,n=4)=>num(x)?Number(x).toFixed(n):'—';
const pct=x=>num(x)?(+x*100).toFixed(0)+'%':'—';
const pill=(s,c='')=>'<span class="pill '+c+'">'+h(s)+'</span>';
const action=(k,v,label,cls='')=>'<button class="'+cls+'" data-'+k+'="'+h(v)+'">'+h(label)+'</button>';
const blank=x=>'<div class="blank">'+h(x)+'</div>';
const section=(a,b,c='')=>'<section><div class="bar"><h2>'+h(a)+'</h2>'+c+'</div>'+b+'</section>';
const stamp=t=>t&&isFinite(Date.parse(t))?new Date(t).toLocaleString('zh-CN',{month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',hour12:false}):'—';
const labels={home:'总览',tasks:'研究地图',experiments:'实验对比',validation:'验证中心',submissions:'提交记录',assets:'数据资产',knowledge:'研究记忆'};
const phases={opening:'开赛准备',explore:'探索比较',improve:'组合优化',final:'终选准备',review:'赛后复盘'};
const status={backlog:'待认领',in_progress:'进行中',blocked:'受阻',dead_end:'已证伪',done:'已完成',promising:'有潜力',active:'有效',superseded:'被替代',keep:'保留观察',promote:'进入融合池',discard:'放弃',promote_champion:'当前采用',keep_for_ensemble:'融合备选',reject_overfit:'退回'};
const colors={in_progress:'info',blocked:'warn',dead_end:'bad',done:'ok',promising:'ok',promote:'ok',discard:'bad',promote_champion:'ok',keep_for_ensemble:'info',reject_overfit:'bad'};
const tag=x=>pill(status[x]||x||'未登记',colors[x]||'');
let data,mode='connect',page='home',term='',filter='',order='a',asc=false,userPhase='auto',details=[],syncing=false,live=null,file=null,cfg={},tabIds=[],lastMark='';
function link(x,label='核对原件 ↗'){
 if(!x||!/^https:\/\/github\.com\/[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+\//.test(x))return '';
 return '<a href="'+h(x)+'" target="_blank" rel="noreferrer noopener">'+h(label)+'</a>'
}
const lane=r=>r.conflict?pill('版本冲突','bad'):r.lane==='draft'?pill('草稿 PR #'+r.pr,'warn'):r.lane==='pr'?pill('待合并 #'+r.pr,'info'):r.lane==='branch'?pill('工作分支','info'):pill('已合并','ok');
function table(head,body,empty,style=''){
 if(!body.length)return blank(empty||'还没有符合条件的记录。');
 const cell=(v,i,kind)=>'<'+kind+' class="'+(head[i][1]||'')+'">'+v+'</'+kind+'>';
 return '<div class="gridtable '+h(style)+'"><table><thead><tr>'+head.map(([s],i)=>cell(s,i,'th')).join('')+'</tr></thead><tbody>'+body.map(r=>'<tr>'+r.map((v,i)=>cell(v,i,'td')).join('')+'</tr>').join('')+'</tbody></table></div>'
}
const info=(r,label)=>action('detail',details.push(r)-1,label);
const fieldMap={exp_id:'实验',sub_id:'提交',task_id:'任务',parent_exp_id:'直接父项',git_commit:'训练代码版本',git_dirty:'未提交改动',agent:'执行者',title:'标题',status:'状态',owner:'负责人',priority:'优先级',hypothesis:'研究假设',single_change:'单项改动',scope_files:'文件范围',claimed_at:'认领时间',outcome_summary:'研究结论',reopen_condition:'重开条件',cv_track_a_mean:'Track A',cv_track_a_std:'A 标准差',cv_track_b:'Track B',cv_track_b_std:'B 标准差',cv_track_b_worst:'B 最差组',track_b_groups:'各组分数',proxy_sha256:'分组版本',folds_sha256:'折划分版本',track_a_folds:'各折分数',paired_win_rate_vs_parent:'配对胜率',branch:'来源分支',pr:'PR 编号',lane:'来源',record_sha:'记录版本',config_path:'实验配置',verdict:'结论',notes:'备注',public_lb:'公榜',selected_for_final:'已选中',exp_ids:'关联实验',related_exps:'相关实验',parent_sub:'上次提交',summary:'发现',for_agents:'后续建议',evidence:'依据',date:'日期',weights:'权重',author:'作者',submitted_by:'提交人',conflict:'冲突来源',pillar:'研究方向',file_sha256:'文件摘要',type:'类型'};
function modal(title,body){
 el('dt').textContent=title;el('db').innerHTML=body;
 if(!el('drawer').open)el('drawer').showModal();el('drawer').scrollTop=0
}
function detail(r){
 const refs=[r.parent_exp_id,r.task_id,...(Array.isArray(r.exp_ids)?r.exp_ids:[]),...(Array.isArray(r.related_exps)?r.related_exps:[]),...(Array.isArray(r.evidence)?r.evidence:[])].filter(Boolean);
 const related=refs.map(id=>[...data.tasks,...data.experiments,...data.submissions].find(x=>x!==r&&[x.exp_id,x.sub_id,x.task_id&&x.title?x.task_id:null].includes(id))).filter(Boolean);
 const fields=Object.keys(r).filter(k=>!['url','pr_url','other_urls'].includes(k)&&r[k]!==null&&r[k]!==''&&String(r[k])!=='');
 modal(r.sub_id||r.exp_id||r.id||r.task_id||'记录详情','<div class="tags">'+lane(r)+link(r.url)+link(r.pr_url,'查看 PR ↗')+(r.other_urls||[]).map((u,i)=>link(u,'来源 '+(i+2)+' ↗')).join('')+'</div><dl>'+fields.map(k=>'<dt>'+h(fieldMap[k]||k)+'</dt><dd>'+h(compact(r[k]))+'</dd>').join('')+'</dl><div class="tags">'+[...new Set(related)].map(x=>info(x,x.exp_id||x.sub_id||x.task_id)).join('')+'</div>')
}
function searchBox(placeholder,options){
 return '<div class="filters"><input id="query" aria-label="搜索" placeholder="'+h(placeholder)+'" value="'+h(term)+'" type="search"><select id="filter" aria-label="筛选">'+Object.entries(options).map(([v,l])=>'<option value="'+h(v)+'" '+(v===filter?'selected':'')+'>'+h(l)+'</option>').join('')+'</select></div>'
}
function expLabel(r){
 const pair=cfg.experiment_labels?.[r.exp_id];
 return Array.isArray(pair)&&pair.length===2&&pair.every(v=>typeof v==='string'&&v.trim())?pair:[]
}
function experimentLink(r){
 const [role,name]=expLabel(r);
 if(!role)return info(r,r.exp_id);
 const idx=details.push(r)-1;
 return '<div class="exp-title">'+pill(role,'info')+action('detail',idx,name)+'</div><div class="exp-id">'+action('detail',idx,r.exp_id)+'</div>'
}
function matches(r){return !term||JSON.stringify([r,expLabel(r)]).toLowerCase().includes(term.trim().toLowerCase())}
function taskTable(short){
 const weight={blocked:0,in_progress:1,backlog:2,promising:3,done:4,dead_end:5};
 let rows=data.tasks.filter(t=>short||matches(t)&&(!filter||t.status===filter)).sort((a,b)=>((+!!b.conflict)-(+!!a.conflict))||((weight[a.status]??8)-(weight[b.status]??8))||String(a.priority).localeCompare(String(b.priority))||String(a.task_id).localeCompare(String(b.task_id)));
 if(short)rows=rows.slice(0,5);
 return table([['编号'],['任务','free'],['负责人'],['状态'],['来源'],...(!short?[['优先级'],['关联实验','numeric']]:[])],
 rows.map(t=>[info(t,t.task_id),h(t.title),h(t.owner||'—'),tag(t.status),lane(t),...(!short?[h(t.priority),String(data.experiments.filter(r=>r.task_id===t.task_id).length)]:[])]),'当前范围内没有任务。')
}
const key={a:'cv_track_a_mean',b:'cv_track_b',worst:'cv_track_b_worst',win:'paired_win_rate_vs_parent'};
const value=(r,k)=>r.git_dirty===true||r.conflict||r.invalid||!num(r[key[k]])?null:+r[key[k]];
function ranking(k){const sorted=data.experiments.map(r=>value(r,k)).filter(x=>x!==null).sort((a,b)=>b-a);return r=>{const i=sorted.indexOf(value(r,k));return i<0?'—':i+1}}
function comparable(r,p,k){
 const version=k==='b'?'proxy_sha256':'folds_sha256';
 return !!p&&(!r[version]&&!p[version]||!!r[version]&&r[version]===p[version])
}
function allTied(r,p){
 const scores=r.track_a_folds;
 return comparable(r,p,'a')&&Array.isArray(scores)&&scores.length>0&&Array.isArray(p.track_a_folds)
   &&scores.length===p.track_a_folds.length&&scores.every((s,i)=>Number.isFinite(s)&&s===p.track_a_folds[i])
}
function risks(r){
 if(r.conflict)return pill('需核对版本','bad');
 if(r.git_dirty===true||r.invalid)return pill('记录无效','bad');
 const p=data.experiments.find(x=>x.exp_id===r.parent_exp_id);
 let out=[];
 if(r.parent_exp_id&&!p)out.push(pill('父项待核','warn'));
 if(value(r,'a')===null||value(r,'b')===null)out.push(pill('待补分数','warn'));
 if(p&&['a','b'].some(k=>!comparable(r,p,k)&&value(p,k)!==null&&value(r,k)!==null))out.push(pill('验证版本不同','warn'));
 if(p&&['a','b'].every(k=>comparable(r,p,k)&&value(p,k)!==null&&value(r,k)!==null)&&value(r,'a')>value(p,'a')&&value(p,'b')-value(r,'b')>=Number(cfg.b_drop??0.02)-1e-10)out.push(pill('B 退步','bad'));
 if(allTied(r,p))out.push(pill(r.track_a_folds.length+' 折全平'));
 else if((!p||comparable(r,p,'a'))&&value(r,'win')!==null&&value(r,'win')<Number(cfg.win_floor??0.5))out.push(pill('胜率偏低','warn'));
 return out.join(' ')||tag(r.verdict)
}
function rankTable(short=false){
 const a=ranking('a'),b=ranking('b'),axis=short?'a':order;
 const selected=r=>!filter||(filter.startsWith('role:')?expLabel(r)[0]===filter.slice(5):
  filter==='open'?r.lane!=='main':filter==='main'?r.lane==='main':r.verdict===filter);
 let rr=data.experiments.filter(r=>short||matches(r)&&selected(r));
 rr.sort((x,y)=>{const X=value(x,axis),Y=value(y,axis);return X===null&&Y===null?0:X===null?1:Y===null?-1:(Y-X)*(!short&&asc?-1:1)||String(x.exp_id).localeCompare(String(y.exp_id))});
 const header=(k,label)=>short?label:action('sort',k,label+(order===k?(asc?' ↑':' ↓'):' ↕'),order===k?'sort':'');
 if(short)rr=rr.slice(0,5);
 return table([['A 名次','numeric'],['实验'],[header('a','Track A'),'numeric'],[header('b','Track B'),'numeric'],['B 名次','numeric'],['来源'],...(!short?[[header('worst','B 最差组'),'numeric'],[header('win','胜率'),'numeric'],['父项'],['负责人'],['核查']]:[])],
 rr.map(r=>[a(r),experimentLink(r),'<span class="mainval">'+fmt(value(r,'a'))+'</span>',fmt(value(r,'b')),b(r),lane(r),...(!short?[fmt(value(r,'worst')),pct(value(r,'win')),h(r.parent_exp_id||'—'),h(r.owner),risks(r)]:[])]),'尚无可显示的实验记录。',short?'leaders':'rankings')
}
function subs(short){
 const r=data.submissions.filter(x=>short||matches(x)&&(!filter||filter==='chosen'&&x.selected_for_final===true||filter==='pending'&&!num(x.public_lb)));
 return table([['提交'],['关联实验','free'],['公榜','numeric'],['决策'],['最终选件'],['来源']],r.slice(0,short?5:undefined).map(s=>[info(s,s.sub_id),h(compact(s.exp_ids)),fmt(s.public_lb),s.verdict==='promote_champion'?pill('晋升记录','ok'):tag(s.verdict),s.selected_for_final===true?pill('已选中','ok'):'未确认',lane(s)]),'尚无符合条件的提交回执。')
}

function checks(){
 return '<div class="cols">'+data.checks.map(i=>'<article class="box"><div class="row"><h3>'+h(i.name)+'</h3>'+pill(i.status,i.ok?'ok':'warn')+'</div><p>'+h(i.detail)+'</p>'+link(i.url)+'</article>').join('')+'</div>'
}
function notes(short=false){
 let rows=data.notes.filter(x=>short||matches(x));
 if(short)rows=rows.slice(0,3);
 return rows.map(n=>'<article class="box"><div class="row"><h3>'+info(n,n.summary||n.id)+'</h3><div class="tags">'+lane(n)+tag(n.status)+'</div></div><p>'+h(n.for_agents||'')+'</p><small>'+h(n.date||'')+'　'+h(compact(n.evidence)||'')+'</small></article>').join('')||blank('尚无符合条件的研究笔记。')
}
function timeline(){
 return data.events.length?'<div class="box timeline">'+data.events.slice(0,4).map(e=>'<div class="event"><time>'+h(e.time?stamp(e.time):e.when)+'</time><div><strong title="'+h(e.name)+'">'+h(e.name)+'</strong><div class="meta">'+link(e.url,'查看 ↗')+' '+h(e.who||'')+'</div></div></div>').join('')+'</div>':blank('暂无变更。')
}
function assets(){
 return '<div class="cols">'+data.assets.map(a=>'<article class="box"><div class="row"><h3>'+h(a.name)+'</h3>'+pill(a.files.length+' 项')+'</div><p class="prose">'+h(a.files.join(' · ')||'暂无登记')+'</p>'+link(a.url,'查看目录 ↗')+'</article>').join('')+'</div>'
}
function phase(){
 if(phases[userPhase])return [userPhase,'浏览预览'];
 if(Object.hasOwn(phases,data.phase))return [data.phase,'团队指定'];
 const signed=data.submissions.filter(r=>r.lane==='main'&&!r.conflict);
 if(signed.some(r=>num(r.private_lb)))return ['review','已登记最终分'];
 if(signed.some(r=>r.selected_for_final===true))return ['final','已有选件记录'];
 if(signed.some(r=>Array.isArray(r.exp_ids)&&r.exp_ids.length>1))return ['improve','已有组合提交'];
 if(data.experiments.some(r=>value(r,'a')!==null))return ['explore','已登记实验'];
 return ['opening','等待首个可比实验']
}
function stats(){
 const champ=data.submissions.find(r=>r.verdict==='promote_champion'&&r.lane==='main'&&!r.conflict);
 const best=data.experiments.filter(r=>value(r,'a')!==null).sort((a,b)=>value(b,'a')-value(a,'a'))[0];
 const list=[
 ['在研任务',data.tasks.filter(t=>t.status==='in_progress').length+' / '+data.tasks.length,'最高优先级待认领 '+data.tasks.filter(t=>t.status==='backlog'&&t.priority==='P0').length+' 项'],
 ['实验记录',data.experiments.length,'分支记录 '+data.experiments.filter(r=>r.lane!=='main').length+' 项'],
 ['Track A 领先',best?fmt(value(best,'a')):'—',best?(expLabel(best)[1]||best.exp_id)+' · '+(best.lane==='main'?'已合并':'分支'):'尚无可比成绩'],
 ['团队采用方案',champ?champ.sub_id:'—',champ?'公榜 '+fmt(champ.public_lb):'未指定 · 提交记录 '+data.submissions.length+' 条']];
 return '<section class="stats">'+list.map(([key,x,caption])=>'<div class="stat"><div class="meta">'+h(key)+'</div><div class="value '+(String(x).length>9?'smallvalue':'')+'">'+h(x)+'</div><div class="meta">'+h(caption)+'</div></div>').join('')+'</section>'
}
function home(){
 const [k,note]=phase();
 const list={opening:['tasks','validation','experiments','knowledge'],explore:['experiments','tasks','validation','knowledge'],improve:['experiments','submissions','validation','knowledge'],final:['submissions','validation','experiments','tasks'],review:['knowledge','submissions','experiments','validation']};
 const modules={tasks:()=>taskTable(true),experiments:()=>rankTable(true),submissions:()=>subs(true),validation:checks,knowledge:()=>notes(true),assets};
 const arr=Array.isArray(cfg.layout?.[k])?cfg.layout[k]:list[k];
 let keys=[...new Set(arr.filter(i=>Object.hasOwn(modules,i)&&tabIds.includes(i)))];
 if(!keys.length)keys=tabIds.filter(i=>i!=='home');
 const block=i=>section(({tasks:'优先任务',experiments:'统一实验榜',validation:'验证准备与风险',knowledge:'研究发现',submissions:'最近提交'})[i]||labels[i],modules[i](),action('nav',i,'查看全部 →'));
 let phaseBar='<div class="bar"><div class="tags"><h2>'+h(phases[k])+'</h2>'+pill(note,'info')+'</div><select aria-label="仅当前浏览器预览首页阶段" id="phase">'+Object.entries({auto:'跟随团队与进度',...phases}).map(([p,v])=>'<option value="'+p+'" '+(userPhase===p?'selected':'')+'>'+h(p==='auto'?v:'预览 · '+v)+'</option>').join('')+'</select></div>';
 return phaseBar+stats()+(data.issues.length?'<section class="warning">'+h(data.issues.length)+' 项记录需核对　'+action('issues','yes','展开原因')+'</section>':'')+'<div class="layout">'+(keys.length?block(keys.shift()):'')+section('团队动态',timeline())+'</div>'+keys.map(block).join('')
}
function results(){
 if(page==='tasks')return taskTable(false);
 if(page==='experiments')return rankTable();
 if(page==='submissions')return subs(false);
 return notes()
}
function render(){
 details=[];
 if(!tabIds.includes(page))page='home';
 el('tabs').innerHTML=tabIds.map(k=>'<button data-nav="'+k+'" '+(page===k?'aria-current="page"':'')+'>'+h(cfg.labels?.[k]||labels[k])+'</button>').join('');
 const options={tasks:['按任务、负责人或编号查找',{'':'全部任务',in_progress:'进行中',backlog:'待认领',blocked:'受阻',done:'已完成',promising:'有潜力',dead_end:'已证伪'}],experiments:['按实验、父项、配置或负责人查找',{'':'全部实验',main:'已合并',open:'工作分支及 PR',promote:'融合池',keep:'保留观察',discard:'已放弃'}],submissions:['按提交、实验或备注查找',{'':'全部提交',chosen:'已选中',pending:'无公榜记录'}],knowledge:['按结论、作者或实验查找',{'':'全部笔记'}]};
 let s='';
 if(page==='home')s=home();
 else if(page==='validation'){
  s=section('验证协议与实施状态',checks())+section('风险检查',table([['实验'],['父项'],['A 变化','numeric'],['B 变化','numeric'],['配对胜率','numeric'],['核查']],data.experiments.map(r=>{
    const p=data.experiments.find(x=>x.exp_id===r.parent_exp_id);
    function diff(k){if(!comparable(r,p,k)||value(p,k)===null||value(r,k)===null)return '—';const d=value(r,k)-value(p,k);return '<span class="'+(d>0?'pos':d<0?'neg':'')+'">'+(d>0?'+':'')+fmt(d)+'</span>'}
    return [info(r,r.exp_id),h(r.parent_exp_id),diff('a'),diff('b'),pct(value(r,'win')),risks(r)]}),'登记直接父项和逐项成绩后显示配对变化。'));
 }else if(page==='assets')s=section('数据与模型清单',assets());
 else{
  const [place,opts]=options[page];
  if(page==='experiments'){
   const roles=new Set(data.experiments.map(r=>expLabel(r)[0]).filter(Boolean));
   for(const role of roles)opts['role:'+role]='用途 · '+role;
  }
  s=section(cfg.labels?.[page]||labels[page],searchBox(place,opts)+'<div id="result">'+results()+'</div>');
  if(page==='experiments')s+='<p class="caption">数字为全榜名次，筛选后仍保留原名次。点击实验查看来源和直接对照。用途标签由团队维护，晋级和最终选件以记录为准。缺失、冲突与无效结果保留行，缺少可比成绩的名次留空。</p>';
  if(page==='knowledge')s+=section('长期结论',data.findings?'<div class="box prose">'+h(data.findings)+'</div>':blank('尚未载入长期结论。'))
 }
 el('main').innerHTML=s;
 el('foot').textContent=(data.source||'本机快照')+' · '+(data.ref||'—')+' · '+(data.as_of?stamp(data.as_of):'时间未知');
}
function load(d,source){
 if(!d||d.schema!==1||!['tasks','experiments','submissions','notes','checks','events','assets','issues'].every(k=>Array.isArray(d[k])&&d[k].every(x=>x!=null)))throw Error('快照格式不受支持');
 if(!d.assets.every(a=>Array.isArray(a.files)))throw Error('资产清单不完整');
 const prev=[data,mode,cfg,tabIds];
 try{
  data=d;mode=source;cfg=d.settings||{};
  tabIds=['home',...new Set((Array.isArray(cfg.tabs)?cfg.tabs:Object.keys(labels)).filter(k=>k!=='home'&&Object.hasOwn(labels,k)))];
  if(tabIds.length===1)tabIds=Object.keys(labels);
  el('heading').textContent=d.title||'研究看板';document.title=el('heading').textContent;
  document.body.dataset.mode=mode;
  el('origin').textContent=({file:'本机快照　·　只读',live:'GitHub 同步　·　团队只读视图',offline:'离线快照　·　数据截至生成时'})[mode];
  el('state').textContent=mode==='offline'?'离线记录':(mode==='live'?'同步 ':'读取 ')+stamp(new Date().toISOString());
  el('refresh').hidden=mode==='offline';
  if(el('drawer').open)el('drawer').close();
  el('alert').hidden=true;render()
 }catch(e){[data,mode,cfg,tabIds]=prev;throw e}
}
function warn(t){el('alert').textContent=t;el('alert').hidden=false}
function reset(){page='home';term='';filter='';userPhase='auto';order='a';asc=false;lastMark=''}
let epoch=0;
function leave(){epoch++;live=null;file=null;reset()}
async function refresh(force=false){
 if(syncing)return;
 if(!live&&!file){el('file').click();return}
 const before=epoch;
 syncing=true;
 try{
  let d;
  if(live){
   const res=await fetch('http://127.0.0.1:'+live.port+'/snapshot',{headers:{'X-Board-Session':live.sid},cache:'no-store',referrerPolicy:'no-referrer',credentials:'omit',signal:AbortSignal.timeout(15000)});
   if(before!==epoch)return;
   if(!res.ok)throw Error('连接不可用');
   d=await res.json()
  }else d=JSON.parse(await (await file.getFile()).text());
  if(before!==epoch)return;
  const mark=JSON.stringify(d);
  if(!force&&lastMark===mark){el('state').textContent='检查 '+stamp(new Date().toISOString());el('alert').hidden=true;return}
  load(d,live?'live':'file');lastMark=mark
 }catch(e){
  if(before!==epoch)return;
  if(live){el('drawer').close();data=null;details=[];el('main').innerHTML=blank('本机同步未连接。请启动团队同步工具，或载入本机快照。');el('tabs').innerHTML='';el('foot').textContent='';el('state').textContent='未同步';el('refresh').hidden=false;lastMark=''}
  warn(live?'请确认同步工具仍在运行，并允许浏览器访问本机。也可用本机地址打开。':'读取失败。当前内容未更新，请重新选择有效的 JSON 快照。')
 }finally{syncing=false}
}
async function readFile(f,handle=null){
 try{if(f.size>24000000)throw Error();const d=JSON.parse(await f.text());leave();load(d,'file');file=handle;lastMark=JSON.stringify(d)}
 catch{warn('未能读取。请选择由团队工具生成的 JSON 快照。')}
}
el('choose').onclick=async()=>{
 if(window.showOpenFilePicker)try{const [handle]=await showOpenFilePicker({types:[{description:'团队快照',accept:{'application/json':['.json']}}]});await readFile(await handle.getFile(),handle);return}catch(e){if(e.name==='AbortError')return}
 el('file').click()
};
el('file').onchange=e=>{if(e.target.files[0])readFile(e.target.files[0]);e.target.value=''};
document.addEventListener('dragover',e=>e.preventDefault());
document.addEventListener('drop',e=>{e.preventDefault();if(e.dataTransfer.files[0])readFile(e.dataTransfer.files[0])});
el('refresh').onclick=()=>refresh(true);
function theme(dark){document.documentElement.classList.toggle('dark',dark);el('theme').textContent=dark?'浅色':'深色'}
el('theme').onclick=()=>theme(!document.documentElement.classList.contains('dark'));
el('hide').onclick=()=>el('drawer').close();
el('help').onclick=()=>modal('数据来源与使用说明','<h3>打开团队记录</h3><p>使用团队仓库说明中的同步工具启动，或点击「载入快照」选择本机 JSON。可以拖入文件。</p><h3>更新与权限</h3><p>页面仅向本机同步工具读取记录。连接模式会在页面可见时每分钟检查一次，切回窗口也会检查。支持文件句柄的浏览器可重读同一个文件，其他浏览器需重新选择。离线快照保留生成时内容，请妥善保管。</p><h3>如何读榜</h3><p>已合并、分支和草稿共同排名，标签标明来源。名次与团队实际采用的版本分开记录。阶段预览仅影响这个页面。</p>');
document.addEventListener('click',e=>{
 const b=e.target.closest('button');if(!b||!data)return;
 const d=b.dataset;
 if(d.nav){page=d.nav;term=filter='';render();window.scrollTo(0,0)}
 else if(d.detail!=null&&details[d.detail])detail(details[d.detail]);
 else if(d.sort){asc=order===d.sort?!asc:false;order=d.sort;details=[];el('result').innerHTML=results()}
 else if(d.issues)modal('需要核对的记录',data.issues.map(x=>'<p>'+h(x)+'</p>').join(''))
});
document.addEventListener('input',e=>{if(e.target.id==='query'){term=e.target.value;details=[];el('result').innerHTML=results()}});
document.addEventListener('change',e=>{
 if(e.target.id==='filter'){filter=e.target.value;details=[];el('result').innerHTML=results()}
 if(e.target.id==='phase'){userPhase=e.target.value;render()}
});
theme(false);
const fragment=new URLSearchParams(location.hash.slice(1));
const sid=fragment.get('session'),port=fragment.get('port');
if(sid&&/^[a-f0-9]{48}$/.test(sid)&&/^\d{1,5}$/.test(port)&&Number(port)>1023&&Number(port)<65536){
 history.replaceState(null,'',location.pathname);live={port,sid};
 el('origin').textContent='正在连接本机同步工具…';refresh(true)
}else if(el('local-payload'))load(JSON.parse(el('local-payload').textContent),'offline');
else {
 document.body.dataset.mode='connect';
 el('state').textContent='未连接';
 el('main').innerHTML='<section class="connect"><article class="box"><h2>打开队内看板</h2><p>在比赛仓库中双击下方启动文件。浏览器会自动打开已连接的看板，每分钟同步 GitHub 上的任务和实验。</p><code>board/dashboard/start.cmd</code><p>也可以在仓库根目录运行</p><code>python scripts/research_board.py</code><button type="button" class="btn" id="copy">复制启动命令</button></article><article class="box"><h2>读取本机快照</h2><p>将本机生成的 snapshot.json 拖到这里，或从电脑选择文件。数据只在当前浏览器中读取。</p><button type="button" class="btn" id="open-snapshot">选择快照文件</button><p>已有离线版时可直接打开</p><code>outputs/research-board/index.html</code></article></section>';
 el('open-snapshot').onclick=()=>el('choose').click();
 el('copy').onclick=async e=>{const label=e.currentTarget;try{await navigator.clipboard.writeText('python scripts/research_board.py');label.textContent='已复制'}catch{label.textContent='请复制上方命令'}};
 el('foot').textContent='队内数据保留在本机。此页不会索取 GitHub 令牌。';
}
const check=()=>{if(!document.hidden&&(live||file))refresh()};
setInterval(check,60000);document.addEventListener('visibilitychange',check);
})();
