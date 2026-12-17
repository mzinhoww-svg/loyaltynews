// Bloco #interesse da vitrine /pro. Hoje só aponta para a The Loyal (se a inscrição estiver aberta) ou para o e-mail da equipe.
// A frente das Fases 4 e 5 troca este bloco pelo formulário da lista de interesse (ln_leads), com consentimento próprio.
import { Icone } from '@ln/ui';
import { CONTATO_EMAIL } from '../../_lib/contato';

const MAILTO_INTERESSE = `mailto:${CONTATO_EMAIL}?subject=${encodeURIComponent('Quero saber dos produtos LoyaltyNews Pro')}`;

export function ProInteresse({ theLoyalAberta }: { theLoyalAberta: boolean }) {
  return (
    <section id="interesse" className="lnpro-interesse" aria-labelledby="interesse-titulo">
      <span className="lnk-circulo" aria-hidden="true"><Icone nome="bell-ring" tamanho={18} /></span>
      <div className="lnpro-interesse__texto">
        <h2 id="interesse-titulo" className="lnpro-h2">Quer ser avisado quando chegarem os próximos produtos Pro?</h2>
        {theLoyalAberta ? (
          <p>Assine a The Loyal: os lançamentos do LoyaltyNews Pro saem primeiro por lá.</p>
        ) : (
          <p>Escreva para a equipe e avisamos você quando cada produto entrar no ar.</p>
        )}
      </div>
      {theLoyalAberta ? (
        <a className="lnk-btn lnk-btn--acao" href="/the-loyal" data-ln-evento="pro_produto_clicado" data-ln-props='{"produto":"newsletter"}'>
          Assinar a The Loyal <Icone nome="arrow-right" tamanho={16} />
        </a>
      ) : (
        <a className="lnk-btn lnk-btn--acao" href={MAILTO_INTERESSE}>
          <Icone nome="mail" tamanho={16} />Escrever para a equipe
        </a>
      )}
    </section>
  );
}
