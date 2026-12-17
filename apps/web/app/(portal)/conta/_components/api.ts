// Chamadas do navegador à API da Conta LN (mesmo site, JSON). Erro sempre vira uma frase curta para a tela, sem dado pessoal.
export interface RespostaApi<T = Record<string, unknown>> { ok: boolean; status: number; corpo: T & { error?: { code?: string; message?: string } } }

export async function chamarConta<T = Record<string, unknown>>(caminho: string, metodo: string, corpo?: unknown): Promise<RespostaApi<T>> {
  try {
    const r = await fetch(`/api/publico/conta${caminho}`, {
      method: metodo,
      headers: corpo === undefined ? undefined : { 'content-type': 'application/json' },
      body: corpo === undefined ? undefined : JSON.stringify(corpo),
      credentials: 'same-origin',
    });
    const texto = await r.text();
    return { ok: r.ok, status: r.status, corpo: (texto ? JSON.parse(texto) : {}) as RespostaApi<T>['corpo'] };
  } catch {
    return { ok: false, status: 0, corpo: { error: { message: 'Não foi possível carregar agora. Tente de novo em instantes.' } } as RespostaApi<T>['corpo'] };
  }
}

export const mensagemDeErro = (r: RespostaApi) => r.corpo.error?.message ?? 'Não foi possível carregar agora. Tente de novo em instantes.';
export const EMAIL_INVALIDO = 'Confira o e-mail. Ele precisa ter o formato nome@dominio.com.';
export const emailValido = (e: string) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e.trim());
