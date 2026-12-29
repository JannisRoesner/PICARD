import React, { useEffect, useRef, useState } from 'react';
import styled from 'styled-components';

// Geführte Angaben für Mitwirkende (Link ohne Login): eine Frage pro Seite,
// danach eine Übersicht „Euer Stand“, Nachrichten mit der Technik und die Pinnwand.
// Bewusst einfache Sprache und große Knöpfe, auch für Leute ohne Vorwissen.

export const SCHRITTE = [
  { key: 'personen', name: 'Trainer und Betreuer' },
  { key: 'namen', name: 'Wer steht auf der Bühne?' },
  { key: 'einzug', name: 'Einmarsch' },
  { key: 'musik', name: 'Musik für den Auftritt' },
  { key: 'auszug', name: 'Ausmarsch' },
  { key: 'technik', name: 'Ton und Licht' }
];

const MUSIK_TEXTE = {
  einzug: {
    titel: 'Wie kommt ihr auf die Bühne?',
    intro: 'Beim Einmarsch läuft Musik. Wer soll sie spielen?',
    upload: 'Lied für den Einmarsch hochladen',
    notiz: 'Einmarsch',
    optionen: [
      ['cd', 'Mit unserer eigenen Musik', 'Ihr ladet ein Lied hoch, die Technik spielt es ab.'],
      ['kapelle', 'Die Kapelle spielt', 'Live-Musik von der Kapelle. Ihr braucht keine Datei.'],
      ['offen', 'Wissen wir noch nicht', 'Kein Problem, ihr könnt das später ändern.']
    ]
  },
  musik: {
    titel: 'Musik für euren Auftritt',
    intro: 'Das ist die Musik, zu der ihr auf der Bühne tanzt oder singt.',
    upload: 'Lied für den Auftritt hochladen',
    notiz: 'Auftritt',
    optionen: [
      ['cd', 'Wir haben unser eigenes Lied', 'Ladet es genau so hoch, wie es laufen soll.'],
      ['kapelle', 'Die Kapelle spielt', 'Live-Musik von der Kapelle. Ihr braucht keine Datei.'],
      ['keine', 'Ohne Musik', 'Zum Beispiel bei einer Rede.'],
      ['offen', 'Wissen wir noch nicht', 'Kein Problem, ihr könnt das später ändern.']
    ]
  },
  auszug: {
    titel: 'Wie geht ihr von der Bühne?',
    intro: 'Auch beim Ausmarsch läuft Musik. Wer soll sie spielen?',
    upload: 'Lied für den Ausmarsch hochladen',
    notiz: 'Ausmarsch',
    optionen: [
      ['cd', 'Mit unserer eigenen Musik', 'Ihr ladet ein Lied hoch, die Technik spielt es ab.'],
      ['kapelle', 'Die Kapelle spielt', 'Live-Musik von der Kapelle. Ihr braucht keine Datei.'],
      ['offen', 'Wissen wir noch nicht', 'Kein Problem, ihr könnt das später ändern.']
    ]
  }
};

const MIKROFON = [['keins', 'Kein Mikrofon'], ['hand', 'Handmikrofon'], ['headset', 'Headset (am Kopf)'], ['offen', 'Wissen wir noch nicht']];
const LICHT = [['egal', 'Macht ihr, wie es passt'], ['hell', 'Hell und freundlich'], ['bunt', 'Bunt und bewegt'], ['ruhig', 'Ruhig und stimmungsvoll']];
export const MUSIK_NOTIZ_TITEL = { einzug: 'Einmarsch', musik: 'Auftritt', auszug: 'Ausmarsch' };

const MAX_AUDIO_MB = 100;
const AUDIO_ENDUNG = /\.(mp3|wav|aac|m4a|wma|ogg|oga|opus|flac|aiff?)$/i;

/* ---------- Bausteine ---------- */

export const Shell = styled.div`
  min-height: 100vh;
  min-height: 100dvh;
  background: #0f0f10;
  color: #ececec;
  display: flex;
  flex-direction: column;
`;

const Header = styled.header`
  border-bottom: 1px solid #262626;
  background: #141414;
`;

const Inner = styled.div`
  width: 100%;
  max-width: 600px;
  margin: 0 auto;
  box-sizing: border-box;
  padding: ${p => p.$pad || '0 20px'};
`;

const HeaderRow = styled.div`
  display: flex;
  align-items: center;
  gap: 12px;
  padding-top: 14px;
`;

