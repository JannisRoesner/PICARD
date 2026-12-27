import React, { useState, useEffect, useContext, useMemo } from 'react';
import styled from 'styled-components';
import axios from 'axios';
import { SitzungContext } from '../context/SitzungContext';
import PinnwandLinkBox from './PinnwandLinkBox';

const primary = props => props.theme?.colors?.primary || '#fbbf24';

const PageContainer = styled.div`
  display: grid;
  grid-template-columns: minmax(280px, 380px) minmax(0, 1fr);
  gap: 20px;
  max-width: 1300px;
  height: calc(100vh - 60px);
  margin: 0 auto;
  padding: 20px 12px;
  box-sizing: border-box;

  @media (max-width: 900px) {
    grid-template-columns: minmax(0, 1fr);
    height: auto;
    padding: 12px 8px;
    gap: 12px;
  }
`;

const Panel = styled.div`
  background: #1a1a1a;
  border: 2px solid #333;
  border-radius: 10px;
  display: flex;
  flex-direction: column;
  min-height: 0;
  min-width: 0;
`;

const ListPanel = styled(Panel)`
  padding: 16px 10px 12px 16px;

  @media (max-width: 900px) {
    max-height: 45vh;
  }
`;

const ListHeader = styled.div`
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 10px;
  border-bottom: 1px solid #333;
  padding: 0 6px 10px 0;
  margin-bottom: 10px;
`;

const ListTitle = styled.h3`
  color: ${primary};
  margin: 0;
  font-size: 1.2rem;
`;

const ListSummary = styled.div`
  color: #aaa;
  font-size: 0.85rem;
  margin-top: 4px;
`;

const NewButton = styled.button`
  background: ${props => (props.$active ? primary(props) : '#333')};
  color: ${props => (props.$active ? '#181818' : '#fff')};
  border: 1px solid ${props => (props.$active ? primary(props) : '#555')};
  border-radius: 6px;
  padding: 8px 12px;
  font-weight: bold;
  cursor: pointer;
  white-space: nowrap;

  &:hover {
    border-color: ${primary};
  }
`;

const ReorderInfo = styled.div`
  color: #888;
  font-size: 0.8rem;
  margin: 0 6px 8px 0;
  font-style: italic;
`;

const Programmliste = styled.div`
  flex: 1;
  min-height: 0;
  overflow-y: auto;
  padding-right: 6px;
`;

const ProgrammpunktItem = styled.div`
  display: grid;
  grid-template-columns: auto auto minmax(0, 1fr) auto;
  align-items: center;
  gap: 8px;
  padding: 8px;
  margin-bottom: 6px;
  background: ${props => (props.$active ? primary(props) : '#232323')};
  color: ${props => (props.$active ? '#181818' : '#fff')};
  border-radius: 6px;
  border: 1.5px solid ${props => (props.$active || props.$isDragging ? primary(props) : 'transparent')};
  box-shadow: ${props => (props.$dropTarget ? `inset 0 3px 0 ${primary(props)}` : 'none')};
  opacity: ${props => (props.$isDragging ? 0.5 : 1)};
  cursor: pointer;
  user-select: none;
  transition: background 0.15s, border-color 0.15s;

  &:hover {
    border-color: ${primary};
    background: ${props => (props.$active ? primary(props) : '#2d2d2d')};
  }
`;

const DragHandle = styled.div`
  color: ${props => (props.$active ? '#181818' : '#666')};
  font-size: 1.1rem;
  line-height: 1;
  cursor: grab;
  padding: 4px 2px;

  &:active {
    cursor: grabbing;
  }
`;

const NummerBadge = styled.div`
  min-width: 28px;
  height: 28px;
  border-radius: 14px;
  padding: 0 6px;
  box-sizing: border-box;
  display: flex;
  align-items: center;
  justify-content: center;
  font-weight: bold;
  font-size: 0.85rem;
  background: ${props => (props.$active ? '#181818' : primary(props))};
  color: ${props => (props.$active ? primary(props) : '#181818')};
`;

const ItemText = styled.div`
  min-width: 0;
  overflow-wrap: anywhere;
`;

