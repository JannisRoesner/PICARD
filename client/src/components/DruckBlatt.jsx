import React from 'react';
import { formatGesamtdauer } from './ui';
import './DruckBlatt.css';

const formatDauer = (sekunden) => (sekunden
  ? `${(sekunden / 60).toLocaleString('de-DE', { maximumFractionDigits: 1 })} min`
  : '–');
const musik = (vonCD) => (vonCD ? 'CD' : 'Kapelle');

// Vorgabetexte aus der Datenbank sind auf dem Blatt nur Platzverschwendung.
const LEERTEXTE = ['Es wurde kein Moderationstext hinterlegt', 'Es wurden keine Notizen hinterlegt'];
const eigenerText = (text) => (LEERTEXTE.includes((text || '').trim().replace(/\.$/, '')) ? '' : (text || '').trim());

const Name = ({ pp, mitDauer = false }) => (
  <>
    <div className="druckblatt-name">{pp.name}</div>
    <div className="druckblatt-neben">{[pp.typ, mitDauer && pp.dauer && formatDauer(pp.dauer)].filter(Boolean).join(' · ')}</div>
  </>
);

const Text = ({ titel, children }) => (children
  ? <div className="druckblatt-text"><strong>{titel}</strong>{children}</div>
  : null);

const Zettel = ({ note }) => (
  <div className="druckblatt-zettel" style={{ background: note.color || '#fff3cd' }}>
    <strong>{note.title || (note.type === 'audio' ? 'Musik' : 'Notiz')}</strong>
    {'\n'}
    {note.type === 'audio' ? `Audio-Datei: ${note.audioName || 'ohne Namen'}` : note.text}
  </div>
);

const nameSpalte = (breite) => ({ titel: 'Programmpunkt', breite, inhalt: (pp) => <Name pp={pp} mitDauer /> });

export const BLAETTER = [
  {
    id: 'programm',
    name: 'Programm',
    beschreibung: 'Reihenfolge und Dauer, zum Aushängen oder Verteilen',
    format: 'hoch',
    spalten: [
      { titel: 'Programmpunkt', inhalt: (pp) => <Name pp={pp} /> },
      { titel: 'Dauer', breite: '24mm', klasse: 'rechts', inhalt: (pp) => formatDauer(pp.dauer) }
    ]
  },
  {
    id: 'moderation',
    name: 'Moderation',
    beschreibung: 'An- und Abmoderation, Notizen und Namen',
    format: 'quer',
    spalten: [
      {
        titel: 'Programmpunkt',
        breite: '62mm',
        inhalt: (pp) => (
          <>
            <Name pp={pp} mitDauer />
            <div className="druckblatt-neben">Einzug: {musik(pp.einzugCD)}, Auszug: {musik(pp.auszugCD)}</div>
          </>
        )
      },
      {
        titel: 'Moderation',
        inhalt: (pp) => ([pp.anmoderation, pp.abmoderation, pp.notizen].some(eigenerText)
          ? (
            <>
              <Text titel="Anmoderation">{eigenerText(pp.anmoderation)}</Text>
              <Text titel="Abmoderation">{eigenerText(pp.abmoderation)}</Text>
              <Text titel="Notizen">{eigenerText(pp.notizen)}</Text>
            </>
          )
          : <span className="druckblatt-neben">Noch keine Texte</span>)
      },
      {
        titel: 'Personen',
        breite: '62mm',
        inhalt: (pp) => (
          <>
            <Text titel="Trainer">{pp.trainer}</Text>
            <Text titel="Betreuer">{pp.betreuer}</Text>
            <Text titel="Namen">{(pp.namensliste || []).join(', ')}</Text>
          </>
        )
      }
    ]
  },
  {
    id: 'technik',
    name: 'Technik',
    beschreibung: 'Einzug, Auszug und Zettel der Pinnwand',
    format: 'quer',
    spalten: [
      nameSpalte('80mm'),
      { titel: 'Einzug', breite: '22mm', inhalt: (pp) => musik(pp.einzugCD) },
      { titel: 'Auszug', breite: '22mm', inhalt: (pp) => musik(pp.auszugCD) },
      {
        titel: 'Pinnwand',
        inhalt: (pp) => ((pp.pinboardNotes || []).length > 0
          ? pp.pinboardNotes.map((note, index) => <Zettel key={note.id || index} note={note} />)
          : <span className="druckblatt-neben">Keine Zettel</span>)
      }
    ]
  },
  {
    id: 'kulissen',
    name: 'Kulissen',
    beschreibung: 'Bühnenaufbau, Einzug und Auszug',
    format: 'quer',
    spalten: [
      nameSpalte('95mm'),
      { titel: 'Bühne', inhalt: (pp) => (pp.buehne || '').replace(/^Bühne:\s*/i, '') || 'frei' },
      { titel: 'Einzug', breite: '28mm', inhalt: (pp) => musik(pp.einzugCD) },
      { titel: 'Auszug', breite: '28mm', inhalt: (pp) => musik(pp.auszugCD) }
    ]
  }
];

// qrSvg stammt aus der QR-Bibliothek und enthält keine Eingaben von Nutzern.
export function DruckBlatt({ blatt, sitzung, titel, stand, qrSvg }) {
  const punkte = sitzung.programmpunkte || [];
  return (
    <div className="druckblatt">
      <div className="druckblatt-kopf">
        <div>
          <h1>{titel}</h1>
          <p>
            {blatt.name} · {punkte.length} {punkte.length === 1 ? 'Programmpunkt' : 'Programmpunkte'} · {formatGesamtdauer(punkte)}
          </p>
          <p>Stand {stand} Uhr, Änderungen vorbehalten</p>
        </div>
        {qrSvg && (
          <div className="druckblatt-live">
            <div>Aktueller Stand:<br />{window.location.host}/programmansicht</div>
            <div dangerouslySetInnerHTML={{ __html: qrSvg }} />
          </div>
        )}
      </div>
      <table>
        <thead>
          <tr>
            <th className="nr">Nr.</th>
            {blatt.spalten.map((s) => <th key={s.titel} className={s.klasse} style={{ width: s.breite }}>{s.titel}</th>)}
          </tr>
        </thead>
        <tbody>
          {punkte.map((pp, index) => (
            <tr key={pp.id}>
              <td className="nr">{pp.nummer ?? index + 1}</td>
              {blatt.spalten.map((s) => <td key={s.titel} className={s.klasse}>{s.inhalt(pp)}</td>)}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
