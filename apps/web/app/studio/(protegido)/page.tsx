import type { Metadata } from 'next';
import Link from 'next/link';
import { flagAtiva } from '@/lib/studio/flags';
import { StatusPill } from '@ln/ui';
import { GRUPOS, checkAccess, visibleModules, type GrupoId } from '@/lib/studio/modules';
import { CMS_EDIT } from '@/lib/studio/cms/roles';
import { api } from '@/lib/studio/rotas-api';
import { ehErro, naoConfigurado } from '@/lib/studio/backend';
import { STATUS_LABEL } from '@/lib/studio/cms/status';
import { requireStudio } from '../_lib/guard';
import { Recarregar } from '../_components/Recarregar';
import { Icone } from '../_components/Icone';

export const metadata: Metadata = { title: 'Visão geral' };
export const dynamic = 'force-dynamic';

export default async function StudioHome() {
  const { session } = await requireStudio(['admin', 'editor_chefe', 'editor', 'revisor', 'comercial', 'leitor']);
  const mods = visibleModules(session, flagAtiva);
  const visiveis = new Set(mods.map((m) => m.slug));
  // atalhos para o que mais se faz; cada um só aparece para quem tem acesso à área
  const atalhos = [
    ...(checkAccess(session, CMS_EDIT).ok ? [{ href: '/studio/cms/nova', rotulo: 'Nova matéria', icone: 'mais', principal: true }] : []),
    ...(visiveis.has('publicacoes') ? [{ href: '/studio/publicacoes', rotulo: 'Publicações da Fábrica', icone: 'publicacoes' }] : []),
    ...(visiveis.has('cms') ? [{ href: '/studio/cms/checagem', rotulo: 'Fila de checagem', icone: 'decisoes' }] : []),
    ...(visiveis.has('fontes') ? [{ href: '/studio/fontes/fabrica', rotulo: 'Fontes da Fábrica', icone: 'fontes' }] : []),
    ...(visiveis.has('piloto') ? [{ href: '/studio/piloto', rotulo: 'Leitura do piloto', icone: 'piloto' }] : []),
    { href: '/studio/conta', rotulo: 'Minha conta', icone: 'pessoa' },
  ];
  const grupos = (Object.keys(GRUPOS) as GrupoId[]).map((g) => ({ id: g, nome: GRUPOS[g], itens: mods.filter((m) => m.grupo === g) })).filter((g) => g.itens.length > 0);
  const estados = ['rascunho', 'em_checagem', 'bloqueado', 'aprovado'] as const;
  const contagens = await Promise.all(estados.map((s) => api.materias.listar({ status: s })));
  const semBanco = contagens.some((c) => naoConfigurado(c));
  const porStatus = estados.map((s, i) => ({ s, n: ehErro(contagens[i]!) ? null : (contagens[i]!.body as { total: number }).total }));
  const pubs = visiveis.has('publicacoes') ? await api.publicacoes.listar({ limit: '1' }) : null;
  const publicadas = pubs && !ehErro(pubs) ? pubs.body.total : null;
  const total = porStatus.reduce((t, x) => t + (x.n ?? 0), 0);
  const conhecido = porStatus.every((x) => x.n !== null);
  const saudacao = new Intl.DateTimeFormat('pt-BR', { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'America/Cuiaba' }).format(new Date());
  const hora = Number(new Intl.DateTimeFormat('pt-BR', { hour: 'numeric', hour12: false, timeZone: 'America/Cuiaba' }).format(new Date()));
  const periodo = hora < 12 ? 'Bom dia' : hora < 18 ? 'Boa tarde' : 'Boa noite';
  const pedeAtencao = porStatus.filter((x) => (x.s === 'em_checagem' || x.s === 'bloqueado') && (x.n ?? 0) > 0);
  const SUB: Record<(typeof estados)[number], string> = { rascunho: 'Em redação', em_checagem: 'Esperando checagem', bloqueado: 'Precisam de ajuste', aprovado: 'Prontas para ir ao ar' };
  const ICONE: Record<(typeof estados)[number], string> = { rascunho: 'cms', em_checagem: 'relogio', bloqueado: 'alerta', aprovado: 'ok' };
  const fmt = (n: number | null) => (n === null ? '—' : n.toLocaleString('pt-BR'));
  return (
    <>
      <section className="st-ola" aria-labelledby="titulo-studio">
        <div className="st-ola__esq">
          <p className="st-ola__data">
            <span>{saudacao}</span>
            <span className="st-chip">{session!.roles[0] ?? 'Studio'}</span>
          </p>
          <h1 id="titulo-studio">LN Studio</h1>
          <p className="st-ola__frase">
            {periodo}. {conhecido ? (total === 1 ? '1 matéria na fila editorial.' : `${fmt(total)} matérias na fila editorial.`) : 'A fila editorial não pôde ser lida agora.'}
          </p>
          <p className="st-hint">Visão geral do painel do Loyalty News. A Fábrica coleta, redige, checa e publica sozinha; aqui você acompanha o que foi ao ar, as fontes e os custos. Nenhum número aqui é estimado.</p>
        </div>
        <aside className="st-agora" aria-label="Agora">
          <p className="st-agora__titulo">
            <strong>Agora</strong> <span>o que pede você primeiro</span>
          </p>
          {pedeAtencao.length > 0 ? (
            <ul className="st-agora__lista">
              {pedeAtencao.map((x) => (
                <li key={x.s}>
                  <Link href={`/studio/cms?status=${x.s}`} className="st-agora__item">
                    <span className="st-ico-redondo">
                      <Icone nome={ICONE[x.s]} tamanho={16} />
                    </span>
                    <span className="st-agora__texto">
                      <span>{STATUS_LABEL[x.s]}</span>
                      <span className="st-hint">{SUB[x.s]}</span>
                    </span>
                    <span className={`st-contador ${x.s === 'bloqueado' ? 'is-perigo' : ''}`}>{fmt(x.n)}</span>
                  </Link>
                </li>
              ))}
            </ul>
          ) : (
            <p className="st-hint">Nada esperando por você na fila editorial.</p>
          )}
        </aside>
      </section>

      <section aria-labelledby="atalhos" className="st-secao">
        <h2 id="atalhos" className="st-sr">
          Atalhos
        </h2>
        <ul className="st-atalhos" data-atalhos>
          {atalhos.map((a) => (
            <li key={a.href}>
              <Link className={a.principal ? 'st-btn' : 'st-btn sec'} href={a.href}>
                <Icone nome={a.icone} tamanho={16} />
                <span>{a.rotulo}</span>
              </Link>
            </li>
          ))}
        </ul>
      </section>

      <h2>Fila editorial</h2>
      <div className="st-bento" aria-label="Contagem da fila editorial">
        {porStatus.map(({ s, n }) => (
          <article key={s} className="st-bento__cartao" data-estado={s}>
            <div className="st-bento__topo">
              <div>
                <h3 className="st-bento__titulo">{STATUS_LABEL[s]}</h3>
                <p className="st-bento__sub">{SUB[s]}</p>
              </div>
              <Link href={`/studio/cms?status=${s}`} className="st-bento__seta" aria-label={`Abrir a fila: ${STATUS_LABEL[s]}`}>
                <Icone nome="seta" tamanho={16} />
              </Link>
            </div>
            <p className={`st-bento__numero ${s === 'bloqueado' && (n ?? 0) > 0 ? 'is-perigo' : ''}`}>{fmt(n)}</p>
            <div className="st-bento__barra" aria-hidden="true">
              <span style={{ width: `${conhecido && total > 0 && n !== null ? Math.round((n / total) * 100) : 0}%` }} />
            </div>
            <dl className="st-bento__meta">
              <div>
                <dt>Fonte</dt>
                <dd>Matérias no banco</dd>
              </div>
              <div>
                <dt>Período</dt>
                <dd>agora</dd>
              </div>
            </dl>
          </article>
        ))}
        {pubs ? (
          <article className="st-bento__cartao is-escuro" data-estado="publicadas">
            <div className="st-bento__topo">
              <div>
                <h3 className="st-bento__titulo">Publicadas no portal</h3>
                <p className="st-bento__sub">Fábrica e manuais</p>
              </div>
              <Link href="/studio/publicacoes" className="st-bento__seta" aria-label="Abrir as publicações">
                <Icone nome="seta" tamanho={16} />
              </Link>
            </div>
            <p className="st-bento__numero">{fmt(publicadas)}</p>
            <dl className="st-bento__meta">
              <div>
                <dt>Fonte</dt>
                <dd>Publicações (Fábrica e manuais)</dd>
              </div>
              <div>
                <dt>Período</dt>
                <dd>total</dd>
              </div>
            </dl>
          </article>
        ) : null}
      </div>
      {semBanco ? (
        <p className="st-hint" role="note">
          Banco de dados não configurado neste ambiente: contagens indisponíveis (nunca estimadas).
        </p>
      ) : null}
      {contagens.some((c) => ehErro(c)) ? (
        <div className="st-alert err" role="alert">
          Não foi possível ler as contagens da fila editorial. Nenhum número foi estimado.
          <Recarregar />
        </div>
      ) : null}
      {visiveis.has('finops') ? (
        <p className="st-hint">
          Custo de modelos do mês e teto: <Link href="/studio/finops">FinOps</Link>.
        </p>
      ) : null}

      <h2>Áreas do Studio</h2>
      {grupos.map((g) => (
        <section key={g.id} aria-labelledby={`grupo-${g.id}`} data-grupo={g.id}>
          <h3 id={`grupo-${g.id}`}>{g.nome}</h3>
          <div className="st-grid st-areas">
            {g.itens.map((m) => (
              <div className="st-card st-area" key={m.slug}>
                <span className="st-ico-quadrado">
                  <Icone nome={m.slug} />
                </span>
                <h4 style={{ marginTop: 0 }}>
                  <Link href={`/studio/${m.slug}`}>{m.nome}</Link>
                </h4>
                <p>{m.descricao}</p>
                <p>
                  <span data-estado-modulo={m.flag && !flagAtiva(m.flag) ? 'desligado' : m.implementado ? 'em-uso' : 'sem-dados'}>
                    {m.flag && !flagAtiva(m.flag) ? <StatusPill label="Desligado" tone="neutral" /> : m.implementado ? <StatusPill label="Em uso" tone="success" /> : <StatusPill label="Sem dados ainda" tone="neutral" />}
                  </span>
                </p>
              </div>
            ))}
          </div>
        </section>
      ))}
    </>
  );
}
