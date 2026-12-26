const express = require('express');
const path = require('path');
const fs = require('fs');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const multer = require('multer');
const registerWhatsApp = require('./whatsapp');
const Database = require('./database');
const crypto = require('crypto');

const app = express();
const PORT = process.env.PORT || 10000;
const JWT_SECRET = process.env.JWT_SECRET || crypto.randomBytes(48).toString('hex');
const ROOT = __dirname;
const DATA_DIR = process.env.DATA_DIR || ROOT;
fs.mkdirSync(path.join(DATA_DIR, 'uploads'), {recursive:true});
const db = new Database(path.join(DATA_DIR, 'central-auto.db'));

db.pragma('journal_mode = WAL');
db.exec(`
CREATE TABLE IF NOT EXISTS users (
 id INTEGER PRIMARY KEY AUTOINCREMENT, name TEXT NOT NULL, email TEXT UNIQUE NOT NULL,
 password_hash TEXT NOT NULL, role TEXT NOT NULL DEFAULT 'user', created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE TABLE IF NOT EXISTS vehicles (
 id INTEGER PRIMARY KEY AUTOINCREMENT, user_id INTEGER NOT NULL, brand TEXT NOT NULL, model TEXT NOT NULL,
 version TEXT, year TEXT, mileage INTEGER DEFAULT 0, price REAL DEFAULT 0, city TEXT, state TEXT, color TEXT,
 fuel TEXT, transmission TEXT, plate_end TEXT, notes TEXT, description TEXT, stock_status TEXT NOT NULL DEFAULT 'AVAILABLE',
 created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP, updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
 FOREIGN KEY(user_id) REFERENCES users(id) ON DELETE CASCADE
);
CREATE TABLE IF NOT EXISTS photos (
 id INTEGER PRIMARY KEY AUTOINCREMENT, vehicle_id INTEGER NOT NULL, filename TEXT NOT NULL, is_primary INTEGER DEFAULT 0,
 sort_order INTEGER DEFAULT 0, FOREIGN KEY(vehicle_id) REFERENCES vehicles(id) ON DELETE CASCADE
);
CREATE TABLE IF NOT EXISTS accounts (
 id INTEGER PRIMARY KEY AUTOINCREMENT, user_id INTEGER NOT NULL, provider TEXT NOT NULL, name TEXT NOT NULL,
 status TEXT NOT NULL DEFAULT 'PENDING', access_token TEXT, created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
 FOREIGN KEY(user_id) REFERENCES users(id) ON DELETE CASCADE
);
CREATE TABLE IF NOT EXISTS ads (
 id INTEGER PRIMARY KEY AUTOINCREMENT, user_id INTEGER NOT NULL, vehicle_id INTEGER NOT NULL,
 title TEXT NOT NULL, description TEXT, price REAL, status TEXT NOT NULL DEFAULT 'DRAFT', created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
 FOREIGN KEY(user_id) REFERENCES users(id) ON DELETE CASCADE, FOREIGN KEY(vehicle_id) REFERENCES vehicles(id) ON DELETE CASCADE
);
CREATE TABLE IF NOT EXISTS publications (
 id INTEGER PRIMARY KEY AUTOINCREMENT, ad_id INTEGER NOT NULL, account_id INTEGER NOT NULL,
 status TEXT NOT NULL DEFAULT 'PENDING', message TEXT, published_at TEXT,
 FOREIGN KEY(ad_id) REFERENCES ads(id) ON DELETE CASCADE, FOREIGN KEY(account_id) REFERENCES accounts(id) ON DELETE CASCADE
);
`);

const upload = multer({
  storage: multer.diskStorage({
    destination: (_, __, cb) => cb(null, path.join(DATA_DIR, 'uploads')),
    filename: (_, file, cb) => cb(null, crypto.randomUUID() + ({'image/jpeg':'.jpg','image/png':'.png','image/webp':'.webp'}[file.mimetype] || '.bin'))
  }),
  fileFilter: (_, file, cb) => cb(null, ['image/jpeg','image/png','image/webp'].includes(file.mimetype)),
  limits: { fileSize: 8 * 1024 * 1024, files: 20 }
});

app.use(express.json({limit:'2mb', verify: (req, res, buf) => { req.rawBody = Buffer.from(buf); }}));
app.use(express.urlencoded({extended:true}));
app.disable('x-powered-by');
app.set('trust proxy', 1);
app.use((req,res,next)=>{res.set('X-Content-Type-Options','nosniff');res.set('Referrer-Policy','same-origin');res.set('X-Frame-Options','DENY');if(req.path.startsWith('/api/'))res.set('Cache-Control','no-store');next();});
app.use('/uploads', auth, express.static(path.join(DATA_DIR, 'uploads')));
app.use(express.static(path.join(ROOT, 'public')));

