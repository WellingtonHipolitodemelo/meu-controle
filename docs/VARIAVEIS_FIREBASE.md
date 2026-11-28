# Configuração do Firebase por variáveis de ambiente

## Desenvolvimento local

Copie `.env.example` para `.env` e preencha os quatro valores da configuração
Web do seu projeto Firebase. O arquivo `.env` é local, está ignorado pelo Git
e não deve ser enviado ao repositório. O modelo `.env.example` contém apenas
campos de exemplo.

O arquivo `src/firebase.js` lê diretamente:

```js
const config = {
  apiKey: process.env.EXPO_PUBLIC_FIREBASE_API_KEY,
  authDomain: process.env.EXPO_PUBLIC_FIREBASE_AUTH_DOMAIN,
  projectId: process.env.EXPO_PUBLIC_FIREBASE_PROJECT_ID,
  appId: process.env.EXPO_PUBLIC_FIREBASE_APP_ID,
};
```

Reinicie o Expo após alterar o `.env`: `npx expo start --clear`.
Para gerar uma nova prévia web: `npm run export:web`.

## APK no Expo EAS

O `eas.json` seleciona os ambientes `preview` e `production`, sem armazenar
valores Firebase. O EAS não recebe o `.env` ignorado pelo Git.

No painel do projeto em expo.dev, em Environment variables, cadastre os mesmos
quatro nomes presentes no `.env.example` nos ambientes usados para o build.
Use a visibilidade Sensitive; essas variáveis públicas precisam estar
disponíveis durante a compilação. Não substitua os valores por textos como
`${EXPO_PUBLIC_FIREBASE_API_KEY}` no `eas.json`.

Depois de configurar o ambiente `preview`, gere o APK:

```sh
eas build --platform android --profile preview
```

Para buscar a configuração do EAS para o desenvolvimento local:

```sh
eas env:pull --environment preview
```

Confira o arquivo local criado pelo comando e mantenha-o fora do Git.

## Substituir a chave anteriormente publicada

A remoção do `eas.json` evita novos commits com valores fixos, mas não remove
os commits antigos nem invalida a chave. A rotação no Google Cloud é uma
etapa separada e precisa ser concluída na conta proprietária do projeto.

1. No Google Cloud Console, selecione o projeto Firebase e abra
   APIs e serviços → Credenciais.
2. Crie uma chave substituta no mesmo projeto, com restrições para as APIs
   Firebase necessárias. Não permita APIs externas, como Generative Language.
3. Atualize apenas `EXPO_PUBLIC_FIREBASE_API_KEY` no `.env` local e nos
   ambientes do EAS. Não coloque a nova chave no Git.
4. Gere novamente a prévia web e o APK, e valide login, leitura e gravação.
5. Após migrar os aplicativos, desative/exclua a chave anterior no console.
   APKs e prévias antigas que ainda usam essa chave deixarão de funcionar.

Os valores `authDomain`, `projectId` e `appId` identificam o projeto/aplicativo;
não são senhas e não precisam mudar ao substituir a chave do mesmo projeto.

Variáveis `EXPO_PUBLIC_` são incluídas no aplicativo compilado. O `.env`
mantém a configuração fora do código versionado, mas não a torna um segredo
no APK ou navegador. O controle de acesso aos dados depende do Firebase
Authentication e das regras do Firestore. Nunca use chaves administrativas,
contas de serviço ou senhas em variáveis `EXPO_PUBLIC_`.

## Referências oficiais

- [Variáveis no Expo EAS](https://docs.expo.dev/eas/environment-variables/)
- [Uso do .env no Expo](https://docs.expo.dev/eas/environment-variables/without-eas/)
- [Gerenciamento de chaves Firebase](https://firebase.google.com/docs/projects/api-keys)
