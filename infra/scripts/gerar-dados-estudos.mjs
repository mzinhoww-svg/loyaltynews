#!/usr/bin/env node
// Tabelas dos estudos do portal (/estudos): lê o histórico de campanhas do repositório e grava só os números agregados que as páginas
// mostram. Sem rede e sem credencial. Uso: node infra/scripts/gerar-dados-estudos.mjs
import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const raiz = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const base = JSON.parse(readFileSync(join(raiz, 'packages/intelligence/data/campanhas-historico.v1.json'), 'utf8'));
const L = base.campanhas;
const ANOS = ['2022', '2023', '2024', '2025', '2026'];
const MESES = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez'];
const NOME = { smiles: 'Smiles', azul: 'Azul Fidelidade', latampass: 'LATAM Pass', all: 'ALL Accor', livelo: 'Livelo', esfera: 'Esfera', itau: 'Itaú', caixa: 'Caixa', bb: 'Banco do Brasil', c6: 'C6 Bank', inter: 'Inter', nubank: 'Nubank', sicredi: 'Sicredi', sicoob: 'Sicoob', premmia: 'Premmia', brb: 'BRB', banrisul: 'Banrisul', connectmiles: 'ConnectMiles', meliuz: 'Méliuz', alloyal: 'Alloyal', banestes: 'Banestes', genial: 'Genial', bnb: 'Banco do Nordeste', tap: 'TAP Miles&Go' };

const r1 = (v) => Math.round(v * 10) / 10;
const media = (v) => (v.length ? r1(v.reduce((a, b) => a + b, 0) / v.length) : null);
const mediana = (v) => { if (!v.length) return null; const s = [...v].sort((a, b) => a - b); const m = s.length >> 1; return s.length % 2 ? s[m] : r1((s[m - 1] + s[m]) / 2); };
const ano = (c) => c.i.slice(0, 4);
const mes = (c) => Number(c.i.slice(5, 7));
const dias = (a, b) => Math.round((Date.parse(b) - Date.parse(a)) / 86_400_000);
const vals = (f) => B.filter(f).map((c) => c.p);
const quem = (c) => c.d ?? c.o;

const T = L.filter((c) => c.t === 'transfer_bonus' && c.o !== c.d);
const B = T.filter((c) => c.p);
const P = L.filter((c) => c.t === 'points_purchase' && c.p);
const TRES = ['azul', 'smiles', 'latampass'];

const tabelas = {};
const por = (id, t) => { tabelas[id] = t; };
const painelAno = (pares) => pares.flatMap(([nome, f]) => ANOS.map((a) => [nome, a, media(vals((c) => f(c) && ano(c) === a))]).filter((l) => l[2] !== null));
const resumoAno = (f) => ANOS.map((a) => { const v = vals((c) => f(c) && ano(c) === a); return [a, v.length, media(v), mediana(v), v.length ? Math.max(...v) : null]; });

// 1. índice
por('bonus-por-destino', { forma: 'paineis', titulo: 'Bônus máximo médio das campanhas, por programa de destino', unidade: '%', colunas: ['Destino', 'Ano', 'Bônus médio'], linhas: painelAno(TRES.map((d) => [NOME[d], (c) => c.d === d])) });
por('campanhas-por-destino', { forma: 'tabela', titulo: 'Campanhas, média, mediana e maior bônus por ano', unidade: '%', colunas: ['Destino', 'Ano', 'Campanhas', 'Média', 'Mediana', 'Maior'], linhas: TRES.flatMap((d) => resumoAno((c) => c.d === d).map((l) => [NOME[d], ...l])) });
por('mes-a-mes-2026', { forma: 'tabela', titulo: 'Bônus médio por mês em 2026', unidade: '%', colunas: ['Mês', 'Azul Fidelidade', 'Smiles', 'LATAM Pass'], linhas: MESES.map((m, i) => [m, ...TRES.map((d) => media(vals((c) => c.d === d && ano(c) === '2026' && mes(c) === i + 1)))]) });
por('origens-por-destino', { forma: 'tabela', titulo: 'Quantos programas e bancos diferentes tiveram campanha própria', colunas: ['Ano', 'Azul Fidelidade', 'Smiles', 'LATAM Pass'], linhas: ANOS.map((a) => [a, ...TRES.map((d) => new Set(B.filter((c) => c.d === d && ano(c) === a && c.o).map((c) => c.o)).size)]) });

