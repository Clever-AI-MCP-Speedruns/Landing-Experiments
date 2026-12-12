// Synthetic sandbox deals. Every person, company and quote here is invented.
// Text fields are { en, ru }. {due}/{due2} are filled with dates relative to today.
// Draft bodies use [1], [2] markers that point at `cites` (line ids).

export const DEALS = [
  {
    id: 'northpeak',
    company: 'Northpeak Logistics',
    amount: 186000,
    stage: { en: 'Evaluation', ru: 'Оценка' },
    idle: 9,
    owner: 'Jordan Ellis',
    contact: { name: 'Priya Raman', title: { en: 'VP, Revenue Operations', ru: 'VP по Revenue Operations' }, email: 'priya.raman@northpeak-logistics.com' },
    source: { type: 'call', label: { en: 'Discovery call · Gong · 38 min', ru: 'Discovery-звонок · Gong · 38 мин' }, daysAgo: 9 },
    due: 4,
    lines: [
      { id: 'n1', who: 'Jordan Ellis', ts: '11:52', text: { en: 'What breaks today when a rep finishes a call?', ru: 'Что ломается сейчас, когда менеджер заканчивает звонок?' } },
      { id: 'n2', who: 'Priya Raman', ts: '12:04', text: { en: 'Honestly, our reps spend Friday afternoons backfilling Salesforce, and half the next steps never make it in.', ru: 'Честно? Наши менеджеры по пятницам задним числом заполняют Salesforce, и половина следующих шагов туда так и не попадает.' } },
      { id: 'n3', who: 'Jordan Ellis', ts: '12:31', text: { en: 'If that goes away, what would you need from us to move forward?', ru: 'Если это уйдёт, что вам нужно от нас, чтобы двигаться дальше?' } },
      { id: 'n4', who: 'Priya Raman', ts: '14:32', text: { en: 'Send us the security review packet by {due}, and we’ll run the pilot with the Chicago team in January.', ru: 'Пришлите пакет для проверки безопасности до {due}, и в январе мы запустим пилот с командой в Чикаго.' } },
      { id: 'n5', who: 'Priya Raman', ts: '14:50', text: { en: 'And loop in Dev Shah from IT on that email.', ru: 'И поставьте в копию Дева Шаха из IT.' } },
    ],
    pain: 'n2',
    map: 'n4',
    draft: {
      subject: { en: 'Security packet for the Chicago pilot', ru: 'Пакет безопасности для пилота в Чикаго' },
      body: {
        en: 'Hi Priya,\n\nAs agreed, the security review packet is attached ahead of {due}, so the Chicago team can start in January [1]. Dev Shah from IT is welcome on the thread, as you asked [2]: forward this to him and I’ll keep him copied from here.\n\nDoes 15 minutes on Thursday work to confirm the pilot scope?\n\nBest,\nJordan',
        ru: 'Здравствуйте, Прия!\n\nКак договаривались, прикладываю пакет для проверки безопасности до {due}, чтобы команда в Чикаго могла стартовать в январе [1]. Дев Шах из IT может присоединиться, как вы просили [2]: перешлите ему это письмо, и дальше я буду держать его в копии.\n\nУдобно ли 15 минут в четверг, чтобы согласовать рамки пилота?\n\nС уважением,\nДжордан',
      },
      cites: ['n4', 'n5'],
    },
    patch: [
      { id: 'next', field: 'Next Step', from: { en: 'Follow up', ru: 'Follow up' }, to: { en: 'Send security packet; Chicago pilot in Jan', ru: 'Отправить пакет безопасности; пилот в Чикаго в январе' }, line: 'n4' },
      { id: 'date', field: 'Next_Step_Date__c', from: null, toDue: 'due', line: 'n4' },
      { id: 'pain', field: 'Pain_Point__c', from: null, to: { en: 'Reps backfill Salesforce on Fridays; about half of next steps missing', ru: 'Менеджеры заполняют Salesforce по пятницам; около половины шагов теряется' }, line: 'n2' },
    ],
  },
  {
    id: 'halvorsen',
    company: 'Halvorsen Freight',
    amount: 94500,
    stage: { en: 'Proposal', ru: 'Предложение' },
    idle: 14,
    owner: 'Maya Chen',
    contact: { name: 'Jonas Weber', title: { en: 'VP Sales, North America', ru: 'VP по продажам, Северная Америка' }, email: 'jonas.weber@halvorsenfreight.com' },
    source: { type: 'email', label: { en: 'Email thread · 3 messages', ru: 'Переписка · 3 письма' }, daysAgo: 14 },
    due: 8,
    lines: [
      { id: 'h1', who: 'Jonas Weber', ago: 16, text: { en: 'We lost two renewals last quarter because nobody followed up after the QBRs. That can’t happen again.', ru: 'В прошлом квартале мы потеряли два продления, потому что после QBR никто не сделал фоллоу-ап. Такое не должно повториться.' } },
      { id: 'h2', who: 'Maya Chen', ago: 15, text: { en: 'Understood. I’ll put together options that fit your renewal calendar.', ru: 'Поняла. Подготовлю варианты под ваш календарь продлений.' } },
      { id: 'h3', who: 'Jonas Weber', ago: 14, text: { en: 'Send the revised pricing with the 3-year option, and I’ll take it to our CFO on {due}.', ru: 'Пришлите обновлённые цены с вариантом на 3 года, и я понесу их финансовому директору {due}.' } },
    ],
    pain: 'h1',
    map: 'h3',
    draft: {
      subject: { en: 'Revised pricing with the 3-year option, for your CFO review', ru: 'Обновлённые цены с вариантом на 3 года для финдиректора' },
      body: {
        en: 'Hi Jonas,\n\nAs you asked, the revised pricing with the 3-year option is attached, in time for your CFO review on {due} [1].\n\nWould it help if I joined the review for ten minutes to answer questions directly?\n\nBest,\nMaya',
        ru: 'Здравствуйте, Йонас!\n\nКак вы просили, обновлённые цены с вариантом на 3 года во вложении, к вашей встрече с финдиректором {due} [1].\n\nПомогло бы, если я подключусь к встрече на десять минут и отвечу на вопросы напрямую?\n\nС уважением,\nМайя',
      },
      cites: ['h3'],
    },
    patch: [
      { id: 'next', field: 'Next Step', from: { en: 'Send proposal', ru: 'Send proposal' }, to: { en: 'Revised pricing (3-yr) to CFO review', ru: 'Обновлённые цены (3 года) на ревью финдиректора' }, line: 'h3' },
      { id: 'date', field: 'Next_Step_Date__c', from: null, toDue: 'due', line: 'h3' },
      { id: 'pain', field: 'Pain_Point__c', from: null, to: { en: 'Lost 2 renewals: no follow-up after QBRs', ru: 'Потеряно 2 продления: нет фоллоу-апа после QBR' }, line: 'h1' },
    ],
  },
  {
    id: 'corvid',
    company: 'Corvid Analytics',
    amount: 61200,
    stage: { en: 'Discovery', ru: 'Discovery' },
    idle: 6,
    owner: 'Jordan Ellis',
    contact: { name: 'Marcus Oduya', title: { en: 'Director of Sales', ru: 'Директор по продажам' }, email: 'm.oduya@corvidanalytics.com' },
    source: { type: 'call', label: { en: 'Discovery call · Zoom · 24 min', ru: 'Discovery-звонок · Zoom · 24 мин' }, daysAgo: 6 },
    dnc: { en: 'replied STOP to SMS; on internal DNC list', ru: 'ответил STOP на SMS; во внутреннем DNC-списке' },
    lines: [
      { id: 'c1', who: 'Marcus Oduya', ts: '04:18', text: { en: 'Our SDRs send the same sequence to everyone, and reply rates fell under one percent.', ru: 'Наши SDR шлют всем одну и ту же цепочку, и доля ответов упала ниже одного процента.' } },
      { id: 'c2', who: 'Marcus Oduya', ts: '19:40', text: { en: 'We’re not buying anything this quarter. Talk to procurement in Q1.', ru: 'В этом квартале мы ничего не покупаем. Возвращайтесь через закупки в первом квартале.' } },
    ],
    pain: 'c1',
    map: 'c2',
    draft: null,
    patch: [
      { id: 'next', field: 'Next Step', from: { en: 'Follow up', ru: 'Follow up' }, to: { en: 'Revisit in Q1 via procurement', ru: 'Вернуться в Q1 через закупки' }, line: 'c2' },
      { id: 'pain', field: 'Pain_Point__c', from: null, to: { en: 'Same sequence for all; reply rate under 1%', ru: 'Одна цепочка на всех; ответы ниже 1%' }, line: 'c1' },
    ],
  },
  {
    id: 'tessaract',
    company: 'Tessaract Health',
    amount: 240000,
    stage: { en: 'Security review', ru: 'Проверка безопасности' },
    idle: 18,
    owner: 'Maya Chen',
    contact: { name: 'Raj Patel', title: { en: 'Sales Operations Manager', ru: 'Менеджер Sales Operations' }, email: 'raj.patel@tessaracthealth.com' },
    source: { type: 'call', label: { en: 'Technical call · Gong · 41 min + 1 email', ru: 'Технический звонок · Gong · 41 мин + 1 письмо' }, daysAgo: 21 },
    due: 28,
    due2: 35,
    lines: [
      { id: 't1', who: 'Raj Patel', ts: '08:15', text: { en: 'Our biggest fear is an agent writing garbage into Salesforce that nobody can trace back.', ru: 'Больше всего мы боимся агента, который пишет в Salesforce мусор, и никто не может понять откуда.' } },
      { id: 't2', who: 'Raj Patel', ts: '21:40', text: { en: 'InfoSec can finish the review by {due}.', ru: 'Служба ИБ может закончить проверку к {due}.' } },
      { id: 't3', who: 'Raj Patel', ago: 18, kind: 'email', text: { en: 'Quick update: InfoSec now says {due2} at the earliest.', ru: 'Короткое обновление: ИБ теперь говорит, что не раньше {due2}.' } },
    ],
    pain: 't1',
    map: 't2',
    draft: {
      subject: { en: 'Audit trail details for your InfoSec review', ru: 'Детали аудит-лога для проверки ИБ' },
      body: {
        en: 'Hi Raj,\n\nFor InfoSec, I’ve attached a sample of our audit log (synthetic data). Untraceable agent writes in Salesforce were the main concern [1], so every field change shows the approving user, the time and a reference to the source line; the rep saw the exact quote before approving.\n\nI saw InfoSec’s timeline moved [2]. Would it help if I joined their review call to answer questions live?\n\nBest,\nMaya',
        ru: 'Здравствуйте, Радж!\n\nДля ИБ прикладываю пример нашего аудит-лога (на синтетических данных). Главным риском были записи агента в Salesforce, которые потом не отследить [1], поэтому у каждого изменения поля указаны одобривший пользователь, время и ссылка на строку-источник; точную цитату менеджер видел до одобрения.\n\nВижу, что сроки ИБ сдвинулись [2]. Помогло бы, если я подключусь к их созвону и отвечу на вопросы вживую?\n\nС уважением,\nМайя',
      },
      cites: ['t1', 't3'],
    },
    patch: [
      { id: 'pain', field: 'Pain_Point__c', from: null, to: { en: 'Fear of untraceable AI writes to Salesforce', ru: 'Страх неотслеживаемых записей ИИ в Salesforce' }, line: 't1' },
      { id: 'next', field: 'Next Step', from: { en: 'Security review', ru: 'Security review' }, to: { en: 'InfoSec review; their date moved later', ru: 'Проверка ИБ; их срок сдвинулся' }, line: 't3' },
      { id: 'date', field: 'Next_Step_Date__c', from: null, conflict: [{ line: 't2', toDue: 'due' }, { line: 't3', toDue: 'due2' }], preferred: 1 },
    ],
  },
  {
    id: 'meridian',
    company: 'Meridian Supply Co',
    amount: 128000,
    stage: { en: 'Negotiation', ru: 'Переговоры' },
    idle: 5,
    owner: 'Jordan Ellis',
    contact: { name: 'Isabel Duarte', title: { en: 'VP, Operations', ru: 'VP по операциям' }, email: 'isabel.duarte@meridiansupply.com' },
    source: { type: 'call', label: { en: 'Pricing call · Teams · 31 min', ru: 'Звонок по цене · Teams · 31 мин' }, daysAgo: 5 },
    due: 11,
    lines: [
      { id: 'm1', who: 'Isabel Duarte', ts: '06:02', text: { en: 'Every branch tracks deals in its own spreadsheet, so I can’t see the pipeline until month-end.', ru: 'Каждый филиал ведёт сделки в своей таблице, и я вижу пайплайн только в конце месяца.' } },
      { id: 'm2', who: 'Jordan Ellis', ts: '22:10', text: { en: 'What has to happen for you to sign this month?', ru: 'Что должно произойти, чтобы вы подписали в этом месяце?' } },
      { id: 'm3', who: 'Isabel Duarte', ts: '22:26', text: { en: 'If legal signs off on the DPA, we can sign before {due}.', ru: 'Если юристы согласуют DPA, мы подпишем до {due}.' } },
    ],
    pain: 'm1',
    map: 'm3',
    draft: {
      subject: { en: 'Our DPA for your legal review', ru: 'Наш DPA на проверку вашим юристам' },
      body: {
        en: 'Hi Isabel,\n\nOur DPA is attached for your legal team. Who should I send redlines to, so we stay on track to sign before {due} [1]?\n\nBest,\nJordan',
        ru: 'Здравствуйте, Изабель!\n\nНаш DPA во вложении для ваших юристов. Кому отправлять правки, чтобы успеть подписать до {due} [1]?\n\nС уважением,\nДжордан',
      },
      cites: ['m3'],
    },
    patch: [
      { id: 'next', field: 'Next Step', from: { en: 'Pricing call', ru: 'Pricing call' }, to: { en: 'DPA to legal; sign by date if legal signs off', ru: 'DPA юристам; подписание к сроку, если юристы согласуют' }, line: 'm3' },
      { id: 'date', field: 'Next_Step_Date__c', from: null, toDue: 'due', line: 'm3' },
      { id: 'pain', field: 'Pain_Point__c', from: null, to: { en: 'Branch spreadsheets; no live pipeline view', ru: 'Таблицы филиалов; нет живого пайплайна' }, line: 'm1' },
    ],
  },
]

export const TOOL_TRACE = ['get_deals_batch', 'get_context', 'dnc_guard', 'extract_commitments', 'draft_followup', 'preview_and_approve']

// What a record-by-record agent would call per deal: opportunity, contact, account, activities.
export const NAIVE_CALLS_PER_DEAL = 4

export function addDays(n) {
  const d = new Date()
  d.setHours(12, 0, 0, 0)
  d.setDate(d.getDate() + n)
  return d
}
