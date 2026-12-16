import React, { useEffect, useState } from 'react';
import styled, { css, keyframes } from 'styled-components';

// Anleitung für Mitwirkende: vier Schritte, jeweils mit einer nachgebauten
// Bildschirm-Grafik (Mockup) der Pinnwand. Bewusst einfache Sprache.

const ACCENT = '#fbbf24';
const GREEN = '#16a34a';
const BLUE = '#2563eb';

const pulse = keyframes`
  0% { box-shadow: 0 0 0 0 rgba(251, 191, 36, 0.75); }
  70% { box-shadow: 0 0 0 10px rgba(251, 191, 36, 0); }
  100% { box-shadow: 0 0 0 0 rgba(251, 191, 36, 0); }
`;

const fill = keyframes`
  from { width: 8%; }
  to { width: 82%; }
`;

const fadeIn = keyframes`
  from { opacity: 0; transform: translateY(6px); }
  to { opacity: 1; transform: none; }
`;

const Overlay = styled.div`
  position: fixed;
  inset: 0;
  z-index: 100000;
  background: rgba(0, 0, 0, 0.8);
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 12px;

  @media (max-width: 600px) { padding: 0; }
`;

const Dialog = styled.div`
  background: #161616;
  color: #f3f4f6;
  border: 1px solid #2c2c2c;
  border-radius: 16px;
  width: 100%;
  max-width: 920px;
  max-height: 100%;
  display: flex;
  flex-direction: column;
  box-shadow: 0 20px 60px rgba(0, 0, 0, 0.6);
  overflow: hidden;

  @media (max-width: 600px) {
    border-radius: 0;
    height: 100%;
    border: none;
  }
`;

const Head = styled.div`
  padding: 22px 24px 8px;
  text-align: center;

  @media (max-width: 600px) { padding: 16px 16px 4px; }
`;

const Title = styled.h2`
  margin: 0 0 6px;
  font-size: 1.6rem;

  @media (max-width: 600px) { font-size: 1.3rem; }
`;

const Subtitle = styled.p`
  margin: 0 auto;
  max-width: 560px;
  color: #a3a3a3;
  font-size: 0.98rem;
  line-height: 1.45;
`;

const Stepper = styled.ol`
  list-style: none;
  display: flex;
  justify-content: center;
  gap: 6px;
  margin: 16px 0 0;
  padding: 0 12px;
`;

const StepDot = styled.li`
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 6px;
  width: 92px;
  cursor: pointer;
  color: ${p => p.$active ? '#fff' : '#8a8a8a'};
  font-size: 0.8rem;
  font-weight: 600;
  text-align: center;

  span.circle {
    width: 40px;
    height: 40px;
    border-radius: 50%;
    display: flex;
    align-items: center;
    justify-content: center;
    font-size: 1.05rem;
    font-weight: 800;
    color: ${p => p.$active || p.$done ? '#111' : '#bbb'};
    background: ${p => p.$active ? ACCENT : p.$done ? '#a3a3a3' : '#2a2a2a'};
    transition: background 0.2s;
  }

  @media (max-width: 600px) {
    width: 64px;
    font-size: 0.7rem;
    span.circle { width: 34px; height: 34px; }
  }
`;

const Body = styled.div`
  flex: 1;
  min-height: 0;
  overflow-y: auto;
  padding: 18px 28px 8px;

  @media (max-width: 600px) { padding: 12px 16px 8px; }
`;

const StepLayout = styled.div`
  display: grid;
  grid-template-columns: 1fr 1.1fr;
  grid-template-areas:
    "title mockup"
    "text mockup";
  grid-template-rows: auto 1fr;
  column-gap: 28px;
  row-gap: 10px;
  align-items: start;
  animation: ${fadeIn} 0.25s ease-out;

  h3 {
    grid-area: title;
    align-self: end;
    margin: 0;
    font-size: 1.4rem;
  }

  @media (max-width: 760px) {
    grid-template-columns: 1fr;
    grid-template-areas: "title" "mockup" "text";
    grid-template-rows: auto;
    row-gap: 12px;
    h3 { font-size: 1.2rem; }
  }
`;

const MockupArea = styled.div`
  grid-area: mockup;
  align-self: center;
`;

