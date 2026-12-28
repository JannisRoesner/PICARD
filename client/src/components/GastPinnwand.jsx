import React, { useCallback, useEffect, useMemo, useState } from 'react';
import styled from 'styled-components';
import axios from 'axios';
import Pinboard from './Pinboard';
import GastPinnwandHilfe from './GastPinnwandHilfe';
import RechtlicheLinks from './RechtlicheLinks';

// Seite für Mitwirkende, die über einen Link ohne Login kommen.
// Zeigt nur die Pinnwand des einen Programmpunkts, zu dem der Link gehört.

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

export default function GastPinnwand() {
  const token = useMemo(getTokenFromPath, []);
  const [data, setData] = useState(null);
  const [error, setError] = useState('');
  const [helpOpen, setHelpOpen] = useState(false);

  const load = useCallback(async () => {
    try {
      const response = await axios.get(`/api/pinnwand/${encodeURIComponent(token)}`);
      setData(response.data);
      setError('');
    } catch (err) {
      if (err?.response?.status === 404) {
        setError('ungueltig');
      } else {
        setError((prev) => prev || 'netz');
      }
    }
  }, [token]);

  useEffect(() => {
    document.title = 'Pinnwand – PICARD';
    load();
    let seen = false;
    try { seen = localStorage.getItem(helpSeenKey(token)) === '1'; } catch (_) {}
    if (!seen) setHelpOpen(true);
  }, [load, token]);

  // Regelmäßig nachladen, damit Antworten der Technik ohne Neuladen erscheinen.
  useEffect(() => {
    const interval = setInterval(() => {
      if (document.visibilityState === 'visible') load();
    }, REFRESH_INTERVAL_MS);
    return () => clearInterval(interval);
  }, [load]);

  const closeHelp = () => {
    setHelpOpen(false);
    try { localStorage.setItem(helpSeenKey(token), '1'); } catch (_) {}
  };

  const api = useMemo(() => ({
    save: (_sitzungId, _punktId, notes, seenIds) => axios.put(`/api/pinnwand/${encodeURIComponent(token)}/notes`, {
      pinboardNotes: notes,
      pinboardSeenIds: seenIds
    }).then((res) => res.data.pinboardNotes),
    uploadAudio: (_sitzungId, _punktId, formData, onUploadProgress) => axios.post(
      `/api/pinnwand/${encodeURIComponent(token)}/audio`,
      formData,
      { headers: { 'Content-Type': 'multipart/form-data' }, onUploadProgress }
    ).then((res) => res.data),
    // Audio-Dateien gelöschter Zettel entfernt der Server beim Speichern selbst.
    deleteAudio: null
  }), [token]);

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

  if (!data) {
    return (
      <Centered>
        {error === 'netz'
          ? 'Die Pinnwand kann gerade nicht geladen werden. Bitte prüfe deine Internetverbindung und lade die Seite neu.'
          : 'Pinnwand wird geladen …'}
      </Centered>
    );
  }

  const { programmpunkt, sitzungName } = data;

  return (
    <Page>
      <Header>
        <HeaderLogo src="/bildmarke.png" alt="" />
        <HeaderText>
          <HeaderTitle>Pinnwand: {programmpunkt.name}</HeaderTitle>
          <HeaderSubtitle>{sitzungName} · Musik und Wünsche an die Technik</HeaderSubtitle>
        </HeaderText>
        <HelpButton onClick={() => setHelpOpen(true)}>❓ Anleitung</HelpButton>
      </Header>
      <BoardArea>
        <Pinboard
          variant="gast"
          sitzungId="link"
          programmpunkt={programmpunkt}
          api={api}
          onSaved={(notes) => setData((prev) => prev ? {
            ...prev,
            programmpunkt: { ...prev.programmpunkt, pinboardNotes: notes }
          } : prev)}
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
