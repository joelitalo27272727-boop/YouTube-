// ---------- Configuracao compartilhada (Supabase, Discord, YouTube OAuth) ----------
const SB_URL = "https://cdxjtdixdkfefgxvbkeo.supabase.co/functions/v1/api";
const SB_ANON = "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImNkeGp0ZGl4ZGtmZWZneHZia2VvIiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTgxMzc5MzYsImV4cCI6MjExMzcxMzkzNn0.ejbT0GTuvPVPJ5uB5cb84ehP4JesgbQJc85b2zyY7QM";

async function servidor(corpo) {
  const res = await fetch(SB_URL, {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: "Bearer " + SB_ANON },
    body: JSON.stringify(corpo)
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.erro || data.message || res.status);
  return data;
}

function ler(k) {
  try { return JSON.parse(localStorage.getItem(k)); } catch { return null; }
}

function gravar(k, v) {
  try { localStorage.setItem(k, JSON.stringify(v)); } catch {}
}

let device = ler("device");
if (!device) {
  device = crypto.randomUUID();
  gravar("device", device);
}

let inscricoes = ler("inscricoes") || [];
const sb = window.supabase?.createClient("https://cdxjtdixdkfefgxvbkeo.supabase.co", SB_ANON);
let assistidos = ler("assistidos") || {};
const sessao = async () => (await sb?.auth.getSession())?.data.session;
const CHAVES = ["historico", "buscas", "inscricoes"];

async function sincronizar() {
  const s = await sessao();
  const d = await servidor({ a: "load", device, token: s?.access_token });
  const daConta = s && ler("dono") === s.user.id;
  for (const k of CHAVES) {
    if (!d[k]) continue;
    const lista = daConta ? d[k] : [...(ler(k) || []), ...d[k]];
    gravar(k, [...new Map(lista.map((x) => [x.id || x, x])).values()].slice(0, 100));
  }
  assistidos = ler("assistidos") || {};
  for (const [id, p] of Object.entries(d.assistidos || {})) {
    assistidos[id] = Math.max(p, assistidos[id] || 0);
  }
  gravar("assistidos", assistidos);
  if (s) gravar("dono", s.user.id);
  inscricoes = ler("inscricoes") || [];
  repintar();
  return true;
}

const pronto = new Promise((ok) =>
  addEventListener("DOMContentLoaded", () => sincronizar().then(ok, () => ok(false)))
);

async function salvar() {
  if (!(await pronto)) return;
  const corpo = { a: "save", device, assistidos, token: (await sessao())?.access_token };
  for (const k of CHAVES) corpo[k] = ler(k) || [];
  servidor(corpo).catch(() => {});
}
pronto.then((ok) => { if (ok) salvar(); });

function progresso(id) {
  const el = document.createElement("div");
  el.className = "progresso";
  el.dataset.vid = id;
  el.append(document.createElement("i"), document.createElement("small"));
  pintarProgresso(el);
  return el;
}

function pintarProgresso(el) {
  const p = assistidos[el.dataset.vid] || 0;
  el.hidden = !p;
  el.firstChild.style.width = p * 100 + "%";
  el.lastChild.textContent = p >= 1 ? "✓ Você assistiu esse vídeo completo" : "";
}

function repintar() {
  document.querySelectorAll(".progresso").forEach(pintarProgresso);
  document.querySelectorAll(".inscrever").forEach((b) => b.pintar());
}

addEventListener("pageshow", () => {
  assistidos = ler("assistidos") || {};
  inscricoes = ler("inscricoes") || [];
  repintar();
});

// ---------- Conta do YouTube ----------
let ytToken = null, ytCliente = null, ytDepois = null;
servidor({ a: "config" }).then(({ clientId }) => {
  const s = document.createElement("script");
  s.src = "https://accounts.google.com/gsi/client";
  s.onload = () => {
    ytCliente = google.accounts.oauth2.initTokenClient({
      client_id: clientId,
      scope: "https://www.googleapis.com/auth/youtube.force-ssl",
      callback: (r) => {
        if (r.access_token) {
          ytToken = r.access_token;
          if (ytDepois) ytDepois();
        }
      }
    });
  };
  document.head.append(s);
}).catch(() => {});

async function youtube(caminho, opcoes = {}) {
  const res = await fetch("https://www.googleapis.com/youtube/v3/" + caminho, {
    ...opcoes,
    headers: { Authorization: "Bearer " + ytToken, "Content-Type": "application/json" }
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.error?.message || res.status);
  return data;
}

function inscrever(channelId) {
  const fazer = () =>
    youtube("subscriptions?part=snippet", {
      method: "POST",
      body: JSON.stringify({ snippet: { resourceId: { kind: "youtube#channel", channelId } } })
    })
      .then(() => alert("Inscrito no seu YouTube também!"))
      .catch((e) => alert("No YouTube: " + e.message));
  if (ytToken) fazer();
  else if (ytCliente) {
    ytDepois = () => { ytDepois = null; fazer(); };
    ytCliente.requestAccessToken();
  }
}

function botaoInscrever(id, nome) {
  const b = document.createElement("button");
  b.className = "inscrever";
  const pintar = () => {
    const s = inscricoes.some((c) => c.id === id);
    b.textContent = s ? "Inscrito ✓" : "Inscrever-se";
    b.classList.toggle("sim", s);
  };
  b.addEventListener("click", (e) => {
    e.stopPropagation();
    const tinha = inscricoes.some((c) => c.id === id);
    inscricoes = tinha
      ? inscricoes.filter((c) => c.id !== id)
      : [{ id, nome }, ...inscricoes].slice(0, 100);
    gravar("inscricoes", inscricoes);
    salvar();
    pintar();
    if (!tinha) inscrever(id);
  });
  b.pintar = pintar;
  pintar();
  return b;
}
