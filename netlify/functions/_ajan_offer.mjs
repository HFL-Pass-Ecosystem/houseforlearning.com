// Draft (not live): the disabled-by-default offer shown after an unresolved or declined chatbot or browser-voice answer.
// It only offers; it never sends. The text is fixed and user-reviewed. Consent is needed before the form opens.
export const OFFER_TEXT = 'I could not fully answer that. If you would like a person to read your question, you can ask one. A person will read it. We cannot promise a reply time. This conversation is not recorded.';
export const OFFER_ENABLED_DEFAULT = false;

export function offerFor({ unresolved = false, declined = false, enabled = OFFER_ENABLED_DEFAULT, consentGiven = false } = {}) {
  if (!enabled) return { show: false, reason: 'disabled' };
  if (!unresolved && !declined) return { show: false, reason: 'not-needed' };
  return { show: true, text: OFFER_TEXT, openForm: consentGiven === true };
}
