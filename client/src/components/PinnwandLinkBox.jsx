import React, { useEffect, useState } from 'react';
import styled from 'styled-components';
import axios from 'axios';
import QRCode from 'qrcode';

// Verwaltung des Links für Mitwirkende eines Programmpunkts.
// Über den Link sieht man ohne Login nur die Pinnwand dieses Programmpunkts.

const Box = styled.div`
  margin-top: 24px;
  padding: 16px;
  border: 1px solid #444;
  border-radius: 10px;
  background: #1a1a1a;
  color: #fff;
`;

const BoxTitle = styled.h3`
  margin: 0 0 6px;
  font-size: 1.05rem;
`;

const BoxText = styled.p`
  margin: 0 0 12px;
  color: #aaa;
  font-size: 0.9rem;
  line-height: 1.4;
`;

const LinkRow = styled.div`
  display: flex;
  gap: 8px;
  margin-bottom: 10px;
`;

const LinkInput = styled.input`
  flex: 1;
  min-width: 0;
  padding: 9px 10px;
  border-radius: 6px;
  border: 1px solid #555;
  background: #111;
  color: #fff;
  font-family: monospace;
  font-size: 0.85rem;
`;

const Actions = styled.div`
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
`;

const ActionButton = styled.button`
  padding: 9px 14px;
  border-radius: 6px;
  border: 1px solid ${props => props.danger ? '#7f1d1d' : props.primary ? '#fbbf24' : '#555'};
  background: ${props => props.danger ? '#3b0d0d' : props.primary ? '#fbbf24' : '#2d2d2d'};
  color: ${props => props.primary ? '#111' : '#fff'};
  font-weight: bold;
  cursor: pointer;

  &:disabled { opacity: 0.6; cursor: default; }
`;

const Feedback = styled.div`
  margin-top: 8px;
  font-size: 0.88rem;
  color: ${props => props.error ? '#f87171' : '#4ade80'};
`;

const QrWrap = styled.div`
  margin-top: 12px;
  width: 180px;
  padding: 8px;
  background: #fff;
  border-radius: 8px;

  svg { display: block; width: 100%; height: auto; }
`;

const buildLinkUrl = (token) => `${window.location.origin}/pinnwand/${token}`;

const copyText = async (text) => {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch (_) {
    // Fallback, z.B. wenn PICARD ohne HTTPS im Vereinsnetz läuft
    const area = document.createElement('textarea');
    area.value = text;
    area.style.position = 'fixed';
    area.style.opacity = '0';
    document.body.appendChild(area);
    area.select();
    const ok = document.execCommand('copy');
    document.body.removeChild(area);
    return ok;
  }
};

