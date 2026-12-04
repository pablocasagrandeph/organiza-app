# Organiza

App de organização pessoal (PWA). Os dados ficam salvos só no celular de cada pessoa.

## Publicar no GitHub Pages (uma vez só)

1. Crie uma conta em github.com (grátis).
2. Clique em **New repository**, dê o nome `organiza`, deixe **Public** e crie.
3. Na página do repositório: **Add file → Upload files** e arraste todos os arquivos e pastas deste zip
   (inclusive a pasta `.github`; se o navegador não mostrar pastas ocultas, veja a observação abaixo). Clique em **Commit changes**.
4. Vá em **Settings → Pages**. Em *Source*, escolha **Deploy from a branch**, branch `main`, pasta `/ (root)` e salve.
5. Em **Settings → Actions → General**, em *Workflow permissions*, marque **Read and write permissions** e salve
   (isso deixa o robô salvar o cardápio).
6. Em **Actions**, abra "Atualizar cardápio do RU" e clique em **Run workflow** para testar.
7. Em 1 ou 2 minutos o app fica em `https://SEU-USUARIO.github.io/organiza/`.

No celular: abra o link no Chrome (ou Safari no iPhone) → menu → **Adicionar à tela inicial**.

## Atualizar o app depois

Suba os arquivos novos por cima dos antigos (Upload files → Commit). Na próxima vez que o app abrir com internet,
ele pega a versão nova. Os dados de cada pessoa continuam no celular dela.

## Cardápio automático

`.github/workflows/cardapio.yml` roda todo dia às 6h17 (horário de Brasília) e na segunda às 10h17,
executa `scripts/cardapio.py`, que lê https://www.ufrgs.br/prae/cardapio-restaurante-universitario/
e salva `cardapio.json`. O app lê esse arquivo. Se o site da UFRGS mudar o layout, o robô falha sem
apagar o cardápio anterior, e dá para escrever o cardápio manualmente no app.

Observação: se o upload pelo site não levar a pasta `.github`, crie o arquivo manualmente em
**Add file → Create new file**, com o nome `.github/workflows/cardapio.yml`, e cole o conteúdo.
