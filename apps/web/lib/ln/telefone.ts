// LN 2027, Fase 3: celular brasileiro da Conta LN (entrada pelo WhatsApp). Sem dependências: entra também nas telas.
// Aceita com ou sem +55, espaços, parênteses e traço. Só celular (9 dígitos começando com 9): o código vai pelo WhatsApp.

/** "+55DDD9XXXXXXXX" ou null. */
export function normalizarTelefone(entrada: unknown): string | null {
  if (typeof entrada !== 'string' || entrada.length > 40) return null;
  let d = entrada.replace(/\D/g, '');
  if (d.length === 13 && d.startsWith('55')) d = d.slice(2);
  if (d.length === 12 && d.startsWith('0')) d = d.slice(1); // 0 de discagem antes do DDD
  if (!/^[1-9][0-9]9[0-9]{8}$/.test(d)) return null;
  return `+55${d}`;
}

/** Só dígitos, como o gateway espera (5511999998888). */
export const digitosDoTelefone = (e164: string): string => e164.replace(/\D/g, '');

/**
 * Formas do MESMO celular que o WhatsApp pode usar: contas antigas do Brasil ficam registradas sem o 9 depois do DDD
 * (5511987654321 chega ao gateway como 551187654321). O gateway guarda o opt-in pela forma que o WhatsApp mostra, então
 * o envio tenta a forma digitada e depois a outra. Ambas são o mesmo aparelho; nenhum número de terceiro entra aqui.
 */
export function formasNoWhatsapp(digitos: string): string[] {
  const m = /^55(\d{2})9(\d{8})$/.exec(digitos);
  return m ? [digitos, `55${m[1]}${m[2]}`] : [digitos];
}

/** "(11) 9 9999-8888" para mostrar ao próprio leitor. */
export function formatarTelefone(e164: string | null | undefined): string {
  const d = (e164 ?? '').replace(/^\+55/, '');
  return /^\d{11}$/.test(d) ? `(${d.slice(0, 2)}) ${d.slice(2, 3)} ${d.slice(3, 7)}-${d.slice(7)}` : '';
}

export const TELEFONE_INVALIDO = 'Confira o celular. Use DDD e número, por exemplo (11) 9 9999-8888.';