// 2 e 3. raio-x por origem
for (const o of ['livelo', 'esfera']) {
  por(`${o}-por-destino`, { forma: 'paineis', titulo: `Bônus médio da ${NOME[o]} por destino`, unidade: '%', colunas: ['Destino', 'Ano', 'Bônus médio'], linhas: painelAno(TRES.map((d) => [NOME[d], (c) => c.o === o && c.d === d])) });
  por(`${o}-tabela`, { forma: 'tabela', titulo: `Campanhas próprias da ${NOME[o]}`, unidade: '%', colunas: ['Destino', 'Ano', 'Campanhas', 'Média', 'Mediana', 'Maior'], linhas: [...TRES, 'all'].flatMap((d) => resumoAno((c) => c.o === o && c.d === d).filter((l) => l[1]).map((l) => [NOME[d], ...l])) });
}

// 4. compra de pontos com desconto
const COMPRA = ['livelo', 'esfera', 'latampass'];
const compra = (d, a) => P.filter((c) => c.pk === 'desconto' && quem(c) === d && (!a || ano(c) === a));
por('compra-desconto', { forma: 'paineis', titulo: 'Desconto máximo médio na compra de pontos', unidade: '%', colunas: ['Programa', 'Ano', 'Desconto médio'], linhas: COMPRA.flatMap((d) => ANOS.map((a) => [NOME[d], a, media(compra(d, a).map((c) => c.p))])) });
por('compra-tabela', { forma: 'tabela', titulo: 'Campanhas de compra de pontos com desconto', unidade: '%', colunas: ['Programa', 'Ano', 'Campanhas', 'Desconto médio', 'Maior'], linhas: COMPRA.flatMap((d) => ANOS.map((a) => { const v = compra(d, a).map((c) => c.p); return [NOME[d], a, v.length, media(v), v.length ? Math.max(...v) : null]; })) });
por('compra-bonus', { forma: 'tabela', titulo: 'Programas que dão bônus na compra, em vez de desconto', unidade: '%', colunas: ['Programa', 'Ano', 'Campanhas', 'Bônus médio', 'Maior'], linhas: ['smiles', 'azul'].flatMap((d) => ANOS.map((a) => { const v = P.filter((c) => c.pk === 'bonus' && quem(c) === d && ano(c) === a).map((c) => c.p); return [NOME[d], a, v.length, media(v), Math.max(...v)]; })) });
por('compra-livelo-mes', { forma: 'barras', titulo: 'Livelo: desconto médio por mês, de 2024 a 2026', unidade: '%', colunas: ['Mês', 'Desconto médio', 'Campanhas'], linhas: MESES.map((m, i) => { const v = compra('livelo').filter((c) => ano(c) >= '2024' && mes(c) === i + 1).map((c) => c.p); return [m, media(v), v.length]; }) });

// 5. Black Friday
const naJanela = (c, a) => c.i >= `${a}-11-18` && c.i <= `${a}-11-30`;
por('black-friday-tipos', { forma: 'tabela', titulo: 'Campanhas abertas entre 18 e 30 de novembro, por tipo', colunas: ['Ano', 'Total', 'Acúmulo em lojas', 'Transferência', 'Compra de pontos', 'Clubes', 'Resgate com desconto'], linhas: ANOS.map((a) => { const j = L.filter((c) => naJanela(c, a)); const n = (t) => j.filter((c) => c.t === t).length; return [a, j.length, n('accrual'), n('transfer_bonus'), n('points_purchase'), n('club'), n('award_sale')]; }) });
por('black-friday-bonus', { forma: 'tabela', titulo: 'Bônus médio de transferência na janela da Black Friday e no ano inteiro', unidade: '%', colunas: ['Destino', 'Ano', 'Na Black Friday', 'No ano', 'Campanhas na janela'], linhas: TRES.flatMap((d) => ANOS.map((a) => { const v = vals((c) => c.d === d && naJanela(c, a)); return [NOME[d], a, media(v), media(vals((c) => c.d === d && ano(c) === a)), v.length]; })) });
por('black-friday-compra', { forma: 'tabela', titulo: 'Maior desconto na compra de pontos dentro da janela', unidade: '%', colunas: ['Ano', 'Livelo', 'Esfera', 'LATAM Pass'], linhas: ANOS.map((a) => [a, ...COMPRA.map((d) => { const v = compra(d).filter((c) => naJanela(c, a)).map((c) => c.p); return v.length ? Math.max(...v) : null; })]) });