const StepText = styled.div`
  grid-area: text;
  p {
    margin: 0 0 10px;
    color: #d4d4d4;
    font-size: 1rem;
    line-height: 1.55;
  }
  ul {
    margin: 0;
    padding-left: 20px;
    color: #d4d4d4;
    line-height: 1.55;
  }
  li { margin-bottom: 4px; }
`;

const Foot = styled.div`
  display: flex;
  gap: 10px;
  padding: 14px 24px 20px;
  border-top: 1px solid #262626;

  @media (max-width: 600px) { padding: 12px 16px 16px; }
`;

const NavButton = styled.button`
  flex: ${p => p.$primary ? 2 : 1};
  padding: 14px;
  border-radius: 10px;
  border: 1px solid ${p => p.$primary ? GREEN : '#3a3a3a'};
  background: ${p => p.$primary ? GREEN : 'transparent'};
  color: #fff;
  font-size: 1.05rem;
  font-weight: bold;
  cursor: pointer;

  &:disabled { visibility: hidden; }
`;

/* ---------- Mockup-Bausteine ---------- */

const Window = styled.div`
  background: #0b0b0b;
  border: 1px solid #333;
  border-radius: 12px;
  overflow: hidden;
  box-shadow: 0 10px 30px rgba(0, 0, 0, 0.5);
  user-select: none;
  pointer-events: none;
  font-size: 13px;
`;

const WindowBar = styled.div`
  display: flex;
  align-items: center;
  gap: 6px;
  padding: 8px 10px;
  background: #1c1c1c;
  border-bottom: 1px solid #2a2a2a;

  i {
    width: 10px;
    height: 10px;
    border-radius: 50%;
    display: inline-block;
    flex-shrink: 0;
  }
  b {
    margin-left: 8px;
    color: #9ca3af;
    font-size: 11px;
    font-weight: 600;
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
  }
`;

const MockToolbar = styled.div`
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 6px;
  padding: 8px;
  background: #1a1a1a;
  border-bottom: 1px solid #2a2a2a;
`;

const highlightRing = css`
  outline: 2px solid ${ACCENT};
  outline-offset: 2px;
  animation: ${pulse} 1.6s infinite;
  @media (prefers-reduced-motion: reduce) { animation: none; }
`;

const MockButton = styled.div`
  padding: 6px 9px;
  border-radius: 6px;
  color: #fff;
  font-weight: bold;
  font-size: 12px;
  background: ${p => p.$bg};
  opacity: ${p => p.$dim ? 0.45 : 1};
  ${p => p.$highlight && highlightRing}
`;

const MockSwatches = styled.div`
  display: flex;
  gap: 4px;
  border-radius: 4px;
  ${p => p.$highlight && highlightRing}

  span {
    width: 16px;
    height: 16px;
    border-radius: 3px;
    border: 1px solid #222;
  }
`;

const MockSaved = styled.div`
  margin-left: auto;
  padding: 3px 7px;
  border-radius: 6px;
  color: #22c55e;
  font-weight: bold;
  font-size: 12px;
  ${p => p.$highlight && highlightRing}
`;

const MockBoard = styled.div`
  position: relative;
  height: 230px;
  overflow: hidden;
  background: repeating-linear-gradient(0deg, #141414, #141414 20px, #161616 20px, #161616 40px);
`;

const MockNote = styled.div`
  position: absolute;
  left: ${p => p.$x}px;
  top: ${p => p.$y}px;
  width: ${p => p.$w}px;
  min-height: ${p => p.$h}px;
  background: ${p => p.$color || ACCENT};
  border: 2px solid #222;
  border-radius: 7px;
  box-shadow: 0 6px 16px rgba(0, 0, 0, 0.45);
  color: #111;
  display: flex;
  flex-direction: column;
`;

const MockNoteHead = styled.div`
  display: flex;
  align-items: center;
  gap: 6px;
  padding: 4px 6px;
  background: rgba(0, 0, 0, 0.08);
  font-weight: bold;
  font-size: 12px;

  em {
    flex: 1;
    font-style: normal;
    background: rgba(255, 255, 255, 0.4);
    border-radius: 3px;
    padding: 2px 5px;
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
  }
`;

