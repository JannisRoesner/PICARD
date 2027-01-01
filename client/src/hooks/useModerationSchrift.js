import { useContext, useEffect, useState } from 'react';
import axios from 'axios';
import { SocketContext } from '../context/SocketContext';
import { useLiveSync } from './useLiveSync';

// Schriftgrößen der Moderationsansicht in Prozent. Sie liegen auf dem Server und
// gelten für alle Geräte. Grenzen wie in server.js (MODERATION_SCHRIFT).
export const SCHRIFT_MIN = 70;
export const SCHRIFT_MAX = 250;
export const SCHRIFT_STANDARD = { texte: 100, namen: 100, trainer: 100 };

const URL = '/api/moderation-schrift';
let werte = SCHRIFT_STANDARD;
let timer = null;
let speichertGerade = false;
const listeners = new Set();

const setWerte = (neu) => {
  werte = { ...werte, ...neu };
  listeners.forEach((listener) => listener(werte));
};

// Während hier jemand am Slider zieht, zählen dessen Werte und nicht ältere vom Server.
const uebernehmen = (neu) => {
  if (!timer && !speichertGerade) setWerte(neu);
};

const laden = () => axios.get(URL).then(({ data }) => uebernehmen(data)).catch(() => {});

// Sofort anzeigen, aber erst nach einer kurzen Pause speichern.
// onStatus bekommt 'speichert', 'gespeichert' oder 'fehler'.
export const aendereModerationSchrift = (neu, onStatus) => {
  setWerte(neu);
  onStatus('speichert');
  clearTimeout(timer);
  const speichern = async () => {
    timer = null;
    if (speichertGerade) {
      timer = setTimeout(speichern, 300);
      return;
    }
    speichertGerade = true;
    let status = 'gespeichert';
    try {
      await axios.put(URL, werte);
    } catch (_) {
      status = 'fehler';
    }
    speichertGerade = false;
    if (!timer) onStatus(status);
  };
  timer = setTimeout(speichern, 300);
};

export function useModerationSchrift() {
  const [stand, setStand] = useState(werte);
  const socket = useContext(SocketContext);

  useEffect(() => {
    listeners.add(setStand);
    setStand(werte);
    laden();
    return () => { listeners.delete(setStand); };
  }, []);

  useLiveSync(laden);

  useEffect(() => {
    if (!socket) return undefined;
    socket.on('moderationSchriftGeaendert', uebernehmen);
    return () => { socket.off('moderationSchriftGeaendert', uebernehmen); };
  }, [socket]);

  return stand;
}

// CSS-Variablen für calc(… * var(--schrift-texte)) usw.
export const schriftStyle = ({ texte, namen, trainer }) => ({
  '--schrift-texte': texte / 100,
  '--schrift-namen': namen / 100,
  '--schrift-trainer': trainer / 100
});
