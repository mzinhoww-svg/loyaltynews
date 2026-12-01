/**
 * Texto de matéria usa só LF. O formulário do navegador envia as quebras de <textarea> como CRLF; o portal separa os blocos por
 * linha em branco ("\n\n") e a checagem do texto trata "\r" como caractere de controle.
 */
export const paraLF = (texto: string): string => texto.replace(/\r\n?/g, '\n');