const MockNoteText = styled.div`
  padding: 6px 8px;
  font-size: 12px;
  line-height: 1.35;
`;

const MockWave = styled.div`
  display: flex;
  align-items: center;
  gap: 2px;
  height: 32px;
  margin: 0 8px;
  padding: 0 6px;
  border-radius: 4px;
  background: rgba(255, 255, 255, 0.45);

  span {
    flex: 1;
    background: rgba(17, 24, 39, 0.6);
    border-radius: 1px;
  }
`;

const MockPlay = styled.span`
  display: inline-block;
  margin: 6px 8px;
  padding: 4px 9px;
  border-radius: 999px;
  background: #1f2937;
  color: #fff;
  font-weight: bold;
  font-size: 11px;
`;

const Progress = styled.div`
  margin: 8px;
  padding: 7px 9px;
  border-radius: 6px;
  background: #1f1f1f;
  color: ${ACCENT};
  font-weight: bold;
  font-size: 12px;

  div {
    margin-top: 6px;
    height: 6px;
    border-radius: 3px;
    background: #333;
    overflow: hidden;
  }
  div > span {
    display: block;
    height: 100%;
    width: 64%;
    background: ${ACCENT};
    animation: ${fill} 2.4s ease-in-out infinite alternate;
    @media (prefers-reduced-motion: reduce) { animation: none; }
  }
`;

const Callout = styled.div`
  position: absolute;
  left: ${p => p.$x}px;
  top: ${p => p.$y}px;
  z-index: 5;
  padding: 3px 8px;
  border-radius: 999px;
  background: ${ACCENT};
  color: #111;
  font-weight: 800;
  font-size: 11px;
  white-space: nowrap;
  box-shadow: 0 3px 10px rgba(0, 0, 0, 0.5);
`;

const Corner = styled.div`
  position: absolute;
  right: -2px;
  bottom: -2px;
  width: 14px;
  height: 14px;
  border-right: 3px solid ${ACCENT};
  border-bottom: 3px solid ${ACCENT};
  border-radius: 0 0 6px 0;
`;

const WAVE = [40, 70, 55, 90, 60, 35, 80, 65, 45, 85, 50, 75, 30, 60, 95, 55, 40, 70, 50, 65];

function MockWindow({ title, children }) {
  return (
    <Window aria-hidden="true">
      <WindowBar>
        <i style={{ background: '#ef4444' }} />
        <i style={{ background: '#f59e0b' }} />
        <i style={{ background: '#22c55e' }} />
        <b>Pinnwand: {title}</b>
      </WindowBar>
      {children}
    </Window>
  );
}

function Toolbar({ highlight, saved }) {
  return (
    <MockToolbar>
      <MockButton $bg={BLUE} $highlight={highlight === 'note'} $dim={highlight === 'audio'}>📝 Zettel schreiben</MockButton>
      <MockButton $bg={GREEN} $highlight={highlight === 'audio'} $dim={highlight === 'note'}>🎵 Musik hochladen</MockButton>
      <MockSwatches $highlight={highlight === 'color'}>
        {['#fbbf24', '#caffbf', '#a0c4ff', '#ffadad'].map(c => <span key={c} style={{ background: c }} />)}
      </MockSwatches>
      {saved && <MockSaved $highlight={highlight === 'saved'}>✓ Gespeichert</MockSaved>}
    </MockToolbar>
  );
}

function AudioNote({ x, y, w = 210, title = '1 – Einmarsch' }) {
  return (
    <MockNote $x={x} $y={y} $w={w} $h={118}>
      <MockNoteHead><em>{title}</em>✕</MockNoteHead>
      <div><MockPlay>▶ Play</MockPlay><span style={{ fontSize: 11, fontWeight: 600 }}>einmarsch.mp3</span></div>
      <MockWave>{WAVE.map((h, i) => <span key={i} style={{ height: `${h}%` }} />)}</MockWave>
      <div style={{ display: 'flex', justifyContent: 'space-between', padding: '4px 8px', fontSize: 10, fontWeight: 600 }}>
        <span>00:00</span><span>02:45</span>
      </div>
    </MockNote>
  );
}

/* ---------- Die vier Schritte ---------- */

