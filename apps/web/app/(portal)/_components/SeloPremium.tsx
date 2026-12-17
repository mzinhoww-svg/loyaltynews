// Selo "Premium · aberto por enquanto" (LN Pro). Uma peça só para todas as telas Pro; o texto segue o resultado de acessoPremium().
import { Icone } from '@ln/ui';
import { RECURSOS_PREMIUM, acessoPremium, type RecursoPremium } from '@/lib/ln/acesso-premium';
import './selo-premium.css';

export function SeloPremium({ recurso, compacto = false }: { recurso: RecursoPremium; compacto?: boolean }) {
  const a = acessoPremium(recurso);
  const rotulo = RECURSOS_PREMIUM[recurso].rotulo;
  return (
    <a className={`lnpro-selo${compacto ? ' is-compacto' : ''}`} href="/pro" title={`${rotulo}: recurso do LN Pro${a.motivo === 'aberto' ? ', aberto para todos por enquanto' : ''}.`}>
      <Icone nome="star" tamanho={14} />Pro{a.motivo === 'aberto' && !compacto ? <small>· aberto por enquanto</small> : null}
    </a>
  );
}