const ItemName = styled.div`
  font-weight: bold;
  line-height: 1.3;
`;

const ItemMeta = styled.div`
  font-size: 0.85rem;
  color: ${props => (props.$active ? '#3a3a3a' : '#999')};
`;

const MoveButtons = styled.div`
  display: flex;
  flex-direction: column;
  gap: 2px;
`;

const MoveButton = styled.button`
  background: transparent;
  border: 1px solid ${props => (props.$active ? '#18181855' : '#444')};
  color: ${props => (props.$active ? '#181818' : '#bbb')};
  border-radius: 4px;
  width: 26px;
  height: 20px;
  font-size: 0.7rem;
  line-height: 1;
  cursor: pointer;
  padding: 0;

  &:disabled {
    opacity: 0.3;
    cursor: default;
  }

  &:not(:disabled):hover {
    border-color: ${primary};
  }
`;

const FormPanel = styled(Panel)`
  overflow: hidden;
`;

const FormScroll = styled.div`
  flex: 1;
  min-height: 0;
  overflow-y: auto;
  padding: 20px 24px;

  @media (max-width: 600px) {
    padding: 16px 14px;
  }
`;

const FormHeader = styled.div`
  display: flex;
  align-items: baseline;
  gap: 12px;
  flex-wrap: wrap;
  margin-bottom: 18px;
`;

const Title = styled.h2`
  color: ${primary};
  margin: 0;
  font-size: 1.5rem;
`;

const DirtyHint = styled.span`
  color: #ffb84d;
  font-size: 0.9rem;
`;

const Form = styled.form`
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 14px 18px;

  @media (max-width: 600px) {
    grid-template-columns: minmax(0, 1fr);
  }
`;

const Field = styled.div`
  display: flex;
  flex-direction: column;
  gap: 6px;
  min-width: 0;
  grid-column: ${props => (props.$full ? '1 / -1' : 'auto')};
`;

const Label = styled.label`
  color: #ddd;
  font-weight: 500;
  font-size: 0.95rem;
`;

const inputStyles = `
  padding: 10px;
  border-radius: 6px;
  border: 1px solid #444;
  background: #232323;
  color: #fff;
  font-size: 1rem;
  width: 100%;
  box-sizing: border-box;
  font-family: inherit;
`;

const Input = styled.input`
  ${inputStyles}

  &:focus {
    outline: none;
    border-color: ${primary};
  }
`;

const Select = styled.select`
  ${inputStyles}

  &:focus {
    outline: none;
    border-color: ${primary};
  }
`;

const TextArea = styled.textarea`
  ${inputStyles}
  min-height: 110px;
  resize: vertical;
  line-height: 1.4;

  &:focus {
    outline: none;
    border-color: ${primary};
  }
`;

const CheckboxRow = styled.div`
  display: flex;
  flex-wrap: wrap;
  gap: 24px;
  align-items: center;
  color: #ddd;

  label {
    display: flex;
    align-items: center;
    gap: 8px;
    cursor: pointer;
  }
`;

const NamensInputRow = styled.div`
  display: flex;
  gap: 8px;
`;

const NamensListeBox = styled.div`
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
  background: #232323;
  border-radius: 6px;
  border: 1px solid #444;
  padding: 8px 10px;
  min-height: 38px;
  box-sizing: border-box;
`;

const NamensItem = styled.span`
  display: inline-flex;
  align-items: center;
  background: ${primary};
  color: #181818;
  border-radius: 4px;
  padding: 2px 4px 2px 8px;
  font-size: 0.95em;
`;

const RemoveName = styled.button`
  background: none;
  border: none;
  color: #7a0000;
  font-weight: bold;
  font-size: 1rem;
  margin-left: 2px;
  cursor: pointer;
`;

const Section = styled.details`
  grid-column: 1 / -1;
  border: 1px solid #333;
  border-radius: 8px;
  padding: 10px 14px;

  summary {
    cursor: pointer;
    color: ${primary};
    font-weight: bold;
  }

  &[open] summary {
    margin-bottom: 12px;
  }
`;

