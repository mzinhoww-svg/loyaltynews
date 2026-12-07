# Agenda de eventos: fontes (DP-126, 07/12/2026)

O que entra hoje e por quê. Só fatos (nome, período, local, site oficial) com a página da fonte como link de proveniência; nada de descrição, imagem ou texto copiado.

## Em uso

| Fonte | Como | Termos e robots.txt |
|---|---|---|
| Panrotas, agenda de eventos (turismo) | Coletor diário lê a página de cada evento (`/agenda-eventos/AAAA/M/slug_ID.html`): até 15 ids novos e 8 conferências por dia, teto por host compartilhado com a coleta de notícias. Semente com 50 eventos lida em 07/12. | Sem termos de uso publicados (só política de privacidade e "todos os direitos reservados"). robots.txt libera a página do evento e **veda** a lista (`Disallow: *ajax-*`): o coletor nunca chama a lista. |
| Curadoria (14 eventos) | Lista no código (`packages/editorial/src/agenda/semente.ts`), data conferida na página citada como fonte. | Páginas públicas de organizadores e de imprensa, lidas uma vez por pessoa. |

Curadoria atual: NRF 2027, Payments MAGnified, Fintech Meetup, MRC Vegas, Fintech Americas Miami, Loyalty UNconference, Nacha Smarter Faster Payments, Loyalty Summit USA (FT Events), ETA Transact, ExpoMilhas, Money20/20 Europe, Febraban Tech, MAG Payments Conference, Money20/20 USA.

Fora do escopo (filtro em `panrotas.ts`): pesca, food service, aviação executiva, eventos corporativos (MICE: IMEX, IBTM, EMEC, WEC) e prêmios do setor de eventos.

## Candidatas avaliadas, ainda fora

| Fonte | Situação |
|---|---|
| Fórum Brasileiro de Fidelização (ABEMF) | Evento central do setor; sem data de 2027 publicada. Entra na curadoria quando a ABEMF anunciar. |
| Latam Retail Show, APAS Show, Fórum E-Commerce Brasil, Conarec | Sem data de 2027 confirmada em página oficial em 07/12. |
| Loyalty Expo (Loyalty360) | 2027 sem data confirmada no site oficial. |
| Central do Varejo, calendário | Página pública sem termos; poucos eventos e links de venda de missões próprias. Usada só como fonte da NRF. |
| Payments Dive, lista de conferências de 2027 | Artigo de imprensa com links oficiais; usado como fonte da curadoria de pagamentos. |
| Agregadores (10times, Eventbrite, Sympla, clocate) | Termos vedam coleta automatizada ou exigem API de organizador: não usar. |
