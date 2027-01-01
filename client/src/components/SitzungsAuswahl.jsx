import React, { useState, useEffect, useContext, useRef } from 'react';
import { Link, useNavigate } from 'react-router';
import styled from 'styled-components';
import axios from 'axios';
import { SitzungContext } from '../context/SitzungContext';
import { useLiveSync } from '../hooks/useLiveSync';
import PasswordChangeDialog from './PasswordChangeDialog';
import HelferPinDialog from './HelferPinDialog';
import RechtlichesDialog from './RechtlichesDialog';
import SchriftgroesseDialog from './SchriftgroesseDialog';
import { Button, Dialog, DialogButtons, Menu, Page, PageTitle, Toast, color, formatGesamtdauer } from './ui';

const TitleRow = styled.div`
  display: flex;
  align-items: center;
  justify-content: space-between;
  flex-wrap: wrap;
  gap: 12px;
  margin-bottom: 20px;
`;

const TitleActions = styled.div`
  display: flex;
  gap: 10px;

  @media (max-width: 600px) {
    width: 100%;

    > * { flex: 1; }
  }
`;

const ActiveCard = styled.section`
  padding: 22px;
  border: 2px solid ${color('primary')};
  border-radius: 14px;
  background: ${color('surface')};

  @media (max-width: 600px) {
    padding: 16px;
  }
`;

const CardTop = styled.div`
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 12px;
`;

const Badge = styled.div`
  display: inline-flex;
  align-items: center;
  gap: 8px;
  margin-bottom: 6px;
  color: #34d399;
  font-size: 0.9rem;
  font-weight: bold;

  &::before {
    content: '';
    width: 9px;
    height: 9px;
    border-radius: 50%;
    background: currentColor;
  }
`;

const ActiveName = styled.h2`
  margin: 0 0 4px;
  font-size: 1.6rem;
  line-height: 1.25;
  overflow-wrap: anywhere;
`;

const Meta = styled.div`
  color: #aaa;
  font-size: 0.92rem;
  line-height: 1.4;
`;

const ActiveActions = styled.div`
  display: flex;
  flex-wrap: wrap;
  gap: 10px;
  margin-top: 18px;

  @media (max-width: 600px) {
    display: grid;
    grid-template-columns: 1fr 1fr;

    > :first-child { grid-column: 1 / -1; }
    > * { padding: 10px 8px; }
  }
`;

const Hint = styled.p`
  margin: 0;
  color: ${color('textSecondary')};
  line-height: 1.5;
`;

const SectionTitle = styled.h2`
  margin: 34px 0 10px;
  font-size: 1.15rem;
`;

const List = styled.ul`
  margin: 0;
  padding: 0;
  list-style: none;
  border: 1px solid ${color('border')};
  border-radius: 12px;
  background: ${color('surface')};

  > li + li {
    border-top: 1px solid ${color('border')};
  }
`;

const Row = styled.li`
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 12px 16px;

  @media (max-width: 600px) {
    padding: 12px;
  }
`;

const RowText = styled.div`
  flex: 1;
  min-width: 0;
  overflow-wrap: anywhere;
`;

const RowName = styled.div`
  font-size: 1.05rem;
  font-weight: bold;
  line-height: 1.3;
`;

const SettingButton = styled.button`
  display: flex;
  align-items: center;
  gap: 14px;
  width: 100%;
  min-height: 60px;
  padding: 12px 16px;
  background: transparent;
  color: ${color('text')};
  font: inherit;
  text-align: left;

  &:hover {
    background: rgba(255, 255, 255, 0.05);
    transform: none;
  }

  &:focus-visible {
    outline: 3px solid #fff;
    outline-offset: -3px;
  }
`;

const Status = styled.span`
  flex-shrink: 0;
  color: ${(props) => (props.$warn ? '#fbbf24' : '#34d399')};
  font-size: 0.9rem;
  font-weight: bold;
`;

const Chevron = styled.span`
  flex-shrink: 0;
  color: #888;
  font-size: 1.4rem;
  line-height: 1;
`;

const NameInput = styled.input`
  width: 100%;
  box-sizing: border-box;
  margin-top: 6px;
  padding: 12px;
  font: inherit;
  font-size: 1rem;
`;

const formatDate = (value) => {
  const date = new Date(value);
  return !value || Number.isNaN(date.getTime())
    ? ''
    : date.toLocaleDateString('de-DE', { day: '2-digit', month: '2-digit', year: 'numeric' });
};

