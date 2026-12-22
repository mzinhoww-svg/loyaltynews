'use client';

// Link do assinante (área do cliente do piloto). Gerar e revogar rodam NO LUGAR (useActionState): o endereço com o token aparece uma
// única vez, aqui, e não entra em URL nem em aviso de redirecionamento. O banco guarda só a impressão do token.
import { useActionState, useEffect, useRef } from 'react';
import { acessoClienteAction, type ResultadoAcesso } from './actions';

interface Situacao { criadoEm: string; expiraEm: string; ultimoUsoEm?: string | null; vencido?: boolean }
const dia = (iso: string) => iso.slice(0, 10).split('-').reverse().join('/');

export function AcessoCliente({ id, nome, inicial, ligado, ativo }: { id: string; nome: string; inicial: Situacao | null; ligado: boolean; ativo: boolean }) {
  const [recente, agir, ocupado] = useActionState<ResultadoAcesso | null, FormData>(acessoClienteAction, null);
  const acesso: Situacao | null = recente?.ok && recente.acesso !== undefined ? recente.acesso : inicial;
  const mensagemRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (recente) mensagemRef.current?.focus({ preventScroll: true });
  }, [recente]);

  return (
    <section className="st-card" aria-label="Acesso do assinante" aria-busy={ocupado} data-acesso-assinante>
      <h2>Acesso do assinante</h2>
      <p className="st-hint">
        Um endereço só de {nome}, para ler o briefing da semana e os painéis sem login. Só um link vale por vez: gerar outro corta o anterior.
      </p>
      {!ligado ? <p className="st-alert" role="note">A área do assinante está desligada: o link pode ser gerado, mas só abre depois que ela for ligada.</p> : null}
      {!ativo ? <p className="st-alert" role="note">Cliente pausado: o link não abre enquanto a situação for pausado.</p> : null}
      <p data-acesso-situacao>
        {!acesso ? 'Nenhum link em vigor.' : acesso.vencido
          ? `Link vencido em ${dia(acesso.expiraEm)}.`
          : `Link em vigor, gerado em ${dia(acesso.criadoEm)}, vale até ${dia(acesso.expiraEm)}. ${acesso.ultimoUsoEm ? `Último acesso em ${dia(acesso.ultimoUsoEm)}.` : 'Ainda não foi aberto.'}`}
      </p>
      {recente ? (
        <div ref={mensagemRef} tabIndex={-1} className={`st-alert ${recente.ok ? 'ok' : 'err'}`} role={recente.ok ? 'status' : 'alert'}>
          {recente.mensagem}
          {recente.link ? (
            <div className="st-field">
              <label htmlFor={`link-${id}`}>Endereço para enviar ao cliente</label>
              <input id={`link-${id}`} type="text" readOnly value={recente.link} onFocus={(e) => e.currentTarget.select()} style={{ width: '100%' }} />
            </div>
          ) : null}
        </div>
      ) : (
        <div ref={mensagemRef} tabIndex={-1} aria-live="polite" />
      )}
      <form action={agir} aria-label={`Link de acesso de ${nome}`}>
        <input type="hidden" name="id" value={id} />
        <label>Validade (dias) <input name="dias" type="number" min={1} max={366} defaultValue={90} required style={{ width: 90 }} /></label>
        <div className="st-actions">
          <button className="st-btn" type="submit" name="op" value="gerar" disabled={ocupado}>{acesso ? 'Gerar link novo' : 'Gerar link'}</button>
          {acesso && !acesso.vencido ? <button className="st-btn danger" type="submit" name="op" value="revogar" disabled={ocupado}>Revogar link</button> : null}
        </div>
      </form>
    </section>
  );
}
