import {escapeText} from "./core.js";

// Decorative motion; the adjacent status label carries the meaning.
export const loadingWave = '<span class="asikon-loading-wave" aria-hidden="true"><i></i><i></i><i></i><i></i><i></i></span>';

export function loadingStatus(label, className = "") {
  return '<p class="asikon-loading-status '+className+'" role="status">'+loadingWave+escapeText(label)+'</p>';
}
