#!/usr/bin/env node
// Relatório de implantação a partir de evidência real (git, HTTP, sistema de arquivos). Sem dependências; Node >= 22.
// Uso: node infra/scripts/deployment-report.mjs [--url https://host]... [--json] [--timeout 8000]
//   URLs também por env DEPLOY_REPORT_URLS (separadas por vírgula). Padrão: produção e staging.
// O que não puder ser obtido sai como "indisponível (<motivo>)"; nenhum número é inventado.
import { execFileSync } from 'node:child_process';
import { readdirSync, statSync } from 'node:fs';
import { join, resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

export const INDISPONIVEL = 'indisponível';
export const URLS_PADRAO = ['https://www.loyaltynews.com.br', 'https://loyaltynews-stg.vertraweb.app'];

/** Texto "indisponível (motivo)". */
export function indisponivel(motivo) {
  return `${INDISPONIVEL} (${motivo})`;
}

/** Lê --url (repetível), --json, --timeout. Função pura. */
export function parseFlags(argv, env = {}) {
  const out = { urls: [], json: false, timeout: 8000 };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === '--json') out.json = true;
    else if (a === '--url' && argv[i + 1]) out.urls.push(argv[++i]);
    else if (a.startsWith('--url=')) out.urls.push(a.slice(6));
    else if (a === '--timeout' && argv[i + 1]) out.timeout = Number(argv[++i]) || out.timeout;
  }
  if (!out.urls.length && env.DEPLOY_REPORT_URLS) out.urls = env.DEPLOY_REPORT_URLS.split(',');
  if (!out.urls.length) out.urls = [...URLS_PADRAO];
  out.urls = out.urls.map((u) => u.trim().replace(/\/+$/, '')).filter(Boolean);
  return out;
}

/** Interpreta `git log --format=%H%x1f%an%x1f%aI%x1f%s`. Função pura. */
export function parseGitLog(texto) {
  return String(texto).split('\n').filter(Boolean).map((l) => {
    const [sha, autor, data, ...resto] = l.split('\x1f');
    return { sha, curto: sha.slice(0, 7), autor, data, assunto: resto.join('\x1f') };
  });
}

/** Extrai buildCommit do corpo JSON de /api/health; null se ausente/inválido. Função pura. */
export function extractBuildCommit(corpo) {
  try {
    const j = JSON.parse(corpo);
    const v = j && typeof j === 'object' ? j.buildCommit : undefined;
    return typeof v === 'string' && v ? v : null;
  } catch {
    return null;
  }
}

/** Conta <loc> de /noticia/ no sitemap. Função pura. */
export function countNoticiaUrls(xml) {
  let n = 0;
  for (const m of String(xml).matchAll(/<loc>\s*([^<]*?)\s*<\/loc>/gi)) if (m[1].includes('/noticia/')) n++;
  return n;
}

const IGNORAR = new Set(['node_modules', '.next', 'dist', 'build', 'coverage', '.git']);
const RE_TESTE = /\.(test|spec)\.[cm]?[jt]sx?$/;

/** Conta arquivos de teste sob um diretório (recursivo). */
export function countTestFiles(dir) {
  let n = 0;
  for (const nome of readdirSync(dir)) {
    if (IGNORAR.has(nome)) continue;
    const p = join(dir, nome);
    const st = statSync(p);
    if (st.isDirectory()) n += countTestFiles(p);
    else if (RE_TESTE.test(nome)) n++;
  }
  return n;
}

/** Inventário de workspaces apps/* e packages/* (diretórios com package.json). */
export function moduleInventory(root) {
  const grupos = {};
  for (const g of ['apps', 'packages']) {
    const itens = [];
    let entradas = [];
    try { entradas = readdirSync(join(root, g)); } catch { /* grupo ausente */ }
    for (const nome of entradas.sort()) {
      const dir = join(root, g, nome);
      try {
        if (!statSync(join(dir, 'package.json')).isFile()) continue;
      } catch { continue; }
      itens.push({ nome: `${g}/${nome}`, testes: countTestFiles(dir) });
    }
    grupos[g] = itens;
  }
  const todos = [...grupos.apps, ...grupos.packages];
  return { apps: grupos.apps.length, packages: grupos.packages.length, total: todos.length, itens: todos };
}

