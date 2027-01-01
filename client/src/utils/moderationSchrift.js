// Schriftgröße der Moderationsansicht in Prozent. Gilt nur für dieses Gerät,
// weil Tablet und PC unterschiedlich große Schrift brauchen.
const KEY = 'picard-moderation-schrift';

export const SCHRIFT_MIN = 70;
export const SCHRIFT_MAX = 250;
export const SCHRIFT_STANDARD = 100;

const gueltig = (value) => {
  const zahl = Number(value);
  return zahl >= SCHRIFT_MIN && zahl <= SCHRIFT_MAX ? zahl : SCHRIFT_STANDARD;
};

// Die Ansichten rechnen mit calc(… * var(--moderation-schrift, 1)).
const anwenden = (prozent) => {
  document.documentElement.style.setProperty('--moderation-schrift', String(prozent / 100));
};

export const getModerationSchrift = () => {
  try { return gueltig(localStorage.getItem(KEY)); } catch (_) { return SCHRIFT_STANDARD; }
};

export const setModerationSchrift = (value) => {
  const prozent = gueltig(value);
  anwenden(prozent);
  try { localStorage.setItem(KEY, String(prozent)); } catch (_) { /* privat */ }
};

anwenden(getModerationSchrift());

// Änderungen aus einem anderen Tab sofort übernehmen
window.addEventListener('storage', (e) => {
  if (e.key === KEY || e.key === null) anwenden(getModerationSchrift());
});
