const MESSAGES = {
  de: {
    unknownError: 'Unbekannter Fehler.',
    invalidBody: 'Ungültiger Request-Body.',
    permissionDenied: 'Dafür fehlt dir die Berechtigung.',
    manageDenied: 'Templates können nur Projektadministratoren bearbeiten.',
    templateNotFound: 'Das Template wurde nicht gefunden. Vielleicht wurde es gerade gelöscht.',
    nameRequired: 'Bitte einen Namen für das Template angeben.',
    nameTaken: 'Es gibt in diesem Projekt schon ein Template „{name}“. Bitte einen anderen Namen wählen.',
    summaryRequired: 'Bitte eine Zusammenfassung angeben.',
    tooManyTemplates: 'Ein Projekt kann höchstens {max} Templates haben.',
    textTooLong: '{field} ist zu lang (höchstens {max} Zeichen).',
    timeZoneInvalid: 'Die Zeitzone „{zone}“ ist unbekannt.',
    scheduleFrequencyInvalid: 'Bitte eine gültige Wiederholung auswählen.',
    scheduleStartInvalid: 'Bitte ein gültiges Startdatum angeben.',
    scheduleEndInvalid: 'Das Enddatum muss nach dem Startdatum liegen.',
    scheduleTimeInvalid: 'Bitte eine gültige Uhrzeit angeben.',
    scheduleIntervalInvalid: 'Das Intervall ist ungültig.',
    scheduleWeekdaysInvalid: 'Bitte mindestens einen Wochentag auswählen.',
    scheduleMonthDayInvalid: 'Bitte einen gültigen Tag im Monat auswählen.',
    scheduleMonthInvalid: 'Bitte einen gültigen Monat auswählen.',
    scheduleNoOccurrence: 'Nach diesem Zeitplan würde kein Ticket mehr erstellt werden.',
    fieldUnknown: 'Das Feld „{field}“ gibt es in diesem Projekt nicht.',
    fieldValueUnknown: '„{value}“ ist kein gültiger Wert für „{field}“.',
    fieldNotSet: 'Das Feld „{field}“ konnte nicht gesetzt werden: {reason}',
    tagUnknown: 'Den Tag „{tag}“ gibt es nicht oder er ist nicht sichtbar.',
    draftUnavailable: 'Der Entwurf konnte nicht angelegt werden.',
    reopenUnavailable: 'Das Ticket konnte nicht wieder geöffnet werden, weil es keinen offenen Status gibt.',
    reopenComment: 'Wieder fällig am {day}.{month}.{year}.',
    projectNotFound: 'Das Projekt „{project}“ wurde nicht gefunden oder du darfst dort keine Tickets erstellen.',
    templateNameNotFound: 'Im Projekt {project} gibt es kein Template „{template}“.',
    failureMailSubject: 'Wiederkehrendes Ticket „{template}“ in {project} ist fehlgeschlagen',
    failureMailIntro: 'Das wiederkehrende Ticket aus dem Template „{template}“ im Projekt {project} konnte nicht erstellt oder wieder geöffnet werden.',
    failureMailReason: 'Fehler: {reason}',
    failureMailNext: 'Der nächste Versuch folgt zum nächsten regulären Termin. Du findest das Template im Projekt unter „Templates“.'
  },
  en: {
    unknownError: 'Unknown error.',
    invalidBody: 'Invalid request body.',
    permissionDenied: 'You do not have the permission to do this.',
    manageDenied: 'Only project administrators can edit templates.',
    templateNotFound: 'The template was not found. It may have just been deleted.',
    nameRequired: 'Please enter a name for the template.',
    nameTaken: 'This project already has a template “{name}”. Please choose another name.',
    summaryRequired: 'Please enter a summary.',
    tooManyTemplates: 'A project can have at most {max} templates.',
    textTooLong: '{field} is too long (at most {max} characters).',
    timeZoneInvalid: 'The time zone “{zone}” is unknown.',
    scheduleFrequencyInvalid: 'Please select a valid repetition.',
    scheduleStartInvalid: 'Please enter a valid start date.',
    scheduleEndInvalid: 'The end date must be after the start date.',
    scheduleTimeInvalid: 'Please enter a valid time.',
    scheduleIntervalInvalid: 'The interval is invalid.',
    scheduleWeekdaysInvalid: 'Please select at least one weekday.',
    scheduleMonthDayInvalid: 'Please select a valid day of the month.',
    scheduleMonthInvalid: 'Please select a valid month.',
    scheduleNoOccurrence: 'This schedule would not create any more issues.',
    fieldUnknown: 'The field “{field}” does not exist in this project.',
    fieldValueUnknown: '“{value}” is not a valid value for “{field}”.',
    fieldNotSet: 'The field “{field}” could not be set: {reason}',
    tagUnknown: 'The tag “{tag}” does not exist or is not visible.',
    draftUnavailable: 'The draft could not be created.',
    reopenUnavailable: 'The issue could not be reopened because there is no unresolved state.',
    reopenComment: 'Due again on {date}.',
    projectNotFound: 'The project "{project}" was not found or you are not allowed to create issues in it.',
    templateNameNotFound: 'The project {project} has no template "{template}".',
    failureMailSubject: 'Recurring issue "{template}" in {project} failed',
    failureMailIntro: 'The recurring issue from the template "{template}" in the project {project} could not be created or reopened.',
    failureMailReason: 'Error: {reason}',
    failureMailNext: 'The next attempt follows at the next regular time. You find the template in the project under "Templates".'
  }
};

class AppError extends Error {
  constructor(key, params) {
    super(key);
    this.key = key;
    this.params = params || {};
  }
}

function normalizeLanguage(value) {
  const text = String(value || '').trim().toLowerCase();
  return /^(de([_-]|$)|german|deutsch)/.test(text) ? 'de' : 'en';
}

function language(ctx) {
  try {
    return normalizeLanguage(ctx.request.getParameter('lang'));
  } catch {
    return 'en';
  }
}

function translate(lang, key, params) {
  const messages = MESSAGES[normalizeLanguage(lang)];
  const template = messages[key] || MESSAGES.en[key] || key;
  const values = params || {};
  return template.replace(/\{(\w+)\}/g, (match, name) => (values[name] === undefined ? match : String(values[name])));
}

function fail(key, params) {
  throw new AppError(key, params);
}

function errorMessage(lang, error) {
  if (error instanceof AppError) {
    return translate(lang, error.key, error.params);
  }
  if (error && error.code && MESSAGES.en[error.code]) {
    return translate(lang, error.code);
  }
  return error && error.message ? String(error.message) : translate(lang, 'unknownError');
}

module.exports = {
  AppError: AppError,
  errorMessage: errorMessage,
  fail: fail,
  language: language,
  normalizeLanguage: normalizeLanguage,
  translate: translate
};
