const $=id=>document.getElementById(id);
const PTS={A:1,B:3,C:3,D:2,E:1,F:4,G:2,H:4,I:1,J:8,K:5,L:1,M:3,N:1,O:1,P:3,Q:10,R:1,S:1,T:1,U:1,V:4,W:4,X:8,Y:4,Z:10,'?':0};
const COUNT={A:9,B:2,C:2,D:4,E:12,F:2,G:3,H:2,I:9,J:1,K:1,L:4,M:2,N:6,O:8,P:2,Q:1,R:6,S:4,T:6,U:4,V:2,W:2,X:1,Y:2,Z:1,'?':2};
// Our own symmetrical bonus layout
function bonus(i){
 let r=Math.floor(i/15),c=i%15,a=Math.min(r,14-r),b=Math.min(c,14-c);
 if(a>b)[a,b]=[b,a];
 const k=a+','+b;
 if(['0,2','2,7'].includes(k))return'TW';
 if(['1,1','3,3','4,4','7,7'].includes(k))return'DW';
 if(['1,5','5,5'].includes(k))return'TL';
 if(['0,6','2,4','3,7','4,6','6,6'].includes(k))return'DL';
 return'';
}
let me=localStorage.wcId||(localStorage.wcId=Math.random().toString(36).slice(2));
let S,view,conn,isHost,conns={},dict,placed=[],sel=null,code;
const PRE='wordcrossing-';
const say=t=>$('msg').textContent=t;
const shuffle=a=>{for(let i=a.length-1;i>0;i--){const j=Math.random()*(i+1)|0;[a[i],a[j]]=[a[j],a[i]]}return a};
const draw=p=>{while(p.rack.length<7&&S.bag.length)p.rack.push(S.bag.pop())};

