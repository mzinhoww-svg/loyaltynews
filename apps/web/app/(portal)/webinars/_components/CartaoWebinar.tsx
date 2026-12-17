// Cartão do webinar na lista: data e hora de Brasília, status e, quando há patrocinador, logo da marca e selo "Patrocinado".
import { Selo, SeloLogo } from '@ln/ui';
import { ROTULO_STATUS, dataHora, duracao, logoDoPatrocinador, type WebinarPublico } from './dados';

export function CartaoWebinar({ w }: { w: WebinarPublico }) {
  return (
    <article className="lnw-cartao">
      <div className="lnw-cartao__topo">
        <span className={`lnw-status is-${w.status}`}>{ROTULO_STATUS[w.status]}</span>
        {w.patrocinador ? <Selo tipo="patrocinado" /> : null}
      </div>
      <h3 className="lnw-cartao__titulo"><a href={`/webinars/${w.slug}`}>{w.titulo}</a></h3>
      <p className="lnw-cartao__quando"><time dateTime={w.inicio}>{dataHora(w.inicio)}</time> · {duracao(w.duracaoMin)}</p>
      {w.patrocinador ? (
        <p className="lnw-patrocinio">
          <SeloLogo nome={w.patrocinador.nome} src={logoDoPatrocinador(w.patrocinador)} />
          <span>Patrocínio de <strong>{w.patrocinador.nome}</strong></span>
        </p>
      ) : null}
    </article>
  );
}
