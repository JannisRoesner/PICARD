import React, { useState } from 'react';
import styled from 'styled-components';
import { Button, Dialog, DialogButtons } from './ui';
import {
  SCHRIFT_MAX, SCHRIFT_MIN, SCHRIFT_STANDARD, aendereModerationSchrift, schriftStyle, useModerationSchrift
} from '../hooks/useModerationSchrift';

const SliderLabel = styled.label`
  display: flex;
  justify-content: space-between;
  font-weight: bold;
`;

const Slider = styled.input`
  display: block;
  width: 100%;
  height: 40px;
  margin: 0;
  padding: 0;
  border: none;
  background: transparent;
  accent-color: #fbbf24;
  cursor: pointer;

  &:focus {
    box-shadow: none;
  }

  &:focus-visible {
    outline: 3px solid #fff;
    outline-offset: -3px;
  }
`;

/* Feste Höhe, damit der Slider beim Ziehen nicht wandert */
const Vorschau = styled.div`
  height: 190px;
  margin-top: 8px;
  padding: 12px;
  overflow: auto;
  border: 1px solid #555;
  border-radius: 6px;
  background: #2d2d2d;
  color: #fff;
  font-size: calc(1.1rem * var(--schrift-texte));
  line-height: 1.3;
  overflow-wrap: anywhere;
`;

const VorschauName = styled.div`
  margin-top: 10px;
  font-size: calc(1rem * var(--schrift-namen));
`;

const VorschauTrainer = styled.div`
  margin-top: 10px;
  color: #32cd32;
  font-size: calc(1.1rem * var(--schrift-trainer));
`;

const Status = styled.div`
  min-height: 1.45em;
  margin-top: 8px;
  color: ${(props) => (props.$error ? '#ff8080' : '#aaa')};
  font-size: 0.95rem;
`;

const SLIDER = [
  { key: 'texte', label: 'Moderationstexte und Notizen' },
  { key: 'namen', label: 'Namensliste' },
  { key: 'trainer', label: 'Trainer und Betreuer' }
];

const STATUS_TEXT = {
  speichert: 'Speichern…',
  gespeichert: 'Gespeichert',
  fehler: 'Nicht gespeichert. Bitte die Verbindung prüfen und den Slider noch einmal bewegen.'
};

function SchriftgroesseDialog({ onClose }) {
  const werte = useModerationSchrift();
  const [status, setStatus] = useState('');
  const istStandard = SLIDER.every(({ key }) => werte[key] === SCHRIFT_STANDARD[key]);

  return (
    <Dialog title="Schriftgröße Moderation" onClose={onClose}>
      <p>Gilt für die Moderationsansicht auf allen Geräten und wird sofort übernommen.</p>
      {SLIDER.map(({ key, label }, index) => (
        <div key={key}>
          <SliderLabel htmlFor={`schrift-${key}`}>
            {label} <span>{werte[key]} %</span>
          </SliderLabel>
          <Slider
            id={`schrift-${key}`}
            data-autofocus={index === 0 ? true : undefined}
            type="range"
            min={SCHRIFT_MIN}
            max={SCHRIFT_MAX}
            step={10}
            value={werte[key]}
            aria-valuetext={`${werte[key]} Prozent`}
            onChange={(e) => aendereModerationSchrift({ [key]: Number(e.target.value) }, setStatus)}
          />
        </div>
      ))}
      <Vorschau role="group" aria-label="Vorschau" style={schriftStyle(werte)}>
        Liebe Närrinnen und Narren!
        <VorschauName>Erika Mustermann</VorschauName>
        <VorschauTrainer>Trainer: Max Mustermann</VorschauTrainer>
      </Vorschau>
      <Status role="status" $error={status === 'fehler'}>{STATUS_TEXT[status]}</Status>
      <DialogButtons style={{ marginTop: 8 }}>
        <Button type="button" onClick={() => aendereModerationSchrift(SCHRIFT_STANDARD, setStatus)} disabled={istStandard}>
          Zurücksetzen
        </Button>
        <Button type="button" $variant="primary" onClick={onClose}>Fertig</Button>
      </DialogButtons>
    </Dialog>
  );
}

export default SchriftgroesseDialog;