const Eyebrow = styled.div`
  flex: 1;
  min-width: 0;
  font-size: 0.85rem;
  color: #a3a3a3;
  font-weight: 600;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
`;

const PunktName = styled.div`
  font-size: 1.15rem;
  font-weight: 800;
  color: #fff;
  padding: 4px 0 14px;
`;

const Main = styled.main`
  flex: 1;
  padding: 22px 0 28px;
`;

const Stack = styled.div`
  display: flex;
  flex-direction: column;
  gap: ${p => p.$gap || 18}px;
`;

const H1 = styled.h1`
  margin: 0;
  font-size: ${p => p.$big ? '1.75rem' : '1.5rem'};
  line-height: 1.25;
  color: #fff;
`;

const P = styled.p`
  margin: 0;
  font-size: 1rem;
  line-height: 1.55;
  color: ${p => p.$muted ? '#a3a3a3' : '#d4d4d4'};
`;

const Box = styled.div`
  background: ${p => p.$tone === 'gelb' ? '#1c1a12' : '#1a1a1a'};
  border: 1px solid ${p => p.$tone === 'gelb' ? '#4a3f17' : '#2a2a2a'};
  border-radius: 14px;
  padding: 14px 16px;
  font-size: 0.95rem;
  line-height: 1.5;
  color: ${p => p.$tone === 'gelb' ? '#e7dcb8' : '#d4d4d4'};
`;

const Field = styled.div`
  display: flex;
  flex-direction: column;
  gap: 6px;
`;

const Label = styled.label`
  font-size: 1rem;
  font-weight: 700;
  color: #fff;
`;

const Hint = styled.div`
  font-size: 0.9rem;
  color: #a3a3a3;
  line-height: 1.4;
`;

const Input = styled.input`
  min-height: 50px;
  padding: 0 14px;
  border-radius: 10px;
  border: 1px solid #3a3a3a;
  background: #1a1a1a;
  color: #fff;
  font-size: 16px;
  box-sizing: border-box;
  width: 100%;
  min-width: 0;

  &::placeholder { color: #8a8a8a; }
  &:focus { outline: 2px solid #fbbf24; outline-offset: 1px; }
`;

const TextArea = styled.textarea`
  min-height: 100px;
  padding: 12px 14px;
  border-radius: 10px;
  border: 1px solid #3a3a3a;
  background: #1a1a1a;
  color: #fff;
  font-size: 16px;
  font-family: inherit;
  resize: vertical;
  box-sizing: border-box;
  width: 100%;

  &::placeholder { color: #8a8a8a; }
  &:focus { outline: 2px solid #fbbf24; outline-offset: 1px; }
`;

export const Btn = styled.button`
  min-height: ${p => p.$small ? '44px' : '52px'};
  padding: 0 ${p => p.$small ? '14px' : '18px'};
  border-radius: 12px;
  border: ${p => p.$kind === 'primary' ? 'none' : p.$kind === 'link' ? 'none' : '1px solid #3a3a3a'};
  background: ${p => p.$kind === 'primary' ? '#fbbf24' : 'transparent'};
  color: ${p => p.$kind === 'primary' ? '#111' : p.$kind === 'link' ? '#fbbf24' : '#fff'};
  font-size: ${p => p.$small ? '0.95rem' : '1.05rem'};
  font-weight: 800;
  cursor: pointer;
  font-family: inherit;

  &:disabled { opacity: 0.55; cursor: default; }
`;

const Choice = styled.button`
  text-align: left;
  min-height: 64px;
  padding: 14px 16px;
  border-radius: 14px;
  border: 2px solid ${p => p.$on ? '#fbbf24' : '#3a3a3a'};
  background: ${p => p.$on ? '#2a2414' : '#161616'};
  color: #fff;
  cursor: pointer;
  display: flex;
  gap: 12px;
  align-items: flex-start;
  font-family: inherit;
`;

const Radio = styled.span`
  flex: none;
  width: 22px;
  height: 22px;
  margin-top: 1px;
  border-radius: 50%;
  border: 2px solid ${p => p.$on ? '#fbbf24' : '#6b6b6b'};
  box-sizing: border-box;
  display: flex;
  align-items: center;
  justify-content: center;

  &::after {
    content: '';
    width: 10px;
    height: 10px;
    border-radius: 50%;
    background: ${p => p.$on ? '#fbbf24' : 'transparent'};
  }
`;

