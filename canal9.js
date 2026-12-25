addEventListener("DOMContentLoaded", async () => {
  const b = document.createElement("button");
  b.className = "discord";
  const s = await sessao();
  b.textContent = s ? "Sair (" + (s.user.user_metadata.full_name || s.user.user_metadata.name || "conta") + ")" : "Entrar com Discord";
  b.addEventListener("click", async () => {
    if (!sb) return alert("O login não carregou. Atualize a página.");
    if (!s) {
      const { error } = await sb.auth.signInWithOAuth({
        provider: "discord",
        options: { redirectTo: location.origin + location.pathname + location.search }
      });
      if (error) alert(error.message);
      return;
    }
    await sb.auth.signOut();
    [...CHAVES, "assistidos", "dono", "device"].forEach((k) => { try { localStorage.removeItem(k); } catch {} });
    location.reload();
  });
  document.querySelector("header").append(b);
});

const idUrl = new URLSearchParams(location.search).get("id") || "";
const canalId = /^UC[\w-]{22}$/.test(idUrl) ? idUrl : null;
const $ = (id) => document.getElementById(id);
const ANO = new Date().getFullYear();
const JOGOS = {
  "Roblox": /roblox|blox fruits|brookhaven/i,
  "Minecraft": /minecraft/i,
  "Free Fire": /free ?fire/i,
  "Fortnite": /fortnite/i,
  "GTA": /\bgta\b/i,
  "Valorant": /valorant/i,
  "Counter-Strike": /counter.?strike|\bcs2\b|cs:? ?go/i,
  "League of Legends": /league of legends|\blol\b/i,
  "Brawl Stars": /brawl stars/i,
  "Clash Royale": /clash royale/i,
  "EA FC / FIFA": /\bfifa\b|\bea ?fc\b|\befootball\b/i,
  "Call of Duty": /call of duty|warzone|\bcod\b/i,
  "Among Us": /among us/i
};
let videos = [], proxima = "", fim = false, aba = "novos", ocupado = false;

async function carregar(paginas) {
  if (ocupado || fim) return;
  ocupado = true;
  try {
    for (let n = 0; n < paginas && !fim; n++) {
      $("msg").textContent = "Carregando vídeos... " + videos.length;
      const p = { part: "snippet", playlistId: "UU" + canalId.slice(2), maxResults: "50" };
      if (proxima) p.pageToken = proxima;
      const d = await servidor({ a: "yt", endpoint: "playlistItems", params: p });
      videos.push(...d.items.map((x) => x.snippet));
      proxima = d.nextPageToken || "";
      fim = !proxima;
    }
    $("msg").textContent = "";
  } catch (e) { $("msg").textContent = "Erro: " + e.message; }
  ocupado = false;
  pintar();
}

function pintar() {
  const jogos = Object.keys(JOGOS).filter((j) => videos.some((v) => JOGOS[j].test(v.title)));
  const abas = [
    ["novos", "🔥 Acabou de sair"],
    ["ano", "📅 Safra " + ANO],
    ["antigos", "🕰️ Cápsula do tempo"],
    ...jogos.map((j) => [j, "🎮 " + j])
  ];
  $("abas").replaceChildren(...abas.map(([k, t]) => {
    const b = document.createElement("button");
    b.textContent = t;
    b.className = k === aba ? "ativa" : "";
    b.onclick = async () => { aba = k; pintar(); if (k === "antigos") await carregar(20); };
    return b;
  }));
  let lista;
  if (aba === "novos") lista = videos;
  else if (aba === "ano") lista = videos.filter((v) => new Date(v.publishedAt).getFullYear() === ANO);
  else if (aba === "antigos") lista = [...videos].sort((a, b) => a.publishedAt.localeCompare(b.publishedAt)).slice(0, 48);
  else lista = videos.filter((v) => JOGOS[aba].test(v.title));
  $("grid").replaceChildren(...lista.map(card));
  if (!lista.length && !ocupado) $("grid").textContent = "Nada por aqui ainda.";
  $("maisBtn").hidden = fim;
}

function card(s) {
  const a = document.createElement("a");
  a.className = "card";
  a.href = "index.html?v=" + encodeURIComponent(s.resourceId.videoId) + "&t=" + encodeURIComponent(s.title);
  const img = document.createElement("img");
  img.src = (s.thumbnails.medium || s.thumbnails.default)?.url || "";
  img.alt = "";
  img.loading = "lazy";
  const h = document.createElement("h3");
  h.textContent = s.title;
  const m = document.createElement("div");
  m.className = "meta";
  m.textContent = new Date(s.publishedAt).toLocaleDateString("pt-BR");
  a.append(img, progresso(s.resourceId.videoId), h, m);
  return a;
}

$("maisBtn").onclick = () => carregar(10);

(async () => {
  if (!canalId) { $("nome").textContent = "Canal não informado"; return; }
  try {
    const d = await servidor({ a: "yt", endpoint: "channels", params: { part: "snippet,statistics,brandingSettings", id: canalId } });
    const c = d.items?.[0];
    if (!c) { $("nome").textContent = "Canal não encontrado"; return; }
    document.title = c.snippet.title + " · AurumPlay";
    $("nome").textContent = c.snippet.title;
    $("avatar").src = (c.snippet.thumbnails.high || c.snippet.thumbnails.default).url;
    const banner = c.brandingSettings?.image?.bannerExternalUrl;
    if (banner) $("banner").style.background = `url("${banner}") center/cover`;
    const n = Number(c.statistics.subscriberCount || 0).toLocaleString("pt-BR", { notation: "compact" });
    $("stats").textContent = n + " inscritos · " + c.statistics.videoCount + " vídeos";
    $("stats").after(botaoInscrever(c.id, c.snippet.title));
    await carregar(4);
  } catch (e) { $("msg").textContent = "Erro: " + e.message; }
})();