// 6. aniversário da Caixa: bônus acima de 150% vindo da Caixa em janeiro
const caixa = B.filter((c) => c.o === 'caixa' && mes(c) === 1 && c.p > 150);
por('caixa-janeiro', { forma: 'tabela', titulo: 'Campanhas de janeiro da Caixa com bônus acima de 150%', unidade: '%', colunas: ['Ano', 'Destino', 'Bônus', 'Início'], linhas: caixa.map((c) => [ano(c), NOME[c.d] ?? c.d, c.p, c.i.split('-').reverse().join('/')]) });
por('caixa-resto', { forma: 'tabela', titulo: 'Caixa no resto do ano: média sem a campanha de janeiro', unidade: '%', colunas: ['Destino', 'Ano', 'Campanhas', 'Média', 'Maior'], linhas: TRES.flatMap((d) => ANOS.map((a) => { const v = vals((c) => c.o === 'caixa' && c.d === d && ano(c) === a && !caixa.includes(c)); return [NOME[d], a, v.length, media(v), v.length ? Math.max(...v) : null]; }).filter((l) => l[2])) });

// 7. duração e dia de início
const duracoes = T.filter((c) => c.f && c.f >= c.i).map((c) => dias(c.i, c.f) + 1);
const faixa = (a, b) => duracoes.filter((d) => d >= a && d <= b).length;
const pctDe = (n, t) => r1((100 * n) / t);
por('duracao', { forma: 'barras', titulo: 'Quanto dura uma campanha de transferência', unidade: '%', colunas: ['Duração', 'Parte das campanhas', 'Campanhas'], linhas: [['1 dia', 1, 1], ['2 a 3 dias', 2, 3], ['4 a 7 dias', 4, 7], ['8 a 15 dias', 8, 15], ['16 dias ou mais', 16, 9999]].map(([r, a, b]) => [r, pctDe(faixa(a, b), duracoes.length), faixa(a, b)]) });
const SEMANA = ['domingo', 'segunda', 'terça', 'quarta', 'quinta', 'sexta', 'sábado'];
const porDia = SEMANA.map((_, i) => T.filter((c) => new Date(`${c.i}T12:00:00Z`).getUTCDay() === i).length);
por('dia-de-inicio', { forma: 'barras', titulo: 'Em que dia da semana as campanhas começam', unidade: '%', colunas: ['Dia', 'Parte das campanhas', 'Campanhas'], linhas: [1, 2, 3, 4, 5, 6, 0].map((i) => [SEMANA[i], pctDe(porDia[i], T.length), porDia[i]]) });
por('mes-de-inicio', { forma: 'barras', titulo: 'Campanhas de transferência por mês, de 2022 a 2026', colunas: ['Mês', 'Campanhas'], linhas: MESES.map((m, i) => [m, T.filter((c) => mes(c) === i + 1).length]) });

// 8. concorrência: dias com campanha aberta e resposta em até 3 dias comparada com qualquer dia
const FIM = B.map((c) => c.i).sort().at(-1);
const somar = (d, n) => new Date(Date.parse(d) + n * 86_400_000).toISOString().slice(0, 10);
const abertos = (d, a) => { const s = new Set(); for (const c of T.filter((x) => x.d === d && x.f && x.f >= x.i)) for (let x = c.i; x <= c.f; x = somar(x, 1)) if (x.startsWith(a) && x <= FIM) s.add(x); return s; };
const diasDoAno = (a) => { const o = []; for (let x = `${a}-01-01`; x.startsWith(a) && x <= FIM; x = somar(x, 1)) o.push(x); return o; };
por('dias-com-campanha', { forma: 'tabela', titulo: 'Parte dos dias do ano com alguma campanha de transferência no ar', unidade: '%', colunas: ['Ano', 'Azul Fidelidade', 'Smiles', 'LATAM Pass'], linhas: ['2024', '2025', '2026'].map((a) => [a, ...TRES.map((d) => Math.round((100 * abertos(d, a).size) / diasDoAno(a).length))]) });
const inicios = (d) => new Set(T.filter((c) => c.d === d).map((c) => c.i));
const responde = (dia, alvo) => [0, 1, 2, 3].some((n) => alvo.has(somar(dia, n)));
por('resposta-rival', { forma: 'tabela', titulo: 'Em 2026: chance de o rival abrir campanha em até 3 dias', unidade: '%', colunas: ['Quem abriu', 'Quem respondeu', 'Depois de uma campanha', 'Num dia qualquer'], linhas: TRES.flatMap((a) => TRES.filter((b) => b !== a).map((b) => { const ds = [...inicios(a)].filter((x) => x.startsWith('2026')); const alvo = inicios(b); const todos = diasDoAno('2026'); return [NOME[a], NOME[b], Math.round((100 * ds.filter((x) => responde(x, alvo)).length) / ds.length), Math.round((100 * todos.filter((x) => responde(x, alvo)).length) / todos.length)]; })) });

