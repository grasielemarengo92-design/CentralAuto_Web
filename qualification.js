const fields = {
 name:'Qual é o seu nome?', payment:'Como você pretende pagar pelo veículo?',
 financing:'Você pretende financiar?', down_payment:'Quanto pretende dar de entrada?',
 trade_car:'Tem carro para oferecer na troca?', trade_motorcycle:'Tem moto para oferecer na troca?',
 trade_model:'Qual é o modelo do veículo que pretende oferecer na troca?',
 trade_year:'De que ano é o veículo da troca?', trade_mileage:'Qual é a quilometragem aproximada dele?',
 credit_card:'Quer avaliar o parcelamento da entrada no cartão?',
 installments:'Em quantas parcelas gostaria de dividir a entrada?',
 city:'Em qual cidade você mora?', purchase_timing:'Quando pretende comprar?'
};
function nextField(profile) {
 for(const key of Object.keys(fields)){
  if(['trade_model','trade_year','trade_mileage'].includes(key) && profile.trade_car==='não' && profile.trade_motorcycle==='não')continue;
  if(key==='installments' && profile.credit_card==='não')continue;
  if(key==='down_payment' && profile.financing==='não')continue;
  if(!profile[key])return key;
 }
 return null;
}
function validReferral(msg) {
 return msg.referral?.source_type==='ad' && typeof msg.referral.source_id==='string' && /^\d{5,30}$/.test(msg.referral.source_id);
}
function normalize(text) {
 return text.normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase();
}
function capture(previous,question,body) {
 const profile={...previous};
 const message=body.trim().slice(0,300);
 const text=normalize(message);
 const field=Object.keys(fields).find(key=>fields[key]===question);
 const yes=/^(sim|tenho|quero)\b/.test(text);
 const no=/^nao\b/.test(text);
 const finance=/\bfinancia\w*/.test(text);
 const swap=/\btroca\b/.test(text);
 const cash=/\ba vista\b/.test(text);
 if(cash){profile.payment='À vista';profile.financing='não';}
 if(finance&&!/\?|^(tem|faz|aceita|como|quanto)\b/.test(text)){
  profile.financing=/\bnao\b/.test(text)?'não':'sim';
  if(profile.financing==='sim')profile.payment='Financiamento';
 }
 const name=message.match(/(?:meu nome (?:é|e)|me chamo)\s+([^,.!?\n]{2,60})/i);
 const city=message.match(/(?:moro|sou)\s+(?:em|de)\s+([^,.!?\n]{2,80})/i);
 const amount=message.match(/(?:R\$\s*)?\d[\d.,]*(?:\s*mil\b)?/i);
 if(name)profile.name=name[1];
 if(city)profile.city=city[1];
 if(amount&&(/entrada/.test(text)||field==='down_payment'))profile.down_payment=amount[0];
 const installments=text.match(/\b(\d{1,2})\s*(?:x\b|parcelas?\b)/);
 if(installments){profile.installments=installments[1];profile.credit_card='sim';}
 const trade=text.match(/\btenho\s+(?:um[a]?[\s]+)?(carro|moto)\b/);
 if(trade&&swap)profile[trade[1]==='moto'?'trade_motorcycle':'trade_car']='sim';
 const intents={
  human:/\b(vendedor|atendente|humano)\b/,
  price:/\b(preco|valor|quanto custa|quanto ta)\b/,
  details:/\b(foto\w*|detalhe\w*|disponivel|descricao|quilometragem|combustivel|cambio)\b/,
  financing:/\bfinancia\w*/,
  trade:/\b(troca|trocar)\b/
 };
 const intent=Object.keys(intents).find(key=>intents[key].test(text))||null;
 const binary=['financing','trade_car','trade_motorcycle','credit_card'];
 if(field&&binary.includes(field)&&(yes||no))profile[field]=yes?'sim':'não';
 if(field==='installments'&&/^\d{1,2}$/.test(text))profile.installments=text;
 if(field==='trade_year'&&/^(19|20)\d{2}$/.test(text))profile.trade_year=text;
 if(field==='trade_mileage'&&amount)profile.trade_mileage=amount[0];
 if(field&&['name','city','payment','trade_model','purchase_timing'].includes(field)&&!intent&&!/\?|^(sim|nao|oi|ola)$/.test(text)&&message.length>=2)profile[field]??=message;
 const vehicleQuery=text.match(/\b(?:sobre (?:o |a )?|interesse (?:no |na |em )|fotos? (?:do |da )|(?:preco|valor) (?:do |da ))([a-z][a-z0-9-]*)/)?.[1];
 return {profile,intent,vehicleQuery:['carro','veiculo','anuncio','financiamento','troca','entrada','ele','ela'].includes(vehicleQuery)?null:vehicleQuery};
}
module.exports={fields,nextField,validReferral,normalize,capture};
