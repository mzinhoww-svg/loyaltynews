import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound, permanentRedirect } from 'next/navigation';
import { timeLeft } from '@ln/intelligence';
import { PageHead } from '../../../_components/ui';
import { ReguaFaixa, SeloFonte, Veredito, numTxt } from '../../../_components/market';
import { AlertaPar, CalculadoraMilhas } from '../../../_components/market-client';
import { campanhasPublicasAtivas } from '@/lib/campanhas-publicas';
import { bonusTxt, diaTxt, lerCampanhas, lerPar } from '../../../_lib/campanhas';
import { propostaDe } from '../../_proposta/ativa';
import { ParProposta } from '../../_proposta/detalhes';
import { DadosEstruturados } from '../../../_components/PaginaLd';
import { ritmoVale } from '@/lib/ln/ritmo-par';
import { acessoPremium } from '@/lib/ln/acesso-premium';
import { diaSP } from '../../../_lib/dia-sp';
import { breadcrumbLd, datasetLd } from '../../../_lib/seo';
import { primeiroQueCabe } from '../../../_lib/corte-texto';
import { compartilhar, ogDoPar } from '../../../_lib/og-dados';
import { nomesDoPar, parIndexavel, textosDoPar, tituloDeBuscaDoPar, tituloDoPar, tituloSeo } from '../../../_lib/seo-textos';
import { vizinhosDoPar } from '../../../_lib/pares-ligados';
import { PerguntasDoPar } from '../_components/PerguntasDoPar';

export const dynamic = 'force-dynamic';

