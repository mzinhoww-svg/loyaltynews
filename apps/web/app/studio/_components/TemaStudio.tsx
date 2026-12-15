'use client';

// Tema claro/escuro do Studio (estilo de Matheus Mongarde, ZapFlow OS, MIT): pílula com sol e lua no topo. A escolha fica no navegador
// (localStorage) e vale só para o Studio; o portal não muda. O script de TEMA_INICIAL aplica a escolha antes do primeiro desenho (sem piscar).
import { useEffect, useState } from 'react';
import { Icone } from './Icone';

export const CHAVE_TEMA = 'ln-studio-tema';
export const TEMA_INICIAL = `try{var t=localStorage.getItem('${CHAVE_TEMA}');if(t==='dark'||t==='light')document.documentElement.dataset.studioTema=t}catch(e){}`;

type Tema = 'light' | 'dark';

export function TemaStudio() {
  const [tema, setTema] = useState<Tema>('light');
  useEffect(() => {
    setTema(document.documentElement.dataset.studioTema === 'dark' ? 'dark' : 'light');
  }, []);
  const escolhe = (t: Tema) => {
    setTema(t);
    document.documentElement.dataset.studioTema = t;
    try {
      localStorage.setItem(CHAVE_TEMA, t);
    } catch {
      /* navegador sem armazenamento: o tema vale só nesta página */
    }
  };
  return (
    <div className="st-tema" role="group" aria-label="Tema do Studio">
      <button type="button" className="st-tema__btn" aria-pressed={tema === 'dark'} aria-label="Tema escuro" title="Tema escuro" onClick={() => escolhe('dark')}>
        <Icone nome="lua" tamanho={16} />
      </button>
      <button type="button" className="st-tema__btn" aria-pressed={tema === 'light'} aria-label="Tema claro" title="Tema claro" onClick={() => escolhe('light')}>
        <Icone nome="sol" tamanho={16} />
      </button>
    </div>
  );
}
