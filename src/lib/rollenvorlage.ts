/**
 * "Neue Rolle wie diese" (Runde 3, Material): a bought entry of the shopping list that names a spool opens the form "Neue Rolle"
 * filled from that spool. The sheet "spule" knows only an id to edit, so the pattern waits here for the form that opens next;
 * the form clears it when it closes (src/forms/SpuleForm.tsx).
 */
import type { Spool } from '../types';

let vorlage: Spool | undefined;
export const merkeVorlage = (s: Spool) => { vorlage = s; };
export const leseVorlage = () => vorlage;
export const loescheVorlage = () => { vorlage = undefined; };
