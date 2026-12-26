# Publicação e configuração

Serviço existente: CentralAuto_Web. Repositório: grasielemarengo92-design/CentralAuto_Web.
O serviço publica automaticamente a branch main. A configuração atual do serviço no Render é a fonte de verdade; o render.yaml existente não foi aplicado como novo Blueprint.

## Estado desta versão

- Painel, estoque, fotos, campanhas, fichas, histórico de atendimento, transferência humana e resultados implementados.
- APIs protegidas por login; somente administradores acessam atendimento.
- Webhook valida assinatura, número de destino, ID do anúncio cadastrado, duplicatas e janela de atendimento.
- OpenAI extrai dados declarados. Preço e características são lidos do estoque e apresentados por código.
- Bot inicia pausado. Nunca ativar sem testar a conexão oficial com dados de teste.
- Testes locais usam respostas simuladas da Meta e OpenAI; não comprovam conectividade com contas reais.

## Primeiro acesso

1. Abra o site e escolha Configurar primeiro acesso.
2. Use o e-mail autorizado em ADMIN_EMAIL.
3. Consulte SETUP_CODE na aba Environment do Render e informe esse código no formulário.
4. Escolha uma senha de 12 a 72 caracteres. O código não substitui a senha e não funciona após criar o primeiro usuário.

## Plano gratuito escolhido

O disco do plano gratuito é temporário. Reinícios e publicações podem apagar usuários, veículos, fotos e conversas. Não usar para atendimento real nem armazenar dados indispensáveis sem backup.
No Render, a ativação do bot exige DATA_PERSISTENT=true, que só deve ser configurado depois de conectar um volume permanente e definir DATA_DIR para o caminho montado.
Uma alternativa futura é migrar para PostgreSQL e armazenamento de objetos; esta versão mantém SQLite para reaproveitar a estrutura existente.

## Credenciais pendentes

Preencha no Render, nunca no GitHub:

- WHATSAPP_ACCESS_TOKEN: token oficial com acesso ao número.
- WHATSAPP_PHONE_NUMBER_ID: identificador do número de destino.
- WHATSAPP_VERIFY_TOKEN: código escolhido para validação do webhook.
- META_APP_SECRET: segredo do aplicativo Meta.
- WHATSAPP_API_VERSION: versão suportada pelo aplicativo.
- OPENAI_API_KEY: chave da API da OpenAI.
- OPENAI_MODEL: modelo compatível com Chat Completions e resposta JSON; padrão gpt-4.1-mini.

Callback: https://centralauto-web.onrender.com/webhooks/whatsapp
Campo de assinatura da Meta: messages. Inclui mensagens recebidas e estados de entrega.

No painel, vincule o ID real de cada anúncio à campanha e ao veículo. Referências do tipo post, anúncios desconhecidos e contatos diretos não iniciam automação. Uma conversa publicitária já iniciada continua dentro da janela de 24 horas, mesmo quando as mensagens seguintes não repetem a referência.

## Limitações explícitas

- O botão Conectar WhatsApp com Meta abre o painel oficial. Embedded Signup/OAuth ainda depende de configurar e aprovar o aplicativo; não foi implementado como login integrado.
- Mensagens com áudio e imagens recebidas são encaminhadas ao humano; não há transcrição de mídia nesta versão.
- O vendedor deve assumir a conversa no painel antes de responder. Mensagens enviadas por um aplicativo externo não são detectadas automaticamente como transferência.
- Publicação automática de campanhas permanece pendente da integração com Marketing API; os rascunhos e registros antigos foram preservados.
- Não são enviados templates fora da janela de 24 horas.
- Fichas e relatórios mostram os 500 contatos mais recentes; uma conversa exibe até 2.000 mensagens.
- Envio com resultado incerto não é repetido automaticamente, evitando duplicatas. Conferir o WhatsApp e continuar pelo painel.
- Execução de fila é de uma única instância. Não aumentar réplicas usando SQLite.
- Verificação visual automatizada foi bloqueada por falha do navegador no ambiente de trabalho.

## Testes

Node.js 24: npm ci e npm test.
Os testes cobrem cadastro restrito, autenticação, estoque, campanhas, assinatura, contatos orgânicos, anúncio desconhecido, preço do estoque, deduplicação, continuação, transferência humana inclusive durante geração, sessão expirada, janela de envio e status.

## Referências oficiais consultadas

- https://developers.facebook.com/documentation/business-messaging/whatsapp/webhooks/reference/messages
- https://developers.facebook.com/documentation/business-messaging/whatsapp/embedded-signup/overview
- https://developers.openai.com/api/reference/resources/chat
- https://render.com/docs/disks
- https://render.com/docs/deploys
