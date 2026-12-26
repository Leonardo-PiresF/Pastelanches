# Totem de autoatendimento · Pastelanches

O totem abre o site em `#/totem`, em tela cheia, no Chrome do próprio totem (Windows).
O cliente escolhe, paga e leva a senha impressa. O pedido cai no painel como
"Totem · Comer aqui" ou "Totem · Para levar".

## Como as peças se encaixam

```
Tela do totem (Chrome, modo quiosque)
   │  pedido ──────────────► Supabase ──► Painel da loja
   │  cartão ──► Agente TEF (127.0.0.1:7777, no próprio totem) ──► TEF da Stone ──► pinpad
   └─ senha ──► impressora Sweda (impressão direta, sem janela)
```

- **Pix:** QR na tela. A equipe confere o comprovante e toca em "Marcar como pago" no painel.
- **Cartão:** depende do modo escolhido em Painel > Entrega e QR > Totem:
  - **No caixa:** o cliente paga no caixa mostrando a senha (funciona hoje).
  - **Simulação:** aprova sem cobrar, para testar o fluxo inteiro. Não deixar ligado com a loja aberta.
  - **Maquininha do totem:** cobra no pinpad pelo agente TEF. Se o agente ou o pinpad não responderem, o totem volta sozinho para "pague no caixa".
- **Dinheiro:** no caixa.

Com cartão aprovado no pinpad, o pedido já chega **PAGO** no painel, com bandeira e NSU
para conferir no extrato da Stone. Se o pedido não conseguir ser gravado depois da
aprovação, o agente desfaz a cobrança na hora.

## Antes de tudo: verificar o que já existe

Rode `verificar-totem.bat` no totem. Ele só lê: mostra se o AutoTEF já está instalado e
respondendo, o pinpad, a impressora, o Node e o Chrome, e salva em `resultado-totem.txt`.
Se o AutoTEF já estiver lá, não reinstale: o agente usa o que está ativo.

## Link do totem

O totem só abre pelo link completo, com a chave, que aparece em
Painel > Entrega e QR > Totem (`#/totem/CHAVE`). Cole esse link na linha `set "URL=..."`
do `abrir-totem.bat`. Sem a chave, ele mostra "Totem não liberado".

## Instalação no totem (pode fazer já, sem a Stone)

1. **Impressora:** deixe a Sweda como impressora padrão do Windows, com papel de 80 mm.
   Faça uma página de teste pelo próprio Windows.
2. **Node.js:** instale a versão LTS (nodejs.org). É o que roda o agente TEF.
3. **Pasta:** copie a pasta `totem` deste projeto para `C:\PastelanchesTotem\totem`.
4. **Configuração do agente:** dentro de `agente-tef`, copie `config.exemplo.json` para
   `config.json`. Deixe `"adaptador": "simulador"` até a Stone liberar o TEF.
5. **Inicialização automática:** Win+R, `shell:startup`, e crie ali um atalho para
   `C:\PastelanchesTotem\totem\abrir-totem.bat`. Ele sobe o agente e abre o Chrome em
   tela cheia com impressão direta.
6. **Não mexer no que já existe:** o `PsTotem.bat` e a pasta `C:\Delphin` ficam como estão.
   Se precisar voltar ao sistema antigo, é só tirar o atalho novo da inicialização.

Para sair do modo quiosque: Alt+F4 (com teclado). Sem teclado, 5 toques rápidos no logo
recarregam a página.

## Testes antes da Stone

| Teste | Como | Esperado |
|---|---|---|
| Impressão | Fazer um pedido no totem com Pix | Senha sai na Sweda, sem janela |
| Fluxo do cartão | Painel: modo **Simulação**; pagar no crédito | Tela "Siga as instruções", aprovado, pedido PAGO no painel |
| Agente local | Painel: modo **Maquininha do totem**, agente com `"adaptador": "simulador"` | Igual ao anterior, agora passando pelo agente |
| Recusa | Com o simulador do agente, total terminado em ,13 | Mensagem de pagamento não aprovado |
| Desistência | Simulação: "Cancelar pagamento". Maquininha: X vermelho do pinpad | Volta para a escolha do pagamento |
| Agente fora do ar | Fechar a janela "Agente TEF" | Totem oferece cartão "no caixa" |
| Ocioso | Deixar o totem parado 90 s no meio de um pedido | Volta ao início, sacola vazia |

## Última etapa: Stone

Já recebido: a **chave TEF (SAK / número lógico)**, gerada no portal da Stone.
Ela é privada: vai só no `config.json` do totem, nunca no Git nem em print.

A integração usa o **AutoTEF**, o serviço de TEF da Stone que roda no próprio totem
(Windows) em `http://localhost:8000`. O adaptador `adaptadores/stone.mjs` já está
escrito para ele (ativação, pinpad conectado, cobrança, estorno) e testado contra um
AutoTEF simulado.

Falta:

1. **Stone Code** (código do estabelecimento): está no app/portal da Stone ou com o atendimento.
2. **Confirmar com a Stone** que o produto é o AutoTEF para o pinpad do totem, e pedir o
   instalador para Windows (`InstallWindows.ps1`) e o número de série do pinpad, se pedirem.
3. **Perguntar onde a chave TEF (SAK) entra** na instalação do AutoTEF. A documentação
   pública não mostra esse campo.
4. **Instalar o AutoTEF no totem** (PowerShell como administrador):
   `.\InstallWindows.ps1 -StoneCode <STONE CODE> -SerialNumber <SERIAL DO PINPAD> -State 'BA' -City 'Paulo Afonso' -DirectoryInstalation 'C:\AutoTEFSlim\'`
5. **Configurar o agente:** no `config.json`, `"adaptador": "stone"` e, em `"stone"`,
   o `stoneCode` e a `sak`.
6. **Teste real:** uma venda pequena no débito, conferir no painel (PAGO, bandeira, ATK)
   e no portal da Stone, e fazer o estorno pelo portal.

No AutoTEF não há como interromper uma cobrança pela tela: para desistir, o cliente
aperta o X vermelho do pinpad. O totem já mostra essa instrução no modo "Maquininha do totem".

Documentação: https://autotef.readme.io/reference/introdu%C3%A7%C3%A3o
