const CONFIG = {
  ADMIN_USERNAME: 'admin',
  ADMIN_PASSWORD: 'Grabent456',
  BRAND_NAME: 'Krylov Scriptworks'
};

function isAuthenticated(req) {
  const auth = req.headers.get('Authorization') || '';
  const [type, val] = auth.split(' ');
  if (type !== 'Basic') return false;
  try {
    const decoded = atob(val);
    const [u, p] = decoded.split(':');
    return u === CONFIG.ADMIN_USERNAME && p === CONFIG.ADMIN_PASSWORD;
  } catch {
    return false;
  }
}

function jsonResponse(data, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { 'Content-Type': 'application/json', 'Access-Control-Allow-Origin': '*' }
  });
}

async function getScript(env, id) {
  const kv = env.SCRIPTS_KV || globalThis.SCRIPT_KV_FALLBACK;
  if (!kv) return null;
  const val = await kv.get(id);
  if (!val) return null;
  try {
    return JSON.parse(val);
  } catch {
    return null;
  }
}

async function handleRequest(request, env, ctx) {
  const url = new URL(request.url);
  const path = url.pathname;

  if (path.startsWith('/raw/') && request.method === 'GET') {
    const scriptId = path.replace('/raw/', '');
    const scriptData = await getScript(env, scriptId);

    if (!scriptData) {
      return new Response(`-- [${CONFIG.BRAND_NAME}] Script tidak ditemukan!`, { status: 404 });
    }

    const userAgent = (request.headers.get('User-Agent') || '').toLowerCase();
    const isRealBrowser = (
      (userAgent.includes('mozilla/') || userAgent.includes('chrome/') || userAgent.includes('safari/')) &&
      !userAgent.includes('roblox') &&
      !userAgent.includes('lua') &&
      !userAgent.includes('synapse') &&
      !userAgent.includes('delta') &&
      !userAgent.includes('fluxus') &&
      !url.searchParams.has('force')
    );

    if (isRealBrowser) {
      return new Response(getProtectedHTML(url.href, CONFIG.BRAND_NAME), {
        headers: { 'content-type': 'text/html;charset=UTF-8' }
      });
    }

    return new Response(scriptData.code, {
      headers: {
        'content-type': 'text/plain; charset=utf-8',
        'Access-Control-Allow-Origin': '*',
        'Cache-Control': 'no-store, no-cache, must-revalidate'
      }
    });
  }

  if (path === '/api/list' && request.method === 'POST') {
    if (!isAuthenticated(request)) return jsonResponse({ error: 'Unauthorized' }, 403);
    const kv = env.SCRIPTS_KV || globalThis.SCRIPT_KV_FALLBACK;
    let keys = [];
    try {
      const list = await kv.list();
      keys = list.keys || [];
    } catch (e) {
      console.error('List error:', e);
    }
    const scripts = [];
    for (const k of keys) {
      const s = await getScript(env, k.name);
      if (s) scripts.push({ id: s.id, title: s.title, createdAt: s.createdAt });
    }
    scripts.sort((a, b) => new Date(b.createdAt || 0) - new Date(a.createdAt || 0));
    return jsonResponse({ scripts }, 200);
  }

  if (path === '/api/delete' && request.method === 'POST') {
    if (!isAuthenticated(request)) return jsonResponse({ error: 'Unauthorized' }, 403);
    const body = await request.json();
    if (!body.id) return jsonResponse({ error: 'ID Script tidak valid!' }, 400);

    const kv = env.SCRIPTS_KV || globalThis.SCRIPT_KV_FALLBACK;
    await kv.delete(body.id);
    return jsonResponse({ success: true });
  }

  if (path === '/api/save' && request.method === 'POST') {
    if (!isAuthenticated(request)) return jsonResponse({ error: 'Username atau Password Salah!' }, 403);
    const body = await request.json();
    if (!body.code) return jsonResponse({ error: 'Kode Lua wajib diisi!' }, 400);

    const kv = env.SCRIPTS_KV || globalThis.SCRIPT_KV_FALLBACK;
    const id = body.id || 'krylov-' + Math.random().toString(36).substring(2, 9);
    const scriptData = {
      id,
      title: body.title || 'Untitled Script',
      code: body.code,
      createdAt: body.createdAt || new Date().toISOString()
    };

    await kv.put(id, JSON.stringify(scriptData));
    return jsonResponse({
      success: true,
      id,
      rawUrl: `${url.origin}/raw/${id}`
    });
  }

  return new Response(getDashboardHTML(CONFIG.BRAND_NAME), {
    headers: { 'content-type': 'text/html;charset=UTF-8' }
  });
}