const describe = (sitzung) => {
  const punkte = sitzung.programmpunkte || [];
  return [
    `${punkte.length} ${punkte.length === 1 ? 'Programmpunkt' : 'Programmpunkte'}`,
    punkte.length > 0 && formatGesamtdauer(punkte),
    formatDate(sitzung.erstellt) && `erstellt ${formatDate(sitzung.erstellt)}`
  ].filter(Boolean).map((teil, index, teile) => (
    <React.Fragment key={teil}><span style={{ whiteSpace: 'nowrap' }}>{teil}{index < teile.length - 1 && ' ·'}</span>{' '}</React.Fragment>
  ));
};

const downloadZip = async (url, fallbackName) => {
  const response = await axios.get(url, { responseType: 'blob' });
  const header = response.headers['content-disposition'] || '';
  const utf8Name = header.match(/filename\*=UTF-8''([^;]+)/i);
  const plainName = header.match(/filename="?([^";]+)"?/i);
  const objectUrl = URL.createObjectURL(new Blob([response.data], { type: 'application/zip' }));
  const link = document.createElement('a');
  link.href = objectUrl;
  link.download = (utf8Name && decodeURIComponent(utf8Name[1])) || plainName?.[1] || fallbackName;
  document.body.appendChild(link);
  link.click();
  link.remove();
  // iOS liest die Datei erst nach dem Klick ein, daher nicht sofort freigeben.
  setTimeout(() => URL.revokeObjectURL(objectUrl), 60000);
};

const normalizeImportedNote = (note) => ({
  ...note,
  type: note?.type === 'audio' ? 'audio' : 'text',
  title: typeof note?.title === 'string' ? note.title : (note?.type === 'audio' ? (note?.audioName || 'Audio') : 'Notiz'),
  text: typeof note?.text === 'string' ? note.text : '',
  audioSrc: typeof note?.audioSrc === 'string' ? note.audioSrc : undefined,
  audioName: typeof note?.audioName === 'string' ? note.audioName : undefined,
  audioMimeType: typeof note?.audioMimeType === 'string' ? note.audioMimeType : undefined,
  waveformBars: Array.isArray(note?.waveformBars) ? note.waveformBars : undefined
});

const uploadSitzung = async (file) => {
  if (file.name.toLowerCase().endsWith('.zip')) {
    const formData = new FormData();
    formData.append('archive', file);
    const { data } = await axios.post('/api/sitzung/import-zip', formData);
    return data.sitzung;
  }

  let daten;
  try {
    daten = JSON.parse(await file.text());
  } catch {
    throw new Error('Die Datei ist keine gültige Sitzungsdatei.');
  }
  if (!daten?.name || !Array.isArray(daten.programmpunkte)) {
    throw new Error('Die Datei ist keine gültige Sitzungsdatei.');
  }
  const { data } = await axios.post('/api/sitzung', {
    name: `${daten.name} (Importiert)`,
    programmpunkte: daten.programmpunkte.map((punkt) => ({
      ...punkt,
      pinboardNotes: Array.isArray(punkt.pinboardNotes) ? punkt.pinboardNotes.map(normalizeImportedNote) : []
    }))
  });
  return data;
};

