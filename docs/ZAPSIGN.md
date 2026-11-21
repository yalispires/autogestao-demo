# ZapSign (assinatura eletrônica de contratos)

Na tela **Contratos**, o botão "Enviar para assinatura" pode criar o contrato **de verdade** no ZapSign. Sem token configurado, o sistema continua no **modo simulado** de sempre (nada sai do computador).

## Como ligar (ambiente de teste, "sandbox")

1. No ZapSign sandbox (`sandbox.app.zapsign.com.br`), gere o token em **Configurações → Integrações → API ZapSign**.
2. Na pasta do projeto, copie `.env.example` para `.env.local` e preencha:

   ```
   ZAPSIGN_API_TOKEN=cole-aqui-o-token-do-sandbox
   ZAPSIGN_AMBIENTE=sandbox
   ```

3. **Reinicie o servidor** (`npm run dev`): as variáveis só são lidas na partida.
4. Abra Contratos. Aparece "**ZapSign conectado** (ambiente de teste)" e o botão vira **Enviar para assinatura (ZapSign)**.

> O token é secreto. Fica só no `.env.local` (o git ignora esse arquivo). Nunca cole o token no chat, em mensagens, no código nem em prints. Se ele aparecer em algum lugar indevido, gere outro no ZapSign e apague o antigo.

## Como funciona

- O navegador **nunca vê o token**. Ele fala com rotas do próprio sistema (`/api/zapsign/enviar`, `/status` e `/config`), e só o servidor conversa com o ZapSign.
- **Enviar:** o sistema monta o texto do contrato (Markdown) com os dados que já tem (aluno, pacote, valores, forma de pagamento, vigência), cria o documento no ZapSign e guarda o código e o **link de assinatura**. O aluno é o signatário, com assinatura na tela.
- **E-mail:** por padrão o ZapSign **não** envia e-mail. Marque "Também enviar o link por e-mail ao aluno" se quiser (aparece só se o aluno tem e-mail). Você também pode **Copiar link** e mandar pelo WhatsApp.
- **Atualizar situação:** consulta o ZapSign. Se o aluno já assinou, o contrato vira **assinado** e aparece **Abrir contrato assinado** (o link do arquivo dura 60 minutos; é só gerar de novo).
- Contrato criado no ZapSign de verdade **não aceita** o botão manual "Registrar assinatura": só o ZapSign confirma.
- Cada contrato enviado fica na auditoria (a mudança de situação do contrato).

## Segurança e limites (leia antes de publicar)

- **Não há login ainda.** As rotas `/api/zapsign/*` ficam abertas a quem abrir o sistema. Em teste local, tudo bem. **Não coloque o token na Vercel** enquanto o link estiver aberto a qualquer pessoa: ligue antes a proteção de acesso da Vercel (Deployment Protection) ou espere o login da Fase 7.
- O ambiente padrão é **sandbox** (sem validade jurídica). `ZAPSIGN_AMBIENTE=producao` só deve ser usado com contrato revisado, plano contratado e login funcionando.
- O texto do contrato é um **modelo simples**: partes, objeto, valores, pagamento e vigência. As cláusulas jurídicas (cancelamento, remarcação, prazos) **ainda não existem** e precisam ser definidas e revisadas pela empresa. O texto avisa isso no rodapé.
- Dados do aluno (nome, CPF, endereço, telefone, e-mail) vão para o ZapSign dentro do contrato. Em teste, use dados de teste.
- **Ainda não existe:** aviso automático do ZapSign (webhook). Hoje a situação só atualiza quando alguém clica em "Atualizar situação". O webhook precisa de servidor com banco de dados (Fase 7). Também não há envio por WhatsApp, local de assinatura personalizado nem logo da empresa no documento.

## Na Vercel (quando for a hora)

Project → Settings → Environment Variables: `ZAPSIGN_API_TOKEN` e `ZAPSIGN_AMBIENTE`. Depois, faça um novo deploy. Só faça isso com a proteção de acesso ligada.

## Arquivos

- `src/lib/zapsign.ts`: configuração, validação do pedido, chamadas ao ZapSign (só servidor).
- `src/app/api/zapsign/{config,enviar,status}/route.ts`: as rotas.
- `src/domain/contratoTexto.ts`: texto do contrato.
- `src/domain/finance.ts`: `registrarEnvioZapsign`, `confirmarAssinaturaZapsign`.
- Testes: `src/lib/zapsign.test.ts` e `src/domain/contrato-zapsign.test.ts` (o ZapSign é simulado nos testes: nenhum chamou a internet).