const Pill = styled.button`
  min-height: 44px;
  padding: 0 16px;
  border-radius: 999px;
  border: 2px solid ${p => p.$on ? '#fbbf24' : '#3a3a3a'};
  background: ${p => p.$on ? '#2a2414' : '#161616'};
  color: #fff;
  font-size: 0.95rem;
  font-weight: 600;
  cursor: pointer;
  font-family: inherit;
`;

const Row = styled.div`
  display: flex;
  gap: ${p => p.$gap || 8}px;
  flex-wrap: ${p => p.$wrap ? 'wrap' : 'nowrap'};
  align-items: ${p => p.$align || 'stretch'};
`;

const Progress = styled.div`
  height: 8px;
  border-radius: 4px;
  background: #262626;
  overflow: hidden;

  & > div {
    height: 100%;
    border-radius: 4px;
    background: ${p => p.$color || '#fbbf24'};
    width: ${p => p.$value}%;
    transition: width 0.3s;
  }
`;

const Footer = styled.footer`
  position: sticky;
  bottom: 0;
  background: #0f0f10;
  border-top: 1px solid #262626;
  padding: 12px 0 calc(16px + env(safe-area-inset-bottom));
`;

const ListButton = styled.button`
  text-align: left;
  min-height: 68px;
  padding: 12px 14px;
  border-radius: 14px;
  border: 1px solid ${p => p.$accent ? '#fbbf24' : '#2a2a2a'};
  border-width: ${p => p.$accent ? '2px' : '1px'};
  background: ${p => p.$accent ? '#2a2414' : '#161616'};
  color: #fff;
  cursor: pointer;
  display: flex;
  gap: 12px;
  align-items: center;
  font-family: inherit;
  width: 100%;
`;

const Badge = styled.span`
  flex: none;
  width: 30px;
  height: 30px;
  border-radius: 50%;
  background: ${p => p.$done ? '#14532d' : '#3b2f0b'};
  color: ${p => p.$done ? '#4ade80' : '#fbbf24'};
  display: flex;
  align-items: center;
  justify-content: center;
  font-weight: 800;
`;

const ListText = styled.span`
  flex: 1;
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: 2px;

  b { font-size: 1rem; }
  span {
    font-size: 0.9rem;
    color: ${p => p.$warn ? '#fcd34d' : '#a3a3a3'};
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
`;

const Chevron = () => (
  <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="#8a8a8a" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M9 6l6 6-6 6" /></svg>
);

const Haken = ({ size = 24, color = '#4ade80' }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M5 12l5 5 9-10" /></svg>
);

const SprechblasenIcon = ({ color = '#fbbf24' }) => (
  <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M21 12a8 8 0 0 1-11.6 7.1L4 20l1-4.6A8 8 0 1 1 21 12z" /></svg>
);

/* ---------- Hilfsfunktionen ---------- */

const musikNotiz = (notes, rolle) => notes.find(n => n?.type === 'audio' && n.rolle === rolle);

const musikErledigt = (angaben, notes, rolle) => {
  const wahl = angaben[rolle];
  if (wahl === 'kapelle' || wahl === 'keine') return true;
  if (wahl === 'cd') return !!musikNotiz(notes, rolle);
  return false;
};

const musikText = (angaben, notes, rolle) => {
  const wahl = angaben[rolle];
  if (!wahl) return 'Noch offen';
  if (wahl === 'kapelle') return 'Die Kapelle spielt';
  if (wahl === 'keine') return 'Ohne Musik';
  if (wahl === 'offen') return 'Wissen wir noch nicht';
  return musikNotiz(notes, rolle) ? 'Eigene Musik · Datei ist da' : 'Eigene Musik · Datei fehlt noch';
};

export const getNachrichten = (notes) => notes
  .filter(n => n?.type === 'text' && n.id !== 'angaben-ton-licht' && ((n.text || '').trim() || (n.title || '').trim()))
  .sort((a, b) => String(a.createdAt || '').localeCompare(String(b.createdAt || '')));

export const ungeleseneVonTechnik = (notes, gelesenBis) => getNachrichten(notes)
  .filter(n => !n.vonGruppe && String(n.updatedAt || n.createdAt || '') > (gelesenBis || '')).length;