/* ---------- host: keeps the real game ---------- */
function startHost(saved){
 isHost=true;
 code=saved?saved.code:Math.random().toString(36).slice(2,7).toUpperCase();
 S=saved||{code,players:[{id:me,name:myName(),rack:[],score:0}],board:Array(225).fill(null),bag:[],turn:0,on:false,idle:0,last:'',limit:+$('limit').value,end:0};
 fetch('https://raw.githubusercontent.com/dolph/dictionary/master/enable1.txt')
  .then(r=>{if(!r.ok)throw 0;return r.text()})
  .then(t=>dict=new Set(t.toUpperCase().split(/\s+/)))
  .catch(()=>say('Word list did not load, so words are not being checked.'));
 if(saved)arm();
 setInterval(()=>{if(S.on&&!S.over&&S.limit&&Date.now()>S.end)act(S.players[S.turn].id,{type:'pass',timeout:true})},500);
 const peer=new Peer(PRE+code);
 peer.on('open',broadcast);
 peer.on('error',()=>say('Connection problem. Reload to try again.'));
 peer.on('connection',c=>c.on('data',m=>{
  if(m.type==='join'){
   let p=S.players.find(p=>p.id===m.id);
   if(!p){
    if(S.on||S.players.length>=4)return c.send({error:'Room is full or the game has started.'});
    S.players.push({id:m.id,name:m.name,rack:[],score:0});
   }
   c.pid=m.id;conns[m.id]=c;broadcast();
  }else if(c.pid)act(c.pid,m);
 }));
}
function arm(){S.end=Date.now()+(S.limit||0)*1000}
function viewFor(id){
 return{code:S.code,remain:S.on&&!S.over&&S.limit?Math.max(0,S.end-Date.now()):null,board:S.board,turn:S.turn,on:S.on,over:S.over,last:S.last,left:S.bag.length,
  players:S.players.map(p=>({id:p.id,name:p.name,score:p.score})),
  rack:(S.players.find(p=>p.id===id)||{}).rack||[]};
}
function broadcast(){
 localStorage.wcGame=JSON.stringify(S);
 for(const id in conns)if(conns[id].open)conns[id].send({view:viewFor(id)});
 show(viewFor(me));
}
function reply(id,text){id===me?say(text):conns[id].send({error:text})}
function act(id,m){
 if(m.type==='start'&&id===me&&!S.on){
  for(const l in COUNT)for(let i=0;i<COUNT[l];i++)S.bag.push(l);
  shuffle(S.bag);S.players.forEach(draw);S.on=true;arm();return broadcast();
 }
 const p=S.players[S.turn];
 if(!S.on||S.over||p.id!==id)return;
 const rack=[...p.rack];
 const take=l=>{const i=rack.indexOf(l);if(i<0)return false;rack.splice(i,1);return true};
 if(m.type==='pass'){S.idle++;S.last=p.name+(m.timeout?' ran out of time.':' passed.')}
 else if(m.type==='swap'){
  if(S.bag.length<7)return reply(id,'Swapping needs at least 7 tiles in the bag.');
  if(!m.tiles.every(take))return;
  p.rack=rack;draw(p);S.bag.push(...m.tiles);shuffle(S.bag);S.idle++;S.last=p.name+' swapped tiles.';
 }else if(m.type==='play'){
  const r=score(m.tiles);
  if(r.error)return reply(id,r.error);
  if(!m.tiles.every(t=>take(t.blank?'?':t.l)))return;
  m.tiles.forEach(t=>S.board[t.i]={l:t.l,blank:t.blank});
  p.rack=rack;draw(p);p.score+=r.total;S.idle=0;
  S.last=p.name+' played '+r.words.join(', ')+' for '+r.total+'.';
 }else return;
 if(!p.rack.length||S.idle>=6){
  S.over=true;let sum=0;
  S.players.forEach(q=>{const v=q.rack.reduce((s,l)=>s+PTS[l],0);q.score-=v;sum+=v});
  if(!p.rack.length)p.score+=sum;
 }else{S.turn=(S.turn+1)%S.players.length;arm()}
 broadcast();
}
function score(tiles){
 const fail=error=>({error}),b=[...S.board];
 if(!tiles.length)return fail('Place some tiles first.');
 for(const t of tiles){if(b[t.i])return fail('That square is taken.');b[t.i]={l:t.l,blank:t.blank,new:true}}
 const rows=new Set(tiles.map(t=>t.i/15|0)),cols=new Set(tiles.map(t=>t.i%15));
 if(rows.size>1&&cols.size>1)return fail('Tiles must be in one row or column.');
 const ix=tiles.map(t=>t.i).sort((x,y)=>x-y),step=rows.size===1?1:15;
 for(let i=ix[0];i<=ix[ix.length-1];i+=step)if(!b[i])return fail('No gaps allowed in your word.');
 const near=i=>[i-15,i+15,i%15?i-1:-1,i%15<14?i+1:-1].some(n=>S.board[n]);
 if(S.board.every(x=>!x)){
  if(!ix.includes(112)||ix.length<2)return fail('The first word needs 2+ letters and must cover the centre.');
 }else if(!ix.some(near))return fail('Connect to a word on the board.');
 const seen=new Set,words=[];let total=0;
 for(const t of tiles)for(const d of[1,15]){
  const same=(x,y)=>y>=0&&y<225&&(d===15||(x/15|0)===(y/15|0));
  let s=t.i;while(same(s,s-d)&&b[s-d])s-=d;
  if(seen.has(d+':'+s))continue;seen.add(d+':'+s);
  let w='',sum=0,mult=1;
  for(let i=s;i<225&&b[i]&&same(s,i);i+=d){
   const x=b[i],bn=x.new?bonus(i):'';
   w+=x.l;sum+=(x.blank?0:PTS[x.l])*(bn==='DL'?2:bn==='TL'?3:1);
   mult*=bn==='DW'?2:bn==='TW'?3:1;
  }
  if(w.length<2)continue;
  if(dict&&!dict.has(w))return fail(w+' is not in the word list.');
  words.push(w);total+=sum*mult;
 }
 if(!words.length)return fail('Make a word of at least 2 letters.');
 return{words,total:total+(tiles.length===7?50:0)};
}

/* ---------- guest ---------- */
function join(c){
 code=c;const peer=new Peer();say('Connecting…');
 peer.on('open',()=>{
  conn=peer.connect(PRE+code);
  conn.on('open',()=>conn.send({type:'join',id:me,name:myName()}));
  conn.on('data',m=>m.view?show(m.view):say(m.error));
  conn.on('close',()=>say('Lost the host. Reload and join again.'));
 });
 peer.on('error',()=>say('Room not found. Check the code and that the host has the page open.'));
}
const send=m=>isHost?act(me,m):conn.send(m);

