import React, { useEffect, useState } from 'react';
import axios from 'axios';

// Die Angaben stehen in der Datenbank (Verwaltung → Rechtliches) und werden nur
// einmal pro Seitenaufruf geladen, auch wenn die Links mehrfach vorkommen.
let rechtliches = null;
let request = null;
const listeners = new Set();

export const setRechtliches = (data) => {
  rechtliches = data;
  listeners.forEach((listener) => listener(data));
};

const loadRechtliches = () => {
  if (!request) {
    request = axios.get('/api/rechtliches')
      .then(({ data }) => setRechtliches(data))
      .catch(() => { request = null; });
  }
};

// Liefert null, solange die Angaben noch nicht geladen sind.
export const useRechtliches = () => {
  const [data, setData] = useState(rechtliches);
  useEffect(() => {
    listeners.add(setData);
    setData(rechtliches);
    loadRechtliches();
    return () => { listeners.delete(setData); };
  }, []);
  return data;
};

// Öffnet in einem neuen Tab, damit laufende Musik, Timer und Eingaben erhalten bleiben.
function RechtlicheLinks({ style, linkStyle, showDatenschutz = true }) {
  const url = useRechtliches()?.impressumUrl;

  const linkProps = {
    target: '_blank',
    rel: 'noopener noreferrer',
    style: { color: 'inherit', display: 'inline-flex', alignItems: 'center', justifyContent: 'center', ...linkStyle }
  };

  return (
    <div style={{ display: 'flex', justifyContent: 'center', gap: '16px', fontSize: '0.85rem', ...style }}>
      {url && <a href={url} {...linkProps}>Impressum</a>}
      {showDatenschutz && <a href="/datenschutz" {...linkProps}>Datenschutz</a>}
    </div>
  );
}

export default RechtlicheLinks;