const whatsapp = registerWhatsApp(app, db, auth, path.join(DATA_DIR, 'uploads'));
app.get('/healthz', (req,res)=>{db.prepare('SELECT 1').get();res.json({ok:true,version:'2.0.0'});});
const attempts=new Map();
app.use('/api/auth', (req,res,next)=>{const now=Date.now();for(const [k,v] of attempts)if(v.until<now)attempts.delete(k);const key=req.ip;const v=attempts.get(key)||{count:0,until:now+900000};v.count++;attempts.set(key,v);if(v.count>30)return res.status(429).json({error:'Muitas tentativas. Aguarde 15 minutos.'});next();});

function auth(req,res,next){
  const token=(req.headers.authorization||'').replace('Bearer ','');
  try { const claims=jwt.verify(token,JWT_SECRET,{algorithms:['HS256']}); req.user=db.prepare('SELECT id,name,email,role FROM users WHERE id=?').get(claims.id);if(!req.user)throw Error();next(); }
  catch { res.status(401).json({error:'Sessão expirada ou não autorizada.'}); }
}
function vehicleText(v){
  return [v.brand,v.model,v.version,v.year].filter(Boolean).join(' ');
}
function generateDescription(v){
  const lines=[`🚗 ${vehicleText(v)}`];
  if(v.mileage) lines.push(`📏 ${Number(v.mileage).toLocaleString('pt-BR')} km`);
  if(v.fuel) lines.push(`⛽ ${v.fuel}`);
  if(v.transmission) lines.push(`⚙️ ${v.transmission}`);
  if(v.color) lines.push(`🎨 ${v.color}`);
  if(v.price) lines.push(`\n💰 R$ ${Number(v.price).toLocaleString('pt-BR',{minimumFractionDigits:2})}`);
  if(v.city||v.state) lines.push(`📍 ${[v.city,v.state].filter(Boolean).join(' - ')}`);
  if(v.notes) lines.push(`\n${v.notes}`);
  lines.push('\n📲 Entre em contato para mais informações.');
  return lines.join('\n');
}

app.post('/api/auth/register',(req,res)=>{
  const {name,email,password}=req.body||{};
  if(!process.env.SETUP_CODE || typeof req.body.setup_code!=='string' || req.body.setup_code!==process.env.SETUP_CODE)return res.status(403).json({error:'Informe o código de configuração disponível na variável SETUP_CODE do Render.'});
  if(typeof name!=='string'||typeof email!=='string'||typeof password!=='string'||password.length<12||password.length>72||name.length>120||!/^\S+@\S+\.\S+$/.test(email)) return res.status(400).json({error:'Informe nome, e-mail válido e senha de 12 a 72 caracteres.'});
  if(!process.env.ADMIN_EMAIL || email.trim().toLowerCase()!==process.env.ADMIN_EMAIL.toLowerCase())return res.status(403).json({error:'Cadastro restrito ao e-mail da administração.'});
  if(db.prepare('SELECT COUNT(*) c FROM users').get().c>0)return res.status(403).json({error:'Cadastro inicial já concluído. Entre com sua conta.'});
  try{
    const count=db.prepare('SELECT COUNT(*) c FROM users').get().c;
    const hash=bcrypt.hashSync(password,12);
    const info=db.prepare('INSERT INTO users(name,email,password_hash,role) VALUES(?,?,?,?)').run(name,email.toLowerCase().trim(),hash,count===0?'admin':'user');
    const user={id:info.lastInsertRowid,name,email:email.toLowerCase().trim(),role:count===0?'admin':'user'};
    res.json({token:jwt.sign(user,JWT_SECRET,{expiresIn:'7d'}),user});
  }catch(e){res.status(400).json({error:'E-mail já cadastrado ou dados inválidos.'});}
});
app.post('/api/auth/login',(req,res)=>{
  const {email,password}=req.body||{};
  const u=db.prepare('SELECT * FROM users WHERE email=?').get((email||'').toLowerCase().trim());
  if(!u||!bcrypt.compareSync(password||'',u.password_hash)) return res.status(401).json({error:'E-mail ou senha inválidos.'});
  const user={id:u.id,name:u.name,email:u.email,role:u.role};
  res.json({token:jwt.sign(user,JWT_SECRET,{expiresIn:'7d'}),user});
});
app.get('/api/me',auth,(req,res)=>res.json({user:req.user}));

app.get('/api/dashboard',auth,(req,res)=>{
  const uid=req.user.id;
  const get=(sql)=>db.prepare(sql).get(uid).c;
  res.json({vehicles:get('SELECT COUNT(*) c FROM vehicles WHERE user_id=?'),ads:get('SELECT COUNT(*) c FROM ads WHERE user_id=?'),published:get("SELECT COUNT(*) c FROM ads WHERE user_id=? AND status='PUBLISHED'"),pending:get("SELECT COUNT(*) c FROM ads WHERE user_id=? AND status IN ('PENDING','DRAFT')"),errors:get("SELECT COUNT(*) c FROM publications p JOIN ads a ON a.id=p.ad_id WHERE a.user_id=? AND p.status='ERROR'")});
});

