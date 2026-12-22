// Quem aparece em /executivos (auditoria de 21/12/2026, PR 236): a base trouxe a liderança inteira das empresas, e com ela cargos que não têm
// relação com fidelidade (arrendamento de aeronaves, frota, jurídico, tributos, agronegócio). Esses saem da LISTA pública; continuam no Studio.
// Na dúvida, a pessoa fica: basta o cargo citar cliente, produto, marketing, cartões, parcerias etc.

const LIGADO = /fidel|loyal|recompens|reward|milhas|clube|honors|benef[ií]c|client|customer|consumid|\bcx\b|crm|market|marca|brand|comerc|commerc|sales|venda|produt|product|cart[ãõ]|\bcards?\b|cobrand|parceri|partner|alian|alliance|aliad|growth|crescim|revenue|receita|pagament|payment|e-?commerce|varejo|retail|shop|distribu|digital|inova|innova|estrat[ée]g|strateg|\bceo\b|\bcoo\b|\bcfo\b|presidente do conselho|chairman|founder|fundador|country/i;
const ALHEIO = /leasing|arrendament|\bfrota\b|\bfleet\b|manuten|maintenance|jur[ií]dic|\blegal\b|tribut|\btax\b|cont[áa]b|contador|accounting|auditor|\baudit\b|recursos humanos|\brh\b|human resources|people|\bpessoas\b|\bgente\b|tesour|treasur|\bri?scos?\b|\brisk\b|cobran[çc]a|compliance|conformidade|\bciso\b|ciberseg|cybersec|safety|infraestrutura|agroneg|\bagro\b|imobili|habita[çc]|capitais|wealth|asset management|corporate banking|investment bank|pessoa jur[ií]dica|diretora? de governo|government|engenharia|engineering|aeroportos?|flight operations|\bcargo manager\b|log[ií]stica|supply chain|suprimentos/i;

/** Empresa cujo negócio é a própria fidelidade: toda a liderança interessa, qualquer que seja a área. */
const EMPRESA_DE_FIDELIDADE = /livelo|dotz|esfera|smiles|m[ée]liuz|\bstix\b|latam pass|azul fidelidade|lifemiles|shell box|\bcsu\b|bravium|fidelity marketing|pr[óo]ponto|comarch|abemf|maxmilhas|tudoazul|alloyal/i;

/** true quando o cargo é de área sem relação com fidelidade. Cargo ausente ou genérico ("Diretor") não basta para esconder ninguém. */
export const cargoForaDoSetor = (cargo: string | null | undefined, empresa?: string | null): boolean =>
  !!cargo && !(empresa && EMPRESA_DE_FIDELIDADE.test(empresa)) && ALHEIO.test(cargo) && !LIGADO.test(cargo);
