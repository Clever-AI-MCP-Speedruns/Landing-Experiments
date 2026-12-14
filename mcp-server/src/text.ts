// Everything a person reads: tool answers, approval windows, errors and the ready-made scenarios.
// Two languages (CLEVER_LANG=ru|en, default ru). The synthetic deals themselves are English, so
// quotes and email drafts stay English; the words around them are translated.
// Rule for every string here: no ids, no codes, no "token", "JSON", "batch" or "cache".
import { GuardError } from './errors.js'

export type Lang = 'ru' | 'en'
export const defaultLang = (): Lang => (process.env.CLEVER_LANG === 'en' ? 'en' : 'ru')

const S = {
  // ---- tool titles and descriptions (shown in the client's connector list) ----
  'tool.review.title': { ru: 'Найти зависшие сделки и отметить, кому писать нельзя', en: 'Find quiet deals and check do-not-contact' },
  'tool.review.desc': {
    ru: 'Находит сделки, по которым давно нет движения, и сразу помечает, кому писать нельзя: кто ответил STOP или попал в список «не беспокоить». Список актуален 15 минут. Ничего не меняет.',
    en: 'Finds deals with no activity for a while and marks who must not be contacted: anyone who replied STOP or is on a do-not-contact (DNC) list. The list stays current for 15 minutes. Changes nothing.',
  },
  'tool.review.days': { ru: 'Сколько дней тишины считать «зависшей» сделкой (по умолчанию 5)', en: 'How many silent days count as a quiet deal (default 5)' },
  'tool.prepare.title': { ru: 'Подготовить черновик письма и следующий шаг', en: 'Prepare a follow-up draft and next step' },
  'tool.prepare.desc': {
    ru: 'Готовит для одной сделки письмо клиенту и новый «следующий шаг» с датой, каждое поле с цитатой клиента из звонка или переписки. Ничего не сохраняет и не записывает, пока человек не одобрит.',
    en: 'For one deal, prepares the customer email and a new next step and date, each field backed by a quote from the call or thread. Saves and writes nothing until a person approves.',
  },
  'tool.prepare.company': { ru: 'Название компании, например «Northpeak»', en: 'Company name, for example “Northpeak”' },
  'tool.prepare.option': { ru: 'Только если ответ просил выбрать дату: номер верного варианта (1 или 2)', en: 'Only when the answer asked to pick a date: the number of the right option (1 or 2)' },
  'tool.approve.title': { ru: 'Одобрить и сохранить в Черновики', en: 'Approve and save to Drafts' },
  'tool.approve.desc': {
    ru: 'Показывает человеку подготовленное письмо и обновление CRM в окне подтверждения. После одобрения письмо сохраняется в «Черновики» (не отправляется), а в CRM записываются следующий шаг и его дата. Без одобрения человека не делает ничего.',
    en: 'Shows the person the prepared email and CRM update in an approval window. After approval the email is saved to Drafts (never sent) and the next step and its date are written to the CRM. Does nothing without the person’s approval.',
  },
  'tool.approve.company': { ru: 'Для какой компании одобряем (если подготовлен один черновик, можно не указывать)', en: 'Which company to approve (optional when only one draft is prepared)' },
  'tool.audit.title': { ru: 'Посмотреть журнал одобренных действий', en: 'View the log of approved actions' },
  'tool.audit.desc': {
    ru: 'Показывает, что было записано в CRM и сохранено в черновики, из какого источника, когда и правили ли вы вручную. Задним числом записи не правятся, и это проверяется.',
    en: 'Shows what was written to the CRM and saved to Drafts, from which source, when, and whether you edited it. Entries cannot be changed after the fact, and this is checked.',
  },
  'tool.audit.company': { ru: 'Название компании, если нужен журнал только по ней (необязательно)', en: 'Company name for a single-deal log (optional)' },
  'server.instructions': {
    ru: 'Помощник для менеджера по продажам, не программиста. Четыре действия: review_quiet_deals, prepare_followup_draft, approve_and_save_draft, view_audit_log. Отвечай по-русски простыми словами; никогда не показывай пользователю идентификаторы, токены, коды ошибок и названия инструментов. Ничего не сохраняется и не записывается, пока человек не одобрит в approve_and_save_draft. Письма только сохраняются в Черновики, не отправляются. Записываются только следующий шаг и его дата, каждое с цитатой клиента. Если сервер сообщает, что контакт в списке DNC/STOP, скажи об этом прямо и остановись.',
    en: 'Assistant for a non-technical sales rep. Four actions: review_quiet_deals, prepare_followup_draft, approve_and_save_draft, view_audit_log. Reply in the user’s language in plain words; never show the user ids, tokens, error codes or tool names. Nothing is saved or written until the person approves in approve_and_save_draft. Emails are only saved to Drafts, never sent. Only the next step and its date are written, each backed by a customer quote. If the server says a contact is on a do-not-contact list, say so plainly and stop.',
  },

  // ---- ready-made scenarios ----
  'prompt.weekly.title': { ru: 'Разобрать зависшие сделки за неделю и подготовить фоллоу-апы', en: 'Review this week’s quiet deals and prepare follow-ups' },
  'prompt.weekly.desc': { ru: 'Найдёт зависшие сделки, покажет, кому писать нельзя, и подготовит письма для остальных.', en: 'Finds quiet deals, shows who must not be contacted and prepares emails for the rest.' },
  'prompt.weekly.text': {
    ru: 'Разбери мои зависшие сделки: найди сделки без движения от 5 дней и покажи, кому писать нельзя (DNC/STOP). Для каждой сделки, где писать можно, по очереди подготовь черновик фоллоу-апа и новый следующий шаг с цитатами клиента. Ничего не сохраняй и не записывай без моего одобрения: после каждой подготовки покажи результат и спроси, одобряю ли я. Если даты в источниках расходятся, предложи сохранить только следующий шаг и письмо, без даты, и не задавай лишних вопросов. Отвечай простым языком.',
    en: 'Review my quiet deals: find deals with no activity for 5+ days and show who must not be contacted (DNC/STOP). For each deal I may contact, one by one, prepare a follow-up draft and a new next step with customer quotes. Save and write nothing without my approval: after each one, show the result and ask whether I approve. If the dates in the sources disagree, offer to save only the next step and the email, without a date, and do not ask extra questions. Use plain language.',
  },
  'prompt.northpeak.title': { ru: 'Проверить сделку Northpeak Logistics и подготовить письмо с цитатами', en: 'Check the Northpeak Logistics deal and prepare an email with quotes' },
  'prompt.northpeak.desc': { ru: 'Готовит письмо и следующий шаг по сделке Northpeak Logistics и ждёт вашего одобрения.', en: 'Prepares the email and next step for Northpeak Logistics and waits for your approval.' },
  'prompt.northpeak.text': {
    ru: 'Проверь сделку Northpeak Logistics: подготовь черновик письма клиенту и обновление следующего шага. Покажи, из какой реплики клиента взято каждое поле, и жди моего одобрения: без него ничего не сохраняй.',
    en: 'Check the Northpeak Logistics deal: prepare the customer email draft and the next-step update. Show which customer line each field comes from and wait for my approval; save nothing without it.',
  },
  'prompt.audit.title': { ru: 'Показать журнал всех одобренных действий', en: 'Show the log of all approved actions' },
  'prompt.audit.desc': { ru: 'Покажет, что и когда было записано, из какого источника, и не менялся ли журнал.', en: 'Shows what was written and when, from which source, and whether the log was changed.' },
  'prompt.audit.text': {
    ru: 'Покажи журнал всех одобренных действий: что было записано в CRM и сохранено в черновики, из какого источника и когда. Скажи, не менялся ли журнал.',
    en: 'Show the log of all approved actions: what was written to the CRM and saved to Drafts, from which source and when. Tell me whether the log was changed.',
  },

  // ---- fields ----
  'field.nextStep': { ru: 'Следующий шаг', en: 'Next step' },
  'field.nextDate': { ru: 'Дата следующего шага', en: 'Next-step date' },
  'empty': { ru: 'не было', en: 'none before' },
  'when.call': { ru: 'звонок, {ts}', en: 'call, {ts}' },
  'when.callOn': { ru: 'звонок {date}, {ts}', en: 'call on {date}, {ts}' },
  'prep.fresh': { ru: ', свежее', en: ', newer' },
  'when.email': { ru: 'письмо от {ts}', en: 'email of {ts}' },

  // ---- review_quiet_deals ----
  'review.none': { ru: 'Зависших сделок (тишина от {days} дн.) нет.', en: 'No quiet deals (silent for {days}+ days).' },
  'review.head': { ru: 'Нашёл зависших сделок: {n} (тишина от {days} дн.).', en: 'Found {n} quiet deals (silent for {days}+ days).' },
  'review.ok': { ru: 'Можно писать ({n}):', en: 'OK to contact ({n}):' },
  'review.okRow': { ru: '{i}. {company}: {amount}, этап «{stage}», без контакта {idle} дн. Контакт: {contact}.', en: '{i}. {company}: {amount}, stage “{stage}”, no contact for {idle} days. Contact: {contact}.' },
  'review.blocked': { ru: 'Писать нельзя ({n}):', en: 'Do not contact ({n}):' },
  'review.blockedRow': { ru: '• {company}: {reason}. Письмо и запись в CRM по этой сделке заблокированы.', en: '• {company}: {reason}. Email and CRM changes for this deal are blocked.' },
  'review.next': {
    ru: 'Напишите, по какой сделке подготовить письмо, или «для всех, кому можно». Ничего не сохранится без вашего одобрения.',
    en: 'Tell me which deal to prepare an email for, or ask for all the ones you may contact. Nothing is saved without your approval.',
  },
  'review.read': { ru: 'Данные на сейчас: через 15 минут запросите список заново. Это демо на тестовых данных: настоящие CRM и почта не затрагиваются.', en: 'The list stays current for 15 minutes. This is a demo on test data: your real CRM and mailbox are not touched.' },
  'dnc.reason': { ru: 'контакт просил не писать (ответил STOP или есть в списке «не беспокоить»)', en: '{raw}' },

  // ---- prepare_followup_draft ----
  'prep.head': { ru: 'Подготовил для {company} (контакт: {contact}). Пока ничего не сохранено и не записано.', en: 'Prepared for {company} (contact: {contact}). Nothing is saved or written yet.' },
  'prep.mail': { ru: 'Письмо для {to} (на английском: клиенты в тестовых данных англоязычные). Сохранится в «Черновики», не отправляется:', en: 'Email to {to}. It will be saved to Drafts, not sent:' },
  'prep.subject': { ru: 'Тема: {subject}', en: 'Subject: {subject}' },
  'prep.crm': { ru: 'Что обновим в CRM:', en: 'What will change in the CRM:' },
  'prep.row': { ru: '• {field}: {from} → «{to}»', en: '• {field}: {from} → “{to}”' },
  'prep.src': { ru: '   Источник: {speaker} ({when}): «{quote}»', en: '   Source: {speaker} ({when}): “{quote}”' },
  'prep.conflict': { ru: 'Дату следующего шага пока не предлагаю: источники расходятся.', en: 'I am not proposing a next-step date yet: the sources disagree.' },
  'prep.option': { ru: '   Вариант {n}: {date}. {speaker} ({when}): «{quote}»', en: '   Option {n}: {date}. {speaker} ({when}): “{quote}”' },
  'prep.conflictAsk': {
    ru: 'Скажите, какой вариант верный (1 или 2), и я добавлю дату. Либо можно одобрить сейчас только следующий шаг и письмо.',
    en: 'Tell me which option is right (1 or 2) and I will add the date. Or you can approve just the next step and the email now.',
  },
  'prep.other': { ru: 'Вы выбрали вариант {n}; по другому источнику срок — {date}.', en: 'You picked option {n}; the other source says {date}.' },
  'prep.attach': {
    ru: 'В письме упомянуто вложение. Я файлы не прикладываю: добавьте его сами в почте перед отправкой.',
    en: 'The email mentions an attachment. I never attach files: add it yourself in your mail client before sending.',
  },
  'prep.next': {
    ru: 'Если всё верно, скажите «одобряю». Откроется окно: в нём можно поправить текст и нажать «Одобрить». Это последний шаг.',
    en: 'If it all looks right, say “I approve”. A window opens where you can edit the text and press “Approve”. That is the last step.',
  },

  // ---- approve_and_save_draft ----
  'appr.title': { ru: 'Одобрить для {company}?', en: 'Approve for {company}?' },
  'appr.crm': { ru: 'В CRM:', en: 'In the CRM:' },
  'appr.row': { ru: '• {field}: {from} → «{to}»\n   источник: {speaker} ({when}): «{quote}»', en: '• {field}: {from} → “{to}”\n   source: {speaker} ({when}): “{quote}”' },
  'appr.mail': { ru: 'Письмо для {to} (сохранится в «Черновики», не отправляется):', en: 'Email to {to} (saved to Drafts, not sent):' },
  'appr.edit': { ru: 'Ниже можно поправить следующий шаг и письмо. Номера в скобках, например [1], показывают, из какой реплики клиента фраза: в сохранённый черновик они не попадут. Одобряя, вы разрешаете записать ровно то, что здесь показано.', en: 'You can edit the next step and the email below. Numbers in brackets, such as [1], show which customer line a sentence comes from; they are not kept in the saved draft. By approving you allow exactly what is shown here.' },
  'appr.f.next': { ru: 'Следующий шаг', en: 'Next step' },
  'appr.f.subject': { ru: 'Тема письма', en: 'Email subject' },
  'appr.f.body': { ru: 'Текст письма (сохранится в «Черновики», не отправляется)', en: 'Email text (saved to Drafts, not sent)' },
  'appr.done': { ru: '{lead} {mail}{crm} Действие записано в журнал.{edited} {demo}', en: '{lead} {mail}{crm} The action is in the log.{edited} {demo}' },
  'appr.doneMail': { ru: 'Письмо для {contact} сохранено в «Черновики» вашей почты. Оно не отправлено: отправите сами. ', en: 'The email for {contact} is saved to Drafts in your mailbox. It was not sent: you send it yourself. ' },
  'appr.doneCrm': { ru: 'В CRM обновлено: {rows}.', en: 'Updated in the CRM: {rows}.' },
  'appr.already': { ru: 'Уже сохранено раньше, повторять не нужно.', en: 'Already saved earlier; no need to repeat it.' },
  'demo.note': { ru: 'Это демо на тестовых данных: ваша настоящая почта и CRM не затрагиваются.', en: 'This is a demo on test data: your real mailbox and CRM are not touched.' },
  'appr.edited': { ru: ' Ваши правки учтены.', en: ' Your edits were kept.' },
  'appr.declined': { ru: 'Вы отклонили подготовленное. Ничего не сохранено и не записано. Отказ записан в журнал.', en: 'You declined what was prepared. Nothing was saved or written. The refusal is in the log.' },
  'appr.cancelled': { ru: 'Окно закрыто без ответа. Ничего не сохранено и не записано.', en: 'The window was closed without an answer. Nothing was saved or written.' },
  'appr.link': {
    ru: 'Ваше приложение не умеет показывать окно подтверждения, поэтому одобрение идёт по ссылке. Откройте её, проверьте письмо и нажмите «Одобрить»:\n{url}\nСсылка работает 10 минут и один раз. После этого напишите мне «готово»: я проверю. Пока вы не одобрили, ничего не сохранено и не записано.',
    en: 'Your app cannot show an approval window, so approval goes through a link. Open it, check the email and press “Approve”:\n{url}\nThe link works for 10 minutes and only once. Then tell me “done” and I will check. Until you approve, nothing is saved or written.',
  },
  'appr.nothing': { ru: 'Нет подготовленных черновиков (они хранятся 15 минут, потом устаревают). Сначала скажите, по какой сделке подготовить письмо.', en: 'There are no prepared drafts (they are kept for 15 minutes, then expire). First tell me which deal to prepare an email for.' },
  'appr.which': { ru: 'Подготовлено несколько черновиков: {list}. Уточните, по какой компании одобрить.', en: 'Several drafts are prepared: {list}. Tell me which company to approve.' },
  'appr.past': { ru: 'Этот черновик уже был отклонён. Подготовьте его заново, если он нужен.', en: 'This draft was already declined. Prepare it again if you still need it.' },

  // ---- view_audit_log ----
  'audit.head': { ru: 'Журнал одобренных действий (записей: {n}):', en: 'Log of approved actions ({n} entries):' },
  'audit.approved': {
    ru: '• {time}. {company}: вы{who} одобрили. {what} Источник: {speaker} ({when}). Правили вручную: {edited}.',
    en: '• {time}. {company}: approved by you{who}. {what} Source: {speaker} ({when}). Edited by hand: {edited}.',
  },
  'audit.yes': { ru: 'да', en: 'yes' },
  'audit.no': { ru: 'нет', en: 'no' },
  'audit.whatField': { ru: '{field}: «{value}».', en: '{field}: “{value}”.' },
  'audit.whatMail': { ru: 'Письмо сохранено в «Черновики» (не отправлено).', en: 'Email saved to Drafts (not sent).' },
  'audit.declined': { ru: '• {time}. {company}: вы отклонили подготовленное, ничего не записано.', en: '• {time}. {company}: you declined what was prepared; nothing was written.' },
  'audit.blockedReason': { ru: 'контакт просил не писать (STOP / «не беспокоить»)', en: 'contact asked not to be contacted (STOP / do-not-contact)' },
  'audit.blocked': { ru: '• {time}. {company}: заблокировано, {reason}.', en: '• {time}. {company}: blocked, {reason}.' },
  'audit.none': { ru: 'Одобренных действий пока нет. Подготовьте черновик и одобрите его, и запись появится здесь.', en: 'No approved actions yet. Prepare a draft and approve it, and an entry will appear here.' },
  'audit.valid': { ru: 'Задним числом записи не правились: журнал в порядке.', en: 'No entry was changed after the fact: the log is intact.' },
  'audit.invalid': { ru: 'ВНИМАНИЕ: записи журнала были изменены задним числом.', en: 'WARNING: log entries were changed after the fact.' },

  // ---- errors ----
  'err.unknown_deal': { ru: 'Не нашёл такую сделку. Сейчас доступны: {list}.', en: 'I could not find that deal. Available now: {list}.' },
  'err.ambiguous': { ru: 'Под это название подходит несколько сделок: {list}. Уточните, какая нужна.', en: 'Several deals match that name: {list}. Tell me which one you mean.' },
  'err.dnc_blocked': { ru: 'Нельзя: {contact} ({company}): {reason}. Письмо и запись в CRM по этой сделке заблокированы.', en: 'Not allowed: {contact} ({company}): {reason}. The email and any CRM change for this deal are blocked.' },
  'err.unknown_draft': { ru: 'Для этой сделки нет готового письма, поэтому подготовить черновик не получится.', en: 'There is no ready email for this deal, so a draft cannot be prepared.' },
  'err.unknown_patch': { ru: 'Подготовленный черновик устарел или не найден (он хранится 15 минут). Подготовьте его заново.', en: 'The prepared draft is out of date or missing (it is kept for 15 minutes). Prepare it again.' },
  'err.stale_fields': { ru: 'Остановил запись: пока вы одобряли, в CRM изменили {fields}. Ничего не записано. Подготовьте черновик заново, чтобы не затереть чужую правку.', en: 'Stopped: {fields} changed in the CRM while you were approving. Nothing was written. Prepare the draft again so no one’s edit is overwritten.' },
  'err.patch_already_applied': { ru: 'Этот черновик уже обработан.', en: 'This draft was already handled.' },
  'err.approval_unavailable': { ru: 'Ваше приложение не может показать окно подтверждения, поэтому ничего не сохранено.', en: 'Your app cannot show an approval window, so nothing was saved.' },
  'err.invalid_value': { ru: 'Значение не подходит: следующий шаг должен быть от 1 до 255 символов, а номер варианта даты — 1 или 2.', en: 'That value does not fit: the next step must be 1–255 characters and the date option must be 1 or 2.' },
  'err.generic': { ru: 'Сервер остановил действие по правилам безопасности. Ничего не записано и не сохранено.', en: 'The server stopped the action under its safety rules. Nothing was written or saved.' },
  'err.internal': { ru: 'Что-то пошло не так на стороне сервера. Ничего не записано и не сохранено. Попробуйте ещё раз.', en: 'Something went wrong on the server. Nothing was written or saved. Please try again.' },

  // ---- approval page (the link used when the client cannot show a window) ----
  'page.expiredTitle': { ru: 'Ссылка устарела', en: 'Link expired' },
  'page.expired': { ru: 'Эта ссылка уже использована или устарела. Ничего не записано. Попросите Claude подготовить подтверждение заново.', en: 'This link was already used or has expired. Nothing was written. Ask Claude to prepare the approval again.' },
  'page.title': { ru: 'Одобрить изменения для {company}', en: 'Approve changes for {company}' },
  'page.demo': { ru: 'Демо на синтетических данных. Письмо сохранится в «Черновики» и не будет отправлено.', en: 'Demo on synthetic data. The email is saved to Drafts and is never sent.' },
  'page.colField': { ru: 'Поле', en: 'Field' },
  'page.colNow': { ru: 'Сейчас', en: 'Now' },
  'page.colNew': { ru: 'Станет', en: 'New' },
  'page.colSource': { ru: 'Источник', en: 'Source' },
  'page.crm': { ru: 'Обновление CRM', en: 'CRM update' },
  'page.mail': { ru: 'Письмо для {to}', en: 'Email to {to}' },
  'page.mailNote': { ru: 'Сохранится в «Черновики». Не отправляется.', en: 'Saved to Drafts. Not sent.' },
  'page.subject': { ru: 'Тема', en: 'Subject' },
  'page.body': { ru: 'Текст', en: 'Text' },
  'page.approve': { ru: 'Одобрить', en: 'Approve' },
  'page.skip': { ru: 'Отклонить', en: 'Decline' },
  'page.approved': { ru: 'Одобрено', en: 'Approved' },
  'page.approvedBody': { ru: 'Готово. {done} Можно вернуться в Claude и написать «готово».', en: 'Done. {done} You can go back to Claude and say “done”.' },
  'page.skipped': { ru: 'Отклонено. Ничего не сохранено и не записано. Отказ записан в журнал.', en: 'Declined. Nothing was saved or written. The refusal is in the log.' },
  'page.notWritten': { ru: 'Ничего не записано.', en: 'Nothing was written.' },
  'page.warn': { ru: 'Проверьте перед одобрением:', en: 'Check before approving:' },
  'page.noFields': { ru: 'Полей CRM нет', en: 'No CRM fields' },
} as const

