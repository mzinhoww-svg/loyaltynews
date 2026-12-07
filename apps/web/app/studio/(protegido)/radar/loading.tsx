// Carregando do radar enquanto a rota lê a caixa de pautas e reajusta o motor.
export default function Carregando() {
  return (
    <div role="status" aria-live="polite" aria-busy="true" className="st-card" data-estado="carregando">
      <p style={{ margin: 0 }}>Carregando o radar de campanhas…</p>
    </div>
  );
}