// 9. clubes
const CLUBES = ['livelo', 'smiles', 'azul', 'esfera', 'latampass'];
const K = L.filter((c) => c.t === 'club');
por('clubes-por-ano', { forma: 'tabela', titulo: 'Ofertas de adesão aos clubes, por ano', colunas: ['Clube', ...ANOS, 'Total'], linhas: CLUBES.map((d) => { const n = ANOS.map((a) => K.filter((c) => quem(c) === d && ano(c) === a).length); return [`${NOME[d]}`, ...n, n.reduce((x, y) => x + y, 0)]; }) });
por('clubes-por-mes', { forma: 'barras', titulo: 'Ofertas dos cinco clubes por mês, de 2022 a 2026', colunas: ['Mês', 'Ofertas'], linhas: MESES.map((m, i) => [m, K.filter((c) => CLUBES.includes(quem(c)) && mes(c) === i + 1).length]) });

// 10. origem que mais paga em 2026
for (const [d, min] of [['azul', 5], ['smiles', 4], ['latampass', 4]]) {
  const os = [...new Set(B.filter((c) => c.d === d && ano(c) === '2026' && c.o).map((c) => c.o))];
  por(`origens-${d}-2026`, { forma: 'barras', titulo: `${NOME[d]}: bônus médio por origem em 2026`, unidade: '%', colunas: ['Origem', 'Bônus médio', 'Campanhas'], nota: `Só origens com ${min} campanhas ou mais no ano.`, linhas: os.map((o) => { const v = vals((c) => c.d === d && c.o === o && ano(c) === '2026'); return [NOME[o] ?? o, media(v), v.length]; }).filter((l) => l[2] >= min).sort((a, b) => b[1] - a[1] || b[2] - a[2]) });
}

// extras
const A = L.filter((c) => c.t === 'accrual');
por('acumulo-por-ano', { forma: 'tabela', titulo: 'Ofertas de acúmulo em lojas e parceiros, por ano', colunas: ['Programa', ...ANOS], linhas: ['livelo', 'smiles', 'esfera', 'azul', 'latampass'].map((d) => [NOME[d], ...ANOS.map((a) => A.filter((c) => c.d === d && ano(c) === a).length)]) });
const W = L.filter((c) => c.t === 'award_sale');
por('resgate-desconto', { forma: 'tabela', titulo: 'Campanhas de resgate com desconto em pontos', unidade: '%', colunas: ['Programa', 'Ano', 'Campanhas', 'Desconto médio'], linhas: ['azul', 'livelo', 'smiles'].flatMap((d) => ANOS.map((a) => { const x = W.filter((c) => quem(c) === d && ano(c) === a); return [NOME[d], a, x.length, media(x.filter((c) => c.pk === 'desconto' && c.p).map((c) => c.p))]; })) });

// 11. raio-x da Smiles como destino
const S = B.filter((c) => c.d === 'smiles');
const parte = (v, f) => pctDe(v.filter(f).length, v.length);
por('smiles-por-ano', { forma: 'tabela', titulo: 'Bônus de transferência para a Smiles, por ano', unidade: '%', colunas: ['Ano', 'Campanhas', 'Média', 'Mediana', 'Maior', 'Parte com 90% ou mais', 'Parte com 100% ou mais'], linhas: ANOS.map((a) => { const v = S.filter((c) => ano(c) === a).map((c) => c.p); return [a, v.length, media(v), mediana(v), Math.max(...v), parte(v, (p) => p >= 90), parte(v, (p) => p >= 100)]; }) });
const FAIXAS = [['Menos de 70%', 0, 69], ['70% a 79%', 70, 79], ['80% a 89%', 80, 89], ['90% a 99%', 90, 99], ['100% ou mais', 100, 999]];
por('smiles-faixas', { forma: 'barras', titulo: 'Smiles: quanto pagaram as campanhas de 2025 e 2026', unidade: '%', colunas: ['Bônus máximo', 'Parte das campanhas', 'Campanhas'], linhas: FAIXAS.map(([r, a, b]) => { const v = S.filter((c) => ano(c) >= '2025').map((c) => c.p); const n = v.filter((p) => p >= a && p <= b).length; return [r, pctDe(n, v.length), n]; }) });
por('smiles-origens', { forma: 'tabela', titulo: 'De onde vieram as campanhas para a Smiles em 2025 e 2026', unidade: '%', colunas: ['Origem', 'Campanhas', 'Média', 'Mediana', 'Maior'], nota: 'Só origens com 5 campanhas ou mais nos dois anos. A Caixa aparece sem a campanha de 12 de janeiro.', linhas: [...new Set(S.map((c) => c.o))].map((o) => { const v = S.filter((c) => c.o === o && ano(c) >= '2025' && !caixa.includes(c)).map((c) => c.p); return [o ? NOME[o] ?? { kmv: 'KM de Vantagens', brb: 'BRB' }[o] ?? o : 'Todos os parceiros', v.length, media(v), mediana(v), v.length ? Math.max(...v) : null]; }).filter((l) => l[1] >= 5).sort((a, b) => b[2] - a[2]) });