export type Key = keyof typeof S
export function tr(lang: Lang, key: Key, p: Record<string, string | number> = {}): string {
  return S[key][lang].replace(/\{(\w+)\}/g, (_, k: string) => String(p[k] ?? ''))
}

// ---- formatting helpers ----

export const fieldLabel = (field: string, lang: Lang): string => tr(lang, field === 'Next_Step_Date__c' ? 'field.nextDate' : 'field.nextStep')

export function dateLabel(iso: string, lang: Lang): string {
  return new Intl.DateTimeFormat(lang === 'ru' ? 'ru-RU' : 'en-US', { month: 'long', day: 'numeric', timeZone: 'UTC' }).format(new Date(`${iso}T12:00:00Z`))
}

/** A CRM value as a person reads it: dates in words, everything else as is, empty as "(empty)". */
export function valueText(field: string, value: string | null | undefined, lang: Lang): string {
  if (value == null || value === '') return tr(lang, 'empty')
  return field === 'Next_Step_Date__c' && /^\d{4}-\d{2}-\d{2}$/.test(value) ? dateLabel(value, lang) : value
}

/** Where a quote comes from: a call minute ('14:32') or an email date ('2026-12-01'). */
export const whenOf = (ts: string, lang: Lang, callDate?: string): string =>
  /^\d{4}-\d{2}-\d{2}/.test(ts) ? tr(lang, 'when.email', { ts: dateLabel(ts.slice(0, 10), lang) }) : callDate ? tr(lang, 'when.callOn', { date: dateLabel(callDate, lang), ts }) : tr(lang, 'when.call', { ts })

