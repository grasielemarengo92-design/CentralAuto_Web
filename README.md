# Só Carros — Central de atendimento

Painel de estoque e qualificação de leads de anúncios para a Só Carros, Sinop-MT. Evolução do projeto CentralAuto_Web.

## Executar

Node.js 24. Instale com `npm ci` e execute com `npm start`.
Configure ADMIN_EMAIL, SETUP_CODE e JWT_SECRET no ambiente. No primeiro acesso, use o endereço autorizado e o código de configuração, e escolha sua senha.

## Recursos

- Estoque com fotos, preço, características e situação.
- Vínculo entre anúncio da Meta, campanha e veículo.
- Conversas, ficha de qualificação, controle humano e registro de vendas.
- Webhook com assinatura, deduplicação e origem publicitária validada.
- OpenAI para extração de informações declaradas; valores dos veículos vêm do banco.
- Contas, rascunhos e histórico do projeto anterior preservados.

## Publicação atual

O serviço existente usa a branch main e deploy automático no Render. Por decisão da administração, permanece no plano gratuito, com armazenamento temporário. O bot fica pausado até configurar as credenciais e armazenamento permanente.

**A integração real com Meta/OpenAI ainda depende de credenciais e teste com a conta da loja.** O botão da Meta abre o painel oficial; Embedded Signup não está habilitado. Publicação automática de anúncios e transcrição de mídia não fazem parte desta entrega.

Veja [DEPLOYMENT.md](DEPLOYMENT.md) para configuração, limitações e primeiro acesso.

## Verificação

`npm test` executa os testes automatizados com Meta e OpenAI simuladas. Não envia mensagens reais.

