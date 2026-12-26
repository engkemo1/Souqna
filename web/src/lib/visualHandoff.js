/**
 * Carries a photo between pages (a File can't travel in a URL).
 *  - blob   : the shopper's search photo, from /visual to the sourcing request form
 *  - search : a photo picked on another page (the home banner); /visual searches with it at once instead of asking again
 */
export const visualHandoff = { blob: null, search: null };
