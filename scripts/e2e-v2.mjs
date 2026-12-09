import { createServer } from "node:http";
import { readFileSync, existsSync } from "node:fs";
import { extname, resolve, normalize } from "node:path";
import { chromium, webkit } from "playwright";
import assert from "node:assert/strict";
const root=resolve("v2"), types={".html":"text/html",".js":"text/javascript",".css":"text/css"};
const server=createServer((req,res)=>{const pathname=decodeURIComponent(new URL(req.url,"http://localhost").pathname);const relative=normalize(pathname==="/"?"index.html":pathname.slice(1));const path=resolve(root,relative);if(!path.startsWith(root)||!existsSync(path)){res.writeHead(404);res.end("Not found");return}res.writeHead(200,{"content-type":types[extname(path)]||"application/octet-stream"});res.end(readFileSync(path))});
const authMock="const state=globalThis.__fakeAuth ||= {user:null,listeners:[]};\nexport const getAuth=()=>state;\nexport const createUserWithEmailAndPassword=async(_a,email)=>{state.user={uid:email.toLowerCase(),email};state.listeners.forEach(fn=>fn(state.user));return {user:state.user}};\nexport const signInWithEmailAndPassword=async(_a,email)=>{state.user={uid:email.toLowerCase(),email};state.listeners.forEach(fn=>fn(state.user));return {user:state.user}};\nexport const sendPasswordResetEmail=async()=>{};\nexport const signOut=async()=>{state.user=null;state.listeners.forEach(fn=>fn(null))};\nexport const onAuthStateChanged=(_a,fn)=>{state.listeners.push(fn);queueMicrotask(()=>fn(state.user));return()=>{state.listeners=state.listeners.filter(x=>x!==fn)}};";
const appMock="export const initializeApp=config=>({config});";
const firestoreMock="const saved=JSON.parse(localStorage.getItem('__fakeFirestoreDocs')||'[]');\nconst state=globalThis.__fakeFirestore ||= {docs:new Map(saved),watchers:new Map()};\nexport const getFirestore=()=>state;\nexport const collection=(_db,...parts)=>({path:parts.join('/')});\nexport const doc=(parent,...parts)=>({path:parent.path?[parent.path,...parts].join('/'):parts.join('/')});\nconst snapshot=path=>({docs:[...state.docs.entries()].filter(([key])=>key.startsWith(path+'/')&&!key.slice(path.length+1).includes('/')).map(([key,value])=>({id:key.split('/').at(-1),ref:{path:key},data:()=>value}))});\nconst notify=path=>queueMicrotask(()=>(state.watchers.get(path)||[]).forEach(fn=>fn(snapshot(path))));\nglobalThis.addEventListener('storage',event=>{if(event.key==='__fakeFirestoreDocs'&&event.newValue){state.docs.clear();for(const [key,value] of JSON.parse(event.newValue))state.docs.set(key,value);for(const path of state.watchers.keys())notify(path)}});\nexport const getDocs=async ref=>snapshot(ref.path);\nexport const getDoc=async ref=>{if(globalThis.__delayLegacyReads&&/\\/(?:previewData|appData)\\//.test(ref.path)){state.legacyReads=(state.legacyReads||0)+1;if(state.legacyReads===1)await new Promise(resolve=>setTimeout(resolve,500))}const value=state.docs.get(ref.path);return {exists:()=>value!==undefined,data:()=>value}};\nexport const onSnapshot=(ref,next)=>{const list=state.watchers.get(ref.path)||[];list.push(next);state.watchers.set(ref.path,list);queueMicrotask(()=>next(snapshot(ref.path)));return()=>state.watchers.set(ref.path,(state.watchers.get(ref.path)||[]).filter(fn=>fn!==next))};\nexport const writeBatch=()=>{const ops=[];return {set:(ref,value)=>ops.push({type:'set',ref,value}),delete:ref=>ops.push({type:'delete',ref}),commit:async()=>{if(state.offline)throw new Error('simulated offline');const touched=new Set();for(const op of ops){if(op.type==='set')state.docs.set(op.ref.path,structuredClone(op.value));else state.docs.delete(op.ref.path);touched.add(op.ref.path.split('/').slice(0,-1).join('/'))}touched.forEach(notify);localStorage.setItem('__fakeFirestoreDocs',JSON.stringify([...state.docs.entries()]))}}};";
const ocrMock="globalThis.Tesseract={createWorker:async()=>({recognize:async file=>{if(file?.name?.includes('fail'))throw new Error('simulated OCR failure');return {data:{text:file?.name?.includes('multi')?'ยอดเงิน 50.00 บาท\\nยอดโอน 60.00 บาท':'ยอดเงิน 99.00 บาท'}}},terminate:async()=>{}})};"
let browser;
try {
 await new Promise(resolve=>server.listen(0,"127.0.0.1",resolve));
 const address=server.address();browser=await chromium.launch({headless:true});
 const context=await browser.newContext({viewport:{width:390,height:844},acceptDownloads:true}),page=await context.newPage(),errors=[];
 page.on("pageerror",e=>{if(errors.length<5)errors.push(e.stack||e.message)});
 await page.route("https://www.gstatic.com/firebasejs/**",async route=>{const url=route.request().url(),body=url.includes("firebase-app.js")?appMock:url.includes("firebase-auth.js")?authMock:firestoreMock;await route.fulfill({status:200,contentType:"text/javascript",body})});
 await page.addInitScript(ocrMock);
 await page.addInitScript(() => localStorage.setItem('__fakeFirestoreDocs', JSON.stringify([["users/first@example.com/previewData/main", { entries: [{ id: "legacy-cloud", title: "Legacy cloud item", amount: 88, dueDate: "2026-12-09", category: "ทั่วไป", bank: "" }], templates: [], cardPayments: [], transferPayments: [], categories: [], settings: {} }]])));
 await page.addInitScript(() => localStorage.setItem('myExpenses.v2.user.first@example.com', JSON.stringify({
  schemaVersion: 1,
  entries: [{ id: "local-only", title: "Local-only item", amount: 77, dueDate: "2026-12-09", category: "ทั่วไป", bank: "", paymentMethod: "other", createdAt: 2, updatedAt: 2 }],
  templates: [], cardPayments: [], transferPayments: [], categories: [], settings: {}
 })));
 await page.route(/https:\/\/(?:cdn\.jsdelivr\.net|unpkg\.com)\/(?:npm\/)?tesseract\.js@5\/dist\/tesseract\.min\.js/,route=>route.fulfill({status:200,contentType:"text/javascript",body:ocrMock}));
 await page.goto("http://127.0.0.1:"+address.port+"/",{waitUntil:"networkidle"});
 assert.equal(await page.locator("#tab-slip").isVisible(),false,"slip tab must be hidden before selection");
 assert.equal(await page.locator("#slipFile").getAttribute("capture"),null,"slip picker must allow gallery selection");
 assert.equal(await page.locator("#authScreen").isVisible(),true);
 await page.locator("#authEmail").fill("first@example.com");await page.locator("#authPassword").fill("password123");await page.locator("#loginBtn").click();
 await page.locator("#appScreen").waitFor({state:"visible"});await page.waitForFunction(()=>document.querySelector("#syncStatus")?.textContent==="ซิงค์แล้ว");await page.locator("#expenseList").getByText("Legacy cloud item",{exact:true}).waitFor();
 await page.locator("#expenseList").getByText("Local-only item",{exact:true}).waitFor();
 const today=await page.evaluate(()=>new Date().toLocaleDateString("en-CA"));
 await page.locator('#expenseForm [name="title"]').fill("Internet bill");await page.locator('#expenseForm [name="amount"]').fill("99");await page.locator('#expenseForm [name="dueDate"]').fill(today);await page.locator('#expenseForm [name="category"]').fill("Utilities");await page.locator("#expenseForm button[type=submit]").click();await page.getByText("Internet bill",{exact:true}).waitFor();
 await page.locator('#expenseForm [name="title"]').fill("Credit card coffee");await page.locator('#expenseForm [name="amount"]').fill("500");await page.locator('#expenseForm [name="dueDate"]').fill(today);await page.locator('#expenseForm [name="category"]').fill("Food");await page.locator('#expenseForm [name="kind"]').selectOption("credit");await page.locator('#expenseForm [name="bank"]').fill("กสิกรไทย (KBank)");await page.locator("#expenseForm button[type=submit]").click();await page.getByText("Credit card coffee",{exact:true}).waitFor();
 await page.locator('#expenseForm [name="title"]').fill("Credit card books");await page.locator('#expenseForm [name="amount"]').fill("300");await page.locator('#expenseForm [name="dueDate"]').fill(today);await page.locator('#expenseForm [name="kind"]').selectOption("credit");await page.locator('#expenseForm [name="bank"]').fill("กสิกรไทย (KBank)");await page.locator("#expenseForm button[type=submit]").click();await page.getByText("Credit card books",{exact:true}).waitFor();
 await page.locator('#expenseForm [name="title"]').fill("Credit card meal");await page.locator('#expenseForm [name="amount"]').fill("100");await page.locator('#expenseForm [name="dueDate"]').fill(today);await page.locator('#expenseForm [name="kind"]').selectOption("credit");await page.locator('#expenseForm [name="bank"]').fill("กสิกรไทย (KBank)");await page.locator("#expenseForm button[type=submit]").click();await page.waitForTimeout(500);const mealState=await page.evaluate(()=>({list:document.querySelector("#expenseList")?.textContent,toast:document.querySelector("#toast")?.textContent,records:[...globalThis.__fakeFirestore.docs.entries()].filter(([path])=>path.includes("/expenses/")).map(([path,value])=>({path,title:value.title,bank:value.bank,paymentMethod:value.paymentMethod,paid:value.paid}))}));assert.ok(mealState.list.includes("Credit card meal"),"meal expense failed to save: "+JSON.stringify(mealState));
 await page.locator('[data-tab="plans"]').click();
 await page.locator('#recurringForm [name="durationMonths"]').selectOption("custom");
 await page.locator('#recurringForm [name="title"]').fill("Invalid custom recurring");
 await page.locator('#recurringForm [name="amount"]').fill("100");
 await page.locator('#recurringForm [name="startDate"]').fill(today);
 await page.locator('#recurringForm button[type=submit]').click();
 await page.getByText("กรุณากำหนดระยะเวลา 1–360 เดือน").waitFor();
 assert.equal(await page.locator("#planList").getByText("Invalid custom recurring",{exact:true}).count(),0,"empty custom duration must not silently become indefinite");
 await page.locator('#recurringForm [name="title"]').fill("Monthly rent");await page.locator('#recurringForm [name="amount"]').fill("9000");await page.locator('#recurringForm [name="startDate"]').fill(today);await page.locator('#recurringForm [name="durationMonths"]').selectOption("3");await page.locator('#recurringForm button[type=submit]').click();await page.locator("#planList").getByText("Monthly rent",{exact:true}).waitFor();
 await page.locator('#installmentForm [name="title"]').fill("Phone installment");await page.locator('#installmentForm [name="amount"]').fill("1500");await page.locator('#installmentForm [name="startDate"]').fill(today);await page.locator('#installmentForm [name="totalMonths"]').fill("3");await page.locator('#installmentForm button[type=submit]').click();await page.locator("#planList").getByText("Phone installment",{exact:true}).waitFor();
 await page.locator('[data-tab="expenses"]').click();
 for (const [title,amount] of [["Ambiguous A","50"],["Ambiguous B","60"]]) {
  await page.locator('#expenseForm [name="title"]').fill(title);await page.locator('#expenseForm [name="amount"]').fill(amount);await page.locator('#expenseForm [name="dueDate"]').fill(today);await page.locator("#expenseForm button[type=submit]").click();
 }
 await page.locator('[data-tab="slip"]').click();await page.locator("#slipFile").setInputFiles({name:"slip.png",mimeType:"image/png",buffer:Buffer.from("fake image bytes")});await page.locator("#ocrBtn").click();await page.waitForFunction(()=>!document.querySelector("#ocrResult").classList.contains("hidden") || document.querySelector("#ocrStatus").textContent.startsWith("OCR ไม่สำเร็จ"),{timeout:12000});
 assert.equal(await page.locator("#ocrResult").isVisible(),true,"OCR panel did not open: "+await page.locator("#ocrStatus").textContent());assert.equal(await page.locator("#manualTransferAmount").inputValue(),"99");assert.equal(await page.locator("#slipFile").evaluate(el=>el.files.length),0);await page.locator('[name="transferExpense"]').check();await page.locator("#confirmTransfer").click();await page.getByText("จับคู่รายการสำเร็จ").waitFor();
 await page.locator("#slipFile").setInputFiles({name:"multi.png",mimeType:"image/png",buffer:Buffer.from("fake image bytes")});await page.locator("#ocrBtn").click();await page.locator("#ocrResult").waitFor({state:"visible"});
 assert.equal(await page.locator("#ocrAmount").inputValue(),"","multiple OCR amounts must not preselect a value");
 assert.equal(await page.locator("#transferCandidates input[type=radio]").count(),0,"multiple amounts must not auto-select an expense");
 await page.locator("#ocrAmount").selectOption("50");assert.equal(await page.locator("#transferCandidates input[type=radio]").count(),1);
 await page.locator('[name="transferExpense"]').check();await page.locator("#confirmTransfer").click();await page.getByText("จับคู่รายการสำเร็จ").waitFor();
 await page.locator("#slipFile").setInputFiles({name:"fail.png",mimeType:"image/png",buffer:Buffer.from("fake image bytes")});await page.locator("#ocrBtn").click();await page.locator("#ocrResult").waitFor({state:"visible"});
 assert.ok((await page.locator("#ocrStatus").textContent()).includes("OCR ไม่สำเร็จ"));await page.locator("#manualTransferAmount").fill("60");assert.equal(await page.locator("#transferCandidates input[type=radio]").count(),1);await page.locator("#cancelTransfer").click();
 await page.locator('[data-tab="card"]').click();await page.locator('#cardForm [name="issuer"]').fill("กสิกรไทย (KBank)");await page.locator('#cardForm [name="statementMonth"]').fill(today.slice(0,7));await page.locator('#cardForm [name="paidAt"]').fill(today);await page.locator('#cardForm [name="paymentAmount"]').fill("800");const beforeCard=await page.locator("#cardCandidates").evaluate(el=>({count:el.querySelectorAll("input").length,text:el.textContent}));const cardDocs=await page.evaluate(()=>[...globalThis.__fakeFirestore.docs.entries()].filter(([path])=>path.includes("/expenses/")).map(([path,value])=>({path,title:value.title,bank:value.bank,paymentMethod:value.paymentMethod,dueDate:value.dueDate,paid:value.paid,deletedAt:value.deletedAt})));assert.equal(beforeCard.count,3,"expected three unpaid credit card items before partial payment: "+JSON.stringify({beforeCard,cardDocs}));await page.locator("#cardCandidates input[type=checkbox]").nth(0).check();await page.locator("#cardCandidates input[type=checkbox]").nth(1).check();await page.locator("#cardForm button[type=submit]").click();await page.locator('#cardForm [name="issuer"]').fill("กสิกรไทย (KBank)");await page.locator('#cardForm [name="statementMonth"]').fill(today.slice(0,7));await page.locator('#cardForm [name="issuer"]').dispatchEvent("change");await page.locator('#cardForm [name="statementMonth"]').dispatchEvent("change");await page.waitForTimeout(500);const cardState=await page.locator("#cardCandidates").evaluate(el=>({count:el.querySelectorAll("input").length,text:el.textContent,toast:document.querySelector("#toast")?.textContent}));assert.equal(cardState.count,1,"partial card payment should leave only unselected item: "+JSON.stringify(cardState));assert.ok(cardState.text.includes("Credit card meal"),"unselected card expense must remain unpaid");
 await page.locator('[data-tab="expenses"]').click();
 const coffeeRow=page.locator("#expenseList .item").filter({hasText:"Credit card coffee"});
 await coffeeRow.locator("[data-unpay]").click();
 await page.waitForFunction(()=>document.querySelector("#historyList")?.textContent.includes("ยกเลิกบางรายการ"));
 assert.ok((await page.locator("#expenseList .item").filter({hasText:"Credit card coffee"}).textContent()).includes("ค้างชำระ"),"single-item unpay must restore only that expense");
 assert.ok((await page.locator("#expenseList .item").filter({hasText:"Credit card books"}).textContent()).includes("ชำระแล้ว"),"other linked expense must remain paid");
 assert.ok((await page.locator("#expenseList .item").filter({hasText:"Credit card meal"}).textContent()).includes("ค้างชำระ"),"unselected expense must remain unpaid");
 await page.locator('[data-tab="history"]').click();assert.ok(await page.locator("#historyList .item").count()>=3);await page.locator('[data-tab="backup"]').click();const downloadPromise=page.waitForEvent("download");await page.locator("#exportBtn").click();const download=await downloadPromise;assert.ok(download.suggestedFilename().endsWith(".json"));const stream=await download.createReadStream(),chunks=[];for await(const chunk of stream)chunks.push(chunk);page.once("dialog",dialog=>dialog.accept());await page.locator("#importFile").setInputFiles({name:"restore.json",mimeType:"application/json",buffer:Buffer.concat(chunks)});await page.locator('[data-tab="expenses"]').click();await page.locator("#expenseList").getByText("Internet bill",{exact:true}).waitFor();
 const persisted=await page.evaluate(()=>({local:Object.values(localStorage).join(""),docs:[...globalThis.__fakeFirestore.docs.entries()]}));assert.equal(persisted.local.includes("base64"),false);assert.equal(JSON.stringify(persisted.docs).includes("base64"),false);assert.ok(persisted.docs.some(([path])=>path==="users/first@example.com/previewData/main"),"legacy cloud document must remain untouched");
 const peer=await context.newPage(),peerErrors=[];
 peer.on("pageerror",error=>peerErrors.push(error.stack||error.message));
 await peer.route("https://www.gstatic.com/firebasejs/**",async route=>{const url=route.request().url(),body=url.includes("firebase-app.js")?appMock:url.includes("firebase-auth.js")?authMock:firestoreMock;await route.fulfill({status:200,contentType:"text/javascript",body})});
 await peer.goto("http://127.0.0.1:"+address.port+"/",{waitUntil:"networkidle"});
 await peer.locator("#authEmail").fill("first@example.com");await peer.locator("#authPassword").fill("password123");await peer.locator("#loginBtn").click();
 await peer.locator("#appScreen").waitFor({state:"visible"});await peer.waitForFunction(()=>document.querySelector("#syncStatus")?.textContent==="ซิงค์แล้ว");
 await peer.locator('[data-tab="expenses"]').click();await peer.locator("#expenseList").getByText("Internet bill",{exact:true}).waitFor();
 await page.locator('[data-tab="expenses"]').click();
 await page.locator('#expenseForm [name="title"]').fill("Cross-tab sync check");await page.locator('#expenseForm [name="amount"]').fill("42");await page.locator('#expenseForm [name="dueDate"]').fill(today);await page.locator("#expenseForm button[type=submit]").click();
 await peer.locator("#expenseList").getByText("Cross-tab sync check",{exact:true}).waitFor();
 await page.evaluate(()=>{globalThis.__fakeFirestore.offline=true});
 await page.locator('#expenseForm [name="title"]').fill("Offline saved item");await page.locator('#expenseForm [name="amount"]').fill("25");await page.locator('#expenseForm [name="dueDate"]').fill(today);await page.locator("#expenseForm button[type=submit]").click();
 await page.locator("#expenseList").getByText("Offline saved item",{exact:true}).waitFor();
 await page.waitForFunction(()=>document.querySelector("#syncStatus")?.textContent==="รอซิงค์");
 await page.evaluate(()=>{globalThis.__fakeFirestore.offline=false;window.dispatchEvent(new Event("online"))});
 await page.waitForFunction(()=>document.querySelector("#syncStatus")?.textContent==="ซิงค์แล้ว");
 await peer.locator("#expenseList").getByText("Offline saved item",{exact:true}).waitFor();
 assert.deepEqual(peerErrors,[],"peer-tab runtime errors: "+peerErrors.join("; "));
 await peer.close();
 await page.setViewportSize({width:1280,height:900});
 const desktopOverflow=await page.evaluate(()=>({width:document.documentElement.scrollWidth,viewport:innerWidth}));
 assert.ok(desktopOverflow.width<=desktopOverflow.viewport+2,"desktop layout should not overflow horizontally");
 await page.setViewportSize({width:390,height:844});

 await page.locator("#logoutBtn").click();await page.locator("#authScreen").waitFor({state:"visible"});await page.locator("#authEmail").fill("second@example.com");await page.locator("#authPassword").fill("password123");await page.locator("#loginBtn").click();await page.locator("#appScreen").waitFor({state:"visible"});await page.waitForFunction(()=>document.querySelector("#syncStatus")?.textContent==="ซิงค์แล้ว");await page.locator('[data-tab="expenses"]').click();assert.equal(await page.locator("#expenseList .name").filter({hasText:"Internet bill"}).count(),0);
 await page.locator("#logoutBtn").click();await page.locator("#authScreen").waitFor({state:"visible"});await page.locator("#authEmail").fill("first@example.com");await page.locator("#authPassword").fill("password123");await page.locator("#loginBtn").click();await page.locator("#appScreen").waitFor({state:"visible"});await page.waitForFunction(()=>document.querySelector("#syncStatus")?.textContent==="ซิงค์แล้ว");await page.locator('[data-tab="expenses"]').click();await page.locator("#expenseList").getByText("Internet bill",{exact:true}).waitFor();
 assert.deepEqual(errors,[],"browser runtime errors: "+errors.join("; "));const overflow=await page.evaluate(()=>({width:document.documentElement.scrollWidth,viewport:innerWidth}));assert.ok(overflow.width<=overflow.viewport+2,"mobile layout should not overflow horizontally");
 const safariEngine=await webkit.launch({headless:true});
 try{
  const safariContext=await safariEngine.newContext({viewport:{width:390,height:844}}),safariPage=await safariContext.newPage(),safariErrors=[];
  safariPage.on("pageerror",error=>safariErrors.push(error.message));
  await safariPage.route("https://www.gstatic.com/firebasejs/**",async route=>{const url=route.request().url(),body=url.includes("firebase-app.js")?appMock:url.includes("firebase-auth.js")?authMock:firestoreMock;await route.fulfill({status:200,contentType:"text/javascript",body})});
  await safariPage.goto("http://127.0.0.1:"+address.port+"/",{waitUntil:"networkidle"});
  await safariPage.locator("#authEmail").fill("webkit@example.com");await safariPage.locator("#authPassword").fill("password123");await safariPage.locator("#loginBtn").click();
  await safariPage.locator("#appScreen").waitFor({state:"visible"});await safariPage.waitForFunction(()=>document.querySelector("#syncStatus")?.textContent==="ซิงค์แล้ว");
  const safariDate=await safariPage.evaluate(()=>new Date().toLocaleDateString("en-CA"));
  await safariPage.locator('#expenseForm [name="title"]').fill("WebKit smoke test");await safariPage.locator('#expenseForm [name="amount"]').fill("10");await safariPage.locator('#expenseForm [name="dueDate"]').fill(safariDate);await safariPage.locator("#expenseForm button[type=submit]").click();
  await safariPage.locator("#expenseList").getByText("WebKit smoke test",{exact:true}).waitFor();
  const safariOverflow=await safariPage.evaluate(()=>({width:document.documentElement.scrollWidth,viewport:innerWidth}));
  assert.ok(safariOverflow.width<=safariOverflow.viewport+2,"WebKit mobile layout should not overflow");
  assert.deepEqual(safariErrors,[],"WebKit runtime errors: "+safariErrors.join("; "));
 }finally{await safariEngine.close()}
 const raceContext=await browser.newContext({viewport:{width:390,height:844}}),racePage=await raceContext.newPage();
 await racePage.route("https://www.gstatic.com/firebasejs/**",async route=>{const url=route.request().url(),body=url.includes("firebase-app.js")?appMock:url.includes("firebase-auth.js")?authMock:firestoreMock;await route.fulfill({status:200,contentType:"text/javascript",body})});
 await racePage.addInitScript(()=>{globalThis.__delayLegacyReads=true;localStorage.setItem('__fakeFirestoreDocs',JSON.stringify([["users/race-first@example.com/previewData/main",{entries:[{id:"race-secret",title:"First account only",amount:999,dueDate:"2026-12-09",category:"ทั่วไป"}],templates:[],cardPayments:[],transferPayments:[],categories:[],settings:{}}]]))});
 await racePage.goto("http://127.0.0.1:"+address.port+"/",{waitUntil:"networkidle"});
 await racePage.locator("#authEmail").fill("race-first@example.com");await racePage.locator("#authPassword").fill("password123");await racePage.locator("#loginBtn").click();
 await racePage.locator("#appScreen").waitFor({state:"visible"});
 await racePage.waitForFunction(()=>globalThis.__fakeFirestore&&globalThis.__delayLegacyReads===true);
 try{await racePage.waitForFunction(()=>globalThis.__fakeFirestore?.legacyReads===1,{timeout:10000})}
 catch(error){const debug=await racePage.evaluate(()=>({delay:globalThis.__delayLegacyReads,firestore:!!globalThis.__fakeFirestore,legacyReads:globalThis.__fakeFirestore?.legacyReads,watchers:globalThis.__fakeFirestore?.watchers?.size,status:document.querySelector("#syncStatus")?.textContent,authError:document.querySelector("#authError")?.textContent}));throw new Error("Legacy read race did not start: "+JSON.stringify(debug))}
 await racePage.locator("#logoutBtn").click();await racePage.locator("#authScreen").waitFor({state:"visible"});
 await racePage.locator("#authEmail").fill("race-second@example.com");await racePage.locator("#authPassword").fill("password123");await racePage.locator("#loginBtn").click();
 await racePage.locator("#appScreen").waitFor({state:"visible"});await racePage.waitForFunction(()=>document.querySelector("#syncStatus")?.textContent==="ซิงค์แล้ว");await racePage.waitForTimeout(600);
 await racePage.locator('[data-tab="expenses"]').click();
 assert.equal(await racePage.locator("#expenseList").getByText("First account only",{exact:true}).count(),0,"late legacy snapshot from previous account must not leak into new account");
 assert.equal(await racePage.evaluate(()=>[...globalThis.__fakeFirestore.docs.keys()].some(path=>path.startsWith("users/race-second@example.com/")&&path.includes("race-secret"))),false,"previous account data must never be written under the next UID");
 await raceContext.close();
 console.log("Browser E2E passed: Chromium full flows + WebKit mobile smoke, account isolation/race, cross-tab sync, legacy migration, OCR ambiguity/fallback, Backup/Restore.");
} finally {if(browser)await browser.close();await new Promise(resolve=>server.close(resolve))}
