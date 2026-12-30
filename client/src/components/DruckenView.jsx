import React, { useState, useEffect, useContext, useRef } from 'react';
import { createPortal } from 'react-dom';
import { Link, useSearchParams } from 'react-router';
import styled from 'styled-components';
import axios from 'axios';
import QRCode from 'qrcode';
import { SitzungContext } from '../context/SitzungContext';
import { useLiveSync } from '../hooks/useLiveSync';
import { BLAETTER, DruckBlatt } from './DruckBlatt';
import { Button, Page, PageTitle, color } from './ui';

const Layout = styled.div`
  display: grid;
  grid-template-columns: 320px minmax(0, 1fr);
  align-items: start;
  gap: 28px;
  margin-top: 20px;

  @media (max-width: 820px) {
    grid-template-columns: minmax(0, 1fr);
    gap: 18px;
    margin-top: 14px;
  }
`;

const Controls = styled.div`
  position: sticky;
  top: 84px;

  @media (max-width: 820px) {
    position: static;
  }
`;

const Label = styled.div`
  margin-bottom: 8px;
  color: ${color('textSecondary')};
  font-size: 0.95rem;
  font-weight: bold;
`;

const Select = styled.select`
  width: 100%;
  min-height: 44px;
  margin-bottom: 20px;
  font: inherit;
  font-size: 1rem;
  text-overflow: ellipsis;
`;

const Options = styled.div`
  display: grid;
  gap: 8px;

  @media (max-width: 820px) {
    grid-template-columns: 1fr 1fr;
  }
`;

const Option = styled.label`
  position: relative;
  display: block;
  padding: 12px 14px;
  border: 2px solid ${(props) => (props.$active ? props.theme.colors.primary : props.theme.colors.border)};
  border-radius: 10px;
  background: ${(props) => (props.$active ? '#2a230f' : props.theme.colors.surface)};
  cursor: pointer;

  &:hover {
    border-color: ${(props) => (props.$active ? props.theme.colors.primary : '#666')};
  }

  &:focus-within {
    outline: 3px solid #fff;
    outline-offset: 2px;
  }

  input {
    position: absolute;
    opacity: 0;
    pointer-events: none;
  }
`;

const OptionName = styled.div`
  display: flex;
  justify-content: space-between;
  align-items: baseline;
  gap: 8px;
  font-size: 1.05rem;
  font-weight: bold;

  small {
    color: #aaa;
    font-size: 0.8rem;
    font-weight: normal;
    white-space: nowrap;
  }
`;

const OptionText = styled.div`
  margin-top: 2px;
  color: #aaa;
  font-size: 0.88rem;
  line-height: 1.35;
`;

/* Am Handy bleibt der Druckknopf am unteren Rand erreichbar. */
const PrintBar = styled.div`
  margin-top: 18px;

  > button { width: 100%; }

  @media (max-width: 820px) {
    position: fixed;
    left: 0;
    right: 0;
    bottom: 0;
    z-index: 100;
    margin: 0;
    padding: 10px 14px calc(10px + env(safe-area-inset-bottom, 0px));
    border-top: 1px solid ${color('border')};
    background: #111;
  }
`;

const Hint = styled.p`
  margin: 10px 0 0;
  color: #aaa;
  font-size: 0.88rem;
  line-height: 1.45;
`;

const PreviewHead = styled.div`
  display: flex;
  align-items: center;
  justify-content: space-between;
  min-height: 44px;
  margin-bottom: 8px;
  color: ${color('textSecondary')};
  font-weight: bold;
`;

const PreviewFrame = styled.div`
  overflow-x: auto;
  border-radius: 6px;
  background: #fff;

  @media (max-width: 820px) {
    margin-bottom: 70px;
  }
`;

const Empty = styled.div`
  margin-top: 20px;
  padding: 24px;
  border: 1px solid ${color('border')};
  border-radius: 12px;
  background: ${color('surface')};
  line-height: 1.5;

  a, button { margin-top: 14px; }
`;

