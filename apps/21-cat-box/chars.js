/* MonoMint · NO.21 고양이 상자 — 고양이 그림(SVG 문자열). 새 이미지 파일 없음 */
(function () {
'use strict';
const FUR=[['#f39a3d','#c96f1c'],['#4a4450','#2b2630'],['#fffaf2','#d8cbb8'],['#9aa4b2','#6d7887'],['#e9cfa6','#7a5236'],['#f6c9a0','#d9824f'],['#7d6252','#4f3b30'],['#c9c2d6','#948aa8'],['#ffd56b','#d9a21f'],['#8b8f7a','#5f634f'],['#efe3d3','#3b332e']];
/* 모양이 곧 성격: 뚱냥이(chonk)·치즈(long)·삼색(diva)·까망(imp)·아깽이(baby)·액체냥(wavy). WIN 은 완성 때 표정 */
const LOOK={chonk:['#9aa4b2','#6d7887'],long:['#f39a3d','#c96f1c'],diva:['#fffaf2','#c9b49a'],imp:['#4a4450','#2b2630'],baby:['#f3ddb8','#c99f6a'],wavy:['#b9dcea','#6b9db5']};
const WIN={chonk:'loaf',long:'love',diva:'corner',imp:'wink',baby:'love',wavy:'yawn'};
function draw1(cells,S,fur,k,awake){const K=window.CatBox.kind(cells);const has=new Set(cells.map(c=>''+c)),m=Math.max(2,S*.07),d=S-2*m;let s='';const[F,D]=LOOK[K]||fur;
 const body=(c,o)=>{let t='';const R=(x,y,w,h,r)=>`<rect x="${x-o}" y="${y-o}" width="${w+2*o}" height="${h+2*o}" rx="${r?r+o:0}" fill="${c}"/>`;
  for(const[x,y]of cells){const a=has.has(''+[x+1,y]),b=has.has(''+[x,y+1]);t+=R(x*S+m,y*S+m,d,d,S*.4);
   if(a)t+=R(x*S+S/2,y*S+m,S,d,0);if(b)t+=R(x*S+m,y*S+S/2,d,S,0);if(a&&b&&has.has(''+[x+1,y+1]))t+=R(x*S+S/2,y*S+S/2,S,S,0)}return t};
 s+=body(D,Math.max(1,S*.035))+body(F,0);
 const[hx,hy]=cells[0],cx=hx*S+S/2,cy=hy*S+S/2,u=S/100;
 const[tx,ty]=cells[cells.length-1],ex=tx*S+S/2,ey=ty*S+S/2;
 s+=`<path d="M${ex-22*u} ${ey+20*u}q${30*u} ${22*u} ${46*u} ${-4*u}q${8*u} ${-20*u} ${-10*u} ${-22*u}" fill="none" stroke="${D}" stroke-width="${11*u}" stroke-linecap="round"/>`;
 if(K==='diva')cells.forEach(([x,y],i)=>s+=`<ellipse cx="${x*S+S*(i%2?.32:.68)}" cy="${y*S+S*.34}" rx="${22*u}" ry="${18*u}" fill="${i%2?'#4a4450':'#f39a3d'}"/>`);
 if(K==='wavy')for(const[x,y]of cells)s+=`<path class="glint" d="M${x*S+S*.22} ${y*S+S*.76}q${14*u} ${-10*u} ${28*u} 0t${28*u} 0" fill="none" stroke="#fff" stroke-width="${5*u}" stroke-linecap="round" opacity=".8"/>`;
 if(K==='long')for(const[x,y]of cells.slice(1,-1))for(const i of[-1,0,1])s+=`<path d="M${x*S+S/2+i*14*u} ${y*S+S*.2}q${4*u} ${9*u} 0 ${18*u}" stroke="${D}" stroke-width="${6*u}" fill="none" stroke-linecap="round" opacity=".75"/>`;
 const ear=sx=>`<path d="M${cx+sx*36*u} ${cy-4*u}L${cx+sx*33*u} ${cy-43*u}L${cx+sx*6*u} ${cy-27*u}z" fill="${F}" stroke="${D}" stroke-width="${3*u}" stroke-linejoin="round"/><path d="M${cx+sx*29*u} ${cy-20*u}L${cx+sx*29*u} ${cy-34*u}L${cx+sx*17*u} ${cy-27*u}z" fill="#ff9fb0"/>`;
  const ink=F==='#4a4450'?'#ffe58a':'#2b1d18',md=awake===true?'wait':awake||'calm';
 const P_=(d,w,c)=>`<path d="${d}" fill="none" stroke="${c||ink}" stroke-width="${w*u}" stroke-linecap="round" stroke-linejoin="round"/>`;
 const at=(x,y)=>`${cx+x*u} ${cy+y*u}`;
 const dot=(sx,rx,ry)=>`<g class="eye"><ellipse cx="${cx+sx*14*u}" cy="${cy}" rx="${rx*u}" ry="${ry*u}" fill="${ink}"/><circle cx="${cx+(sx*14+2)*u}" cy="${cy-3*u}" r="${2*u}" fill="#fff"/></g>`;
 const arc=(sx,h)=>P_(`M${at(sx*14-8,0)}q${8*u} ${h*u} ${16*u} 0`,4);
 let e='',mo='',ex_='';const w=P_(`M${at(0,16)}q${-5*u} ${7*u} ${-10*u} ${1*u}M${at(0,16)}q${5*u} ${7*u} ${10*u} ${1*u}`,2.2);
 const mark=(t,x,y,cls,size,c)=>`<text class="fx ${cls}" x="${cx+x*u}" y="${cy+y*u}" font-size="${size*u}" text-anchor="middle" fill="${c}" stroke="#fff" stroke-width="${3*u}" paint-order="stroke" font-weight="900">${t}</text>`;
 const blush=`<ellipse cx="${cx-25*u}" cy="${cy+10*u}" rx="${7*u}" ry="${4*u}" fill="#ff7d93" opacity=".6"/><ellipse cx="${cx+25*u}" cy="${cy+10*u}" rx="${7*u}" ry="${4*u}" fill="#ff7d93" opacity=".6"/>`;
 if(md==='love'){e=arc(-1,-10)+arc(1,-10);mo=`<path d="M${at(-8,16)}q${8*u} ${14*u} ${16*u} 0z" fill="#e8607a" stroke="${ink}" stroke-width="${2*u}"/>`;ex_=blush+mark('♥',30,-26,'float',30,'#ff5d7a')+mark('♥',-32,-18,'float late',20,'#ff5d7a')}
 else if(md==='calm'){e=arc(-1,8)+arc(1,8);mo=w;ex_=mark('z',30,-24,'float',24,'#6b7bb8')+mark('Z',42,-38,'float late',28,'#6b7bb8')}
 else if(md==='lonely'){e=dot(-1,6,8)+dot(1,6,8)+P_(`M${at(-22,-13)}l${13*u} ${-5*u}M${at(22,-13)}l${-13*u} ${-5*u}`,3);mo=P_(`M${at(-7,22)}q${7*u} ${-8*u} ${14*u} 0`,2.5);ex_=`<path class="fx drip" d="M${at(32,-18)}q${9*u} ${14*u} 0 ${18*u}q${-9*u} ${-4*u} 0 ${-18*u}z" fill="#8fd0ff" stroke="#3d8fd1" stroke-width="${1.5*u}"/>`}
 else if(md==='grumpy'){e=P_(`M${at(-24,-10)}l${18*u} ${7*u}M${at(24,-10)}l${-18*u} ${7*u}`,4)+dot(-1,4,4)+dot(1,4,4);mo=P_(`M${at(-9,21)}l${5*u} ${-4*u}l${4*u} ${4*u}l${4*u} ${-4*u}l${5*u} ${4*u}`,2.5);ex_=mark('💢',31,-22,'pop',30,'#e23')}
 else if(md==='corner'){e=arc(-1,-10)+arc(1,-10);mo=w;ex_=blush+mark('♥',30,-26,'float',30,'#ff5d7a')+mark('♪',-34,-20,'float late',26,'#8a5a2f')}
 else if(md==='squish'){e=P_(`M${at(-21,-7)}l${13*u} ${7*u}l${-13*u} ${7*u}M${at(21,-7)}l${-13*u} ${7*u}l${13*u} ${7*u}`,4);mo=P_(`M${at(-10,20)}q${5*u} ${-5*u} ${10*u} 0q${5*u} ${5*u} ${10*u} 0`,2.5);ex_=mark('〃',32,-20,'pop',28,'#c0553a')}
 else if(md==='boss'){e=[-1,1].map(i=>`<path d="M${at(i*14-8,-1)}h${16*u}a${8*u} ${8*u} 0 0 1 ${-16*u} 0z" fill="${ink}"/>`).join('');mo=P_(`M${at(-6,20)}q${9*u} ${5*u} ${16*u} ${-4*u}`,3);ex_=`<path class="fx pop" d="M${at(-20,-30)}l${2*u} ${-18*u}l${9*u} ${9*u}l${9*u} ${-13*u}l${9*u} ${13*u}l${9*u} ${-9*u}l${2*u} ${18*u}z" fill="#ffd23f" stroke="#b97d00" stroke-width="${3*u}"/>`}
 else if(md==='loaf'){e=arc(-1,2)+arc(1,2);mo=w+`<ellipse cx="${cx}" cy="${cy+24*u}" rx="${5*u}" ry="${6*u}" fill="#ff8fa0"/>`;ex_=mark('♨',33,-20,'float',28,'#e8590c')}
 else if(md==='lean'){e=dot(-1,5,7)+arc(1,-9);mo=P_(`M${at(-8,18)}q${8*u} ${9*u} ${16*u} 0`,3);ex_=mark('✦',32,-22,'pop',26,'#e8a21c')}
 else if(md==='wow'){e=dot(-1,8,10)+dot(1,8,10);mo=`<ellipse cx="${cx}" cy="${cy+21*u}" rx="${5*u}" ry="${7*u}" fill="#7a2b36"/>`;ex_=mark('!',34,-22,'pop',36,'#e8590c')}
 else if(md==='yawn'){e=arc(-1,-4)+arc(1,-4);mo=`<ellipse cx="${cx}" cy="${cy+21*u}" rx="${10*u}" ry="${11*u}" fill="#7a2b36"/><ellipse cx="${cx}" cy="${cy+27*u}" rx="${6*u}" ry="${4*u}" fill="#ff8fa0"/>`}
 else if(md==='wink'){e=dot(-1,5,7)+arc(1,-9);mo=w+`<ellipse cx="${cx+6*u}" cy="${cy+23*u}" rx="${4*u}" ry="${5*u}" fill="#ff8fa0"/>`}
 else{e=dot(-1,5,7)+dot(1,5,7);mo=w}
 const whisk=P_(`M${at(-22,10)}h${-19*u}M${at(-22,17)}l${-18*u} ${5*u}M${at(22,10)}h${19*u}M${at(22,17)}l${18*u} ${5*u}`,2.2);
 const T={baby:`<path d="M${at(-6,-27)}q${2*u} ${-16*u} ${10*u} ${-13*u}M${at(2,-27)}q${6*u} ${-9*u} ${13*u} ${-6*u}" fill="none" stroke="${D}" stroke-width="${4*u}" stroke-linecap="round"/>`,
  long:P_(`M${at(-23,-8)}h${18*u}M${at(5,-8)}h${18*u}`,3.5),
  chonk:`<circle cx="${cx-27*u}" cy="${cy+15*u}" r="${10*u}" fill="#ff9fb0" opacity=".55"/><circle cx="${cx+27*u}" cy="${cy+15*u}" r="${10*u}" fill="#ff9fb0" opacity=".55"/>`+P_(`M${at(-12,28)}q${12*u} ${8*u} ${24*u} 0`,2.5),
  diva:P_(`M${at(-21,-3)}l${-9*u} ${-6*u}M${at(-19,-8)}l${-6*u} ${-8*u}M${at(21,-3)}l${9*u} ${-6*u}M${at(19,-8)}l${6*u} ${-8*u}`,3)+`<path d="M${at(20,-30)}l${-11*u} ${-7*u}v${14*u}zm0 0l${11*u} ${-7*u}v${14*u}z" fill="#ff5d7a"/>`,
  imp:`<path d="M${at(3,18)}l${8*u} ${1*u}l${-4*u} ${9*u}z" fill="#fff" stroke="${ink}" stroke-width="${1.5*u}"/>`+P_(`M${at(20,-15)}l${10*u} ${10*u}M${at(30,-15)}l${-10*u} ${10*u}`,3,'#c0553a'),
  wavy:[-1,1].map(i=>[0,1,2].map(j=>`<circle cx="${cx+i*(20+j*5)*u}" cy="${cy+(7+(j%2)*5)*u}" r="${1.8*u}" fill="${ink}"/>`).join('')).join('')+P_(`M${at(-2,-22)}q${-10*u} ${-6*u} ${0} ${-10*u}q${10*u} ${-2*u} ${6*u} ${6*u}`,2.5)}[K];
 const paws=md==='love'?[-1,1].map(i=>`<ellipse class="knead k${i>0?2:1}" cx="${cx+i*17*u}" cy="${cy+36*u}" rx="${10*u}" ry="${7*u}" fill="${F}" stroke="${D}" stroke-width="${3*u}"/>`).join(''):'';
 s+=`<g class="head">${ear(-1)}${ear(1)}<ellipse cx="${cx}" cy="${cy+4*u}" rx="${37*u}" ry="${31*u}" fill="${F}"/>${e}<path d="M${at(-4,11)}h${8*u}l${-4*u} ${5*u}z" fill="#e8607a"/>${mo}${whisk}${T}</g>${paws}${ex_}`;
 return `<g class="cat ${md} kd-${K}" style="pointer-events:none">${s}</g>`}
window.CatChars = { draw: draw1, FUR: FUR, win: cells => WIN[window.CatBox.kind(cells)] || 'love' };
}());