// 12. o mês do bônus: cada mês contra a média do próprio ano, sem a campanha de janeiro da Caixa
const semCaixa = (d, a, m) => vals((c) => c.d === d && ano(c) === a && (!m || mes(c) === m) && !caixa.includes(c));
const desvios = (d, m) => ANOS.flatMap((a) => { const v = semCaixa(d, a, m); return v.length ? [media(v) - media(semCaixa(d, a))] : []; });
por('mes-desvio', { forma: 'tabela', titulo: 'Diferença entre o bônus do mês e a média do ano, de 2022 a 2026', unidade: ' p.p.', colunas: ['Mês', ...TRES.map((d) => NOME[d])], nota: 'Média dos cinco anos, em pontos percentuais. Sem a campanha de 12 de janeiro da Caixa.', linhas: MESES.map((m, i) => [m, ...TRES.map((d) => media(desvios(d, i + 1)))]) });
por('mes-constancia', { forma: 'tabela', titulo: 'Em quantos dos cinco anos o mês ficou acima da média', colunas: ['Mês', ...TRES.map((d) => NOME[d])], linhas: MESES.map((m, i) => [m, ...TRES.map((d) => { const x = desvios(d, i + 1); return `${x.filter((y) => y > 0).length} de ${x.length}`; })]) });
por('novembro-ano-a-ano', { forma: 'tabela', titulo: 'Bônus médio em novembro e no ano inteiro', unidade: '%', colunas: ['Destino', 'Ano', 'Novembro', 'No ano', 'Campanhas'], nota: 'Sem a campanha de 12 de janeiro da Caixa. Campanhas: as de novembro.', linhas: TRES.flatMap((d) => ANOS.map((a) => [NOME[d], a, media(semCaixa(d, a, 11)), media(semCaixa(d, a)), semCaixa(d, a, 11).length])) });

// 13. quarto trimestre de cada ano, de 1º de outubro a 16 de dezembro, para o ano corrente não ser comparado com um trimestre inteiro
const noTrimestre = (c, a) => c.i >= `${a}-10-01` && c.i <= `${a}-12-16`;
por('radar-campanhas-trimestre', { forma: 'tabela', titulo: 'Campanhas públicas iniciadas de 1º de outubro a 16 de dezembro', colunas: ['Tipo', ...ANOS], linhas: [['Transferência com bônus', 'transfer_bonus'], ['Compra de pontos', 'points_purchase'], ['Clubes', 'club'], ['Acúmulo em lojas', 'accrual'], ['Resgate com desconto', 'award_sale']].map(([r, t]) => [r, ...ANOS.map((a) => L.filter((c) => c.t === t && noTrimestre(c, a)).length)]) });

const saida = { geradoDe: base.versao ?? 1, de: '2022-01-01', ate: FIM, campanhas: L.length, transferencias: T.length, comPercentual: B.length, tabelas };
writeFileSync(join(raiz, 'apps/web/conteudo/dados-estudos.json'), `${JSON.stringify(saida, null, 1).replace(/\[\s+([^[\]{}]*?)\s+\]/g, (_, x) => `[${x.replace(/\s*\n\s*/g, ' ')}]`)}\n`);
console.log(`${Object.keys(tabelas).length} tabelas, ${T.length} campanhas de transferência até ${FIM}`);