app.get('/api/vehicles',auth,(req,res)=>res.json(db.prepare('SELECT * FROM vehicles WHERE user_id=? ORDER BY id DESC').all(req.user.id)));
app.get('/api/vehicles/:id',auth,(req,res)=>{
  const v=db.prepare('SELECT * FROM vehicles WHERE id=? AND user_id=?').get(req.params.id,req.user.id);
  if(!v)return res.status(404).json({error:'Veículo não encontrado.'});
  v.photos=db.prepare('SELECT * FROM photos WHERE vehicle_id=? ORDER BY sort_order,id').all(v.id);res.json(v);
});
app.post('/api/vehicles',auth,(req,res)=>{
 const v=req.body||{};
 if(typeof v.description==='string' && !v.brand && !v.model){
  const description=v.description.trim();
  if(!description||description.length>4000)return res.status(400).json({error:'Informe uma descrição de até 4.000 caracteres.'});
  const label=description.split(/\r?\n/,1)[0].slice(0,120);
  const result=db.prepare('INSERT INTO vehicles(user_id,brand,model,description) VALUES(?,?,?,?)').run(req.user.id,'',label,description);
  return res.json({id:result.lastInsertRowid});
 }
 if(!v.brand||!v.model)return res.status(400).json({error:'Informe uma descrição para o veículo.'});
 const description=v.description||generateDescription(v);
 const info=db.prepare(`INSERT INTO vehicles(user_id,brand,model,version,year,mileage,price,city,state,color,fuel,transmission,plate_end,notes,description,stock_status) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`).run(req.user.id,v.brand,v.model,v.version||'',v.year||'',Number(v.mileage)||0,Number(v.price)||0,v.city||'',v.state||'',v.color||'',v.fuel||'',v.transmission||'',v.plate_end||'',v.notes||'',description,v.stock_status||'AVAILABLE');
 res.json({id:info.lastInsertRowid});
});
app.put('/api/vehicles/:id',auth,(req,res)=>{
 const v=req.body||{}; const exists=db.prepare('SELECT id FROM vehicles WHERE id=? AND user_id=?').get(req.params.id,req.user.id); if(!exists)return res.status(404).json({error:'Veículo não encontrado.'});
 if(typeof v.description==='string' && Object.keys(v).length===1){
  const description=v.description.trim();
  if(!description||description.length>4000)return res.status(400).json({error:'Informe uma descrição de até 4.000 caracteres.'});
  const label=description.split(/\r?\n/,1)[0].slice(0,120);
  db.prepare("UPDATE vehicles SET description=?,model=CASE WHEN brand='' THEN ? ELSE model END,updated_at=CURRENT_TIMESTAMP WHERE id=? AND user_id=?").run(description,label,req.params.id,req.user.id);
  return res.json({ok:true});
 }
 const description=v.description||generateDescription(v);
 db.prepare(`UPDATE vehicles SET brand=?,model=?,version=?,year=?,mileage=?,price=?,city=?,state=?,color=?,fuel=?,transmission=?,plate_end=?,notes=?,description=?,stock_status=?,updated_at=CURRENT_TIMESTAMP WHERE id=? AND user_id=?`).run(v.brand,v.model,v.version||'',v.year||'',Number(v.mileage)||0,Number(v.price)||0,v.city||'',v.state||'',v.color||'',v.fuel||'',v.transmission||'',v.plate_end||'',v.notes||'',description,v.stock_status||'AVAILABLE',req.params.id,req.user.id);
 res.json({ok:true});
});
app.delete('/api/vehicles/:id',auth,(req,res)=>{if(db.prepare('SELECT id FROM crm_campaigns WHERE vehicle_id=?').get(req.params.id))return res.status(409).json({error:'Veículo vinculado a campanha. Marque como vendido para preservar o histórico.'});db.prepare('DELETE FROM vehicles WHERE id=? AND user_id=?').run(req.params.id,req.user.id);res.json({ok:true});});
app.post('/api/vehicles/:id/photos',auth,(req,res,next)=>{if(!db.prepare('SELECT id FROM vehicles WHERE id=? AND user_id=?').get(req.params.id,req.user.id))return res.status(404).json({error:'Veículo não encontrado.'});next();},upload.array('photos',20),(req,res)=>{
 const v=db.prepare('SELECT id FROM vehicles WHERE id=? AND user_id=?').get(req.params.id,req.user.id); if(!v)return res.status(404).json({error:'Veículo não encontrado.'});
 const start=db.prepare('SELECT COALESCE(MAX(sort_order),-1)+1 n FROM photos WHERE vehicle_id=?').get(v.id).n;
 const stmt=db.prepare('INSERT INTO photos(vehicle_id,filename,sort_order,is_primary) VALUES(?,?,?,?)');
 req.files.forEach((f,i)=>stmt.run(v.id,f.filename,start+i,i===0&&start===0?1:0));res.json({ok:true});
});
app.post('/api/vehicles/:id/generate-description',auth,(req,res)=>{const v=db.prepare('SELECT * FROM vehicles WHERE id=? AND user_id=?').get(req.params.id,req.user.id);if(!v)return res.status(404).json({error:'Não encontrado.'});res.json({description:generateDescription(v)});});

