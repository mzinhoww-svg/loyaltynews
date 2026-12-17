# Relatório · Fase 3 · Conta LN e newsletters (LoyaltyNews 2027)

17/12/2026 · branch `fase-3-conta`, a partir da `main` com a Fase 2 (cee70dbd) · decisão registrada: **DP-139**.

Tudo desta fase fica atrás das flags `lnConta` e `lnNewsletterPro`, desligadas em produção e ligadas no staging pela DP-139. Com `lnConta` desligada, `/conta` responde 404, as rotas `/api/publico/conta/*` respondem 404 e o módulo Newsletter não aparece no Studio. Os botões "Seguir programa" e "Criar alerta" também não aparecem. **Nenhum e-mail é enviado:** o envio continua desligado. Teste, agendamento, alertas e links mágicos ficam registrados e retidos.

## Entregas
| ID | Entrega | Onde |
| --- | --- | --- |
| LN-3.01 | Link mágico de 15 min e uso único. O GET mostra só um botão, para que robôs de e-mail não gastem o link. Senha opcional com scrypt, erro igual para e-mail ou senha errados, limite de tentativas. Sessão própria do leitor (cookie `ln_leitor`, 30 dias, só o hash no banco), separada da do Studio: uma não abre a outra | `app/api/_lib/ln-conta.ts`, `lib/ln/conta-segredos.ts`, `/conta/entrar` |
| LN-3.02 | Tabelas `ln_leitores`, `ln_leitor_sessoes`, `ln_leitor_links`, `ln_favoritos`, `ln_alertas`, `ln_consentimentos` (só inserção: gatilho recusa UPDATE e DELETE), `ln_alerta_envios`, `ln_email_saida`, `ln_newsletter_edicoes` | `packages/db/src/schema/ln-conta.ts`, migração `0059_ln_conta` (com `down`), `classificacao-dados.json` |
| LN-3.03 | Cadastro em 4 etapas com progresso salvo: dados (nome e senha opcionais), perfil, trabalho (só profissional; o consumidor pula), programas e newsletters. Dá para voltar e pular. Nenhum consentimento vem marcado | `/conta/cadastro`, `Cadastro.tsx` |
| LN-3.04 | Minha conta: programas seguidos, alertas (pausar e excluir), newsletters (assinar e cancelar cada uma), dados do perfil, histórico de consentimentos com o texto exibido e a versão, baixar dados (JSON), excluir conta digitando EXCLUIR | `/conta`, `ContaPainel.tsx` |
| LN-3.05 | "Seguir programa" na página do programa e "Criar alerta" em `/campanhas` (com filtro de tipo) e na página da campanha. Sem conta, a pessoa vai para o cadastro e a ação pedida é aplicada ao voltar | `AcoesConta.tsx` |
| LN-3.06 | Campanha verificada entra na fila de quem segue o programa de origem ou de destino, ou o tipo. Um e-mail por pessoa por dia, sem repetir campanha (chave leitor + campanha), respeitando alerta pausado, consentimento revogado e conta excluída | `app/api/_lib/ln-alertas.ts` |
| LN-3.07 | Modelos The Loyal, The Loyal Pro, alerta, link mágico, boas-vindas e confirmação. Tabela de 600 px, modo escuro por `prefers-color-scheme`, versão texto, contraste de pelo menos 7:1 testado | `lib/ln/emails.ts` |
| LN-3.08 | Studio > Newsletter: painel com funil do cadastro, inscritos por newsletter, alertas do dia e fila retida. Edição montada com blocos puxados da base (campanhas, agenda, notícias, mudanças nos programas), prévia ao lado, teste (retido), agendar, cancelar e "Puxar da base de novo". O patrocínio só pode ser editado pelo comercial, e o comercial só edita o patrocínio | `/studio/newsletter`, `app/api/_lib/ln-newsletter.ts`, RBAC `newsletter` |
| LN-3.09 | **Não feito, de propósito:** o envio de e-mail continua desligado (decisão do dono). A saída fica em `ln_email_saida` com estado `retido` | — |
| LN-3.10 | Link de descadastro em um clique em todo e-mail (token assinado por HMAC, sem sessão), `List-Unsubscribe` e `List-Unsubscribe-Post`. Descadastrar grava uma revogação nova | `/conta/descadastro`, `POST /api/publico/conta/descadastro` |
| LN-3.11 | Plano de migração abaixo (só documento, nada migrado) | este relatório |
| LN-3.12 | Eventos de funil por etapa (`cadastro_etapa_vista`, `cadastro_concluido`), seguir e deixar de seguir, alerta criado, newsletter assinada e cancelada. Todos só com consentimento de analytics | `lib/ln/eventos.ts` |

