'use client';

// Uma fonte da Fábrica por linha (DP-51); observação e revisão dos termos ficam recolhidas. As ações rodam NO LUGAR (useActionState sobre server action, sem navegar): a lista não recarrega, a
// rolagem e o foco ficam, e a mensagem de sucesso ou erro aparece no próprio card. O estado exibido é o da última resposta do Backend.
import { useActionState, useEffect, useRef } from 'react';
import type { FonteFabrica, ResultadoCartao } from '@/lib/studio/fabrica-fontes';
import { acaoDoCartaoAction } from './actions';
import { dataHoraBrasilia } from '@/lib/studio/datas';

export function CartaoFonte({ inicial, podeHabilitar, podeRevisar, ehAdmin }: { inicial: FonteFabrica; podeHabilitar: boolean; podeRevisar: boolean; ehAdmin: boolean }) {
  const [recente, agir, ocupado] = useActionState<ResultadoCartao | null, FormData>(acaoDoCartaoAction, null);
  // a resposta mais recente traz a fonte já atualizada e a mensagem do card; sem resposta, vale o que a página carregou
  const f = recente?.fonte ?? inicial;
  const mensagemRef = useRef<HTMLDivElement>(null);

  // cada resposta nova: o foco vai para a mensagem do card (sem rolar a página), para a pessoa e o leitor de tela perceberem o resultado
  useEffect(() => {
    if (recente) mensagemRef.current?.focus({ preventScroll: true });
  }, [recente]);

  const exibida = f.habilitada ? 'habilitada' : 'desabilitada';
  const temAviso = f.riscos.length > 0;

  const idForm = `alternar-${f.id}`; // aviso e observação ficam fora do formulário na tela e entram nele pelo atributo form
  return (
    <section className="st-fonte" aria-label={f.nome} data-fabrica-fonte={f.id} data-habilitada={f.habilitada ? 'sim' : 'nao'} aria-busy={ocupado}>
      <div className="st-item">
        <div className="st-item__texto">
          <h2>{f.nome}</h2>
          <p className="st-hint">
            <strong data-estado>{exibida}</strong> · {f.host} · {f.kind} · {f.editorias.join(', ')} · pesquisada por {f.pesquisa.pesquisadoPor ?? 'desconhecido'}{f.elegivel ? '' : ' · inelegível'}
          </p>
        </div>
        <form id={idForm} action={agir} aria-label={`Habilitar ou desabilitar ${f.nome}`} className="st-actions">
          <input type="hidden" name="acao" value="alternar" />
          <input type="hidden" name="sourceId" value={f.id} />
          {podeHabilitar && !f.habilitada ? (
            <button className="st-btn" type="submit" name="op" value="habilitar" disabled={ocupado} aria-label={`Habilitar ${f.nome}`}>
              {ocupado ? 'Habilitando…' : 'Habilitar'}
            </button>
          ) : null}
          {podeRevisar && f.habilitada ? (
            <button className="st-btn danger" type="submit" name="op" value="desabilitar" disabled={ocupado} aria-label={`Desabilitar ${f.nome}`}>
              {ocupado ? 'Desabilitando…' : 'Desabilitar'}
            </button>
          ) : null}
        </form>
      </div>
      {f.acesso === 'via-provedor' ? (
        <p className="st-hint" role="note" data-acesso="via-provedor">
          {/* Risco aceito pelo proprietário: DP-31/DP-32. */}
          <strong>Acesso via provedor</strong> (risco aceito pelo proprietário): a página é lida por um serviço de extração, não pela coleta direta.
        </p>
      ) : null}
      {temAviso ? (
        <div className="st-alert st-fonte__aviso">
          <p role="note" data-aviso-seguranca>
            <strong>Aviso de segurança:</strong> {f.riscos.join('; ')}. {ehAdmin ? 'Você decide, mas precisa confirmar para habilitar.' : 'Só um administrador pode habilitar esta fonte.'}
          </p>
          {podeHabilitar && !f.habilitada && ehAdmin ? (
            <label>
              <input type="checkbox" name="confirmarRisco" form={idForm} />
              <span>Entendi o aviso de segurança ({f.riscos.join('; ')}) e quero habilitar mesmo assim</span>
            </label>
          ) : null}
        </div>
      ) : null}

      {recente ? (
        <div ref={mensagemRef} tabIndex={-1} className={`st-alert ${recente.ok ? 'ok' : 'err'}`} role={recente.ok ? 'status' : 'alert'} data-cartao-msg>
          {recente.mensagem}
        </div>
      ) : (
        <div ref={mensagemRef} tabIndex={-1} aria-live="polite" />
      )}

      <div className="st-fonte__mais">
      <details>
        <summary>Detalhes e observação</summary>
        <div className="st-campos">
          <p className="st-hint">
            Termos {f.termsStatus} · URL {f.urlVerificada ? 'verificada' : 'não verificada'} · paywall {f.paywall} · {f.elegivel ? 'elegível' : `inelegível (${f.motivosInelegivel.join('; ')})`}.
            {f.pesquisa.trechoTermos ? ` Trecho dos termos pesquisado: “${f.pesquisa.trechoTermos}”` : ''}
          </p>
          <div className="st-field">
            <label htmlFor={`obs-${f.id}`}>Observação (opcional, sem mínimo de caracteres)</label>
            <textarea id={`obs-${f.id}`} name="observacao" form={idForm} rows={2} maxLength={2000} />
            <span className="st-hint">Fica registrada junto com quem habilitou e quando.</span>
          </div>
        </div>
      </details>
      {podeRevisar ? (
        <details>
          <summary>Registrar revisão dos termos (formal, opcional)</summary>
          <form action={agir} aria-label={`Revisar ${f.nome}`}>
            <input type="hidden" name="acao" value="revisar" />
            <input type="hidden" name="sourceId" value={f.id} />
            <p className="st-hint">Revisão formal por revisor independente do pesquisador. O administrador não precisa dela para habilitar.</p>
            <div className="st-field">
              <label htmlFor={`termos-${f.id}`}>Termos</label>
              <select id={`termos-${f.id}`} name="termos" defaultValue="approved">
                <option value="approved">Aprovados</option>
                <option value="denied">Negados</option>
              </select>
            </div>
            <div className="st-field">
              <label htmlFor={`nota-${f.id}`}>O que foi conferido nos termos oficiais (na revisão formal, mínimo 20 caracteres)</label>
              <input id={`nota-${f.id}`} name="nota" type="text" />
            </div>
            <div className="st-field">
              <label>
                <input type="checkbox" name="urlVerificada" /> URL verificada
              </label>
              <label>
                <input type="checkbox" name="robots" /> robots.txt conferido
              </label>
            </div>
            <div className="st-field">
              <label htmlFor={`paywall-${f.id}`}>Paywall / login</label>
              <select id={`paywall-${f.id}`} name="paywall" defaultValue="none">
                <option value="none">Nenhum</option>
                <option value="login">Exige login</option>
                <option value="metered">Limite de leituras</option>
              </select>
            </div>
            <button className="st-btn" type="submit" disabled={ocupado}>
              {ocupado ? 'Registrando…' : 'Registrar revisão'}
            </button>
          </form>
        </details>
      ) : null}
      {f.revisao ? (
        <p className="st-hint" data-revisao>
          {f.revisao.direta ? 'Habilitação direta' : 'Última revisão'}: {f.revisao.revisor} em {dataHoraBrasilia(f.revisao.em)} ({f.revisao.termos}){f.revisao.vencida ? '. Vencida: a definição da fonte mudou' : ''}.
        </p>
      ) : (
        <p className="st-hint">Sem revisão registrada.</p>
      )}
      </div>
    </section>
  );
}
