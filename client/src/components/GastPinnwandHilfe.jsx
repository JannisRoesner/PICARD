import React, { useEffect } from 'react';
import styled from 'styled-components';

// Anleitung für Mitwirkende. Bewusst einfach formuliert, ohne Fachbegriffe.

const Overlay = styled.div`
  position: fixed;
  inset: 0;
  z-index: 100000;
  background: rgba(0, 0, 0, 0.75);
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 12px;
`;

const Dialog = styled.div`
  background: #fff;
  color: #111;
  border-radius: 12px;
  width: 100%;
  max-width: 640px;
  max-height: 100%;
  display: flex;
  flex-direction: column;
  box-shadow: 0 12px 40px rgba(0, 0, 0, 0.5);
`;

const DialogHeader = styled.div`
  padding: 18px 20px 10px;
  border-bottom: 1px solid #e5e7eb;
`;

const DialogTitle = styled.h2`
  margin: 0 0 6px;
  font-size: 1.35rem;
`;

const Intro = styled.p`
  margin: 0;
  font-size: 1rem;
  line-height: 1.5;
  color: #333;
`;

const DialogBody = styled.div`
  overflow-y: auto;
  padding: 6px 20px 10px;
`;

const Step = styled.section`
  display: flex;
  gap: 14px;
  padding: 14px 0;
  border-bottom: 1px solid #f0f0f0;

  &:last-child { border-bottom: none; }
`;

const StepIcon = styled.div`
  flex-shrink: 0;
  width: 44px;
  height: 44px;
  border-radius: 50%;
  background: ${props => props.bg || '#f3f4f6'};
  display: flex;
  align-items: center;
  justify-content: center;
  font-size: 1.4rem;
`;

const StepText = styled.div`
  font-size: 0.98rem;
  line-height: 1.5;

  h3 {
    margin: 0 0 4px;
    font-size: 1.05rem;
  }

  ul {
    margin: 6px 0 0;
    padding-left: 20px;
  }

  li { margin-bottom: 2px; }
`;

const Pill = styled.span`
  display: inline-block;
  padding: 1px 8px;
  border-radius: 6px;
  color: #fff;
  font-weight: bold;
  white-space: nowrap;
  background: ${props => props.bg};
`;

const Hint = styled.div`
  margin: 10px 0 4px;
  padding: 10px 12px;
  border-radius: 8px;
  background: #fef3c7;
  font-size: 0.92rem;
  line-height: 1.45;
`;

const DialogFooter = styled.div`
  padding: 12px 20px 18px;
  border-top: 1px solid #e5e7eb;
`;

const CloseButton = styled.button`
  width: 100%;
  padding: 14px;
  border: none;
  border-radius: 10px;
  background: #16a34a;
  color: #fff;
  font-size: 1.1rem;
  font-weight: bold;
  cursor: pointer;

  &:hover { background: #15803d; }
`;

export default function GastPinnwandHilfe({ programmpunktName, onClose }) {
  useEffect(() => {
    const onKey = (event) => { if (event.key === 'Escape') onClose(); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  return (
    <Overlay role="dialog" aria-modal="true" aria-labelledby="gast-hilfe-titel">
      <Dialog>
        <DialogHeader>
          <DialogTitle id="gast-hilfe-titel">👋 So funktioniert deine Pinnwand</DialogTitle>
          <Intro>
            Hier gibst du der Technik (Ton und Licht) alles für euren Auftritt
            {programmpunktName ? <> „<strong>{programmpunktName}</strong>“</> : null}: eure Musik und
            eure Wünsche. <strong>Alles wird automatisch gespeichert</strong>, du musst nichts abschicken.
          </Intro>
        </DialogHeader>

        <DialogBody>
          <Step>
            <StepIcon bg="#dcfce7">🎵</StepIcon>
            <StepText>
              <h3>1. Musik hochladen</h3>
              Tippe auf <Pill bg="#16a34a">🎵 Musik hochladen</Pill> und wähle die Datei aus
              (z.B. MP3 oder WAV, höchstens 50 MB).
              <ul>
                <li>Warte, bis die Prozent-Anzeige fertig ist. Dann erscheint ein Zettel mit dem Lied.</li>
                <li>Mit <strong>▶ Play</strong> kannst du prüfen, ob es die richtige Datei ist.</li>
                <li>Mehrere Lieder? Einfach nacheinander einzeln hochladen.</li>
                <li>Tipp: Schreib die Reihenfolge in den Titel des Zettels, z.B. „1 – Einmarsch“, „2 – Tanz“.</li>
              </ul>
            </StepText>
          </Step>

          <Step>
            <StepIcon bg="#dbeafe">📝</StepIcon>
            <StepText>
              <h3>2. Wünsche aufschreiben</h3>
              Tippe auf <Pill bg="#2563eb">📝 Zettel schreiben</Pill>. Oben auf den Zettel kommt
              ein kurzer Titel, darunter tippst du deinen Text. Schreib zum Beispiel:
              <ul>
                <li><strong>Musik:</strong> Wann soll welches Lied starten? (z.B. „wenn wir stehen“ oder „auf Handzeichen“)</li>
                <li><strong>Mikrofone:</strong> Wie viele? Handmikrofon oder am Kopf (Headset)?</li>
                <li><strong>Licht:</strong> Farben, Stimmung, dunkel am Ende?</li>
                <li><strong>Sonstiges:</strong> Nebel, Requisiten, Einmarsch durch den Saal …</li>
              </ul>
            </StepText>
          </Step>

          <Step>
            <StepIcon>✋</StepIcon>
            <StepText>
              <h3>3. Zettel ändern, verschieben, löschen</h3>
              <ul>
                <li><strong>Ändern:</strong> Einfach in den Zettel tippen.</li>
                <li><strong>Verschieben:</strong> Den Zettel an der oberen Leiste festhalten und ziehen.</li>
                <li><strong>Größer machen:</strong> Am Rand oder an der Ecke unten rechts ziehen.</li>
                <li><strong>Löschen:</strong> Auf das <strong>✕</strong> oben rechts am Zettel tippen.</li>
              </ul>
            </StepText>
          </Step>

          <Step>
            <StepIcon>🎛️</StepIcon>
            <StepText>
              <h3>4. Rückfragen der Technik</h3>
              Manchmal schreibt die Technik selbst einen Zettel auf deine Pinnwand, z.B. mit einer Frage.
              Du kannst ihn genauso bearbeiten: Schreib deine Antwort einfach direkt dazu.
              Schau ruhig ab und zu wieder rein.
            </StepText>
          </Step>

          <Step>
            <StepIcon bg="#dcfce7">✓</StepIcon>
            <StepText>
              <h3>5. Fertig</h3>
              Oben rechts steht <strong style={{ color: '#16a34a' }}>„✓ Gespeichert“</strong>, sobald alles
              angekommen ist. Danach kannst du die Seite einfach schließen. Mit demselben Link kommst
              du jederzeit wieder hierher und kannst etwas ergänzen.
            </StepText>
          </Step>

          <Hint>
            🔒 Bitte gib diesen Link nur an Leute aus deiner Gruppe weiter. Wenn etwas nicht klappt,
            melde dich bei der Person, die dir den Link geschickt hat.
            <br />
            Diese Anleitung findest du jederzeit wieder oben rechts unter <strong>„❓ Anleitung“</strong>.
          </Hint>
        </DialogBody>

        <DialogFooter>
          <CloseButton onClick={onClose} autoFocus>Verstanden – los geht’s!</CloseButton>
        </DialogFooter>
      </Dialog>
    </Overlay>
  );
}