## Desvios do pacote, com motivo
- **Sem envio (LN-3.09):** o dono mantém o envio de e-mail desligado. Com isso o teste em Gmail, Outlook e Apple Mail fica pendente; o HTML segue as regras de compatibilidade (tabelas, estilo inline, sem imagem obrigatória).
- **Textos de consentimento:** vêm da microcopy do pacote e **ainda não têm revisão do jurídico**. A versão de cada texto leva `pendente-juridico`; trocar o texto exige versão nova, e o registro guarda a cópia exibida.
- **Etapa 1:** o e-mail é confirmado pelo link antes do cadastro, então a etapa 1 pede só nome e senha opcionais.
- **"Minha conta" no rodapé:** não entrou. O dono quer o "Entrar" do rodapé levando ao Studio.
- **Páginas `/conta`:** `no-store` explícito na política de cache, porque são dados da própria pessoa.

## LN-3.11 · Plano para os assinantes atuais da The Loyal
Hoje as inscrições ficam em `newsletter_subscribers` (DP-132): e-mail, nome opcional, versão do consentimento e estado `aguardando_confirmacao`. Nada foi enviado a ninguém.
1. **Jurídico primeiro:** confirmar se o consentimento antigo (versão gravada em cada linha) vale para a The Loyal nova ou se é preciso pedir de novo.
2. **Se valer:** criar um leitor por e-mail (sem senha, etapa 1) e um registro em `ln_consentimentos` com origem `migracao`, a versão antiga e o texto que a pessoa viu. Nada é marcado além do que a pessoa já aceitou.
3. **Se não valer:** o primeiro e-mail é só o pedido de confirmação, e o consentimento é gravado quando a pessoa clica.
4. **The Loyal Pro:** só convite, nunca inscrição automática.
5. A tabela antiga fica só para leitura até a migração ser conferida. Depois, sai numa migração própria.

## Achados e correções durante a fase
- `lib/ln/conta.ts` usava `node:crypto` e entrava nas telas do navegador. No servidor de desenvolvimento isso derrubava `/conta`. Tokens, senha e descadastro foram para `conta-segredos.ts`, e os tipos de campanha para `tipos-campanha.ts`.
- Uma etapa do cadastro que não mandava o nome o apagava (campo ausente virava `null`). Corrigido, com teste.

## Testes
- Novos: conta (11), e-mails (4), fila de alertas (2) e Newsletter do Studio (4). Também inventários de dados internos (13 rotas novas), origem da escrita (descadastro sem sessão), política de cache (`/conta`), RBAC e módulos do Studio.
- Bateria das áreas tocadas (`lib/ln`, `api/publico`, `api/studio/newsletter`, `api/studio/promocoes`, `lib/studio`, `packages/auth`, `packages/db`, cache e origem): **719 passando**, 0 falhas.
- `tsc --noEmit` limpo em `apps/web`, e eslint limpo nos arquivos tocados.

## Capturas
360, 768 e 1440 px, tema claro e escuro, em `/mnt/project-files/ln-2027/telas/fase-3/`. Todas foram feitas no build de e2e com banco em memória e dados de exemplo.
- `portal/01-entrar` a `08-descadastro-link-invalido`: entrar, link recebido, as 4 etapas do cadastro, Minha conta e descadastro com link inválido.
- `studio/s1-newsletter-painel` e `s2-newsletter-edicao` (360 e 1440).
