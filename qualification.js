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
module.exports={fields,nextField,validReferral};
