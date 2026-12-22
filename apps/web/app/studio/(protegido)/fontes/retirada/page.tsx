import type { Metadata } from 'next';
import Link from 'next/link';
import { MOTIVO_MAX, MOTIVO_MIN, PAPEIS_RETIRADA } from '@/lib/studio/retirada-view';
import { requireStudio } from '../../../_lib/guard';
import { Flash } from '../../../_components/Flash';
import { Seta } from '../../../_components/Seta';
import { retirarColetadoAction, simularRetiradaAction } from './actions';

export const metadata: Metadata = { title: 'Retirar item coletado' };
export const dynamic = 'force-dynamic';

export default async function RetiradaPage({ searchParams }: { searchParams: Promise<{ alvo?: string; valor?: string; simulado?: string; tipo?: string; aviso?: string }> }) {
  await requireStudio(PAPEIS_RETIRADA);
  const b = await searchParams;
  const alvo = b.alvo === 'url' ? 'url' : 'fonte';
  const valor = (b.valor ?? '').slice(0, 2048);
  const simulado = Number(b.simulado);
  const confirmando = Number.isInteger(simulado) && simulado > 0 && valor !== '';
  return (
    <>
      <h1>Retirar item coletado</h1>
      <p>
        <Link href="/studio/fontes">
          <Seta direcao="esquerda" /> Voltar ao Banco de fontes
        </Link>
      </p>
      <p>
        Atende pedido de retirada de conteúdo coletado: apaga o texto, o título e os links dos itens que estão <strong>só na caixa de pautas</strong>, de uma fonte
        inteira ou de um endereço. Ficam o endereço, as datas e a impressão digital, que bastam para não coletar a mesma página de novo. Matéria já redigida ou
        publicada não é tocada: para ela, use a despublicação em Publicações ou o fluxo de correção. Só editor-chefe e admin; cada retirada fica na auditoria, com quem
        pediu e o motivo.
      </p>
      <Flash tipo={b.tipo} aviso={b.aviso} />
      {confirmando ? (
        <section className="st-card" aria-labelledby="h-confirmar-retirada" data-retirada="confirmar">
          <h2 id="h-confirmar-retirada">Confirmar a retirada?</h2>
          <p>
            {simulado} item(ns) {alvo === 'fonte' ? `da fonte ${valor}` : `do endereço ${valor}`} vão ficar sem texto, título e links. Não há como desfazer.
          </p>
          <form action={retirarColetadoAction} aria-label="Retirar os itens coletados">
            <input type="hidden" name="alvo" value={alvo} />
            <input type="hidden" name="valor" value={valor} />
            <div className="st-field">
              <label htmlFor="motivo-retirada">Motivo da retirada</label>
              <textarea id="motivo-retirada" name="motivo" rows={3} maxLength={MOTIVO_MAX} aria-describedby="dica-motivo-retirada" style={{ minHeight: 80 }} />
              <span id="dica-motivo-retirada" className="st-hint">
                Obrigatório, de {MOTIVO_MIN} a {MOTIVO_MAX} caracteres. Vai para a auditoria: não escreva dado pessoal nem segredo.
              </span>
            </div>
            <div className="st-field">
              <label>
                <input type="checkbox" name="confirmo" value="sim" /> Confirmo a retirada destes itens
              </label>
            </div>
            <div className="st-actions">
              <a className="st-btn sec" href="/studio/fontes/retirada">
                Cancelar
              </a>
              <button className="st-btn danger" type="submit">
                Retirar
              </button>
            </div>
          </form>
        </section>
      ) : (
        <form className="st-card" action={simularRetiradaAction} aria-label="Simular a retirada" data-retirada="simular">
          <div className="st-field">
            <label htmlFor="alvo-retirada">Retirar por</label>
            <select id="alvo-retirada" name="alvo" defaultValue={alvo}>
              <option value="fonte">Fonte (id do cadastro)</option>
              <option value="url">Endereço (https)</option>
            </select>
          </div>
          <div className="st-field">
            <label htmlFor="valor-retirada">Fonte ou endereço</label>
            <input id="valor-retirada" name="valor" type="text" defaultValue={valor} maxLength={2048} aria-describedby="dica-valor-retirada" />
            <span id="dica-valor-retirada" className="st-hint">
              Fonte: o id do Banco de fontes (por exemplo, mestre-das-milhas). Endereço: a página completa, começando por https://.
            </span>
          </div>
          <div className="st-actions">
            <button className="st-btn" type="submit">
              Simular (só conta, nada é apagado)
            </button>
          </div>
        </form>
      )}
    </>
  );
}
