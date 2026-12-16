# LGPD e consentimentos (requisitos técnicos)

> Requisitos de implementação. **A base legal, os textos e a política de privacidade são definidos pelo jurídico** antes da Fase 3. Não publique texto jurídico escrito por IA sem revisão.

1. **Coleta mínima:** e-mail obrigatório; perfil, cargo, empresa e área opcionais e explicados ("isso ajuda a mandar conteúdo que faz sentido para você").
2. **Consentimento por finalidade:** um registro `Consentimento` por finalidade, nunca uma caixa única. Nenhuma caixa pré-marcada.
3. **Imutável e auditável:** registros não são editados; revogar cria novo registro `aceito=false`. Guardar versão e cópia do texto exibido.
4. **Compartilhamento com patrocinador:** consentimento específico por webinar/estudo, com o nome do patrocinador no texto. Exportação bloqueada sem ele (teste automatizado).
5. **Descadastro em um clique** em todo e-mail (link e cabeçalho `List-Unsubscribe` + `List-Unsubscribe-Post`).
6. **Direitos do titular** na Conta LN: ver dados, baixar dados (JSON), corrigir, excluir conta. Exclusão anonimiza em até 15 dias (ou o prazo que o jurídico definir) e remove de listas de envio na hora.
7. **Cookies e analytics:** respeitar o gerenciador de preferências já existente no rodapé.
8. **Segurança:** dados pessoais fora de logs; exportações do comercial registradas (quem, quando, quantos registros).
