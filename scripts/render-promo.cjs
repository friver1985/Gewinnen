const fs = require('node:fs');
const path = require('node:path');
const http = require('node:http');
const { spawn } = require('node:child_process');
const { chromium } = require('../.video-tools/pw/package');
const root = path.resolve(__dirname, '..');
const work = path.join(root, 'media', 'recording');
fs.mkdirSync(work, { recursive: true });
const source = fs.readFileSync(path.join(root, 'index.html'), 'utf8').match(/<script>([\s\S]*?)<\/script>/)[1];
const core = source.slice(0, source.indexOf('// Orthographic projection.'));
fs.writeFileSync(path.join(work, 'engine.js'), `window.demoEngine = new Function('document','localStorage',${JSON.stringify(core + '\nreturn { makeGame, defaults, legal, apply, advance, escorts };')})({querySelectorAll:()=>[]},{getItem:()=>null});\n`);
let renderer = fs.readFileSync(path.join(root, 'three-board.mjs'), 'utf8')
  .replaceAll("'./vendor/", "'../../vendor/")
  .replaceAll("'./board-picking.mjs?v=2'", "'../../board-picking.mjs?v=2'")
  .replace('antialias: true, alpha: true', 'antialias: true, alpha: true, preserveDrawingBuffer: true')
  .replace('animationStart = performance.now()', 'animationStart = window.__videoTime || 0')
  .replace('return sprite;', 'sprite.visible = false; return sprite;')
  .replace('renderer.setAnimationLoop(now => {', 'function drawFrame(now) {')
  .replace('  });\n  resize();\n  return {', `  }\n  resize();\n  return {\n    frame(time) { drawFrame(time); },\n    camera(angle, elevation, radius, targetY = 2, targetZ = 0) {\n      controls.enableDamping = false;\n      controls.target.set(0, targetY, targetZ);\n      camera.position.set(Math.sin(angle) * radius * Math.cos(elevation), targetY + radius * Math.sin(elevation), targetZ + Math.cos(angle) * radius * Math.cos(elevation));\n      controls.update();\n    },`);
if (!renderer.includes('frame(time)')) throw new Error('Renderer export patch failed');
fs.writeFileSync(path.join(work, 'renderer.mjs'), renderer);

const mime = { '.html':'text/html', '.js':'text/javascript', '.mjs':'text/javascript', '.css':'text/css', '.png':'image/png' };
const server = http.createServer((req,res) => {
  if (req.url === '/favicon.ico') { res.writeHead(204).end(); return; }
  const p = path.resolve(root, '.' + decodeURIComponent(new URL(req.url, 'http://localhost').pathname));
  if (!p.startsWith(root + path.sep)) { res.writeHead(403).end(); return; }
  fs.readFile(p,(e,b)=>{if(e){res.writeHead(404).end();return;}res.setHeader('Content-Type',mime[path.extname(p)]||'application/octet-stream');res.end(b);});
});

(async () => {
  await new Promise(resolve => server.listen(0,'127.0.0.1',resolve));
  const executable = 'C:/Program Files/Google/Chrome/Application/chrome.exe';
  const browser = await chromium.launch({ executablePath:executable, headless:true, args:['--hide-scrollbars','--autoplay-policy=no-user-gesture-required'] });
  const page = await browser.newPage({ viewport:{width:1080,height:1920},deviceScaleFactor:1 });
  const errors = [];
  page.on('pageerror',e=>errors.push(e.message));
  page.on('console',m=>{if(m.type()==='error') errors.push(m.text());});
  await page.goto(`http://127.0.0.1:${server.address().port}/media/recording/promo.html`);
  await page.waitForFunction(()=>window.promoReady,{timeout:30000});
  const probe = await page.evaluate(()=>window.promoInfo);
  console.log(JSON.stringify({ready:probe}));
  if (process.env.PROMO_PREVIEW) {
    for(const frame of [0,84,180,315,399,468]) {
      const data = await page.evaluate(frame=>window.drawPromo(frame/30*1000),frame);
      fs.writeFileSync(path.join(work,`portrait-${frame}.png`),Buffer.from(data.split(',')[1],'base64'));
    }
    await browser.close(); server.close(); return;
  }
  const ffmpeg = process.env.PROMO_FFMPEG;
  if (!ffmpeg) throw new Error('PROMO_FFMPEG not set');
  const output = path.join(root,'media','gewinnen-play-demo-portrait.mp4');
  const encoder = spawn(ffmpeg,['-y','-f','image2pipe','-vcodec','png','-framerate','30','-i','pipe:0','-an','-c:v','libx264','-preset','fast','-crf','18','-pix_fmt','yuv420p','-movflags','+faststart',output],{stdio:['pipe','ignore','pipe']});
  let encoderLog = '';
  encoder.stderr.on('data',b=>{encoderLog=(encoderLog+b).slice(-6000);});
  const finished = new Promise((resolve,reject)=>{encoder.on('error',reject);encoder.on('close',code=>code===0?resolve():reject(new Error(encoderLog)));});
  const frames = 495;
  const stills = new Set([0,84,180,315,399,468]);
  for(let frame=0;frame<frames;frame++) {
    const data = await page.evaluate(frame=>window.drawPromo(frame/30*1000),frame);
    const png = Buffer.from(data.split(',')[1],'base64');
    if(stills.has(frame)) fs.writeFileSync(path.join(work,`frame-${String(frame).padStart(3,'0')}.png`),png);
    if(!encoder.stdin.write(png)) await new Promise(resolve=>encoder.stdin.once('drain',resolve));
    if(frame%60===0) console.log(JSON.stringify({frame,total:frames}));
  }
  encoder.stdin.end(); await finished;
  const final = await page.evaluate(()=>window.promoFinal());
  await browser.close(); server.close();
  if(errors.length) throw new Error(JSON.stringify(errors));
  fs.writeFileSync(path.join(work,'verification-portrait.json'),JSON.stringify({frames,fps:30,durationSeconds:frames/30,probe,final,errors},null,2));
  console.log(JSON.stringify({output,bytes:fs.statSync(output).size,final}));
})().catch(e=>{console.error(e);server.close();process.exitCode=1;});
