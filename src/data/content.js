/**
 * Static domain content: watchlist, policies, escalation teams, response macros
 * and knowledge-base articles. Every name and list here is FICTIONAL.
 */

export const CURRENT_AGENT_ID = 'me';

export const AGENTS = [
  { id: 'me', name: 'Demo Analyst', role: 'senior_analyst' },
  { id: 'a2', name: 'Ana Ribeiro', role: 'analyst' },
  { id: 'a3', name: 'Marcus Lee', role: 'analyst' },
  { id: 'a4', name: 'Priya Nair', role: 'senior_analyst' },
  { id: 'a5', name: 'João Pereira', role: 'analyst' },
  { id: 'a6', name: 'Emma Clarke', role: 'team_lead' },
];

/** Fictional watchlist used by the sanctions screening rule. */
export const WATCHLIST = [
  { name: 'Viktor Drazenko', list: 'DEMO-SANCTIONS', aliases: ['Viktor Drazhenko', 'V. Drazenko'] },
  { name: 'Orion Bay Trading LLC', list: 'DEMO-SANCTIONS', aliases: ['Orion Bay Trade'] },
  { name: 'Lazar Petrovane', list: 'DEMO-SANCTIONS', aliases: [] },
  { name: 'Northwind Shell Holdings', list: 'DEMO-SANCTIONS', aliases: ['Northwind Shell'] },
  { name: 'Golden Lantern Exports', list: 'DEMO-SANCTIONS', aliases: [] },
  { name: 'Karim Haddoun', list: 'DEMO-PEP', aliases: ['Karim Al Haddoun'] },
];

export const CASE_TYPES = [
  'transaction_alert',
  'kyc_review',
  'chargeback',
  'account_access',
  'payment_issue',
  'technical',
  'trust_safety',
];

export const PRIORITIES = ['P1', 'P2', 'P3', 'P4'];
export const STATUSES = ['new', 'in_progress', 'pending_customer', 'escalated', 'resolved'];
export const CHANNELS = ['email', 'chat', 'phone', 'system'];
export const DECISIONS = ['solved', 'approved', 'declined', 'restricted'];
export const ESCALATION_TEAMS = ['fincrime', 'tier2', 'trust_safety', 'billing'];

export const POLICIES = [
  { id: 'SAN-01', type: ['transaction_alert', 'kyc_review'] },
  { id: 'AML-04', type: ['transaction_alert'] },
  { id: 'AML-07', type: ['transaction_alert'] },
  { id: 'KYC-02', type: ['kyc_review'] },
  { id: 'CB-03', type: ['chargeback'] },
  { id: 'ATO-01', type: ['account_access'] },
  { id: 'PAY-05', type: ['payment_issue'] },
  { id: 'TEC-02', type: ['technical'] },
  { id: 'TS-02', type: ['trust_safety'] },
  { id: 'OPS-01', type: [] },
];