const SectionFields = styled.div`
  display: flex;
  flex-direction: column;
  gap: 14px;
`;

const ButtonBar = styled.div`
  display: flex;
  align-items: center;
  gap: 12px;
  flex-wrap: wrap;
  padding: 12px 24px;
  border-top: 1px solid #333;
  background: #161616;
  border-radius: 0 0 8px 8px;

  @media (max-width: 600px) {
    padding: 10px 14px;
  }
`;

const Spacer = styled.div`
  flex: 1;
`;

const Button = styled.button`
  padding: 10px 20px;
  border-radius: 6px;
  font-weight: bold;
  font-size: 1rem;
  cursor: pointer;
  transition: background 0.2s, opacity 0.2s;
  border: 1px solid transparent;

  &.yellow {
    background: ${primary};
    color: #181818;
  }
  &.gray {
    background: #3a3a3a;
    color: #fff;
  }
  &.danger {
    background: transparent;
    color: #ff6b6b;
    border-color: #ff6b6b88;
  }
  &.danger:hover {
    background: #dc354522;
  }
  &:disabled {
    opacity: 0.5;
    cursor: not-allowed;
  }
`;

const Message = styled.div`
  font-weight: bold;
  color: ${props => (props.$error ? '#ff6b6b' : '#28a745')};
`;

const EMPTY_FORM = {
  name: '',
  typ: '',
  dauer: '', // Wird in Minuten angezeigt
  trainer: '',
  betreuer: '',
  buehne: '',
  einzugCD: false,
  auszugCD: false,
  namensliste: [],
  anmoderation: '',
  abmoderation: '',
  notizen: ''
};

const TEXT_FIELDS = ['anmoderation', 'abmoderation', 'notizen'];

const formFromProgrammpunkt = pp => {
  if (!pp) return { ...EMPTY_FORM };
  return {
    name: pp.name || '',
    typ: pp.typ || '',
    dauer: pp.dauer ? (pp.dauer / 60).toString() : '', // Sekunden zu Minuten konvertieren
    trainer: pp.trainer || '',
    betreuer: pp.betreuer || '',
    buehne: pp.buehne || '',
    einzugCD: !!pp.einzugCD,
    auszugCD: !!pp.auszugCD,
    namensliste: pp.namensliste || [],
    anmoderation: pp.anmoderation || '',
    abmoderation: pp.abmoderation || '',
    notizen: pp.notizen || ''
  };
};

const formatGesamtdauer = sekunden => {
  const minuten = Math.round(sekunden / 60);
  const h = Math.floor(minuten / 60);
  const m = minuten % 60;
  return h > 0 ? `${h} h ${m.toString().padStart(2, '0')} min` : `${m} min`;
};

const formatDauer = sekunden => {
  if (!sekunden) return '';
  const min = sekunden / 60;
  return Number.isInteger(min) ? `${min} min` : `${min.toFixed(1).replace('.', ',')} min`;
};

