import { z } from 'zod';
import { apiError } from '@ln/contracts';
import { withdrawCollected } from '../factory/raw-text';
import { authorize, bad, fail, isErr, ok, parse } from './common';
import type { ApiResponse, HandlerCtx } from './common';

/**
 * Retirada de item coletado pelo Studio (L-15). Mesma função de domínio do comando do operador (`editorial-withdraw`): `withdrawCollected`
 * apaga o texto, os links e o título dos itens que estão SÓ na caixa de pautas, de uma fonte ou de um endereço. Matéria já redigida ou
 * publicada não é tocada (segue o fluxo de correção). Sem `confirmar` só conta (simulação), sem gravar nada.
 * RBAC: só chefia (admin, editor-chefe), com MFA. A retirada confirmada exige motivo, que vai à auditoria com o ator.
 */
export interface WithdrawView {
  alvo: { fonte: string } | { url: string };
  itens: number;
  confirmado: boolean;
}

const SOURCE_ID = /^[a-z0-9][a-z0-9-]*$/;
const HTTPS = /^https:\/\/\S+$/;

export const WithdrawInput = z
  .strictObject({
    fonte: z.string().trim().max(128).regex(SOURCE_ID, 'id de fonte inválido').optional(),
    url: z.string().trim().max(2048).regex(HTTPS, 'endereço https obrigatório').optional(),
    confirmar: z.boolean().default(false),
    motivo: z.string().trim().max(500).optional(),
  })
  .refine((v) => (v.fonte === undefined) !== (v.url === undefined), { message: 'informe a fonte OU o endereço', path: ['alvo'] })
  .refine((v) => !v.confirmar || (v.motivo !== undefined && v.motivo.length >= 5), { message: 'motivo obrigatório (5 a 500 caracteres) para retirar', path: ['motivo'] });

export async function withdrawCollectedItems(ctx: HandlerCtx, input: unknown): Promise<ApiResponse<WithdrawView>> {
  const a = authorize(ctx, 'collected.withdraw');
  if (isErr(a)) return fail(a);
  const p = parse(WithdrawInput, input);
  if (bad(p)) return fail(p);
  const { fonte, url, confirmar, motivo } = p.data;
  const what = fonte !== undefined ? { sourceId: fonte } : { url: url! };
  try {
    const itens = await withdrawCollected(ctx.store, ctx.now(), what, { dryRun: !confirmar, actorId: a.userId, ...(confirmar && motivo ? { motivo } : {}) });
    return ok({ alvo: fonte !== undefined ? { fonte } : { url: url! }, itens, confirmado: confirmar });
  } catch {
    return fail(apiError('UNAVAILABLE', 'retirada indisponível agora; nada foi confirmado'));
  }
}
