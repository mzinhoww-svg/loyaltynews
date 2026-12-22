// Data de calendário no fuso de São Paulo. Cortar o ISO (UTC) no décimo caractere mostrava a oferta que acaba às 23:59 de 20/12 como 21/12.
const DIA = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Sao_Paulo', year: 'numeric', month: '2-digit', day: '2-digit' });

/** "AAAA-MM-DD" do dia em São Paulo; data pura (sem hora) passa como veio. */
export const diaSP = (iso: string): string => (/^\d{4}-\d{2}-\d{2}$/.test(iso) || Number.isNaN(Date.parse(iso)) ? iso.slice(0, 10) : DIA.format(new Date(iso)));
