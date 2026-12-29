// Partes do sistema escondidas na tela, mas mantidas no banco e na API (voltar = trocar para true).
//
// Origem (2026-11-19): escondida a pedido do usuário depois da mudança para lotes. A planilha não tem coluna de
// origem, a importação não a preenche e o Site já mostra onde os lotes estão. Some o cadastro em Configuração, o
// campo do pacote, o filtro da lista do vendedor e os chips do catálogo; o que já estiver gravado fica intacto.
export const SHOW_ORIGIN = false

// Pedidos (2026-12-20): saem da tela com o processo de venda. Na produção não houve nenhum: o vendedor prospecta. Some
// a aba Pedidos e o botão do formulário na página do pacote; o contato comercial (e-mail e WhatsApp) continua. A tabela
// e a API ficam, com o que já estiver gravado (voltar = true).
export const SHOW_INQUIRIES = false
