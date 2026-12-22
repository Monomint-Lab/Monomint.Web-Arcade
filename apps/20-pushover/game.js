
const LEVELS=[
 {moves:2,allies:[[2,3]],foes:[[2,1,'↓'],[2,0,'↓']],hint:'위쪽 적을 아래로 밀면 두 적이 부딪혀요.'},
 {moves:3,allies:[[0,2],[4,2]],foes:[[1,2,'→'],[3,2,'←'],[2,0,'↓']],hint:'양쪽에서 가운데로 몰아넣어 보세요.'},
 {moves:3,allies:[[2,4]],foes:[[2,2,'↓'],[2,1,'↓'],[0,2,'→']],hint:'세로 줄부터 한 번에 정리하세요.'}];
let lv=0,state,history=[],sel=null;
const $=id=>document.getElementById(id),key=(x,y)=>x+','+y;
function load(){const L=LEVELS[lv];state={moves:L.moves,allies:L.allies.map(a=>[...a]),foes:L.foes.map(a=>[...a])};history=[];sel=null;$('result').hidden=true;render('민트 말을 고르세요')}
function render(msg){$('stage').textContent=(lv+1)+' / 3 판';$('turn').textContent='남은 행동 '+state.moves;if(msg)$('msg').textContent=msg;
 const b=$('board');b.innerHTML='';
 for(let y=0;y<5;y++)for(let x=0;x<5;x++){const c=document.createElement('button');c.className='cell';c.setAttribute('aria-label',(x+1)+'열 '+(y+1)+'행');
  const a=state.allies.find(p=>p[0]===x&&p[1]===y),f=state.foes.find(p=>p[0]===x&&p[1]===y);
  if(a){c.innerHTML='<span class="piece allyP">◆</span>';if(sel&&sel[0]===x&&sel[1]===y)c.className+=' sel'}
  if(f)c.innerHTML='<span class="piece foeP">●</span><span class="tele">'+f[2]+'</span>';
  if(sel&&Math.abs(sel[0]-x)+Math.abs(sel[1]-y)===1)c.className+=' target';
  c.onclick=()=>tap(x,y);b.append(c)}}
function tap(x,y){if(state.moves<=0||!state.foes.length)return;
 const a=state.allies.find(p=>p[0]===x&&p[1]===y);
 if(a){sel=[x,y];render('밀 방향의 옆 칸을 누르세요');return}
 if(!sel)return;const dx=x-sel[0],dy=y-sel[1];if(Math.abs(dx)+Math.abs(dy)!==1)return;
 history.push(JSON.stringify(state));state.moves--;
 const foe=state.foes.find(p=>p[0]===x&&p[1]===y);
 if(foe){const nx=x+dx,ny=y+dy,hit=state.foes.find(p=>p!==foe&&p[0]===nx&&p[1]===ny);
   if(hit){state.foes=state.foes.filter(p=>p!==foe&&p!==hit)}
   else if(nx<0||nx>4||ny<0||ny>4){state.foes=state.foes.filter(p=>p!==foe)}
   else{foe[0]=nx;foe[1]=ny}
 }else{const me=state.allies.find(p=>p[0]===sel[0]&&p[1]===sel[1]);me[0]=x;me[1]=y}
 sel=null;
 if(!state.foes.length){render('성공!');$('result').hidden=false;$('resultLine').textContent=(lv+1)+'판 완료 · 남은 행동 '+state.moves;$('next').textContent=lv<2?'다음 판 →':'처음부터 다시';return}
 render(state.moves?'좋아요, 한 번 더':'행동이 끝났어요. 되돌려 보세요')}
$('undo').onclick=()=>{if(history.length){state=JSON.parse(history.pop());sel=null;$('result').hidden=true;render('되돌렸어요')}};
$('hint').onclick=()=>render(LEVELS[lv].hint);
$('reset').onclick=load;
$('next').onclick=()=>{lv=(lv+1)%3;load()};
load();
