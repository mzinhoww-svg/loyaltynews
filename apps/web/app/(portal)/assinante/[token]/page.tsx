// Área do assinante do Intelligence: briefing da semana e painéis trimestrais do cliente, abertos pelo link com token gerado no Studio.
// Lê a rota /api/assinante/:token no próprio processo. Flag desligada, link revogado, vencido ou cliente pausado = 404, sem distinção.
// Nunca indexada; os links de fonte saem com rel="noopener noreferrer" para o endereço (que é a credencial) não vazar como referência.
import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import type { AssinanteDados } from '@/app/api/_lib/assinante';
import * as rota from '@/app/api/assinante/[token]/route';
import { TopoSecao } from '../../_components/secao/Secao';

export const dynamic = 'force-dynamic';
export const metadata: Metadata = {
  title: 'Área do assinante',
  robots: { index: false, follow: false, nocache: true },
  referrer: 'no-referrer',
};

const pct = (v: number | null) => (v === null ? 'n/c' : `${v.toLocaleString('pt-BR', { maximumFractionDigits: 1 })}%`);
const dia = (iso: string) => iso.slice(0, 10).split('-').reverse().join('/');
const Fonte = ({ href }: { href: string }) => <a href={href} target="_blank" rel="noopener noreferrer">fonte</a>;

async function ler(token: string): Promise<AssinanteDados | null> {
  try {
    const r = await rota.GET(new Request('http://127.0.0.1/api/assinante/acesso'), { params: Promise.resolve({ token }) });
    return r.ok ? ((await r.json()) as { data: AssinanteDados }).data : null;
  } catch { return null; }
}

export default async function AssinantePage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const d = await ler(token);
  if (!d) notFound();
  const b = d.briefing;
  return (
    <div data-estilo="ln" className="lnk-tela pes">
      <TopoSecao
        titulo={`Intelligence: ${d.cliente.nome}`}
        trilha={[{ label: 'Área do assinante' }]}
        lead={`Programas acompanhados: ${d.cliente.programas.join(', ')}. Concorrentes: ${d.cliente.concorrentes.join(', ')}.`}
      />
      <p className="pes-aviso" role="note">Este endereço é pessoal da sua empresa e vale até <strong>{dia(d.acessoAte)}</strong>. Não o publique nem o encaminhe para fora da equipe.</p>
      <section aria-label="Briefing da semana" className="pt-assinante-bloco">
        <h2>Briefing da semana {b?.semana ?? ''}</h2>
        {!b ? <p>O primeiro briefing sai na próxima rodada de cálculo.</p> : (
          <>
            <p className="pt-meta">Calculado em {dia(b.calculadoEm)}.</p>
            <p className="pt-assinante-manchete">{b.manchete}</p>
            <div className="pt-assinante-grade">
            <div>
            <h3>Concorrentes</h3>
            {b.concorrentes.length ? (
              <ul>{b.concorrentes.map((x) => <li key={x.link + x.vistaEm}>{x.atencao ? <strong>Atenção: </strong> : null}{x.rotulo}: {pct(x.bonus)}{x.nota !== null ? `, nota ${x.nota}` : ''}, {dia(x.vistaEm)} (<Fonte href={x.link} />)</li>)}</ul>
            ) : <p>Nada novo nesta semana.</p>}
            </div>
            <div>
            <h3>Campanhas envolvendo {d.cliente.nome}</h3>
            {b.proprias.length ? (
              <ul>{b.proprias.map((x) => <li key={x.link + x.vistaEm}>{x.rotulo}: {pct(x.bonus)}{x.nota !== null ? `, nota ${x.nota}` : ''}, {dia(x.vistaEm)} (<Fonte href={x.link} />)</li>)}</ul>
            ) : <p>Nenhuma nesta semana.</p>}
            </div>
            {b.deOlho.length ? (<div><h3>Fique de olho (próximos 30 dias)</h3><ul>{b.deOlho.map((w) => <li key={w.rotulo}>{w.rotulo}: chance {w.chance === 'alta' ? 'alta' : 'média'}, bônus típico {pct(w.bonusTipico)}</li>)}</ul></div>) : null}
            {b.regras.length ? (<div><h3>Mudanças de regra</h3><ul>{b.regras.map((x) => <li key={x.link + x.detectadaEm}>{dia(x.detectadaEm)}: {x.frasesNovas} frase(s) nova(s), {x.frasesRetiradas} retirada(s){x.assuntos.length ? ` (${x.assuntos.join(', ')})` : ''} (<Fonte href={x.link} />)</li>)}</ul></div>) : null}
            {b.regulacao.length ? (<div><h3>Regulação</h3><ul>{b.regulacao.map((x) => <li key={x.link}><a href={x.link} target="_blank" rel="noopener noreferrer">{x.titulo}</a>{x.projeto ? ` (${x.projeto})` : ''}</li>)}</ul></div>) : null}
            {b.milheiro.length ? (<div><h3>Milheiro citado (mediana de 30 dias)</h3><ul>{b.milheiro.map((m) => <li key={m.programa}>{m.programa}: {m.mediana30d === null ? 'n/c' : `R$ ${m.mediana30d.toFixed(2).replace('.', ',')}`} ({m.citacoes} citação(ões))</li>)}</ul></div>) : null}
            </div>
          </>
        )}
      </section>
      {d.paineis.map((p) => (
        <section key={p.trimestre} aria-label={`Painel ${p.trimestre}`} className="pt-assinante-bloco">
          <h2>Painel trimestral {p.trimestre}</h2>
          <div className="pt-assinante-tabela" tabIndex={0} role="region" aria-label={`Tabela do painel ${p.trimestre}`}>
          <table className="pt-table">
            <thead><tr><th>Programa</th><th>Campanhas</th><th>Bônus médio</th><th>Maior bônus</th><th>Nota média</th><th>Ofertas fortes</th><th>Participação nas notas</th></tr></thead>
            <tbody>
              {p.programas.map((x) => (
                <tr key={x.programa}><td>{x.programa}{x.proprio ? ' (sua empresa)' : ''}</td><td>{x.campanhas}</td><td>{pct(x.bonusMedio)}</td><td>{pct(x.maiorBonus)}</td><td>{x.notaMedia ?? 'n/c'}</td><td>{x.ofertasFortes}</td><td>{Math.round(x.participacao * 100)}%</td></tr>
              ))}
            </tbody>
          </table>
          </div>
        </section>
      ))}
    </div>
  );
}
