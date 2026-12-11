'use client';

// Estado de erro das telas do Studio: falha inesperada ao ler do Backend. A mensagem técnica do erro não vai para a tela
// (em produção o Next já a troca por um texto genérico); fica só o código de referência (digest), para cruzar com os logs.
export default function Erro({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return (
    <div role="alert" className="st-alert err" data-estado="erro">
      <p style={{ marginTop: 0 }}>
        <strong>Algo deu errado ao carregar esta tela.</strong>
      </p>
      <p className="st-hint">Tente de novo em instantes. Se o problema continuar, avise a equipe técnica.</p>
      {error.digest ? (
        <p className="st-hint" data-erro-referencia>
          Código de referência: {error.digest}
        </p>
      ) : null}
      <button className="st-btn" type="button" onClick={() => reset()}>
        Tentar de novo
      </button>
    </div>
  );
}
