import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { TopoSecao } from '../../_components/secao/Secao';
import { EstadoEspera, SeloFonte, SeloVeredito, numTxt, diaMes } from '../../_components/market';
import { ritmoVale } from '@/lib/ln/ritmo-par';
import { marketDataAtivo } from '@/lib/campanhas-publicas';
import { lerCampanhas } from '../../_lib/campanhas';

export const dynamic = 'force-dynamic';
export const metadata: Metadata = {
  title: 'The Loyal: edição de exemplo',
  description: 'Veja como será a seção de campanhas da The Loyal, montada com os dados de hoje do Market Data. Nada foi enviado a ninguém.',
  alternates: { canonical: '/the-loyal/exemplo' },
  robots: { index: false, follow: true },
};

// Edição de exemplo: a mesma leitura pública do Market Data, no formato da newsletter. Serve para o leitor decidir se quer assinar
// antes de dar o e-mail. Não é uma edição enviada e a página diz isso no topo.
export default async function ExemploPage() {
  if (!marketDataAtivo()) notFound();
  const d = await lerCampanhas();
  // campanha de todos os parceiros aparece uma vez, no par "todos", e não repetida em cada origem
  const noAr = (d?.pares ?? []).filter((p) => p.vigente && !(p.origem && p.vigente.todosOsParceiros)).sort((a, b) => (b.vigente?.bonus ?? 0) - (a.vigente?.bonus ?? 0)).slice(0, 5);
  const olho = (d?.pares ?? []).filter((p) => !p.vigente && p.proximoBonus30d === 'alta').slice(0, 3);
  return (
    <div data-estilo="ln" className="lnk-tela pes">
      <TopoSecao titulo="The Loyal: edição de exemplo" lead="É assim que a seção de campanhas vai chegar no e-mail. Montada agora com os dados de hoje; nenhuma edição foi enviada ainda." trilha={[{ label: 'The Loyal', href: '/the-loyal' }, { label: 'Exemplo' }]} />
      {!d ? <EstadoEspera titulo="Exemplo indisponível no momento">Tente de novo em alguns minutos.</EstadoEspera> : (
        <article className="loyal-edicao" aria-label="Edição de exemplo">
          <h2>Campanhas da semana</h2>
          {noAr.length ? (
            <ul className="loyal-lista">
              {noAr.map((p) => (
                <li key={p.chave}>
                  <Link href={`/indicadores/transferencias/${p.slug}`}>{p.rotulo}</Link><span>{p.vigente!.bonus !== null ? `até ${numTxt(p.vigente!.bonus)}% de bônus` : 'bônus não informado'}{p.vigenteAte ? ` até ${diaMes(p.vigenteAte)}` : ''}</span><SeloVeredito v={p.veredito} />
                </li>
              ))}
            </ul>
          ) : <p className="pt-meta">Nenhuma campanha de transferência no ar neste momento.</p>}
          {olho.length ? (
            <>
              <h2>Fique de olho</h2>
              <ul className="loyal-lista">{olho.map((p) => <li key={p.chave}><Link href={`/indicadores/transferencias/${p.slug}`}>{p.rotulo}</Link><span>{p.campanhas12m} campanhas em 12 meses{ritmoVale(p) ? `, costuma voltar a cada ${p.intervaloDias} ${p.intervaloDias === 1 ? 'dia' : 'dias'}` : ''}</span></li>)}</ul>
            </>
          ) : null}
          <SeloFonte em={d.atualizadoEm}>Fonte: Loyalty Market Data</SeloFonte>
        </article>
      )}
      <p className="loyal-acoes"><Link className="lnk-btn lnk-btn--acao" href="/the-loyal">Quero assinar</Link><Link href="/indicadores/metodologia">Como lemos os dados</Link></p>
    </div>
  );
}
