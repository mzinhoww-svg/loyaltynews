// Faixa de lançamento do Anuário das Campanhas de Fidelidade 2026 na primeira página: capa, chamada e botão para /anuario-2026.
// Só aparece com o estudo publicado no Studio (o mesmo que abre a página); sem ele a faixa some e a capa não aponta para um 404.
import Image from 'next/image';
import Link from 'next/link';
import { lerEstudos } from '../pro/estudos/_lib/dados';

const SLUG_ANUARIO = 'anuario-campanhas-fidelidade-2026';

export async function FaixaAnuario() {
  const estudos = await lerEstudos();
  if (!estudos?.some((e) => e.slug === SLUG_ANUARIO)) return null;
  return (
    <aside className="fx-anu" aria-labelledby="faixa-anuario" data-testid="faixa-anuario">
      <Link href="/anuario-2026" className="fx-anu__link">
        <Image src="/anuario-2026/capa.webp" alt="" width={827} height={1170} sizes="64px" className="fx-anu__capa" />
        <span className="fx-anu__texto">
          <span className="fx-anu__olho">Lançamento · download gratuito</span>
          <strong id="faixa-anuario" className="fx-anu__titulo">Anuário das Campanhas de Fidelidade 2026</strong>
          <span className="fx-anu__apoio">Cinco anos de campanhas de pontos e milhas: 8.274 campanhas medidas em 63 páginas, com oito direções para 2027.</span>
        </span>
        <span className="ln-btn ln-btn--primary fx-anu__botao">Baixar o anuário</span>
      </Link>
    </aside>
  );
}
