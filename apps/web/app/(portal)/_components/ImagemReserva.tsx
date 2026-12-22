'use client';
// Foto que não abre (o site de origem tirou do ar ou recusou o pedido) vira a imagem da marca, em vez do ícone de imagem quebrada.
// O evento `error` não sobe na página: por isso a escuta é na captura. O que falhou antes de a página ficar pronta é visto na chegada.
import { useEffect } from 'react';

export const RESERVA = '/og/padrao.png';

export function trocarPelaReserva(img: HTMLImageElement): void {
  if (img.dataset.reserva === '1' || !img.currentSrc && !img.src) return;
  img.dataset.reserva = '1';
  img.removeAttribute('srcset');
  img.src = RESERVA;
}

const daFoto = (img: HTMLImageElement) => /^https?:/.test(img.getAttribute('src') ?? '');

export function ImagemReserva() {
  useEffect(() => {
    const falhou = (e: Event) => { if (e.target instanceof HTMLImageElement && daFoto(e.target)) trocarPelaReserva(e.target); };
    document.addEventListener('error', falhou, true);
    for (const img of document.querySelectorAll('img')) if (img.complete && img.naturalWidth === 0 && daFoto(img)) trocarPelaReserva(img);
    return () => document.removeEventListener('error', falhou, true);
  }, []);
  return null;
}