/* ---------- screen ---------- */
const myName=()=>$('name').value.trim()||'Player';
function show(v){
 if(!view||view.last!==v.last||view.turn!==v.turn){placed=[];sel=null;say(v.last)}
 view=v;deadline=v.remain===null?0:Date.now()+v.remain;tick();render();
}
const face=(l,blank)=>l==='?'?'':l+'<small>'+(blank?0:PTS[l])+'</small>';
function el(cls,html,fn){const d=document.createElement('div');d.className=cls;d.innerHTML=html;d.onclick=fn;return d}
function render(){
 const v=view,mine=v.on&&!v.over&&v.players[v.turn].id===me;
 $('lobby').hidden=true;$('game').hidden=!v.on;
 const info=$('info');
 info.textContent='Room code: '+v.code;
 $('bar').hidden=!v.on;$('left').textContent=v.left+' tiles left';
 v.players.forEach((p,i)=>info.append(el('',''),Object.assign(el('',''),{textContent:(v.on&&!v.over&&i===v.turn?'▶ ':'')+p.name+': '+p.score})));
 if(v.over)info.append(el('','<b>Game over</b>'));
 if(!v.on&&isHost){const b=document.createElement('button');b.textContent='Start game';b.disabled=v.players.length<2;b.onclick=()=>send({type:'start'});info.append(b)}
 $('board').replaceChildren(...v.board.map((x,i)=>{
  const n=placed.find(p=>p.i===i),t=x||n,bn=bonus(i);
  const d=el('c '+(t?'f'+(n?' new':''):bn),t?face(t.l,t.blank):i===112?'★':bn,()=>tap(i));
  d.dataset.i=i;if(n)d.dataset.k=n.k;return d;
 }));
 const used=placed.map(p=>p.k);
 $('rack').replaceChildren(...v.rack.map((l,k)=>used.includes(k)?el('c',''):el('t'+(sel===k?' sel':''),face(l),()=>{sel=sel===k?null:k;render()})).map((d,k)=>{d.classList.add('t');if(!used.includes(k))d.dataset.k=k;return d}));
 ['play','swap','pass'].forEach(id=>$(id).disabled=!mine);
}
function tap(i){
 const n=placed.findIndex(p=>p.i===i);
 if(n>=0)placed.splice(n,1);
 else if(sel!==null&&!view.board[i]){
  let l=view.rack[sel],blank=l==='?';
  if(blank){l=(prompt('Which letter is the blank?')||'').toUpperCase();if(!/^[A-Z]$/.test(l))return}
  placed.push({i,l,blank,k:sel});sel=null;
 }
 render();
}
$('play').onclick=()=>send({type:'play',tiles:placed});
$('recall').onclick=()=>{placed=[];sel=null;render()};
$('shuffle').onclick=()=>{placed=[];sel=null;shuffle(view.rack);render()};
$('swap').onclick=()=>sel===null?say('Select a tile to swap.'):send({type:'swap',tiles:[view.rack[sel]]});
$('pass').onclick=()=>send({type:'pass'});
$('name').value=localStorage.wcName||'';
const remember=()=>localStorage.wcName=$('name').value;
$('host').onclick=()=>{
 remember();
 const old=JSON.parse(localStorage.wcGame||'null');
 startHost(old&&!old.over&&old.on&&confirm('Resume your last game?')?old:null);
};
$('join').onclick=()=>{remember();join($('code').value.trim().toUpperCase())};

/* ---------- timer ---------- */
var deadline=0;
function tick(){
 const s=deadline?Math.max(0,Math.ceil((deadline-Date.now())/1000)):null;
 $('clock').textContent=s===null?'':Math.floor(s/60)+':'+String(s%60).padStart(2,'0');
 $('clock').className=s!==null&&s<=15?'low':'';
}
setInterval(tick,250);

/* ---------- drag and drop (mouse and touch) ---------- */
let drag=null,dragged=0;
addEventListener('pointerdown',e=>{
 const d=e.target.closest('[data-k]');
 if(d)drag={k:+d.dataset.k,x:e.clientX,y:e.clientY,src:d,ghost:null};
});
addEventListener('pointermove',e=>{
 if(!drag||(!drag.ghost&&Math.hypot(e.clientX-drag.x,e.clientY-drag.y)<8))return;
 if(!drag.ghost){
  drag.ghost=document.createElement('div');drag.ghost.className='ghost';
  drag.ghost.innerHTML=drag.src.innerHTML;document.body.append(drag.ghost);
 }
 drag.ghost.style.left=e.clientX+'px';drag.ghost.style.top=e.clientY+'px';
});
function drop(e){
 const d=drag;drag=null;
 if(!d||!d.ghost)return;
 d.ghost.remove();dragged=Date.now();
 if(e.type==='pointercancel')return;
 const to=document.elementFromPoint(e.clientX,e.clientY);
 if(!to)return;
 const cell=to.closest('[data-i]'),n=placed.findIndex(p=>p.k===d.k);
 if(cell){
  const i=+cell.dataset.i;
  if(view.board[i]||placed.some(p=>p.i===i))return;
  if(n>=0)placed[n].i=i;else{sel=d.k;return tap(i)}
 }else if(to.closest('#rack')&&n>=0)placed.splice(n,1);
 sel=null;render();
}
addEventListener('pointerup',drop);addEventListener('pointercancel',drop);
addEventListener('click',e=>{if(Date.now()-dragged<100)e.stopPropagation()},true);

/* tile logo */
for(const c of 'WORD    CROSSING')document.querySelector('h1').append(el(c===' '?'':'logo',c.trim()));