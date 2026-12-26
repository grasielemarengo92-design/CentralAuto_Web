const {test}=require('node:test');const assert=require('node:assert/strict');
const {fields,nextField,validReferral}=require('../qualification');
test('qualificação respeita informações fornecidas e perguntas condicionais',()=>{
 assert.equal(nextField({}),'name');
 assert.equal(nextField({name:'Ana',payment:'à vista',financing:'não'}),'trade_car');
 const p=Object.fromEntries(Object.keys(fields).map(k=>[k,'informado']));
 p.trade_car='não';p.trade_motorcycle='não';delete p.trade_model;delete p.trade_year;delete p.trade_mileage;
 p.credit_card='não';delete p.installments;assert.equal(nextField(p),null);
});
test('somente referências de anúncios com ID real são elegíveis',()=>{
 assert.equal(validReferral({referral:{source_type:'ad',source_id:'123456789'}}),true);
 for(const referral of [undefined,{}, {source_type:'post',source_id:'123456789'}, {source_type:'ad',source_id:'texto'}])assert.ok(!validReferral({referral}));
});
