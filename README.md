# Meu Controle

Aplicativo de finanças pessoais para Android, desenvolvido por Wellington Hipolito de Melo para a disciplina ARA0089 — Programação para Dispositivos Móveis em Android, do curso de Análise e Desenvolvimento de Sistemas.

O Meu Controle permite organizar receitas e despesas, consultar o saldo e o histórico, acompanhar metas e registrar gastos por foto de cupom ou voz. O acesso utiliza e-mail e senha pelo Firebase Authentication, com dados financeiros no Cloud Firestore separados por usuário.

## Funcionalidades

- Receitas, despesas, saldo mensal e histórico.
- Contas, cartões, categorias, compras e dívidas.
- Metas, aportes, simulações e investimentos manuais.
- Recorrências e relatórios com exportação CSV.
- Leitura de cupons e registro por voz com confirmação.
- Consulta do dólar com data de referência e conversão de valores.

A cotação é uma taxa de referência, sem atualização de mercado em tempo real. As fotos dos cupons ficam no aparelho. O aplicativo exige internet para carregar e salvar os dados financeiros.

## Documentação

- [Respostas e gráficos originais do Google Forms - PDF](Meu%20Controle%20%E2%80%94%20Pesquisa%20de%20avalia%C3%A7%C3%A3o.pdf)
- [Respostas originais do Google Forms - CSV](Meu%20Controle%20%E2%80%94%20Pesquisa%20de%20avalia%C3%A7%C3%A3o.csv)
- [APK Android final 2.9.2](apk/Meu_Controle_2.9.2.apk)

- [Meu Controle — Word](docs/Meu%20Controle.docx)
- [Meu Controle — PDF](docs/Meu%20Controle.pdf)

## Executar o projeto

O projeto utiliza React Native, Expo e Firebase. Instale o Node.js e as dependências:

```sh
npm install
```

Copie `.env.example` para `.env` e preencha a configuração pública do seu aplicativo Firebase. Habilite o provedor E-mail/senha e configure o Firestore com as regras de `firestore.rules`.

```sh
npm start
```

Use um ambiente Expo compatível com a versão indicada em `package.json`. O reconhecimento nativo de voz requer o APK Android; no navegador, os pedidos podem ser digitados.

Os testes automatizados podem ser executados com `npm test`. As licenças dos recursos do OCR estão em `assets/ocr`.

## Configuração por ambiente

A configuração Firebase é lida do `.env` local e das variáveis do EAS nos builds em nuvem. O `eas.json` não contém chaves. Consulte [configuração e substituição da chave publicada](docs/VARIAVEIS_FIREBASE.md). A substituição da chave no console é uma etapa separada da correção do código.
