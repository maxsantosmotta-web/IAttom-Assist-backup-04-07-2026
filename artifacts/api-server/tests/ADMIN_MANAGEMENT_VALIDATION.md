# Validação administrativa — 31/12/2026

Escopo: seis melhorias em branches de teste, não autoriza publicação oficial. O backend e frontend oficiais permanecem em branches separadas.

## Pontos de restauração verificados no Railway
- Frontend oficial: 39970765cc3e44af42e33e93917e5254bf83d24e; deploy 5a35f4f8-d525-4007-94b7-6dd887fe8fcd (SUCCESS).
- Backend oficial: 3736277eaa9f9acb250310dc3e4fd20eacaa9fe9; deploy e05c9eed-f7f2-4dfa-8969-b49fc162c329 (SUCCESS).
- Prévia visual: acdd08f3950aecd90c458c63c697619c53821a36; deploy 91c53f26-3902-4610-895f-06f1c5a8fb90.
- Frontend de integração: 06398524b5ede3a92945f42400a1bf1ad3b266f7.

## Testes locais (sem serviços oficiais)
1. Compilar frontend e backend pelo build padrão de cada branch. Os scripts legados transformam fontes durante a compilação; não versionar as alterações geradas.
2. node --test artifacts/api-server/tests/*.test.mjs (15 testes)
3. node --test artifacts/iattom-assist/tests/*.test.mjs (3 testes)
4. Em uma instalação separada de @electric-sql/pglite, definir PGLITE_MODULE para o caminho absoluto de dist/index.js. Executar:
   - node artifacts/api-server/tests/adminAuditSql.integration.mjs
   - node artifacts/api-server/tests/registrationAttributionSql.integration.mjs
   - node artifacts/api-server/tests/adminRoutes.integration.mjs (depois do build padrão do backend).
O último usa Express, rotas reais, PostgreSQL WASM efêmero, Clerk e Stripe simulados e credenciais de custos desabilitadas. Nunca aponta para DATABASE_URL oficial. Validou autorização de acesso (401/403/200 com identidades simuladas), origem sem sobrescrita, CSV filtrado, evento de recusa, cobertura indisponível, alterações administrativas e ledger, rollback em tentativa inválida. Não substitui autenticação Clerk real.

## Próxima implantação: exclusivamente serviço isolado
- Identificar serviços/banco e confirmar que nenhuma variável aponta para produção. Não copiar credenciais oficiais. Não usar serviço que registra webhook oficial.
- Aplicar somente ao banco de teste vazio/fixtures as migrações 20261231_admin_management_audit.sql e 20261231_admin_registration_source.sql. A auditoria bloqueia alterações administrativas de planos/créditos/saldos quando a migração está ausente.
- Validar com contas Clerk de teste e Stripe em modo teste; testar captura de origem pelos links etiquetados (utm_source=instagram, facebook, email, google_search, google_play, direct). Cadastros sem evidência ficam Não identificado. Não confundir OAuth com origem. A entrada real do app Google Play ainda requer validação.
- Pagamentos: eventos Stripe recentes, limitados ao escopo das contas cadastradas. Google Play recusas/cancelamentos não implementados; exibidos como indisponíveis.
- Custos: credenciais de faturamento de consulta em servidor, com escopo explícito de projeto/chave dedicado. Não reutilizar chave de produção no teste. Variáveis opcionais: IATTOM_COST_OPENAI_ADMIN_KEY, IATTOM_COST_OPENAI_PROJECT_ID, IATTOM_COST_FAL_BILLING_KEY, IATTOM_COST_FAL_GENERATION_KEY_ID, IATTOM_COST_HEYGEN_READ_KEY, IATTOM_COST_HEYGEN_GENERATION_KEY_ID. Sem configuração, a interface mostra indisponibilidade, nunca zero fictício. OpenAI consulta /v1/organization/costs; fal.ai consulta /v1/models/billing-events; HeyGen consulta /v3/requests. Documentação oficial consultada 31/12/2026. Não publicar valores nem margem automática antes de reconciliar custos, Stripe/Google Play e moeda.
- Margem manual é cálculo não persistente e não representa lucro líquido contábil. Auditoria cobre edição de usuário, ajuste de créditos e definição de saldos; não cobre bloqueios, exclusões ou ações externas.
- Só publicar em produção após homologação completa e autorização explícita de Max; confirmar novamente os deploys de restauração, migrações e plano de rollback.