function git(root, args) {
  return execFileSync('git', args, { cwd: root, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] });
}

export function gitCommits(root, ref, n = 10) {
  try {
    return { ref, commits: parseGitLog(git(root, ['log', `-${n}`, '--format=%H%x1f%an%x1f%aI%x1f%s', ref, '--'])) };
  } catch (e) {
    return { ref, erro: indisponivel(String(e.stderr || e.message).trim().split('\n')[0]) };
  }
}

async function get(url, timeout) {
  try {
    const r = await fetch(url, { signal: AbortSignal.timeout(timeout), redirect: 'follow' });
    return { status: r.status, corpo: await r.text() };
  } catch (e) {
    return { erro: String(e.cause?.message || e.message) };
  }
}

export async function probeUrl(base, timeout) {
  const [h, r, s] = await Promise.all([get(`${base}/api/health`, timeout), get(`${base}/api/ready`, timeout), get(`${base}/sitemap.xml`, timeout)]);
  const st = (x) => (x.erro ? { status: null, motivo: x.erro } : { status: x.status });
  const out = { url: base, health: st(h), ready: st(r) };
  if (h.erro) out.buildCommit = indisponivel(h.erro);
  else out.buildCommit = extractBuildCommit(h.corpo) ?? indisponivel(`HTTP ${h.status} sem campo buildCommit`);
  if (s.erro) out.artigos = indisponivel(s.erro);
  else if (s.status !== 200) out.artigos = indisponivel(`sitemap.xml respondeu HTTP ${s.status}`);
  else out.artigos = countNoticiaUrls(s.corpo);
  return out;
}

const cel = (s) => (s.status != null ? String(s.status) : indisponivel(s.motivo));

export function formatMarkdown(rel) {
  const L = ['# Relatório de implantação', '', `Gerado em ${rel.geradoEm}`, ''];
  L.push('## Commits recentes');
  for (const g of rel.git) {
    L.push('', `### ${g.ref}`, '');
    if (g.erro) L.push(g.erro);
    else for (const c of g.commits) L.push(`- \`${c.curto}\` ${c.data.slice(0, 10)} ${c.assunto} (${c.autor})`);
  }
  L.push('', '## Saúde HTTP', '', '| URL | /api/health | /api/ready | buildCommit | artigos (/noticia/ no sitemap) |', '|---|---|---|---|---|');
  for (const p of rel.http) L.push(`| ${p.url} | ${cel(p.health)} | ${cel(p.ready)} | ${p.buildCommit} | ${p.artigos} |`);
  L.push('', '## Inventário de módulos', '', `Workspaces: ${rel.modulos.total} (apps: ${rel.modulos.apps}, packages: ${rel.modulos.packages})`, '', '| Workspace | Arquivos de teste |', '|---|---|');
  for (const m of rel.modulos.itens) L.push(`| ${m.nome} | ${m.testes} |`);
  return L.join('\n') + '\n';
}

export async function buildReport({ root, urls, timeout }) {
  const atual = gitCommits(root, 'HEAD');
  try { atual.ref = `HEAD (${git(root, ['rev-parse', '--abbrev-ref', 'HEAD']).trim()})`; } catch { /* mantém ref */ }
  return {
    geradoEm: new Date().toISOString(),
    git: [gitCommits(root, 'origin/main'), atual],
    http: await Promise.all(urls.map((u) => probeUrl(u, timeout))),
    modulos: moduleInventory(root),
  };
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const root = resolve(dirname(fileURLToPath(import.meta.url)), '..', '..');
  const f = parseFlags(process.argv.slice(2), process.env);
  const rel = await buildReport({ root, urls: f.urls, timeout: f.timeout });
  process.stdout.write(f.json ? JSON.stringify(rel, null, 2) + '\n' : formatMarkdown(rel));
}
