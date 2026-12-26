// audio.js с поддельным движком
import fs from 'node:fs'; import assert from 'node:assert';
let live=0,made=0,src=0,next='running'; const node=()=>({gain:{value:0,setValueAtTime(){},linearRampToValueAtTime(){},exponentialRampToValueAtTime(){}},frequency:{setValueAtTime(){},exponentialRampToValueAtTime(){}},Q:{},connect(){},start(){src++},stop(){}});
let T=1000; let stuck=false;
class AC{constructor(){made++;live++;this.state='suspended';this.sampleRate=100;this.t0=T;AC.last=this}
 get currentTime(){return this.fz??(T-this.t0)/1000} createGain(){return node()}createDynamicsCompressor(){return node()}createOscillator(){return node()}createBufferSource(){return node()}createBiquadFilter(){return node()}createBuffer(){return{getChannelData:()=>new Float32Array(4)}}
 resume(){if(this.state==='closed')return Promise.reject(0);if(!stuck)this.state='running';return Promise.resolve()}suspend(){this.state='suspended';return Promise.resolve()}close(){if(this.state==='closed')return Promise.reject(0);live--;this.state='closed';return Promise.resolve()}}
const L={}; const doc={hidden:false,addEventListener:(k,f)=>L[k]=f}; globalThis.window={AudioContext:AC}; globalThis.document=doc; const nav={userAgent:'iPhone',maxTouchPoints:5,audioSession:{type:'auto'}};
Object.defineProperty(globalThis,'navigator',{value:nav,configurable:true}); Object.defineProperty(globalThis,'performance',{value:{now:()=>T},configurable:true});
const tm=[]; globalThis.setTimeout=(f,ms)=>tm.push([T+ms,f]); let iv=[]; globalThis.setInterval=(f,ms)=>{iv.push([ms,f]);return 1};
const adv=ms=>{for(let k=0;k<ms;k+=20){T+=20;for(let i=tm.length;i--;)if(tm[i][0]<=T)tm.splice(i,1)[0][1]();if(T%260<20)iv.forEach(i=>i[1]())}};
const A=await import('../src/audio.js'); const ok=(n,v)=>{console.log(v?'ok ':'НЕТ',n);if(!v)process.exitCode=1};
A.setAudio({snd:1,mus:1}); A.unlock(); ok('playback',nav.audioSession.type==='playback'); adv(1000); ok('музыка идёт',src>0);
let s=src; A.setAudio({snd:1,mus:0}); adv(2000); ok('Мусабака: музыки нет',src===s); A.sfx('tap'); ok('звук есть',src>s);
AC.last.state='interrupted'; stuck=true; A.unlock(); adv(1300); ok('мёртвый: пересобран не больше двух раз',made<=3&&live===1); stuck=false; A.unlock(); ok('следующее касание оживляет',AC.last.state==='running'&&live===1); adv(600); s=src; A.sfx('tap'); ok('звук вернулся',src>s);
let m0=made; for(let i=0;i<50;i++){A.unlock();adv(800)} ok('здоровый не пересоздаётся',made===m0);
AC.last.fz=5; adv(1600); A.unlock(); adv(500); ok('работает, но часы стоят: собран сам, без второго касания',made===m0+1&&live===1&&AC.last.state==='running'); adv(500); s=src; A.sfx('tap'); ok('и звучит',src>s); m0=made; AC.last.state='closed';live--; A.unlock(); ok('закрыт: новый',made===m0+1&&live===1); adv(500);
doc.hidden=true;L.visibilitychange();ok('фон: тихо',AC.last.state==='suspended');doc.hidden=false;L.visibilitychange();await 0;ok('вернулся',AC.last.state==='running');
stuck=true;AC.last.state='interrupted';for(let i=0;i<30;i++){A.unlock();adv(700)}ok('30 касаний при мёртвом: контекст один',live===1);stuck=false;A.unlock();
A.setAudio({snd:0,mus:0});s=src;A.unlock();adv(1000);A.sfx('tap');ok('всё выключено: тихо и чужую музыку не глушим',src===s&&AC.last.state==='suspended'&&nav.audioSession.type==='auto');
A.setAudio({snd:1,mus:0});A.unlock();A.sfx('tap');ok('включил: сразу звук',src>s);