// Zeigt das Blatt in Originalbreite, verkleinert auf den verfügbaren Platz.
function Vorschau({ quer, children }) {
  const frameRef = useRef(null);
  const paperRef = useRef(null);
  const [mass, setMass] = useState({ scale: 1, height: 0, width: 0 });
  const [gross, setGross] = useState(false);

  useEffect(() => {
    const messen = () => {
      const paper = paperRef.current;
      const scale = Math.min(1, frameRef.current.clientWidth / paper.offsetWidth);
      setMass({ scale, height: paper.offsetHeight, width: paper.offsetWidth });
    };
    const observer = new ResizeObserver(messen);
    observer.observe(frameRef.current);
    observer.observe(paperRef.current);
    return () => observer.disconnect();
  }, []);

  const verkleinert = mass.scale < 0.6;
  const scale = gross && verkleinert ? 0.9 : mass.scale;

  return (
    <section aria-label="Vorschau">
      <PreviewHead>
        <span>Vorschau</span>
        {verkleinert && <Button type="button" onClick={() => setGross(!gross)}>{gross ? 'Einpassen' : 'Vergrößern'}</Button>}
      </PreviewHead>
      <PreviewFrame ref={frameRef}>
        <div style={{ height: mass.height * scale, width: mass.width * scale, overflow: 'hidden' }}>
          <div
            ref={paperRef}
            style={{
              width: quer ? '297mm' : '210mm',
              padding: '12mm',
              boxSizing: 'border-box',
              transform: `scale(${scale})`,
              transformOrigin: '0 0'
            }}
          >
            {children}
          </div>
        </div>
      </PreviewFrame>
    </section>
  );
}

// Text für die CSS-Eigenschaft content maskieren
const cssString = (text) => `"${text.replace(/[\u0000-\u001f]/g, ' ').replace(/["\\]/g, '\\$&')}"`;

