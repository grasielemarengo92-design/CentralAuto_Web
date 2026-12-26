const {test,after}=require('node:test');
const assert=require('node:assert/strict');
const crypto=require('node:crypto');
const fs=require('node:fs');
const path=require('node:path');
const dir=fs.mkdtempSync(path.join(__dirname,'runtime-'));
Object.assign(process.env,{DATA_DIR:dir,SETUP_CODE:'test-setup',ADMIN_EMAIL:'test@example.com',JWT_SECRET:crypto.randomBytes(32).toString('hex'),WHATSAPP_ACCESS_TOKEN:'test',WHATSAPP_PHONE_NUMBER_ID:'123456',WHATSAPP_VERIFY_TOKEN:'verification-test',META_APP_SECRET:'signature-test',OPENAI_API_KEY:'test',WHATSAPP_API_VERSION:'v23.0',DATA_PERSISTENT:'true'});
const nativeFetch=global.fetch;const sent=[];let analysis={profile:{},intent:'qualification'};let barrier=null;
global.fetch=async(url,opt)=>{
 if(String(url).startsWith('https://api.openai.com/')){if(barrier)await barrier;return new Response(JSON.stringify({choices:[{message:{content:JSON.stringify(analysis)}}]}),{status:200});}
 if(String(url).startsWith('https://graph.facebook.com/')){sent.push(JSON.parse(opt.body));return new Response(JSON.stringify({messages:[{id:'out-'+sent.length}]}),{status:200});}
 return nativeFetch(url,opt);
};
const {app,db,whatsapp}=require('../server');
let server,base,token;
async function request(route,body,method='POST',auth=true){return nativeFetch(base+route,{method,headers:{'Content-Type':'application/json',...(auth&&token?{Authorization:'Bearer '+token}:{})},...(body?{body:JSON.stringify(body)}:{})});}
function payload(id,text='Olá',extra={}){return {object:'whatsapp_business_account',entry:[{changes:[{field:'messages',value:{metadata:{phone_number_id:'123456'},messages:[{id,from:'5566999990001',timestamp:String(Math.floor(Date.now()/1000)),type:'text',text:{body:text},...extra}]}}]}]};}
async function webhook(data,signature=true){const body=JSON.stringify(data);return nativeFetch(base+'/webhooks/whatsapp',{method:'POST',headers:{'Content-Type':'application/json','x-hub-signature-256':signature?'sha256='+crypto.createHmac('sha256',process.env.META_APP_SECRET).update(body).digest('hex'):'sha256=bad'},body});}
async function idle(){for(let i=0;i<100;i++){if(!db.prepare("SELECT id FROM crm_jobs WHERE status IN ('pending','processing')").get())return;await new Promise(r=>setTimeout(r,10));}throw Error('queue timeout');}
test('Sistema de atendimento: autenticação, estoque, campanhas e webhooks',async t=>{
 server=app.listen(0,'127.0.0.1');await new Promise(r=>server.once('listening',r));base='http://127.0.0.1:'+server.address().port;
 await t.test('bloqueia cadastro externo e APIs sem sessão',async()=>{
  assert.equal((await request('/api/auth/register',{name:'Other',email:'other@example.com',password:'long-test-password'},'POST',false)).status,403);
  assert.equal((await request('/api/crm/leads',null,'GET',false)).status,401);
 });
 await t.test('cria conta autorizada, estoque e vínculo com anúncio',async()=>{
  let r=await request('/api/auth/register',{setup_code:'test-setup',name:'Teste',email:'test@example.com',password:'long-test-password'},'POST',false);assert.equal(r.status,200);token=(await r.json()).token;
  r=await request('/api/vehicles',{brand:'Volkswagen',model:'Gol',year:'2020',price:59000,mileage:40000});assert.equal(r.status,200);
  assert.equal((await request('/api/crm/campaigns',{name:'Campanha Gol',ad_id:'987654321',campaign_id:'87654321',vehicle_id:1})).status,200);
  assert.equal((await request('/api/crm/automation',{enabled:true},'PUT')).status,200);
 });
 await t.test('verifica desafio e rejeita assinatura inválida',async()=>{
  assert.equal((await nativeFetch(base+'/webhooks/whatsapp?hub.mode=subscribe&hub.verify_token=verification-test&hub.challenge=123')).status,200);
  assert.equal((await webhook(payload('invalid'),false)).status,401);
 });
 await t.test('salva e edita estoque usando apenas descrição e mantém as fotos',async()=>{
  const description='Celta 2014\nPreço: R$ 32.000\nCâmbio manual';
  const created=await request('/api/vehicles',{description});
  assert.equal(created.status,200);
  const {id}=await created.json();
  const photos=new FormData();
  photos.append('photos',new Blob([Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jR1sAAAAASUVORK5CYII=','base64')],{type:'image/png'}),'carro.png');
  const uploaded=await nativeFetch(base+'/api/vehicles/'+id+'/photos',{method:'POST',headers:{Authorization:'Bearer '+token},body:photos});
  assert.equal(uploaded.status,200);
  assert.equal((await request('/api/vehicles/'+id,{description:description+'\nFlex'},'PUT')).status,200);
  const details=await (await request('/api/vehicles/'+id,null,'GET')).json();
  assert.equal(details.description,description+'\nFlex');
  assert.equal(details.photos.length,1);
  assert.equal((await nativeFetch(base+'/uploads/'+details.photos[0].filename,{headers:{Authorization:'Bearer '+token}})).status,200);
 });
 await t.test('não responde nem armazena contato orgânico ou anúncio desconhecido',async()=>{
  await webhook(payload('organic'));await webhook(payload('unknown','Oi',{referral:{source_type:'ad',source_id:'11111111'}}));
  assert.equal(db.prepare('SELECT COUNT(*) n FROM crm_leads').get().n,0);assert.equal(sent.length,0);
 });
 await t.test('anúncio conhecido inicia conversa e preço vem do estoque',async()=>{
  analysis={profile:{name:'Ana',city:'Sinop'},intent:'price'};
  assert.equal((await webhook(payload('ad-1','Qual o preço?',{referral:{source_type:'ad',source_id:'987654321'}}))).status,200);
  await idle();assert.equal(sent.length,1);assert.match(sent[0].text.body,/59\.000,00/);
  assert.equal(JSON.parse(db.prepare('SELECT profile FROM crm_leads WHERE id=1').get().profile).city,'Sinop');
 });
 await t.test('deduplica webhook sem responder novamente',async()=>{
  await webhook(payload('ad-1','Qual o preço?',{referral:{source_type:'ad',source_id:'987654321'}}));await idle();assert.equal(sent.length,1);
 });
 await t.test('continuação válida sem referral mantém contexto e não repete campos',async()=>{
  analysis={profile:{payment:'financiamento',financing:'sim',down_payment:'20000'},intent:'qualification'};
  await webhook(payload('followup','Tenho 20 mil para entrada e quero financiar'));await idle();
  assert.equal(sent.length,2);assert.match(sent[1].text.body,/carro para oferecer/);assert.doesNotMatch(sent[1].text.body,/nome|cidade/);
 });
 await t.test('assumir conversa silencia a IA',async()=>{
  await request('/api/crm/leads/1/control',{human:true},'PUT');await webhook(payload('human','Oi'));await idle();assert.equal(sent.length,2);
  assert.equal((await request('/api/crm/leads/1/messages',{body:'Olá, sou da equipe.'})).status,200);assert.equal(sent.length,3);
 });
 await t.test('transferência humana cancela geração em andamento',async()=>{
  await request('/api/crm/leads/1/control',{human:false},'PUT');
  let release;barrier=new Promise(r=>release=r);
  await webhook(payload('race','Gostaria de continuar'));await new Promise(r=>setTimeout(r,20));
  await request('/api/crm/leads/1/control',{human:true},'PUT');release();barrier=null;await idle();assert.equal(sent.length,3);
 });
 await t.test('mensagens diretas não reativam sessão publicitária expirada',async()=>{
  await request('/api/crm/leads/1/control',{human:false},'PUT');db.prepare('UPDATE crm_leads SET auto_until=?,last_inbound=? WHERE id=1').run(Date.now()-1000,Date.now()-90000000);
  await webhook(payload('expired-1'));await webhook(payload('expired-2'));await idle();assert.equal(sent.length,3);
 });
 await t.test('bloqueia envio manual fora da janela',async()=>{
  await request('/api/crm/leads/1/control',{human:true},'PUT');db.prepare('UPDATE crm_leads SET last_inbound=? WHERE id=1').run(Date.now()-90000000);
  assert.equal((await request('/api/crm/leads/1/messages',{body:'Teste'})).status,409);
 });
 await t.test('status de entrega não dispara resposta e outro número é ignorado',async()=>{
  const data={object:'whatsapp_business_account',entry:[{changes:[{field:'messages',value:{metadata:{phone_number_id:'123456'},statuses:[{id:'out-1',status:'read'}]}}]}]};
  await webhook(data);assert.equal(db.prepare("SELECT status FROM crm_messages WHERE message_id='out-1'").get().status,'read');
  const other=payload('other','Oi',{referral:{source_type:'ad',source_id:'987654321'}});other.entry[0].changes[0].value.metadata.phone_number_id='999999';await webhook(other);assert.equal(sent.length,3);
 });
 await t.test('ignora mensagens antigas e referrals de post',async()=>{
  await webhook(payload('stale','Oi',{from:'5566999990002',timestamp:String(Math.floor(Date.now()/1000)-90000),referral:{source_type:'ad',source_id:'987654321'}}));
  await webhook(payload('post','Oi',{from:'5566999990003',referral:{source_type:'post',source_id:'987654321'}}));assert.equal(db.prepare('SELECT COUNT(*) n FROM crm_leads').get().n,1);
 });
 await t.test('saúde e página respondem, sessão inválida não acessa fichas',async()=>{
  assert.equal((await nativeFetch(base+'/healthz')).status,200);assert.match(await (await nativeFetch(base+'/')).text(),/Só Carros/);
  assert.equal((await nativeFetch(base+'/api/crm/leads',{headers:{Authorization:'Bearer invalid'}})).status,401);
 });
});
after(async()=>{whatsapp.stop();if(server)await new Promise(r=>server.close(r));db.close();global.fetch=nativeFetch;fs.rmSync(dir,{recursive:true,force:true});});

