# Refino das editorias (17/12/2026)

Pedido do proprietário: "Precisamos refinar os editoriais, o bancos e cartões está com apenas 3 matéria por exemplo".

## Diagnóstico (156 matérias publicadas, API pública, manhã de 17/12)
- Travel & Hospitality tinha 67 (43%) e recebia de tudo que tocava viagem: troca de executivo de hotel, plataforma de agência, aérea estrangeira sem rota no Brasil.
- A triagem (Haiku) escolhia a editoria só com o escopo de cada uma, sem regra de desempate. Benefício de cartão e cashback de fintech caíam em Pontos & Milhas; crédito caía em Regulação.
- Bancos & Cartões tem pouca fonte ligada em produção (Nubank newsroom e Melhores Cartões); reclassificar não cria pauta nova.

## Decisão
1. Manter as 10 editorias (contrato do Blueprint 2.1, perfis writer_/editor_, URLs). Nenhuma fusão nem criação.
2. Triagem: escopos reescritos e desempate pelo protagonista do fato (packages/editorial/src/factory/prompts.ts, TRIAGE_TIEBREAK).
3. Matérias já publicadas: 36 trocas revisadas uma a uma, aplicadas na subida do worker (apps/workers/src/editorias-reclassificacao.ts).
   Só `articles.editoria`; o rascunho e o recibo ficam intactos (o hash do recibo sai do rascunho), então nenhuma matéria aparece como corrigida.
   Ressalva: uma correção futura de uma dessas matérias republica a editoria do rascunho (a antiga); basta trocar de novo no Studio.

## Contagem antes x depois
| Editoria | Antes | Depois |
|---|---|---|
| Travel & Hospitality | 67 | 47 |
| Pontos & Milhas | 25 | 15 |
| Regulação & Dados | 18 | 16 |
| Mercado & Negócios | 11 | 15 |
| Global Loyalty | 1 | 15 |
| Varejo & Cashback | 14 | 15 |
| Programas de Fidelidade | 10 | 11 |
| Bancos & Cartões | 4 | 10 |
| LoyaltyTech & IA | 1 | 6 |
| CRM & CX | 5 | 6 |

## Trocas
- travel → global: Boeing entrega 45 aviões em novembro, o menor volume mensal de 2026
- travel → global: Iberia leva a Starlink ao primeiro avião de curto alcance da frota
- travel → global: Associação de companhias aéreas dos EUA apoia plano aéreo holandês
- travel → global: Riyadh Air mostra cabines dos A321neo e A321LR, com suítes no segundo
- travel → global: Universal e Sphere Entertainment planejam arena em Orlando
- travel → global: Air France abrirá cinco rotas sazonais da Europa a partir de Paris em 2027
- travel → global: Air Europa exerce opções e fecha 40 Airbus A350-900 encomendados
- travel → global: Peru muda venda de ingressos de Machu Picchu e libera datas por 365 dias
- travel → global: Nova York abre reservas com 25% de desconto em hotéis no inverno de 2027
- travel → global: Four Seasons prepara volta ao mundo de jato privativo em maio de 2028
- travel → global: JetBlue inaugura o BlueFirst, cabine premium para rotas domésticas sem Mint
- travel → mercado: Aravel Group fica no plano institucional; Air France e KLM mantêm nomes no Brasil
- travel → mercado: Hilton Porto Alegre troca gerente geral e mira eventos e gastronomia
- travel → mercado: Accor separa operações das Américas por franquia e administração
- travel → mercado: Latam Brasil vê 2027 desafiador, mas mantém plano de crescer
- travel → tech: SX Corp migra operação para plataforma própria voltada ao setor público
- travel → tech: Teresa Perez cria plataforma de reservas só para agências parceiras
- travel → tech: Acai Travel conecta seu agente de IA à Sherpa para checar vistos
- travel → tech: Pontos pra Voar analisa em vídeo tendências da Decolar sobre IA e turismo
- travel → tech: Fitur 2027 terá 122 expositores de tecnologia em pavilhão próprio
- travel → crm: Latam tem site e app fora do ar e prioriza atendimento por WhatsApp
- pontos → bancos: Cartões Visa Infinite Private: Santander lidera pontos no Brasil; BB e XP no exterior
- pontos → bancos: Latam Pass dá 35% de bônus a quem ativar o modo no Ultravioleta
- pontos → bancos: Cashback do PicPay passa a virar pontos Azul, com bônus de até 100%
- pontos → global: Club TAP Miles&Go libera até 170 mil milhas em planos anuais, diz blog
- pontos → global: American Airlines dá 100 milhas a contas selecionadas do AAdvantage
- pontos → global: Hyatt e Etihad ampliam aliança e liberam troca de milhas por pontos
- pontos → programas: Marriott Bonvoy abre leilões de pontos para o Carnaval do Rio de 2027
- pontos → programas: Livelo reabre campanha de adesão ao Clube Essencial até 11 de dezembro
- pontos → programas: Livelo abre upgrade ao Clube Premium com até 382 mil pontos em 12 meses
- pontos → mercado: Pesquisa da Livelo aponta que 87% dos usuários veem pontos como economia
- programas → bancos: Smiles sorteia 4,5 milhões de milhas entre titulares de cartões GOL
- programas → travel: TIM encerra Wi-Fi grátis em voos selecionados de GOL e LATAM
- regulacao → bancos: Câmara aprova MP que leva MEIs ao Desenrola 3.0; texto vai ao Senado
- regulacao → bancos: Comissão da Câmara aprova atendimento humano a idosos em crédito por telefone
- mercado → varejo: TAG Heuer abre boutique no Cidade Jardim e aposta em relacionamento

## Próximo passo sugerido (fora deste PR)
Ligar mais fontes de bancos e cartões já cadastradas e desligadas (ABECS, Febraban, Finsiders, Mobile Time, BB/Itaú/Bradesco/Santander RI), cada uma com a checagem de termos do fluxo de fontes.