export const getAufgaben = (p) => {
  const a = p.angaben || {};
  const notes = p.pinboardNotes || [];
  const label = (v, liste) => (liste.find(([k]) => k === v) || [null, ''])[1];
  return [
    {
      key: 'personen',
      titel: 'Trainer und Betreuer',
      done: !!(p.trainer && p.betreuer),
      text: p.trainer || p.betreuer ? [p.trainer, p.betreuer].filter(Boolean).join(' · ') : 'Trainer und Betreuer fehlen noch'
    },
    {
      key: 'namen',
      titel: 'Wer steht auf der Bühne?',
      done: (p.namensliste || []).length > 0,
      text: (p.namensliste || []).length ? `${p.namensliste.length} ${p.namensliste.length === 1 ? 'Name' : 'Namen'} eingetragen` : 'Noch keine Namen'
    },
    { key: 'einzug', titel: 'Einmarsch', done: musikErledigt(a, notes, 'einzug'), text: musikText(a, notes, 'einzug') },
    { key: 'musik', titel: 'Musik für den Auftritt', done: musikErledigt(a, notes, 'musik'), text: musikText(a, notes, 'musik') },
    { key: 'auszug', titel: 'Ausmarsch', done: musikErledigt(a, notes, 'auszug'), text: musikText(a, notes, 'auszug') },
    {
      key: 'technik',
      titel: 'Ton und Licht',
      done: !!(a.mikrofon && a.mikrofon !== 'offen' && a.licht),
      text: a.mikrofon || a.licht ? [label(a.mikrofon, MIKROFON), label(a.licht, LICHT)].filter(Boolean).join(' · ') : 'Noch offen'
    }
  ];
};

/* ---------- Seitenrahmen ---------- */

export function Rahmen({ sitzungName, programmpunkt, schritt, onHilfe, footer, children }) {
  return (
    <Shell>
      <Header>
        <Inner>
          <HeaderRow>
            <img src="/bildmarke.png" alt="" width="32" height="32" style={{ objectFit: 'contain' }} />
            <Eyebrow>{sitzungName}</Eyebrow>
            {onHilfe && <Btn $small onClick={onHilfe}>Hilfe</Btn>}
          </HeaderRow>
          <PunktName>{programmpunkt.name}</PunktName>
          {schritt && (
            <Stack $gap={6} style={{ paddingBottom: 14 }}>
              <Progress $value={Math.round((schritt / SCHRITTE.length) * 100)}><div /></Progress>
              <Hint>Schritt {schritt} von {SCHRITTE.length} · {SCHRITTE[schritt - 1].name}</Hint>
            </Stack>
          )}
        </Inner>
      </Header>
      <Main>
        <Inner>{children}</Inner>
      </Main>
      {footer && (
        <Footer>
          <Inner><Row $gap={10}>{footer}</Row></Inner>
        </Footer>
      )}
    </Shell>
  );
}

export function HilfeBox({ onClose }) {
  return (
    <Box $tone="gelb" role="note">
      <Stack $gap={8}>
        <b style={{ color: '#fff' }}>So geht’s</b>
        <div>
          Beantwortet die Frage und tippt dann auf „Weiter“. Ihr könnt jede Frage auch erst einmal
          überspringen und später wiederkommen. Alles wird sofort gespeichert. Mit demselben Link
          kommt ihr jederzeit zurück.
        </div>
        <div>Klappt etwas nicht? Meldet euch bei der Person, die euch den Link geschickt hat.</div>
        <Btn $small onClick={onClose} style={{ alignSelf: 'flex-start' }}>Schließen</Btn>
      </Stack>
    </Box>
  );
}

/* ---------- Begrüßung ---------- */

export function Begruessung() {
  return (
    <Stack>
      <H1 $big>Hallo! Schön, dass ihr dabei seid.</H1>
      <P>
        Damit am Abend alles klappt, brauchen wir ein paar Angaben zu eurem Auftritt.
        Wir fragen euch Schritt für Schritt. Das dauert etwa 5 Minuten.
      </P>
      <Box>
        <b style={{ color: '#fff' }}>Haltet am besten bereit:</b>
        <ul style={{ margin: '8px 0 0', paddingLeft: 20 }}>
          <li>die Namen aller, die auf der Bühne stehen</li>
          <li>eure Musik als Datei (z.B. MP3)</li>
          <li>wer euch trainiert und wer eure Gruppe betreut</li>
        </ul>
      </Box>
      <P $muted>
        Alles wird sofort gespeichert. Ihr könnt jederzeit aufhören und später mit demselben Link weitermachen.
      </P>
    </Stack>
  );
}

/* ---------- Schritt 1: Trainer und Betreuer ---------- */

