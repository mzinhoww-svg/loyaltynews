// LN 2027 (flag lnContaCabecalho, 17/12/2026): o acesso à Conta LN entra no cabeçalho do portal só com as DUAS flags,
// a da alternativa e a da própria conta (sem lnConta, /conta/entrar responde 404 e o link não pode aparecer).
import { runtimeFlags } from '../runtime-flags';

export function contaNoCabecalho(): boolean {
  const f = runtimeFlags();
  return f.lnContaCabecalho === true && f.lnConta === true;
}
