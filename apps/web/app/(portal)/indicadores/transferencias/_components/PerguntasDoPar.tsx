import { Painel } from '@ln/ui';
import type { TextosDoPar } from '../../../_lib/seo-textos';

/** Perguntas que o leitor faz antes de transferir, respondidas só com os números desta página. */
export function PerguntasDoPar({ perguntas }: { perguntas: TextosDoPar['perguntas'] }) {
  if (!perguntas.length) return null;
  return (
    <Painel titulo="Perguntas frequentes" id="perguntas" icone="info">
      <div className="lnk-pilha" style={{ gap: 16 }}>
        {perguntas.map((x) => (
          <section key={x.p} className="lnk-secao">
            <h3>{x.p}</h3>
            <p style={{ margin: 0 }}>{x.r}</p>
          </section>
        ))}
      </div>
    </Painel>
  );
}
