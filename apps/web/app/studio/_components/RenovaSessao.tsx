'use client';

// Mantém a sessão do Studio viva enquanto a pessoa usa (pedido do dono, 17/12). As páginas leem a sessão no servidor, que não renova
// (o Set-Cookie dessa leitura se perderia). Esta peça chama GET /api/auth/get-session do navegador: quando a sessão tem mais de 1 dia,
// o Better Auth renova no banco e devolve o cookie com 30 dias de novo. Sem credencial nenhuma em jogo: só o cookie que já existe.
// Chama ao abrir o Studio, ao voltar para a aba e a cada 6 h com a aba aberta; no máximo 1 vez a cada 10 min. Falha é silenciosa.
import { useEffect } from 'react';

const INTERVALO_MS = 6 * 3_600_000;
const MINIMO_MS = 10 * 60_000;
let ultima = 0;

function renovar() {
  const agora = Date.now();
  if (agora - ultima < MINIMO_MS) return;
  ultima = agora;
  fetch('/api/auth/get-session', { credentials: 'same-origin', cache: 'no-store' }).catch(() => {});
}

export function RenovaSessao() {
  useEffect(() => {
    renovar();
    const aoVoltar = () => {
      if (document.visibilityState === 'visible') renovar();
    };
    document.addEventListener('visibilitychange', aoVoltar);
    const t = window.setInterval(renovar, INTERVALO_MS);
    return () => {
      document.removeEventListener('visibilitychange', aoVoltar);
      window.clearInterval(t);
    };
  }, []);
  return null;
}
