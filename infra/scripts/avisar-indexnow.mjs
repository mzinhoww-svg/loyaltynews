#!/usr/bin/env node
// Avisa o IndexNow (Bing, Yandex, Seznam, Naver e outros; o Google não participa) das páginas novas ou mudadas do sitemap.
// A chave NÃO é segredo: o protocolo exige que ela fique num arquivo público do site, e só serve para provar que o aviso é nosso.
// Uso: node infra/scripts/avisar-indexnow.mjs --desde 2026-12-24T00:00:00Z [--site https://...] [--ensaio]
import { pathToFileURL } from 'node:url';

export const CHAVE = 'f20e7c1efffaada2ccee37a068fe7286';
const LIMITE = 10_000; // máximo de endereços por aviso no protocolo

/** Endereços do sitemap com data de mudança depois de `desde`. Sem data, a página não entra: não dá para saber se mudou. */
export function mudadas(xml, desde) {
  return [...xml.matchAll(/<url>([\s\S]*?)<\/url>/g)].flatMap(([, u]) => {
    const loc = /<loc>([^<]+)<\/loc>/.exec(u)?.[1]?.replaceAll('&amp;', '&');
    const em = Date.parse(/<lastmod>([^<]+)<\/lastmod>/.exec(u)?.[1] ?? '');
    return loc && em >= desde.getTime() ? [loc] : [];
  }).slice(0, LIMITE);
}

export async function avisar({ site, desde, ensaio = false, buscar = fetch, log = console.log }) {
  const pedir = (url, init) => buscar(url, { ...init, signal: AbortSignal.timeout(30_000) });
  const arquivo = `${site}/${CHAVE}.txt`;
  const r = await pedir(arquivo);
  if (!r.ok || (await r.text()).trim() !== CHAVE) throw new Error(`a chave não está no ar em ${arquivo} (${r.status})`);
  const mapa = await pedir(`${site}/sitemap.xml`);
  if (!mapa.ok) throw new Error(`sitemap: ${mapa.status}`);
  const urlList = mudadas(await mapa.text(), desde);
  log(`${urlList.length} página(s) mudaram desde ${desde.toISOString()}`);
  if (!urlList.length || ensaio) return urlList.length;
  const e = await pedir('https://api.indexnow.org/indexnow', {
    method: 'POST',
    headers: { 'content-type': 'application/json; charset=utf-8' },
    body: JSON.stringify({ host: new URL(site).host, key: CHAVE, keyLocation: arquivo, urlList }),
  });
  if (!e.ok) throw new Error(`IndexNow respondeu ${e.status}`); // 200 = recebido; 202 = recebido, chave em conferência
  log(`IndexNow: ${e.status}`);
  return urlList.length;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const arg = (n) => { const i = process.argv.indexOf(`--${n}`); return i > 0 ? process.argv[i + 1] : undefined; };
  const desde = new Date(arg('desde') ?? Date.now() - 48 * 3_600_000);
  if (Number.isNaN(desde.getTime())) { console.error('--desde inválido'); process.exit(2); }
  avisar({ site: arg('site') ?? 'https://www.loyaltynews.com.br', desde, ensaio: process.argv.includes('--ensaio') })
    .catch((e) => { console.error(e.message); process.exit(1); });
}
