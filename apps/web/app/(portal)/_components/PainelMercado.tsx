// Painel do mercado: a faixa de abertura da primeira página, colada ao menu. Uma linha, cinco colunas, uma por seção de dados
// (Transferências, Campanhas, Programas, Agenda e Campanhas Pro). Cada coluna é um link com um número e uma linha de apoio.
// Só lê o que as próprias seções já mostram. Coluna sem dado some; sem bônus e sem campanha no ar, a faixa inteira some.
import Link from 'next/link';
import type { ReactNode } from 'react';
import { campanhasPublicasAtivas } from '@/lib/campanhas-publicas';
import { carregarPro, comAoVivo } from '@/lib/ln/campanhas-pro';
import { distanciaDaMedia, emDestaque, noArPorBonus } from '@/lib/ln/destaques';
import { lerCampanhas } from '../_lib/campanhas';
import { campanhasLigadas, lerListaCampanhas } from '../_lib/campanhas-ln';
import { isUpcoming } from '../_lib/events';
import { lerListaProgramas } from '../_lib/programas';
import { getSource } from '../_lib/source';
import { textoPrazo } from '../campanhas/_components/Campanhas';
import { NomePar, dataCurta, pct } from '../indicadores/_proposta/pecas';

function Coluna({ secao, href, antes, numero, depois, tom, children }: {
  secao: string; href: string; antes?: string; numero: string; depois?: string; tom?: 'ouro'; children: ReactNode;
}) {
  return (
    <li>
      <Link href={href} className="pm__col">
        <span className="pm__secao">{secao}</span>
        <span className="pm__valor">
          {antes ? <small>{antes}</small> : null}<b>{numero}</b>{depois ? <small className={tom ? 'is-ouro' : undefined}>{depois}</small> : null}
        </span>
        <span className="pm__apoio">{children}</span>
      </Link>
    </li>
  );
}

export async function PainelMercado() {
  if (!campanhasLigadas()) return null; // a mesma flag das seções que ele mostra
  const agora = new Date();
  const [lista, pares, programas, eventos, pro] = await Promise.all([
    lerListaCampanhas(),
    campanhasPublicasAtivas() ? lerCampanhas() : null,
    lerListaProgramas().catch(() => null),
    getSource().listEvents().catch(() => null),
    carregarPro().catch(() => null),
  ]);
  const par = pares ? noArPorBonus(pares.pares)[0] : undefined;
  const ativas = lista?.contagens.ativas ?? 0;
  if (!par && !ativas) return null;
  const proxima = emDestaque(lista?.campanhas ?? [], 1)[0];
  const evento = eventos?.items.filter((e) => e.status === 'validado' && isUpcoming(e, agora)).sort((a, b) => a.startsAt.localeCompare(b.startsAt))[0];
  const [dia, mes] = evento ? dataCurta(`${evento.startsAt.slice(0, 10)}T12:00:00-03:00`).split(' ') : [];
  const historico = pro ? comAoVivo(pro, lista).lista.length : 0;

  return (
    <section className="pm" aria-labelledby="painel-mercado" data-testid="painel-mercado">
      <h2 id="painel-mercado" className="lnk-sr">Painel do mercado</h2>
      <ul>
        {par ? (
          <Coluna secao="Maior bônus de transferência" href={`/indicadores/transferencias/${par.slug}`} antes="até" numero={pct(par.vigente!.bonus)}
            depois={distanciaDaMedia(par.vigente!.bonus!, par.mediaBonus12m) ?? undefined} tom="ouro">
            <NomePar p={par} />
          </Coluna>
        ) : null}
        {ativas ? (
          <Coluna secao="Campanhas" href="/campanhas" numero={String(ativas)} depois="no ar">
            {proxima && proxima.prazoDias !== null ? `${proxima.destino?.nome ?? proxima.titulo} ${textoPrazo(proxima)}` : 'Ver o calendário'}
          </Coluna>
        ) : null}
        {programas?.programas.length ? (
          <Coluna secao="Programas" href="/programas" numero={String(programas.programas.length)} depois="comparados">
            {programas.mudaram30d ? `${programas.mudaram30d} ${programas.mudaram30d === 1 ? 'mudou' : 'mudaram'} em 30 dias` : 'Clube, parceiros e validade'}
          </Coluna>
        ) : null}
        {evento ? <Coluna secao="Agenda" href="/agenda" numero={dia!} depois={mes}>{evento.title}</Coluna> : null}
        {historico ? <Coluna secao="Campanhas Pro" href="/campanhas/pro" numero={historico.toLocaleString('pt-BR')} depois="campanhas">Histórico desde 2022</Coluna> : null}
      </ul>
    </section>
  );
}
