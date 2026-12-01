'use strict';
(()=>{
const $=id=>document.getElementById(id),NS='http://www.w3.org/2000/svg';
const LESSONS=window.GEOMETRY_LESSONS.filter(p=>p.chapter!=='page1');
const OVERVIEW_LESSONS=window.GEOMETRY_LESSONS.filter(p=>p.chapter==='page1');
const judgmentFrames=window.GEOMETRY_JUDGMENTS.map(check=>({kind:'check',check,choice:null}));
const CHAPTERS=[['cross','兩直線相交'],['perp','兩直線垂直'],['parallel','平行線的判定']];
let overview=false,lesson=LESSONS[0],step=0,showSolution=false,timer=null,frames=[],previousStep=-1;
let linePlayback=null;
const lineTurnDuration=3000,lineParallelHold=1100,lineStartAngle=40;
const lineCycleDuration=lineTurnDuration+lineParallelHold;
const last=()=>frames.length-1;
const plain=s=>s.replace(/<span class="frac"[\s\S]*?<\/span><\/span>/g,'二分之一').replace(/<[^>]*>/g,' ').replace(/\s+/g,' ').trim();
function svg(tag,attrs,text){const n=document.createElementNS(NS,tag);for(const [k,v] of Object.entries(attrs))n.setAttribute(k,v);if(text!==undefined)n.textContent=text;return n;}
function xy(center,a,r){const t=a*Math.PI/180;return[center[0]+r*Math.cos(t),center[1]-r*Math.sin(t)];}
function arcEnd(g,r){return `A ${r} ${r} 0 ${Math.abs(g.b-g.a)>180?1:0} ${g.b>g.a?0:1} ${xy(g.center,g.b,r)}`;}
function arc(g,r){return `M ${xy(g.center,g.a,r)} ${arcEnd(g,r)}`;}
function geometry(a,p=lesson.diagram.points){
 if(a.vertex)return{center:p[a.vertex],a:a.a,b:a.b};
 const [u,o,v]=a.ends.split(''),c=p[o];
 const direction=x=>Math.atan2(c[1]-p[x][1],p[x][0]-c[0])*180/Math.PI;
 const start=direction(u),end=direction(v),delta=((end-start+540)%360)-180;
 return{center:c,a:start,b:start+(Math.abs(delta+180)<.001?180:delta)};
}
function segment(name){const d=lesson.diagram,found=d.segments.find(s=>s[0]===name),value=found?found[1]:name;return typeof value==='string'?[d.points[value[0]],d.points[value[1]]]:value;}
function line(name,cls){const [a,b]=segment(name);$('rays').append(svg('path',{d:`M ${a} L ${b}`,class:cls}));}
function rightMark(a){const g=geometry(a),p=xy(g.center,g.a,21),q=xy(g.center,g.b,21),m=[p[0]+q[0]-g.center[0],p[1]+q[1]-g.center[1]];$('arcs').append(svg('path',{d:`M ${p} L ${m} L ${q}`,class:'right-mark','data-right':a.name}));}
function equalTick(a,count){const g=geometry(a),mid=(g.a+g.b)/2;for(let i=0;i<count;i++){const angle=mid+(i-(count-1)/2)*8,p=xy(g.center,angle,a.r-6),q=xy(g.center,angle,a.r+6);$('arcs').append(svg('path',{d:`M ${p} L ${q}`,class:'tick','data-equal-angle':a.name,'data-equal-count':count}));}}
function arrow(name,count,red){
 let [a,b]=segment(name);if(b[0]<a[0]||(Math.abs(b[0]-a[0])<.01&&b[1]>a[1]))[a,b]=[b,a];
 const dx=b[0]-a[0],dy=b[1]-a[1],length=Math.hypot(dx,dy),u=[dx/length,dy/length],n=[-u[1],u[0]],mid=[(a[0]+b[0])/2,(a[1]+b[1])/2];
 for(let i=0;i<count;i++){const c=[mid[0]+u[0]*(i-(count-1)/2)*14,mid[1]+u[1]*(i-(count-1)/2)*14],p=[c[0]-u[0]*6+n[0]*6,c[1]-u[1]*6+n[1]*6],q=[c[0]-u[0]*6-n[0]*6,c[1]-u[1]*6-n[1]*6];$('arcs').append(svg('path',{d:`M ${p} L ${c} L ${q}`,class:'parallel-mark'+(red?' red':''),'data-parallel':name}));}
}
function connectedGroups(groups){const edges=new Map();for(const group of groups)for(const a of group){if(!edges.has(a))edges.set(a,new Set());for(const b of group)edges.get(a).add(b);}const result=[],seen=new Set();for(const a of edges.keys())if(!seen.has(a)){const group=[],todo=[a];while(todo.length){const b=todo.pop();if(seen.has(b))continue;seen.add(b);group.push(b);for(const c of edges.get(b)||[])todo.push(c);}result.push(group);}return result;}
function lessonFrames(item,opening){
 const items=opening.map(kind=>({kind,row:0}));
 item.rows.slice(1).forEach((r,i)=>{
  items.push({kind:'relation',row:i+1});
  if(r.calc)items.push({kind:'calculation',row:i+1});
 });
 if(!item.concept)items.push({kind:'answer',row:item.rows.length-1});
 return items;
}
function rowState(){
 const visible=new Set(step>0?[0]:[]),calculated=new Set(),revealed=new Set(lesson.diagram.known||[]),pairs=[],right=new Set(lesson.diagram.right||[]);
 for(const frame of frames.slice(0,step+1)){
  if((frame.lesson&&frame.lesson!==lesson)||!['relation','calculation'].includes(frame.kind))continue;
  visible.add(frame.row);const r=lesson.rows[frame.row];if(frame.kind==='calculation'||!r.calc){calculated.add(frame.row);for(const a of r.reveal)revealed.add(a);}if(frame.kind==='relation'){for(const p of r.pairs)pairs.push({names:p,kind:r.relation||'parallel'});for(const a of r.right||[])right.add(a);}
 }
 return{visible,calculated,revealed,pairs,right};
}
function angle(a,state,focus,goal,final,nameOnly=false,alternate=false){
 const g=geometry(a),known=(lesson.diagram.known||[]).includes(a.name),isValue=a.value!=='';
 const active=focus.has(a.name),tone=alternate?' alternate-angle':'';
 const css=`angle ${known?'known-arc ':''}${goal?'target-angle ':''}${final?'final-angle ':''}${active?'focused ':''}${step!==previousStep&&active?'enter':''}${tone}`;
 if(active||goal||final)$('shades').append(svg('path',{d:`M ${g.center} L ${xy(g.center,g.a,a.r)} A ${a.r} ${a.r} 0 ${Math.abs(g.b-g.a)>180?1:0} ${g.b>g.a?0:1} ${xy(g.center,g.b,a.r)} Z`,class:'sector'+(final?' final':'')+tone,'data-angle':a.name}));
 $('arcs').append(svg('path',{d:arc(g,a.r),class:css,pathLength:1,'data-angle-name':a.name}));
 const mid=a.labelAngle??((g.a+g.b)/2);
 let label=goal?'?':known?a.value:isValue?(showSolution&&state.revealed.has(a.name)?a.value:'?'):'';
 if(!known&&!goal&&(['known','goal'].includes(frames[step].kind)||(!active&&!state.revealed.has(a.name))))label='';
 if(goal||nameOnly){const p=xy(g.center,mid,a.nameR??a.r+(nameOnly?38:105));$('arcs').append(svg('text',{x:p[0]+(a.nameDX||0),y:p[1]+7+(a.nameDY||0),class:'angle-label goal-name'+tone},'∠'+a.name));}
 if(label){const p=xy(g.center,mid,a.labelR??a.r+28);$('arcs').append(svg('text',{x:p[0]+(a.labelDX||0),y:p[1]+8+(a.labelDY||0),class:`angle-label ${known?'known-label ':''}${goal?'goal-label ':''}${final?'final-label':''}`,'data-value-for':a.name},label));}
}
function initDiagram(){
 for(const id of ['axes','labels'])$(id).replaceChildren();const d=lesson.diagram;
 if(lesson.concept){
  $('figure-title').textContent=lesson.title;
  return;
 }
 for(const [name] of d.segments){const [a,b]=segment(name);$('axes').append(svg('path',{d:`M ${a} L ${b}`,class:'axis'}));}
 for(const [name,p] of Object.entries(d.points)){$('labels').append(svg('circle',{cx:p[0],cy:p[1],r:2.7,class:'point'}));const label=d.labels[name]||[p[0]+13,p[1]-13];$('labels').append(svg('text',{x:label[0],y:label[1],class:'letter'},name));}
 $('figure-title').textContent=lesson.title||CHAPTERS.find(c=>c[0]===lesson.chapter)[1]+'，第 '+lesson.number+' 題';
}
function drawSymbols(original=false){for(const n of lesson.diagram.symbols||[]){const a=lesson.diagram.angles.find(a=>a.name===n),g=geometry(a),p=xy(g.center,(g.a+g.b)/2,a.r*.62);if(original)$('arcs').append(svg('path',{d:arc(g,a.r),class:'axis','data-original-angle':n}));$('arcs').append(svg('text',{x:p[0],y:p[1]+5,class:'angle-symbol'},a.symbol));}}
function drawLineComparison(){
 const rays=$('rays'),marks=$('arcs');
 for(const [x,parallel] of [[168,false],[472,true]]){
  rays.append(
   svg('path',{d:`M ${x-108} 246 h 216`,class:'axis'}),
   svg('path',{d:`M ${x-108} ${parallel?180:178} L ${x+108} ${parallel?180:314}`,class:'concept-ray blue'})
  );
  if(!parallel)marks.append(svg('circle',{cx:x,cy:246,r:6,class:'concept-intersection'}));
  marks.append(
   svg('text',{x,y:374,class:'concept-term'},parallel?'平行':'相交'),
   svg('text',{x,y:415,class:'concept-line-count'},parallel?'沒有交點':'1 個交點')
  );
 }
}
function drawMovingLines(motion,animate){
 if(motion==='compare'){drawLineComparison();return;}
 const pivotX=320,pivotY=195,fixedY=290,left=50,right=590;
 const clip=svg('clipPath',{id:'line-rotation-window'});
 clip.append(svg('rect',{x:left,y:65,width:right-left,height:324}));
 const moving=svg('path',{d:`M -350 ${pivotY} H 990`,class:'concept-ray blue','data-moving-line':''});
 const windowGroup=svg('g',{'clip-path':'url(#line-rotation-window)'});
 windowGroup.append(moving);
 $('rays').append(clip,svg('path',{d:`M ${left} ${fixedY} H ${right}`,class:'axis'}),windowGroup);
 const dot=svg('circle',{cy:fixedY,r:6,class:'concept-intersection'});
 const arrow=svg('path',{class:'concept-offscreen'});
 const label=svg('text',{y:fixedY+33,class:'letter concept-point-label'},'O');
 const term=svg('text',{x:320,y:433,class:'concept-term'});
 $('arcs').append(dot,arrow,label,term);
 function showAngle(degrees){
  const parallel=degrees===0;
  moving.setAttribute('transform',`rotate(${degrees} ${pivotX} ${pivotY})`);
  term.textContent=parallel?'平行':'相交';
  if(parallel){
   dot.setAttribute('visibility','hidden');
   arrow.setAttribute('visibility','hidden');
   label.setAttribute('visibility','hidden');
   return;
  }
  // Intersect the infinite lines before deciding how to show O in the current window.
  const x=pivotX+(fixedY-pivotY)/Math.tan(degrees*Math.PI/180);
  const inView=x>=left+9&&x<=right-9;
  dot.setAttribute('visibility',inView?'visible':'hidden');
  arrow.setAttribute('visibility',inView?'hidden':'visible');
  label.setAttribute('visibility','visible');
  if(inView){
   dot.setAttribute('cx',x);
   label.setAttribute('x',x);
  }else{
   const edge=x<pivotX?left:right,direction=x<pivotX?-1:1;
   const start=edge-27*direction,tip=edge-2*direction;
   arrow.setAttribute('d',`M ${start} ${fixedY} H ${tip} m ${-9*direction} -7 l ${9*direction} 7 l ${-9*direction} 7`);
   label.setAttribute('x',edge-14*direction);
  }
 }
 showAngle(lineStartAngle);
 if(!animate)return;
 let request=null,elapsed=lineParallelHold+lineTurnDuration*lineStartAngle/180,previousTime=null;
 function tick(time){
  if(previousTime!==null)elapsed=(elapsed+time-previousTime)%lineCycleDuration;
  previousTime=time;
  const turningTime=Math.max(0,elapsed-lineParallelHold);
  showAngle(180*turningTime/lineTurnDuration);
  request=requestAnimationFrame(tick);
 }
 linePlayback={
  get playing(){return request!==null;},
  start(){previousTime=null;request=requestAnimationFrame(tick);},
  stop(){if(request!==null)cancelAnimationFrame(request);request=null;}
 };
 linePlayback.start();
}
function drawConceptAngle(a,points,tone,paired,animate){
 const g=geometry(a,points),center=g.center,r=82;
 const [x,y]=xy(center,(g.a+g.b)/2,54);
 const pairColor=paired?' paired-angle':'';
 const mark=svg('g',{class:animate?'concept-reveal':'','data-concept-angle':a.name});
 mark.append(
  svg('path',{d:`M ${center} L ${xy(center,g.a,r)} ${arcEnd(g,r)} Z`,class:`concept-sector ${tone}`}),
  svg('path',{d:arc(g,r),class:`concept-ray ${tone}${pairColor}`}),
  svg('text',{x,y:y+7,class:`concept-angle-number ${tone}${pairColor}`},a.symbol)
 );
 $('arcs').append(mark);
}
function drawJudgment({check,choice}){
 const {points,labels,angles}=check.diagram,center=points.O;
 $('axes').replaceChildren();
 $('labels').replaceChildren();
 if(choice){
  for(const name of check.guides||[]){
   const [x,y]=points[name];
   const opposite=[2*center[0]-x,2*center[1]-y];
   $('shades').append(svg('path',{d:`M ${center} L ${opposite}`,class:'extension-guide'}));
  }
 }
 const [blue,amber]=choice?check.highlights:['',''];
 for(const [name,point] of Object.entries(points)){
  if(name==='O')continue;
  const tone=blue.includes(name)?' blue':amber.includes(name)?' amber':'';
  $('rays').append(svg('path',{d:`M ${center} L ${point}`,class:'concept-ray'+tone,'data-concept-ray':name}));
  $('arcs').append(svg('text',{x:labels[name][0],y:labels[name][1],class:'letter'},name));
 }
 $('arcs').append(svg('circle',{cx:center[0],cy:center[1],r:4,class:'point'}),
  svg('text',{x:labels.O[0],y:labels.O[1],class:'letter'},'O'));
 angles.forEach((a,i)=>drawConceptAngle(a,points,i===0?'blue':'amber',true,false));
}
function drawExtendingAngles(motion,animate){
 const {points,labels,angles}=lesson.diagram;
 const center=points.O;
 const sharesEdge=motion==='common'||motion==='adjacent';
 const sharesVertex=motion==='vertex'||motion==='vertical';
 const extensions={adjacent:['D'],vertical:['B','D']}[motion]||[];
 const addedAngles={adjacent:['2'],vertical:['3']}[motion]||[];
 const rays=$('rays'),marks=$('arcs');
 for(const endpoint of ['A','C',...extensions]){
  const extended=extensions.includes(endpoint);
  let color='';
  if(sharesEdge&&endpoint==='A'||motion==='vertical'&&['A','B'].includes(endpoint))color='amber';
  if((motion==='adjacent'||motion==='vertical')&&['C','D'].includes(endpoint))color='blue';
  const drawing=animate&&extended;
  rays.append(svg('path',{d:`M ${center} L ${points[endpoint]}`,pathLength:1,
   class:`concept-ray ${color}${drawing?' concept-grow':''}`,'data-concept-ray':endpoint}));
  const directionLabel=motion==='adjacent'&&['C','D'].includes(endpoint)?' direction-label':'';
  marks.append(svg('text',{x:labels[endpoint][0],y:labels[endpoint][1],
   class:`letter${directionLabel}${drawing?' concept-reveal':''}`},endpoint));
 }
 if(motion==='adjacent'){
  const directions=svg('g',{class:animate?'concept-reveal':'','aria-hidden':'true'});
  for(const endpoint of ['C','D']){
   const [x,y]=points[endpoint];
   const direction=Math.atan2(y-center[1],x-center[0])*180/Math.PI;
   directions.append(svg('path',{d:'M -14 -7 L 0 0 L -14 7',
    transform:`translate(${x} ${y}) rotate(${direction})`,class:'concept-ray blue direction-arrow','data-ray-direction':endpoint}));
  }
  marks.append(directions);
 }
 marks.append(svg('circle',{cx:center[0],cy:center[1],r:sharesVertex?6:4,class:sharesVertex?'concept-intersection':'point'}),
  svg('text',{x:center[0],y:center[1]+26,class:'letter'},'O'));
 if(sharesEdge)marks.append(svg('text',{x:208,y:369,class:'concept-cue'},'公共邊'));
 if(motion==='vertex')marks.append(svg('text',{x:346,y:285,class:'concept-cue vertex-cue'},'公共頂點'));
 for(const a of angles.filter(a=>a.name==='1'||addedAngles.includes(a.name))){
  const tone=a.name==='2'||a.name==='4'?'amber':'blue';
  drawConceptAngle(a,points,tone,motion==='adjacent',animate&&a.name!=='1');
 }
}
function draw(state){
 linePlayback?.stop();
 linePlayback=null;
 for(const id of ['shades','rays','arcs'])$(id).replaceChildren();
 const f=frames[step];
 if(f.kind==='check'){drawJudgment(f);return;}
 const final=f.kind==='answer',goal=f.kind==='goal',r=lesson.rows[f.row];
 if(lesson.concept){
  const motion=f.kind==='relation'?r.motion:'original';
  const animate=Boolean(r.motion&&r.animate!==false&&f.kind==='relation'&&step!==previousStep&&!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches);
  if(lesson.concept==='lines')drawMovingLines(motion,motion==='rotate'&&animate&&typeof requestAnimationFrame==='function');
  else drawExtendingAngles(motion,animate);
  return;
 }
 if(f.kind==='diagram'){drawSymbols(true);return;}
 const givens=[...(lesson.diagram.known||[]),...(lesson.diagram.right||[]),...(lesson.diagram.equal||[]).flat()];
 const answerAngles=lesson.answerFocus||lesson.goals;
 const questionAngles=f.kind==='intro'?lesson.goalFocus||[]:[];
 const focus=new Set(f.kind==='known'?givens:goal?[...lesson.goals,...(lesson.goalFocus||[])]:final?answerAngles:[...r.focus,...questionAngles]),visible=new Set([...givens,...state.revealed,...focus,...(lesson.diagram.symbols||[])]);
 const alternate=overview&&lesson.goalFocus&&focus.size>1?[...focus].at(-1):null;
 if(goal)for(const p of lesson.goalPairs||[])for(const n of p)line(n,'highlight-ray target-line');
 const proven=new Map(),goalLines=new Set((lesson.goalPairs||[]).flat());
 for(const p of state.pairs){for(const n of p.names)line(n,final&&goalLines.has(n)?'highlight-ray final-ray':'highlight-ray proved-ray');if(p.kind==='parallel')for(const n of p.names){if(!proven.has(n))proven.set(n,new Set());for(const m of p.names)proven.get(n).add(m);}}
 if(final)for(const p of lesson.goalPairs||[])for(const n of p)line(n,'highlight-ray final-ray');
 if(final)for(const n of lesson.answerLines||[])line(n,'highlight-ray final-ray');
 if(f.kind==='relation')for(const n of r.lines||[])line(n,'highlight-ray proved-ray');
 const groups=[],visited=new Set();for(const name of proven.keys())if(!visited.has(name)){const group=[],todo=[name];while(todo.length){const n=todo.pop();if(visited.has(n))continue;visited.add(n);group.push(n);for(const q of proven.get(n)||[])todo.push(q);}groups.push(group);}groups.forEach((group,i)=>group.forEach(n=>arrow(n,Math.min(i+1,2),final&&goalLines.has(n))));
 for(const a of lesson.diagram.angles)if(visible.has(a.name))angle(a,state,focus,goal&&lesson.goals.includes(a.name),final&&answerAngles.includes(a.name),questionAngles.includes(a.name),a.name===alternate);
 for(const [index,group] of connectedGroups(lesson.diagram.equal||[]).entries()){const shown=group.map(n=>lesson.diagram.angles.find(a=>a.name===n)).filter(a=>a&&visible.has(a.name));if(shown.length>1)for(const a of shown)equalTick(a,index+1);}
 for(const n of state.right){const a=lesson.diagram.angles.find(a=>a.name===n);if(a)rightMark(a);}
 drawSymbols();
}
function updatePlay(){
 const playing=timer!==null||linePlayback?.playing===true;
 $('play').textContent=playing?'暫停':linePlayback?'繼續旋轉':step===last()?'重新播放':'自動播放';
 $('play').setAttribute('aria-pressed',String(playing));
}
function pause(){
 if(timer!==null)clearTimeout(timer);
 timer=null;
 linePlayback?.stop();
 updatePlay();
}
function keepEquality(s){return s.replace(/=\s*(\d+(?:°(?:\d+′)?)?)/g,'<span class="numeric-equality">= $1</span>');}
function formula(row,calculated){const extra=calculated?row.calc:'',at=row.math.indexOf(' = ');if(at<0||row.reason==='已知'||row.reason==='設數'||row.math.includes('<br>'))return `<div class="formula">${keepEquality(row.math)}${keepEquality(extra)}</div>`;const lhs=row.math.slice(0,at),rhs=row.math.slice(at).trim();return `<div class="formula equation ${plain(lhs).length>7?'long-lhs':''}"><span class="eq-lhs">${lhs}</span><span class="eq-rhs">${keepEquality(rhs)}${keepEquality(extra)}</span></div>`;}
function renderJudgment({check,choice}){
 const prompt=`∠1 和 ∠2 互為${check.term}嗎？`;
 const correct=check.answer?'yes':'no';
 const feedback=choice?`${check.answer?'是':'否'}。${check.reason}`:'';
 $('overview-title').textContent=prompt;
 $('figure-title').textContent='判斷題圖形';
 $('thought').hidden=true;
 $('check-feedback').textContent=feedback;
 for(const answer of ['yes','no']){
  const button=$('check-'+answer);
  button.setAttribute('aria-pressed',String(choice===answer));
  button.classList.toggle('correct',Boolean(choice)&&correct===answer);
 }
 paintFrame(feedback||prompt,null,check.description);
}
function render(){
 const f=frames[step],checking=f.kind==='check';
 $('angle-check').hidden=!checking;
 $('play').hidden=checking;
 $('animation-stage').classList.toggle('checking',checking);
 $('prev').textContent=checking?'上一題':'上一步';
 $('next').textContent=checking?'下一題':'下一步';
 if(checking){renderJudgment(f);return;}
 if(overview&&lesson!==f.lesson){lesson=f.lesson;initDiagram();}
 const r=lesson.rows[f.row],state=rowState(),raw=f.kind==='diagram',goal=f.kind==='goal',final=f.kind==='answer';
 if(overview){
  const caption=f.kind==='intro'?lesson.task:final?plain(lesson.answer):f.kind==='relation'&&r.calc?r.idea:plain(r.math+(f.kind==='calculation'?r.calc:''));
  $('overview-title').textContent=lesson.title;
  const thought=$('thought');
  thought.hidden=Boolean(lesson.concept&&!lesson.definition);
  thought.classList.toggle('worksheet-definition',Boolean(lesson.definition));
  if(lesson.definition){
   const answer=document.createElement(r.term?'strong':'span');
   answer.className='definition-answer';
   answer.textContent=r.term||'＿＿＿＿';
   if(lesson.definitionCue){
    const [before,after]=lesson.definition.split(lesson.definitionCue);
    const cue=document.createElement('span');
    cue.className='definition-cue';
    cue.classList.toggle('active',r.motion==='adjacent');
    cue.textContent=lesson.definitionCue;
    thought.replaceChildren(before,cue,after,' ',answer);
   }else{
    thought.replaceChildren(lesson.definition,' ',answer);
   }
  }else{
   thought.textContent=caption;
  }
  paintFrame(caption,state);
  return;
 }
 const idea=raw?'原圖。':f.kind==='known'?plain(lesson.rows[0].math):goal?lesson.task:final?(lesson.recap||(lesson.goals.length?'回看所求的角。':'回看所證明的直線關係。')):r.idea;
 const spoken=raw?idea:showSolution&&!goal&&!final?plain(r.math+(state.calculated.has(f.row)?r.calc:'')):showSolution&&final?plain(lesson.answer):idea;
 $('solution').hidden=!showSolution||raw;$('show-solution').checked=showSolution;$('demo').setAttribute('data-solution',String(showSolution&&!raw));$('thought').hidden=showSolution&&!goal&&!raw;$('thought').textContent=raw?'':idea;
 $('proof').innerHTML=showSolution?lesson.rows.map((row,i)=>!state.visible.has(i)?'':`<div class="row ${i===f.row&&!final?'active':''}" role="button" tabindex="0" data-to="${i===0?0:frames.findIndex(x=>x.row===i)}" aria-label="查看第 ${i+1} 步：${row.reason}"><div class="cell"><span class="num">${i+1}.</span>${formula(row,state.calculated.has(i))}</div><div class="cell"><span class="num">${i+1}.</span><div>${row.reason}${row.seal?`<p class="proof-seal">${row.seal}</p>`:''}</div></div></div>`).join(''):'';
 if(showSolution&&step!==previousStep&&!final){const row=$('proof').children[$('proof').children.length-1];if(row)row.classList.add('new');}
 $('answer').hidden=!showSolution||!final;$('answer').innerHTML=showSolution&&final?`<span>${lesson.answer}</span>`:'';
 paintFrame(spoken,state);
}
function paintFrame(spoken,state,description=spoken){
 const checking=frames[step].kind==='check';
 $('range').max=last();$('range').value=step;$('range').setAttribute('aria-valuetext',checking?`第 ${step+1} 題`:spoken);$('count').textContent=checking?`${step+1} / ${frames.length}`:`${step} / ${last()}`;$('prev').disabled=step===0;$('next').disabled=step===last();
 $('reset').disabled=step===0&&timer===null&&(!checking||!frames.some(frame=>frame.choice));
 $('announce').textContent=spoken;$('figure-desc').textContent=description;draw(state);updatePlay();previousStep=step;
}
function go(n){pause();step=Math.max(0,Math.min(last(),n));render();}
function advance(){
 if(step>=last()){pause();return;}
 step++;
 render();
 if(step===last()){pause();return;}
 timer=setTimeout(advance,linePlayback?lineCycleDuration:3000);
}
function navigation(){
 const overviewChoice=`<button class="overview-choice" type="button" data-lesson="page-one"${overview?' aria-current="true"':''}>第一頁動畫</button>`;
 $('questions').innerHTML=overviewChoice+CHAPTERS.map(([id,name])=>{
  const buttons=LESSONS.filter(p=>p.chapter===id).map(p=>
   `<button type="button" data-lesson="${p.id}"${!overview&&lesson.id===p.id?' aria-current="true"':''}>第 ${p.number} 題</button>`
  ).join('');
  return `<section aria-labelledby="chapter-${id}"><h2 id="chapter-${id}">${name}</h2><div class="question-grid">${buttons}</div></section>`;
 }).join('');
}
function setQuestionMenu(open,restoreFocus=false){
 $('questions').hidden=!open;
 const toggle=$('question-toggle');
 toggle.setAttribute('aria-expanded',String(open));
 if(restoreFocus)toggle.focus();
}
function setOverviewMode(active){
 overview=active;
 $('demo').classList.toggle('main',!active);
 $('demo').classList.toggle('overview-layout',active);
 $('overview-nav').hidden=!active;
 $('overview-title').hidden=!active;
 $('solution-toggle').hidden=active;
 $('problem').hidden=active;
 $('range').setAttribute('aria-label',active?'動畫步驟':'解答步驟');
 $('animation-stage').setAttribute('aria-label',active?'第一頁動畫':'幾何動畫');
 if(active){
  $('solution').hidden=true;
  $('show-solution').checked=false;
  $('demo').setAttribute('data-solution','false');
 }else{
  $('thought').classList.remove('worksheet-definition');
 }
}
function select(id,n=0,update=true){
 const selected=LESSONS.find(p=>p.id===id);if(!selected)return;pause();setOverviewMode(false);lesson=selected;showSolution=false;previousStep=-1;frames=lessonFrames(lesson,['diagram','known','goal']);step=Math.max(0,Math.min(last(),n));navigation();
 $('problem').innerHTML=`<p>${lesson.number}. 已知：${lesson.statement}</p><p>${lesson.task}</p>`;
 $('problem').setAttribute('aria-label',CHAPTERS.find(c=>c[0]===lesson.chapter)[1]+'第 '+lesson.number+' 題');
 initDiagram();render();if(update)history.replaceState(null,'','#'+lesson.id);
}
 const conceptsButton=$('overview-concepts'),exercisesButton=$('overview-exercises'),judgmentsButton=$('overview-judgments'),conceptChoices=$('overview-concept-choices');
 const conceptButtons=[...conceptChoices.querySelectorAll('button')];
 let selectedConcept=conceptButtons[0].dataset.concept;
 function selectOverview(selection,update=true){
  pause();
  setOverviewMode(true);
  showSolution=true;
  const checking=selection==='judgments',concept=checking||selection==='exercises'?null:selection;
  if(concept)selectedConcept=concept;
  frames=checking?judgmentFrames:OVERVIEW_LESSONS.filter(item=>concept?item.id===concept:!item.concept)
   .flatMap(item=>lessonFrames(item,['intro']).map(frame=>({...frame,lesson:item})));
  step=0;
  previousStep=-1;
  conceptChoices.hidden=!concept;
  conceptsButton.setAttribute('aria-pressed',String(Boolean(concept)));
  exercisesButton.setAttribute('aria-pressed',String(selection==='exercises'));
  judgmentsButton.setAttribute('aria-pressed',String(checking));
  for(const button of conceptButtons)button.setAttribute('aria-pressed',String(button.dataset.concept===concept));
  if(checking){
   $('range').setAttribute('aria-label','判斷題題號');
  }else{
   lesson=frames[0].lesson;
   initDiagram();
  }
  navigation();
  render();
  const hash=checking?'#page-one/judgments':'#page-one';
  if(update&&location.hash!==hash)history.replaceState(null,'',hash);
 }
 conceptsButton.onclick=()=>selectOverview(selectedConcept);
 exercisesButton.onclick=()=>selectOverview('exercises');
 judgmentsButton.onclick=()=>selectOverview('judgments');
 for(const button of conceptButtons)button.onclick=()=>selectOverview(button.dataset.concept);
 $('skip').onclick=e=>{e.preventDefault();$('demo').focus();};
 $('angle-check').onclick=e=>{
  const button=e.target.closest('[data-judgment]');
  if(!button||frames[step].kind!=='check')return;
  frames[step].choice=button.dataset.judgment;
  render();
 };
 $('next').onclick=()=>go(step+1);$('prev').onclick=()=>go(step-1);
 $('reset').onclick=()=>{if(frames===judgmentFrames)for(const frame of frames)frame.choice=null;go(0);};
 $('range').oninput=e=>go(Number(e.target.value));
 $('play').onclick=()=>{
  if(frames===judgmentFrames)return;
  if(timer!==null||linePlayback?.playing){pause();if(step===0)$('reset').disabled=true;return;}
  if(linePlayback){linePlayback.start();updatePlay();return;}
  if(step===last()){step=0;render();}
  timer=setTimeout(advance,1800);
  updatePlay();
  $('reset').disabled=false;
 };
 document.addEventListener('keydown',e=>{
  if(e.target.matches?.('input,button,[role="button"]'))return;
  if(e.key==='ArrowRight'){e.preventDefault();go(step+1);}
  if(e.key==='ArrowLeft'){e.preventDefault();go(step-1);}
 });
 document.addEventListener('visibilitychange',()=>{if(document.hidden){pause();if(step===0&&frames!==judgmentFrames)$('reset').disabled=true;}});
 $('show-solution').onchange=e=>{pause();showSolution=e.target.checked;render();};
 $('question-toggle').addEventListener('click',()=>setQuestionMenu($('questions').hidden));
 $('questions').addEventListener('click',e=>{
  const button=e.target.closest('[data-lesson]');
  if(!button)return;
  setQuestionMenu(false,true);
  if(button.dataset.lesson==='page-one')selectOverview(selectedConcept);
  else select(button.dataset.lesson);
 });
 document.addEventListener('click',e=>{
  if(!$('questions').hidden&&!$('question-picker').contains(e.target))setQuestionMenu(false);
 });
 document.addEventListener('keydown',e=>{
  if(e.key==='Escape'&&!$('questions').hidden){
   e.preventDefault();
   setQuestionMenu(false,true);
   return;
  }
 });
 $('proof').addEventListener('click',e=>{const row=e.target.closest('[data-to]');if(row)go(Number(row.dataset.to));});$('proof').addEventListener('keydown',e=>{if(e.key==='Enter'||e.key===' '){const row=e.target.closest('[data-to]');if(row){e.preventDefault();go(Number(row.dataset.to));}}});
 function fromHash(){
  if(location.hash==='#page-one'){selectOverview(selectedConcept,false);return;}
  if(location.hash==='#page-one/judgments'){selectOverview('judgments',false);return;}
  const match=location.hash.match(/^#((?:cross|perp|parallel)-\d+)(?:\/(\d+))?$/);
  select(match?match[1]:LESSONS[0].id,match?Number(match[2]||0):0,false);
 }
 window.addEventListener('hashchange',fromHash);fromHash();
})();
