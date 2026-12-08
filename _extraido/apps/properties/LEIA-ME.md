# Lunor Properties — pacote do app

`index.html` + `three.min.js` (já presente no launcher) formam o app inteiro, sem internet.

Para publicar no Launcher:
1. Compactar esta pasta em ZIP e cifrar como `properties.lcx` (AES-256-GCM, mesma chave da tabela `chaves`).
2. Enviar para o Storage em `apps/properties.lcx`.
3. Cadastrar `properties` no catálogo do servidor (status, versão) e liberar para as contas.
