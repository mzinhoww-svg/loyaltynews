'use client';
// Movimento da página do Anuário: entrada das seções na rolagem, números que contam, capa que acompanha o ponteiro e a barra
// de download que aparece quando o formulário sai da tela. Sem JavaScript, ou com "reduzir movimento", tudo já chega no estado final.
import { useEffect } from 'react';

const inteiro = new Intl.NumberFormat('pt-BR');

function contar(el: HTMLElement) {
  const fim = Number(el.dataset.conta);
  if (!Number.isFinite(fim)) return;
  const antes = el.dataset.antes ?? '';
  const depois = el.dataset.depois ?? '';
  const duracao = 900;
  const t0 = performance.now();
  const passo = (agora: number) => {
    const p = Math.min(1, (agora - t0) / duracao);
    const suave = 1 - (1 - p) ** 3;
    el.textContent = `${antes}${inteiro.format(Math.round(fim * suave))}${depois}`;
    if (p < 1) requestAnimationFrame(passo);
  };
  requestAnimationFrame(passo);
}

export function Movimento() {
  useEffect(() => {
    const raiz = document.querySelector<HTMLElement>('.anu');
    if (!raiz) return;
    const desfazer: Array<() => void> = [];

    // A barra de download vale com ou sem movimento.
    const form = document.getElementById('baixar');
    if (form) {
      const io = new IntersectionObserver(([e]) => raiz.classList.toggle('anu--barra', !e!.isIntersecting), { rootMargin: '-72px 0px 0px 0px' });
      io.observe(form);
      desfazer.push(() => io.disconnect());
    }

    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return () => desfazer.forEach((f) => f());

    const alvos = [...raiz.querySelectorAll<HTMLElement>('[data-mv]')];
    const altura = window.innerHeight;
    const ver = new IntersectionObserver((entradas) => {
      for (const e of entradas) {
        if (!e.isIntersecting) continue;
        const el = e.target as HTMLElement;
        el.classList.add('is-visto');
        el.querySelectorAll<HTMLElement>('[data-conta]').forEach(contar);
        ver.unobserve(el);
      }
    }, { rootMargin: '0px 0px -12% 0px', threshold: 0.12 });
    for (const el of alvos) {
      // Só espera escondido o que está abaixo da primeira tela: o que já aparece não pisca.
      if (el.getBoundingClientRect().top > altura * 0.9) {
        el.classList.add('mv-esp');
        ver.observe(el);
      } else {
        el.querySelectorAll<HTMLElement>('[data-conta]').forEach(contar);
      }
    }
    desfazer.push(() => ver.disconnect());

    const capa = raiz.querySelector<HTMLElement>('[data-inclina]');
    const palco = raiz.querySelector<HTMLElement>('.anu-abre');
    if (capa && palco && window.matchMedia('(hover: hover) and (pointer: fine)').matches) {
      let quadro = 0;
      const mover = (ev: PointerEvent) => {
        cancelAnimationFrame(quadro);
        quadro = requestAnimationFrame(() => {
          const r = palco.getBoundingClientRect();
          const x = (ev.clientX - r.left) / r.width - 0.5;
          const y = (ev.clientY - r.top) / r.height - 0.5;
          capa.style.setProperty('--ix', `${(x * 7).toFixed(2)}deg`);
          capa.style.setProperty('--iy', `${(-y * 5).toFixed(2)}deg`);
        });
      };
      const sair = () => { capa.style.setProperty('--ix', '0deg'); capa.style.setProperty('--iy', '0deg'); };
      palco.addEventListener('pointermove', mover);
      palco.addEventListener('pointerleave', sair);
      desfazer.push(() => { palco.removeEventListener('pointermove', mover); palco.removeEventListener('pointerleave', sair); cancelAnimationFrame(quadro); });
    }

    return () => desfazer.forEach((f) => f());
  }, []);
  return null;
}