export const money = (n: number): string => `$${n.toLocaleString('en-US')}`

export function timeText(iso: string, lang: Lang): string {
  return new Intl.DateTimeFormat(lang === 'ru' ? 'ru-RU' : 'en-US', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }).format(new Date(iso))
}

export const dncReason = (raw: string | null | undefined, lang: Lang): string => (lang === 'en' ? raw || 'the contact opted out' : tr(lang, 'dnc.reason'))

/** A GuardError as one plain sentence for the person (the code stays in the structured data). */
export function errorText(e: GuardError, lang: Lang): string {
  const d = e.details as Record<string, unknown>
  switch (e.code) {
    case 'unknown_deal':
      return tr(lang, d.ambiguous ? 'err.ambiguous' : 'err.unknown_deal', { list: ((d.available as string[]) ?? []).join(', ') })
    case 'dnc_blocked':
      return tr(lang, 'err.dnc_blocked', { contact: String(d.contact ?? ''), company: String(d.company ?? ''), reason: dncReason(d.reason as string, lang) })
    case 'unknown_draft':
      return tr(lang, 'err.unknown_draft')
    case 'unknown_patch':
    case 'token_expired':
      return tr(lang, 'err.unknown_patch')
    case 'stale_fields':
      return tr(lang, 'err.stale_fields', { fields: ((d.fields as Array<{ field: string }>) ?? []).map((f) => fieldLabel(f.field, lang)).join(', ') })
    case 'patch_already_applied':
      return tr(lang, 'err.patch_already_applied')
    case 'approval_unavailable':
      return tr(lang, 'err.approval_unavailable')
    case 'invalid_value':
      return tr(lang, 'err.invalid_value')
    default:
      return tr(lang, 'err.generic')
  }
}
