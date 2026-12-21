'use client';
// Partes interativas do Market Data: pedido de alerta por par e calculadora de milhas. Tudo opcional; a página inteira funciona sem isto.
import Link from 'next/link';
import { useEffect, useState, type FormEvent } from 'react';

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
type Estado = 'idle' | 'enviando' | 'recebido' | 'muitos' | 'falha';

/** Alerta por par: guarda só e-mail, par, bônus mínimo opcional e o consentimento. Nada é enviado por enquanto (a primeira mensagem será a confirmação). */
export function AlertaPar({ slug, rotulo }: { slug: string; rotulo: string }) {
  const [estado, setEstado] = useState<Estado>('idle');
  const [erro, setErro] = useState<string | null>(null);
  const [pronto, setPronto] = useState(false);
  useEffect(() => setPronto(true), []);

  async function enviar(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const fd = new FormData(e.currentTarget);
    const email = String(fd.get('email') ?? '').trim();
    const minimoTxt = String(fd.get('minimo') ?? '').trim();
    if (!EMAIL.test(email) || email.length > 320) { setErro('Informe um e-mail válido.'); return; }
    if (fd.get('consentimento') !== 'on') { setErro('Marque o consentimento para pedir o aviso.'); return; }
    const minimo = minimoTxt ? Number(minimoTxt) : undefined;
    if (minimo !== undefined && (!Number.isInteger(minimo) || minimo < 1 || minimo > 500)) { setErro('O bônus mínimo deve ser um número inteiro entre 1 e 500.'); return; }
    setErro(null);
    if (String(fd.get('site') ?? '').trim() !== '') { setEstado('recebido'); return; }
    setEstado('enviando');
    try {
      const r = await fetch('/api/publico/alertas', {
        method: 'POST', headers: { 'content-type': 'application/json', accept: 'application/json' },
        body: JSON.stringify({ email, par: slug, ...(minimo ? { minimo } : {}), consentimento: true }),
      });
      setEstado(r.status === 202 ? 'recebido' : r.status === 429 ? 'muitos' : 'falha');
    } catch { setEstado('falha'); }
  }

  if (estado === 'recebido') {
    return <p role="status" className="mk-fonte" data-testid="alerta-recebido">Pedido registrado. O aviso por e-mail ainda não está ativo: quando começar, você recebe antes uma mensagem para confirmar.</p>;
  }
  return (
    <form onSubmit={enviar} noValidate className="mk-form" aria-label={`Avisar quando ${rotulo} voltar`} data-pronto={pronto ? '1' : undefined}>
      <h2 style={{ margin: 0, fontSize: 'var(--ln-text-lg)' }}>Guardar meu pedido de aviso</h2>
      <p className="mk-fonte" data-testid="alerta-sem-envio">O aviso por e-mail ainda não começou. Deixe seu pedido: antes do primeiro aviso, você recebe uma mensagem para confirmar.</p>
      {(estado === 'muitos' || estado === 'falha') && <div role="alert">{estado === 'muitos' ? 'Muitas tentativas desta rede. Tente mais tarde.' : 'Não conseguimos registrar agora. Tente de novo.'}</div>}
      <label>E-mail<input type="email" name="email" required autoComplete="email" maxLength={320} /></label>
      <label>Bônus mínimo, em % (opcional)<input type="number" name="minimo" inputMode="numeric" min={1} max={500} placeholder="ex.: 100" /></label>
      <div aria-hidden="true" style={{ position: 'absolute', left: '-10000px', width: 1, height: 1, overflow: 'hidden' }}>
        <label>Site (deixe em branco)<input type="text" name="site" tabIndex={-1} autoComplete="off" defaultValue="" /></label>
      </div>
      <label className="mk-check"><input type="checkbox" name="consentimento" required defaultChecked={false} /><span>Quero receber este aviso quando ele começar e li a <Link href="/privacidade" style={{ textDecoration: 'underline' }}>política de privacidade</Link>.</span></label>
      {erro ? <div role="alert">{erro}</div> : null}
      <div><button type="submit" className="mk-pilula" disabled={estado === 'enviando' || !pronto}>{estado === 'enviando' ? 'Enviando…' : 'Guardar pedido'}</button></div>
      <p className="mk-fonte">Guardamos só o e-mail, o par, o bônus mínimo e a data do consentimento. Para apagar, use o cancelamento na página da The Loyal.</p>
    </form>
  );
}

/** Calculadora: quantas milhas chegam com o bônus de agora. A paridade padrão é 1:1; quando o par tem paridade conferida, ela vem preenchida. */
export function CalculadoraMilhas({ bonus, destino }: { bonus: number; destino: string }) {
  const [pontos, setPontos] = useState('10000');
  const [b, setB] = useState(String(bonus));
  const p = Math.max(0, Number(pontos.replace(/\D/g, '')) || 0);
  const bn = Math.max(0, Math.min(1000, Number(b.replace(',', '.')) || 0));
  const milhas = Math.round(p * (1 + bn / 100));
  const fmt = (n: number) => n.toLocaleString('pt-BR');
  return (
    <section className="mk-calc" aria-label="Calculadora de milhas">
      <h2>Quantas milhas chegam</h2>
      <div className="mk-form">
        <label>Pontos a transferir<input type="text" inputMode="numeric" value={pontos} onChange={(e) => setPontos(e.target.value)} /></label>
        <label>Bônus, em %<input type="text" inputMode="decimal" value={b} onChange={(e) => setB(e.target.value)} /></label>
      </div>
      <p className="mk-calc-saida" aria-live="polite">
        <span><strong>{fmt(p)}</strong> pontos com <strong>{bn.toLocaleString('pt-BR')}%</strong> de bônus viram</span>
        <span><strong>{fmt(milhas)}</strong> milhas em {destino}.</span>
      </p>
      <p className="mk-fonte">Conta simples com paridade 1 para 1. Confira a paridade e as regras na página do programa antes de transferir.</p>
    </section>
  );
}
