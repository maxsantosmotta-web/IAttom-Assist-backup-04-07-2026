# IAttom Assist — candidato de alertas administrativos (NÃO PUBLICAR)
22/12/2026. Projeto separado de revisão, não importado pela plataforma.
Base API em produção: c5ac17f8181e8b740110aaa02d82288310983800 (deploy df173884-09be-4b77-ba4c-162532829d96).
Base frontend em produção: 62624d16327a2f5c58a98da5f61a4a0af6220290 (deploy efa89923-2499-450b-b6f4-573fda5ded34).
Nenhuma mudança nos branches ativos, variáveis, bancos, DNS, checkout, preços, layout, cache ou serviços Railway.

## Validado no telefone
Laboratório separado enviou os eventos simulados; Chrome mostrou advertência de possível spam após vários seguidos. O print confirma entrega, não confirma inequivocamente telefone bloqueado. A versão oficial usa a marca, ícone existente, texto curto, tag individual, deduplicação e intervalos. Chrome pode ainda advertir/silenciar; não desativar proteções. O mesmo domínio do app é necessário para usar a permissão específica do site oficial.

## Candidato
- events, provider-events: classificação exata; cobrança positiva real; rejeita tentativas, testes, histórico e renovação. Google Play exige evidência extra de pedido não-teste e primeira cobrança.
- queue.sql: somente esquema novo, com chave única, cursor e fila persistente; desligado por padrão. Não executado no banco.
- queue: inscrição restrita a FCM (Android Chrome); envio sequencial, retentativas, remoção de endpoints expirados; sem dados de cliente no push. Entrega é pelo menos uma vez em falha entre envio e commit; mesma tag reduz repetição visual. Não prometer entrega garantida pelo Android.
- observer: consultas de leitura, janelas de 1h e sobreposição de 5min; processamento fora de cadastro/checkout. Atenção: Clerk usa data de criação para excluir histórico, cadastro antigo que só confirma depois da ativação precisa de uma regra validada em staging. Google Play exige adaptador oficial ainda não implementado e verificado.
- owner-router: rascunho do router, autenticado pelo Clerk/requireAdmin, apenas proprietário com email verificado. Necessita revisão de tipos/build/rate-limit; não está montado.
- AdminPushPage: candidato React, link direto para ativar/desativar; não está no App.tsx ainda. O worker tem escopo /admin/alertas/ e não substitui /sw.js.
- Testes: node --test *.test.mjs. 19 testes offline; banco/provider/sender simulados (não é regressão completa).

## Checklist obrigatório antes de ir ao ar
1. Criar teste da API e frontend com bancos e chaves de teste próprios; não clonar e reutilizar variáveis de produção: index.ts executa migrações, configuração de webhook Stripe, backfill e reidratação na inicialização.
2. Confirmar Google Play orders.get: estado PROCESSED, valor pago positivo, correspondência ao token e produto, prova de que não é compra de teste; para assinatura, prova de primeira cobrança sem renovação/upgrade, inclusive transição de trial se aplicável. Não emitir mensagem se a prova faltar. Implementar o adaptador oficial de leitura e testar com dados representativos sem compras reais.
3. Validar Stripe em modo de teste via fixtures verificados, confirmar eventos e metadados exclusivos da conta IAttom, assegurar exclusão de transações de outro produto, e validar a regra de cadastro (incluindo vinculação posterior e Google OAuth). Testar perda/reconexão, revogação, erro de provedor, reinício e concorrência. O atual candidato normaliza exclusivamente eventos do servidor; não criar endpoint público para injetar eventos.
4. Instalar web-push 3.6.7 no pacote API e atualizar lockfile em branch de validação; gerar VAPID separado, privado em ambiente seguro, nunca incluir chave no código. Integrar sendNotification com timeout de 10s, TTL e urgência normal, poll/delivery com relógio de 15s e exclusão mútua.
5. Montar router em /api/admin/push antes de rotas administrativas legadas; adicionar exclusivamente rota direta /admin/alertas/ protegida por proprietário. Vite proxy encaminha /api ao backend privado. Não editar layout, rotas comerciais, guard, worker raiz, manifest, assets ou planos. Validar /admin, cadastro, login, checkout e entrega de créditos, verificando o diff final e scripts que alteram build/dist.
6. Com tudo em verde, publicar API com feature flag desativado, depois frontend; comparar checks de saúde, guardar os dois deploys atuais e só liberar após aceite. Ativar no celular dentro do app oficial. Desabilitar flag e restaurar deploy exato imediatamente diante de regressão. Não apagar tabelas automaticamente nem reverter dados comerciais; interromper consumidor e conservar audit trail.
7. Desativar o serviço de laboratório após conclusão, sem remover infraestrutura oficial.

Referências técnicas: https://developers.google.com/android-publisher/api-ref/rest/v3/orders/get ; https://developers.google.com/android-publisher/api-ref/rest/v3/orders ; https://docs.stripe.com/payments/existing-customers .