function getProtectedHTML(rawUrl, brand) {
  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <title>403 - ${brand} Vault</title>
  <style>
    body { background: #060811; color: #fff; font-family: monospace; padding: 40px; }
    .box { border: 1px solid #334155; padding: 20px; border-radius: 8px; width: fit-content; }
  </style>
</head>
<body>
  <div class="box">
    <h1>403 Forbidden</h1>
    <p>${brand} vault access restricted. Execute inside Roblox.</p>
    <p style="color: #64748b;">loadstring(game:HttpGet("${rawUrl}"))()</p>
  </div>
</body>
</html>`;
}

function getDashboardHTML(brand) {
  return `<!DOCTYPE html>
<html lang="id">
<head>
  <meta charset="UTF-8">
  <title>${brand} — Scriptworks Vault</title>
  <style>
    body { background: #060811; color: #f8fafc; margin: 0; padding: 20px; font-family: sans-serif; }
    #app { max-width: 900px; margin: auto; }
    input, textarea, button { background: #0f172a; border: 1px solid #334155; color: #fff; padding: 10px; margin: 5px 0; border-radius: 4px; box-sizing: border-box; }
    textarea { width: 100%; font-family: monospace; }
    button { cursor: pointer; background: #475569; }
    .card { background: #0f172a; padding: 10px; margin: 10px 0; border-radius: 6px; border: 1px solid #1e293b; display: flex; justify-content: space-between; }
  </style>
</head>
<body>
  <div id="app">
    <h1>${brand}</h1>
    <div id="login-box">
      <input type="text" id="user" placeholder="Admin Username">
      <input type="password" id="pass" placeholder="Admin Password">
      <button onclick="auth()">Access Dashboard</button>
    </div>
    <div id="dashboard-box" style="display:none;">
      <div>
        <input type="hidden" id="scriptId">
        <input type="text" id="title" placeholder="Script Title" style="width:100%;">
        <textarea id="code" rows="10" placeholder="-- Lua Script"></textarea>
        <button onclick="save()" style="width:100%; background:#2563eb;">🚀 Publish / Update</button>
      </div>
      <div id="result-box" style="display:none; background:#1e293b; padding:10px; margin:10px 0; border-radius:4px;">
        <p>Salin Loadstring:</p>
        <code id="loadstring" style="word-break:break-all;"></code>
      </div>
      <h3>Riwayat Script</h3>
      <div id="history"></div>
    </div>
  </div>
  <script>
    let u="", p="";
    async function auth() {
      u = document.getElementById('user').value;
      p = document.getElementById('pass').value;
      const authHeader = 'Basic ' + btoa(u + ':' + p);
      const r = await fetch('/api/list', {
        method: 'POST',
        headers: {
          'Authorization': authHeader,
          'Content-Type': 'application/json'
        }
      });
      if(r.status === 200) {
        document.getElementById('login-box').style.display='none';
        document.getElementById('dashboard-box').style.display='block';
        load();
      } else alert('Login Gagal! Periksa username & password.');
    }
    async function load() {
      const authHeader = 'Basic ' + btoa(u + ':' + p);
      const r = await fetch('/api/list', {
        method: 'POST',
        headers: {
          'Authorization': authHeader,
          'Content-Type': 'application/json'
        }
      });
      const d = await r.json();
      const cont = document.getElementById('history');
      cont.innerHTML = (d.scripts||[]).map(s=>`
        <div class="card">
          <div>
            <strong>${s.title}</strong><br><small style="color:#64748b">${s.id}</small>
          </div>
          <div>
            <button onclick="edit('${s.id}','${s.title.replace(/'/g, "\\'")}')">Edit</button>
            <button onclick="del('${s.id}')" style="background:#dc2626;">Hapus</button>
          </div>
        </div>
      `).join('');
    }
    async function save() {
      const authHeader = 'Basic ' + btoa(u + ':' + p);
      const r = await fetch('/api/save', {
        method: 'POST',
        headers: {
          'Authorization': authHeader,
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({
          id: document.getElementById('scriptId').value,
          title: document.getElementById('title').value,
          code: document.getElementById('code').value
        })
      });
      const d = await r.json();
      if(d.error) alert(d.error);
      else {
        document.getElementById('scriptId').value = d.id;
        document.getElementById('loadstring').innerText = 'loadstring(game:HttpGet("' + window.location.origin + '/raw/' + d.id + '"))()';
        document.getElementById('result-box').style.display='block';
        load();
      }
    }
    async function edit(id, title) {
      const r = await fetch(`/raw/${id}?force=1`);
      const code = await r.text();
      document.getElementById('scriptId').value = id;
      document.getElementById('title').value = title;
      document.getElementById('code').value = code;
    }
    async function del(id) {
      if(!confirm('Hapus script ini?')) return;
      const authHeader = 'Basic ' + btoa(u + ':' + p);
      await fetch('/api/delete', {
        method: 'POST',
        headers: {
          'Authorization': authHeader,
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({ id })
      });
      load();
    }
  </script>
</body>
</html>`;
}

export default {
  fetch: handleRequest
};
