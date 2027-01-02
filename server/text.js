/**
 * Text somebody typed that others get to see (the name of a workshop, of a person, of a file), as one plain line: control characters
 * and line breaks become spaces; characters nobody sees and those that turn the reading direction go. With them a file called
 * "Rechnung[U+202E]fdp.exe" reads as "Rechnungexe.pdf". The joiner inside emoji and some scripts (U+200D) stays. Anything that is
 * no text gives an empty line: String() of a foreign value can throw ({ toString: 1 }).
 */
export const oneLine = (t) => (typeof t === 'string' ? t : '').replace(/[\u00ad\u061c\u200b\u200c\u200e\u200f\u202a-\u202e\u2060-\u206f\ufeff]/g, '').replace(/[\u0000-\u001f\u007f-\u009f\u2028\u2029]+/g, ' ').replace(/\s+/g, ' ').trim();
/** What somebody typed, as a name in one of our own mails: one line, and no address of a page (`instead` then). */
export const asName = (t, instead) => { const x = oneLine(t); return !x || /:\/\/|\S\.[a-z]{2,}/i.test(x) ? instead : x; };
/**
 * A name for `filename*=UTF-8''…` of a Content-Disposition header: percent-encoded, and the four characters encodeURIComponent leaves
 * that RFC 5987 does not allow there (' ( ) *) as well. Nothing of a name can end the value or begin a header of its own.
 */
export const fileStar = (name) => encodeURIComponent(name).replace(/['()*]/g, (c) => `%${c.charCodeAt(0).toString(16).toUpperCase()}`);
