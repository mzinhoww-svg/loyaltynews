// Bloco #interesse da vitrine /pro: formulário da lista de interesse (ln_leads, origem pro_interesse), que funciona sem a Conta LN.
// Com a The Loyal aberta, o bloco também aponta para a inscrição da newsletter.
import { Icone } from '@ln/ui';
import { ProInteresseForm } from './ProInteresseForm';

export function ProInteresse({ theLoyalAberta }: { theLoyalAberta: boolean }) {
  return (
    <section id="interesse" className="lnpro-interesse" aria-labelledby="interesse-titulo">
      <span className="lnk-circulo" aria-hidden="true"><Icone nome="bell-ring" tamanho={18} /></span>
      <div className="lnpro-interesse__texto">
        <h2 id="interesse-titulo" className="lnpro-h2">Quer ser avisado quando chegarem os próximos produtos Pro?</h2>
        <p>Deixe seu contato e o que mais interessa. Avisamos quando cada produto entrar no ar.</p>
        {theLoyalAberta ? (
          <p>
            Os lançamentos também saem primeiro na{' '}
            <a href="/the-loyal" data-ln-evento="pro_produto_clicado" data-ln-props='{"produto":"newsletter"}'>The Loyal</a>.
          </p>
        ) : null}
      </div>
      <ProInteresseForm titulo="Entrar na lista do LN Pro" />
    </section>
  );
}