function SitzungsAuswahl() {
  const { aktiveSitzung, setAktiveSitzung, sitzungen, setSitzungen } = useContext(SitzungContext);
  const navigate = useNavigate();
  // Offener Dialog: { type, sitzung? }. Typen: neu, umbenennen, aktivieren, loeschen, passwort, pin, rechtliches
  const [dialog, setDialog] = useState(null);
  const [name, setName] = useState('');
  const [busy, setBusy] = useState(false);
  const [dialogError, setDialogError] = useState('');
  const [toast, setToast] = useState(null);
  const [loaded, setLoaded] = useState(false);
  const [pinGesetzt, setPinGesetzt] = useState(null);
  const fileInputRef = useRef(null);

  const loadSitzungen = async () => {
    try {
      const { data } = await axios.get('/api/sitzungen');
      setSitzungen(Array.isArray(data) ? data.filter((s) => s?.id) : []);
    } catch (error) {
      console.error('Fehler beim Laden der Sitzungen:', error);
      setToast({ text: 'Die Sitzungen konnten nicht geladen werden. Bitte die Verbindung prüfen.', error: true });
    } finally {
      setLoaded(true);
    }
  };

  const loadPinStatus = () => axios.get('/api/auth/helfer-pin')
    .then(({ data }) => setPinGesetzt(!!data.pin))
    .catch(() => setPinGesetzt(null));

  // Ersetzt den früheren Knopf „Aktualisieren“: neu laden beim Öffnen, nach einem
  // Verbindungsabbruch und wenn der Tab wieder sichtbar wird.
  useEffect(() => {
    loadSitzungen();
    loadPinStatus();
    const onVisible = () => { if (document.visibilityState === 'visible') loadSitzungen(); };
    document.addEventListener('visibilitychange', onVisible);
    return () => document.removeEventListener('visibilitychange', onVisible);
  }, []);
  useLiveSync(loadSitzungen);

  const openDialog = (type, sitzung = null) => {
    setDialogError('');
    setName(type === 'umbenennen' ? sitzung.name || '' : '');
    setDialog({ type, sitzung });
  };
  const closeDialog = () => setDialog(null);

  // Führt die Aktion des offenen Dialogs aus. Bei einem Fehler bleibt er offen.
  const run = async (action, successText) => {
    setBusy(true);
    setDialogError('');
    try {
      await action();
      setDialog(null);
      setToast({ text: successText });
    } catch (error) {
      console.error('Aktion fehlgeschlagen:', error);
      setDialogError(error.response?.data?.error || 'Das hat nicht geklappt. Bitte die Verbindung prüfen und erneut versuchen.');
    } finally {
      setBusy(false);
    }
  };

  const createSitzung = (e) => {
    e.preventDefault();
    const neu = name.trim();
    if (!neu) return;
    run(async () => {
      const { data } = await axios.post('/api/sitzung', { name: neu });
      setSitzungen((prev) => [data, ...prev.filter((s) => s.id !== data.id)]);
    }, `„${neu}“ wurde erstellt.`);
  };

  const renameSitzung = (e) => {
    e.preventDefault();
    const neu = name.trim();
    if (!neu) return;
    const { id } = dialog.sitzung;
    run(async () => {
      await axios.patch(`/api/sitzung/${id}`, { name: neu });
      setSitzungen((prev) => prev.map((s) => (s.id === id ? { ...s, name: neu } : s)));
    }, 'Name geändert.');
  };

  const activateSitzung = () => {
    const { id, name: sitzungName } = dialog.sitzung;
    run(async () => {
      await axios.post(`/api/sitzung/${id}/aktiv`);
      setAktiveSitzung(id);
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }, `„${sitzungName}“ ist jetzt aktiv.`);
  };

  const deleteSitzung = () => {
    const { id, name: sitzungName } = dialog.sitzung;
    run(async () => {
      await axios.delete(`/api/sitzung/${id}`);
      setSitzungen((prev) => prev.filter((s) => s.id !== id));
      if (aktiveSitzung === id) setAktiveSitzung(null);
    }, `„${sitzungName}“ wurde gelöscht.`);
  };

  const download = async (path, sitzung, fallbackName) => {
    setToast({ text: 'ZIP wird erstellt …', busy: true });
    try {
      await downloadZip(`/api/sitzung/${sitzung.id}/${path}`, fallbackName);
      setToast({ text: 'ZIP wurde heruntergeladen.' });
    } catch (error) {
      console.error('Fehler beim Export:', error);
      setToast({
        text: error?.response?.status === 401 ? 'Bitte erneut anmelden, um die ZIP herunterzuladen.' : 'Die ZIP konnte nicht erstellt werden.',
        error: true
      });
    }
  };

  const importSitzung = async (e) => {
    const file = e.target.files[0];
    e.target.value = '';
    if (!file) return;
    setToast({ text: `„${file.name}“ wird importiert …`, busy: true });
    try {
      const neu = await uploadSitzung(file);
      await loadSitzungen();
      setToast({ text: `„${neu?.name || file.name}“ wurde importiert. Aktiv ist die Sitzung erst nach „Aktivieren“.` });
    } catch (error) {
      console.error('Fehler beim Importieren:', error);
      const text = error?.response?.status === 413
        ? 'Die Datei ist zu groß.'
        : error?.response?.data?.error || error.message;
      setToast({ text: `Import fehlgeschlagen: ${text}`, error: true });
    }
  };

  const menuItems = (sitzung, aktiv) => {
    const heute = new Date().toISOString().split('T')[0];
    return [
      { label: 'Umbenennen', onClick: () => openDialog('umbenennen', sitzung) },
      !aktiv && { label: 'Drucken', onClick: () => navigate(`/drucken?sitzung=${sitzung.id}`) },
      {
        label: 'Sicherung herunterladen',
        hint: 'ZIP mit allem, zum späteren Importieren',
        disabled: toast?.busy,
        onClick: () => download('export', sitzung, `sitzung_export_${heute}.zip`)
      },
      {
        label: 'Notfall-ZIP herunterladen',
        hint: 'Musik und Notizen je Programmpunkt, auch ohne PICARD nutzbar',
        disabled: toast?.busy,
        onClick: () => download('notfall-export', sitzung, `Notfall_${heute}.zip`)
      },
      { label: 'Löschen …', danger: true, onClick: () => openDialog('loeschen', sitzung) }
    ].filter(Boolean);
  };

  const alle = Array.isArray(sitzungen) ? sitzungen.filter((s) => s?.id) : [];
  const aktive = alle.find((s) => s.id === aktiveSitzung);
  const weitere = alle
    .filter((s) => s !== aktive)
    .sort((a, b) => String(b.erstellt || '').localeCompare(String(a.erstellt || '')));

  const cancelButton = (
    <Button type="button" onClick={closeDialog} disabled={busy}>Abbrechen</Button>
  );
  const errorText = dialogError && <p role="alert" style={{ color: '#ff8080', marginTop: 12 }}>{dialogError}</p>;

  return (
    <Page>
      <TitleRow>
        <PageTitle>Sitzungen</PageTitle>
        <TitleActions>
          <Button type="button" onClick={() => fileInputRef.current?.click()} disabled={toast?.busy}>Importieren</Button>
          <Button type="button" $variant={alle.length === 0 ? 'primary' : 'secondary'} onClick={() => openDialog('neu')}>+ Neue Sitzung</Button>
        </TitleActions>
      </TitleRow>
      <input ref={fileInputRef} type="file" accept=".zip,.json" onChange={importSitzung} style={{ display: 'none' }} />

      {aktive ? (
        <ActiveCard>
          <CardTop>
            <div style={{ minWidth: 0 }}>
              <Badge>Aktive Sitzung</Badge>
              <ActiveName>{aktive.name || 'Unbenannte Sitzung'}</ActiveName>
              <Meta>{describe(aktive)}</Meta>
            </div>
            <Menu label={`Weitere Aktionen für ${aktive.name}`} items={menuItems(aktive, true)} />
          </CardTop>
          <ActiveActions>
            <Button as={Link} to="/programm-bearbeiten" $variant="primary">Programm bearbeiten</Button>
            <Button as={Link} to="/moderation">Moderation</Button>
            <Button as={Link} to="/drucken">Drucken</Button>
          </ActiveActions>
        </ActiveCard>
      ) : loaded && (
        <ActiveCard style={{ borderColor: '#4a4a4a' }}>
          <ActiveName>{alle.length ? 'Keine Sitzung ist aktiv' : 'Noch keine Sitzung angelegt'}</ActiveName>
          <Hint>
            {alle.length
              ? 'Moderation, Technik und alle anderen Ansichten zeigen immer die aktive Sitzung. Unten eine Sitzung aktivieren, um loszulegen.'
              : 'Eine neue Sitzung anlegen oder eine Sicherung importieren.'}
          </Hint>
        </ActiveCard>
      )}

      {weitere.length > 0 && (
        <>
          <SectionTitle>{aktive ? 'Weitere Sitzungen' : 'Vorhandene Sitzungen'}</SectionTitle>
          <List>
            {weitere.map((sitzung) => (
              <Row key={sitzung.id}>
                <RowText>
                  <RowName>{sitzung.name || 'Unbenannte Sitzung'}</RowName>
                  <Meta>{describe(sitzung)}</Meta>
                </RowText>
                <Button type="button" aria-label={`${sitzung.name} aktivieren`} onClick={() => openDialog('aktivieren', sitzung)}>
                  Aktivieren
                </Button>
                <Menu label={`Weitere Aktionen für ${sitzung.name}`} items={menuItems(sitzung, false)} />
              </Row>
            ))}
          </List>
        </>
      )}

      <SectionTitle>Einstellungen</SectionTitle>
      <List>
        <li>
          <SettingButton type="button" onClick={() => openDialog('schrift')}>
            <RowText>
              <RowName>Schriftgröße Moderation</RowName>
              <Meta>Für Moderationstexte, Namensliste, Trainer und Betreuer auf diesem Gerät</Meta>
            </RowText>
            <Chevron aria-hidden="true">›</Chevron>
          </SettingButton>
        </li>
        <li>
          <SettingButton type="button" onClick={() => openDialog('pin')}>
            <RowText>
              <RowName>Helfer-PIN</RowName>
              <Meta>Für Zettel-Chat, Elferrat, Kulissen, Sitzungsablauf und SPOCK2</Meta>
            </RowText>
            {pinGesetzt !== null && <Status $warn={!pinGesetzt}>{pinGesetzt ? 'Gesetzt' : 'Nicht gesetzt'}</Status>}
            <Chevron aria-hidden="true">›</Chevron>
          </SettingButton>
        </li>
        <li>
          <SettingButton type="button" onClick={() => openDialog('passwort')}>
            <RowText>
              <RowName>Passwort ändern</RowName>
              <Meta>Für Verwaltung, Moderation, Technik und Drucken</Meta>
            </RowText>
            <Chevron aria-hidden="true">›</Chevron>
          </SettingButton>
        </li>
        <li>
          <SettingButton type="button" onClick={() => openDialog('rechtliches')}>
            <RowText>
              <RowName>Rechtliches</RowName>
              <Meta>Impressum-Link und Angaben für die Datenschutzseite</Meta>
            </RowText>
            <Chevron aria-hidden="true">›</Chevron>
          </SettingButton>
        </li>
      </List>

      {(dialog?.type === 'neu' || dialog?.type === 'umbenennen') && (
        <Dialog title={dialog.type === 'neu' ? 'Neue Sitzung' : 'Sitzung umbenennen'} onClose={closeDialog}>
          <form onSubmit={dialog.type === 'neu' ? createSitzung : renameSitzung}>
            <label>
              Name der Sitzung
              <NameInput
                data-autofocus
                type="text"
                placeholder="z.B. Prunksitzung 2027"
                value={name}
                onChange={(e) => setName(e.target.value)}
              />
            </label>
            {errorText}
            <DialogButtons>
              {cancelButton}
              <Button type="submit" $variant="primary" disabled={busy || !name.trim()}>
                {dialog.type === 'neu' ? 'Erstellen' : 'Speichern'}
              </Button>
            </DialogButtons>
          </form>
        </Dialog>
      )}

      {dialog?.type === 'aktivieren' && (
        <Dialog title={`„${dialog.sitzung.name}“ aktivieren?`} onClose={closeDialog}>
          <p>
            Moderation, Technik, Kulissen und alle anderen Ansichten wechseln auf allen Geräten sofort zu dieser Sitzung.
            {aktive && ` Bisher aktiv: „${aktive.name}“.`}
          </p>
          {errorText}
          <DialogButtons>
            {cancelButton}
            <Button type="button" $variant="primary" data-autofocus onClick={activateSitzung} disabled={busy}>Aktivieren</Button>
          </DialogButtons>
        </Dialog>
      )}

      {dialog?.type === 'loeschen' && (
        <Dialog title={`„${dialog.sitzung.name}“ löschen?`} onClose={closeDialog}>
          <p>Alle Programmpunkte, Notizen und Musikdateien dieser Sitzung werden endgültig gelöscht.</p>
          {dialog.sitzung.id === aktiveSitzung && (
            <p style={{ color: '#ff8080' }}>Diese Sitzung ist gerade aktiv. Danach zeigen alle Ansichten kein Programm mehr.</p>
          )}
          {errorText}
          <DialogButtons>
            <Button type="button" data-autofocus onClick={closeDialog} disabled={busy}>Abbrechen</Button>
            <Button type="button" $variant="danger" onClick={deleteSitzung} disabled={busy}>Endgültig löschen</Button>
          </DialogButtons>
        </Dialog>
      )}

      {dialog?.type === 'schrift' && <SchriftgroesseDialog onClose={closeDialog} />}
      {dialog?.type === 'passwort' && <PasswordChangeDialog onClose={closeDialog} />}
      {dialog?.type === 'pin' && <HelferPinDialog onClose={() => { closeDialog(); loadPinStatus(); }} />}
      {dialog?.type === 'rechtliches' && <RechtlichesDialog onClose={closeDialog} />}

      <Toast toast={toast} onClose={() => setToast(null)} />
    </Page>
  );
}

export default SitzungsAuswahl;
