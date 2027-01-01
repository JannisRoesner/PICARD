import React, { useEffect } from 'react';
import styled from 'styled-components';
import RechtlicheLinks, { useRechtliches } from './RechtlicheLinks';

// Öffentliche Seite ohne Login. Der Text beschreibt, was server.js, db.js und der
// Browser-Teil tatsächlich speichern. Bei neuen Daten, Cookies oder externen
// Diensten hier mit anpassen (und das Datum unten). Angaben zum Betreiber gehören nicht
// hierher, sie werden unter Verwaltung → Rechtliches eingetragen.
const STAND = '28. Dezember 2026';

const Page = styled.main`
  max-width: 760px;
  margin: 0 auto;
  padding: 32px 20px 48px;
  color: #ddd;
  line-height: 1.6;
  overflow-wrap: anywhere;

  h1 { color: #fbbf24; }
  h2 { color: #fff; font-size: 1.25rem; margin: 32px 0 8px; }
  p { margin: 0 0 12px; }
  ul { margin: 0 0 12px; padding-left: 22px; }
  .eingetragen { white-space: pre-line; }
  li { margin-bottom: 6px; }
  a { color: #fbbf24; min-height: 0; min-width: 0; }
`;

export default function Datenschutz() {
  const angaben = useRechtliches();
  useEffect(() => { document.title = 'Datenschutz – PICARD'; }, []);

  return (
    <Page>
      <h1>Datenschutzerklärung</h1>
      <p>
        PICARD ist ein internes Werkzeug für den Ablauf von Karnevalssitzungen: Programm, Moderation,
        Technik und Kulissen. Hier steht, welche personenbezogenen Daten dabei verarbeitet werden.
      </p>

      <h2>Verantwortlicher</h2>
      {angaben && (angaben.verantwortlicher
        ? <p className="eingetragen">{angaben.verantwortlicher}</p>
        : <p>Verantwortlich ist der Verein, der diese Sitzungen veranstaltet und PICARD betreibt.</p>)}

      <h2>Daten zu den Sitzungen</h2>
      <p>Für die Planung und Durchführung einer Sitzung speichert PICARD, was die Beteiligten eintragen:</p>
      <ul>
        <li>Programmpunkte mit Name, Art, Dauer, Musik- und Bühnenangaben</li>
        <li>Namen der Mitwirkenden sowie von Trainern und Betreuern</li>
        <li>Moderationstexte und Notizen</li>
        <li>Pinnwände mit Notizen und hochgeladenen Audio-Dateien, auch von Mitwirkenden, die dafür einen Link erhalten haben</li>
        <li>Angaben, die Mitwirkende über ihren Link machen: Trainer und Betreuer, die Namen aller, die auf der Bühne stehen, sowie Wünsche zu Musik, Mikrofon und Licht</li>
        <li>Zettel, also kurze Nachrichten zwischen den Bereichen, mit Text, Uhrzeit und absendendem Bereich (z.B. „Technik“), nicht mit dem Namen der Person</li>
      </ul>
      <p>
        Die Angaben stammen von den Mitwirkenden selbst oder von Personen, die die Sitzung für den Verein
        vorbereiten. Rechtsgrundlage ist unser berechtigtes Interesse, unsere Veranstaltungen zu
        organisieren (Art. 6 Abs. 1 lit. f DSGVO).
      </p>

      <h2>Wer die Daten sieht</h2>
      <ul>
        <li>Ohne Anmeldung sichtbar sind die Namen der Sitzungen und zu jedem Programmpunkt Name, Art, Dauer, Musik- und Bühnenangaben.</li>
        <li>Mitwirkendenlisten, Moderationstexte, Notizen und Pinnwände sehen nur Personen mit dem Passwort. Wer einen Pinnwand-Link hat, sieht und ändert die Pinnwand und die Angaben dieses einen Programmpunkts, also auch dessen Namensliste, Trainer und Betreuer.</li>
        <li>Audio-Dateien lassen sich über ihre zufällig erzeugte Adresse abrufen. Diese Adresse steht nur auf der jeweiligen Pinnwand.</li>
        <li>Zettel sehen die Helferinnen und Helfer der Sitzung. Hat der Verein eine Helfer-PIN festgelegt, ist sie dafür nötig.</li>
        <li>Wer angemeldet ist, kann das Programm für die Veranstaltung ausdrucken oder als Datei sichern.</li>
      </ul>
      <p>
        Technisch hat Zugriff, wer den Server für den Verein betreibt. An andere Stellen geben wir die
        Daten nicht weiter, und wir nutzen sie nicht für Werbung.
      </p>

      <h2>Aufruf der Seite</h2>
      <p>
        Beim Aufruf überträgt dein Browser technisch notwendige Daten, vor allem deine IP-Adresse. Sie
        wird gebraucht, um dir die Seite auszuliefern. PICARD schreibt IP-Adressen weder in die Datenbank
        noch in ein Protokoll. Nur zum Schutz vor Angriffen zählt PICARD falsche Anmeldungen und
        Nachrichten pro IP-Adresse. Diese Zähler liegen im Arbeitsspeicher und werden nach
        höchstens rund zehn Minuten gelöscht.
      </p>
      <p>
        Der vorgeschaltete Webserver, der die verschlüsselte Verbindung (HTTPS) bereitstellt, kann
        Zugriffe mit IP-Adresse, Zeitpunkt und aufgerufener Adresse protokollieren, um Störungen und
        Angriffe zu erkennen.
      </p>
      {angaben?.hosting && <p className="eingetragen">{angaben.hosting}</p>}
      <p>
        Rechtsgrundlage ist jeweils unser berechtigtes Interesse an einem sicheren Betrieb
        (Art. 6 Abs. 1 lit. f DSGVO).
      </p>

      <h2>Cookies und Speicher im Browser</h2>
      <p>PICARD verwendet nur, was für die Funktion nötig ist:</p>
      <ul>
        <li><strong>connect.sid</strong>: hält dich nach dem Login mit Passwort angemeldet, bis 30 Tage nach der letzten Nutzung oder bis zum Abmelden</li>
        <li><strong>picard_helfer</strong>: merkt sich, dass auf diesem Gerät die Helfer-PIN eingegeben wurde, höchstens 400 Tage nach dem letzten Besuch</li>
        <li><strong>Lokaler Speicher</strong>: merkt sich auf Pinnwänden für Mitwirkende, dass du die Anleitung schon gesehen hast, und nach dem Ändern in den Einstellungen die Schriftgröße der Moderationsansicht</li>
        <li><strong>Offline-Speicher</strong>: hält in der Technik-Ansicht die Audio-Dateien der Sitzung bereit, damit die Musik auch ohne Internet läuft</li>
      </ul>
      <p>
        Die beiden Cookies werden erst nach dem Login oder der PIN-Eingabe gesetzt. Eine Einwilligung ist dafür
        nicht erforderlich (§ 25 Abs. 2 Nr. 2 TDDDG). Du kannst alles jederzeit in den
        Einstellungen deines Browsers löschen.
      </p>
      <p>
        PICARD enthält keine Statistik-, Werbe- oder Tracking-Dienste und lädt keine Inhalte von
        fremden Servern, auch keine Schriftarten.
      </p>

      <h2>Speicherdauer</h2>
      <p>
        Die Daten einer Sitzung bleiben gespeichert, bis der Verein die Sitzung in PICARD löscht. Dabei
        werden auch alle Programmpunkte, Namen, Texte, Pinnwände, Audio-Dateien und Zettel dieser
        Sitzung gelöscht. Einzelne Angaben löschen oder berichtigen wir auf Anfrage schon vorher, soweit
        nichts dagegen spricht. Abgelaufene Anmeldungen entfernt PICARD automatisch.
      </p>
      {angaben?.speicherdauer && <p className="eingetragen">{angaben.speicherdauer}</p>}

      <h2>Deine Rechte</h2>
      <p>
        Du hast nach der DSGVO das Recht auf Auskunft (Art. 15), Berichtigung (Art. 16), Löschung
        (Art. 17), Einschränkung der Verarbeitung (Art. 18) und Datenübertragbarkeit (Art. 20), jeweils
        unter den gesetzlichen Voraussetzungen.
      </p>
      <p>
        <strong>Widerspruchsrecht (Art. 21): Du kannst der Verarbeitung, die auf unserem berechtigten
        Interesse beruht, jederzeit aus Gründen widersprechen, die sich aus deiner besonderen Situation
        ergeben.</strong>
      </p>
      <p>
        Wende dich dafür an die oben genannte Stelle. Außerdem kannst du dich bei einer
        Datenschutz-Aufsichtsbehörde beschweren (Art. 77), zum Beispiel an deinem Wohnort oder am Sitz
        des Vereins.
      </p>
      <p>Automatisierte Entscheidungen oder Profiling gibt es nicht.</p>

      <p style={{ color: '#999', marginTop: 32 }}>Stand: {STAND}</p>
      <RechtlicheLinks showDatenschutz={false} style={{ justifyContent: 'flex-start' }} />
    </Page>
  );
}
