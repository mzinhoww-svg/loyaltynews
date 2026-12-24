'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useEffect, useRef, useState } from 'react';
import { CHAVE_CONSENTIMENTO, configGa, gravarConsentimento, lerConsentimento, mostrarBanner, podeCarregarGa, type Consentimento as Escolha } from './regras';

type Gtag = (...args: unknown[]) => void;
type Janela = Window & { dataLayer?: unknown[]; gtag?: Gtag; [k: `ga-disable-${string}`]: boolean | undefined };

/**
 * Banner de cookies analíticos e carga do GA4 (LGPD). Nada do Google é pedido antes do aceite: o <script> do gtag só é criado no
 * navegador depois de `podeCarregarGa` ser verdadeiro. Recusar ou revogar desliga a coleta (`ga-disable-<ID>`) e não carrega nada.
 * `producao` vem do servidor (produção indexável); o ID vem de NEXT_PUBLIC_GA_ID.
 */
export function ConsentimentoCookies({ producao }: { producao: boolean }) {
  const idGa = process.env.NEXT_PUBLIC_GA_ID;
  const caminho = usePathname();
  const [escolha, setEscolha] = useState<Escolha | null | undefined>(undefined);

  useEffect(() => {
    const ler = (): Escolha | null => {
      try {
        return lerConsentimento(window.localStorage.getItem(CHAVE_CONSENTIMENTO));
      } catch {
        return null;
      }
    };
    setEscolha(ler());
    const abrir = () => setEscolha(null);
    window.addEventListener('ln-preferencias-cookies', abrir);
    return () => window.removeEventListener('ln-preferencias-cookies', abrir);
  }, []);

  useEffect(() => {
    if (escolha === undefined || !idGa) return;
    const w = window as unknown as Janela;
    const sinal = (navigator as Navigator & { globalPrivacyControl?: boolean }).globalPrivacyControl === true || navigator.doNotTrack === '1';
    const pode = podeCarregarGa({ idGa, producao, consentimento: escolha, sinalNaoRastrear: sinal });
    w[`ga-disable-${idGa}`] = !pode;
    if (!pode) return;
    if (!w.gtag) {
      w.dataLayer = w.dataLayer ?? [];
      w.gtag = function gtag() {
        // eslint-disable-next-line prefer-rest-params -- o gtag exige o objeto arguments
        w.dataLayer!.push(arguments);
      };
      w.gtag('js', new Date());
      const s = document.createElement('script');
      s.async = true;
      s.src = `https://www.googletagmanager.com/gtag/js?id=${encodeURIComponent(idGa)}`;
      s.dataset.testid = 'ga4-tag';
      document.head.appendChild(s);
    }
    w.gtag('config', idGa, configGa(caminho ?? '/', window.location.origin));
  }, [escolha, idGa, producao, caminho]);

  const aviso = useRef<HTMLElement>(null);
  const aberto = escolha !== undefined && mostrarBanner({ idGa, producao, consentimento: escolha });

  // O aviso é fixo sobre o fim da janela. Enquanto aberto, o fim da página reserva a altura REAL dele (--pt-consent-h, portal.css):
  // sem isso, controles do rodapé ficam presos embaixo mesmo no fim da rolagem (QA 8, 27/11, 390 px).
  useEffect(() => {
    const el = aviso.current;
    if (!aberto || !el) return;
    const raiz = document.documentElement;
    const reservar = () => raiz.style.setProperty('--pt-consent-h', `${Math.ceil(el.getBoundingClientRect().height)}px`);
    reservar();
    const observador = typeof ResizeObserver === 'function' ? new ResizeObserver(reservar) : null;
    observador?.observe(el);
    return () => {
      observador?.disconnect();
      raiz.style.removeProperty('--pt-consent-h');
    };
  }, [aberto]);

  const decidir = (analiticos: boolean) => {
    try {
      window.localStorage.setItem(CHAVE_CONSENTIMENTO, gravarConsentimento(analiticos));
    } catch {
      /* sem armazenamento: vale só nesta página */
    }
    setEscolha(lerConsentimento(gravarConsentimento(analiticos)));
  };

  if (!aberto) return null;
  return (
    // Aviso compacto (redesenho LN, 16/12): uma linha no desktop, por baixo do conteúdo (reserva de espaço mantida), e os dois botões
    // com o MESMO peso visual, para recusar ser tão fácil quanto aceitar (LGPD). O texto mantém todos os fatos do aviso anterior.
    <section ref={aviso} className="ln-consent pt-consent" role="region" aria-label="Preferências de cookies" data-testid="consentimento-banner">
      <div className="pt-wrap pt-consent__miolo">
        <p className="pt-consent__texto">
          Só com a sua permissão usamos cookies do Google Analytics para medir a audiência, sem anúncios. Eles enviam ao Google dados de
          navegação e identificadores, que são dados pessoais. <Link href="/privacidade#cookies">Política de cookies</Link>
        </p>
        <div className="pt-consent__acoes">
          <button type="button" className="ln-btn ln-btn--secondary" onClick={() => decidir(false)}>Recusar</button>
          <button type="button" className="ln-btn ln-btn--secondary" onClick={() => decidir(true)}>Aceitar cookies analíticos</button>
        </div>
      </div>
    </section>
  );
}

/** Link "Preferências de cookies": reabre o banner para mudar ou revogar a escolha. */
export function LinkPreferenciasCookies() {
  return (
    <button type="button" className="pt-more" style={{ background: 'none', border: 0, padding: 0, color: 'inherit', font: 'inherit', textDecoration: 'underline', cursor: 'pointer' }}
      onClick={() => window.dispatchEvent(new Event('ln-preferencias-cookies'))} data-testid="preferencias-cookies">
      Preferências de cookies
    </button>
  );
}
