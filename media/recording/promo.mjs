import { createBoard } from './renderer.mjs';
const E = window.demoEngine;
const board = createBoard(document.querySelector('#stage'), {pick(){},level(){},escape(){}});
const source = document.querySelector('#stage canvas');
const output = document.querySelector('#output'), ctx = output.getContext('2d');
const clone = v => structuredClone(v);
const cfg = { ...E.defaults, mode:'local', builds:['balanced','balanced'] };
let game = E.makeGame(cfg), selected=null, level=0, effect=null;
const knight = game.pieces.find(p=>p.side===0&&p.t==='sword'&&p.x===1);
const whiteKnightId = knight.id;
const snapshots = [];
function whiteTurn(g) { if(g.turn!==0) E.advance(g); }
function action(g,id,kind,x,y,z) {
  whiteTurn(g);
  const p=g.pieces.find(p=>p.id===id);
  const a=E.legal(g,p,false,0).find(a=>a.kind===kind&&a.x===x&&a.y===y&&a.z===z);
  if(!a) throw new Error(`Illegal demo action: ${kind} ${x},${y},${z}`);
  return a;
}
// Create the later position by legal moves from the real starting position.
// Black passes during preparation; the cut is explicitly labeled as another position.
const later=E.makeGame(cfg);
for(const [kind,x,y,z] of [
 ['move',1,6,1],['move',1,5,1],['move',1,4,1],['move',1,3,1],['move',1,2,1],['move',2,2,1],['move',3,2,1],['move',4,2,1],
 ['attack',4,2,0],['move',5,2,1],['move',5,1,1],['move',5,1,0],['attack',5,0,0],['move',5,0,0]
]) { const a=action(later,whiteKnightId,kind,x,y,z); E.apply(later,a); }
if(later.turn===0) E.advance(later); whiteTurn(later);
const laterState=clone(later);
const treasureId=later.pieces.find(p=>p.side===1&&p.t==='treasure').id;
let preparedActions=14;
function sync(time) {
  window.__videoTime=time;
  const p=game.pieces.find(p=>p.id===selected);
  const choices=p?E.legal(game,p,false,game.turn):[];
  board.update(game,choices,selected,level,effect);
}
function select(id,z,time) { selected=id;level=z;effect=null;sync(time); }
function move(id,x,y,z,time) {
  const p=game.pieces.find(p=>p.id===id), before={...p};
  const a=action(game,id,'move',x,y,z);
  const escort=p.t==='treasure'?E.escorts(game,p,game.turn)[0]:null;
  const escortBefore=escort?{...escort}:null;
  const result=E.apply(game,a,escort?.id);
  const movers=[{before,to:result.to,path:result.path}];
  if(escortBefore)movers.push({before:escortBefore,to:before});
  effect={action:{...a,...result.to},actor:before,movers,hidden:new Set(movers.map(m=>m.before.id))};
  selected=null;level=z;sync(time);
  snapshots.push({time,action:a,actual:result.to,winner:game.winner});
}
const events=[
 [900,t=>select(whiteKnightId,1,t)],
 [1700,t=>move(whiteKnightId,1,6,1,t)],
 [3000,t=>select(whiteKnightId,2,t)],
 [3500,t=>move(whiteKnightId,1,6,2,t)],
 [4300,t=>{effect=null;sync(t);}],
 [9000,t=>{game=clone(laterState);selected=null;level=0;effect=null;sync(t);}],
 [10100,t=>select(treasureId,0,t)],
 [11000,t=>move(treasureId,4,1,0,t)],
 [12100,t=>select(treasureId,0,t)],
 [12700,t=>move(treasureId,4,2,0,t)],
 [13800,t=>select(treasureId,0,t)],
 [14500,t=>move(treasureId,4,3,0,t)],
 [15300,t=>{effect=null;sync(t);}]
];
let eventIndex=0;
const ease=t=>{t=Math.max(0,Math.min(1,t));return t*t*(3-2*t);};
function text(s,x,y,size=18,color='#394452',font='sans-serif') { ctx.fillStyle=color;ctx.font=`${size}px ${font}`;ctx.fillText(s,x,y); }
function lines(arr,x,y,size=18,color='#394452',leading=30,font='sans-serif'){arr.forEach((s,i)=>text(s,x,y+i*leading,size,color,font));}
function round(x,y,w,h,r,color){ctx.fillStyle=color;ctx.beginPath();ctx.roundRect(x,y,w,h,r);ctx.fill();}
function sidebar(time) {
  ctx.fillStyle='#f8f6ef';ctx.fillRect(1000,0,280,720);
  ctx.fillStyle='#bd9c5a';ctx.fillRect(1000,0,2,720);
  text('GEWINNEN',1028,51,15,'#8c713c','Georgia');
  text('ゲヴィネン',1026,99,34,'#253247','"Yu Mincho",serif');
  text('立体ボードゲーム',1028,131,16,'#687068');
  ctx.fillStyle='#d8d1bf';ctx.fillRect(1028,160,224,1);
  const stage=time<4500?0:time<9000?1:2;
  const captions=[['地上から、','空中へ。'],['視点を、','自由に回転。'],['相手の宝を、','陣外へ。']];
  lines(captions[stage],1028,221,29,'#253247',45,'"Yu Mincho",serif');
  const description=[['地上と空中3段を使う','立体の盤。','駒は上下にも動きます。'],['空中の駒も、','全段まとめて','見渡せます。'],['自軍の駒が隣接すれば、','相手の宝も動かせます。','陣外へ運び出せば勝利。']];
  lines(description[stage],1028,326,17,'#58625e',31);
  for(let i=0;i<3;i++) {
    const y=478+i*45,active=stage===i;
    round(1028,y-23,224,35,8,active?'#e9e0ca':'#f0ede4');
    text(['駒の上昇','視点の回転','宝を運び出す'][i],1042,y,15,active?'#634e28':'#7d8179');
  }
  text('操作デモ',1028,666,13,'#777e75');
  text('ブラウザで遊べます',1028,692,15,'#475549');
  if(time>=15300){round(1023,189,235,230,13,'#25374c');lines(['白陣営の勝利'],1043,242,25,'#f1dab0',38,'"Yu Mincho",serif');lines(['宝を破壊せず、','相手の陣外へ','運び出しました。'],1043,297,19,'#e2e8e8',34);}
}
function overlay(time){
  const grad=ctx.createLinearGradient(0,0,0,105);grad.addColorStop(0,'#132333d9');grad.addColorStop(1,'#13233300');ctx.fillStyle=grad;ctx.fillRect(0,0,1000,105);
  text('GEWINNEN',30,43,22,'#e2c995','Georgia');
  text('ゲヴィネン',31,73,18,'#e7eeef','"Yu Mincho",serif');
  if(time>=9000&&time<10500){round(29,638,280,41,8,'#142837e8');text('宝の攻防へ ─ 別の局面',44,666,17,'#e0e6df');}
  if(time>=15300){
    const alpha=ease((time-15300)/600);ctx.globalAlpha=alpha;
    round(210,594,580,80,12,'#142736f0');text('宝を陣外へ運び出して勝利',242,644,29,'#f4dfac','"Yu Mincho",serif');ctx.globalAlpha=1;
  }
  if(time>=17400){
    const a=ease((time-17400)/600);ctx.fillStyle=`rgba(14,28,42,${.72*a})`;ctx.fillRect(0,0,1000,720);ctx.globalAlpha=a;
    text('ゲヴィネン',315,285,56,'#f3e3ba','"Yu Mincho",serif');
    text('ブラウザで遊べます',350,348,25,'#e5eeee');
    text('friver1985.github.io/Gewinnen/',245,412,27,'#e4c995');
    text('CPU対戦・同じ端末での2人対戦',312,467,20,'#bdcdcf');ctx.globalAlpha=1;
  }
  // Explicit editorial cut between the two legal gameplay positions.
  if(time>8500&&time<9500){const a=1-Math.abs(time-9000)/500;ctx.fillStyle=`rgba(20,36,49,${a})`;ctx.fillRect(0,0,1000,720);}
}
window.drawPromo=time=>{
  while(eventIndex<events.length&&events[eventIndex][0]<=time){const [t,fn]=events[eventIndex++];fn(t);}
  if(time<9000){const rotation=ease((time-4500)/4000);board.camera(.67-rotation*1.55,.51+rotation*.07,20.8,2,0);}
  else board.camera(2.50,.61,15.8,.75,-2.4);
  board.frame(time);
  ctx.clearRect(0,0,1280,720);ctx.drawImage(source,0,0,1000,720);sidebar(time);overlay(time);
  return output.toDataURL('image/png');
};
sync(0);
window.promoInfo={preparedActions,legallyPrepared:true,blackPassesDuringPreparation:true,size:[1280,720]};
window.promoFinal=()=>({winner:game.winner,treasure:game.pieces.find(p=>p.id===treasureId),snapshots});
await document.fonts.ready;
window.promoReady=true;
