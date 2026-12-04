const crypto = require('crypto');

function registerWhatsApp(app, db) {
  db.exec(`
    CREATE TABLE IF NOT EXISTS whatsapp_leads (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      phone TEXT NOT NULL UNIQUE,
      name TEXT,
      interest TEXT,
      vehicle_id INTEGER,
      stage TEXT NOT NULL DEFAULT 'NEW',
      assigned_to_human INTEGER NOT NULL DEFAULT 0,
      last_message TEXT,
      created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
      updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
    );
    CREATE TABLE IF NOT EXISTS whatsapp_inbound (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      phone TEXT NOT NULL,
      message TEXT,
      message_id TEXT UNIQUE,
      received_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
    );
  `);

  const apiVersion = process.env.WHATSAPP_API_VERSION || 'v23.0';
  const token = process.env.WHATSAPP_ACCESS_TOKEN;
  const phoneNumberId = process.env.WHATSAPP_PHONE_NUMBER_ID;
  const verifyToken = process.env.WHATSAPP_VERIFY_TOKEN;
  const appSecret = process.env.META_APP_SECRET;

  async function sendText(to, body) {
    if (!token || !phoneNumberId) {
      console.error('WhatsApp não configurado: faltam WHATSAPP_ACCESS_TOKEN ou WHATSAPP_PHONE_NUMBER_ID.');
      return;
    }
    const response = await fetch(`https://graph.facebook.com/${apiVersion}/${phoneNumberId}/messages`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        messaging_product: 'whatsapp',
        recipient_type: 'individual',
        to,
        type: 'text',
        text: { preview_url: false, body }
      })
    });
    const result = await response.json().catch(() => ({}));
    if (!response.ok) console.error('Falha ao enviar WhatsApp:', response.status, result);
    return result;
  }

  const menu = () => [
    '🚗 *SÓ CARROS — atendimento automático*',
    '',
    'Olá! Como podemos ajudar?',
    '1️⃣ Ver veículos disponíveis',
    '2️⃣ Financiamento',
    '3️⃣ Avaliar veículo ou moto na troca',
    '4️⃣ Falar com um vendedor',
    '0️⃣ Voltar ao menu principal',
    '',
    'Digite o número da opção.'
  ].join('\n');

  function upsertLead(phone, name, message) {
    db.prepare(`
      INSERT INTO whatsapp_leads(phone, name, last_message)
      VALUES(?,?,?)
      ON CONFLICT(phone) DO UPDATE SET
        name=COALESCE(excluded.name, whatsapp_leads.name),
        last_message=excluded.last_message,
        updated_at=CURRENT_TIMESTAMP
    `).run(phone, name || null, message || '');
  }

  async function handleMessage(phone, name, text) {
    const message = String(text || '').trim();
    upsertLead(phone, name, message);
    const lead = db.prepare('SELECT * FROM whatsapp_leads WHERE phone=?').get(phone);
    if (lead.assigned_to_human) {
      await sendText(phone, 'Sua conversa já foi encaminhada para um vendedor. Em breve nossa equipe continuará o atendimento.\n\nDigite 0 para ver o menu.');
      return;
    }

    if (message === '0' || /^(oi|olá|ola|menu|in[ií]cio)$/i.test(message)) {
      await sendText(phone, menu());
      return;
    }
    if (message === '1' || /ve[ií]culos|carros|estoque/i.test(message)) {
      const cars = db.prepare(`
        SELECT id, brand, model, version, year, mileage, price, city, state
        FROM vehicles WHERE UPPER(stock_status)='AVAILABLE'
        ORDER BY id DESC LIMIT 8
      `).all();
      if (!cars.length) {
        await sendText(phone, 'No momento não encontrei veículos cadastrados como disponíveis. Fale com um vendedor para confirmar nosso estoque.\n\n' + menu());
        return;
      }
      const lines = cars.map((v, i) => {
        const title = [v.brand, v.model, v.version, v.year].filter(Boolean).join(' ');
        const price = Number(v.price || 0).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
        return `${i + 1}. ${title}\n   ${price}${v.mileage ? ' • ' + Number(v.mileage).toLocaleString('pt-BR') + ' km' : ''}${v.city ? ' • ' + v.city : ''}`;
      });
      db.prepare("UPDATE whatsapp_leads SET interest='Ver veículos disponíveis', stage='BROWSING', updated_at=CURRENT_TIMESTAMP WHERE phone=?").run(phone);
      await sendText(phone, '🚘 *Veículos disponíveis no cadastro:*\n\n' + lines.join('\n\n') + '\n\nResponda com o número do veículo para demonstrar interesse ou digite 0 para voltar.');
      return;
    }
    if (message === '2' || /financiamento|parcel|entrada/i.test(message)) {
      db.prepare("UPDATE whatsapp_leads SET interest='Financiamento', stage='FINANCING', updated_at=CURRENT_TIMESTAMP WHERE phone=?").run(phone);
      await sendText(phone, '💳 *Financiamento*\n\nPara adiantar sua simulação, envie:\n• Nome completo\n• Veículo de interesse\n• Valor aproximado de entrada\n• Cidade onde mora\n\nUm vendedor dará continuidade. Não envie documentos ou dados bancários por aqui.\n\n' + menu());
      return;
    }
    if (message === '3' || /troca|avaliar|avaliação|avaliacao|moto/i.test(message)) {
      db.prepare("UPDATE whatsapp_leads SET interest='Avaliação para troca', stage='TRADE_IN', updated_at=CURRENT_TIMESTAMP WHERE phone=?").run(phone);
      await sendText(phone, '🔄 *Avaliação para troca*\n\nEnvie marca, modelo, ano, quilometragem e algumas fotos do veículo ou moto que deseja oferecer na troca. Nossa equipe fará a avaliação.\n\n' + menu());
      return;
    }
    if (message === '4' || /vendedor|atendente|humano|pessoa/i.test(message)) {
      db.prepare("UPDATE whatsapp_leads SET interest=COALESCE(interest,'Atendimento humano'), stage='HUMAN', assigned_to_human=1, updated_at=CURRENT_TIMESTAMP WHERE phone=?").run(phone);
      await sendText(phone, '👨‍💼 Certo! Seu atendimento foi sinalizado para nossa equipe. Um vendedor continuará a conversa assim que possível.');
      return;
    }

    const n = Number(message);
    if (Number.isInteger(n) && n >= 1 && n <= 8) {
      const cars = db.prepare("SELECT id, brand, model, version, year, price FROM vehicles WHERE UPPER(stock_status)='AVAILABLE' ORDER BY id DESC LIMIT 8").all();
      const v = cars[n - 1];
      if (v) {
        db.prepare("UPDATE whatsapp_leads SET interest=?, vehicle_id=?, stage='VEHICLE_INTEREST', updated_at=CURRENT_TIMESTAMP WHERE phone=?")
          .run([v.brand, v.model, v.version, v.year].filter(Boolean).join(' '), v.id, phone);
        await sendText(phone, `👍 Interesse registrado em ${[v.brand,v.model,v.version,v.year].filter(Boolean).join(' ')}. Um vendedor pode confirmar detalhes e condições.\n\n${menu()}`);
        return;
      }
    }
    await sendText(phone, 'Não consegui identificar essa opção. Digite 1, 2, 3 ou 4.\n\n' + menu());
  }

  app.get('/webhooks/whatsapp', (req, res) => {
    const mode = req.query['hub.mode'];
    const challenge = req.query['hub.challenge'];
    const incomingToken = req.query['hub.verify_token'];
    if (mode === 'subscribe' && verifyToken && incomingToken === verifyToken) return res.status(200).send(challenge);
    return res.sendStatus(403);
  });

  app.post('/webhooks/whatsapp', (req, res) => {
    if (!req.rawBody) return res.sendStatus(400);
    if (appSecret) {
      const signature = req.get('x-hub-signature-256') || '';
      const expected = 'sha256=' + crypto.createHmac('sha256', appSecret).update(req.rawBody).digest('hex');
      const a = Buffer.from(signature);
      const b = Buffer.from(expected);
      if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return res.sendStatus(401);
    } else {
      console.error('META_APP_SECRET ausente: validação de assinatura desativada.');
      return res.sendStatus(503);
    }

    const entries = req.body?.entry || [];
    res.sendStatus(200);
    for (const entry of entries) {
      for (const change of (entry.changes || [])) {
        const value = change.value || {};
        for (const msg of (value.messages || [])) {
          const phone = msg.from;
          const text = msg.text?.body || msg.button?.text || msg.interactive?.button_reply?.title || msg.interactive?.list_reply?.title || '';
          const contact = (value.contacts || []).find(c => c.wa_id === phone);
          if (!phone || !text) continue;
          const inserted = db.prepare('INSERT OR IGNORE INTO whatsapp_inbound(phone,message,message_id) VALUES(?,?,?)')
            .run(phone, text, msg.id || null);
          if (inserted.changes) {
            handleMessage(phone, contact?.profile?.name, text).catch(err => console.error('Erro no atendimento WhatsApp:', err));
          }
        }
      }
    }
  });

  app.get('/api/whatsapp/status', (req, res) => {
    res.json({
      webhook: '/webhooks/whatsapp',
      configured: Boolean(token && phoneNumberId && verifyToken && appSecret),
      credentialsStoredInEnvironment: Boolean(token && phoneNumberId && verifyToken && appSecret)
    });
  });
}

module.exports = registerWhatsApp;
