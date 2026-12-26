# Ativar o WhatsApp da Só Carros

O bot usa respostas prontas e guarda na ficha os dados que reconhece na conversa, como nome, cidade, intenção de financiar, entrada e troca. Uma conversa automática começa quando o WhatsApp identifica um anúncio ativo cadastrado em Campanhas. Se o cliente pedir outro carro, o bot busca o modelo no estoque da loja. Quando o modelo não está disponível, registra o encaminhamento na ficha e avisa o cliente.

## 1. Preparar a conta Meta

1. Entre em [Meta for Developers](https://developers.facebook.com/apps/) com acesso ao portfólio da Só Carros. Abra o aplicativo da loja ou crie um com o caso de uso do WhatsApp.
2. Em **WhatsApp → Configuração da API**, selecione o número comercial. Copie o **ID do número de telefone**. Esse ID é diferente do número que o cliente disca.
3. Se o número já estiver no WhatsApp Business do celular, use a opção de coexistência quando a Meta a oferecer para a conta. Se só houver migração do número, confirme o efeito no aplicativo antes de aceitar. Para uma verificação inicial, você também pode usar um número de teste da Meta.
4. Em **Configurações do aplicativo → Básico**, copie o **Segredo do aplicativo**.
5. Em **Configurações do negócio → Usuários → Usuários do sistema**, selecione ou crie um usuário do sistema. Atribua a ele o aplicativo e a conta do WhatsApp da loja. Gere um token para o aplicativo com **whatsapp_business_messaging** e **whatsapp_business_management**. O token temporário da tela da API serve para teste.
6. Anote a versão da Graph API indicada pela Meta para o aplicativo. Use o formato **vNN.0**.

[Documentação da Meta](https://developers.facebook.com/documentation/business-messaging/whatsapp/overview/) · [Coleção oficial da Cloud API](https://www.postman.com/meta/whatsapp-business-platform/collection/wlk6lh4/whatsapp-cloud-api)

## 2. Salvar as variáveis no Render

Abra [Environment do CentralAuto_Web](https://dashboard.render.com/web/srv-davs30142hec73dva4i0/env) e use **Add Environment Variable**.

| Nome | Valor |
| --- | --- |
| WHATSAPP_ACCESS_TOKEN | Token do usuário do sistema da Meta |
| WHATSAPP_PHONE_NUMBER_ID | ID do número de telefone |
| META_APP_SECRET | Segredo do aplicativo |
| WHATSAPP_API_VERSION | Versão da Graph API do aplicativo |
| WHATSAPP_VERIFY_TOKEN | Já configurado no Render. Use o mesmo valor na Meta no próximo passo |

Salve com **Save, rebuild, and deploy** e espere o serviço ficar ativo. Os valores secretos devem ser inseridos somente no Render e, para o token de verificação, também no formulário do webhook da Meta. O bot de palavras-chave não usa OPENAI_API_KEY.

## 3. Conectar o webhook

1. No aplicativo Meta, abra **WhatsApp → Configuração**, localize **Webhooks** e edite o callback.
2. Use **https://centralauto-web.onrender.com/webhooks/whatsapp** como URL de callback e o valor de **WHATSAPP_VERIFY_TOKEN** como token de verificação.
3. Verifique e salve. Assine o campo **messages** e confira se o aplicativo também está inscrito na conta comercial do WhatsApp à qual o número pertence. A inscrição da conta é necessária para receber seus eventos.

[Documentação oficial de inscrição da conta e webhooks](https://www.postman.com/meta/whatsapp-business-platform/documentation/wlk6lh4/whatsapp-cloud-api?entity=folder-066d0881-3f31-4f0c-accc-d0fa2e4b2ed9)

## 4. Cadastrar e testar

1. No painel, abra **Estoque de veículos**. Cadastre as fotos e comece a descrição pelo modelo. Para envio automático quando pedirem fotos, use JPEG ou PNG de até 5 MB por arquivo.
2. Em **Campanhas**, vincule o **ID do anúncio**, como consta no Gerenciador de Anúncios da Meta, ao veículo certo.
3. Em **Conexões**, clique em **Ativar atendimento** e teste de outro número. Abra uma conversa pelo anúncio e envie **Quero saber o preço**. Confira a resposta e a ficha em **Atendimento**. Peça informações sobre outro carro. Teste um modelo ausente e confirme o encaminhamento ao vendedor. Em outra conversa, faça um contato direto que nunca veio de um anúncio e confirme que o bot não responde.
4. Na ficha, use **Assumir conversa** para interromper o bot antes de responder como vendedor.

O número de teste da Meta permite verificar o envio, mas a origem publicitária deve ser validada com um anúncio real que abra conversa no número vinculado. No plano gratuito do Render, reinícios podem apagar estoque, fotos, conversas e a ativação. Use essa configuração para testes. Para conservar dados reais, vincule armazenamento permanente antes de usar em produção.
