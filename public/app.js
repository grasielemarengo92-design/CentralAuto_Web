const $=s=>document.querySelector(s);
const root=$('#root');
const esc=x=>String(x??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const money=x=>Number(x||0).toLocaleString('pt-BR',{style:'currency',currency:'BRL'});
const date=x=>x?new Date(x).toLocaleString('pt-BR'):'—';
let token=sessionStorage.getItem('sc_token'),user=null,page='dashboard',selectedLead=null;
const titles={dashboard:'Visão geral',leads:'Atendimento',vehicles:'Estoque de veículos',campaigns:'Campanhas',reports:'Resultados',accounts:'Conexões',ads:'Anúncios',history:'Histórico'};
const labels={name:'Cliente',payment:'Forma de pagamento',financing:'Financiamento',down_payment:'Entrada',trade_car:'Carro na troca',trade_motorcycle:'Moto na troca',trade_model:'Modelo da troca',trade_year:'Ano',trade_mileage:'Quilometragem',credit_card:'Entrada no cartão',installments:'Parcelas',city:'Cidade',purchase_timing:'Intenção de compra'};
const statuses={NEW:'Novo lead',QUALIFYING:'Em qualificação',QUALIFIED:'Qualificado',HUMAN:'Com vendedor',ERROR:'Precisa de atenção',WON:'Venda concluída',LOST:'Não convertido'};
async function api(url,opt={}){
 const headers={...(token?{Authorization:'Bearer '+token}:{}),...(opt.headers||{})};
 if(opt.body&&!(opt.body instanceof FormData)){headers['Content-Type']='application/json';opt.body=JSON.stringify(opt.body);}
 const r=await fetch(url,{...opt,headers});const data=await r.json().catch(()=>({}));
 if(r.status===401){logout();throw Error('E-mail ou senha inválidos, ou sessão expirada.');}
 if(!r.ok)throw Error(data.error||'Não foi possível concluir a operação.');return data;
}
function toast(message){let el=$('#toast');if(!el){document.body.insertAdjacentHTML('beforeend','<div id="toast" role="status"></div>');el=$('#toast');}el.textContent=message;el.classList.add('visible');setTimeout(()=>el.classList.remove('visible'),5000);}
async function action(fn){try{await fn();}catch(e){toast(e.message);}}
function logout(){sessionStorage.removeItem('sc_token');token=null;user=null;authScreen();}
function authScreen(register=false){
 root.innerHTML='<main class="login"><section class="intro"><div class="eyebrow">SINOP · MATO GROSSO</div><div class="wordmark">SÓ<span>CARROS</span><i></i></div><h1>Boas conversas.<br><span>Novos caminhos.</span></h1><p>Seu estoque, suas campanhas e cada oportunidade de venda em um só lugar.</p><div class="introline"><span>01 &nbsp; CONECTAR</span><span>02 &nbsp; ATENDER</span><span>03 &nbsp; VENDER</span></div><div class="road" aria-hidden="true"><div></div></div></section><section class="auth-card"><span class="eyebrow">CENTRAL DE ATENDIMENTO</span><h2>'+ (register?'Prepare sua central':'Bem-vinda à Só Carros')+'</h2><p class="muted">'+(register?'Primeiro acesso restrito à administração.':'Entre para acompanhar suas oportunidades.')+'</p><form id="authForm">'+(register?input('name','Seu nome')+input('setup_code','Código de configuração (SETUP_CODE)','','password'):'')+input('email','E-mail','', 'email')+input('password','Senha','', 'password')+'<button class="primary wide">'+(register?'Criar acesso':'Entrar na central')+' <span>→</span></button></form><p class="muted small">'+(register?'Use uma senha com 12 a 72 caracteres.':'Acesso exclusivo da equipe da loja.')+'</p><button id="switchAuth" class="textbtn">'+(register?'Já tenho acesso':'Configurar primeiro acesso')+'</button><a class="privacy" href="/privacy.html">Privacidade e tratamento de dados</a></section></main>';
 $('#switchAuth').onclick=()=>authScreen(!register);
 $('#authForm').onsubmit=e=>{e.preventDefault();action(async()=>{const body=Object.fromEntries(new FormData(e.target));const data=await api('/api/auth/'+(register?'register':'login'),{method:'POST',body});token=data.token;user=data.user;sessionStorage.setItem('sc_token',token);shell();await load();});};
}
function input(name,label,value='',type='text',extra=''){return '<label class="field">'+esc(label)+'<input name="'+esc(name)+'" type="'+type+'" value="'+esc(value)+'" '+extra+'></label>';}
function empty(title,text){return '<div class="empty"><span class="emptyicon">↗</span><h3>'+esc(title)+'</h3><p class="muted">'+esc(text)+'</p></div>';}
function badge(status){return '<span class="badge '+(status==='QUALIFIED'||status==='WON'?'ok':status==='ERROR'?'err':'')+'">'+esc(statuses[status]||status)+'</span>';}
function shell(){
 root.innerHTML='<div class="app"><aside class="side"><a class="wordmark smallmark" href="/">SÓ<span>CARROS</span><i></i></a><p class="eyebrow sidetag">CENTRAL DA LOJA</p><nav class="nav">'+Object.entries(titles).map(([key,title],i)=>'<button data-page="'+key+'" class="'+(key===page?'active':'')+'"><span class="navicon">'+['▦','◉','◇','↗','▥','⊙','▤','◷'][i]+'</span><span>'+title+'</span></button>').join('')+'</nav><div class="sidefoot"><span class="avatar">'+esc(user.name.slice(0,1).toUpperCase())+'</span><div><strong>'+esc(user.name)+'</strong><small>Equipe Só Carros</small></div><button class="textbtn" id="logout" aria-label="Sair">↪</button></div></aside><main class="main"><header class="top"><div><span class="muted small">Sua central de negócios</span><h2>'+titles[page]+'</h2></div><span class="location">Sinop, MT <span class="dot"></span></span></header><section class="content" id="content" aria-live="polite"></section><footer>SÓ CARROS <span>Relacionamentos que movem negócios.</span></footer></main></div>';
 document.querySelectorAll('[data-page]').forEach(b=>b.onclick=()=>navigate(b.dataset.page));$('#logout').onclick=logout;
}
function navigate(p){page=p;shell();void load();}
async function load(){try{await ({dashboard,leads,vehicles,campaigns,reports,accounts,ads,history}[page])();}catch(e){if($('#content'))$('#content').innerHTML=empty('Não foi possível carregar',e.message);}}
function heading(kicker,title,text,button=''){return '<div class="toolbar"><div><span class="eyebrow">'+kicker+'</span><h1>'+title+'</h1><p class="muted">'+text+'</p></div>'+button+'</div>';}
async function dashboard(){
 const [leads,stock,status]=await Promise.all([api('/api/crm/leads'),api('/api/vehicles'),api('/api/crm/status')]);
 const qualified=leads.filter(l=>['QUALIFIED','WON'].includes(l.status)).length;
 $('#content').innerHTML=heading('CADA CONTATO, UMA OPORTUNIDADE','Sua loja em movimento.','Acompanhe o atendimento e encontre sua próxima venda.','<button class="primary" id="newVehicle">＋ Cadastrar veículo</button>')+
 '<div class="hero"><div><span class="eyebrow">ATENDIMENTO SÓ CARROS</span><h2>Do anúncio à conversa.<br>Da conversa à sua equipe.</h2><p>O atendimento automático começa apenas em anúncios cadastrados. Você assume a conversa quando quiser.</p><button class="lightbtn" id="openLeads">Ver atendimentos <span>↗</span></button></div><div class="orbit" aria-hidden="true"><span>SC</span><i></i><b>CONEXÕES QUE AVANÇAM</b></div></div>'+
 '<div class="grid stats">'+[['Leads recebidos',leads.length,'Origem publicitária'],['Em atendimento',leads.filter(l=>['NEW','QUALIFYING'].includes(l.status)).length,'Conversas em andamento'],['Qualificados',qualified,'Prontos para a equipe'],['No estoque',stock.filter(v=>v.stock_status==='AVAILABLE').length,'Veículos disponíveis']].map(([t,n,d])=>'<div class="card stat"><span>'+t+'</span><b>'+n+'</b><small>'+d+'</small></div>').join('')+'</div>'+
 '<div class="dashboardbottom"><div class="card"><div class="sectiontitle"><h3>Conversas recentes</h3><button class="textbtn" id="allLeads">Ver todas ↗</button></div>'+leadRows(leads.slice(0,5))+'</div><div class="card connection"><h3>Compartilhar veículos</h3><p class="muted">Abra o estoque para enviar fotos e a descrição pelo WhatsApp.</p><button class="ghost wide" id="settings">Abrir estoque →</button></div></div>';
 if(!status.persistent)$('#content').insertAdjacentHTML('afterbegin','<div class="notice" style="margin:0 0 24px"><strong>Plano gratuito · armazenamento temporário</strong><p>Reinícios e novas publicações podem apagar os cadastros e as fotos. Conecte armazenamento permanente antes de usar com clientes reais.</p></div>');
 $('#newVehicle').onclick=()=>vehicleModal();$('#openLeads').onclick=$('#allLeads').onclick=()=>navigate('leads');$('#settings').onclick=()=>navigate('vehicles');bindLeadLinks();
}
function leadRows(items){return items.length?'<div class="leadrows">'+items.map(l=>'<button class="leadrow" data-lead="'+l.id+'"><span class="avatar">'+esc((l.name||'?')[0])+'</span><span class="leadname"><strong>'+esc(l.name||l.phone)+'</strong><small>'+esc(l.campaign_name||'Campanha')+' · '+esc(l.model||'Veículo')+'</small></span>'+badge(l.status)+'<span class="arrow">↗</span></button>').join('')+'</div>':empty('Seu próximo cliente aparece aqui','Cadastre um veículo, vincule o anúncio e conecte o WhatsApp.');}
function bindLeadLinks(){document.querySelectorAll('[data-lead]').forEach(b=>b.onclick=()=>action(()=>conversation(Number(b.dataset.lead))));}
async function leads(){
 const data=await api('/api/crm/leads');
 $('#content').innerHTML=heading('ATENDIMENTO','Conversas que avançam.','Acompanhe a qualificação, assuma o atendimento e consulte a ficha.')+'<div class="filters"><input id="search" placeholder="Buscar nome, telefone ou campanha" aria-label="Buscar atendimentos"><select id="filter" aria-label="Filtrar situação"><option value="">Todas as situações</option>'+Object.entries(statuses).map(([k,v])=>'<option value="'+k+'">'+v+'</option>').join('')+'</select><button class="ghost" id="refresh">Atualizar</button></div><div class="card" id="leadlist"></div>';
 const update=()=>{$('#leadlist').innerHTML=leadRows(data.filter(l=>(!$('#filter').value||l.status===$('#filter').value)&&[l.name,l.phone,l.campaign_name].join(' ').toLowerCase().includes($('#search').value.toLowerCase())));bindLeadLinks();};
 $('#search').oninput=$('#filter').onchange=update;$('#refresh').onclick=()=>action(leads);update();
}
function modal(html){$('#modal')?.remove();document.body.insertAdjacentHTML('beforeend','<div class="modal" id="modal"><div class="modalbox" role="dialog" aria-modal="true"><button class="close ghost" id="closeModal" aria-label="Fechar">✕</button>'+html+'</div></div>');$('#closeModal').onclick=()=>$('#modal').remove();}
async function conversation(id){
 selectedLead=id;const {lead,messages}=await api('/api/crm/leads/'+id);const profile=JSON.parse(lead.profile);
 modal('<span class="eyebrow">ATENDIMENTO</span><h2>'+esc(lead.name||lead.phone)+'</h2><div class="actions">'+badge(lead.status)+'<button class="primary" id="handoff">'+(lead.human?'Devolver à IA':'Assumir conversa')+'</button><button class="ghost" id="reloadChat">Atualizar</button><button class="ghost" id="export">Exportar ficha</button></div><div class="chatgrid"><section><div class="messages">'+messages.map(m=>'<div class="message '+(m.direction==='out'?'out':'')+'"><p>'+esc(m.body)+'</p><small>'+date(m.created_at)+' · '+esc(m.status)+'</small></div>').join('')+'</div><form id="sendForm" class="sendform"><textarea name="body" required maxlength="4000" placeholder="'+(lead.human?'Escreva sua mensagem':'Assuma a conversa para responder')+'" '+(!lead.human?'disabled':'')+'></textarea><button class="primary" '+(!lead.human?'disabled':'')+'>Enviar</button></form><p class="muted small">Envio disponível até 24 horas após a última mensagem do cliente. Áudio e imagens recebidos são encaminhados à equipe.</p></section><aside class="profile"><h3>Ficha do cliente</h3><dl><dt>Telefone</dt><dd>'+esc(lead.phone)+'</dd><dt>Anúncio</dt><dd>'+esc(lead.ad_id)+'</dd>'+Object.entries(labels).map(([k,v])=>'<dt>'+v+'</dt><dd>'+esc(profile[k]||'Não informado')+'</dd>').join('')+'</dl><div class="actions"><button class="ghost" id="won">Venda concluída</button><button class="ghost" id="lost">Não convertido</button><button class="textbtn danger" id="erase">Excluir dados do cliente</button></div></aside></div>');
 $('#handoff').onclick=()=>action(async()=>{await api('/api/crm/leads/'+id+'/control',{method:'PUT',body:{human:!lead.human}});await conversation(id);});
 $('#reloadChat').onclick=()=>action(()=>conversation(id));
 $('#sendForm').onsubmit=e=>{e.preventDefault();action(async()=>{const button=e.target.querySelector('button');button.disabled=true;try{await api('/api/crm/leads/'+id+'/messages',{method:'POST',body:{body:new FormData(e.target).get('body')}});await conversation(id);}finally{button.disabled=false;}});};
 $('#export').onclick=()=>download('ficha-'+id+'.txt',['SÓ CARROS — FICHA DO CLIENTE','Telefone: '+lead.phone,'Anúncio: '+lead.ad_id,...Object.entries(labels).map(([k,v])=>v+': '+(profile[k]||'Não informado'))].join('\n'),'text/plain');
 for(const [selector,status] of [['#won','WON'],['#lost','LOST']])$(selector).onclick=()=>action(async()=>{await api('/api/crm/leads/'+id+'/status',{method:'PUT',body:{status}});await conversation(id);});
 $('#erase').onclick=()=>{if(confirm('Excluir permanentemente a ficha e o histórico deste cliente?'))action(async()=>{await api('/api/crm/leads/'+id,{method:'DELETE'});$('#modal').remove();await load();});};
}
function download(name,text,type){const url=URL.createObjectURL(new Blob([text],{type}));const a=document.createElement('a');a.href=url;a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);}
async function vehicles(){
 const stock=await api('/api/vehicles');
 $('#content').innerHTML=heading('ESTOQUE','Estoque de veículos','Cadastre as fotos e o texto que você quer compartilhar.','<button class="primary" id="newVehicle">＋ Cadastrar veículo</button>')+
 '<div class="filters"><input id="stockSearch" aria-label="Buscar veículo" placeholder="Buscar por modelo ou descrição"></div><div class="vehicles" id="stockCards"></div>';
 const normalize=text=>String(text||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase();
 function draw(){
  const term=normalize($('#stockSearch').value.trim());
  const matches=stock.filter(v=>normalize([v.brand,v.model,v.description].join(' ')).includes(term));
  $('#stockCards').innerHTML=matches.length?matches.map(v=>'<article class="card"><p class="preline">'+esc(v.description)+'</p><div class="actions"><button class="ghost" data-edit-stock="'+v.id+'">Editar fotos e descrição</button><button class="primary" data-share-stock="'+v.id+'">Compartilhar</button></div></article>').join(''):empty('Nenhum veículo encontrado','Cadastre um veículo ou tente outra busca.');
  document.querySelectorAll('[data-edit-stock]').forEach(b=>b.onclick=()=>action(()=>vehicleModal(Number(b.dataset.editStock))));
  document.querySelectorAll('[data-share-stock]').forEach(b=>b.onclick=()=>action(()=>vehicleModal(Number(b.dataset.shareStock),true)));
 }
 $('#stockSearch').oninput=draw;
 $('#newVehicle').onclick=()=>action(()=>vehicleModal());
 draw();
}
async function vehicleModal(id,sharing=false){
 const vehicle=id?await api('/api/vehicles/'+id):{};
 const title=sharing?'Compartilhar veículo':id?'Editar veículo':'Novo veículo';
 modal('<h2>'+title+'</h2>'+(sharing?'<p class="preline">'+esc(vehicle.description)+'</p><div class="actions"><button id="copyVehicle" class="ghost">Copiar descrição</button><button id="shareVehicle" class="primary" disabled>Compartilhar fotos</button></div>':
 '<form id="vehicleForm"><label class="field">Fotos<input type="file" name="photos" accept="image/jpeg,image/png,image/webp" multiple></label><label class="field">Descrição<textarea name="description" required maxlength="4000" rows="8" placeholder="Comece pelo modelo. Inclua preço, estado, combustível, final da placa e câmbio.">'+esc(vehicle.description)+'</textarea></label><button class="primary">Salvar veículo</button></form>')+
 '<div id="photos" class="photo-list"></div>');
 const gallery=$('#photos');
 if(sharing){
  $('#copyVehicle').onclick=()=>action(async()=>{await navigator.clipboard.writeText(vehicle.description||'');toast('Descrição copiada.');});
 }else{
  const form=$('#vehicleForm');
  let savedId=id;
  form.onsubmit=e=>{
   e.preventDefault();
   action(async()=>{
    const button=form.querySelector('button');
    button.disabled=true;
    try{
     const description=form.elements.description.value.trim();
     const photos=[...form.elements.photos.files];
     if(!description)throw Error('Preencha a descrição.');
     if(!savedId&&!photos.length)throw Error('Adicione pelo menos uma foto.');
     if(photos.length>20||photos.some(file=>file.size>8*1024*1024))throw Error('Escolha até 20 fotos, de até 8 MB cada.');
     const result=await api('/api/vehicles'+(savedId?'/'+savedId:''),{method:savedId?'PUT':'POST',body:{description}});
     savedId=savedId||result.id;
     if(photos.length){
      const upload=new FormData();
      photos.forEach(file=>upload.append('photos',file));
      await api('/api/vehicles/'+savedId+'/photos',{method:'POST',body:upload});
     }
     $('#modal')?.remove();
     await load();
     toast('Veículo salvo.');
    }finally{button.disabled=false;}
   });
  };
 }
 const files=[];
 for(const photo of vehicle.photos||[]){
  const response=await fetch('/uploads/'+encodeURIComponent(photo.filename),{headers:{Authorization:'Bearer '+token}});
  if(!response.ok||!gallery.isConnected)continue;
  const blob=await response.blob();
  files.push(new File([blob],photo.filename,{type:blob.type}));
  const url=URL.createObjectURL(blob);
  const link=document.createElement('a');
  link.href=url;
  link.download=photo.filename;
  link.title='Baixar foto';
  const image=document.createElement('img');
  image.className='photo';
  image.alt='Baixar foto do veículo';
  image.src=url;
  link.append(image);
  gallery.append(link);
 }
 if(sharing&&gallery.isConnected){
  const button=$('#shareVehicle');
  const payload={files,text:vehicle.description||''};
  if(files.length&&navigator.canShare?.(payload)){
   button.disabled=false;
   button.onclick=()=>action(async()=>{try{await navigator.share(payload);}catch(error){if(error.name!=='AbortError')throw error;}});
  }else{
   button.hidden=true;
   if(files.length)gallery.insertAdjacentHTML('beforebegin','<p class="muted">Clique nas fotos para baixar e anexar na conversa do WhatsApp.</p>');
  }
 }
}
async function campaigns(){
 const [rows,stock]=await Promise.all([api('/api/crm/campaigns'),api('/api/vehicles')]);
 $('#content').innerHTML=heading('ORIGEM DOS LEADS','Cada anúncio, o carro certo.','Vincule o ID real do anúncio da Meta ao veículo do estoque.','<button class="primary" id="newCampaign">＋ Vincular anúncio</button>')+'<div class="card">'+(rows.length?'<div class="tablewrap"><table class="table"><thead><tr><th>Campanha / anúncio</th><th>Veículo</th><th>Situação</th><th></th></tr></thead><tbody>'+rows.map(c=>'<tr><td><strong>'+esc(c.name)+'</strong><small>'+esc(c.ad_id)+'</small></td><td>'+esc(c.brand)+' '+esc(c.model)+'</td><td><span class="badge">'+(c.active?'Ativo':'Pausado')+'</span></td><td><button class="ghost" data-campaign="'+c.id+'" data-active="'+c.active+'">'+(c.active?'Pausar':'Ativar')+'</button></td></tr>').join('')+'</tbody></table></div>':empty('Nenhum anúncio vinculado','Contatos diretos e anúncios não cadastrados não iniciam o bot.'))+'</div>';
 document.querySelectorAll('[data-campaign]').forEach(b=>b.onclick=()=>action(async()=>{await api('/api/crm/campaigns/'+b.dataset.campaign,{method:'PUT',body:{active:b.dataset.active!=='1'}});await campaigns();}));
 $('#newCampaign').onclick=()=>{if(!stock.length)return toast('Cadastre um veículo antes de vincular o anúncio.');modal('<h2>Vincular anúncio da Meta</h2><form id="campaignForm">'+input('name','Nome da campanha','','text','required')+input('campaign_id','ID da campanha')+input('ad_id','ID do anúncio','','text','required pattern="[0-9]{5,30}"')+input('url','Link do anúncio','','url')+'<label class="field">Veículo<select name="vehicle_id">'+stock.map(v=>'<option value="'+v.id+'">'+esc(v.brand)+' '+esc(v.model)+' '+esc(v.year)+'</option>').join('')+'</select></label><button class="primary">Salvar vínculo</button></form>');$('#campaignForm').onsubmit=e=>{e.preventDefault();action(async()=>{await api('/api/crm/campaigns',{method:'POST',body:Object.fromEntries(new FormData(e.target))});$('#modal').remove();await campaigns();});};};
}
async function reports(){
 const rows=await api('/api/crm/leads');const groups={};
 for(const l of rows){const name=l.campaign_name||'Sem campanha';groups[name]??={total:0,qualified:0,won:0};groups[name].total++;if(['QUALIFIED','WON'].includes(l.status))groups[name].qualified++;if(l.status==='WON')groups[name].won++;}
 $('#content').innerHTML=heading('RESULTADOS','Da primeira mensagem à venda.','Conversões registradas pela equipe. Relatório dos até 500 contatos mais recentes.')+'<div class="card">'+(rows.length?'<div class="tablewrap"><table class="table"><thead><tr><th>Campanha</th><th>Leads</th><th>Qualificados</th><th>Vendas</th><th>Conversão</th></tr></thead><tbody>'+Object.entries(groups).map(([n,g])=>'<tr><td>'+esc(n)+'</td><td>'+g.total+'</td><td>'+g.qualified+'</td><td>'+g.won+'</td><td><div class="bar"><i style="width:'+Math.round(g.won/g.total*100)+'%"></i></div>'+Math.round(g.won/g.total*100)+'%</td></tr>').join('')+'</tbody></table></div>':empty('Os resultados vão aparecer aqui','Marque as vendas concluídas na ficha de cada atendimento.'))+'</div>';
}
async function accounts(){
 const [legacy,status]=await Promise.all([api('/api/accounts'),api('/api/crm/status')]);
 $('#content').innerHTML=heading('CONEXÕES','WhatsApp da loja','Configure o recebimento de mensagens de anúncios e ative as respostas prontas.')+
 '<div class="card"><h3>'+(status.enabled&&status.ready?'Atendimento automático ativo':'Atendimento automático pausado')+'</h3>'+
 (status.missing.length?'<p>Variáveis pendentes no Render: '+status.missing.map(key=>'<code>'+esc(key)+'</code>').join(', ')+'</p>':'<p>Configure o webhook na Meta e vincule o anúncio ao veículo em Campanhas.</p>')+
 '<p class="muted">Callback do webhook</p><code class="callback">'+esc(location.origin+status.webhook)+'</code>'+
 (!status.persistent?'<p class="muted">Armazenamento temporário. Um reinício pode apagar os cadastros e desligar o bot.</p>':'')+
 '<div class="actions"><button class="primary" id="toggleWhatsApp" '+(!status.ready&&!status.enabled?'disabled':'')+'>'+(status.enabled?'Pausar atendimento':'Ativar atendimento')+'</button><a class="ghost buttonlink" href="https://dashboard.render.com/web/srv-davs30142hec73dva4i0/env" target="_blank" rel="noopener">Configurar no Render ↗</a></div></div>'+
 '<div class="card"><h3>Contas de anúncios</h3>'+legacy.map(a=>'<p>'+esc(a.name)+' · '+esc(a.provider)+'</p>').join('')+'<button class="ghost" id="addAccount">Cadastrar conta</button></div>';
 $('#toggleWhatsApp').onclick=()=>action(async()=>{await api('/api/crm/automation',{method:'PUT',body:{enabled:!status.enabled}});await accounts();});
 $('#addAccount').onclick=()=>{const name=prompt('Nome da conta de anúncios:');if(name)action(async()=>{await api('/api/accounts',{method:'POST',body:{name,provider:'Meta'}});await accounts();});};
}
async function adModal(id){
 const v=await api('/api/vehicles/'+id);
 modal('<h2>Preparar anúncio</h2><p class="muted">Salve o texto para usar na campanha oficial da Meta.</p><form id="adForm">'+input('title','Título',[v.brand,v.model,v.year].join(' '),'text','required')+'<label class="field">Descrição<textarea name="description" rows="8">'+esc(v.description)+'</textarea></label><button class="primary">Salvar rascunho</button></form>');
 $('#adForm').onsubmit=e=>{e.preventDefault();action(async()=>{await api('/api/ads',{method:'POST',body:{...Object.fromEntries(new FormData(e.target)),vehicle_id:id,price:v.price}});$('#modal').remove();navigate('ads');});};
}
async function ads(){const rows=await api('/api/ads');$('#content').innerHTML=heading('ANÚNCIOS','Seu estoque pronto para anunciar.','Rascunhos preparados a partir dos dados de cada veículo.')+'<div class="vehicles">'+(rows.length?rows.map(a=>'<article class="card"><span class="badge">'+esc(a.status)+'</span><h3>'+esc(a.title)+'</h3><p class="price">'+money(a.price)+'</p><p class="preline">'+esc(a.description)+'</p><button class="ghost" data-copy="'+a.id+'">Copiar texto</button></article>').join(''):empty('Nenhum rascunho','Abra o estoque e escolha “Criar anúncio” em um veículo.'))+'</div>';document.querySelectorAll('[data-copy]').forEach(b=>b.onclick=()=>action(async()=>{const a=rows.find(a=>a.id===Number(b.dataset.copy));await navigator.clipboard.writeText(a.title+'\n\n'+a.description);toast('Texto copiado.');}));}
async function history(){const rows=await api('/api/history');$('#content').innerHTML=heading('HISTÓRICO','Registro de publicações.','Acompanhe as tentativas de publicação nas contas cadastradas.')+'<div class="card">'+(rows.length?'<div class="tablewrap"><table class="table"><thead><tr><th>Anúncio</th><th>Conta</th><th>Situação</th><th>Mensagem</th></tr></thead><tbody>'+rows.map(r=>'<tr><td>'+esc(r.title)+'</td><td>'+esc(r.account_name)+'</td><td>'+esc(r.status)+'</td><td>'+esc(r.message)+'</td></tr>').join('')+'</tbody></table></div>':empty('Nenhuma publicação registrada','As tentativas de publicação ficam registradas aqui.'))+'</div>';}
document.addEventListener('keydown',e=>{if(e.key==='Escape')$('#modal')?.remove();});
(async()=>{if(!token)return authScreen();try{user=(await api('/api/me')).user;shell();await load();}catch{authScreen();}})();

