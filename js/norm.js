// Normalizace textu pro hledání: bez diakritiky, malá písmena, jen písmena a číslice.
// Stejnou funkci používá aplikace i nástroj, který databázi sestavuje (tools/foods-build.mjs).
const MAP = { ł: 'l', ß: 'ss', ø: 'o', æ: 'ae', œ: 'oe', đ: 'd', ı: 'i' };
export const norm = s => String(s).toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '')
  .replace(/[łßøæœđı]/g, c => MAP[c]).replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
