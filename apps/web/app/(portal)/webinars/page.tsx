// LN 2027, Fase 4 (flag lnPatrocinio): lista de webinars, Próximos e Gravados. Desligada = 404.
import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { EstadoErro, EstadoVazio } from '@ln/ui';
import { TopoSecao } from '../_components/secao/Secao';
import { CartaoWebinar } from './_components/CartaoWebinar';
import { lerWebinars, totalWebinarsPublicos, webinarsLigados } from './_components/dados';
import { robotsDaLista } from '../_lib/lista-vazia';
import './webinars.css';

export const dynamic = 'force-dynamic';

export async function generateMetadata(): Promise<Metadata> {
  if (!webinarsLigados()) return { title: 'Página não encontrada' };
  return {
    title: 'Webinars sobre fidelidade e programas de pontos',
    description: 'Webinars gratuitos da LoyaltyNews sobre programas de fidelidade, pontos e milhas: próximas transmissões e gravações.',
    alternates: { canonical: '/webinars' },
    // Sem webinar publicado: fora do índice até a redação publicar o primeiro.
    ...robotsDaLista(await totalWebinarsPublicos()),
  };
}

const LEAD = 'Conversas gratuitas sobre programas de fidelidade, pontos e milhas. Inscreva-se sem precisar de conta.';

export default async function WebinarsPage() {
  if (!webinarsLigados()) notFound();
  const d = await lerWebinars();
  if (!d) {
    return (
      <div data-estilo="ln" className="lnk-tela pes">
        <TopoSecao titulo="Webinars" lead={LEAD} trilha={[{ label: 'Webinars' }]} />
        <EstadoErro href="/webinars">Não foi possível carregar os webinars agora. Tente de novo em instantes.</EstadoErro>
      </div>
    );
  }
  return (
    <div data-estilo="ln" className="lnk-tela pes">
      <TopoSecao titulo="Webinars" lead={LEAD} trilha={[{ label: 'Webinars' }]} />
      {/* sem nenhum webinar, as duas seções vazias ficam lado a lado */}
      <div className={d.proximos.length || d.gravados.length ? 'lnw' : 'lnw is-vazio'}>
      <section aria-labelledby="lnw-proximos">
        <h2 id="lnw-proximos" className="lnw-secao">Próximos</h2>
        {d.proximos.length ? (
          <div className="lnw-grade">{d.proximos.map((w) => <CartaoWebinar key={w.slug} w={w} />)}</div>
        ) : (
          <EstadoVazio icone="calendar-days" titulo="Nenhum webinar agendado agora">Os próximos encontros aparecem aqui assim que a data for confirmada.</EstadoVazio>
        )}
      </section>
      <section aria-labelledby="lnw-gravados">
        <h2 id="lnw-gravados" className="lnw-secao">Gravados</h2>
        {d.gravados.length ? (
          <div className="lnw-grade">{d.gravados.map((w) => <CartaoWebinar key={w.slug} w={w} />)}</div>
        ) : (
          <EstadoVazio icone="presentation" titulo="Ainda não há gravações">Depois de cada webinar, a gravação fica disponível aqui.</EstadoVazio>
        )}
      </section>
      </div>
    </div>
  );
}