/** Response macros. Placeholders are resolved by renderTemplate(). */
export const MACROS = [
  {
    id: 'ack',
    types: [],
    title: { en: 'Acknowledge & set expectations', pt: 'Confirmar recebimento e alinhar prazo' },
    body: {
      en: 'Hi {{customer.firstName}},\n\nThanks for reaching out. I am {{agent.name}} and I am now handling case {{case.id}}. I will review everything and get back to you within {{case.slaText}}.\n\nBest regards,\n{{agent.name}}',
      pt: 'Olá, {{customer.firstName}}!\n\nObrigado pelo contato. Sou {{agent.name}} e estou cuidando do caso {{case.id}}. Vou analisar tudo e retorno em até {{case.slaText}}.\n\nAtenciosamente,\n{{agent.name}}',
    },
  },
  {
    id: 'request_docs',
    types: ['kyc_review', 'transaction_alert'],
    title: { en: 'Request documents (KYC)', pt: 'Solicitar documentos (KYC)' },
    body: {
      en: 'Hi {{customer.firstName}},\n\nTo keep your account secure and meet our regulatory obligations, we need a few documents:\n\n- A valid photo ID\n- Proof of address issued in the last 3 months\n- Proof of the source of the funds received recently\n\nYou can upload them in the app under Settings > Verification. Your case reference is {{case.id}}.\n\nThank you,\n{{agent.name}}',
      pt: 'Olá, {{customer.firstName}}!\n\nPara manter sua conta segura e cumprir nossas obrigações regulatórias, precisamos de alguns documentos:\n\n- Documento oficial com foto válido\n- Comprovante de endereço emitido nos últimos 3 meses\n- Comprovante da origem dos valores recebidos recentemente\n\nVocê pode enviá-los no app em Configurações > Verificação. A referência do seu caso é {{case.id}}.\n\nObrigado,\n{{agent.name}}',
    },
  },
  {
    id: 'transfer_delay',
    types: ['payment_issue'],
    title: { en: 'Transfer delayed', pt: 'Transferência atrasada' },
    body: {
      en: 'Hi {{customer.firstName}},\n\nI checked your transfer and it is currently with the recipient bank. Most transfers complete within 1 business day after this step. I have set a reminder to follow up on case {{case.id}} and will update you as soon as it lands.\n\nThanks for your patience,\n{{agent.name}}',
      pt: 'Olá, {{customer.firstName}}!\n\nVerifiquei sua transferência e ela está no banco do destinatário. A maioria conclui em até 1 dia útil após esta etapa. Deixei um lembrete para acompanhar o caso {{case.id}} e aviso assim que o valor chegar.\n\nObrigado pela paciência,\n{{agent.name}}',
    },
  },
  {
    id: 'account_secured',
    types: ['account_access'],
    title: { en: 'Account secured', pt: 'Conta protegida' },
    body: {
      en: 'Hi {{customer.firstName}},\n\nWe have secured your account: all active sessions were signed out and two-factor authentication was reset. Please sign in again and choose a new password you do not use anywhere else.\n\nIf you did not request this, reply to this message right away.\n\n{{agent.name}}',
      pt: 'Olá, {{customer.firstName}}!\n\nProtegemos sua conta: todas as sessões ativas foram encerradas e a autenticação em dois fatores foi redefinida. Entre novamente e escolha uma senha nova que você não use em outro lugar.\n\nSe você não pediu isso, responda esta mensagem imediatamente.\n\n{{agent.name}}',
    },
  },
  {
    id: 'chargeback_received',
    types: ['chargeback'],
    title: { en: 'Chargeback received', pt: 'Contestação recebida' },
    body: {
      en: 'Hi {{customer.firstName}},\n\nWe received your dispute and opened case {{case.id}}. We have sent the evidence to the card network; a final answer usually takes up to 45 days. You do not need to do anything else for now.\n\n{{agent.name}}',
      pt: 'Olá, {{customer.firstName}}!\n\nRecebemos sua contestação e abrimos o caso {{case.id}}. Enviamos as evidências para a bandeira do cartão; a resposta final costuma levar até 45 dias. Por enquanto, você não precisa fazer mais nada.\n\n{{agent.name}}',
    },
  },
  {
    id: 'restriction_notice',
    types: ['transaction_alert', 'kyc_review'],
    title: { en: 'Account restriction (no tipping-off)', pt: 'Restrição de conta (sem tipping-off)' },
    body: {
      en: 'Hi {{customer.firstName}},\n\nAfter a review, we are unable to continue providing some services on your account. We cannot share further details about this decision. Any remaining balance can be withdrawn to an account in your name.\n\nReference: {{case.id}}\n{{agent.name}}',
      pt: 'Olá, {{customer.firstName}}!\n\nApós uma análise, não podemos continuar oferecendo alguns serviços na sua conta. Não podemos compartilhar mais detalhes sobre essa decisão. O saldo restante pode ser sacado para uma conta em seu nome.\n\nReferência: {{case.id}}\n{{agent.name}}',
    },
  },
];