const buildSteps = (name) => [
  {
    short: 'Musik',
    title: '🎵 Musik hochladen',
    text: (
      <>
        <p>Tippe auf <strong style={{ color: '#4ade80' }}>„Musik hochladen“</strong> und wähle die Datei auf deinem Handy oder Computer aus.</p>
        <ul>
          <li>Am besten MP3 oder WAV, höchstens 100 MB.</li>
          <li>Warte, bis die Prozent-Anzeige fertig ist. Dann erscheint ein Zettel mit dem Lied.</li>
          <li>Mit <strong>▶ Play</strong> prüfst du, ob es die richtige Datei ist.</li>
          <li>Mehrere Lieder? Einfach nacheinander hochladen und die Reihenfolge in den Titel schreiben, z.B. „1 – Einmarsch“.</li>
        </ul>
      </>
    ),
    mockup: (
      <MockWindow title={name}>
        <Toolbar highlight="audio" />
        <Progress>⏳ Musik wird hochgeladen …<div><span /></div></Progress>
        <MockBoard style={{ height: 170 }}>
          <AudioNote x={14} y={14} />
          <Callout $x={150} $y={136}>← Dein Lied</Callout>
        </MockBoard>
      </MockWindow>
    )
  },
  {
    short: 'Zettel',
    title: '📝 Wünsche aufschreiben',
    text: (
      <>
        <p>Tippe auf <strong style={{ color: '#93c5fd' }}>„Zettel schreiben“</strong>. Oben auf den Zettel kommt ein kurzer Titel, darunter tippst du einfach los.</p>
        <ul>
          <li><strong>Musik:</strong> Wann soll welches Lied starten? (z.B. „wenn wir stehen“)</li>
          <li><strong>Mikrofone:</strong> Wie viele? Handmikrofon oder Headset?</li>
          <li><strong>Licht:</strong> Farben, Stimmung, dunkel am Ende?</li>
          <li><strong>Sonstiges:</strong> Nebel, Requisiten, Einmarsch durch den Saal …</li>
        </ul>
      </>
    ),
    mockup: (
      <MockWindow title={name}>
        <Toolbar highlight="note" />
        <MockBoard>
          <MockNote $x={12} $y={14} $w={156} $h={130} $color="#fbbf24">
            <MockNoteHead><em>Licht</em>✕</MockNoteHead>
            <MockNoteText>
              Beim Einmarsch rotes Licht.<br />
              Am Ende kurz dunkel.
            </MockNoteText>
          </MockNote>
          <MockNote $x={178} $y={56} $w={160} $h={110} $color="#caffbf">
            <MockNoteHead><em>Mikrofone</em>✕</MockNoteHead>
            <MockNoteText>2 Headsets für die Sprecher<span style={{ borderLeft: '2px solid #111', marginLeft: 1 }} /></MockNoteText>
          </MockNote>
          <Callout $x={14} $y={198}>Titel oben, Text darunter</Callout>
        </MockBoard>
      </MockWindow>
    )
  },
  {
    short: 'Ändern',
    title: '✋ Zettel ändern und ordnen',
    text: (
      <>
        <ul>
          <li><strong>Ändern:</strong> In den Zettel tippen und lostippen.</li>
          <li><strong>Verschieben:</strong> Den Zettel an der oberen Leiste festhalten und ziehen.</li>
          <li><strong>Größer machen:</strong> An der Ecke unten rechts ziehen.</li>
          <li><strong>Farbe:</strong> Vor dem Erstellen oben eine Farbe antippen.</li>
          <li><strong>Löschen:</strong> Auf das <strong>✕</strong> oben rechts am Zettel tippen.</li>
        </ul>
        <p style={{ marginTop: 10 }}>Schreibt dir die Technik eine Rückfrage auf die Pinnwand, kannst du deine Antwort einfach direkt dazuschreiben.</p>
      </>
    ),
    mockup: (
      <MockWindow title={name}>
        <Toolbar highlight="color" />
        <MockBoard>
          <MockNote $x={50} $y={52} $w={210} $h={120} $color="#a0c4ff">
            <MockNoteHead><em>Frage der Technik</em>✕</MockNoteHead>
            <MockNoteText>Braucht ihr Mikrofone?<br /><strong>→ Ja, zwei Headsets!</strong></MockNoteText>
            <Corner />
          </MockNote>
          <Callout $x={56} $y={16}>✋ Hier festhalten &amp; ziehen ↓</Callout>
          <Callout $x={226} $y={16}>✕ löschen ↓</Callout>
          <Callout $x={146} $y={186}>Größe ändern ↗</Callout>
        </MockBoard>
      </MockWindow>
    )
  },
  {
    short: 'Fertig',
    title: '✓ Fertig – alles gespeichert',
    text: (
      <>
        <p>Du musst nichts abschicken. Sobald oben rechts <strong style={{ color: '#4ade80' }}>„✓ Gespeichert“</strong> steht, hat die Technik alles.</p>
        <ul>
          <li>Danach kannst du die Seite einfach schließen.</li>
          <li>Mit demselben Link kommst du jederzeit wieder und kannst etwas ergänzen.</li>
          <li>Schau ruhig ab und zu rein, falls die Technik eine Rückfrage hat.</li>
          <li>Gib den Link nur an Leute aus deiner Gruppe weiter.</li>
        </ul>
        <p style={{ marginTop: 10, color: '#a3a3a3' }}>
          Diese Anleitung findest du jederzeit oben rechts unter <strong>„❓ Anleitung“</strong>.
          Klappt etwas nicht? Melde dich bei der Person, die dir den Link geschickt hat.
        </p>
      </>
    ),
    mockup: (
      <MockWindow title={name}>
        <Toolbar highlight="saved" saved />
        <MockBoard>
          <AudioNote x={12} y={14} w={180} />
          <MockNote $x={168} $y={80} $w={160} $h={100} $color="#fbbf24">
            <MockNoteHead><em>Licht</em>✕</MockNoteHead>
            <MockNoteText>Beim Einmarsch rotes Licht.</MockNoteText>
          </MockNote>
        </MockBoard>
      </MockWindow>
    )
  }
];