function ProgrammBearbeiten() {
  const { aktiveSitzung } = useContext(SitzungContext);
  const [typen, setTypen] = useState([]);
  const [programmpunkte, setProgrammpunkte] = useState([]);
  const [selected, setSelected] = useState(null); // aktuell ausgewählter Programmpunkt
  const [formData, setFormData] = useState({ ...EMPTY_FORM });
  const [namensInput, setNamensInput] = useState('');
  const [insertAfter, setInsertAfter] = useState('end'); // 'end' oder Index des Vorgängers
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [message, setMessage] = useState('');

  // Drag & Drop States
  const [draggedItem, setDraggedItem] = useState(null);
  const [dragOverItem, setDragOverItem] = useState(null);

  const baseline = useMemo(() => formFromProgrammpunkt(selected), [selected]);
  const isDirty = useMemo(
    () => JSON.stringify(formData) !== JSON.stringify(baseline) || namensInput.trim() !== '',
    [formData, baseline, namensInput]
  );

  const gesamtdauer = useMemo(
    () => programmpunkte.reduce((sum, pp) => sum + (pp.dauer || 0), 0),
    [programmpunkte]
  );

  useEffect(() => {
    loadTypen();
    loadProgrammpunkte();
  }, [aktiveSitzung]);

  useEffect(() => {
    setFormData(formFromProgrammpunkt(selected));
    setNamensInput('');
  }, [selected]);

  // Erfolgsmeldungen nach kurzer Zeit ausblenden
  useEffect(() => {
    if (!message || message.startsWith('Fehler') || message.startsWith('Bitte')) return undefined;
    const t = setTimeout(() => setMessage(''), 3000);
    return () => clearTimeout(t);
  }, [message]);

  // Warnung beim Verlassen der Seite mit ungespeicherten Änderungen
  useEffect(() => {
    if (!isDirty) return undefined;
    const handler = e => {
      e.preventDefault();
      e.returnValue = '';
    };
    window.addEventListener('beforeunload', handler);
    return () => window.removeEventListener('beforeunload', handler);
  }, [isDirty]);

  const loadTypen = async () => {
    try {
      const response = await axios.get('/api/typen');
      setTypen(response.data);
    } catch (error) {
      setTypen(['BÜTTENREDE', 'MARSCH', 'POLKA', 'SHOWTANZ', 'GARDETANZ', 'SOLO', 'GESANG', 'MODERATION', 'PUBLIKUM', 'PAUSE', 'SONSTIGES']);
    }
  };

  const loadProgrammpunkte = async () => {
    if (!aktiveSitzung) return [];
    try {
      const response = await axios.get(`/api/sitzung/${aktiveSitzung}?intern=1`);
      const liste = response.data.programmpunkte || [];
      setProgrammpunkte(liste);
      return liste;
    } catch (error) {
      setProgrammpunkte([]);
      return [];
    }
  };

  const confirmDiscard = () =>
    !isDirty || window.confirm('Es gibt ungespeicherte Änderungen. Verwerfen?');

  const selectProgrammpunkt = pp => {
    if (selected && pp && selected.id === pp.id) return;
    if (!confirmDiscard()) return;
    setMessage('');
    setSelected(pp);
  };

  const startNew = () => {
    if (!confirmDiscard()) return;
    setMessage('');
    setSelected(null);
    setFormData({ ...EMPTY_FORM });
    setNamensInput('');
    // Standardmäßig hinter dem zuletzt ausgewählten Punkt einfügen
    const idx = selected ? programmpunkte.findIndex(pp => pp.id === selected.id) : -1;
    setInsertAfter(idx >= 0 ? String(idx) : 'end');
  };

  const handleInputChange = e => {
    const { name, value, type, checked } = e.target;
    setFormData(prev => ({
      ...prev,
      [name]: type === 'checkbox' ? checked : value
    }));
  };

  const addName = () => {
    if (namensInput.trim()) {
      const names = namensInput.split(/[,;]/).map(n => n.trim()).filter(n => n);
      setFormData(prev => ({
        ...prev,
        namensliste: [...prev.namensliste, ...names]
      }));
      setNamensInput('');
    }
  };

  const removeName = idx => {
    setFormData(prev => ({
      ...prev,
      namensliste: prev.namensliste.filter((_, i) => i !== idx)
    }));
  };

  const handleSubmit = async e => {
    e.preventDefault();
    if (!formData.name.trim() || !formData.typ) {
      setMessage('Bitte Name und Typ angeben!');
      return;
    }
    if (!aktiveSitzung) {
      setMessage('Keine aktive Sitzung ausgewählt!');
      return;
    }
    // Noch nicht übernommene Namen aus dem Eingabefeld mitnehmen
    const pendingNames = namensInput.split(/[,;]/).map(n => n.trim()).filter(n => n);
    const namensliste = [...formData.namensliste, ...pendingNames];

    setIsSubmitting(true);
    setMessage('');
    try {
      const payload = {
        name: formData.name,
        typ: formData.typ,
        dauer: Math.round(parseFloat(formData.dauer) * 60) || 0, // Minuten zu Sekunden konvertieren
        trainer: formData.trainer,
        betreuer: formData.betreuer,
        buehne: formData.buehne,
        einzugCD: formData.einzugCD,
        auszugCD: formData.auszugCD,
        namensliste
      };
      // Moderationstexte nur mitsenden, wenn sie hier geändert wurden,
      // damit parallele Änderungen aus der Moderationsansicht nicht überschrieben werden.
      TEXT_FIELDS.forEach(field => {
        if (!selected || formData[field] !== baseline[field]) {
          if (selected || formData[field].trim()) payload[field] = formData[field];
        }
      });

      if (selected && selected.id) {
        const response = await axios.put(`/api/sitzung/${aktiveSitzung}/programmpunkt/${selected.id}`, payload);
        await loadProgrammpunkte();
        setSelected(response.data);
        setMessage('Programmpunkt gespeichert!');
      } else {
        if (insertAfter !== 'end') payload.insertAfter = Number(insertAfter);
        const response = await axios.post(`/api/sitzung/${aktiveSitzung}/programmpunkt`, payload);
        await loadProgrammpunkte();
        setFormData({ ...EMPTY_FORM });
        setNamensInput('');
        // Nächster neuer Punkt landet direkt hinter dem gerade angelegten
        if (insertAfter !== 'end' && response.data?.nummer) {
          setInsertAfter(String(response.data.nummer - 1));
        }
        setMessage(`Programmpunkt #${response.data?.nummer ?? ''} hinzugefügt!`);
      }
    } catch (err) {
      setMessage('Fehler beim Speichern!');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleDelete = async () => {
    if (!selected || !selected.id) return;
    if (!window.confirm(`„${selected.name}“ wirklich löschen?`)) return;
    try {
      await axios.delete(`/api/sitzung/${aktiveSitzung}/programmpunkt/${selected.id}`);
      await loadProgrammpunkte();
      setSelected(null);
      setMessage('Programmpunkt gelöscht!');
    } catch (err) {
      setMessage('Fehler beim Löschen!');
    }
  };

  const handleReset = () => {
    setFormData(formFromProgrammpunkt(selected));
    setNamensInput('');
  };

  const moveItem = async (fromIndex, toIndex) => {
    if (fromIndex === toIndex || toIndex < 0 || toIndex >= programmpunkte.length) return;
    const neu = [...programmpunkte];
    const [moved] = neu.splice(fromIndex, 1);
    neu.splice(toIndex, 0, moved);
    const nummeriert = neu.map((pp, index) => ({ ...pp, nummer: index + 1 }));
    setProgrammpunkte(nummeriert); // sofort anzeigen

    try {
      await axios.put(`/api/sitzung/${aktiveSitzung}/programmpunkte/reorder`, {
        programmpunkte: nummeriert
      });
      const liste = await loadProgrammpunkte();
      if (selected) {
        const aktualisiert = liste.find(pp => pp.id === selected.id);
        if (aktualisiert) setSelected(prev => ({ ...prev, nummer: aktualisiert.nummer }));
      }
    } catch (err) {
      setMessage('Fehler beim Ändern der Reihenfolge!');
      console.error('Fehler beim Reorder:', err);
      loadProgrammpunkte();
    }
  };

  // Drag & Drop Funktionen
  const handleDragStart = (e, index) => {
    setDraggedItem(index);
    e.dataTransfer.effectAllowed = 'move';
  };

  const handleDragOver = (e, index) => {
    e.preventDefault();
    if (dragOverItem !== index) setDragOverItem(index);
  };

  const handleDragEnd = () => {
    setDraggedItem(null);
    setDragOverItem(null);
  };

  const handleDrop = async (e, dropIndex) => {
    e.preventDefault();
    const from = draggedItem;
    handleDragEnd();
    if (from === null) return;
    await moveItem(from, dropIndex);
  };

  const isNew = !selected;
  const title = isNew ? 'Neuer Programmpunkt' : `#${selected.nummer} bearbeiten`;

  if (!aktiveSitzung) {
    return (
      <PageContainer>
        <div style={{ color: '#ccc', gridColumn: '1 / -1', textAlign: 'center', paddingTop: 40 }}>
          Keine aktive Sitzung ausgewählt. Bitte wählen Sie zuerst in der Verwaltung eine Sitzung aus.
        </div>
      </PageContainer>
    );
  }

  return (
    <PageContainer>
      <ListPanel>
        <ListHeader>
          <div>
            <ListTitle>Programmablauf</ListTitle>
            <ListSummary>
              {programmpunkte.length} Punkte · {formatGesamtdauer(gesamtdauer)}
            </ListSummary>
          </div>
          <NewButton type="button" $active={isNew} onClick={startNew}>
            + Neu
          </NewButton>
        </ListHeader>
        <ReorderInfo>Zum Umsortieren ziehen oder die Pfeile nutzen</ReorderInfo>
        <Programmliste onDragLeave={e => {
          if (!e.currentTarget.contains(e.relatedTarget)) setDragOverItem(null);
        }}>
          {programmpunkte.length === 0 && <div style={{ color: '#888' }}>Keine Programmpunkte vorhanden</div>}
          {programmpunkte.map((pp, index) => {
            const active = !!selected && selected.id === pp.id;
            return (
              <ProgrammpunktItem
                key={pp.id}
                $active={active}
                $isDragging={draggedItem === index}
                $dropTarget={dragOverItem === index && draggedItem !== null && draggedItem !== index}
                draggable
                onDragStart={e => handleDragStart(e, index)}
                onDragOver={e => handleDragOver(e, index)}
                onDrop={e => handleDrop(e, index)}
                onDragEnd={handleDragEnd}
                onClick={() => selectProgrammpunkt(pp)}
              >
                <DragHandle $active={active} title="Ziehen zum Verschieben">⋮⋮</DragHandle>
                <NummerBadge $active={active}>{pp.nummer ?? index + 1}</NummerBadge>
                <ItemText>
                  <ItemName>{pp.name}</ItemName>
                  <ItemMeta $active={active}>
                    {pp.typ}{pp.dauer ? ` · ${formatDauer(pp.dauer)}` : ''}
                  </ItemMeta>
                </ItemText>
                <MoveButtons>
                  <MoveButton
                    type="button"
                    $active={active}
                    disabled={index === 0}
                    title="Nach oben"
                    aria-label={`${pp.name} nach oben verschieben`}
                    onClick={e => { e.stopPropagation(); moveItem(index, index - 1); }}
                  >
                    ▲
                  </MoveButton>
                  <MoveButton
                    type="button"
                    $active={active}
                    disabled={index === programmpunkte.length - 1}
                    title="Nach unten"
                    aria-label={`${pp.name} nach unten verschieben`}
                    onClick={e => { e.stopPropagation(); moveItem(index, index + 1); }}
                  >
                    ▼
                  </MoveButton>
                </MoveButtons>
              </ProgrammpunktItem>
            );
          })}
        </Programmliste>
      </ListPanel>

      <FormPanel>
        <FormScroll>
          <FormHeader>
            <Title>{title}</Title>
            {isDirty && <DirtyHint>● ungespeicherte Änderungen</DirtyHint>}
          </FormHeader>
          <Form id="programmpunkt-form" onSubmit={handleSubmit}>
            <Field $full>
              <Label htmlFor="pp-name">Name *</Label>
              <Input id="pp-name" name="name" value={formData.name} onChange={handleInputChange} required />
            </Field>

            <Field>
              <Label htmlFor="pp-typ">Typ *</Label>
              <Select id="pp-typ" name="typ" value={formData.typ} onChange={handleInputChange} required>
                <option value="">Typ wählen</option>
                {typen.map(typ => <option key={typ} value={typ}>{typ}</option>)}
              </Select>
            </Field>

            <Field>
              <Label htmlFor="pp-dauer">Dauer (Minuten)</Label>
              <Input id="pp-dauer" name="dauer" type="number" min="0" step="0.5" value={formData.dauer} onChange={handleInputChange} placeholder="5" />
            </Field>

            {isNew && (
              <Field $full>
                <Label htmlFor="pp-position">Position</Label>
                <Select id="pp-position" value={insertAfter} onChange={e => setInsertAfter(e.target.value)}>
                  <option value="end">Am Ende anfügen</option>
                  <option value="-1">Ganz am Anfang</option>
                  {programmpunkte.map((pp, index) => (
                    <option key={pp.id} value={String(index)}>
                      Nach #{pp.nummer ?? index + 1} {pp.name}
                    </option>
                  ))}
                </Select>
              </Field>
            )}

            <Field>
              <Label htmlFor="pp-trainer">Trainer</Label>
              <Input id="pp-trainer" name="trainer" value={formData.trainer} onChange={handleInputChange} />
            </Field>

            <Field>
              <Label htmlFor="pp-betreuer">Betreuer</Label>
              <Input id="pp-betreuer" name="betreuer" value={formData.betreuer} onChange={handleInputChange} />
            </Field>

            <Field $full>
              <Label htmlFor="pp-buehne">Bühne</Label>
              <Input
                id="pp-buehne"
                name="buehne"
                value={formData.buehne}
                onChange={handleInputChange}
                placeholder="z.B. Bütt, Notenständer, frei"
              />
            </Field>

            <Field $full>
              <CheckboxRow>
                <label>
                  <input type="checkbox" name="einzugCD" checked={formData.einzugCD} onChange={handleInputChange} /> Einzug von CD
                </label>
                <label>
                  <input type="checkbox" name="auszugCD" checked={formData.auszugCD} onChange={handleInputChange} /> Auszug von CD
                </label>
              </CheckboxRow>
            </Field>

            <Field $full>
              <Label htmlFor="pp-namen">Namensliste (Komma oder Semikolon getrennt)</Label>
              <NamensInputRow>
                <Input
                  id="pp-namen"
                  value={namensInput}
                  onChange={e => setNamensInput(e.target.value)}
                  placeholder="z.B. Max, Anna; Peter"
                  onKeyDown={e => e.key === 'Enter' && (e.preventDefault(), addName())}
                />
                <Button type="button" className="gray" style={{ flexShrink: 0 }} onClick={addName}>
                  Hinzufügen
                </Button>
              </NamensInputRow>
              <NamensListeBox>
                {formData.namensliste.length === 0 && <span style={{ color: '#888' }}>Keine Namen hinzugefügt</span>}
                {formData.namensliste.map((name, idx) => (
                  <NamensItem key={`${name}-${idx}`}>
                    {name}
                    <RemoveName type="button" aria-label={`${name} entfernen`} onClick={() => removeName(idx)}>×</RemoveName>
                  </NamensItem>
                ))}
              </NamensListeBox>
            </Field>

            <Section>
              <summary>Moderationstexte und Notizen</summary>
              <SectionFields>
                <Field>
                  <Label htmlFor="pp-anmoderation">Anmoderation</Label>
                  <TextArea id="pp-anmoderation" name="anmoderation" value={formData.anmoderation} onChange={handleInputChange} />
                </Field>
                <Field>
                  <Label htmlFor="pp-abmoderation">Abmoderation</Label>
                  <TextArea id="pp-abmoderation" name="abmoderation" value={formData.abmoderation} onChange={handleInputChange} />
                </Field>
                <Field>
                  <Label htmlFor="pp-notizen">Notizen</Label>
                  <TextArea id="pp-notizen" name="notizen" value={formData.notizen} onChange={handleInputChange} />
                </Field>
              </SectionFields>
            </Section>
          </Form>
          {selected && <PinnwandLinkBox sitzungId={aktiveSitzung} programmpunkt={selected} />}
        </FormScroll>

        <ButtonBar>
          {!isNew && (
            <Button type="button" className="danger" onClick={handleDelete}>
              Löschen
            </Button>
          )}
          {message && <Message $error={message.startsWith('Fehler') || message.startsWith('Bitte')}>{message}</Message>}
          <Spacer />
          {isDirty && (
            <Button type="button" className="gray" onClick={handleReset}>
              Verwerfen
            </Button>
          )}
          <Button type="submit" form="programmpunkt-form" className="yellow" disabled={isSubmitting || (!isNew && !isDirty)}>
            {isNew ? 'Hinzufügen' : 'Speichern'}
          </Button>
        </ButtonBar>
      </FormPanel>
    </PageContainer>
  );
}

export default ProgrammBearbeiten;
