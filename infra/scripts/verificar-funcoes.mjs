#!/usr/bin/env node
// Verificação POR FUNÇÃO da produção (só leitura, sem credencial, nenhum POST): cada linha é algo que o leitor ou a redação usa.
// Existe porque de 08 a 21/12/2026 várias entregas foram dadas como prontas e estavam quebradas no ar sem ninguém ver (auditoria de 21/12).
// Roda depois de cada deploy e no monitor de produção. Uma função que falha é lida de novo após `--espera` ms antes de contar.
// Uso: node infra/scripts/verificar-funcoes.mjs [--url https://www.loyaltynews.com.br] [--espera 15000] [--expect-commit <sha40>] [--http-www]
// Saída: JSON { ok, em, falhas: [{ funcao, problema }], funcoes }. Código 0 = tudo ok; 1 = alguma falha; 2 = uso errado.
import { pathToFileURL } from 'node:url';
import { parseArgs } from './lib/util.mjs';

const DIA = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Sao_Paulo', year: 'numeric', month: '2-digit', day: '2-digit' });
/** A oferta vale o dia inteiro do último dia (fuso de São Paulo): vencida só quando o dia do fim já passou. */
export const vencida = (fim, agora) => typeof fim === 'string' && Number.isFinite(Date.parse(fim)) && DIA.format(new Date(fim)) < DIA.format(agora);

/** Páginas do menu e do rodapé: têm de abrir. */
export const PAGINAS = ['/', '/noticias', '/indicadores', '/campanhas', '/campanhas/pro', '/programas', '/programas/comparar', '/agenda', '/executivos', '/midia-kit', '/pro', '/the-loyal', '/the-loyal/exemplo', '/conta/entrar', '/privacidade', '/termos', '/studio/entrar', '/feed.xml', '/sitemap.xml', '/robots.txt'];
/** Sem matéria nova há mais que isto = problema (fim de semana e feriado ficam dentro da folga). */
export const MATERIA_VELHA_MS = 36 * 3_600_000;

/** Cada função devolve null (ok) ou o problema em poucas palavras, sem horário (o texto é a identidade do alerta). */
export function funcoes({ ler, agora, commit }) {
  const estado = async (rota, bons) => {
    const r = await ler(rota);
    if (r.status === 200 && bons.includes(r.j?.estado)) return null;
    return `HTTP ${r.status} estado=${r.j?.estado ?? '?'}${r.j?.motivos?.length ? ` motivos=${r.j.motivos.join(',')}` : ''}`;
  };
  return {
    'site no ar': async () => {
      const r = await ler('/api/health');
      if (r.status !== 200 || r.j?.status !== 'ok') return `HTTP ${r.status}`;
      if (commit && r.j.version !== commit) return `versão ${String(r.j.version).slice(0, 8)} no ar, esperada ${commit.slice(0, 8)}`;
      return null;
    },
    'páginas abrem': async () => {
      const ruins = [];
      for (const p of PAGINAS) { const r = await ler(p); if (r.status !== 200) ruins.push(`${p}=${r.status}`); }
      return ruins.length ? ruins.join(' ') : null;
    },
    'fábrica de notícias': () => estado('/api/status/fabrica', ['ok', 'pausada']),
    'coleta das fontes': () => estado('/api/status/coleta', ['ok']),
    'motor de fundo (worker)': () => estado('/api/status/workers', ['ok']),
    'entrada na Conta (WhatsApp)': () => estado('/api/status/conta', ['ok']),
    'posts no LinkedIn': () => estado('/api/status/linkedin', ['ok']),
    'matéria nova': async () => {
      const r = await ler('/api/publico/materias');
      if (r.status !== 200 || !Array.isArray(r.j?.data)) return `HTTP ${r.status}`;
      const datas = r.j.data.map((m) => Date.parse(m.publicadoEm ?? m.publicado_em)).filter(Number.isFinite);
      if (!datas.length) return 'nenhuma matéria na lista';
      return agora().getTime() - Math.max(...datas) > MATERIA_VELHA_MS ? 'sem matéria nova há mais de 36 h' : null;
    },
    'ofertas sem vencida (Market Data)': async () => {
      const r = await ler('/api/publico/campanhas');
      if (r.status !== 200 || !Array.isArray(r.j?.data?.pares)) return `HTTP ${r.status}`;
      const ruins = r.j.data.pares.filter((p) => p.vigente && vencida(p.vigenteAte, agora())).map((p) => p.slug);
      return ruins.length ? `vencida exibida como vigente: ${ruins.slice(0, 5).join(', ')}` : null;
    },
    'ofertas sem vencida (Campanhas)': async () => {
      const r = await ler('/api/publico/promocoes');
      if (r.status !== 200 || !Array.isArray(r.j?.data?.campanhas)) return `HTTP ${r.status}`;
      const ruins = r.j.data.campanhas.filter((c) => c.status !== 'encerrada' && vencida(c.fim, agora())).map((c) => c.slug);
      return ruins.length ? `vencida fora de "encerrada": ${ruins.slice(0, 5).join(', ')}` : null;
    },
  };
}

export async function verificar({ url, commit, httpWww = false, espera = 15_000, timeout = 25_000, fetchImpl = fetch, agora = () => new Date(), dormir = (ms) => new Promise((r) => setTimeout(r, ms)) }) {
  const base = url.replace(/\/+$/, '');
  const ler = async (rota) => {
    const r = await fetchImpl(base + rota, { redirect: 'manual', signal: AbortSignal.timeout(timeout), headers: { 'user-agent': 'ln-verificar-funcoes/1' } });
    const texto = await r.text();
    let j = null;
    try { j = JSON.parse(texto); } catch { /* página, ou o erro da borda no lugar do corpo */ }
    return { status: r.status, j };
  };
  const todas = funcoes({ ler, agora, commit });
  if (httpWww) todas['endereço sem s com www'] = async () => {
    const alvo = base.replace(/^https:\/\/(www\.)?/, 'http://www.');
    const r = await fetchImpl(`${alvo}/`, { redirect: 'manual', signal: AbortSignal.timeout(timeout) });
    return r.status >= 200 && r.status < 400 ? null : `HTTP ${r.status}`;
  };
  const rodar = async (nome) => { try { return await todas[nome](); } catch (e) { return `sem resposta (${e?.name ?? 'erro'})`; } };
  let falhas = [];
  for (const nome of Object.keys(todas)) { const problema = await rodar(nome); if (problema) falhas.push({ funcao: nome, problema }); }
  if (falhas.length && espera >= 0) {
    await dormir(espera);
    const de_novo = [];
    for (const f of falhas) { const problema = await rodar(f.funcao); if (problema) de_novo.push({ funcao: f.funcao, problema }); }
    falhas = de_novo;
  }
  return { ok: falhas.length === 0, em: agora().toISOString(), falhas, funcoes: Object.keys(todas) };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const args = parseArgs(process.argv.slice(2));
  const url = String(args.url ?? 'https://www.loyaltynews.com.br');
  const commit = args['expect-commit'] && args['expect-commit'] !== true ? String(args['expect-commit']) : undefined;
  if (!/^https:\/\/|^http:\/\/127\.0\.0\.1[:/]/.test(url) || (commit && !/^[0-9a-f]{40}$/.test(commit))) { console.error('use --url https://host e, se quiser, --expect-commit <sha40>'); process.exit(2); }
  const r = await verificar({ url, commit, httpWww: Boolean(args['http-www']), espera: Number(args.espera ?? 15_000) });
  console.log(JSON.stringify(r, null, 2));
  process.exit(r.ok ? 0 : 1);
}