export function SchrittPersonen({ programmpunkt, speichern }) {
  const [trainer, setTrainer] = useState(programmpunkt.trainer || '');
  const [betreuer, setBetreuer] = useState(programmpunkt.betreuer || '');
  const timer = useRef(null);

  const aendern = (feld, wert, setter) => {
    setter(wert);
    clearTimeout(timer.current);
    timer.current = setTimeout(() => speichern({ [feld]: wert }), 700);
  };
  // Beim Verlassen sofort speichern, was noch aussteht.
  const stand = useRef({});
  stand.current = { trainer, betreuer };
  useEffect(() => () => {
    clearTimeout(timer.current);
    const { trainer: t, betreuer: b } = stand.current;
    if (t !== (programmpunkt.trainer || '') || b !== (programmpunkt.betreuer || '')) speichern({ trainer: t, betreuer: b });
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <Stack>
      <H1>Wer trainiert und betreut eure Gruppe?</H1>
      <Field>
        <Label htmlFor="g-trainer">Trainer oder Trainerin</Label>
        <Hint>Wer hat den Auftritt mit euch eingeübt?</Hint>
        <Input id="g-trainer" value={trainer} maxLength={100} autoComplete="name" placeholder="z.B. Anna Schmidt" onChange={e => aendern('trainer', e.target.value, setTrainer)} />
      </Field>
      <Field>
        <Label htmlFor="g-betreuer">Betreuer oder Betreuerin</Label>
        <Hint>Wer kümmert sich das ganze Jahr über um eure Gruppe, also nicht nur heute Abend?</Hint>
        <Input id="g-betreuer" value={betreuer} maxLength={100} placeholder="z.B. Tom Becker" onChange={e => aendern('betreuer', e.target.value, setBetreuer)} />
      </Field>
      <Box $tone="gelb">Wofür? Die Moderation sieht diese Namen im Ablauf und kann sie bei eurem Auftritt nennen.</Box>
    </Stack>
  );
}

/* ---------- Schritt 2: Namen ---------- */

export function SchrittNamen({ programmpunkt, speichern }) {
  const [namen, setNamen] = useState(programmpunkt.namensliste || []);
  const [eingabe, setEingabe] = useState('');

  const hinzufuegen = () => {
    const neu = eingabe.split(/[,;\n]/).map(n => n.replace(/\s+/g, ' ').trim()).filter(Boolean);
    if (!neu.length) return;
    const liste = [...namen, ...neu].slice(0, 100);
    setNamen(liste);
    setEingabe('');
    speichern({ namensliste: liste });
  };
  const entfernen = (index) => {
    const liste = namen.filter((_, i) => i !== index);
    setNamen(liste);
    speichern({ namensliste: liste });
  };

  return (
    <Stack>
      <H1>Wer steht mit auf der Bühne?</H1>
      <P>Tragt jeden Namen so ein, wie die Moderation ihn vorlesen soll: Vorname und Nachname.</P>
      <Field>
        <Label htmlFor="g-name">Name</Label>
        <Row>
          <Input
            id="g-name"
            value={eingabe}
            maxLength={2000}
            placeholder="z.B. Lena Wagner"
            onChange={e => setEingabe(e.target.value)}
            onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); hinzufuegen(); } }}
          />
          <Btn $kind="primary" onClick={hinzufuegen} style={{ flex: 'none' }}>Hinzufügen</Btn>
        </Row>
        <Hint>Tipp: Ihr könnt auch eine ganze Liste auf einmal einfügen, mit Komma getrennt.</Hint>
      </Field>
      <Stack $gap={8}>
        <b style={{ color: '#fff' }}>
          {namen.length === 0 ? 'Noch keine Namen eingetragen' : `${namen.length} ${namen.length === 1 ? 'Name' : 'Namen'} eingetragen`}
        </b>
        {namen.map((name, index) => (
          <Row key={`${name}-${index}`} $align="center" style={{ padding: '4px 4px 4px 14px', borderRadius: 10, background: '#1a1a1a', border: '1px solid #2a2a2a' }}>
            <span style={{ flex: 1, minWidth: 0, color: '#fff' }}>{name}</span>
            <Btn $small $kind="link" aria-label={`${name} entfernen`} onClick={() => entfernen(index)} style={{ fontSize: '1.4rem', width: 44, padding: 0, color: '#a3a3a3' }}>×</Btn>
          </Row>
        ))}
      </Stack>
      <Hint>Die Namen sehen nur das Sitzungsteam und wer diesen Link hat.</Hint>
    </Stack>
  );
}

/* ---------- Schritte 3–5: Musik ---------- */

