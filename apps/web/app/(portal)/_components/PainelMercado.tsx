// Painel do mercado: o espaço de destaque da primeira página, logo abaixo da manchete. Reúne as cinco seções de dados numa faixa só:
// o bônus de transferência que responde "vale agora?", as campanhas que estão acabando e uma porta para Programas, Campanhas Pro e Agenda.
// Só lê o que as próprias seções já mostram. Cada parte sem dado some; sem nenhuma das duas principais, a faixa inteira some.
import { diaSP } from '@ln/intelligence';
import { Icone } from '@ln/ui';
import Link from 'next/link';
import { campanhasPublicasAtivas } from '@/lib/campanhas-publicas';
import { emDestaque, noArPorBonus } from '@/lib/ln/destaques';
import { lerCampanhas } from '../_lib/campanhas';
import { campanhasLigadas, lerListaCampanhas } from '../_lib/campanhas-ln';
import { lerListaProgramas } from '../_lib/programas';
import { isUpcoming } from '../_lib/events';
import { getSource } from '../_lib/source';
import { Logos, textoPrazo } from '../campanhas/_components/Campanhas';
import { LogoPar, NomePar, ReguaMini, dataCurta, pct } from '../indicadores/_proposta/pecas';

/** Ligado junto com /campanhas (a mesma flag das seções que ele mostra). */
export const painelLigado = () => campanhasLigadas();

export async function PainelMercado() {
  if (!painelLigado()) return null;
  const agora = new Date();
  const [lista, pares, programas, eventos] = await Promise.all([
    lerListaCampanhas(),
    campanhasPublicasAtivas() ? lerCampanhas() : null,
    lerListaProgramas().catch(() => null),
    getSource().listEvents().catch(() => null),
  ]);
  const par = pares ? noArPorBonus(pares.pares)[0] : undefined;
  const campanhas = emDestaque(lista?.campanhas ?? [], par ? 3 : 4);
  if (!par && !campanhas.length) return null;
  const evento = eventos?.items.filter((e) => e.status === 'validado' && isUpcoming(e, agora)).sort((a, b) => a.startsAt.localeCompare(b.startsAt))[0];
  const ativas = lista?.contagens.ativas ?? 0;

  return (
    <section className="pm" aria-labelledby="painel-mercado" data-testid="painel-mercado">
      <div className="pm__topo">
        <h2 id="painel-mercado">Painel do mercado</h2>
        <p>{dataCurta(agora.toISOString())}, bônus e campanhas no ar</p>
      </div>
      <div className={`pm__corpo${par && campanhas.length ? '' : ' is-uma'}`}>
        {par ? (
          <div className="pm__resposta">
            <h3>Maior bônus de transferência agora</h3>
            <div className="pm__par">
              <p className="pm__numero"><small>até</small>{pct(par.vigente!.bonus)}</p>
              <div>
                <LogoPar p={par} />
                <p className="pm__nome"><Link href={`/indicadores/transferencias/${par.slug}`}><NomePar p={par} /></Link></p>
                <p className="pm__apoio">{par.veredito.selo}{par.vigenteAte ? `, termina em ${dataCurta(par.vigenteAte)}` : ', sem data de fim informada'}</p>
              </div>
            </div>
            <ReguaMini min={par.minimoBonus12m} media={par.mediaBonus12m} max={par.maiorBonus12m} atual={par.vigente!.bonus} />
            <Link href="/indicadores/transferencias" className="pm__mais">Comparar {pares!.pares.length} transferências<Icone nome="arrow-right" tamanho={16} /></Link>
          </div>
        ) : null}
        {campanhas.length ? (
          <div className="pm__camp">
            <h3>Campanhas no ar</h3>
            <ul>
              {campanhas.map((c) => (
                <li key={c.slug}>
                  <Logos c={c} />
                  <div>
                    <p className="pm__nome"><Link href={`/campanhas/${c.slug}`}>{c.titulo}</Link></p>
                    <p className={`pm__apoio${c.prazoDias !== null && c.prazoDias <= 3 ? ' is-perto' : ''}`}>{textoPrazo(c)}</p>
                  </div>
                </li>
              ))}
            </ul>
            <Link href="/campanhas" className="pm__mais">{ativas > campanhas.length ? `Ver as ${ativas} campanhas ativas` : 'Ver o calendário de campanhas'}<Icone nome="arrow-right" tamanho={16} /></Link>
          </div>
        ) : null}
      </div>
      <ul className="pm__portas">
        {programas?.programas.length ? (
          <li>
            <Link href="/programas">Programas</Link>
            <p>{programas.mudaram30d ? `${programas.mudaram30d} ${programas.mudaram30d === 1 ? 'mudou' : 'mudaram'} em 30 dias` : `${programas.programas.length} para comparar`}</p>
          </li>
        ) : null}
        <li><Link href="/campanhas/pro">Campanhas Pro</Link><p>Histórico desde 2022</p></li>
        {evento ? <li><Link href="/agenda">Agenda</Link><p>{evento.title}, {diaSP(agora) === evento.startsAt.slice(0, 10) ? 'hoje' : dataCurta(`${evento.startsAt.slice(0, 10)}T12:00:00-03:00`)}</p></li> : null}
      </ul>
    </section>
  );
}