export default function PinnwandLinkBox({ sitzungId, programmpunkt }) {
  const [link, setLink] = useState(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState(null);
  const [qrSvg, setQrSvg] = useState('');
  const punktId = programmpunkt?.id;
  const baseUrl = `/api/sitzung/${sitzungId}/programmpunkt/${punktId}/pinnwand-link`;

  useEffect(() => {
    if (!sitzungId || !punktId) return undefined;
    let cancelled = false;
    setLoading(true);
    setFeedback(null);
    setQrSvg('');
    axios.get(baseUrl)
      .then(res => { if (!cancelled) setLink(res.data.link); })
      .catch(() => { if (!cancelled) setLink(null); })
      .finally(() => { if (!cancelled) setLoading(false); });
    return () => { cancelled = true; };
  }, [sitzungId, punktId]);

  if (!sitzungId || !punktId) return null;

  const url = link ? buildLinkUrl(link.token) : '';

  const showFeedback = (text, error = false) => {
    setFeedback({ text, error });
    setTimeout(() => setFeedback(null), 4000);
  };

  const createLink = async (replace = false) => {
    if (replace && !window.confirm('Neuen Link erzeugen? Der bisherige Link funktioniert danach nicht mehr.')) return;
    setBusy(true);
    try {
      const res = await axios.post(baseUrl);
      setLink(res.data.link);
      setQrSvg('');
      showFeedback(replace ? 'Neuer Link erstellt. Der alte Link ist jetzt ungültig.' : 'Link erstellt.');
    } catch (_) {
      showFeedback('Link konnte nicht erstellt werden.', true);
    } finally {
      setBusy(false);
    }
  };

  const deleteLink = async () => {
    if (!window.confirm('Link löschen? Wer den Link hat, kommt danach nicht mehr auf die Pinnwand. Zettel und Musik bleiben erhalten.')) return;
    setBusy(true);
    try {
      await axios.delete(baseUrl);
      setLink(null);
      setQrSvg('');
      showFeedback('Link gelöscht.');
    } catch (_) {
      showFeedback('Link konnte nicht gelöscht werden.', true);
    } finally {
      setBusy(false);
    }
  };

  const copyLink = async () => {
    const ok = await copyText(url);
    showFeedback(ok ? 'Link kopiert.' : 'Kopieren hat nicht geklappt. Bitte den Link markieren und kopieren.', !ok);
  };

  const copyMessage = async () => {
    const message = `Hallo! Über diesen Link kannst du der Technik eure Musik und eure Wünsche für „${programmpunkt.name}“ schicken. `
      + `Eine Anleitung erscheint beim Öffnen. Kein Passwort nötig.\n\n${url}`;
    const ok = await copyText(message);
    showFeedback(ok ? 'Nachricht mit Link kopiert. Jetzt z.B. in WhatsApp oder eine E-Mail einfügen.' : 'Kopieren hat nicht geklappt.', !ok);
  };

  const toggleQr = async () => {
    if (qrSvg) {
      setQrSvg('');
      return;
    }
    try {
      setQrSvg(await QRCode.toString(url, { type: 'svg', margin: 1 }));
    } catch (_) {
      showFeedback('QR-Code konnte nicht erstellt werden.', true);
    }
  };

  return (
    <Box>
      <BoxTitle>🔗 Link für Mitwirkende</BoxTitle>
      <BoxText>
        Wer diesen Link hat, sieht ohne Login die Pinnwand von „{programmpunkt.name}“ und kann dort
        alle Zettel bearbeiten und Musik hochladen. Auf andere Programmpunkte oder die restliche App hat er keinen Zugriff.
      </BoxText>

      {loading ? (
        <BoxText>Lade …</BoxText>
      ) : link ? (
        <>
          <LinkRow>
            <LinkInput readOnly value={url} onFocus={(e) => e.target.select()} aria-label="Link für Mitwirkende" />
          </LinkRow>
          <Actions>
            <ActionButton type="button" primary onClick={copyLink} disabled={busy}>Link kopieren</ActionButton>
            <ActionButton type="button" onClick={copyMessage} disabled={busy}>Nachricht mit Link kopieren</ActionButton>
            <ActionButton type="button" onClick={toggleQr} disabled={busy}>{qrSvg ? 'QR-Code ausblenden' : 'QR-Code'}</ActionButton>
            <ActionButton type="button" onClick={() => window.open(url, '_blank', 'noopener')} disabled={busy}>Öffnen</ActionButton>
            <ActionButton type="button" onClick={() => createLink(true)} disabled={busy}>Neuen Link erzeugen</ActionButton>
            <ActionButton type="button" danger onClick={deleteLink} disabled={busy}>Link löschen</ActionButton>
          </Actions>
          {qrSvg && <QrWrap dangerouslySetInnerHTML={{ __html: qrSvg }} />}
        </>
      ) : (
        <Actions>
          <ActionButton type="button" primary onClick={() => createLink(false)} disabled={busy}>Link erstellen</ActionButton>
        </Actions>
      )}

      {feedback && <Feedback error={feedback.error}>{feedback.text}</Feedback>}
    </Box>
  );
}
