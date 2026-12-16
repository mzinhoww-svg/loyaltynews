'use client';

import { Button, Input } from '@ln/ui';
import Link from 'next/link';
import { useEffect, useRef, useState, type FormEvent } from 'react';

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const CHECK = { width: 24, height: 24, margin: 0, flex: 'none' } as const;
type Estado = 'idle' | 'enviando' | 'recebido' | 'muitos' | 'falha';

/**
 * Inscrição na The Loyal (DP-132). Envia do navegador para a rota pública (mesma origem, limite por IP do Backend). Nada é enviado ao
 * leitor por enquanto: quando a primeira edição sair, ele recebe antes um e-mail para confirmar. Honeypot `site`, sem CAPTCHA de terceiros.
 */
/** `compacto`: versão do bloco da matéria (só e-mail e consentimento, sem moldura própria). */
export function TheLoyalForm({ compacto = false }: { compacto?: boolean } = {}) {
  const [estado, setEstado] = useState<Estado>('idle');
  const [erro, setErro] = useState<string | null>(null);
  const [pronto, setPronto] = useState(false);
  const avisoRef = useRef<HTMLDivElement>(null);
  useEffect(() => setPronto(true), []);
  useEffect(() => { if (estado !== 'idle' && estado !== 'enviando') avisoRef.current?.focus(); }, [estado]);

  async function enviar(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const fd = new FormData(e.currentTarget);
    const email = String(fd.get('email') ?? '').trim();
    const nome = String(fd.get('nome') ?? '').trim();
    if (!EMAIL.test(email) || email.length > 320) { setErro('Informe um e-mail válido.'); return; }
    if (fd.get('consentimento') !== 'on') { setErro('Marque o consentimento para assinar.'); return; }
    setErro(null);
    if (String(fd.get('site') ?? '').trim() !== '') { setEstado('recebido'); return; }
    setEstado('enviando');
    try {
      const r = await fetch('/api/publico/the-loyal', {
        method: 'POST',
        headers: { 'content-type': 'application/json', accept: 'application/json' },
        body: JSON.stringify({ email, ...(nome ? { nome } : {}), consentimento: true }),
      });
      setEstado(r.status === 202 ? 'recebido' : r.status === 429 ? 'muitos' : 'falha');
    } catch {
      setEstado('falha');
    }
  }

  if (estado === 'recebido') {
    return (
      <div className={compacto ? 'pt-loyal-compacto' : 'pt-panel'} role="status" tabIndex={-1} ref={avisoRef} data-testid="the-loyal-recebido">
        <h3 style={{ marginTop: 0 }}>Inscrição recebida</h3>
        <p>Obrigado. A The Loyal ainda não começou a circular: quando a primeira edição sair, você recebe antes um e-mail para confirmar a inscrição.</p>
      </div>
    );
  }
  const enviando = estado === 'enviando';
  return (
    <form onSubmit={enviar} noValidate className={compacto ? 'pt-loyal-compacto' : 'pt-panel'} data-testid="the-loyal-form" data-pronto={pronto ? '1' : undefined} style={{ maxWidth: 520, display: 'grid', gap: 12 }}>
      {(estado === 'muitos' || estado === 'falha') && (
        <div role="alert" tabIndex={-1} ref={avisoRef}>
          {estado === 'muitos' ? 'Muitas tentativas desta rede em pouco tempo. Tente novamente mais tarde.' : 'Não conseguimos registrar agora. Tente de novo em instantes.'}
        </div>
      )}
      {!compacto && <Input label="Nome (opcional)" name="nome" autoComplete="name" maxLength={120} />}
      <Input label="E-mail" name="email" type="email" required autoComplete="email" maxLength={320} error={erro ?? undefined} />
      <div aria-hidden="true" style={{ position: 'absolute', left: '-10000px', width: 1, height: 1, overflow: 'hidden' }}>
        <label>Site (deixe em branco)<input type="text" name="site" tabIndex={-1} autoComplete="off" defaultValue="" /></label>
      </div>
      <label style={{ display: 'flex', gap: 8, alignItems: 'center', minHeight: 44 }}>
        <input type="checkbox" name="consentimento" required style={CHECK} defaultChecked={false} />
        <span>Quero receber a The Loyal no e-mail informado e li a <Link href="/privacidade" style={{ textDecoration: 'underline' }}>política de privacidade</Link>.</span>
      </label>
      <div><Button type="submit" variant="primary" disabled={enviando || !pronto} aria-busy={enviando || undefined}>{enviando ? 'Enviando…' : 'Assinar gratuitamente'}</Button></div>
      {compacto ? (
        <p className="pt-meta" style={{ margin: 0 }}>Guardamos só o e-mail e a data do consentimento. A primeira mensagem será um pedido de confirmação.</p>
      ) : <p className="pt-meta" style={{ margin: 0 }}>Guardamos só o e-mail, o nome se você informar e a data do consentimento. Nada é enviado por enquanto; a primeira mensagem será um pedido de confirmação. Para sair a qualquer momento, use o descadastro abaixo.</p>}
    </form>
  );
}

/** Descadastro: apaga a inscrição do e-mail informado. A resposta é sempre a mesma, para não revelar quem está inscrito. */
export function TheLoyalCancelar() {
  const [feito, setFeito] = useState(false);
  async function enviar(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const email = String(new FormData(e.currentTarget).get('email') ?? '').trim();
    if (!EMAIL.test(email)) return;
    try {
      await fetch('/api/publico/the-loyal/cancelar', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ email }) });
    } finally {
      setFeito(true);
    }
  }
  if (feito) return <p role="status" className="pt-meta">Pronto. Se o e-mail estava inscrito, a inscrição foi apagada.</p>;
  return (
    <form onSubmit={enviar} noValidate style={{ maxWidth: 520, display: 'grid', gap: 8 }} aria-label="Cancelar inscrição">
      <Input label="E-mail para cancelar a inscrição" name="email" type="email" autoComplete="email" maxLength={320} />
      <div><Button type="submit" variant="secondary">Cancelar inscrição</Button></div>
    </form>
  );
}
