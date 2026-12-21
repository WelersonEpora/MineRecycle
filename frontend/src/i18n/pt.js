export default {
  app: {
    name: 'MineRecycle',
    tagline: 'Ativos de mineração à venda',
    hmlBanner: 'HOMOLOGAÇÃO: ambiente de testes. Nada aqui vale para a produção.'
  },
  nav: {
    catalog: 'Catálogo',
    sellerArea: 'Área do vendedor',
    myAccess: 'Meu acesso',
    login: 'Entrar (vendedor)',
    logout: 'Sair',
    language: 'Idioma'
  },
  enums: {
    source: { linked_system: 'Sistema', family: 'Família comercial', subfamily: 'Subfamília', manual: 'Personalizado' },
    lotStatus: { available: 'Disponível', sold: 'Vendido', unavailable: 'Indisponível' },
    type: { bulk: 'A granel', equipment: 'Equipamento' },
    category: {
      refractories: 'Refratários',
      electrical: 'Elétrica',
      piping: 'Tubulação',
      process_equipment: 'Equipamentos de processo',
      office: 'Escritório',
      other: 'Outros'
    },
    location: {
      conceicao_do_araguaia: 'Conceição do Araguaia',
      uberaba: 'Uberaba',
      niquelandia: 'Niquelândia',
      belo_horizonte: 'Belo Horizonte',
      at_supplier: 'No fornecedor',
      to_be_confirmed: 'A confirmar'
    },
    status: {
      draft: 'Rascunho',
      awaiting_release: 'Aguardando liberação',
      active: 'Ativo',
      under_negotiation: 'Em negociação',
      sold: 'Vendido',
      inactive: 'Inativo'
    },
    kind: {
      photo: 'Foto',
      datasheet: 'Ficha técnica',
      drawing: 'Desenho',
      list: 'Lista',
      proposal: 'Proposta'
    },
    visibility: { public: 'Público', restricted: 'Restrito', internal: 'Interno' },
    role: { seller: 'Vendedor', admin: 'Administrador' },
    linkState: { valid: 'Válido', expired: 'Expirado', revoked: 'Revogado' },
    action: { open: 'Abriu o link', view_package: 'Viu o pacote', download: 'Baixou arquivo' },
    stage: {
      mapped: 'Mapeado',
      contacted: 'Contatado',
      link_sent: 'Link enviado',
      viewed: 'Viu o material',
      visited: 'Visitou o local',
      proposal: 'Proposta recebida',
      declined: 'Recusou',
      withdrew: 'Desistiu',
      not_considered: 'Não considerada',
      winner: 'Vencedora'
    },
    nda: { none: 'Não', sent: 'Enviado', signed: 'Assinado' }
  },
  common: {
    all: 'Todos',
    search: 'Buscar',
    save: 'Salvar',
    saving: 'Salvando…',
    cancel: 'Cancelar',
    close: 'Fechar',
    edit: 'Editar',
    delete: 'Excluir',
    create: 'Criar',
    back: 'Voltar',
    loading: 'Carregando…',
    yes: 'Sim',
    no: 'Não',
    none: 'Nenhum',
    optional: 'opcional',
    previous: 'Anterior',
    next: 'Próxima',
    pageOf: 'Página {page} de {pages}',
    results: 'nenhum resultado | 1 resultado | {n} resultados',
    download: 'Baixar',
    open: 'Abrir',
    copy: 'Copiar',
    copied: 'Copiado',
    actions: 'Ações',
    confirmDelete: 'Excluir definitivamente? Não dá para desfazer.'
  },
  dialog: {
    confirm: 'Confirmar',
    typeToConfirm: 'Para confirmar, digite',
    deleteFileTitle: 'Excluir arquivo'
  },
  catalog: {
    title: 'Ativos de mineração à venda',
    intro:
      'Equipamentos e materiais de um projeto de mineração desativado, organizados em pacotes de venda. Os preços não são publicados: compradores qualificados recebem um link de acesso com a documentação completa.',
    type: 'Tipo',
    location: 'Local',
    status: 'Situação',
    empty: 'Nenhum pacote com esses filtros.',
    lots: 'nenhum lote | 1 lote | {n} lotes',
    soldOf: '{sold} de {total} vendidos',
    packageId: 'ID do pacote',
    viewPackage: 'Ver pacote',
    highlight: { lots: 'lote | lote | lotes' }
  },
  gallery: {
    title: 'Fotos',
    photos: 'fotos',
    photoN: 'Foto {n}',
    enlarge: 'Ampliar a foto {n}',
    previous: 'Foto anterior',
    next: 'Próxima foto',
    fullscreen: 'Tela cheia',
    seeAll: 'Ver todas',
    seeAllN: 'Ver todas as {n} fotos',
    backToPhoto: 'Voltar à foto',
    filterCount: '{n} de {total} fotos',
    noPhotosForFilter: 'Nenhuma foto para este filtro.'
  },
  package: {
    number: 'Pacote {number}',
    description: 'Descrição',
    photos: 'Fotos',
    documents: 'Documentos',
    noDocuments: 'Nenhum documento disponível.',
    noDocumentsForFilter: 'Nenhum documento para este filtro.',
    clearFilters: 'Limpar filtros',
    lots: 'Lotes',
    noLots: 'Nenhum lote.',
    searchLots: 'Nº, descrição, fornecedor, família ou site',
    restrictedHint:
      'Há documentação restrita deste pacote ({n} arquivo) disponível para compradores qualificados por link de acesso. | Há documentação restrita deste pacote ({n} arquivos) disponível para compradores qualificados por link de acesso.',
    buyerBanner: 'Você está vendo este pacote pelo link de acesso “{label}”, válido até {date}. Os documentos restritos estão incluídos.',
    sellerBanner: 'Você entrou como vendedor: tudo fica visível, inclusive os arquivos restritos.',
    editInSellerArea: 'Editar na área do vendedor',
    restricted: 'Restrito',
    lineFiles: 'Arquivos deste item',
    noPhotos: 'Ainda sem fotos.'
  },
  access: {
    opening: 'Abrindo seu link de acesso…',
    missingToken: 'Este endereço não contém um link de acesso. Use o link completo que você recebeu.',
    title: 'Seu acesso',
    validUntil: 'Válido até {date}',
    packages: 'Pacotes compartilhados com você',
    noSession: 'Nenhum link de acesso ativo. Abra o link que você recebeu para ver os documentos restritos.',
    endSession: 'Encerrar acesso',
    ended: 'Acesso encerrado.'
  },
  login: {
    title: 'Entrada do vendedor',
    email: 'E-mail',
    password: 'Senha',
    submit: 'Entrar'
  },
  seller: {
    lots: 'Lotes',
    level: 'Nível',
    site: 'Site',
    lotCount: 'Lotes',
    soldOf: '{sold} de {total} vendidos',
    automaticNote: 'Pacote automático: a importação o criou com os lotes de valor "{value}" na coluna "{level}" da planilha. Daqui em diante, os lotes são seus: a importação não mexe mais neles.',
    manualNote: 'Pacote personalizado: você escolhe os lotes.',
    addLots: 'Adicionar lotes',
    removeLots: 'Tirar do pacote',
    removeLotsConfirm: 'Tirar {n} lote do pacote? O lote continua no sistema e nos outros pacotes. | Tirar {n} lotes do pacote? Os lotes continuam no sistema e nos outros pacotes.',
    lotsAdded: '{n} lote adicionado. | {n} lotes adicionados.',
    lotsRemoved: '{n} lote retirado do pacote. | {n} lotes retirados do pacote.',
    // Resultado lote a lote (ESP-12): os que não entraram ou não saíram, com o motivo.
    lotsRejected: {
      LOT_ALREADY_IN_PACKAGE: 'Já estava no pacote: {lots}.',
      LOT_NOT_IN_PACKAGE: 'Não estava no pacote: {lots}.',
      LOT_NOT_FOUND: 'Lote não encontrado (pode ter sido apagado na Limpeza geral): {n}.'
    },
    lotHistory: 'Histórico de lotes',
    lotHistoryHint: 'Quem incluiu ou retirou lotes deste pacote, e quando. A reordenação não entra.',
    lotHistoryEmpty: 'Nenhuma inclusão ou retirada registrada.',
    lotHistoryAdd: '{name} incluiu {n} lote | {name} incluiu {n} lotes',
    lotHistoryRemove: '{name} retirou {n} lote | {name} retirou {n} lotes',
    lotHistoryUnknown: 'Usuário excluído',
    saleConfirmTitle: 'Lotes já vendidos',
    saleConfirmMessage: '{n} lote deste pacote já foi vendido (pela planilha ou em outro pacote). Marcar o pacote como vendido mesmo assim? | {n} lotes deste pacote já foram vendidos (pela planilha ou em outro pacote). Marcar o pacote como vendido mesmo assim?',
    saleConfirmLabel: 'Marcar como vendido',
    saleDone: 'Pacote vendido: {n} lote marcado como vendido em todos os pacotes. | Pacote vendido: {n} lotes marcados como vendidos em todos os pacotes.',
    unsaleDone: 'Venda desfeita: {released} lote(s) voltaram; {stillSold} continuam vendidos por outro motivo.',
    packages: 'Pacotes',
    accessLinks: 'Links de acesso',
    settings: 'Configuração',
    users: 'Usuários',
    account: 'Minha conta',
    newPackage: 'Novo pacote',
    storShort: 'Doc.',
    exportPackages: 'Exportar pacotes',
    exportPackage: 'Exportar pacote',
    importPackages: 'Importar pacotes',
    importPackage: 'Importar pacote',
    pendingShort: 'pendente',
    lineCount: 'Itens',
    attachmentCount: 'Arquivos',
    updated: 'Atualizado',
    noPackages: 'Nenhum pacote ainda.',
    viewPublic: 'Ver página',
    tabs: { details: 'Dados', lots: 'Lotes', packages: 'Pacotes', attachments: 'Fotos e arquivos', buyers: 'Compradores', salePlan: 'Plano de venda', links: 'Links de acesso' },
    fields: {
      number: 'ID',
      numberHint: 'Identificação do pacote, usada no endereço da página pública e mostrada no catálogo (#12). Preenchido sozinho. Não muda depois de criado.',
      numberLockedHint: 'Identificação do pacote, usada no endereço da página pública. Não muda depois de criado.',
      name: 'Nome público (inglês)',
      nameHint: 'Aparece no catálogo e no link do comprador.',
      storFolder: 'Pasta no STOR',
      storFolderHint: 'Nome da pasta do pacote no STOR, escrito exatamente igual. Só vendedores veem.',
      storNumbers: 'Ativos',
      storNumbersShort: 'Ativos',
      storNumbersHint: 'Números dos ativos na planilha de estratégia de vendas, ex.: 1, 6 (ativos 1 e 6). Ordenam as listas; o comprador não vê. Não é o ID do pacote.',
      storDocumentsPending: 'Pendentes de validação (não importar ainda):',
      storDocumentsPendingHint: 'A importação de uma planilha marcada pede confirmação.',
      type: 'Tipo',
      category: 'Categoria',
      origin: 'Origem',
      originChoose: 'Escolha a origem',
      originNone: 'Sem origem',
      responsible: 'Responsável',
      responsibleHint: 'Pessoa da equipe que cuida do pacote. A página do pacote mostra o contato dela (e-mail e WhatsApp, em Minha conta) e os pedidos do formulário chegam já com ela. Sem responsável, ou com um sem contato, a página mostra o contato da equipe.',
      responsibleNone: 'Sem responsável',
      responsibleInactive: 'inativo',
      responsibleShown: 'A página do pacote mostra o contato dele.',
      responsibleNoContact: 'Sem contato preenchido em Minha conta: a página do pacote mostra o contato da equipe.',
      responsibleTeamShown: 'A página do pacote mostra o contato da equipe.',
      originHint: 'De onde vieram os ativos (opcional). É diferente do site, que diz onde os lotes estão hoje.',
      categoryHint: 'Define a cor e o ícone do cartão no catálogo quando o pacote não tem foto.',
      location: 'Locais',
      locationsHint: 'Marque todos os locais onde há itens do pacote. Use "A confirmar" enquanto não souber.',
      storDocuments: 'Documentos STOR',
      storDocumentsHint: 'Códigos das planilhas deste pacote no STOR (7 dígitos, separados por vírgula). O código está no começo do nome do arquivo baixado. Só vendedores veem.',
      description: 'Descrição',
      help: 'Ajuda: {field}'
    },
    saved: 'Salvo.',
    editDetails: 'Editar dados do pacote',
    statusActions: {
      title: 'Mudar situação',
      active: 'Ativar',
      under_negotiation: 'Marcar em negociação',
      sold: 'Marcar como vendido',
      inactive: 'Desativar',
      draft: 'Voltar para rascunho',
      awaiting_release: 'Marcar aguardando liberação'
    },
    responsibleMine: 'Meus pacotes',
    selectPage: 'Selecionar os pacotes desta página',
    selectAllFiltered: 'Selecionar os {n} pacotes filtrados',
    selectedCount: '{n} pacote selecionado | {n} pacotes selecionados',
    bulkResponsible: 'Definir responsável',
    bulkRemoveResponsible: 'Remover responsável',
    bulkApply: 'Aplicar',
    clearSelection: 'Limpar seleção',
    bulkDone: 'Nenhum pacote mudou. | {n} pacote alterado. | {n} pacotes alterados.',
    deletePackage: 'Excluir pacote',
    deletePackageTitle: 'Excluir pacote',
    deletePackageConfirm: 'O pacote “{name}” será excluído com as fotos e os arquivos dele. Os lotes continuam no sistema. Não dá para desfazer.',
    addLine: 'Adicionar item',
    editLine: 'Editar item',
    importSpreadsheet: 'Importar itens',
    deleteLineTitle: 'Excluir item',
    deleteLineConfirm: 'Excluir o item {itemNo}?',
    unitHint: 'Normalizada automaticamente (UN, pç → PC; MT → M…)'
  },
  table: {
    refresh: 'Atualizar tabela',
    perPage: 'Por página',
    report: 'Página {page} de {pages} ({total} no total)',
    pages: 'Páginas',
    first: 'Primeira página',
    last: 'Última página'
  },
  lots: {
    newLot: 'Novo lote',
    newLotIntro: 'O número é gerado pelo sistema (a partir de 10000). A importação da planilha nunca mexe neste lote: ele só muda por esta tela. Não é possível excluí-lo depois.',
    newLotStatusHint: 'Indisponível: o comprador não vê o lote até ele ser posto à venda.',
    newLotPackagesHint: 'O lote não entra sozinho em nenhum pacote: inclua-o pela aba Pacotes do lote ou pela página do pacote.',
    newLotCreated: 'Lote {number} criado.',
    createdInSystem: 'Criado no sistema',
    createdBy: 'Criado no sistema por {name} em {date}',
    createdByUnknown: 'Criado no sistema em {date}',
    systemLotHint: 'A importação da planilha não mexe neste lote: ele só muda por esta tela.',
    lotData: 'Dados do lote',
    systemEditIntro: 'Lote criado no sistema: os campos só mudam por aqui. O lote continua nos mesmos pacotes.',
    systemStatusIntro: 'Lote criado no sistema: não há planilha a seguir, então a situação é sempre a escolhida aqui. A venda de pacote continua valendo antes.',
    statusSetBy: 'Situação definida por {name} em {date}',
    statusSetByUnknown: 'Situação definida em {date}',
    menu: 'Lotes',
    lotNumber: 'Lote',
    title: 'Descrição',
    supplier: 'Fornecedor',
    linkedSystem: 'Sistema vinculado',
    family: 'Família comercial',
    subfamily: 'Subfamília',
    site: 'Site',
    storage: 'Armazenamento',
    sheetStorage: 'Armazenamento na planilha',
    storageBulkTitle: 'Definir armazenamento',
    storageBulkIntro: 'Define o armazenamento do {n} lote selecionado. | Define o armazenamento dos {n} lotes selecionados.',
    storageEditIntro: 'Deixe vazio para tirar o valor. A edição vale até uma reimportação trazer outro valor para o lote.',
    storageSheet: 'Na planilha: {value}',
    storageUseSheet: 'Usar o valor da planilha',
    storageEditedBy: 'Editado por {name} em {date}',
    storageEditedByUnknown: 'Editado em {date}',
    storageBulkDone: 'Nenhum lote mudou. | {n} lote alterado. | {n} lotes alterados.',
    priority: 'Prioridade',
    sheetPriority: 'Prioridade na planilha',
    priorityBulkTitle: 'Definir prioridade',
    priorityBulkIntro: 'Define a prioridade de venda do {n} lote selecionado. | Define a prioridade de venda dos {n} lotes selecionados.',
    priorityEditIntro: 'Prioridade de venda (fase): número inteiro de 1 a 99, 1 primeiro. Só a equipe vê. Deixe vazio para tirar o valor. A edição vale até uma reimportação trazer outro valor para o lote.',
    priorityBulkDone: 'Nenhum lote mudou. | {n} lote alterado. | {n} lotes alterados.',
    priorityPackageHint: 'A prioridade do pacote é a menor entre os lotes dele.',
    selectedCount: '{n} lote selecionado | {n} lotes selecionados',
    status: 'Situação',
    sheetStatus: 'Situação na planilha',
    packages: 'Pacotes',
    files: 'Arquivos',
    none: 'Nenhum lote.',
    emptyValue: '(vazio)',
    withdrawn: 'Retirado da planilha',
    showWithdrawn: 'Só os retirados da planilha',
    description: 'Descrição do vendedor',
    descriptionHint: 'Texto livre sobre o lote. A importação não apaga.',
    fromSheet: 'Dados da planilha',
    edited: 'Editado',
    fieldsEditedHint: 'Cada campo editado vale até uma importação trazer outro valor para ele',
    fieldsEditIntro: 'Os campos da planilha editados aqui valem até uma importação trazer outro valor para o campo deste lote. O lote continua nos mesmos pacotes.',
    soldBySheet: 'Vendido pela planilha',
    soldByPackage: 'vendido por este pacote',
    createPackage: 'Criar pacote deste lote',
    noPackages: 'Este lote não está em nenhum pacote.',
    packagesHint: 'Pacotes em que este lote está. Arquivos do lote aparecem em todos eles.',
    editLot: 'Editar lote',
    valueNewBadge: 'novo',
    valueNewHint: 'Valor novo: nenhum outro lote o usa. Vai aparecer como uma opção nova nos filtros.',
    valueUseNew: 'Usar novo valor: "{value}"',
    valueLotCount: '1 lote | {n} lotes',
    valueRespelled: 'Já existe como "{value}" e será gravado assim.',
    valueUseExisting: 'Usar este',
    valueClear: 'Limpar',
    systemStatus: 'Situação no sistema',
    adjustStatus: 'Ajustar situação',
    adjustStatusTitle: 'Ajustar situação do lote',
    adjustStatusIntro: 'O ajuste vale sobre a planilha até uma importação trazer outro STATUS para este lote. A venda de pacote continua valendo antes.',
    followSheet: 'Seguir a planilha',
    followSheetHint: 'Sem ajuste: valem o STATUS da planilha e a venda dos pacotes.',
    statusNote: 'Nota (opcional)',
    statusNoteHint: 'Por que a situação mudou, ex.: "negociação com X caiu". Só os vendedores veem.',
    manualBy: 'Ajustado à mão por {name} em {date}',
    manualByUnknown: 'Ajustado à mão em {date}',
    manualHint: 'Vale até uma importação trazer outro STATUS para este lote.',
    soldByPackageBlock: 'Vendido por um pacote. Para mudar a situação, desfaça a venda do pacote (aba Pacotes).',
    withdrawnBlock: 'Retirado da planilha: a situação não pode ser ajustada.',
    importLots: 'Importar lotes',
    exportLots: 'Exportar lotes',
    exportHint: 'Planilha com todos os lotes (menos os retirados), no formato da importação. Os filtros da tela não se aplicam.',
    total: '{n} lote | {n} lotes',
    selected: '{n} selecionado | {n} selecionados',
    selectFiltered: 'Selecionar os {n} do filtro',
    clearSelection: 'Limpar seleção',
    pickerTitle: 'Adicionar lotes ao pacote',
    pickerHint: 'Filtre e marque os lotes. Os que já estão no pacote não aparecem.',
    addSelected: 'Adicionar {n} lote | Adicionar {n} lotes',
    back: 'Lotes',
    imported: 'Importado em'
  },
  lotImport: {
    ignored: 'O lote {lots} foi ignorado por ter sido criado no sistema. Para alterá-lo, use a tela do lote. | Os lotes {lots} foram ignorados por terem sido criados no sistema. Para alterá-los, use a tela do lote.',
    title: 'Importar lotes',
    intro: 'Envie a planilha de lotes (aba "Matriz de lotes"). Só as colunas de lote são lidas; colunas de preço e as demais são ignoradas. Nada é gravado antes de você confirmar.',
    chooseFile: 'Escolher arquivo',
    reading: 'Lendo a planilha…',
    sheet: 'Aba',
    headerRow: 'Cabeçalho na linha {row}',
    blocked: 'A planilha tem problemas que impedem a importação. Corrija e envie de novo.',
    errorRow: 'Linha {row}',
    summaryTitle: 'O que vai mudar',
    created: 'Lotes novos',
    updated: 'Lotes alterados',
    restored: 'Voltaram à planilha',
    withdrawn: 'Saíram da planilha (ficam como retirados)',
    unchanged: 'Sem mudança',
    statusChanges: 'Mudanças de situação',
    disagreements: 'Vendidos no sistema, mas não na planilha',
    disagreementsHint: 'Continuam vendidos. Atualize a coluna STATUS da planilha.',
    manualCleared: 'Ajustes manuais substituídos pela planilha',
    storageCleared: 'Edições de armazenamento substituídas pela planilha',
    storageClearedHint: 'A planilha traz outro valor de Storage (armazenamento) para estes lotes, então o valor editado deixa de valer.',
    priorityCleared: 'Edições de prioridade substituídas pela planilha',
    priorityClearedHint: 'A planilha traz outro valor de Priority (prioridade) para estes lotes, então o valor editado deixa de valer.',
    fieldsCleared: 'Campos editados substituídos pela planilha',
    fieldsClearedHint: 'A planilha traz outro valor para estes campos editados no sistema, então a edição deixa de valer.',
    manualClearedHint: 'O STATUS destes lotes mudou na planilha, então a situação ajustada à mão deixa de valer.',
    packagesCreated: 'Pacotes automáticos novos (rascunho)',
    more: 'e mais {n}',
    confirm: 'Importar',
    done: 'Importação concluída: {created} novos, {updated} alterados, {withdrawn} retirados, {packages} pacotes novos.',
    nothing: 'Nada muda: a planilha está igual ao sistema.',
    codes: {
      LOT_SHEET_NO_HEADER: 'Não achei o cabeçalho (coluna "Lot Number") nas primeiras linhas desta aba.',
      LOT_SHEET_MISSING_COLUMNS: 'Faltam colunas: {fields}.',
      LOT_SHEET_TOO_MANY_ROWS: 'A aba tem linhas demais.',
      LOT_SHEET_EMPTY: 'A aba não tem lotes.',
      LOT_NUMBER_EMPTY: 'Lote sem número.',
      LOT_NUMBER_DUPLICATE: 'Número de lote repetido ({value}; primeira vez na linha {firstRow}).',
      LOT_TITLE_EMPTY: 'Lote sem descrição (Title / Equipment Description).',
      LOT_STATUS_UNKNOWN: 'STATUS desconhecido: "{value}". Use "Sold", "Collected by court officer" ou deixe vazio.',
      LOT_PRIORITY_INVALID: 'Priority inválida: "{value}". Use um número inteiro de 1 a 99 ou deixe vazio.',
      LOT_VALUE_TOO_LONG: 'Texto longo demais em {field} (máximo {max}).'
    }
  },
  attachments: {
    upload: 'Enviar',
    uploading: 'Enviando… {percent}%',
    files: 'Arquivos',
    kind: 'Tipo',
    visibility: 'Visibilidade',
    line: 'Item',
    packageLevel: 'Pacote inteiro',
    title: 'Título',
    titleSingleOnly: 'Título (só para um arquivo)',
    tags: 'Tags',
    tagsPlaceholder: 'Digite e tecle Enter',
    tagsHint: 'Opcional. Na página do pacote, o filtro dos lotes mostra só os arquivos cujas tags (ou título) combinam.',
    removeTag: 'Tirar a tag {tag}',
    chooseFiles: 'Escolher arquivos',
    dropOrPaste: 'ou arraste para cá, ou cole uma imagem com Ctrl+V',
    maxFiles: 'Até {n} arquivos por envio.',
    readyCount: '{n} arquivo pronto para enviar | {n} arquivos prontos para enviar',
    clearFiles: 'Limpar',
    removeFile: 'Tirar {name} da lista',
    duplicatesSkipped: 'Um arquivo repetido foi ignorado. | {n} arquivos repetidos foram ignorados.',
    overflowSkipped: 'Limite de {max} arquivos por envio: {n} ficaram de fora.',
    proposalRestricted: 'Propostas nunca são públicas.',
    internalNote: 'Interno: só vendedores logados veem, nunca o comprador com link.',
    publicPhotoNote: 'O público vê só as fotos redimensionadas, sem os metadados da câmera.',
    photos: 'Fotos',
    documents: 'Documentos',
    empty: 'Nenhum arquivo ainda.',
    moveUp: 'Subir',
    moveDown: 'Descer',
    makePublic: 'Tornar público',
    makeRestricted: 'Tornar restrito',
    size: 'Tamanho',
    uploadedAt: 'Enviado',
    addFiles: 'Adicionar arquivos',
    addFilesHint: 'Fotos e documentos. Também dá para arrastar arquivos para esta página ou colar uma imagem com Ctrl+V.',
    dropToAdd: 'Solte para adicionar os arquivos',
    uploaded: '{n} arquivo enviado. | {n} arquivos enviados.'
  },
  links: {
    noCompany: 'Sem empresa',
    companyHint: 'O link de uma empresa marca "Link enviado" para ela em cada pacote do link, e cada acesso conta para a etapa dela.',
    new: 'Novo link de acesso',
    newForPackage: 'Novo link para este pacote',
    edit: 'Editar link de acesso',
    label: 'Comprador / identificação',
    buyerEmail: 'E-mail do comprador',
    note: 'Observação interna',
    expiresAt: 'Válido até',
    packages: 'Pacotes',
    state: 'Situação',
    accesses: 'Acessos',
    lastAccess: 'Último acesso',
    created: 'Criado',
    createdBy: 'por {name}',
    revoke: 'Revogar',
    revokeTitle: 'Revogar link',
    revokeConfirm: 'Revogar o link “{label}”? O comprador perde o acesso na hora.',
    logs: 'Registro de acessos',
    noLogs: 'Nenhum acesso ainda.',
    empty: 'Nenhum link de acesso ainda.',
    createdTitle: 'Link criado',
    createdInfo: 'Envie este link ao comprador. Por segurança ele só aparece agora: copie antes de fechar.',
    noEligible: 'Só pacotes que não estão em rascunho nem inativos podem ser compartilhados.',
    when: 'Quando',
    what: 'O quê',
    from: 'IP / navegador'
  },
  salePlan: {
    estimate: 'Estimativa',
    replacement: 'Reposição',
    currency: 'Moeda',
    plannedOn: 'Plano original',
    expectedOn: 'Conclusão prevista',
    approvedOn: 'Aprovação da recomendação',
    plannedShort: 'Planejado',
    expectedShort: 'Previsto',
    approvedShort: 'Aprovação',
    delay: 'Atraso',
    days: '{n} dia | {n} dias',
    statusNote: 'Situação',
    nextStep: 'Próximo passo',
    empty: 'Este pacote ainda não tem plano de venda. Use "Editar" ou importe a planilha de acompanhamento (aba Summary).',
    updated: 'Alterado em {date} por {name}.',
    teamOnly: 'Só a equipe vê. Os valores nunca aparecem no catálogo nem no link do comprador.',
    editTitle: 'Editar plano de venda',
    invalidAmount: 'Digite um valor (só números).'
  },
  rates: {
    title: 'Câmbio',
    help: 'Usado no painel de vendas para converter para dólar os valores em reais e euros. Qualquer vendedor pode atualizar.',
    usdBrl: '1 dólar (USD) em reais (R$)',
    eurUsd: '1 euro (EUR) em dólares (USD)',
    updated: 'Atualizado em {date} por {name}.',
    none: 'Ainda sem câmbio.',
    saved: 'Câmbio atualizado.'
  },
  sales: {
    menu: 'Painel de vendas',
    title: 'Painel de vendas',
    intro: 'Como está a venda de cada pacote e onde cada empresa está. Entram os pacotes à venda (ativos, em negociação e aguardando liberação) e os que têm empresas ou plano de venda. Só a equipe vê.',
    totals: {
      packages: '{n} pacote | {n} pacotes',
      companies: '{n} empresa | {n} empresas',
      recentLinks: '{n} link acessado nos últimos 7 dias | {n} links acessados nos últimos 7 dias',
      proposals: '{n} proposta recebida | {n} propostas recebidas',
      estimate: 'estimativa somada: {value}'
    },
    rates: 'Câmbio: 1 USD = {brl} · 1 EUR = {usd} (atualizado em {date} por {name}).',
    noRates: 'Sem câmbio cadastrado: valores em reais e euros não são convertidos para dólar.',
    changeRates: 'Alterar em Configuração',
    byPackage: 'Por pacote',
    byCompany: 'Por empresa',
    phase: 'Fase',
    noPhase: 'Sem fase',
    searchPackage: 'Buscar pacote (nome ou nº)',
    searchCompany: 'Buscar empresa ou pacote',
    empty: 'Nada para mostrar com estes filtros.',
    cols: { companies: 'Empresas', linked: 'Com link', viewed: 'Viram', visited: 'Visitaram', proposals: 'Propostas' },
    packagesNote: 'A fase é a menor prioridade dos lotes do pacote. Cada coluna conta as empresas que chegaram àquele ponto, também as que já passaram dele. Estimativa e reposição em dólar pelo câmbio (o valor original embaixo, quando é outra moeda); datas, situação e próximo passo vêm do plano de venda do pacote. A melhor oferta entra com as propostas (próxima etapa). Clique no pacote para ver as empresas.',
    companiesNote: 'Uma linha por empresa em cada pacote: a mesma empresa aparece uma vez para cada pacote de que participa. Clique na linha para mudar a etapa, registrar contato e ver o histórico.'
  },
  buyers: {
    menu: 'Compradores',
    title: 'Compradores',
    intro: 'Cadastro único das empresas compradoras: a mesma empresa pode participar de vários pacotes, cada um na sua etapa. Só a equipe vê.',
    empty: 'Nenhuma empresa ainda.',
    newCompany: 'Nova empresa',
    editCompany: 'Editar empresa',
    deleteCompany: 'Excluir empresa',
    deleteCompanyConfirm: 'Excluir {name}? Só dá para excluir empresa que não participa de nenhum pacote e não tem links.',
    company: 'Empresa',
    package: 'Pacote',
    openPackage: 'abrir pacote',
    companyPage: 'Página da empresa',
    kindPlaceholder: 'Sucateiro, trader...',
    fields: {
      name: 'Nome',
      kind: 'Tipo',
      contactName: 'Pessoa de contato',
      email: 'E-mail',
      phone: 'Telefone',
      origin: 'Origem',
      nda: 'NDA',
      ndaDate: 'Data do NDA',
      notes: 'Observações'
    },
    origins: { referral: 'Indicação', direct: 'Contato direto', previousConsultancy: 'Consultoria anterior' },
    ndaHelp: 'Acordo de confidencialidade (Non-Disclosure Agreement). É da empresa e vale para todos os pacotes.',
    ndaAllPackages: 'vale para todos os pacotes',
    noContact: 'Sem contato cadastrado',
    searchCompany: 'Buscar empresa',
    packagesInFunnel: 'Pacotes',
    notInFunnel: 'Ainda não participa de nenhum pacote. Abra um pacote e use "Adicionar empresas".',
    links: 'Links',
    stage: 'Etapa',
    closed: 'Encerradas',
    close: 'Encerrar como',
    autoStage: 'Marcada pelo sistema',
    stageHint: 'Link enviado e Viu o material mudam sozinhos (ao gerar o link e quando ele é aberto); o sistema nunca faz a etapa voltar. As outras etapas você marca.',
    linkAccess: 'Link e acesso',
    linkSentOn: 'Link em {date}',
    noLink: 'Sem link ainda',
    notViewed: 'ainda não abriu',
    viewed: 'viu {n} vez, a última em {date} | viu {n} vezes, a última em {date}',
    visit: 'Visita',
    visited: 'Visitou',
    lastContact: 'Último contato',
    nextStep: 'Próximo passo',
    note: 'Observações',
    registerContact: 'Registrar contato',
    contactDate: 'Data do contato',
    contactPlaceholder: 'Telefone, e-mail, reunião: o que foi conversado',
    addContact: 'Registrar',
    history: 'Histórico',
    bySystem: 'sistema',
    events: {
      entered: 'Entrou no pacote como {to}',
      stageChange: 'Etapa: {from} → {to}',
      imported: 'Importado da planilha de acompanhamento como {to} ({rows})',
      contact: 'Contato: {text}'
    },
    removeFromFunnel: 'Tirar do pacote',
    removeConfirm: 'Tirar {company} de {pkg}? O histórico desta empresa no pacote se perde.',
    panelIntro: 'Os possíveis compradores deste pacote e onde cada um está. Clique na empresa para mudar a etapa, registrar contatos e ver o histórico.',
    emptyFunnel: 'Nenhuma empresa neste pacote.',
    addCompanies: 'Adicionar empresas',
    noCompaniesToAdd: 'Nenhuma outra empresa. Crie uma em "Nova empresa".',
    inPackages: 'em {n} pacote | em {n} pacotes',
    addN: 'Adicionar ({n})',
    selectAll: 'Selecionar todas',
    linkSelected: 'Gerar link para as selecionadas ({n})',
    linksCreated: 'Links gerados',
    linksCreatedInfo: 'Um link por empresa, só com este pacote, válido por 30 dias. Copie cada um e mande como já faz: o endereço só aparece agora.'
  },
  salesMap: {
    open: 'Importar planilha de acompanhamento',
    title: 'Importar a planilha de acompanhamento',
    intro: 'Lê os blocos de compradores da planilha (cabeçalho com Package e Company) e cria as empresas e as inclui nos pacotes, quando ainda não estão lá. A aba de resumo (Summary, cabeçalho com Category e Package) vira o plano de venda dos pacotes que ainda não têm. Nada é gravado antes de você confirmar. Os valores das ofertas ainda não são lidos.',
    counters: { rows: 'linhas lidas', packages: 'pacotes com correspondência', companiesNew: 'empresas novas', companiesExisting: 'empresas que já existem', rowsNew: 'empresas novas nos pacotes', rowsSkipped: 'já estavam no pacote', plansNew: 'planos de venda novos', plansSkipped: 'pacotes que já têm plano' },
    offersLater: '{n} linhas têm valor de oferta: eles entram com as propostas, na próxima etapa.',
    packagesTitle: 'Pacotes',
    packagesHint: 'Cada pacote da planilha (e cada venda do Summary) vai para um pacote do sistema. "Não importar" deixa as linhas dele de fora.',
    inSummary: 'Summary, fase {phase}',
    onlySummary: 'só no Summary',
    plansNew: 'Planos de venda novos',
    plansSkipped: 'Pacotes que já têm plano de venda (ficam como estão)',
    sheetPackage: 'Na planilha',
    rows: 'Linhas',
    systemPackage: 'No sistema',
    skip: '— Não importar —',
    suggested: { name: 'sugerido: mesmo nome', partial: 'sugerido: nome parecido' },
    divergencesTitle: 'Divergências',
    noDivergences: 'Nenhuma divergência.',
    merge: 'é a mesma empresa',
    merged: 'Tratadas como a mesma empresa:',
    unmerge: 'desfazer',
    companiesNew: 'Empresas novas',
    rowsNew: 'Empresas novas nos pacotes',
    rowsSkipped: 'Já estavam no pacote (ficam como estão)',
    confirm: 'Importar',
    done: 'Pronto: {companies} empresas criadas, {rows} inclusões de empresas em pacotes e {plans} planos de venda.',
    div: {
      PACKAGE_UNMAPPED: { title: 'Pacotes sem correspondência', hint: 'As linhas deles não são importadas. Escolha um pacote acima, se for o caso.', item: '{name}: {n} linhas', itemSummary: '{name}: venda do Summary' },
      SUMMARY_SAME_PACKAGE: { title: 'Duas vendas do Summary no mesmo pacote', hint: 'Vale a primeira; a outra não vira plano. Escolha outro pacote para ela, se for o caso.' },
      PLAN_PHASE_DIFFERS: { title: 'Fase do Summary diferente da prioridade dos lotes', hint: 'O painel mostra a fase pela prioridade dos lotes. Corrija a prioridade dos lotes ou a planilha.', item: '{name} → {pkg}: fase {phase} no Summary, prioridade {priority} nos lotes' },
      PLAN_EXPECTED_BEFORE_PLANNED: { title: 'Conclusão prevista antes do plano original', hint: 'Talvez o ano esteja errado na planilha. Importado como está; corrija depois no plano de venda do pacote.', item: '{name} → {pkg}: previsto {expected}, plano {planned}' },
      PACKAGE_LOOKS_LIKE_COMPANY: { title: 'Nome de pacote que é nome de empresa', hint: 'Provavelmente uma linha com as colunas deslocadas. Confira na planilha.' },
      POSSIBLE_SAME_COMPANY: { title: 'Empresas que talvez sejam a mesma', hint: 'Grafias diferentes na planilha. Clique em "é a mesma empresa" para importar como uma só (fica o primeiro nome).' },
      PACKAGE_NOT_SHAREABLE: { title: 'Pacote em rascunho ou inativo', hint: 'As empresas entram no pacote, mas só dá para mandar link depois que o pacote for liberado.' },
      NDA_SENT: { title: 'NDA marcado, mas a observação diz "enviado"', hint: 'Importado como NDA enviado, não assinado.' },
      OFFER_WITHOUT_PROPOSAL: { title: 'Valor de oferta sem "Proposal received"', hint: 'Importado como Proposta recebida.' },
      DECLINED_AFTER_PROPOSAL: { title: 'Recusa depois de proposta', hint: 'Importado como Desistiu.' },
      DUPLICATE_ROW: { title: 'Linhas repetidas na mesma aba', hint: 'Juntadas numa só.' },
      REPEATED_IN_SHEETS: { title: 'Mesma empresa e pacote em mais de uma aba', hint: 'Juntadas numa só.' }
    }
  },
  inquiry: {
    sellerHintNoForm: 'O comprador vê aqui o contato do responsável pelo pacote (ou o da equipe, quando não há responsável).',
    title: 'Interessado neste pacote?',
    intro: 'Peça mais informações à nossa equipe comercial. Respondemos por e-mail ou telefone.',
    sellerHint: 'O comprador vê aqui o formulário de pedido e o contato do responsável pelo pacote (ou o da equipe, quando não há responsável). Os pedidos chegam em Pedidos.',
    yourContact: 'Seu contato:',
    open: 'Pedir informações',
    email: 'Enviar e-mail',
    whatsapp: 'WhatsApp',
    formTitle: 'Pedir informações · {name}',
    fields: { name: 'Nome', company: 'Empresa', email: 'E-mail', phone: 'Telefone / WhatsApp', country: 'País', message: 'Mais informações' },
    contactHint: 'Nenhum campo é obrigatório, mas deixe um e-mail ou um telefone para podermos responder.',
    messagePlaceholder: 'O que você gostaria de saber? Ex.: quantidades, estado, documentos, visita, logística.',
    privacy: 'Usamos estes dados só para responder a este pedido.',
    send: 'Enviar pedido',
    sending: 'Enviando…',
    sent: 'Obrigado. Seu pedido foi enviado e nossa equipe vai entrar em contato em breve.',
    subject: 'Pedido de informações: {name}',
    prefilled: 'Olá, gostaria de mais informações sobre o pacote "{name}".\n{url}'
  },
  inquiries: {
    menu: 'Pedidos',
    title: 'Pedidos de informação',
    help: 'Pedidos enviados pelos compradores na página do pacote. Assuma um pedido para a equipe saber que você está cuidando dele e atualize a situação conforme avança.',
    newBadge: '{n} pedido novo | {n} pedidos novos',
    status: 'Situação',
    open: 'Em aberto',
    statuses: { new: 'Novo', in_progress: 'Em atendimento', done: 'Concluído', discarded: 'Descartado' },
    assignee: 'Responsável',
    mine: 'Meus',
    unassigned: 'Ninguém',
    take: 'Assumir',
    search: 'Nome, empresa, e-mail, mensagem…',
    empty: 'Nenhum pedido aqui.',
    viaLink: 'pelo link “{label}”',
    language: 'site em {lang}',
    packageDeleted: 'pacote excluído',
    noMessage: 'Sem mensagem.',
    note: 'Nota interna',
    noteHint: 'Só a equipe vê (ex.: "liguei na segunda, vou mandar fotos").',
    lastChange: 'Última alteração: {name}, {date}',
    replySubject: 'Re: pedido de informações – {name}',
    deleteTitle: 'Excluir pedido',
    deleteConfirm: 'Excluir o pedido de “{name}”? Use para spam ou dado que não deve ficar guardado.',
    new: 'Novo pedido',
    newHelp: 'Registre um contato que chegou por e-mail, WhatsApp ou telefone, para todo pedido ficar no mesmo lugar.',
    package: 'Pacote',
    choosePackage: 'Escolha o pacote.',
    channel: 'Canal',
    channels: { form: 'Formulário do site', email: 'E-mail', whatsapp: 'WhatsApp', phone: 'Telefone', other: 'Outro' },
    contactHint: 'Deixe um e-mail ou um telefone para a equipe poder responder.',
    replyLanguage: 'Idioma da resposta',
    buyerMessage: 'O que o comprador perguntou',
    registeredBy: 'registrado por {name}',
    created: 'Pedido registrado.',
    outcome: 'Desfecho',
    noOutcome: '—',
    outcomes: { sold: 'Vendido para este comprador', not_pursued: 'Não avançou', no_reply: 'Sem resposta do comprador' },
    deleted: 'Pedido excluído.'
  },
  contact: {
    title: 'Contato comercial',
    help: 'Contato padrão: aparece na página do pacote, ao lado do formulário de pedido, quando o pacote não tem responsável ou o responsável não preencheu o contato em Minha conta. O nome do pacote já vai preenchido.',
    email: 'E-mail da equipe',
    whatsapp: 'WhatsApp da equipe',
    whatsappHint: 'Número completo, com o código do país.',
    adminOnly: 'Só administradores alteram o contato.',
    saved: 'Contato salvo.'
  },
  // Limpeza geral (decisão de 2026-11-19): só admin, em Configuração.
  reset: {
    title: 'Limpeza geral',
    help: 'Apaga todos os lotes, pacotes, fotos e arquivos, pedidos dos compradores, links de acesso e as empresas compradoras com as etapas nos pacotes, para recomeçar a carga do zero. Usuários e contato comercial ficam.',
    open: 'Limpeza geral',
    last: 'Última limpeza: {date}, por {name}.',
    modalTitle: 'Limpeza geral: apagar TODOS os dados',
    warningTitle: 'TODOS OS DADOS SERÃO EXCLUÍDOS',
    warningText: 'Não há como desfazer. Os compradores perdem os links, a numeração dos pacotes recomeça do 1 e os arquivos são apagados do servidor.',
    willDelete: 'O que será apagado:',
    lots: 'Lotes',
    packages: 'Pacotes',
    attachments: 'Fotos e arquivos',
    inquiries: 'Pedidos dos compradores',
    accessLinks: 'Links de acesso',
    buyerCompanies: 'Empresas compradoras (com as etapas nos pacotes)',
    kept: 'Usuários e contato comercial são mantidos.',
    exportFirst: 'Antes de continuar, exporte os lotes: a planilha pode ser importada de volta depois.',
    exportLots: 'Exportar lotes',
    phraseLabel: 'Para confirmar, digite {phrase}',
    phrase: 'APAGAR TUDO',
    passwordLabel: 'Sua senha',
    confirm: 'Apagar todos os dados',
    busy: 'Apagando...',
    done: 'Todos os dados foram apagados.',
    filesPending: 'Dados apagados, mas alguns arquivos não puderam ser removidos. Peça a limpeza dos arquivos órfãos.'
  },
  how: {
    tab: 'Como funciona',
    title: 'Como o MineRecycle funciona',
    intro: 'Da planilha de lotes até a venda: quem faz cada passo, onde no sistema e o que o comprador vê.',
    expandAll: 'Abrir todos',
    collapseAll: 'Fechar todos',
    where: 'Onde:',
    who: { outside: 'Fora do sistema', seller: 'Vendedor', buyer: 'Comprador' },
    lanes: { prepare: 'Preparação', publish: 'Publicação', serve: 'Atendimento', close: 'Desfecho' },
    steps: {
      sheet: {
        title: 'Planilha de lotes',
        items: {
          a: 'A aba "Matriz de lotes" da planilha de inventário lista os lotes, um por linha, com nº do lote, site, descrição, fornecedor, agrupamentos e STATUS.',
          b: 'A planilha continua sendo mantida fora do sistema. Quando ela muda, basta importar de novo.',
          c: 'Colunas de preço e valor nunca são lidas.'
        }
      },
      importLots: {
        title: 'Importar os lotes',
        items: {
          a: 'Envie a planilha: o sistema mostra o que muda (lotes novos, alterados, retirados, mudanças de situação) e só grava quando você confirma.',
          b: 'Lote que sai da planilha não é apagado: fica como retirado e some do lado público.',
          c: 'STATUS "Sold" marca o lote como vendido; "Collected by court officer" tira o lote da venda.'
        },
        where: 'Lotes → Importar lotes'
      },
      packages: {
        title: 'Montar os pacotes',
        intro: 'O pacote agrupa lotes, e um lote pode estar em vários pacotes.',
        items: {
          a: 'A importação cria um pacote automático (rascunho) para cada valor das colunas Sistema vinculado, Família comercial e Subfamília, com os lotes desse valor. Depois de criado, o vendedor mexe nos lotes como num pacote manual.',
          b: 'O vendedor monta pacotes manuais com os lotes que quiser ("Novo pacote" e a aba Lotes do pacote).',
          c: 'Pacote de um lote só: "Criar pacote deste lote", na página do lote.',
          d: 'Confira nome, descrição e categoria de cada pacote antes de publicar. Pronto, marque "Aguardando liberação": ele continua fora do catálogo até alguém ativar, mas já pode ir para um comprador por link.',
          e: 'Defina o responsável de cada pacote (Editar, ou vários de uma vez, marcando-os na lista): a página do pacote mostra o contato dele.'
        },
        where: 'Pacotes e Lotes'
      },
      files: {
        title: 'Fotos e arquivos',
        items: {
          a: 'Fotos, ficha técnica, desenho, lista e proposta, no pacote ou no lote.',
          b: 'Arquivo do lote acompanha o lote em todos os pacotes em que ele estiver.',
          c: 'Cada arquivo tem uma visibilidade: Público (todos), Restrito (comprador com link) ou Interno (só vendedores). Proposta nunca é pública.',
          d: 'Dê tags às fotos e documentos do pacote (por exemplo, a família ou o site dos lotes): quando o comprador filtra os lotes, a galeria e os documentos mostram só os arquivos cujas tags ou título combinam.'
        },
        where: 'Pacote → aba Fotos e arquivos; Lote → Fotos e arquivos'
      },
      activate: {
        title: 'Publicar: situação Ativo',
        items: {
          a: 'Ao mudar para Ativo, o pacote entra no catálogo público: qualquer pessoa vê, sem login.',
          b: 'O catálogo mostra o pacote com os lotes em oferta, fotos e arquivos públicos. Lotes fora da venda não aparecem. Nunca preço.',
          c: 'Pacote sem nenhum lote em oferta (todos retirados ou fora da venda) não aparece no catálogo. Lote vendido continua em oferta, com o selo de vendido.'
        },
        where: 'Pacotes → Mudar situação'
      },
      browse: {
        title: 'Visitante encontra o pacote',
        items: {
          a: 'Busca por nome, descrição, nº do lote, descrição do lote ou fornecedor; filtra por agrupamento e site.',
          b: 'Abre cada lote para ver os dados e as fotos dele.',
          c: 'Vê que há documentos restritos (sem ver quais) e pode pedir acesso.'
        },
        where: 'Catálogo (página inicial)'
      },
      link: {
        title: 'Link do comprador',
        intro: 'Opcional, para comprador qualificado. Pode vir antes ou durante o atendimento.',
        items: {
          a: 'Escolha os pacotes e a validade (até um ano). O comprador vê os arquivos restritos do pacote e dos lotes, e a proposta.',
          b: 'Cada acesso fica registrado. O link pode ser revogado na hora.'
        },
        where: 'Links de acesso'
      },
      ask: {
        title: 'Comprador pede informações',
        items: {
          a: 'Formulário na página do pacote: vira um pedido Novo na aba Pedidos, já com o responsável pelo pacote (se houver).',
          b: 'E-mail ou WhatsApp do responsável pelo pacote (ou da equipe, quando não há responsável), com o pacote já no texto: a conversa acontece fora do sistema.',
          c: 'Pacote vendido, ou com todos os lotes já vendidos, não recebe pedido.'
        },
        where: 'Página do pacote → "Interessado neste pacote?"'
      },
      direct: {
        title: 'Registrar contato direto',
        items: {
          a: 'Contato por e-mail, WhatsApp ou telefone: o vendedor registra em "Novo pedido", escolhendo o pacote e o canal.',
          b: 'Assim todo atendimento fica no mesmo lugar.'
        },
        where: 'Pedidos → Novo pedido'
      },
      take: {
        title: 'Assumir o pedido',
        items: {
          a: '"Assumir" torna você o responsável e passa o pedido para Em atendimento. Pedido que já chegou com você (responsável pelo pacote) também mostra "Assumir" enquanto estiver Novo.',
          b: 'O responsável é um usuário do sistema e pode ser trocado. A nota interna registra o que foi feito.'
        },
        where: 'Pedidos'
      },
      negotiate: {
        title: 'Pacote em negociação',
        items: {
          a: 'Quando a conversa avança, mude a situação do pacote para Em negociação.',
          b: 'Ele continua no catálogo, com a situação "Em negociação". Outros compradores ainda podem pedir informações.'
        },
        where: 'Pacotes → Mudar situação'
      },
      outcome: {
        title: 'Registrar o desfecho',
        items: {
          a: 'Escolha o desfecho: vendido para este comprador, não avançou ou sem resposta. O pedido fica Concluído.',
          b: 'Sem valor nem preço: só o desfecho e a nota.'
        },
        where: 'Pedidos → Desfecho'
      },
      package: {
        title: 'Vender o pacote',
        items: {
          a: 'Quem é vendido é o pacote: ao marcar Vendido, todos os lotes dele passam a vendidos, em todos os pacotes em que aparecem.',
          b: 'Se algum lote já tinha sido vendido (por outro pacote ou pela planilha), o sistema avisa e pede confirmação.',
          c: 'Desfazer a venda (voltar para Ativo) libera só os lotes vendidos por este pacote.',
          d: 'Pacote vendido sai do catálogo e deixa de receber pedidos; o comprador com link ainda o vê.'
        },
        where: 'Pacotes → Mudar situação'
      },
      others: {
        title: 'Fechar o resto',
        items: {
          a: 'Responda e conclua os outros pedidos em aberto sobre o pacote vendido.',
          b: 'Revise os pacotes que tinham os mesmos lotes: os lotes aparecem vendidos neles.',
          c: 'Atualize a coluna STATUS da planilha, para a próxima importação concordar com o sistema.'
        },
        where: 'Pedidos, Pacotes e a planilha'
      }
    },
    states: {
      title: 'Situação do pacote: quem vê o quê',
      intro: 'A situação decide se o pacote aparece no catálogo, para o comprador com link e se recebe pedidos.',
      status: 'Situação',
      catalog: 'Catálogo',
      link: 'Link do comprador',
      requests: 'Pedidos',
      path: 'Caminho comum: Rascunho → Aguardando liberação → Ativo → Em negociação → Vendido. "Aguardando liberação" é o pacote já montado que ainda não está no catálogo (já pode ir num link de comprador); qualquer vendedor libera (Ativar). Se a negociação não avança, volta para Ativo.'
    }
  },
  origins: {
    title: 'Origens',
    help: 'De onde vieram os ativos do pacote (diferente de Local, que é onde estão hoje). Cada pacote tem uma origem.',
    new: 'Nova origem',
    edit: 'Editar origem',
    name: 'Nome',
    code: 'Sigla',
    codeHint: 'Até 10 letras, números ou hífen.',
    active: 'Ativa',
    inactive: 'inativa',
    packages: 'Pacotes',
    adminOnly: 'Só administradores incluem e editam origens.',
    inactiveHint: 'Origem inativa deixa de ser oferecida no cadastro de pacote, mas continua nos pacotes que já a usam.',
    saved: 'Origem salva.'
  },
  filters: {
    title: 'Filtros',
    searchPlaceholder: 'Buscar por pacote, lote, fornecedor ou descrição',
    clearSearch: 'Limpar busca',
    button: 'Filtros',
    type: 'Tipo',
    origin: 'Origem',
    level: 'Agrupamento',
    site: 'Site',
    family: 'Família',
    noFamily: 'Sem família',
    noSite: 'Sem site',
    all: 'Todos',
    types: { bulk: 'A granel', equipment: 'Equipamentos' },
    count: 'nenhum pacote | 1 pacote | {n} pacotes',
    clear: 'Limpar filtros'
  },
  users: {
    name: 'Nome',
    email: 'E-mail',
    role: 'Papel',
    active: 'Ativo',
    lastLogin: 'Último acesso',
    newUser: 'Novo usuário',
    password: 'Senha',
    newPassword: 'Nova senha (em branco para manter)',
    passwordHint: 'Pelo menos 9 caracteres.',
    delete: 'Excluir usuário',
    deleteTitle: 'Excluir usuário',
    deleteConfirm: '“{name}” sai da lista e perde o acesso na hora. O histórico dele fica guardado. Para voltar, inclua de novo o mesmo e-mail.',
    deleted: 'Usuário excluído.',
    reactivated: 'Este e-mail pertencia a um usuário excluído. Ele foi reativado com os dados informados.',
    publicContact: 'Contato público',
    contactHint: 'Contato público (opcional): aparece na página dos pacotes de que o usuário é responsável. O e-mail de login nunca aparece.'
  },
  account: {
    changePassword: 'Trocar senha',
    currentPassword: 'Senha atual',
    newPassword: 'Nova senha',
    changed: 'Senha trocada.',
    contactTitle: 'Meu contato público',
    contactHelp: 'Aparece para o comprador na página dos pacotes de que você é responsável. Deixe os dois em branco para usar o contato da equipe.',
    contactEmail: 'E-mail de contato',
    contactEmailHint: 'Pode ser diferente do seu e-mail de login, que nunca aparece.',
    contactWhatsapp: 'WhatsApp',
    contactSaved: 'Contato salvo.'
  },
  // Ajuda da área do vendedor (HelpView.vue). Sem chaves, arroba nem barra vertical: são sintaxe do vue-i18n.
  guide: {
    tab: 'Guia do MineRecycle',
    title: 'Guia do MineRecycle',
    intro: 'Como o sistema está organizado, de onde vêm os dados e as regras que valem para todos.',
    goToImport: 'Ver como importar a planilha de lotes',
    sections: {
      overview: {
        title: 'O que é o MineRecycle',
        intro:
          'Plataforma temporária que conecta vendedores e compradores dos ativos de um projeto de mineração paralisado. O comprador conhece os pacotes pelo catálogo ou por um link de acesso e negocia direto com a equipe de vendas.',
        items: {
          a: 'Não há preço na plataforma: nem campo, nem tela, nem arquivo público com valor.',
          b: 'O site é em inglês, com português como opção. Nomes, descrições e lotes cadastrados não são traduzidos.',
          c: 'Uma equipe só de vendedores: todos podem editar todos os pacotes e lotes, cada um com o seu login.'
        }
      },
      source: {
        title: 'De onde vêm os dados',
        intro:
          'A fonte é a planilha de inventário do cliente, aba "Matriz de lotes". O sistema lê só as colunas de lote dessa aba; as outras colunas e abas, inclusive as de preço e valor, são ignoradas.',
        items: {
          a: 'A planilha continua sendo mantida fora do sistema. Importar de novo atualiza os lotes; nada é gravado antes da confirmação.',
          b: 'Os dados vêm da planilha. O vendedor pode editar descrição, fornecedor, site, sistema e família de um lote (Editar, na página do lote), escolhendo um valor que já existe ou digitando um novo; a edição de cada campo vale até uma importação trazer outro valor para ele. A descrição do vendedor, as fotos e os arquivos a importação nunca apaga.',
          c: 'Exportar lotes (tela Lotes) gera a planilha de todos os lotes no mesmo formato da importação, com a situação no sistema, os pacotes, a descrição do vendedor e o nº de arquivos em colunas à parte. Serve de cópia e pode ser importada de volta.',
          d: 'Para recomeçar a carga do zero, um administrador usa a Limpeza geral (Configuração): apaga todos os lotes, pacotes, fotos e arquivos, pedidos e links, e a numeração dos pacotes recomeça do 1. Usuários e contato comercial ficam. Pede a frase de confirmação e a senha, e não tem volta: exporte os lotes antes.'
        }
      },
      lots: {
        title: 'Lotes',
        intro: 'O lote é a menor unidade: cada linha da planilha é um lote, identificado pelo nº do lote.',
        rows: {
          number: { term: 'Lote', text: 'Nº do lote na planilha. Não se repete e é a chave da reimportação.' },
          data: { term: 'Dados da planilha', text: 'Site (como está na planilha), descrição, fornecedor, sistema vinculado, família comercial e subfamília.' },
          available: { term: 'Disponível', text: 'À venda nos pacotes em que estiver.' },
          sold: { term: 'Vendido', text: 'Pela planilha (STATUS "Sold") ou pela venda de um pacote que o contém. Aparece com o selo de vendido em todos os pacotes. A planilha sozinha nunca tira um lote de vendido; o ajuste manual tira.' },
          unavailable: { term: 'Fora da venda', text: 'STATUS "Collected by court officer". Some do lado público; o vendedor continua vendo.' },
          withdrawn: { term: 'Retirado', text: 'Saiu da planilha. Não é apagado (guarda arquivos e histórico) e volta se reaparecer numa importação.' }
        },
        items: {
          a: 'A área do vendedor abre em Lotes. A página de cada lote tem as abas Dados (planilha e descrição do vendedor), Pacotes (onde o lote está, com "Criar pacote deste lote") e Fotos e arquivos.',
          b: 'A descrição do vendedor é o único dado do lote editável na tela: botão Editar, na aba Dados.',
          c: 'A situação vem da planilha e da venda dos pacotes, mas pode ser ajustada à mão ("Ajustar situação", aba Dados), com nota opcional. O ajuste vale sobre a planilha até uma importação trazer outro STATUS para o lote. Lote vendido por pacote não aceita ajuste: desfaça a venda do pacote. Para vender um lote só, use "Criar pacote deste lote".'
        }
      },
      packages: {
        title: 'Pacotes',
        intro: 'O pacote é o que se vende: agrupa lotes, e um lote pode estar em vários pacotes.',
        rows: {
          automatic: {
            term: 'Automático',
            text: 'Um por valor das colunas Sistema vinculado, Família comercial e Subfamília, criado pela importação como rascunho, com o valor como nome. Depois de criado, é igual a um manual: o vendedor edita nome, descrição, lotes e o resto, e a reimportação não mexe mais nos lotes dele.'
          },
          manual: { term: 'Personalizado', text: 'Montado pelo vendedor com os lotes que quiser: na aba Lotes do pacote, Adicionar lotes e Tirar do pacote (enquanto o pacote não estiver vendido). Inclui o pacote de um lote só ("Criar pacote deste lote").' },
          id: { term: 'ID', text: 'Número do pacote, gerado ao criar e fixo depois. É o endereço público ("#12") e aparece para todos.' },
          name: { term: 'Nome e descrição', text: 'O que o comprador vê. Em inglês, como o resto do site.' },
          responsible: {
            term: 'Responsável',
            text: 'Pessoa da equipe que cuida do pacote (opcional), definida em Editar, ou para vários pacotes de uma vez, marcando-os na lista de Pacotes. A página do pacote mostra o nome e o contato do responsável (e-mail e WhatsApp de Minha conta) e os pedidos do formulário chegam já com ele. Sem responsável, com um inativo ou sem contato, a página mostra o contato da equipe, de Configuração. A lista tem coluna e filtro de Responsável, com Meus pacotes.'
          }
        },
        items: {
          a: 'Pacote sem lotes não aparece no catálogo. Pacote automático excluído volta na próxima importação, se o valor ainda estiver na planilha.',
          b: 'Pacote vendido não muda de lotes e não pode ser excluído.'
        }
      },
      sale: {
        title: 'Venda',
        items: {
          a: 'Marcar o pacote como Vendido marca todos os seus lotes como vendidos, em todos os pacotes.',
          b: 'Se algum lote já estava vendido, o sistema mostra quais e pede confirmação.',
          c: 'Desfazer a venda libera só os lotes vendidos por este pacote. Os vendidos pela planilha ou por outro pacote continuam vendidos.',
          d: 'Lote fora da venda ou retirado não é vendido junto.',
          e: 'Depois da venda, atualize a coluna STATUS da planilha. A importação avisa quando o sistema e a planilha discordam.'
        }
      },
      files: {
        title: 'Fotos e arquivos',
        rows: {
          public: { term: 'Público', text: 'Qualquer visitante vê, quando o pacote está no catálogo.' },
          restricted: { term: 'Restrito', text: 'Só quem tem link de acesso ao pacote, além dos vendedores.' },
          internal: { term: 'Interno', text: 'Só vendedores logados.' }
        },
        items: {
          a: 'Fotos ganham uma versão para a web e uma miniatura, sem metadados. O público nunca recebe o arquivo original de uma foto, que pode ter localização GPS.',
          b: 'Proposta nunca é pública: fica restrita ou interna.',
          c: 'Um arquivo pode ser do pacote (galeria e capa do catálogo) ou do lote. O do lote acompanha o lote em todos os pacotes; quem vê é decidido pelo melhor acesso entre esses pacotes.',
          d: 'Antes de enviar um PDF, confira se ele tem preço, valor ou nome de comprador. Se tiver, use Interno.',
          e: 'Para enviar: clique em Adicionar arquivos, ou arraste os arquivos para a página, ou cole uma imagem com Ctrl+V (um print, por exemplo); as três formas abrem a janela de envio. Confira a lista e clique em Enviar. Cancelar descarta a lista.',
          f: 'Tags (opcionais): uma ou mais por arquivo, no envio ou depois, na lista da aba Fotos e arquivos. O campo sugere a família comercial e o site dos lotes e as tags já usadas. Na página do pacote, com algum filtro nos lotes (família, site ou busca), a galeria e os documentos do pacote mostram só os arquivos com uma tag (ou título) igual ao chip escolhido ou que contenha o texto buscado; arquivo sem tag e sem título não aparece com filtro. Maiúsculas e acentos não contam. Nos lotes, a busca acha o lote também por uma tag ou pelo título de um arquivo dele (só dos arquivos que quem busca pode ver; aqui o acento conta), e o lote achado traz todas as fotos dele para a galeria. Os chips de família e site filtram os lotes só pelos dados do lote.'
        }
      },
      access: {
        title: 'Quem vê o quê',
        rows: {
          visitor: {
            term: 'Visitante',
            text: 'O catálogo: pacotes ativos e em negociação, com os lotes em oferta e os arquivos públicos. Vendidos, rascunhos e aguardando liberação nunca aparecem.'
          },
          buyer: {
            term: 'Comprador com link',
            text: 'Os pacotes do link, menos rascunho e inativo (aguardando liberação aparece, mesmo fora do catálogo; vendidos aparecem: podem ser dele), com os arquivos públicos e restritos do pacote e dos lotes. O link vale até a data definida (no máximo um ano) e pode ser revogado a qualquer momento.'
          },
          seller: { term: 'Vendedor', text: 'Tudo: todos os pacotes e situações, todos os lotes (inclusive retirados e fora da venda) e os arquivos internos.' },
          admin: { term: 'Administrador', text: 'O mesmo que o vendedor, mais a gestão de usuários, o contato comercial e a Limpeza geral (Configuração). A Limpeza geral apaga todos os lotes, pacotes, arquivos, pedidos e links para recomeçar a carga do zero; pede a frase de confirmação e a senha, e não tem volta.' }
        }
      },
      inquiries: {
        title: 'Pedidos dos compradores',
        intro:
          'O comprador pede informações na página do pacote: pelo formulário de pedido, por e-mail ou por WhatsApp. O e-mail e o WhatsApp são os do responsável pelo pacote; sem responsável (ou com um sem contato), os da equipe, definidos em Configuração.',
        rows: {
          form: {
            term: 'Formulário de pedido',
            text: 'Nome, empresa, e-mail, telefone, país e "Mais informações". Nenhum campo é obrigatório sozinho, mas o comprador deixa um e-mail ou um telefone. Um pacote por pedido. Não há campo de preço nem de oferta.'
          },
          where: {
            term: 'Quem pode pedir',
            text: 'Visitantes (catálogo) e compradores com link. Pacote vendido, ou com todos os lotes já vendidos, não recebe pedido. Pedido enviado por um link mostra o nome do link.'
          },
          panel: {
            term: 'Aba Pedidos',
            text: 'Todo pedido cai lá, com um contador de novos na aba. Pedido do formulário de um pacote com responsável já chega com ele, ainda Novo. Ainda não há aviso por e-mail: confira a aba todo dia.'
          },
          take: {
            term: 'Assumir',
            text: 'Torna você o responsável e passa o pedido novo para Em atendimento. O responsável pode ser trocado para qualquer pessoa da equipe.'
          },
          direct: {
            term: 'Contato direto',
            text: 'Pedido que chegou por e-mail, WhatsApp ou telefone é registrado à mão em "Novo pedido", com o canal. Ele começa Em atendimento, com você como responsável.'
          },
          outcome: {
            term: 'Desfecho',
            text: 'Com o pedido Concluído, escolha o desfecho: vendido para este comprador, não avançou ou sem resposta. Escolher o desfecho conclui o pedido. Sem valor nem preço.'
          },
          status: {
            term: 'Situação',
            text: 'Novo (ninguém assumiu ainda, mesmo que tenha chegado com o responsável pelo pacote), Em atendimento, Concluído (respondido) ou Descartado (spam ou sem sentido). A nota interna registra o que foi feito; a última alteração mostra quem e quando.'
          }
        },
        items: {
          a: 'Responda no idioma em que o comprador usava o site (aparece no pedido).',
          b: 'Pedidos têm dados pessoais: use só para responder e exclua o spam.',
          c: 'E-mails e mensagens de WhatsApp enviados direto só aparecem na aba Pedidos depois que alguém os registra em Novo pedido.'
        }
      },
      rules: {
        title: 'Regras que valem sempre',
        items: {
          a: 'Nenhum preço, valor ou nome de comprador entra no cadastro, nos lotes ou em arquivo público.',
          b: 'Os dados do cliente são confidenciais. A planilha e os documentos entram só pelas telas do sistema.',
          c: 'A planilha manda nos dados dos lotes; o vendedor manda nos lotes dos pacotes; o sistema manda na venda dos pacotes.',
          d: 'Na dúvida sobre um lote ou um agrupamento, corrija a planilha e importe de novo, em vez de contornar no sistema.'
        }
      }
    }
  },
  help: {
    menu: 'Ajuda',
    tab: 'Importar lotes',
    title: 'Ajuda: importar a planilha de lotes',
    intro: 'Como a planilha de lotes é lida, o que cada coluna vira no sistema e o que acontece ao importar de novo.',
    contents: 'Nesta página',
    sheet: {
      title: '1. A planilha',
      intro: 'Use a planilha de inventário do cliente (.xlsx, .xlsm ou .xls). O sistema abre a aba "Matriz de lotes"; se ela não existir, a primeira aba, e você pode escolher outra na prévia.',
      items: {
        a: 'O cabeçalho pode estar em qualquer uma das 30 primeiras linhas e as colunas podem estar em qualquer ordem: o sistema acha cada coluna pelo nome.',
        b: 'As colunas da tabela abaixo são obrigatórias, menos Storage e Priority. Coluna obrigatória faltando impede a importação, para não apagar um campo em todos os lotes.',
        c: 'Todas as outras colunas são ignoradas, inclusive as de preço e valor.'
      }
    },
    upload: {
      title: '2. Importar',
      steps: {
        s1: 'Em Lotes, clique em Importar lotes e escolha o arquivo.',
        s2: 'Confira a prévia: lotes novos, alterados, retirados, mudanças de situação e pacotes automáticos novos.',
        s3: 'Se a prévia mostrar erros (nº de lote repetido ou vazio, STATUS desconhecido, coluna faltando), corrija a planilha e envie de novo.',
        s4: 'Clique em Importar. Se alguém mudou os lotes depois da prévia, o sistema pede para conferir de novo.'
      },
      goToLots: 'Ir para Lotes'
    },
    fields: {
      title: 'Colunas lidas',
      colColumn: 'Coluna na planilha',
      colField: 'No sistema',
      colNotes: 'Observações',
      notes: {
        lotNumber: 'Chave do lote: não pode faltar nem se repetir. É por ele que a reimportação acha o lote.',
        siteName: 'Mostrado como está na planilha, também para o comprador.',
        title: 'Obrigatória em cada linha.',
        masterSupplier: 'Opcional.',
        linkedSystem: 'Cada valor vira um pacote automático.',
        commercialFamily: 'Cada valor vira um pacote automático.',
        subfamily: 'Cada valor vira um pacote automático.',
        status: 'Vazio ou "Available": disponível. "Sold": vendido. "Collected by court officer": fora da venda. Outro valor impede a importação.',
        storage: 'Opcional (por exemplo Stock, Erect, Removable), mostrado como está na planilha e só para a equipe, nunca para o comprador. Sem a coluna, a importação mantém o que está gravado; com ela, célula vazia limpa o valor daquele lote. O vendedor pode editar (na página do lote, ou em vários lotes pela lista de Lotes); a edição vale até a planilha trazer outro valor para aquele lote, e a prévia lista as edições que vão ser substituídas. A exportação leva nesta coluna o valor da planilha e a edição numa coluna à parte.',
        priority: 'Opcional: a prioridade de venda (fase), número inteiro de 1 a 99, 1 primeiro (hoje 1 a 4). Só a equipe vê, nunca o comprador. Outro valor (como "P1" ou 1,5) impede a importação. Sem a coluna, a importação mantém o que está gravado; com ela, célula vazia limpa o valor daquele lote. O vendedor pode editar (na página do lote, ou em vários lotes pela lista de Lotes); a edição vale até a planilha trazer outro valor para aquele lote. A exportação leva nesta coluna o valor da planilha e a edição numa coluna à parte. Na lista de pacotes do vendedor, a prioridade do pacote é a menor entre os lotes dele.'
      },
      discarded: 'Os nomes das colunas são comparados sem acento, maiúsculas ou pontuação, e alguns sinônimos em inglês e português também são aceitos.'
    },
    after: {
      title: '3. Importar de novo',
      items: {
        a: 'Importar a mesma planilha não muda nada. Lote alterado na planilha é atualizado; lote novo é criado.',
        b: 'Lote que saiu da planilha fica como retirado (some do lado público) e volta se reaparecer.',
        c: 'A planilha só marca um lote como vendido, nunca desfaz: se o sistema tem um lote vendido que a planilha não tem, a prévia avisa e ele continua vendido.',
        d: 'A importação só cria pacotes automáticos para valores novos. Os que já existem não mudam: lote novo da planilha não entra neles sozinho (inclua na aba Lotes do pacote), e lote que sai da planilha fica retirado, mas continua no pacote.',
        e: 'Descrição do vendedor, fotos, arquivos e pacotes manuais nunca são apagados pela importação.',
        f: 'Exportar lotes (tela Lotes) gera a planilha de todos os lotes neste mesmo formato. O STATUS sai como a planilha disse, não como o sistema; a situação no sistema e os pacotes vêm em colunas à parte, que a importação ignora.'
      }
    }
  },
  errors: {
    COMPANY_NAME_TAKEN: 'Já existe uma empresa com este nome.',
    COMPANY_IN_USE: 'Esta empresa participa de algum pacote ou tem links, por isso não pode ser excluída.',
    COMPANY_NOT_FOUND: 'Empresa não encontrada.',
    OPPORTUNITY_NOT_FOUND: 'Esta empresa não está mais neste pacote.',
    PACKAGE_HAS_BUYERS: 'Este pacote tem empresas compradoras, por isso não pode ser excluído.',
    SALES_MAP_EMPTY: 'Nenhuma linha de comprador encontrada: a planilha precisa de um cabeçalho com Package e Company.',
    RESET_CONFIRM_INVALID: 'Digite a frase de confirmação exatamente como aparece.',
    RESET_PASSWORD_INVALID: 'Senha incorreta.',
    PACKAGE_SALE_CONFIRM: 'Há lotes deste pacote já vendidos. Confirme para marcar o pacote como vendido.',
    PACKAGE_SOLD_LOCKED: 'Pacote vendido não muda de lotes nem pode ser excluído.',
    PACKAGE_EMPTY: 'Um pacote sem lotes não pode ser vendido.',
    IMPORT_STALE: 'Os lotes mudaram depois da prévia. Confira a importação de novo.',
    INQUIRY_CONTACT_REQUIRED: 'Informe um e-mail ou um telefone para podermos responder.',
    INQUIRY_NOT_ALLOWED: 'Este pacote não recebe mais pedidos.',
    EMAIL_INVALID: 'Confira o endereço de e-mail.',
    WHATSAPP_INVALID: 'Informe o número completo do WhatsApp, com o código do país.',
    RESPONSIBLE_INVALID: 'Escolha um usuário ativo como responsável.',
    generic: 'Algo deu errado. Tente de novo.',
    network: 'Não foi possível falar com o servidor.',
    INVALID_CREDENTIALS: 'E-mail ou senha inválidos.',
    TOO_MANY_REQUESTS: 'Tentativas demais. Aguarde alguns minutos.',
    UNAUTHORIZED: 'Sua sessão expirou. Entre de novo.',
    FORBIDDEN: 'Você não tem permissão para esta ação.',
    NOT_FOUND: 'Não encontrado.',
    LINK_INVALID: 'Este link de acesso não é válido. Confira se usou o link completo.',
    LINK_EXPIRED: 'Este link de acesso expirou. Peça um novo ao vendedor.',
    LINK_REVOKED: 'Este link de acesso foi revogado. Fale com o vendedor.',
    NUMBER_TAKEN: 'Já existe um pacote com este ID.',
    NUMBER_LOCKED: 'O ID do pacote não pode ser alterado.',
    PACKAGE_IMPORT_STALE: 'Os pacotes mudaram depois da verificação. Verifique o arquivo de novo.',
    PACKAGE_IMPORT_HAS_ERRORS: 'O arquivo tem problemas que impedem a importação.',
    PACKAGE_IMPORT_CONFIRM: 'Confirme todos os avisos antes de importar.',
    STOR_FOLDER_TAKEN: 'Outro pacote já usa esta pasta do STOR.',
    IMPORT_DOCUMENT_PENDING: 'Esta planilha está pendente de validação. Confirme para importar mesmo assim.',
    ITEM_NO_TAKEN: 'Este nº de item já existe no pacote.',
    USER_DELETE_SELF: 'Você não pode excluir o seu próprio usuário.',
    ORIGIN_CODE_TAKEN: 'Já existe uma origem com esta sigla.',
    ORIGIN_INACTIVE: 'Esta origem está inativa. Escolha uma origem ativa.',
    ORIGIN_INVALID: 'Escolha a origem do pacote.',
    EMAIL_TAKEN: 'Já existe um usuário com este e-mail.',
    PAYLOAD_TOO_LARGE: 'Arquivo grande demais.',
    LOT_SOLD_BY_PACKAGE: 'Este lote foi vendido por pacote ({packages}). Desfaça a venda do pacote antes de ajustar.',
    LOT_WITHDRAWN: 'Este lote foi retirado da planilha.',
    LOT_STATUS_INVALID: 'Escolha uma situação válida.',
    LOT_LINKED_SYSTEM_REQUIRED: 'O sistema vinculado é obrigatório.',
    LOT_TITLE_REQUIRED: 'A descrição do lote é obrigatória.',
    LOT_PRIORITY_INVALID: 'A prioridade deve ser um número inteiro de 1 a 99.',
    LOT_VALUE_TOO_LONG: 'O valor é longo demais.',
    ATTACHMENT_FILE_TYPE: 'Tipo de arquivo não aceito. Tipos aceitos: {allowed}.',
    IMPORT_FILE_TYPE: 'Envie um arquivo Excel (.xlsx, .xlsm ou .xls).',
    IMPORT_UNREADABLE: 'Não foi possível ler a planilha.',
    IMPORT_NOT_FOUND: 'Esta importação expirou. Envie o arquivo de novo.',
    IMPORT_MAPPING_INVALID: 'Confira as colunas: falta a coluna de um campo obrigatório ou a mesma coluna está em dois campos.',
    IMPORT_HAS_ERRORS: 'A planilha tem problemas que impedem a importação.',
    IMPORT_EMPTY: 'Não há linhas válidas para importar.'
  },
  notFound: {
    title: 'Página não encontrada',
    back: 'Voltar ao catálogo'
  }
}
