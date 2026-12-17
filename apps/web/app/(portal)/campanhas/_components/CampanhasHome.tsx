// Bloco "Campanhas ativas" da home (LN-2.11): compacto, até 4 itens e o link para o calendário. Só aparece com /campanhas ligado.
import Link from 'next/link';
import { abaDe, ordenar } from '@/lib/ln/campanhas';
import { lerListaCampanhas } from '../../_lib/campanhas-ln';
import { ListaCampanhas } from './Campanhas';

export async function CampanhasHome({ estilo }: { estilo?: React.CSSProperties }) {
  const d = await lerListaCampanhas();
  if (!d) return null;
  const ativas = ordenar('ativas', d.campanhas.filter((c) => abaDe(c.status) === 'ativas')).slice(0, 4);
  return (
    <section className="pt-panel" style={estilo} aria-labelledby="home-campanhas" data-estilo="ln">
      <h2 id="home-campanhas" className="pt-panel-title">Campanhas ativas</h2>
      {ativas.length ? <ListaCampanhas campanhas={ativas} compacto /> : <p className="pt-meta">Nenhuma campanha ativa agora.</p>}
      <Link href="/campanhas" className="pt-more">Ver calendário</Link>
    </section>
  );
}