export function SchrittMusik({ rolle, programmpunkt, speichern, hochladen, entfernen }) {
  const texte = MUSIK_TEXTE[rolle];
  const angaben = programmpunkt.angaben || {};
  const [wahl, setWahl] = useState(angaben[rolle] || '');
  const [fortschritt, setFortschritt] = useState(null);
  const [fehler, setFehler] = useState('');
  const dateiRef = useRef(null);
  const notiz = musikNotiz(programmpunkt.pinboardNotes || [], rolle);

  const waehlen = (wert) => {
    setWahl(wert);
    speichern({ [rolle]: wert });
  };

  const dateiGewaehlt = async (event) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;
    setFehler('');
    if (!(file.type || '').startsWith('audio/') && !AUDIO_ENDUNG.test(file.name || '')) {
      setFehler('Das ist keine Musik-Datei. Bitte eine Audio-Datei wählen, z.B. MP3 oder WAV.');
      return;
    }
    if (file.size > MAX_AUDIO_MB * 1024 * 1024) {
      setFehler(`Die Datei ist zu groß (höchstens ${MAX_AUDIO_MB} MB). Bitte eine kleinere Datei wählen, z.B. als MP3.`);
      return;
    }
    setFortschritt(0);
    try {
      await hochladen(rolle, file, setFortschritt);
    } catch (error) {
      setFehler(error?.response?.data?.error
        ? `Das Hochladen hat nicht geklappt: ${error.response.data.error}`
        : 'Das Hochladen hat nicht geklappt. Bitte prüft eure Internetverbindung und versucht es noch einmal.');
    } finally {
      setFortschritt(null);
    }
  };

  return (
    <Stack>
      <H1>{texte.titel}</H1>
      <P>{texte.intro}</P>
      <Stack $gap={10} role="radiogroup" aria-label={texte.titel}>
        {texte.optionen.map(([wert, titel, text]) => (
          <Choice key={wert} role="radio" aria-checked={wahl === wert} $on={wahl === wert} onClick={() => waehlen(wert)}>
            <Radio $on={wahl === wert} />
            <span style={{ display: 'flex', flexDirection: 'column', gap: 3 }}>
              <span style={{ fontSize: '1.02rem', fontWeight: 700 }}>{titel}</span>
              <span style={{ fontSize: '0.9rem', lineHeight: 1.4, color: '#bdbdbd' }}>{text}</span>
            </span>
          </Choice>
        ))}
      </Stack>

      {wahl === 'cd' && (
        notiz ? (
          <Row $align="center" $gap={12} style={{ padding: '12px 14px', borderRadius: 14, background: '#112217', border: '1px solid #1f6b3a' }}>
            <Haken />
            <span style={{ flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column', gap: 2 }}>
              <b style={{ color: '#fff', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{notiz.audioName || 'Musik-Datei'}</b>
              <span style={{ fontSize: '0.85rem', color: '#9fdcb2' }}>Hochgeladen · hängt auf eurer Pinnwand</span>
            </span>
            <Btn $small onClick={() => entfernen(notiz)} style={{ borderColor: '#2f5a3e' }}>Andere Datei</Btn>
          </Row>
        ) : (
          <>
            <input ref={dateiRef} type="file" accept="audio/*,.mp3,.wav,.aac,.wma,.m4a,.ogg,.flac" style={{ display: 'none' }} onChange={dateiGewaehlt} />
            <button
              type="button"
              disabled={fortschritt !== null}
              onClick={() => dateiRef.current?.click()}
              style={{ minHeight: 100, borderRadius: 14, border: '2px dashed #4b5563', background: '#141414', color: '#fff', cursor: 'pointer', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: 6, padding: 16, fontFamily: 'inherit' }}
            >
              {fortschritt === null ? (
                <>
                  <svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="#fbbf24" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M12 16V4" /><path d="M7 9l5-5 5 5" /><path d="M4 20h16" /></svg>
                  <b style={{ fontSize: '1.02rem' }}>{texte.upload}</b>
                  <span style={{ fontSize: '0.85rem', color: '#a3a3a3' }}>MP3 oder WAV, höchstens {MAX_AUDIO_MB} MB</span>
                </>
              ) : (
                <>
                  <b>Wird hochgeladen … {fortschritt}%</b>
                  <div style={{ width: '80%' }}><Progress $value={fortschritt}><div /></Progress></div>
                  <span style={{ fontSize: '0.85rem', color: '#a3a3a3' }}>Bitte die Seite offen lassen.</span>
                </>
              )}
            </button>
          </>
        )
      )}
      {fehler && <Box style={{ borderColor: '#7f1d1d', background: '#2a1212', color: '#fecaca' }} role="alert">{fehler}</Box>}
    </Stack>
  );
}

/* ---------- Schritt 6: Ton und Licht ---------- */

export function SchrittTechnik({ programmpunkt, speichern }) {
  const angaben = programmpunkt.angaben || {};
  const [mikrofon, setMikrofon] = useState(angaben.mikrofon || '');
  const [licht, setLicht] = useState(angaben.licht || '');
  const [sonstiges, setSonstiges] = useState(angaben.sonstiges || '');
  const timer = useRef(null);
  const stand = useRef('');
  stand.current = sonstiges;

  useEffect(() => () => {
    clearTimeout(timer.current);
    if (stand.current !== (angaben.sonstiges || '')) speichern({ sonstiges: stand.current });
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <Stack>
      <H1>Was braucht ihr von Ton und Licht?</H1>
      <Field>
        <Label as="div" id="g-mikro">Braucht ihr ein Mikrofon?</Label>
        <Row $wrap role="radiogroup" aria-labelledby="g-mikro">
          {MIKROFON.map(([wert, text]) => (
            <Pill key={wert} role="radio" aria-checked={mikrofon === wert} $on={mikrofon === wert} onClick={() => { setMikrofon(wert); speichern({ mikrofon: wert }); }}>{text}</Pill>
          ))}
        </Row>
      </Field>
      <Field>
        <Label as="div" id="g-licht">Welches Licht wünscht ihr euch?</Label>
        <Row $wrap role="radiogroup" aria-labelledby="g-licht">
          {LICHT.map(([wert, text]) => (
            <Pill key={wert} role="radio" aria-checked={licht === wert} $on={licht === wert} onClick={() => { setLicht(wert); speichern({ licht: wert }); }}>{text}</Pill>
          ))}
        </Row>
      </Field>
      <Field>
        <Label htmlFor="g-sonstiges">Sonst noch etwas? (freiwillig)</Label>
        <TextArea
          id="g-sonstiges"
          value={sonstiges}
          maxLength={1000}
          placeholder="z.B. Nebel am Ende, Einmarsch durch den Saal, Stuhl auf der Bühne"
          onChange={e => {
            const wert = e.target.value;
            setSonstiges(wert);
            clearTimeout(timer.current);
            timer.current = setTimeout(() => speichern({ sonstiges: wert }), 800);
          }}
        />
      </Field>
    </Stack>
  );
}

/* ---------- Übersicht „Euer Stand“ ---------- */

export function Uebersicht({ programmpunkt, ungelesen, nachrichtenAnzahl, oeffneSchritt, oeffneNachrichten, oeffnePinnwand }) {
  const aufgaben = getAufgaben(programmpunkt);
  const erledigt = aufgaben.filter(a => a.done).length;
  return (
    <Stack>
      <Stack $gap={8}>
        <H1 $big>Euer Stand</H1>
        <P>
          {erledigt === aufgaben.length
            ? 'Alles erledigt. Danke!'
            : `${erledigt} von ${aufgaben.length} Punkten erledigt. Tippt auf einen Punkt, um ihn zu ergänzen.`}
        </P>
        <Progress $value={Math.round((erledigt / aufgaben.length) * 100)} $color="#4ade80"><div /></Progress>
      </Stack>

      {ungelesen > 0 && (
        <ListButton $accent onClick={oeffneNachrichten}>
          <SprechblasenIcon />
          <ListText>
            <b>{ungelesen === 1 ? 'Die Technik hat euch geschrieben' : `Die Technik hat euch ${ungelesen} Nachrichten geschrieben`}</b>
            <span style={{ color: '#e7dcb8' }}>Antippen zum Lesen und Antworten</span>
          </ListText>
        </ListButton>
      )}

      <Stack $gap={10}>
        {aufgaben.map((a, index) => (
          <ListButton key={a.key} onClick={() => oeffneSchritt(index + 1)}>
            <Badge $done={a.done}>{a.done ? <Haken size={18} /> : '!'}</Badge>
            <ListText $warn={!a.done}><b>{a.titel}</b><span>{a.text}</span></ListText>
            <Chevron />
          </ListButton>
        ))}
        <ListButton onClick={oeffneNachrichten}>
          <Badge $done style={{ background: '#262626' }}><SprechblasenIcon color="#ececec" /></Badge>
          <ListText><b>Nachrichten mit der Technik</b><span>{nachrichtenAnzahl ? `${nachrichtenAnzahl} ${nachrichtenAnzahl === 1 ? 'Nachricht' : 'Nachrichten'}` : 'Fragen und Wünsche an die Technik'}</span></ListText>
          <Chevron />
        </ListButton>
      </Stack>

      <Btn onClick={oeffnePinnwand} style={{ minHeight: 56, border: '2px solid #fbbf24', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 10 }}>
        <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="#fbbf24" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><rect x="3" y="3" width="8" height="8" rx="1" /><rect x="13" y="3" width="8" height="5" rx="1" /><rect x="13" y="10" width="8" height="11" rx="1" /><rect x="3" y="13" width="8" height="8" rx="1" /></svg>
        Eure Pinnwand ansehen
      </Btn>
      <P $muted style={{ fontSize: '0.92rem' }}>
        Alles ist gespeichert. Ihr könnt die Seite einfach schließen und später mit demselben Link wiederkommen.
      </P>
    </Stack>
  );
}

/* ---------- Nachrichten ---------- */

export function Nachrichten({ programmpunkt, senden }) {
  const [text, setText] = useState('');
  const [sendet, setSendet] = useState(false);
  const [fehler, setFehler] = useState('');
  const nachrichten = getNachrichten(programmpunkt.pinboardNotes || []);
  const abschicken = async () => {
    const wert = text.trim();
    if (!wert) return;
    setSendet(true);
    setFehler('');
    try {
      await senden(wert);
      setText('');
    } catch (_) {
      setFehler('Die Nachricht konnte nicht gesendet werden. Bitte prüft eure Internetverbindung.');
    } finally {
      setSendet(false);
    }
  };
  return (
    <Stack>
      <H1>Nachrichten mit der Technik</H1>
      <P>Hier schreibt ihr der Technik, was ihr noch braucht, und lest ihre Rückfragen.</P>
      <Stack $gap={10}>
        {nachrichten.length === 0 && <P $muted>Noch keine Nachrichten.</P>}
        {nachrichten.map(n => (
          <div
            key={n.id}
            style={{
              alignSelf: n.vonGruppe ? 'flex-end' : 'flex-start',
              maxWidth: '85%',
              padding: '10px 14px',
              borderRadius: 14,
              background: n.vonGruppe ? '#fbbf24' : '#262626',
              color: n.vonGruppe ? '#111' : '#ececec',
              display: 'flex',
              flexDirection: 'column',
              gap: 4
            }}
          >
            <span style={{ fontSize: '0.75rem', fontWeight: 700, opacity: 0.8 }}>{n.vonGruppe ? 'Ihr' : 'Technik'}</span>
            {n.title && n.title !== 'Nachricht' && n.title !== 'Notiz' && <b style={{ fontSize: '0.95rem' }}>{n.title}</b>}
            {n.text && <span style={{ fontSize: '0.98rem', lineHeight: 1.45, whiteSpace: 'pre-wrap', overflowWrap: 'anywhere' }}>{n.text}</span>}
          </div>
        ))}
      </Stack>
      <Field>
        <Label htmlFor="g-nachricht">Eure Nachricht</Label>
        <TextArea id="g-nachricht" value={text} maxLength={2000} placeholder="z.B. Wir brauchen zwei Headsets" onChange={e => setText(e.target.value)} />
        <Btn $kind="primary" onClick={abschicken} disabled={sendet || !text.trim()} style={{ alignSelf: 'flex-end' }}>
          {sendet ? 'Wird gesendet …' : 'Senden'}
        </Btn>
        {fehler && <Hint role="alert" style={{ color: '#fca5a5' }}>{fehler}</Hint>}
      </Field>
    </Stack>
  );
}

/* ---------- Danke ---------- */

export function Fertig() {
  return (
    <Stack>
      <div style={{ width: 64, height: 64, borderRadius: '50%', background: '#14532d', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
        <Haken size={34} />
      </div>
      <H1 $big>Danke, das war’s!</H1>
      <P>Eure Angaben sind beim Sitzungsteam angekommen. Ihr müsst nichts mehr abschicken.</P>
      <Box>
        Mit demselben Link könnt ihr bis zum Abend jederzeit etwas ändern. Schreibt euch die Technik
        eine Rückfrage, seht ihr sie hier unter „Nachrichten“.
      </Box>
    </Stack>
  );
}