/** Knowledge base. Body uses blank lines for paragraphs and "- " for bullets. */
export const KB_ARTICLES = [
  {
    id: 'kb-sanctions',
    category: 'fincrime',
    title: { en: 'Handling a sanctions screening hit', pt: 'Como tratar um alerta de sanções' },
    body: {
      en: 'A potential match against a sanctions or PEP list is always treated as high severity until it is cleared.\n\n- Never approve the activity alone: sanctions cases follow the four-eyes principle.\n- Compare secondary identifiers (date of birth, nationality, address) before deciding.\n- Do not tell the customer about the screening (no tipping-off).\n- Restrict the account and escalate to FinCrime with the evidence and the similarity score.\n\nA false positive is closed with a note that explains which identifiers did not match.',
      pt: 'Uma possível correspondência com lista de sanções ou PEP é sempre tratada como alta severidade até ser descartada.\n\n- Nunca aprove a atividade sozinho: casos de sanções seguem o princípio dos quatro olhos.\n- Compare identificadores secundários (data de nascimento, nacionalidade, endereço) antes de decidir.\n- Não informe o cliente sobre a triagem (sem tipping-off).\n- Restrinja a conta e escale para FinCrime com as evidências e o grau de similaridade.\n\nUm falso positivo é encerrado com uma nota explicando quais identificadores não bateram.',
    },
  },
  {
    id: 'kb-structuring',
    category: 'fincrime',
    title: { en: 'Red flags: structuring and pass-through', pt: 'Sinais de alerta: fracionamento e conta de passagem' },
    body: {
      en: 'Structuring is splitting money into several transfers just below a reporting threshold. Pass-through (or "mule") activity is money that arrives and leaves almost immediately.\n\n- Look for 3+ transfers between 85% and 100% of the threshold in a short window.\n- Check whether incoming funds leave within 48 hours, especially to high-risk jurisdictions.\n- Compare the volume with the declared income and occupation.\n\nRequest source-of-funds documents when the explanation is plausible; escalate when it is not.',
      pt: 'Fracionamento (structuring) é dividir valores em várias transferências logo abaixo de um limite de reporte. Conta de passagem ("laranja") é quando o dinheiro entra e sai quase imediatamente.\n\n- Procure 3 ou mais transferências entre 85% e 100% do limite em pouco tempo.\n- Veja se os valores recebidos saem em até 48 horas, principalmente para jurisdições de alto risco.\n- Compare o volume com a renda e a ocupação declaradas.\n\nPeça comprovante de origem dos recursos quando a explicação for plausível; escale quando não for.',
    },
  },
  {
    id: 'kb-kyc-docs',
    category: 'kyc',
    title: { en: 'KYC document acceptance criteria', pt: 'Critérios de aceite de documentos KYC' },
    body: {
      en: 'A document is accepted only when all checks pass.\n\n- Valid (not expired) and government-issued.\n- All four corners visible, no glare over the data.\n- Name and date of birth match the profile exactly.\n- Proof of address issued in the last 3 months, showing the full name.\n\nWhen a document fails, tell the customer exactly what to fix: a vague rejection doubles the contacts.',
      pt: 'Um documento só é aceito quando todas as verificações passam.\n\n- Válido (não vencido) e emitido por órgão oficial.\n- Quatro cantos visíveis, sem reflexo sobre os dados.\n- Nome e data de nascimento idênticos ao cadastro.\n- Comprovante de endereço dos últimos 3 meses, com o nome completo.\n\nQuando um documento for recusado, diga ao cliente exatamente o que corrigir: uma recusa vaga dobra os contatos.',
    },
  },
  {
    id: 'kb-ato',
    category: 'security',
    title: { en: 'Account takeover response playbook', pt: 'Playbook de resposta a invasão de conta' },
    body: {
      en: 'Speed matters more than anything else in a suspected account takeover.\n\n- Sign out all sessions and block outgoing transfers.\n- Verify identity through a channel the attacker does not control.\n- Reset 2FA and require a new password.\n- Review recent changes: email, phone, payout accounts, new devices.\n\nDocument the timeline of events in the case notes for a possible fraud claim.',
      pt: 'Em suspeita de invasão de conta, a velocidade é o mais importante.\n\n- Encerre todas as sessões e bloqueie transferências de saída.\n- Confirme a identidade por um canal que o invasor não controla.\n- Redefina o 2FA e exija senha nova.\n- Revise alterações recentes: e-mail, telefone, contas de saque, dispositivos novos.\n\nRegistre a linha do tempo dos eventos nas notas do caso para um eventual pedido de ressarcimento.',
    },
  },
  {
    id: 'kb-notes',
    category: 'quality',
    title: { en: 'Writing audit-ready case notes', pt: 'Como escrever notas prontas para auditoria' },
    body: {
      en: 'Someone who never saw the case must understand the decision from the notes alone.\n\n- What was reviewed: evidence, documents, transactions.\n- What was found: facts, not opinions.\n- What was decided, and under which policy.\n- What happens next and who owns it.\n\nAvoid abbreviations only your team knows and never paste sensitive data that is not needed.',
      pt: 'Alguém que nunca viu o caso precisa entender a decisão só pelas notas.\n\n- O que foi analisado: evidências, documentos, transações.\n- O que foi encontrado: fatos, não opiniões.\n- O que foi decidido e com base em qual política.\n- Qual é o próximo passo e quem é o responsável.\n\nEvite siglas que só seu time conhece e nunca cole dados sensíveis desnecessários.',
    },
  },
  {
    id: 'kb-escalation',
    category: 'operations',
    title: { en: 'Escalation matrix', pt: 'Matriz de escalonamento' },
    body: {
      en: 'Escalate to the team that can actually solve the problem, with everything they need to act.\n\n- FinCrime: sanctions hits, structuring, pass-through, critical risk score.\n- Tier 2 Technical: reproducible bugs, API or webhook errors, data inconsistencies.\n- Trust & Safety: impersonation, scams, threats or harmful content.\n- Billing: refunds above your approval limit, fee disputes.\n\nAn escalation note states the problem, what was already tried and what is being asked.',
      pt: 'Escale para o time que realmente resolve o problema, com tudo o que ele precisa para agir.\n\n- FinCrime: alertas de sanções, fracionamento, conta de passagem, risco crítico.\n- Suporte Técnico N2: bugs reproduzíveis, erros de API ou webhook, dados inconsistentes.\n- Trust & Safety: falsificação de identidade, golpes, ameaças ou conteúdo nocivo.\n- Faturamento: reembolsos acima do seu limite de aprovação, contestação de tarifas.\n\nUma nota de escalonamento diz qual é o problema, o que já foi tentado e o que está sendo pedido.',
    },
  },
];
