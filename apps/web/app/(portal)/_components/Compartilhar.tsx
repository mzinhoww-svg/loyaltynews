'use client';

import { useState } from 'react';

/** Ações de compartilhar sob o título da matéria: copiar link, LinkedIn (canal social do LN) e WhatsApp. Links simples, sem script de terceiros. */
export function Compartilhar({ url, titulo }: { url: string; titulo: string }) {
  const [copiado, setCopiado] = useState(false);
  async function copiar() {
    try {
      await navigator.clipboard.writeText(url);
      setCopiado(true);
      setTimeout(() => setCopiado(false), 2500);
    } catch {
      setCopiado(false);
    }
  }
  const u = encodeURIComponent(url);
  return (
    <div className="pt-compartilhar" role="group" aria-label="Compartilhar matéria" data-testid="compartilhar">
      <button type="button" className="ln-btn ln-btn--secondary" onClick={copiar}>
        {copiado ? 'Link copiado' : 'Copiar link'}
      </button>
      <a className="ln-btn ln-btn--secondary" href={`https://www.linkedin.com/sharing/share-offsite/?url=${u}`} target="_blank" rel="noopener noreferrer">
        LinkedIn<span className="ln-sr-only"> (abre em nova aba)</span>
      </a>
      <a className="ln-btn ln-btn--secondary" href={`https://wa.me/?text=${encodeURIComponent(`${titulo} ${url}`)}`} target="_blank" rel="noopener noreferrer">
        WhatsApp<span className="ln-sr-only"> (abre em nova aba)</span>
      </a>
      <span className="ln-sr-only" aria-live="polite">{copiado ? 'Link copiado para a área de transferência' : ''}</span>
    </div>
  );
}
