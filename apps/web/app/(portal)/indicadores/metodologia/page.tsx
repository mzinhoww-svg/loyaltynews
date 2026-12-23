import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { TopoSecao } from '../../_components/secao/Secao';
import { PaginaLd } from '../../_components/PaginaLd';
import { marketDataAtivo } from '@/lib/campanhas-publicas';

export const dynamic = 'force-dynamic';
export const metadata: Metadata = {
  title: 'Metodologia do Market Data',
  description: 'Como o Loyalty Market Data conta campanhas, compara bônus e decide quando um indicador pode ser publicado.',
  alternates: { canonical: '/indicadores/metodologia' },
};

export default function MetodologiaPage() {
  if (!marketDataAtivo()) notFound();
  return (
    <>
      <PaginaLd nome="Metodologia do Market Data" path="/indicadores/metodologia" trilha={[{ label: 'Market Data', href: '/indicadores' }, { label: 'Metodologia' }]} />
      <div className="lnk-tela dd-tela">
        <TopoSecao titulo="Metodologia do Market Data" lead="O que contamos, o que deixamos de fora e quando um número pode aparecer." trilha={[{ label: 'Market Data', href: '/indicadores' }, { label: 'Metodologia' }]} />
        <div className="dd-metodo">
          <section>
            <h2>O que é uma campanha</h2>
            <p>Uma campanha é uma oferta de transferência bonificada entre dois programas, com bônus e prazo. Lembretes da mesma oferta contam uma vez só: o mesmo bônus visto em até 6 dias é a mesma campanha. Resumos, comparativos e ofertas sem percentual não entram na contagem.</p>
          </section>
          <section>
            <h2>Como lemos o momento</h2>
            <p>O bônus de agora é comparado com o menor, a média e o maior bônus do mesmo par nos últimos 12 meses. O veredito sai dessa comparação: recorde, bom momento, na média ou melhor esperar. Com menos de 3 campanhas no par, dizemos que o histórico ainda é curto e não estimamos nada.</p>
          </section>
          <section>
            <h2>Quando costuma voltar</h2>
            <p>Vem da mediana do intervalo entre campanhas do próprio par nos últimos 24 meses e só aparece com 3 ou mais campanhas. É uma faixa de chance, nunca uma promessa.</p>
          </section>
          <section>
            <h2>Fonte e data</h2>
            <p>Todo número traz a data da última atualização e o link de onde saiu. O índice de agressividade só é publicado depois de 4 semanas de observação e 28 dias do coletor no ar.</p>
          </section>
          <section>
            <h2>O que não fazemos</h2>
            <p>Não vendemos posição nem aceitamos pagamento para mudar um veredito. Dados estimados aparecem como faixa, nunca como valor exato. Se você achar um erro, <Link href="/contato">fale com a redação</Link>.</p>
          </section>
        </div>
      </div>
    </>
  );
}
