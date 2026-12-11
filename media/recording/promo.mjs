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
// Black passes during preparation; the cut transitions to another prepared legal position.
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
window.drawPromo=time=>{
  while(eventIndex<events.length&&events[eventIndex][0]<=time){const [t,fn]=events[eventIndex++];fn(t);}
  if(time<9000){const rotation=ease((time-4500)/4000);board.camera(.67-rotation*1.55,.51+rotation*.07,30.8,2,0);}
  else board.camera(2.50,.61,28.0,.75,-2.4);
  board.frame(time);
  ctx.clearRect(0,0,1080,1920);ctx.drawImage(source,0,0,1080,1920);
  if(time>8500 && time<9500){const alpha=1-Math.abs(time-9000)/500;ctx.fillStyle=`rgba(20,36,49,${alpha})`;ctx.fillRect(0,0,1080,1920);}
  return output.toDataURL('image/png');
};
sync(0);
window.promoInfo={preparedActions,legallyPrepared:true,blackPassesDuringPreparation:true,size:[1080,1920]};
window.promoFinal=()=>({winner:game.winner,treasure:game.pieces.find(p=>p.id===treasureId),snapshots});
await document.fonts.ready;
window.promoReady=true;
