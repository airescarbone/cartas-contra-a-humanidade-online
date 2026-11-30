# Cartas Contra a Humanidade — Online PT-BR

Jogo multiplayer online em tempo real baseado integralmente no PDF *Cards Against Humanity Português* (Licença Creative Commons BY-NC-SA 2.0).

## Funcionalidades
- **Baralho completo em PT-BR:** 457 cartas brancas + 92 cartas pretas (incluindo `ESCOLHA 2` e `COMPRE 2 / ESCOLHA 3`).
- **Cartas em Branco & Customizadas:** suporte a 3 cartas em branco editáveis na mão e criação de cartas customizadas no lobby.
- **Multiplayer Online:** salas privadas com código e link de convite (`?sala=XXXX`), estado autoritativo via Socket.IO e reconexão automática.

## Deploy Gratuito no Render.com
1. Conecte este repositório no [Render](https://render.com) como **Web Service** (ou **Blueprint** usando `render.yaml`).
2. **Build Command:** `npm install && npm run build`
3. **Start Command:** `npm start`

## Rodar Localmente
```bash
npm install
npm run build
npm start
```
Acesse `http://localhost:3000`.