type Props = { params: Promise<{ par: string }>; searchParams?: Promise<{ proposta?: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const chave = decodeURIComponent((await params).par);
  const d = campanhasPublicasAtivas() ? await lerPar(chave) : null;
  if (!d) return { title: 'Página não encontrada' };
  const t = textosDoPar(d, nomesDoPar(d));
  const canonical = `/indicadores/transferencias/${d.slug ?? encodeURIComponent(d.chave)}`;
  return {
    title: tituloSeo(d.slug ? tituloDeBuscaDoPar(nomesDoPar(d)) : primeiroQueCabe([d.rotulo])),
    description: d.slug ? t.descricao : `Histórico de campanhas de ${d.rotulo}, com o link da fonte.`,
    alternates: { canonical },
    ...compartilhar('par', d.slug ?? d.chave, canonical, ogDoPar(d)),
    // par que só repete o histórico geral do destino fica no ar, fora do índice (seo-textos)
    ...(parIndexavel(d) ? {} : { robots: { index: false, follow: true } }),
  };
}

const SITUACAO = { vigente: 'vigente', vigente_estimada: 'vigente (prazo não informado)', encerrada: 'encerrada' } as const;

export default async function ParPage({ params, searchParams }: Props) {
  if (!campanhasPublicasAtivas()) notFound();
  const dado = decodeURIComponent((await params).par);
  const d = await lerPar(dado);
  if (!d) notFound();
  // endereço legível é o canônico: a chave técnica antiga leva para ele
  if (d.slug && dado !== d.slug) permanentRedirect(`/indicadores/transferencias/${d.slug}`);
  const proposta = propostaDe((await searchParams)?.proposta);
  const nomes = nomesDoPar(d);
  const textos = d.slug ? textosDoPar(d, nomes) : null; // chave técnica de outro tipo: sem texto de transferência
  const dias = d.campanhas.map((c) => diaSP(c.vistaEm)).sort();
  const rota = nomes.origem ? `de ${nomes.origem} para ${nomes.destino}` : `para ${nomes.destino}`;
  // a tabela de campanhas é a série: sem campanha, ou com a tabela fechada ao leitor, não há Dataset
  const serie = d.slug && dias.length && (!proposta || acessoPremium('md_historico').liberado)
    ? [datasetLd({
        nome: `Campanhas de bônus de transferência ${rota}`,
        descricao: `Campanhas registradas de transferência bonificada ${rota}: data em que foi vista, bônus, prazo, situação e link da fonte de cada uma.`,
        path: `/indicadores/transferencias/${d.slug}`, de: dias[0]!, ate: dias.at(-1)!, medidas: ['Bônus de transferência (%)', 'Prazo da campanha'], fontes: d.campanhas.map((c) => c.link),
      })]
    : [];
  const trilha = <DadosEstruturados ld={[breadcrumbLd([{ nome: 'Início', path: '/' }, { nome: 'Market Data', path: '/indicadores' }, { nome: 'Transferências', path: '/indicadores/transferencias' }, { nome: d.slug ? tituloDoPar(nomes) : d.rotulo }]), ...serie]} />;
  if (proposta) return <>{trilha}<ParProposta p={proposta} d={d} textos={textos} vizinhos={vizinhosDoPar(d, (await lerCampanhas())?.pares ?? [])} /></>;
  const r = d.resumo;
  const vigente = d.campanhas.find((c) => c.situacao !== 'encerrada') ?? null;
  const agoraIso = new Date().toISOString();
  const prazo = vigente ? timeLeft(vigente.ate, agoraIso) : null;
  const atual = vigente?.bonus ?? null;
  const [origemNome, destinoNome] = d.rotulo.split(/\s*(?:→|->|para)\s*/);
  return (
    <>
      {trilha}
      <PageHead
        title={d.rotulo}
        lead={textos?.abertura}
        crumbs={[{ label: 'Market Data', href: '/indicadores' }, { label: 'Transferências', href: '/indicadores/transferencias' }, { label: d.rotulo }]}
      />
      {r ? <Veredito v={r.veredito} prazo={prazo} /> : null}
      {r ? <ReguaFaixa min={r.minimo12m} media={r.media12m} max={r.maximo12m} atual={atual} /> : null}
      {r ? (
        <dl className="mk-resumo">
          <div><small>Campanhas em 12 meses</small><strong>{r.campanhas12m}</strong></div>
          <div><small>Bônus médio</small><strong>{r.media12m !== null ? `${numTxt(r.media12m)}%` : '—'}</strong></div>
          <div><small>Maior bônus</small><strong>{r.maximo12m !== null ? `${numTxt(r.maximo12m)}%` : '—'}</strong></div>
          <div><small>Costuma voltar a cada</small><strong>{ritmoVale(r) ? `${r.intervaloDias} ${r.intervaloDias === 1 ? 'dia' : 'dias'}` : '—'}</strong></div>
          {r.campanhasTotal && r.desde ? <div><small>Campanhas desde {diaTxt(r.desde).slice(3)}</small><strong>{r.campanhasTotal}</strong></div> : null}
          {r.mediaTotal != null ? <div><small>Bônus médio no histórico</small><strong>{`${numTxt(r.mediaTotal)}%`}</strong></div> : null}
        </dl>
      ) : null}
      {atual !== null ? <CalculadoraMilhas bonus={atual} destino={destinoNome ?? 'o programa de destino'} /> : null}
      {d.slug ? <AlertaPar slug={d.slug} rotulo={d.rotulo} /> : null}
      {origemNome && !vigente ? <p className="pt-meta">Sem campanha vigente em {origemNome} para {destinoNome}. Pedir o aviso acima é a forma de não perder a próxima.</p> : null}

      <section className="mk-grupo mk-tabela-pares" aria-label="Campanhas registradas">
        <h2>Campanhas registradas</h2>
        <table className="pt-table">
          <thead><tr><th>Vista em</th><th>Bônus</th><th>Até</th><th>Situação</th><th>Nota da oferta</th><th>Fonte</th></tr></thead>
          <tbody>
            {d.campanhas.map((c) => (
              <tr key={`${c.vistaEm}${c.link}`}>
                <td>{diaTxt(c.vistaEm)}</td>
                <td>{bonusTxt(c.bonus)}{c.todosOsParceiros ? ', todos os parceiros' : ''}{c.relampago ? ', relâmpago' : ''}</td>
                <td>{c.ate ? diaTxt(c.ate) : '—'}</td>
                <td>{SITUACAO[c.situacao]}{c.confirmadaPeloPrograma ? ', confirmada pelo programa' : ''}</td>
                <td>{c.nota ?? '—'}</td>
                <td><a href={c.link} target="_blank" rel="noopener noreferrer">abrir</a></td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>
      {textos ? <PerguntasDoPar perguntas={textos.perguntas} /> : null}
      <SeloFonte>Fonte: cada campanha tem o link na tabela. <Link href="/indicadores/metodologia">Como lemos os dados</Link>.</SeloFonte>
      <p><Link href="/indicadores/transferencias">Ver todos os pares</Link></p>
    </>
  );
}
