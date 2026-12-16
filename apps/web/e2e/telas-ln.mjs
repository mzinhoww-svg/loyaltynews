// LN 2027: capturas das telas em 360/768/1440 px, tema claro e escuro, com dados de exemplo (perfil vitrine, PORTAL_SOURCE=mock).
// Uso (de apps/web): node e2e/telas-ln.mjs <pasta-de-saida> / /noticias ...
//   Sem BASE, sobe o build de e2e pelo portal-server.mjs (perfil vitrine) na porta 3120 e o derruba no fim.
//   BASE=http://localhost:3100 usa um servidor já no ar. W, T e FULL=0 ajustam larguras, temas e página inteira.
//   PW_CHROMIUM aponta outro Chromium (ambiente sem o navegador do Playwright instalado).
// Nunca contra produção com sessão logada: só leitura de páginas públicas.
import { spawn } from 'node:child_process';
import { mkdirSync } from 'node:fs';
import { chromium } from '@playwright/test';

const [, , saida, ...caminhos] = process.argv;
if (!saida || caminhos.length === 0) throw new Error('uso: node e2e/telas-ln.mjs <saida> <caminho...>');
mkdirSync(saida, { recursive: true });

let servidor = null;
let base = process.env.BASE;
if (!base) {
  base = 'http://localhost:3120';
  servidor = spawn('node', ['e2e/portal-server.mjs', '3120', 'vitrine'], {
    stdio: 'inherit',
    detached: true, // grupo próprio: no fim derruba o next start que o portal-server cria (senão o script não termina)
    env: { ...process.env, PORTAL_SOURCE: 'mock', APP_ENV: 'staging', NEXT_PUBLIC_SITE_URL: 'https://portal.example.test', NEXT_TELEMETRY_DISABLED: '1' },
  });
  const limite = Date.now() + 20 * 60_000;
  for (;;) {
    if (Date.now() > limite) throw new Error('servidor não subiu');
    if (await fetch(base).then((r) => r.ok, () => false)) break;
    await new Promise((r) => setTimeout(r, 2000));
  }
}

const larguras = (process.env.W ?? '360,768,1440').split(',').map(Number);
const temas = (process.env.T ?? 'light,dark').split(',');
const navegador = await chromium.launch(process.env.PW_CHROMIUM ? { executablePath: process.env.PW_CHROMIUM } : {});
let falhas = 0;
try {
  for (const caminho of caminhos) for (const w of larguras) for (const tema of temas) {
    const ctx = await navegador.newContext({ viewport: { width: w, height: 900 }, colorScheme: tema === 'dark' ? 'dark' : 'light' });
    const pagina = await ctx.newPage();
    await pagina.addInitScript((t) => { try { localStorage.setItem('ln-tema', t); localStorage.setItem('ln-studio-tema', t); } catch { /* sem armazenamento */ } }, tema);
    const r = await pagina.goto(base + caminho, { waitUntil: 'networkidle', timeout: 120_000 }).catch(() => null);
    const nome = `${saida}/${caminho.replace(/[^a-z0-9]+/gi, '_').replace(/^_|_$/g, '') || 'home'}-${w}-${tema}.png`;
    await pagina.screenshot({ path: nome, fullPage: process.env.FULL !== '0' });
    const status = r?.status() ?? 'erro';
    if (status !== 200) falhas++;
    console.log(status, nome);
    await ctx.close();
  }
} finally {
  await navegador.close();
  if (servidor?.pid) { try { process.kill(-servidor.pid, 'SIGTERM'); } catch { servidor.kill('SIGTERM'); } }
}
if (falhas) { console.error(`${falhas} captura(s) sem status 200`); process.exitCode = 1; }