function DruckenView() {
  const { aktiveSitzung, sitzungen } = useContext(SitzungContext);
  const [params, setParams] = useSearchParams();
  const [sitzung, setSitzung] = useState(null);
  const [stand, setStand] = useState('');
  const [error, setError] = useState('');
  const [qrSvg, setQrSvg] = useState('');

  const sitzungId = params.get('sitzung') || aktiveSitzung;
  const blatt = BLAETTER.find((b) => b.id === params.get('blatt')) || BLAETTER[0];
  const currentIdRef = useRef(sitzungId);
  currentIdRef.current = sitzungId;

  const setParam = (key, value) => setParams((prev) => {
    prev.set(key, value);
    return prev;
  }, { replace: true });

  const loadSitzung = async () => {
    if (!sitzungId) return;
    try {
      const { data } = await axios.get(`/api/sitzung/${sitzungId}?intern=1`);
      if (currentIdRef.current !== sitzungId) return;
      setSitzung(data);
      setStand(new Date().toLocaleString('de-DE', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' }));
      setError('');
    } catch (err) {
      console.error('Fehler beim Laden der Sitzung:', err);
      if (currentIdRef.current !== sitzungId) return;
      setError(err.response?.status === 404 ? 'Diese Sitzung gibt es nicht mehr.' : 'Die Sitzung konnte nicht geladen werden.');
    }
  };

  useEffect(() => {
    setError('');
    loadSitzung();
  }, [sitzungId]);
  useLiveSync(loadSitzung, 30000);

  useEffect(() => {
    QRCode.toString(`${window.location.origin}/programmansicht`, { type: 'svg', errorCorrectionLevel: 'M', margin: 0 })
      .then(setQrSvg)
      .catch((err) => console.error('Fehler beim Generieren des QR-Codes:', err));
  }, []);

  const geladen = sitzung?.id === sitzungId ? sitzung : null;
  const name = geladen?.name || '';
  // Jahreszahl nur ergänzen, wenn sie nicht schon im Namen steht
  const titel = /\b\d{4}\b/.test(name) ? name : `${name} ${new Date().getFullYear()}`;

  // Gedruckt wird die Seite selbst statt eines neuen Fensters. Pop-up-Blocker auf
  // Handys stören so nicht. Der Seitentitel wird zum Vorschlag für den PDF-Dateinamen.
  useEffect(() => {
    if (!geladen) return undefined;
    const alterTitel = document.title;
    document.title = `${titel} - ${blatt.name}`;
    document.body.classList.add('druckansicht');
    return () => {
      document.title = alterTitel;
      document.body.classList.remove('druckansicht');
    };
  }, [geladen, titel, blatt.name]);

  if (!sitzungId) {
    return (
      <Page>
        <PageTitle>Drucken</PageTitle>
        <Empty>
          <div>Keine Sitzung ist aktiv. In der Verwaltung eine Sitzung aktivieren oder dort über ⋯ drucken.</div>
          <Button as={Link} to="/" $variant="primary">Zur Verwaltung</Button>
        </Empty>
      </Page>
    );
  }

  const auswahl = (sitzungen || []).filter((s) => s?.id);
  const leer = geladen && (geladen.programmpunkte || []).length === 0;
  const quer = blatt.format === 'quer';
  const blattInhalt = geladen && (
    // Der QR-Code führt immer zur aktiven Sitzung, daher nur dort zeigen.
    <DruckBlatt blatt={blatt} sitzung={geladen} titel={titel} stand={stand} qrSvg={sitzungId === aktiveSitzung ? qrSvg : ''} />
  );

  return (
    <Page>
      <PageTitle>Drucken</PageTitle>
      <Layout>
        <Controls>
          {auswahl.length > 1 && (
            <label>
              <Label as="span">Sitzung</Label>
              <Select value={sitzungId} onChange={(e) => setParam('sitzung', e.target.value)} style={{ marginTop: 8 }}>
                {auswahl.map((s) => (
                  <option key={s.id} value={s.id}>{s.name}{s.id === aktiveSitzung ? ' (aktiv)' : ''}</option>
                ))}
              </Select>
            </label>
          )}

          <Label id="blatt-label">Was soll gedruckt werden?</Label>
          <Options role="radiogroup" aria-labelledby="blatt-label">
            {BLAETTER.map((b) => (
              <Option key={b.id} $active={b.id === blatt.id}>
                <input type="radio" name="blatt" value={b.id} checked={b.id === blatt.id} onChange={() => setParam('blatt', b.id)} />
                <OptionName>{b.name}<small>A4 {b.format}</small></OptionName>
                <OptionText>{b.beschreibung}</OptionText>
              </Option>
            ))}
          </Options>

          <PrintBar>
            <Button type="button" $variant="primary" disabled={!geladen || leer} onClick={() => window.print()}>
              Drucken oder als PDF speichern
            </Button>
          </PrintBar>
          <Hint>
            Für ein PDF im Druckdialog „Als PDF speichern“ wählen, am iPhone und iPad die Vorschau teilen.
            {quer && ' Falls das Blatt hochkant erscheint, dort „Querformat“ einstellen.'}
          </Hint>
        </Controls>

        {error && !geladen ? (
          <Empty style={{ marginTop: 0 }}>
            <div>{error}</div>
            <Button type="button" onClick={loadSitzung}>Erneut versuchen</Button>
          </Empty>
        ) : leer ? (
          <Empty style={{ marginTop: 0 }}>Diese Sitzung hat noch keine Programmpunkte.</Empty>
        ) : geladen ? (
          <Vorschau quer={quer}>{blattInhalt}</Vorschau>
        ) : (
          <div role="status">Lade Sitzung …</div>
        )}
      </Layout>

      {geladen && createPortal(
        <div className="druck-ausgabe" aria-hidden="true">
          <style>
            {`@page { size: A4 ${quer ? 'landscape' : 'portrait'}; margin: 12mm 12mm 14mm;
              @bottom-center { content: ${cssString(`${titel} · ${blatt.name} · Seite `)} counter(page) " von " counter(pages);
              font: 8pt Arial, sans-serif; color: #555; } }`}
          </style>
          {blattInhalt}
        </div>,
        document.body
      )}
    </Page>
  );
}

export default DruckenView;
