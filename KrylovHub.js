// CONFIGURATION
const ADMIN_USERNAME = "admin";
const ADMIN_PASSWORD = "Grabent456";
const BRAND_NAME = "Krylov Scriptworks";

export default {
  async fetch(request, env, ctx) {
    const url = new URL(request.url);
    const userAgent = (request.headers.get("user-agent") || "").toLowerCase();

    
    globalThis.SCRIPT_STORE = globalThis.SCRIPT_STORE || new Map();

    // 1. RAW SCRIPT ENDPOINT UNTUK EXECUTOR
    if (url.pathname.startsWith("/raw/")) {
      const scriptId = url.pathname.replace("/raw/", "");
      const scriptData = await getScript(env, scriptId);

      if (!scriptData) {
        return new Response(`-- [${BRAND_NAME}] Script tidak ditemukan!`, { status: 404 });
      }

      const isRealBrowser =
        (userAgent.includes("mozilla/") || userAgent.includes("chrome/") || userAgent.includes("safari/") || userAgent.includes("firefox/")) &&
        !userAgent.includes("roblox") &&
        !userAgent.includes("lua") &&
        !userAgent.includes("synapse") &&
        !userAgent.includes("delta") &&
        !userAgent.includes("fluxus") &&
        !url.searchParams.has("force");

      if (isRealBrowser) {
        return new Response(getProtectedHTML(url.origin + url.pathname), {
          headers: { "content-type": "text/html;charset=UTF-8" }
        });
      }

      return new Response(scriptData.code, {
        headers: {
          "content-type": "text/plain; charset=utf-8",
          "Access-Control-Allow-Origin": "*",
          "Cache-Control": "no-store, no-cache, must-revalidate"
        }
      });
    }

    // 2. API GET LIST RIWAYAT SCRIPT
    if (url.pathname === "/api/list" && request.method === "POST") {
      try {
        const body = await request.json();
        if (body.username !== ADMIN_USERNAME || body.password !== ADMIN_PASSWORD) {
          return new Response(JSON.stringify({ error: "Unauthorized" }), { status: 403 });
        }

        const scripts = await listScripts(env);
        return new Response(JSON.stringify({ success: true, scripts }), {
          headers: { "content-type": "application/json" }
        });
      } catch (err) {
        return new Response(JSON.stringify({ error: err.message }), { status: 500 });
      }
    }

    // 3. API DELETE SCRIPT
    if (url.pathname === "/api/delete" && request.method === "POST") {
      try {
        const body = await request.json();
        if (body.username !== ADMIN_USERNAME || body.password !== ADMIN_PASSWORD) {
          return new Response(JSON.stringify({ error: "Unauthorized" }), { status: 403 });
        }

        if (!body.id) {
          return new Response(JSON.stringify({ error: "ID Script tidak valid!" }), { status: 400 });
        }

        await deleteScript(env, body.id);
        return new Response(JSON.stringify({ success: true }), {
          headers: { "content-type": "application/json" }
        });
      } catch (err) {
        return new Response(JSON.stringify({ error: err.message }), { status: 500 });
      }
    }

    // 4. API SAVE / AUTENTIKASI ADMIN
    if (url.pathname === "/api/save" && request.method === "POST") {
      try {
        const body = await request.json();
        if (body.username !== ADMIN_USERNAME || body.password !== ADMIN_PASSWORD) {
          return new Response(JSON.stringify({ error: "Username atau Password Salah!" }), { status: 403 });
        }

        const id = body.id || "krylov-" + Math.random().toString(36).substring(2, 9);
        const dataToSave = {
          id: id,
          title: body.title || "Untitled Script",
          code: body.code || "",
          createdAt: body.createdAt || new Date().toISOString()
        };

        await saveScript(env, id, dataToSave);
        return new Response(JSON.stringify({ success: true, id: id, rawUrl: `${url.origin}/raw/${id}` }), {
          headers: { "content-type": "application/json" }
        });
      } catch (err) {
        return new Response(JSON.stringify({ error: err.message }), { status: 500 });
      }
    }

    // 5. HALAMAN UTAMA / KURSOR DASHBOARD
    return new Response(getKrylovDashboardHTML(), {
      headers: { "content-type": "text/html;charset=UTF-8" }
    });
  }
};

async function saveScript(env, id, data) {
  if (env.SCRIPTS_KV) {
    await env.SCRIPTS_KV.put(id, JSON.stringify(data));
  } else {
    globalThis.SCRIPT_STORE.set(id, data);
  }
}

async function getScript(env, id) {
  if (env.SCRIPTS_KV) {
    const val = await env.SCRIPTS_KV.get(id);
    return val ? JSON.parse(val) : null;
  } else {
    return globalThis.SCRIPT_STORE.get(id) || null;
  }
}

async function deleteScript(env, id) {
  if (env.SCRIPTS_KV) {
    await env.SCRIPTS_KV.delete(id);
  } else {
    globalThis.SCRIPT_STORE.delete(id);
  }
}

async function listScripts(env) {
  let scripts = [];
  if (env.SCRIPTS_KV) {
    const list = await env.SCRIPTS_KV.list();
    for (const key of list.keys) {
      const val = await env.SCRIPTS_KV.get(key.name);
      if (val) scripts.push(JSON.parse(val));
    }
  } else {
    scripts = Array.from(globalThis.SCRIPT_STORE.values());
  }
  return scripts.sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
}

function getProtectedHTML(rawUrl) {
  return `<!DOCTYPE html>
<html lang="en">
<head>
    <meta charset="UTF-8">
    <title>403 - ${BRAND_NAME} Vault</title>
</head>
<body style="background:#060811;color:#fff;font-family:monospace;padding:50px;">
    <h1>403 Forbidden</h1>
    <p>${BRAND_NAME} vault access restricted. Execute inside Roblox.</p>
</body>
</html>`;
}

function getKrylovDashboardHTML() {
  return `<!DOCTYPE html>
<html lang="id">
<head>
    <meta charset="UTF-8">
    <title>${BRAND_NAME} — Scriptworks Vault</title>
</head>
<body style="background:#060811;color:#fff;margin:0;padding:20px;font-family:sans-serif;">
    <div id="app" style="max-width:800px;margin:auto;">
        <h1>${BRAND_NAME}</h1>
        <p>Login to manage scripts</p>
        <input type="text" id="user" placeholder="Admin">
        <input type="password" id="pass" placeholder="Pass">
        <button onclick="auth()">Access</button>
    </div>
    <script>
        async function auth() {
            const u = document.getElementById('user').value;
            const p = document.getElementById('pass').value;
            const r = await fetch('/api/list',{method:'POST',body:JSON.stringify({username:u,password:p}),headers:{'Content-Type':'application/json'}});
            const d = await r.json();
            if(d.error) alert(d.error);
            else alert('Authenticated');
        }
    </script>
</body>
</html>`;
}
