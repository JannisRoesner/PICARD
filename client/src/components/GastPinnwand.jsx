import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import styled from 'styled-components';
import axios from 'axios';
import Pinboard from './Pinboard';
import {
  Rahmen, Btn, HilfeBox, Begruessung, SchrittPersonen, SchrittNamen, SchrittMusik, SchrittTechnik,
  Uebersicht, Nachrichten, Fertig, SCHRITTE, MUSIK_NOTIZ_TITEL, getNachrichten, ungeleseneVonTechnik
} from './GastAssistent';
import GastPinnwandHilfe from './GastPinnwandHilfe';
import RechtlicheLinks from './RechtlicheLinks';

// Seite für Mitwirkende, die über einen Link ohne Login kommen. Sie werden erst
// Schritt für Schritt durch die Angaben geführt (GastAssistent), danach sehen sie
// eine Übersicht, ihre Nachrichten mit der Technik und die Pinnwand ihres
// einen Programmpunkts.

const REFRESH_INTERVAL_MS = 20000;

const Page = styled.div`
  display: flex;
  flex-direction: column;
  height: 100vh;
  height: 100dvh;
  background: #000;
  color: #fff;
`;

const Header = styled.header`
  display: flex;
  align-items: center;
  gap: 12px;
  padding: 10px 14px;
  background: #1a1a1a;
  border-bottom: 2px solid #fbbf24;
`;

const HeaderLogo = styled.img`
  width: 40px;
  height: 40px;
  object-fit: contain;
  flex-shrink: 0;
`;

const HeaderText = styled.div`
  flex: 1;
  min-width: 0;
`;

const HeaderTitle = styled.h1`
  margin: 0;
  font-size: 1.15rem;
  line-height: 1.25;
  overflow: hidden;
  text-overflow: ellipsis;
`;

const HeaderSubtitle = styled.div`
  color: #bbb;
  font-size: 0.85rem;
`;

const HelpButton = styled.button`
  flex-shrink: 0;
  padding: 10px 14px;
  border-radius: 8px;
  border: 2px solid #fbbf24;
  background: #fbbf24;
  color: #111;
  font-weight: bold;
  font-size: 1rem;
  cursor: pointer;
`;

const BoardArea = styled.main`
  flex: 1;
  min-height: 0;
  padding: 8px;
`;

const Centered = styled.div`
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 12px;
  min-height: 100vh;
  padding: 24px;
  text-align: center;
  background: #000;
  color: #fff;
  font-size: 1.1rem;
  line-height: 1.5;
`;