app.get('/api/accounts',auth,(req,res)=>res.json(db.prepare('SELECT id,provider,name,status,created_at FROM accounts WHERE user_id=? ORDER BY id DESC').all(req.user.id)));
app.post('/api/accounts',auth,(req,res)=>{
 const {provider='Meta',name}=req.body||{}; if(!name)return res.status(400).json({error:'Informe um nome para a conta.'});
 const info=db.prepare('INSERT INTO accounts(user_id,provider,name,status) VALUES(?,?,?,?)').run(req.user.id,provider,name,'PENDING');res.json({id:info.lastInsertRowid,message:'Conta criada como preparação de integração. A autenticação oficial ainda precisa ser configurada.'});
});
app.delete('/api/accounts/:id',auth,(req,res)=>{db.prepare('DELETE FROM accounts WHERE id=? AND user_id=?').run(req.params.id,req.user.id);res.json({ok:true});});

app.get('/api/ads',auth,(req,res)=>res.json(db.prepare(`SELECT a.*,v.brand,v.model,v.version,v.year FROM ads a JOIN vehicles v ON v.id=a.vehicle_id WHERE a.user_id=? ORDER BY a.id DESC`).all(req.user.id)));
app.post('/api/ads',auth,(req,res)=>{
 const {vehicle_id,title,description,price}=req.body||{}; const v=db.prepare('SELECT * FROM vehicles WHERE id=? AND user_id=?').get(vehicle_id,req.user.id);if(!v)return res.status(404).json({error:'Veículo não encontrado.'});
 const info=db.prepare('INSERT INTO ads(user_id,vehicle_id,title,description,price,status) VALUES(?,?,?,?,?,?)').run(req.user.id,vehicle_id,title||vehicleText(v),description||v.description,Number(price||v.price), 'DRAFT');res.json({id:info.lastInsertRowid});
});
app.post('/api/ads/:id/publish',auth,(req,res)=>{
 const ad=db.prepare('SELECT * FROM ads WHERE id=? AND user_id=?').get(req.params.id,req.user.id);if(!ad)return res.status(404).json({error:'Anúncio não encontrado.'});
 const accountIds=Array.isArray(req.body.account_ids)?req.body.account_ids:[]; if(!accountIds.length)return res.status(400).json({error:'Selecione pelo menos uma conta.'});
 const accounts=accountIds.map(id=>db.prepare('SELECT * FROM accounts WHERE id=? AND user_id=?').get(id,req.user.id)).filter(Boolean);
 const ins=db.prepare('INSERT INTO publications(ad_id,account_id,status,message) VALUES(?,?,?,?)');
 for(const a of accounts) ins.run(ad.id,a.id,'ERROR','A publicação real depende da API oficial do canal. Configure OAuth/API da integração antes de publicar.');
 db.prepare("UPDATE ads SET status='PENDING' WHERE id=?").run(ad.id);
 res.json({ok:true,message:'Solicitação registrada. Nenhuma automação de navegador foi executada.',count:accounts.length});
});
app.get('/api/history',auth,(req,res)=>res.json(db.prepare(`SELECT p.*,a.title,v.brand,v.model,ac.name account_name,ac.provider FROM publications p JOIN ads a ON a.id=p.ad_id JOIN vehicles v ON v.id=a.vehicle_id JOIN accounts ac ON ac.id=p.account_id WHERE a.user_id=? ORDER BY p.id DESC`).all(req.user.id)));

app.get('/{*splat}',(req,res)=>res.sendFile(path.join(ROOT,'public','index.html')));
app.use((err,req,res,next)=>{console.error('request_failed',err.code||err.name);if(!res.headersSent)res.status(400).json({error:'Não foi possível concluir a operação. Confira os dados.'});});
if(require.main===module){const server=app.listen(PORT,'0.0.0.0',()=>console.log(`Só Carros na porta ${PORT}`));process.on('SIGTERM',()=>{whatsapp.stop();server.close(()=>{db.close();process.exit(0);});});}
module.exports={app,db,whatsapp};

