import type { Metadata } from 'next';
import type { ReactNode } from 'react';
import { notFound } from 'next/navigation';
import { Icone } from '@ln/ui';
import { runtimeFlags } from '@/lib/runtime-flags';
import { marketDataAtivo } from '@/lib/campanhas-publicas';
import { theLoyalInscricaoAberta } from '@/lib/portal-formularios';
import { ROTULO_ESTADO, SEMPRE_ABERTO, SO_NO_PRO, produtosDaVitrine, type ProdutoVitrine } from '@/lib/ln/pro-vitrine';
import { PageHead } from '../_components/ui';
import { PaginaLd } from '../_components/PaginaLd';
import { metadadosPagina } from '../_seo/paginas';
import { campanhasLigadas } from '../_lib/campanhas-ln';
import { EventosLn } from '../programas/_components/EventosLn';
import { ProInteresse } from './_components/ProInteresse';
import { temPublicado } from '../_lib/lista-vazia';
import { lerEstudos } from './estudos/_lib/dados';
import { lerFornecedores } from './fornecedores/_dados';
import './pro-ln.css';

// Vitrine LoyaltyNews Pro (flag lnPro, DP-142): reúne e explica os produtos Pro. Tudo aberto por enquanto, sem preço nem cobrança.
export const dynamic = 'force-dynamic';

const TITULO = 'LoyaltyNews Pro';
const LEAD = 'A inteligência de fidelidade do Brasil, com fonte e data em cada número.';

const TRILHA = [{ label: 'Pro' }];

const proLigado = () => runtimeFlags().lnPro === true;

export async function generateMetadata(): Promise<Metadata> {
  if (!proLigado()) return { title: 'Página não encontrada' };
  return metadadosPagina({
    title: TITULO,
    description: 'Market Data Pro, Campanhas Pro, The Loyal Pro, estudos e fornecedores: o que cada produto entrega e para quem. Tudo aberto por enquanto.',
    path: '/pro',
  });
}

function perguntas(metodologia: boolean): { p: string; r: ReactNode }[] {
  return [
    { p: 'É pago?', r: 'Hoje não: tudo o que está no ar está aberto para todos. Use à vontade.' },
    { p: 'Preciso de cadastro?', r: 'Não. Basta abrir a página do produto.' },
    {
      p: 'De onde vêm os dados?',
      r: <>Cada número traz a data da última atualização e o link de onde saiu.{metodologia ? <> Veja como contamos na <a href="/indicadores/metodologia">metodologia do Market Data</a>.</> : null}</>,
    },
  ];
}

function CartaoProduto({ p }: { p: ProdutoVitrine }) {
  const tid = `produto-${p.id}`;
  return (
    <li className="lnpro-cartao">
      <div className="lnpro-cartao__cab">
        <span className="lnk-circulo" aria-hidden="true"><Icone nome={p.icone} tamanho={18} /></span>
        <h3 className="lnpro-cartao__nome" id={tid}>{p.nome}</h3>
        <span className={`lnpro-estado is-${p.estado}`}>{ROTULO_ESTADO[p.estado]}</span>
      </div>
      <p className="lnpro-cartao__resolve">{p.resolve}</p>
      <p className="lnpro-cartao__quem"><strong>Para quem:</strong> {p.paraQuem}</p>
      <ul className="lnpro-entrega" aria-label={`O que ${p.nome} entrega`}>
        {p.entrega.map((e) => (
          <li key={e.texto}>
            <Icone nome={e.emBreve ? 'clock' : 'check'} tamanho={16} />
            <span>{e.texto}{e.emBreve ? <span className="lnpro-breve">em breve</span> : null}</span>
          </li>
        ))}
      </ul>
      <div className="lnpro-cartao__acoes">
        {p.link ? (
          <a className="lnk-btn lnk-btn--acao" href={p.link.href} data-ln-evento="pro_produto_clicado" data-ln-props={JSON.stringify({ produto: p.id })}>
            {p.link.rotulo} <Icone nome="arrow-right" tamanho={16} />
          </a>
        ) : null}
        {p.linkSecundario ? (
          <a className="lnk-btn lnk-btn--quieto" href={p.linkSecundario.href} data-ln-evento="pro_produto_clicado" data-ln-props={JSON.stringify({ produto: p.id })}>
            {p.linkSecundario.rotulo}
          </a>
        ) : null}
        {!p.link && !p.linkSecundario ? <p className="lnpro-cartao__nota">Ainda não está no portal. <a href="#interesse">Quero ser avisado</a>.</p> : null}
      </div>
    </li>
  );
}

export default async function ProPage() {
  if (!proLigado()) notFound();
  const theLoyal = theLoyalInscricaoAberta();
  const marketData = marketDataAtivo();
  // Estudos e fornecedores só viram link com 1 item publicado; vazios ficam "Em breve" (a página segue no ar, com noindex).
  const [estudos, fornecedores] = await Promise.all([lerEstudos(), lerFornecedores(null)]);
  const produtos = produtosDaVitrine({
    marketData, campanhas: campanhasLigadas(), theLoyal,
    estudos: temPublicado(estudos?.length), fornecedores: temPublicado(fornecedores?.length),
  });

  return (
    <div data-estilo="ln" className="lnk-tela lnpro-vitrine">
      <EventosLn evento="pro_vitrine_vista" />
      <PaginaLd nome={TITULO} descricao={LEAD} path="/pro" trilha={TRILHA} />
      <PageHead title={TITULO} lead={LEAD} crumbs={TRILHA} />

      <p className="lnpro-faixa" role="note">
        <Icone nome="star" tamanho={18} />
        <span><strong>Tudo aberto por enquanto: use à vontade.</strong> Os recursos marcados como Pro estão liberados para todos os leitores.</span>
      </p>

      <section aria-labelledby="produtos-titulo">
        <h2 id="produtos-titulo" className="lnpro-h2">Os produtos</h2>
        <ul className="lnpro-grade">
          {produtos.map((p) => <CartaoProduto key={p.id} p={p} />)}
        </ul>
      </section>

      <section aria-labelledby="camadas-titulo">
        <h2 id="camadas-titulo" className="lnpro-h2">O que é sempre aberto e o que é Pro</h2>
        <div className="lnpro-camadas">
          <div className="lnpro-camada">
            <h3 className="lnpro-camada__titulo">Sempre aberto</h3>
            <ul>{SEMPRE_ABERTO.map((t) => <li key={t}><Icone nome="check" tamanho={16} />{t}</li>)}</ul>
          </div>
          <div className="lnpro-camada is-pro">
            <h3 className="lnpro-camada__titulo"><Icone nome="star" tamanho={16} />Pro <small>aberto por enquanto</small></h3>
            <ul>{SO_NO_PRO.map((t) => <li key={t}><Icone nome="check" tamanho={16} />{t}</li>)}</ul>
          </div>
        </div>
      </section>

      <ProInteresse theLoyalAberta={theLoyal} />

      <section aria-labelledby="perguntas-titulo">
        <h2 id="perguntas-titulo" className="lnpro-h2">Perguntas frequentes</h2>
        <div className="lnpro-perguntas">
          {perguntas(marketData).map((q) => (
            <details key={q.p} className="lnpro-pergunta">
              <summary>{q.p}<Icone nome="chevron-down" tamanho={18} /></summary>
              <p>{q.r}</p>
            </details>
          ))}
        </div>
      </section>
    </div>
  );
}
