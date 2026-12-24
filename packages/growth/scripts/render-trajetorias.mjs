// Card da série "Trajetória" do LinkedIn (1080×1350): foto real com crédito em cima, chamada com números embaixo, logo à direita.
// Uso: node packages/growth/scripts/render-trajetorias.mjs <cards.json> <pasta das fotos> <pasta de saída>
// cards.json: [{ id, foto, posicao, credito, empresa, chamada }]. Sem crédito, o card não sai. Precisa do Playwright com Chromium.
import { mkdirSync, readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { join } from 'node:path';

const { chromium } = createRequire(import.meta.url)('playwright');
const [cardsPath, fotos, saida] = process.argv.slice(2);
if (!cardsPath || !fotos || !saida) throw new Error('uso: render-trajetorias.mjs <cards.json> <fotos> <saida>');

const asset = (p) => new URL(`../assets/${p}`, import.meta.url);
const b64 = (p) => readFileSync(p).toString('base64');
const esc = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const fonte = (w) => `@font-face{font-family:Inter;font-weight:${w};src:url(data:font/woff;base64,${b64(asset(`fonts/Inter-latin-${w}.woff`))})}`;
// "R$ 6,5 bi" e "US$ 41 bi" nunca quebram de linha no meio.
const unir = (s) => s.replace(/([$€£]) /g, (_, m) => `${m}\u00a0`).replace(/ (bi|mi|bilhões|milhões|bilhão|mil)(?![a-zõ])/g, (_, u) => `\u00a0${u}`);
const logo = readFileSync(asset('logo_primary.svg'), 'utf8');
const css = `${fonte(600)}${fonte(700)}*{margin:0;box-sizing:border-box}
body{width:1080px;height:1350px;background:#fff;font-family:Inter;position:relative;overflow:hidden}
.foto{height:810px;background-size:cover}
.credito{position:absolute;right:32px;top:32px;background:rgba(16,28,28,.86);color:#fff;font-size:20px;font-weight:600;padding:10px 16px;border-radius:4px}
.texto{position:absolute;left:64px;right:64px;top:858px}
.rotulo{color:#1f6f63;font-size:25px;font-weight:700;letter-spacing:.09em;margin-bottom:22px}
h1{color:#10201f;font-weight:700;letter-spacing:-.022em;line-height:1.13;text-wrap:balance}
.site{position:absolute;left:64px;bottom:62px;font-size:23px;font-weight:600;color:#456560}
.logo{position:absolute;right:64px;bottom:52px;width:236px}.logo svg{width:100%;height:auto;display:block}`;

mkdirSync(saida, { recursive: true });
const browser = await chromium.launch();
try {
  const page = await browser.newPage({ viewport: { width: 1080, height: 1350 } });
  for (const c of JSON.parse(readFileSync(cardsPath, 'utf8'))) {
    if (!c.credito) throw new Error(`${c.id}: foto sem crédito`);
    await page.setContent(`<style>${css}</style><div class="foto" style="background-image:url(data:image;base64,${b64(join(fotos, c.foto))});background-position:${esc(c.posicao)}"></div>
<div class="credito">Foto: ${esc(c.credito)}</div><div class="texto"><div class="rotulo">TRAJETÓRIA · ${esc(c.empresa)}</div><h1>${esc(unir(c.chamada))}</h1></div>
<div class="site">loyaltynews.com.br</div><div class="logo">${logo}</div>`);
    // Maior corpo que cabe acima da assinatura; a chamada nunca é cortada.
    const corpo = await page.evaluate(async () => {
      await document.fonts.ready;
      const h = document.querySelector('h1');
      for (let s = 68; s >= 40; s -= 2) {
        h.style.fontSize = `${s}px`;
        if (h.getBoundingClientRect().bottom <= 1222) return s;
      }
      return null;
    });
    if (!corpo) throw new Error(`${c.id}: chamada longa demais`);
    await page.screenshot({ path: join(saida, `${c.id}.jpg`), type: 'jpeg', quality: 93 });
    console.log(c.id, corpo);
  }
} finally {
  await browser.close();
}
