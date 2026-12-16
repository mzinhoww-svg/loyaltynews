# Fase 3 · Conta LN e newsletters

**Objetivo:** transformar visitante em cadastro qualificado (perfil, favoritos, alertas) e separar a newsletter em duas: The Loyal (diária, consumidor) e The Loyal Pro (semanal, profissional).
**Branch:** `fase-3-conta` · **Flags:** `conta`, `newsletter_pro`
**Pré-requisito do negócio:** textos de consentimento e política de privacidade aprovados pelo jurídico (ver `04-dados/lgpd-consentimentos.md`).
**Referências:** `modelos.ts` (Usuario, Favorito, Alerta, Consentimento, EdicaoNewsletter) · W6 · `microcopy.md`

---

### LN-3.01 · Autenticação
- **O quê:** reaproveitar a solução atual do "Entrar"; adicionar link mágico por e-mail (se não houver) mantendo senha como opção; sessão segura; leitor (`papel = leitor`) separado de usuários do Studio.
- **Testes:** leitor não acessa o Studio; link mágico expira em 15 min e é de uso único.

### LN-3.02 · Modelos
- **O quê:** campos de perfil em Usuario; Favorito, Alerta, Consentimento (imutável).

### LN-3.03 · Cadastro em etapas
- [ ] LN-3.03a Etapa 1: e-mail + link mágico ou senha
- [ ] LN-3.03b Etapa 2: perfil (consumidor ou profissional), com explicação
- [ ] LN-3.03c Etapa 3: cargo, empresa, área (só profissional; tudo opcional)
- [ ] LN-3.03d Etapa 4: programas para seguir (busca + selos), newsletters, consentimentos separados e não marcados
- **Pronto quando:** progresso salvo entre etapas; dá para pular as opcionais; volta sem perder dados.
- **Testes:** funil medido por etapa; nenhum consentimento pré-marcado (teste).

### LN-3.04 · Área da conta
- [ ] Perfil (editar dados)
- [ ] Programas seguidos
- [ ] Alertas (por programa e/ou tipo; pausar; excluir)
- [ ] Newsletters (assinar/cancelar cada uma)
- [ ] Consentimentos (histórico legível, revogar)
- [ ] Meus dados (baixar JSON, excluir conta com confirmação)

### LN-3.05 · Ações públicas ligadas à conta
- **O quê:** "Seguir programa" na página do programa; "Criar alerta" em `/campanhas` e na página da campanha. Sem conta: abrir cadastro e, ao concluir, aplicar a ação pedida.

### LN-3.06 · Disparo de alertas
- **O quê:** ao publicar campanha, notificar quem segue o programa (origem ou destino) ou o tipo; agrupar em um e-mail por pessoa por dia; não reenviar a mesma campanha.
- **Testes:** dedupe; respeito a alerta pausado e a consentimento revogado.

### LN-3.07 · Modelos de e-mail
- [ ] The Loyal (diária): campanhas ativas, agenda da semana, notícias, guia, espaço patrocinado
- [ ] The Loyal Pro (semanal): movimentos do mercado, dado da semana (com fonte), mudanças em programas, agenda profissional, webinar, espaço patrocinado
- [ ] E-mail de alerta de campanha
- [ ] E-mails transacionais (link mágico, boas-vindas, confirmação)
- **Pronto quando:** responsivos, legíveis no modo escuro, testados em Gmail (web e app), Outlook e Apple Mail; versão texto.

### LN-3.08 · Studio: módulo Newsletter
- **O quê:** montar edição com os blocos de `EdicaoNewsletter`, puxando campanhas, mudanças, notícias e agenda da base; pré-visualizar; enviar teste; agendar; histórico de envios.
- **Pronto quando:** bloco de patrocínio só editável pelo comercial; resto pela redação.

### LN-3.09 · Integração com o serviço de e-mail
- **O quê:** usar o serviço que a The Loyal já usa (confirmar em LN-0.01); listas/segmentos por newsletter e perfil.

### LN-3.10 · Descadastro e cabeçalhos
- **O quê:** link de descadastro de um clique em todo e-mail; `List-Unsubscribe` e `List-Unsubscribe-Post`.

### LN-3.11 · Assinantes atuais da The Loyal
- **O quê:** plano de migração dos assinantes atuais para "The Loyal" mantendo a inscrição, e convite opcional para a Pro. **Validar com o jurídico se precisa de novo consentimento.**

### LN-3.12 · Analytics e relatório da Fase 3

---

## Critérios de aceite da fase
- [ ] Consentimento registrado por finalidade, com versão do texto.
- [ ] Descadastro em um clique em todos os e-mails.
- [ ] E-mails testados nos principais clientes e no modo escuro.
- [ ] Conclusão do cadastro medida por etapa.
- [ ] Baixar e excluir dados funcionando.
