'use client';

// Formulário de edição por seções com rascunho salvo sozinho: 1,5 s depois da última digitação, o formulário inteiro vai para a
// ação do servidor. O estado ("Salvando…", "Rascunho salvo às 10:42", erro) é anunciado por aria-live. Sem JS, o botão salva.
import { useRef, useState, useTransition, type ReactNode } from 'react';

export function FormularioPrograma({ id, salvar, salvarESair, children, somenteLeitura }: {
  id: string;
  salvar: (fd: FormData) => Promise<{ ok: boolean; mensagem: string }>;
  salvarESair: (fd: FormData) => Promise<void>;
  children: ReactNode;
  somenteLeitura?: boolean;
}) {
  const form = useRef<HTMLFormElement>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [estado, setEstado] = useState<{ ok: boolean; mensagem: string } | null>(null);
  const [pendente, iniciar] = useTransition();

  const agendar = () => {
    if (somenteLeitura) return;
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(() => {
      if (!form.current) return;
      const fd = new FormData(form.current);
      iniciar(async () => setEstado(await salvar(fd)));
    }, 1500);
  };

  return (
    <form ref={form} action={salvarESair} onInput={agendar} onChange={agendar} className="lnk-form" aria-describedby="estado-rascunho">
      <input type="hidden" name="id" value={id} />
      <fieldset disabled={somenteLeitura} style={{ border: 0, padding: 0, margin: 0, display: 'grid', gap: 16 }}>{children}</fieldset>
      <div className="lnk-barra-acoes">
        <p id="estado-rascunho" role="status" aria-live="polite" className="lnk-ajuda" style={{ margin: 0, color: estado && !estado.ok ? 'var(--erro)' : undefined }}>
          {somenteLeitura ? 'Somente leitura para o seu papel ou enquanto está em revisão.' : pendente ? 'Salvando…' : estado ? estado.mensagem : 'O rascunho é salvo sozinho enquanto você escreve.'}
        </p>
        {somenteLeitura ? null : <button type="submit" className="lnk-btn lnk-btn--quieto">Salvar rascunho</button>}
      </div>
    </form>
  );
}
