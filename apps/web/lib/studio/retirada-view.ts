// Retirada de item coletado pelo Studio (L-15). Regras da tela, sem importar a tela (os testes rodam sozinhos):
//  - um alvo só: fonte (id do cadastro) OU endereço https; na dúvida, nada é enviado;
//  - primeiro a simulação (só conta); a retirada exige confirmação marcada e motivo (5 a 500 caracteres);
//  - só há sucesso quando a rota confirma; recusa diz que NADA foi apagado; o resto diz que não dá para confirmar;
//  - o motivo nunca volta na URL (o Flash leva só a mensagem).
import type { Role } from '@ln/auth';
import { ehErro, mensagemErro, type RespostaApi } from './backend';

/** Quem a rota deixa retirar (materias:publish na borda e collected.withdraw no domínio). */
export const PAPEIS_RETIRADA: readonly Role[] = ['admin', 'editor_chefe'];
export const MOTIVO_MIN = 5;
export const MOTIVO_MAX = 500;

export type AlvoRetirada = { fonte: string } | { url: string };
export interface CorpoRetirada { fonte?: string; url?: string; confirmar: boolean; motivo?: string }
export interface RespostaRetirada { alvo: AlvoRetirada; itens: number; confirmado: boolean }

const FONTE = /^[a-z0-9][a-z0-9-]*$/;
const HTTPS = /^https:\/\/\S+$/;

/** Monta o corpo da rota a partir do formulário. `tipo` = 'fonte' | 'url'. */
export function pedidoDeRetirada(campos: { tipo: string; valor: string; confirmar: boolean; confirmo?: string; motivo?: string }): { ok: true; corpo: CorpoRetirada } | { ok: false; erro: string } {
  const valor = campos.valor.trim();
  let alvo: AlvoRetirada;
  if (campos.tipo === 'fonte') {
    if (!FONTE.test(valor) || valor.length > 128) return { ok: false, erro: 'Informe o id da fonte como está no Banco de fontes (letras minúsculas, números e hífen). Nada foi apagado.' };
    alvo = { fonte: valor };
  } else if (campos.tipo === 'url') {
    if (!HTTPS.test(valor) || valor.length > 2048) return { ok: false, erro: 'Informe o endereço completo, começando por https://. Nada foi apagado.' };
    alvo = { url: valor };
  } else {
    return { ok: false, erro: 'Escolha retirar por fonte ou por endereço. Nada foi apagado.' };
  }
  if (!campos.confirmar) return { ok: true, corpo: { ...alvo, confirmar: false } };
  if (campos.confirmo !== 'sim') return { ok: false, erro: 'Marque a confirmação para retirar. Nada foi apagado.' };
  const motivo = (campos.motivo ?? '').trim();
  if (motivo.length < MOTIVO_MIN || motivo.length > MOTIVO_MAX) return { ok: false, erro: `Escreva o motivo da retirada (de ${MOTIVO_MIN} a ${MOTIVO_MAX} caracteres). Nada foi apagado.` };
  return { ok: true, corpo: { ...alvo, confirmar: true, motivo } };
}

const descreverAlvo = (a: AlvoRetirada): string => ('fonte' in a ? `da fonte ${a.fonte}` : `do endereço ${a.url}`);

export function interpretarRetirada(r: RespostaApi<RespostaRetirada>): { ok: boolean; mensagem: string; itens?: number } {
  if (!ehErro(r) && r.status === 200 && r.body && typeof r.body.itens === 'number') {
    const { itens, confirmado, alvo } = r.body;
    if (itens === 0) return { ok: true, itens, mensagem: `Nenhum item ${descreverAlvo(alvo)} está só na caixa de pautas (matéria já redigida não entra). Nada foi apagado.` };
    return confirmado
      ? { ok: true, itens, mensagem: `Retirada feita: ${itens} item(ns) ${descreverAlvo(alvo)} ficaram sem texto, título e links. A ação foi auditada.` }
      : { ok: true, itens, mensagem: `Simulação: ${itens} item(ns) ${descreverAlvo(alvo)} seriam apagados. Nada foi apagado ainda.` };
  }
  if (ehErro(r) && r.status < 500) return { ok: false, mensagem: `Nada foi apagado: ${mensagemErro(r)}` };
  const motivo = ehErro(r) ? mensagemErro(r) : `Resposta inesperada (${r.status}).`;
  return { ok: false, mensagem: `Não foi possível confirmar a retirada: ${motivo} Simule de novo antes de repetir.` };
}
