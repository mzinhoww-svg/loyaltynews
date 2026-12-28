// Dia em que cada calculadora entra em /calculadoras. Antes dele, nem a página, nem o rodapé, nem o mapa do site a citam.
import { diaSP } from '@/app/(portal)/_lib/dia-sp';

export interface ContaDaPagina { id: string; nome: string; grupo: 'saldo' | 'programa'; publicarEm: string; /** Ocupa a largura toda no computador. */ larga?: boolean }
export const CONTAS: readonly ContaDaPagina[] = [
  { id: 'transferencia', nome: 'Suas milhas chegam a tempo?', grupo: 'saldo', publicarEm: '2027-01-08', larga: true },
  { id: 'clube', nome: 'Qual clube chega à sua meta por menos?', grupo: 'saldo', publicarEm: '2027-02-18', larga: true },
  { id: 'campanha', nome: 'Sua campanha se paga?', grupo: 'programa', publicarEm: '2027-01-07' },
  { id: 'encerramento', nome: 'Quanto custa encerrar um programa?', grupo: 'programa', publicarEm: '2027-01-07' },
  { id: 'campanha-totais', nome: 'Sua campanha se paga com os totais dos grupos?', grupo: 'programa', publicarEm: '2027-02-11', larga: true },
  { id: 'caixa', nome: 'Quando o programa se paga?', grupo: 'programa', publicarEm: '2027-02-23', larga: true },
  { id: 'primeira-recompensa', nome: 'Em quanto tempo sai o primeiro prêmio?', grupo: 'programa', publicarEm: '2027-03-09' },
  { id: 'pontos-vencidos', nome: 'Quantos pontos vencem sem uso?', grupo: 'programa', publicarEm: '2027-03-25' },
];
export const contasNoAr = (agora = new Date()): ContaDaPagina[] => CONTAS.filter((c) => c.publicarEm <= diaSP(agora.toISOString()));
export const contaNoAr = (id: string, agora = new Date()): boolean => contasNoAr(agora).some((c) => c.id === id);