export default function GastPinnwandHilfe({ programmpunktName, onClose }) {
  const [step, setStep] = useState(0);
  const steps = buildSteps(programmpunktName || 'Euer Auftritt');
  const current = steps[step];
  const isLast = step === steps.length - 1;

  useEffect(() => {
    const onKey = (event) => {
      if (event.key === 'Escape') onClose();
      if (event.key === 'ArrowRight') setStep(s => Math.min(steps.length - 1, s + 1));
      if (event.key === 'ArrowLeft') setStep(s => Math.max(0, s - 1));
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose, steps.length]);

  return (
    <Overlay role="dialog" aria-modal="true" aria-labelledby="gast-hilfe-titel">
      <Dialog>
        <Head>
          <Title id="gast-hilfe-titel">👋 So funktioniert deine Pinnwand</Title>
          <Subtitle>
            Hier gibst du der Technik (Ton und Licht) eure Musik und eure Wünsche
            {programmpunktName ? <> für „<strong style={{ color: '#fff' }}>{programmpunktName}</strong>“</> : null}.
            Vier kurze Schritte:
          </Subtitle>
          <Stepper>
            {steps.map((s, index) => (
              <StepDot
                key={s.short}
                $active={index === step}
                $done={index < step}
                onClick={() => setStep(index)}
                aria-current={index === step ? 'step' : undefined}
              >
                <span className="circle">{index < step ? '✓' : index + 1}</span>
                {s.short}
              </StepDot>
            ))}
          </Stepper>
        </Head>

        <Body>
          <StepLayout key={step}>
            <h3>{current.title}</h3>
            <MockupArea>{current.mockup}</MockupArea>
            <StepText>{current.text}</StepText>
          </StepLayout>
        </Body>

        <Foot>
          <NavButton onClick={() => setStep(s => s - 1)} disabled={step === 0}>← Zurück</NavButton>
          {isLast ? (
            <NavButton $primary onClick={onClose} autoFocus>Verstanden – los geht’s!</NavButton>
          ) : (
            <NavButton $primary onClick={() => setStep(s => s + 1)}>Weiter →</NavButton>
          )}
        </Foot>
      </Dialog>
    </Overlay>
  );
}
