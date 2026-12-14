# Auditoria de acessibilidade P5-01

## Auditoria automatizada

`axe-core` roda nos testes de `GuidePlayer` sobre slides de preparação e confirmação.
O conjunto cobre regras WCAG 2 A/AA, WCAG 2.1 A/AA e deve permanecer verde em
`npm test`.

Contrastes dos três temas são validados separadamente pelos testes de tokens.

## Verificação manual de teclado

Em desktop e celular com teclado externo:

1. Navegue pela aplicação usando apenas `Tab` e `Shift+Tab`.
2. Confirme que o foco é visível em links, botões, campos e opções.
3. Verifique que a busca aceita texto e que `ChoiceGrid` funciona com setas,
   `Enter`, `Espaço`, `Home` e `End`.
4. Use `ArrowRight`/`Enter` para avançar e `ArrowLeft` para voltar fora dos
   controles interativos.
5. Abra uma confirmação e verifique `Esc`, foco no botão de confirmação e
   retorno do foco ao acionador.
6. Execute os fluxos de sair, reiniciar, voltar ao histórico e retomar votação.
7. Confirme que controles desabilitados mostram seu motivo por texto associado.

## Verificação manual de leitor de tela

Testar em TalkBack (Android) e VoiceOver (iOS), preferencialmente em 360 x 640:

1. A região principal do guia anuncia seu título e o progresso "Passo X de Y".
2. O título do slide recebe foco ao mudar de etapa.
3. Alterações de salvar/erro e resultados registrados são anunciadas por
   `role="status"` ou `role="alert"`.
4. O slide atual, o tipo de ação e os resultados secretos têm nomes compreensíveis.
5. A grade de jogadores é anunciada como radiogrupo ou grupo de seleção múltipla.
6. Campos de busca têm rótulo associado e opções indisponíveis permanecem
   compreensíveis por seus motivos.
7. Diálogos anunciam título, descrição, consequência e botões.
8. Navegação no guia não força gesto ou reconhecimento sonoro como única forma
   de executar uma ação.

## Resultado

- [ ] Desktop com teclado
- [ ] Android/TalkBack
- [ ] iOS/VoiceOver
- [ ] Tema Crepúsculo
- [ ] Tema Noite
- [ ] Tema Dia
