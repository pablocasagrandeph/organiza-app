const H = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET,POST,PUT,DELETE,OPTIONS',
  'Access-Control-Allow-Headers': 'content-type',
};
const json = (o, s = 200) => new Response(JSON.stringify(o), { status: s, headers: { ...H, 'content-type': 'application/json' } });
const b64u = buf => btoa(String.fromCharCode(...new Uint8Array(buf))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const okId = id => /^[a-z0-9]{16,64}$/.test(id || '');
const SITE = 'https://pablocasagrandeph.github.io/organiza-app/';

async function vapid(env) {
  let v = await env.ORG.get('vapid', { type: 'json' });
  if (!v) {
    const k = await crypto.subtle.generateKey({ name: 'ECDSA', namedCurve: 'P-256' }, true, ['sign', 'verify']);
    v = { pub: b64u(await crypto.subtle.exportKey('raw', k.publicKey)), priv: await crypto.subtle.exportKey('jwk', k.privateKey) };
    await env.ORG.put('vapid', JSON.stringify(v));
  }
  return v;
}

async function jwt(v, aud) {
  const key = await crypto.subtle.importKey('jwk', v.priv, { name: 'ECDSA', namedCurve: 'P-256' }, false, ['sign']);
  const enc = o => b64u(new TextEncoder().encode(JSON.stringify(o)));
  const un = enc({ typ: 'JWT', alg: 'ES256' }) + '.' + enc({ aud, exp: Math.floor(Date.now() / 1000) + 12 * 3600, sub: SITE });
  const sig = await crypto.subtle.sign({ name: 'ECDSA', hash: 'SHA-256' }, key, new TextEncoder().encode(un));
  return un + '.' + b64u(sig);
}

async function push(v, sub) {
  const aud = new URL(sub.endpoint).origin;
  const r = await fetch(sub.endpoint, {
    method: 'POST',
    headers: { TTL: '86400', Urgency: 'high', Authorization: `vapid t=${await jwt(v, aud)}, k=${v.pub}`, 'Content-Length': '0' },
    body: '',
  });
  return r.status;
}

async function lerIdx(env) { return (await env.ORG.get('idx', { type: 'json' })) || []; }

async function sync(req, env) {
  const b = await req.json().catch(() => null);
  if (!b || !okId(b.id) || !b.sub || typeof b.sub.endpoint !== 'string' || !Array.isArray(b.lem)) return json({ erro: 'dados invalidos' }, 400);
  const agora = Date.now();
  const u = (await env.ORG.get('u:' + b.id, { type: 'json' })) || { sent: {}, pend: [] };
  u.sub = { endpoint: b.sub.endpoint, keys: b.sub.keys || {} };
  u.lem = b.lem
    .filter(l => l && typeof l.k === 'string' && typeof l.t === 'number' && l.t > agora - 6 * 36e5)
    .slice(0, 800)
    .map(l => ({ k: l.k.slice(0, 80), t: l.t, ti: String(l.ti || '').slice(0, 80), b: String(l.b || '').slice(0, 200) }));
  for (const l of u.lem) if (l.t <= agora && !u.sent[l.k]) u.sent[l.k] = agora;
  u.lem = u.lem.filter(l => l.t > agora);
  await env.ORG.put('u:' + b.id, JSON.stringify(u));
  const idx = await lerIdx(env);
  if (!idx.includes(b.id)) { idx.push(b.id); await env.ORG.put('idx', JSON.stringify(idx)); }
  return json({ ok: true, lembretes: u.lem.length });
}

async function pend(id, env) {
  if (!okId(id)) return json({ erro: 'id' }, 400);
  const u = await env.ORG.get('u:' + id, { type: 'json' });
  if (!u || !u.pend.length) return json({ pend: [] });
  const p = u.pend; u.pend = [];
  await env.ORG.put('u:' + id, JSON.stringify(u));
  return json({ pend: p });
}

async function apagar(id, env) {
  if (!okId(id)) return json({ erro: 'id' }, 400);
  await env.ORG.delete('u:' + id);
  const idx = (await lerIdx(env)).filter(x => x !== id);
  await env.ORG.put('idx', JSON.stringify(idx));
  return json({ ok: true });
}

async function backup(req, bid, env) {
  if (!/^[a-f0-9]{40}$/.test(bid)) return json({ erro: 'id' }, 400);
  if (req.method === 'GET') {
    const v = await env.ORG.get('b:' + bid, { type: 'arrayBuffer' });
    return v ? new Response(v, { headers: { ...H, 'content-type': 'application/octet-stream' } }) : json({ erro: 'nao encontrado' }, 404);
  }
  const buf = await req.arrayBuffer();
  if (buf.byteLength < 28 || buf.byteLength > 5e6) return json({ erro: 'tamanho' }, 400);
  await env.ORG.put('b:' + bid, buf, { metadata: { quando: Date.now() } });
  return json({ ok: true });
}

async function rodar(env) {
  const ids = await lerIdx(env);
  if (!ids.length) return;
  const v = await vapid(env);
  const agora = Date.now();
  for (const id of ids) {
    const u = await env.ORG.get('u:' + id, { type: 'json' });
    if (!u || !u.sub) continue;
    const due = (u.lem || []).filter(l => l.t <= agora && !u.sent[l.k]);
    if (!due.length) continue;
    for (const l of due) {
      u.sent[l.k] = agora;
      if (agora - l.t < 6 * 36e5) u.pend.push({ k: l.k, ti: l.ti, b: l.b });
    }
    u.lem = u.lem.filter(l => l.t > agora);
    for (const k in u.sent) if (agora - u.sent[k] > 10 * 864e5) delete u.sent[k];
    u.pend = u.pend.slice(-20);
    if (u.pend.length) {
      try {
        const s = await push(v, u.sub);
        if (s === 404 || s === 410) u.sub = null;
      } catch (e) { }
    }
    await env.ORG.put('u:' + id, JSON.stringify(u));
  }
}

const MODELOS = ['@cf/google/gemma-4-26b-a4b-it', '@cf/meta/llama-3.3-70b-instruct-fp8-fast'];

async function flashcards(req, env) {
  const b = await req.json().catch(() => ({}));
  const texto = String(b.texto || '').slice(0, 40000).trim(), n = Math.min(40, Math.max(3, +b.n || 15)), tema = String(b.tema || '').slice(0, 120);
  if (texto.length < 40) return json({ erro: 'Material muito curto' }, 400);
  const dia = 'fc:' + new Date().toISOString().slice(0, 10), usado = +(await env.ORG.get(dia)) || 0;
  if (usado >= 150) return json({ erro: 'Limite de hoje atingido, tente amanhã' }, 429);
  await env.ORG.put(dia, String(usado + 1), { expirationTtl: 172800 });
  const sys = 'Você cria flashcards de estudo em português do Brasil para estudantes universitários. Use só o conteúdo do material. Cada cartão tem uma pergunta curta e objetiva na frente e uma resposta clara de 1 a 3 frases no verso. Cubra conceitos, definições, fórmulas e relações importantes, sem repetir. Responda apenas com um array JSON no formato [{"f":"pergunta","v":"resposta"}], sem texto antes ou depois.';
  const user = `${tema ? 'Disciplina/tema: ' + tema + '\n' : ''}Crie ${n} flashcards a partir deste material:\n\n${texto}`;
  let ult = '';
  for (const m of MODELOS) {
    try {
      const r = await env.AI.run(m, { messages: [{ role: 'system', content: sys }, { role: 'user', content: user }], max_completion_tokens: 4000, max_tokens: 4000, temperature: 0.3 });
      const out = (r && (r.choices?.[0]?.message?.content ?? r.response)) || '';
      const tx = typeof out === 'string' ? out : JSON.stringify(out), i = tx.indexOf('['), j = tx.lastIndexOf(']');
      const arr = JSON.parse(tx.slice(i, j + 1));
      const cards = arr.map(c => ({ f: String(c.f || c.frente || c.pergunta || '').trim(), v: String(c.v || c.verso || c.resposta || '').trim() })).filter(c => c.f && c.v).slice(0, n);
      if (cards.length) return json({ cards });
      ult = 'resposta vazia';
    } catch (e) { ult = String(e && e.message || e); }
  }
  return json({ erro: 'Não consegui gerar: ' + ult }, 502);
}

export default {
  async fetch(req, env) {
    if (req.method === 'OPTIONS') return new Response(null, { headers: H });
    const p = new URL(req.url).pathname.split('/').filter(Boolean);
    try {
      if (req.method === 'GET' && p[0] === 'vapid') return json({ pub: (await vapid(env)).pub });
      if (req.method === 'POST' && p[0] === 'sync') return await sync(req, env);
      if (req.method === 'GET' && p[0] === 'pend') return await pend(p[1], env);
      if (req.method === 'DELETE' && p[0] === 'u') return await apagar(p[1], env);
      if ((req.method === 'GET' || req.method === 'PUT') && p[0] === 'b') return await backup(req, p[1] || '', env);
      if (req.method === 'POST' && p[0] === 'fc') return await flashcards(req, env);
      if (p.length === 0) return json({ ok: true, app: 'organiza' });
      return json({ erro: 'rota' }, 404);
    } catch (e) {
      return json({ erro: String(e && e.message || e) }, 500);
    }
  },
  async scheduled(ev, env, ctx) { ctx.waitUntil(rodar(env)); },
};
