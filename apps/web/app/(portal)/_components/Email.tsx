/**
 * E-mails visíveis no portal. O Cloudflare ("Email Address Obfuscation") reescreve e-mails no HTML por um link "[email protected]"; o
 * React encontra um texto diferente do que renderizou e falha a hidratação (erro #418, visto no staging em 28/11). O trecho entre
 * `<!--email_off-->` e `<!--/email_off-->` fica intocado (documentação do Cloudflare). Como o React não emite comentários, o trecho
 * vai como HTML pronto: o conteúdo é escapado aqui e o React não o compara na hidratação.
 */
import { Fragment, type ReactNode } from 'react';

const EMAIL = /([A-Za-z0-9._%+-]+@[A-Za-z0-9-]+(?:\.[A-Za-z0-9-]+)*\.[A-Za-z]{2,})/g;

const escapar = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');

const protegido = (html: string) => <span style={{ display: 'contents' }} dangerouslySetInnerHTML={{ __html: `<!--email_off-->${html}<!--/email_off-->` }} />;

/** O endereço como texto. */
export function Email({ endereco }: { endereco: string }) {
  return protegido(escapar(endereco));
}

/** Link `mailto:` inteiro (o Cloudflare também reescreve o href e o texto do link). */
export function LinkEmail({ endereco, rotulo = endereco, className, sublinhado, testId }: { endereco: string; rotulo?: string; className?: string; sublinhado?: boolean; testId?: string }) {
  const atributos = [
    `href="mailto:${escapar(endereco)}"`,
    className ? `class="${escapar(className)}"` : '',
    sublinhado ? 'style="text-decoration:underline"' : '',
    testId ? `data-testid="${escapar(testId)}"` : '',
  ];
  return protegido(`<a ${atributos.filter(Boolean).join(' ')}>${escapar(rotulo)}</a>`);
}

/** Texto corrido (institucional, corpo de matéria): cada e-mail encontrado fica protegido; o resto continua texto normal. */
export function comEmails(texto: string): ReactNode {
  const partes = texto.split(EMAIL);
  if (partes.length === 1) return texto;
  // Com o grupo de captura, as posições ímpares do split são os e-mails.
  return partes.map((p, i) => <Fragment key={i}>{i % 2 ? <Email endereco={p} /> : p}</Fragment>);
}
