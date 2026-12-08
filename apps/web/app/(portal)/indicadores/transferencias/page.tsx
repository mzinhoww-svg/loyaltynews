import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { EmptyState, PageHead } from '../../_components/ui';
import { campanhasPublicasAtivas } from '@/lib/campanhas-publicas';
import { FAIXA_PUBLICA, POSICAO_PUBLICA, bonusTxt, diaTxt, lerCampanhas } from '../../_lib/campanhas';

export const dynamic = 'force-dynamic';
export const metadata: Metadata = {
  title: 'Transferências bonificadas: histórico por par',
  description: 'Histórico de 12 meses das campanhas de transferência e compra de pontos por programa, com o bônus de cada uma e o link da fonte.',
  alternates: { canonical: '/indicadores/transferencias' },
};

export default async function TransferenciasPage() {
  if (!campanhasPublicasAtivas()) notFound();
  const d = await lerCampanhas();
  return (
    <>
      <PageHead
        title="Transferências bonificadas"
        lead="Histórico de 12 meses por par de programas: quantas campanhas, bônus médio e maior bônus, a campanha vigente e a chance de um novo bônus nos próximos 30 dias."
        crumbs={[{ label: 'Market Data', href: '/indicadores' }, { label: 'Transferências' }]}
      />
      {!d ? (
        <EmptyState title="Histórico indisponível no momento">Tente de novo em alguns minutos.</EmptyState>
      ) : (
        <>
          <p className="pt-meta">Atualizado em {diaTxt(d.atualizadoEm)}. A chance de novo bônus vem da frequência do próprio par e só aparece com 3 ou mais campanhas em 12 meses.</p>
          {d.indice ? (
            <section aria-label="Índice de agressividade">
              <h2>Quem mais ofereceu bônus na semana de {diaTxt(d.indice.semana)}</h2>
              <table className="pt-table">
                <thead><tr><th>#</th><th>Programa</th><th>Índice (100 = semana mais forte das últimas 12)</th><th>Campanhas</th></tr></thead>
                <tbody>{d.indice.linhas.map((l) => <tr key={l.programa}><td>{l.posicao}</td><td>{l.programa}</td><td>{l.indice}</td><td>{l.campanhas}</td></tr>)}</tbody>
              </table>
            </section>
          ) : null}
          <section aria-label="Histórico por par">
            <h2>Por par de programas</h2>
            {d.pares.length === 0 ? <EmptyState title="Nenhuma campanha registrada ainda" /> : (
              <table className="pt-table">
                <thead><tr><th>Par</th><th>Campanhas em 12 meses</th><th>Bônus médio</th><th>Maior bônus</th><th>Agora</th><th>Novo bônus em 30 dias</th></tr></thead>
                <tbody>
                  {d.pares.map((p) => (
                    <tr key={p.chave}>
                      <td><Link href={`/indicadores/transferencias/${encodeURIComponent(p.chave)}`}>{p.rotulo}</Link></td>
                      <td>{p.campanhas12m}</td><td>{bonusTxt(p.mediaBonus12m)}</td><td>{bonusTxt(p.maiorBonus12m)}</td>
                      <td>{p.vigente ? `${bonusTxt(p.vigente.bonus)}${p.vigente.posicao ? `, ${POSICAO_PUBLICA[p.vigente.posicao]}` : ''}` : 'sem campanha vigente'}</td>
                      <td>{p.proximoBonus30d ? `chance ${FAIXA_PUBLICA[p.proximoBonus30d]}` : 'histórico curto'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </section>
          <section aria-label="Mapa de parcerias">
            <h2>Parcerias de transferência</h2>
            {d.mapa.ligacoes.length === 0 ? <EmptyState title="Nenhuma parceria registrada ainda" /> : (
              <table className="pt-table">
                <thead><tr><th>De</th><th>Para</th><th>Bônus em 12 meses</th><th>Último bônus</th><th>Última vez</th><th>Paridade padrão</th></tr></thead>
                <tbody>
                  {d.mapa.ligacoes.map((e) => (
                    <tr key={`${e.origem}>${e.destino}`}>
                      <td>{e.origem}</td><td>{e.destino}</td><td>{e.bonus12m}</td><td>{bonusTxt(e.ultimoBonus)}</td><td>{e.ultimaVez ? diaTxt(e.ultimaVez) : '—'}</td>
                      <td>{e.paridade ? <a href={e.paridade.fonte} target="_blank" rel="noopener noreferrer">{e.paridade.pontos} ponto(s) = {e.paridade.milhas} milha(s)</a> : '—'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </section>
        </>
      )}
    </>
  );
}
