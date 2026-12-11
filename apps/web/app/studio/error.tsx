'use client';

// Erro no nível do Studio (inclui o layout das telas protegidas, que roda o guard): ex.: o banco não respondeu ao conferir a sessão.
// Não manda para a entrada (a sessão pode estar válida). A mensagem técnica não vai para a tela; fica só o código de referência (digest).
export default function ErroStudio({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return (
    <div role="alert" className="st-alert err" data-estado="erro">
      <p style={{ marginTop: 0 }}>
        <strong>Algo deu errado ao carregar o Studio.</strong>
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
