import React, { useState } from 'react';
import styled from 'styled-components';
import { Button, Dialog, DialogButtons } from './ui';
import {
  SCHRIFT_MAX, SCHRIFT_MIN, SCHRIFT_STANDARD, getModerationSchrift, setModerationSchrift
} from '../utils/moderationSchrift';

const SliderLabel = styled.label`
  display: flex;
  justify-content: space-between;
  font-weight: bold;
`;

const Slider = styled.input`
  display: block;
  width: 100%;
  height: 44px;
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
  height: 210px;
  margin-top: 8px;
  padding: 12px;
  overflow: auto;
  border: 1px solid #555;
  border-radius: 6px;
  background: #2d2d2d;
  color: #fff;
  font-size: calc(1.1rem * var(--moderation-schrift, 1));
  line-height: 1.3;
  overflow-wrap: anywhere;
`;

const VorschauName = styled.div`
  margin-top: 10px;
  font-size: calc(1rem * var(--moderation-schrift, 1));
`;

const VorschauTrainer = styled.div`
  margin-top: 10px;
  color: #32cd32;
`;

function SchriftgroesseDialog({ onClose }) {
  const [prozent, setProzent] = useState(getModerationSchrift);

  const aendern = (wert) => {
    setProzent(wert);
    setModerationSchrift(wert);
  };

  return (
    <Dialog title="Schriftgröße Moderation" onClose={onClose}>
      <p>
        Für Moderationstexte, Notizen, Namensliste sowie Trainer und Betreuer.
        Die Größe gilt nur auf diesem Gerät und wird sofort übernommen.
      </p>
      <SliderLabel htmlFor="moderation-schrift">
        Schriftgröße <span>{prozent} %</span>
      </SliderLabel>
      <Slider
        id="moderation-schrift"
        data-autofocus
        type="range"
        min={SCHRIFT_MIN}
        max={SCHRIFT_MAX}
        step={10}
        value={prozent}
        aria-valuetext={`${prozent} Prozent`}
        onChange={(e) => aendern(Number(e.target.value))}
      />
      <Vorschau role="group" aria-label="Vorschau">
        Liebe Närrinnen und Narren, herzlich willkommen!
        <VorschauName>Erika Mustermann</VorschauName>
        <VorschauTrainer>Trainer: Max Mustermann</VorschauTrainer>
      </Vorschau>
      <DialogButtons>
        <Button type="button" onClick={() => aendern(SCHRIFT_STANDARD)} disabled={prozent === SCHRIFT_STANDARD}>
          Zurücksetzen
        </Button>
        <Button type="button" $variant="primary" onClick={onClose}>Fertig</Button>
      </DialogButtons>
    </Dialog>
  );
}

export default SchriftgroesseDialog;
