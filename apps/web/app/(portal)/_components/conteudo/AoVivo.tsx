// Dados do dia dentro dos guias e estudos: os mesmos das seções do site. Sem dado, o bloco some e o texto segue inteiro.
import Link from 'next/link';
import type { ReactNode } from 'react';
import { campanhasPublicasAtivas } from '@/lib/campanhas-publicas';
import { executivoNoSitemap } from '@/lib/executivos-indice';
import { distribuido } from '@/conteudo/distribuir';
import { bonusTxt, brlTxt, diaTxt, lerCampanhas, lerMilheiro } from '../../_lib/campanhas';
import { campanhasDeExemplo, lerListaCampanhas } from '../../_lib/campanhas-ln';
import { eventWhen, isUpcoming } from '../../_lib/events';
import { lerExecutivos } from '../../_lib/executivos';
import { campanhasNoIndice, paresNoIndice, tituloCampanha } from '../../_lib/seo-textos';
import { getSource } from '../../_lib/source';
import { LogoPar, NomePar } from '../../indicadores/_proposta/pecas';

const Vivo = ({ titulo, children, pe }: { titulo: string; children: ReactNode; pe: ReactNode }) => (
  <section className="ct-vivo" aria-label={titulo}><h3>{titulo}</h3>{children}<p className="ct-vivo__pe">{pe}</p></section>
);

/** `id`: "livelo" (origem), "para-smiles" (destino) ou "agora" (os maiores no ar). */
export async function BonusDeAgora({ id }: { id: string }) {
  const d = campanhasPublicasAtivas() ? await lerCampanhas() : null;
  if (!d) return null;
  const destino = id.startsWith('para-') ? id.slice(5) : null;
  const pares = paresNoIndice(d.pares)
    .filter((p) => (id === 'agora' ? p.vigente && p.origem : destino ? p.destino?.id === destino : p.origem?.id === id))
    .sort((a, b) => Number(Boolean(b.vigente)) - Number(Boolean(a.vigente)) || (b.vigente?.bonus ?? b.ultima?.bonus ?? 0) - (a.vigente?.bonus ?? a.ultima?.bonus ?? 0))
    .slice(0, 6);
  if (!pares.length) return null;
  return (
    <Vivo titulo="Bônus de agora" pe={<>Atualizado em {diaTxt(d.atualizadoEm)}. <Link href="/indicadores/transferencias">Ver todos os pares</Link></>}>
      <ul>
        {pares.map((p) => (
          <li key={p.slug}>
            <LogoPar p={p} />
            <div>
              <Link href={`/indicadores/transferencias/${p.slug}`}><NomePar p={p} /></Link>
              <p>{p.vigente ? (p.vigenteAte ? `No ar até ${diaTxt(p.vigenteAte)}` : 'No ar') : p.ultima ? `Fora do ar, última em ${diaTxt(p.ultima.vistaEm)}` : 'Sem campanha recente'}</p>
            </div>
            <strong className={p.vigente ? 'is-aberto' : undefined}>{bonusTxt((p.vigente ?? p.ultima)?.bonus ?? null)}</strong>
          </li>
        ))}
      </ul>
    </Vivo>
  );
}

export const lerMilheiroDoSite = async () => (campanhasPublicasAtivas() ? lerMilheiro() : null);

export async function MilheiroDeAgora() {
  const d = await lerMilheiroDoSite();
  const linhas = d?.programas.filter((p) => p.mediana30d !== null) ?? [];
  if (!d || !linhas.length) return null;
  return (
    <Vivo titulo="Milheiro de agora" pe={<>Mediana das ofertas vistas em 30 dias, lida em {diaTxt(d.atualizadoEm)}. <Link href="/indicadores/milheiro">Ver a evolução do milheiro</Link></>}>
      <dl>{linhas.map((p) => <div key={p.programa}><dt>{p.programa}</dt><dd>{brlTxt(p.mediana30d)}</dd></div>)}</dl>
    </Vivo>
  );
}

/** Páginas de campanha do programa (origem ou destino), da mais recente. */
export async function CampanhasDoPrograma({ id }: { id: string }) {
  const d = campanhasDeExemplo() ? null : await lerListaCampanhas();
  const lista = d ? campanhasNoIndice(d.campanhas).filter((c) => c.origem?.id === id || c.destino?.id === id).sort((a, b) => b.inicio.localeCompare(a.inicio)).slice(0, 6) : [];
  if (!d || !lista.length) return null;
  return (
    <Vivo titulo="Últimas campanhas acompanhadas" pe={<Link href="/campanhas">Ver o calendário de campanhas</Link>}>
      <ul className="is-links">{lista.map((c) => <li key={c.slug}><Link href={`/campanhas/${c.slug}`}>{tituloCampanha(c, d.campanhas)}</Link></li>)}</ul>
    </Vivo>
  );
}

export async function ProximosEventos() {
  const agora = new Date();
  const itens = (await getSource().listEvents()).items.filter((e) => e.status === 'validado' && isUpcoming(e, agora)).sort((a, b) => a.startsAt.localeCompare(b.startsAt)).slice(0, 8);
  if (!itens.length) return null;
  return (
    <Vivo titulo="Próximos eventos do setor" pe={<Link href="/agenda">Ver a agenda completa</Link>}>
      <ul className="is-links">{itens.map((e) => <li key={e.slug}><Link href={`/agenda/${encodeURIComponent(e.slug)}`}>{e.title}</Link><span>{eventWhen(e)}</span></li>)}</ul>
    </Vivo>
  );
}

export async function QuemDirige({ id }: { id: string }) {
  const d = await lerExecutivos();
  if (!d || d === 'erro') return null;
  const itens = distribuido(d.items.filter((x) => executivoNoSitemap(x)), id, 8);
  if (!itens.length) return null;
  return (
    <Vivo titulo="Quem está à frente das empresas do setor" pe={<Link href="/executivos">Ver os executivos do setor</Link>}>
      <ul className="is-links">{itens.map((x) => <li key={x.id}><Link href={`/executivos/${x.id}`}>{x.nome}</Link><span>{x.cargo}, {x.empresa}</span></li>)}</ul>
    </Vivo>
  );
}
