'use strict';
const {app,BrowserWindow,ipcMain,session,dialog}=require('electron');
const fs=require('node:fs'),path=require('node:path'),os=require('node:os'),assert=require('node:assert/strict');
const root=path.resolve(__dirname,'..'),work=fs.mkdtempSync(path.join(os.tmpdir(),'card-list-smoke-'));
const constants=require('../GUI/shared/constants');
for(const [method,name] of Object.entries({getFrontDir:'front',getDoubleSidedDir:'double_sided',getDataDir:'data',getBackDir:'back',getOutputDir:'output',getDecklistDir:'decklist'})) {const dir=path.join(work,name);fs.mkdirSync(dir,{recursive:true});constants[method]=()=>dir;}
let win;const errors=[];
async function js(code){return win.webContents.executeJavaScript(code);}
async function wait(check){const until=Date.now()+10000;while(Date.now()<until){if(await check())return;await new Promise(r=>setTimeout(r,50));}throw new Error('UI timed out: '+errors.join(' | ')+' | '+await js('document.body.innerText'));}
async function run(){
 app.commandLine.appendSwitch('disable-gpu');app.setPath('userData',path.join(work,'electron'));await app.whenReady();
 const cache=path.join(constants.getDataDir(),'card-cache');fs.mkdirSync(cache);
 const id='a'.repeat(32),imagePath=path.join(cache,id+'.png');
 const {nativeImage}=require('electron');
 const printPng=fs.readFileSync(path.join(root,'test/images/1_mtg.png'));
 fs.writeFileSync(imagePath,printPng);
 const printImage=nativeImage.createFromBuffer(printPng);
 const thumbUrl='https://cards.scryfall.io/small/test-front.jpg';
 const frontUrl='https://cards.scryfall.io/png/test-front.png';
 const backUrl='https://cards.scryfall.io/png/test-back.png';
 const sources=new Map([
  [thumbUrl,{mimeType:'image/jpeg',data:printImage.resize({width:160}).toJPEG(85)}],
  [frontUrl,{mimeType:'image/png',data:printPng}],
  [backUrl,{mimeType:'image/jpeg',data:printImage.toJPEG(85)}],
 ]);
 const downloads=new Map();
 session.defaultSession.webRequest.onBeforeRequest({urls:['http://*/*','https://*/*']},({url},cb)=>cb({cancel:!sources.has(url)}));
 session.defaultSession.protocol.interceptBufferProtocol('https',({url},reply)=>{
  if(!sources.has(url)) return reply({error:-2});
  downloads.set(url,(downloads.get(url)||0)+1);
  reply(sources.get(url));
 });
 require('../GUI/Utilities/cardImageCache').registerCardImageCache({app,ipcMain});
 require('../GUI/Utilities/cardWorkerClient').requestCards=async payload=>{
  if(payload.game==='mtg' && payload.op==='import') {
   const printing={id:'test-mtg',name:'Test card',paired:true,faces:[{url:frontUrl,previewUrl:thumbUrl},{url:backUrl}]};
   return {entries:[{id:'mtg-line',name:printing.name,qty:1,printing}],errors:[]};
  }
  if(payload.op==='parse') return {entries:[{id:'line-1',sourceLine:1,name:'Pikachu',qty:2,setCode:'SVI',number:'047'}],errors:[]};
  if(payload.op==='resolve') return {id:'tcg:SVI:047',name:'Pikachu',setCode:'SVI',number:'047',cacheId:id,faces:[{url:require('url').pathToFileURL(imagePath).href}],width:745,height:1040};
  return {released:0};
 };
 require('../GUI/Utilities/ipcHandlers');
 ipcMain.handle('updates:get-state',()=>({status:'idle'}));
 dialog.showMessageBox=async()=>({response:1});
 win=new BrowserWindow({show:false,width:1440,height:1100,webPreferences:{nodeIntegration:true,contextIsolation:false}});
 win.webContents.on('console-message',(_e,level,message)=>{if(level===3)errors.push(message);});
 await win.loadFile(path.join(root,'GUI/CardList/decklist.html'),{query:{game:'pokemon'}});
 await wait(()=>js("!!document.getElementById('longText') && !document.getElementById('longText').disabled"));
 await js("document.getElementById('longText').value='2 Pikachu SVI 047';document.getElementById('longText').dispatchEvent(new Event('input',{bubbles:true}));document.getElementById('longForm').requestSubmit()");
 await wait(()=>js("!document.getElementById('nextCreatePdfBtn').disabled"));
 assert.match(await js('document.body.innerText'),/Pikachu/);
 await js("document.getElementById('longText').value='';document.getElementById('longText').dispatchEvent(new Event('input',{bubbles:true}))");
 assert.equal(await js("document.getElementById('nextCreatePdfBtn').disabled"),true);
 await js("document.getElementById('longText').value='2 Pikachu SVI 047';document.getElementById('longText').dispatchEvent(new Event('input',{bubbles:true}));document.getElementById('longForm').requestSubmit()");
 await wait(()=>js("!document.getElementById('nextCreatePdfBtn').disabled"));
 const screenshot=await win.webContents.capturePage();fs.writeFileSync(path.join(work,'pokemon.png'),screenshot.toPNG());
 await js("document.getElementById('nextCreatePdfBtn').click()");
 await wait(async()=>win.webContents.getURL().includes('/CreatePDF/'));
 assert.equal(fs.readdirSync(constants.getFrontDir()).filter(f=>f.endsWith('.png')).length,2);
 assert.equal(await js("sessionStorage.getItem('onlyFronts')"),'true');
 assert.equal(await js("sessionStorage.getItem('activeGame')"),'pokemon');

 await js("require('../shared/cardList/sessionStore').createStore(sessionStorage,'mtg').save('', 'double_sided')");
 await win.loadFile(path.join(root,'GUI/CardList/decklist.html'),{query:{game:'mtg'}});
 await js("document.getElementById('longText').value='1 Test card';document.getElementById('longForm').requestSubmit()");
 await wait(()=>js(`document.querySelector('#output img')?.dataset.imageSource===${JSON.stringify(frontUrl)} && document.querySelector('#output img').naturalWidth===745`));
 assert.equal(downloads.get(frontUrl),1,'The print PNG loaded in the card list');
 assert.equal(downloads.has(backUrl),false,'The back was not previewed');
 await js("document.getElementById('nextCreatePdfBtn').click()");
 await wait(async()=>win.webContents.getURL().includes('/CreatePDF/'));
 const [exportedFront]=fs.readdirSync(constants.getFrontDir());
 assert.deepEqual(fs.readdirSync(constants.getDoubleSidedDir()),[exportedFront]);
 assert.deepEqual(fs.readFileSync(path.join(constants.getFrontDir(),exportedFront)),printPng,'Next writes the original PNG bytes');
 const exportedBack=fs.readFileSync(path.join(constants.getDoubleSidedDir(),exportedFront));
 assert.equal(exportedBack.subarray(0,8).toString('hex'),'89504e470d0a1a0a','Next still converts JPEG inputs to PNG');
 assert.equal(downloads.get(frontUrl),1,'Next does not download the cached print PNG again');
 assert.equal(downloads.get(backUrl),1,'Next downloads the uncached back once');

 await win.loadFile(path.join(root,'GUI/Home/home.html'));
 assert.equal(await js("document.querySelectorAll('#gamePicker button').length"),22);
 assert.equal(await js("document.querySelector('#gamePicker [data-game=pokemon]').textContent"),'Pokémon');
 assert.equal(await js("document.querySelector('#gamePicker [data-game=mtg]').textContent"),'Magic: The Gathering');
 await win.setSize(680,900); // Electron minimum; renderer widths also tested below.
 await js("document.documentElement.style.width='375px'");
 assert.ok(!errors.some(e=>e.includes('Uncaught')),errors.join('\n'));
 console.log('Card list smoke passed; artifacts: '+work);
 win.destroy();app.quit();
}
run().catch(error=>{console.error(error);if(win)win.destroy();app.exit(1);});