const getTokenFromPath = () => {
  const match = window.location.pathname.match(/^\/pinnwand\/([^/?#]+)/);
  return match ? decodeURIComponent(match[1]) : '';
};

const helpSeenKey = (token) => `picard-pinnwand-hilfe-gesehen:${token.slice(0, 12)}`;
const gelesenKey = (token) => `picard-nachrichten-gelesen:${token.slice(0, 12)}`;

const randomId = () => Math.random().toString(36).slice(2, 10);

const readStorage = (key) => { try { return localStorage.getItem(key) || ''; } catch (_) { return ''; } };
const writeStorage = (key, value) => { try { localStorage.setItem(key, value); } catch (_) { /* privat */ } };

// Neue Zettel aus dem Assistenten der Reihe nach auf die Pinnwand legen.
const naechstePosition = (notes) => {
  const index = notes.length;
  return { x: 20 + (index % 3) * 300, y: 20 + Math.floor(index / 3) * 250 };
};

export default function GastPinnwand() {
  const token = useMemo(getTokenFromPath, []);
  const [data, setData] = useState(null);
  const [error, setError] = useState('');
  const [helpOpen, setHelpOpen] = useState(false);
  const [view, setView] = useState(null); // begruessung | schritt | fertig | stand | nachrichten | pinnwand
  const [schritt, setSchritt] = useState(1);
  const [vonUebersicht, setVonUebersicht] = useState(false);
  const [hilfeBox, setHilfeBox] = useState(false);
  const [gelesenBis, setGelesenBis] = useState(() => readStorage(gelesenKey(token)));
  const [speicherFehler, setSpeicherFehler] = useState(false);
  const dataRef = useRef(null);
  dataRef.current = data;
  const base = `/api/pinnwand/${encodeURIComponent(token)}`;

  const load = useCallback(async () => {
    try {
      const response = await axios.get(base);
      setData(response.data);
      setError('');
    } catch (err) {
      if (err?.response?.status === 404) {
        setError('ungueltig');
      } else {
        setError((prev) => prev || 'netz');
      }
    }
  }, [base]);

  useEffect(() => {
    document.title = 'Euer Auftritt – PICARD';
    load();
  }, [load]);

  // Beim ersten Laden entscheiden, wo es losgeht: neue Gruppen werden geführt,
  // wer schon fertig ist, landet auf der Übersicht.
  useEffect(() => {
    if (data && view === null) {
      setView(data.programmpunkt?.angaben?.abgeschlossen ? 'stand' : 'begruessung');
    }
  }, [data, view]);

  // Regelmäßig nachladen, damit Antworten der Technik ohne Neuladen erscheinen.
  useEffect(() => {
    const interval = setInterval(() => {
      if (document.visibilityState === 'visible') load();
    }, REFRESH_INTERVAL_MS);
    return () => clearInterval(interval);
  }, [load]);

  useEffect(() => { window.scrollTo(0, 0); }, [view, schritt]);

  const setNotes = (notes) => setData((prev) => prev ? { ...prev, programmpunkt: { ...prev.programmpunkt, pinboardNotes: notes } } : prev);

  const speichern = useCallback(async (patch) => {
    try {
      const response = await axios.put(`${base}/angaben`, patch);
      setData(response.data);
      setSpeicherFehler(false);
    } catch (_) {
      setSpeicherFehler(true);
    }
  }, [base]);

  const speichereNotes = async (notes) => {
    const known = dataRef.current?.programmpunkt?.pinboardNotes || [];
    const response = await axios.put(`${base}/notes`, {
      pinboardNotes: notes,
      pinboardSeenIds: known.map(n => n.id)
    });
    setNotes(response.data.pinboardNotes);
    return response.data.pinboardNotes;
  };

  const hochladen = async (rolle, file, onProgress) => {
    const formData = new FormData();
    formData.append('audio', file);
    const upload = await axios.post(`${base}/audio`, formData, {
      headers: { 'Content-Type': 'multipart/form-data' },
      onUploadProgress: (event) => { if (event.total) onProgress(Math.round((event.loaded / event.total) * 100)); }
    });
    const notes = (dataRef.current?.programmpunkt?.pinboardNotes || []).filter(n => !(n.type === 'audio' && n.rolle === rolle));
    const now = new Date().toISOString();
    await speichereNotes([...notes, {
      id: randomId(),
      type: 'audio',
      rolle,
      title: MUSIK_NOTIZ_TITEL[rolle],
      ...naechstePosition(notes),
      width: 280,
      height: 220,
      color: '#fbbf24',
      zIndex: 1,
      audioStoragePath: upload.data.audioStoragePath,
      audioUrl: upload.data.audioUrl,
      audioName: upload.data.audioName,
      audioMimeType: upload.data.audioMimeType,
      createdAt: now,
      updatedAt: now
    }]);
  };

  const musikEntfernen = async (note) => {
    if (!window.confirm(`„${note.audioName || 'Diese Datei'}“ entfernen und eine andere hochladen?`)) return;
    const notes = (dataRef.current?.programmpunkt?.pinboardNotes || []).filter(n => n.id !== note.id);
    try { await speichereNotes(notes); } catch (_) { setSpeicherFehler(true); }
  };

  const nachrichtSenden = async (text) => {
    const notes = dataRef.current?.programmpunkt?.pinboardNotes || [];
    const now = new Date().toISOString();
    await speichereNotes([...notes, {
      id: randomId(),
      type: 'text',
      title: 'Nachricht',
      text,
      ...naechstePosition(notes),
      width: 240,
      height: 160,
      color: '#caffbf',
      zIndex: 1,
      createdAt: now,
      updatedAt: now
    }]);
  };

  const oeffneNachrichten = () => {
    const jetzt = new Date().toISOString();
    writeStorage(gelesenKey(token), jetzt);
    setGelesenBis(jetzt);
    setView('nachrichten');
  };

  const oeffnePinnwand = () => {
    if (!readStorage(helpSeenKey(token))) setHelpOpen(true);
    setView('pinnwand');
  };

  const closeHelp = () => {
    setHelpOpen(false);
    writeStorage(helpSeenKey(token), '1');
  };

  const api = useMemo(() => ({
    save: (_sitzungId, _punktId, notes, seenIds) => axios.put(`${base}/notes`, {
      pinboardNotes: notes,
      pinboardSeenIds: seenIds
    }).then((res) => res.data.pinboardNotes),
    uploadAudio: (_sitzungId, _punktId, formData, onUploadProgress) => axios.post(
      `${base}/audio`,
      formData,
      { headers: { 'Content-Type': 'multipart/form-data' }, onUploadProgress }
    ).then((res) => res.data),
    // Audio-Dateien gelöschter Zettel entfernt der Server beim Speichern selbst.
    deleteAudio: null
  }), [base]);

  if (error === 'ungueltig' || !token) {
    return (
      <Centered>
        <div style={{ fontSize: '3rem' }}>🔒</div>
        <strong>Dieser Link funktioniert nicht (mehr).</strong>
        <div style={{ maxWidth: 420, color: '#ccc' }}>
          Vielleicht wurde er beim Kopieren abgeschnitten oder durch einen neuen Link ersetzt.
          Bitte frag bei der Person nach, die dir den Link geschickt hat.
        </div>
        <RechtlicheLinks style={{ color: '#aaa' }} />
      </Centered>
    );
  }

  if (!data || !view) {
    return (
      <Centered>
        {error === 'netz'
          ? 'Die Seite kann gerade nicht geladen werden. Bitte prüft eure Internetverbindung und ladet die Seite neu.'
          : 'Wird geladen …'}
      </Centered>
    );
  }

  const { programmpunkt, sitzungName } = data;
  const notes = programmpunkt.pinboardNotes || [];
  const netzHinweis = (error === 'netz' || speicherFehler) && (
    <div role="alert" style={{ background: '#7f1d1d', color: '#fff', padding: '10px 14px', fontWeight: 'bold', borderRadius: 10, marginBottom: 16 }}>
      Keine Verbindung zum Server. Bitte Internet prüfen – sonst werden eure Eingaben nicht gespeichert.
    </div>
  );

  if (view === 'pinnwand') {
    return (
      <Page>
        <Header>
          <HeaderLogo src="/bildmarke.png" alt="" />
          <HeaderText>
            <HeaderTitle>Pinnwand: {programmpunkt.name}</HeaderTitle>
            <HeaderSubtitle>{sitzungName} · So sieht die Technik euren Auftritt</HeaderSubtitle>
          </HeaderText>
          <HelpButton onClick={() => setHelpOpen(true)}>❓ Anleitung</HelpButton>
        </Header>
        <div style={{ padding: '8px 8px 0' }}>
          <Btn $small onClick={() => setView('stand')}>← Zurück zur Übersicht</Btn>
        </div>
        <BoardArea>
          <Pinboard
            variant="gast"
            sitzungId="link"
            programmpunkt={programmpunkt}
            api={api}
            onSaved={setNotes}
          />
        </BoardArea>
        <RechtlicheLinks style={{ color: '#aaa', fontSize: '0.75rem', paddingBottom: '4px' }} linkStyle={{ minHeight: '24px' }} />
        {error === 'netz' && (
          <div style={{ background: '#7f1d1d', color: '#fff', padding: '8px 14px', fontWeight: 'bold' }}>
            Keine Verbindung zum Server. Bitte Internet prüfen – neue Eingaben werden sonst nicht gespeichert.
          </div>
        )}
        {helpOpen && <GastPinnwandHilfe programmpunktName={programmpunkt.name} onClose={closeHelp} />}
      </Page>
    );
  }

  const zurUebersicht = () => { setVonUebersicht(false); setHilfeBox(false); setView('stand'); };
  const geheZuSchritt = (n, ausUebersicht) => { setVonUebersicht(!!ausUebersicht); setHilfeBox(false); setSchritt(n); setView('schritt'); };
  const abschliessen = async () => {
    await speichern({ abgeschlossen: true });
    setVonUebersicht(false);
    setView('fertig');
  };

  let inhalt = null;
  let footer = null;
  if (view === 'begruessung') {
    inhalt = <Begruessung />;
    footer = <Btn $kind="primary" style={{ flex: 1 }} onClick={() => geheZuSchritt(1)}>Los geht’s</Btn>;
  } else if (view === 'schritt') {
    const key = SCHRITTE[schritt - 1].key;
    if (key === 'personen') inhalt = <SchrittPersonen key={key} programmpunkt={programmpunkt} speichern={speichern} />;
    if (key === 'namen') inhalt = <SchrittNamen key={key} programmpunkt={programmpunkt} speichern={speichern} />;
    if (key === 'einzug' || key === 'musik' || key === 'auszug') {
      inhalt = <SchrittMusik key={key} rolle={key} programmpunkt={programmpunkt} speichern={speichern} hochladen={hochladen} entfernen={musikEntfernen} />;
    }
    if (key === 'technik') inhalt = <SchrittTechnik key={key} programmpunkt={programmpunkt} speichern={speichern} />;
    footer = vonUebersicht ? (
      <Btn $kind="primary" style={{ flex: 1 }} onClick={zurUebersicht}>Speichern und zurück</Btn>
    ) : (
      <>
        <Btn style={{ flex: 1 }} onClick={() => (schritt === 1 ? setView('begruessung') : geheZuSchritt(schritt - 1))}>Zurück</Btn>
        {schritt < SCHRITTE.length
          ? <Btn $kind="primary" style={{ flex: 2 }} onClick={() => geheZuSchritt(schritt + 1)}>Weiter</Btn>
          : <Btn $kind="primary" style={{ flex: 2 }} onClick={abschliessen}>Fertig</Btn>}
      </>
    );
  } else if (view === 'fertig') {
    inhalt = <Fertig />;
    footer = <Btn $kind="primary" style={{ flex: 1 }} onClick={zurUebersicht}>Zur Übersicht</Btn>;
  } else if (view === 'nachrichten') {
    inhalt = <Nachrichten programmpunkt={programmpunkt} senden={nachrichtSenden} />;
    footer = <Btn $kind="primary" style={{ flex: 1 }} onClick={zurUebersicht}>Zurück zur Übersicht</Btn>;
  } else {
    inhalt = (
      <Uebersicht
        programmpunkt={programmpunkt}
        ungelesen={ungeleseneVonTechnik(notes, gelesenBis)}
        nachrichtenAnzahl={getNachrichten(notes).length}
        oeffneSchritt={(n) => geheZuSchritt(n, true)}
        oeffneNachrichten={oeffneNachrichten}
        oeffnePinnwand={oeffnePinnwand}
      />
    );
  }

  return (
    <Rahmen
      sitzungName={sitzungName}
      programmpunkt={programmpunkt}
      schritt={view === 'schritt' && !vonUebersicht ? schritt : null}
      onHilfe={() => setHilfeBox(v => !v)}
      footer={footer}
    >
      {netzHinweis}
      {hilfeBox && <div style={{ marginBottom: 18 }}><HilfeBox onClose={() => setHilfeBox(false)} /></div>}
      {inhalt}
      <RechtlicheLinks style={{ color: '#8a8a8a', fontSize: '0.8rem', marginTop: 28 }} linkStyle={{ minHeight: '24px' }} />
    </Rahmen>
  );
}
