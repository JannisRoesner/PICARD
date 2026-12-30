import React, { useEffect, useRef, useState } from 'react';
import styled from 'styled-components';

// Gemeinsame Bausteine für Verwaltung und Drucken.

export const color = (name) => (props) => props.theme.colors[name];

export const Page = styled.main`
  max-width: 1100px;
  margin: 0 auto;
  padding: 28px 20px 48px;

  @media (max-width: 600px) {
    padding: 18px 14px 40px;
  }
`;

export const PageTitle = styled.h1`
  margin: 0;
  font-size: 1.7rem;
  line-height: 1.2;
`;

const VARIANTS = {
  primary: { bg: '#fbbf24', fg: '#181818', border: '#fbbf24', hover: '#f59e0b' },
  secondary: { bg: '#2d2d2d', fg: '#fff', border: '#4a4a4a', hover: '#3a3a3a' },
  danger: { bg: '#b91c1c', fg: '#fff', border: '#b91c1c', hover: '#991b1b' }
};
const variant = (props) => VARIANTS[props.$variant || 'secondary'];

export const Button = styled.button`
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 8px;
  min-height: 44px;
  padding: 10px 18px;
  border: 1px solid ${(props) => variant(props).border};
  border-radius: 8px;
  background: ${(props) => variant(props).bg};
  color: ${(props) => variant(props).fg};
  font: inherit;
  font-size: 1rem;
  font-weight: bold;
  text-decoration: none;
  cursor: pointer;

  &:hover:not(:disabled) {
    background: ${(props) => variant(props).hover};
  }

  &:focus-visible {
    outline: 3px solid #fff;
    outline-offset: 2px;
  }

  &:disabled {
    opacity: 0.5;
    cursor: default;
    transform: none;
  }
`;

const DialogBox = styled.dialog`
  width: min(440px, calc(100vw - 28px));
  max-height: calc(100dvh - 28px);
  box-sizing: border-box;
  overflow-y: auto;
  padding: 24px;
  border: 1px solid #444;
  border-radius: 14px;
  background: ${color('surface')};
  color: ${color('text')};
  line-height: 1.45;

  &::backdrop {
    background: rgba(0, 0, 0, 0.75);
  }

  h2 {
    margin: 0 0 12px;
    font-size: 1.3rem;
    overflow-wrap: anywhere;
  }

  p {
    margin: 0 0 12px;
    color: ${color('textSecondary')};
    overflow-wrap: anywhere;
  }
`;

export const DialogButtons = styled.div`
  display: flex;
  justify-content: flex-end;
  flex-wrap: wrap;
  gap: 10px;
  margin-top: 20px;

  @media (max-width: 480px) {
    flex-direction: column-reverse;
  }
`;

// Das Element mit data-autofocus bekommt beim Öffnen den Fokus.
export function Dialog({ title, onClose, children }) {
  const ref = useRef(null);

  useEffect(() => {
    const dialog = ref.current;
    if (!dialog.open) dialog.showModal();
    dialog.querySelector('[data-autofocus]')?.focus();
  }, []);

  return (
    <DialogBox
      ref={ref}
      aria-label={title}
      onCancel={(e) => { e.preventDefault(); onClose(); }}
      onMouseDown={(e) => { if (e.target === ref.current) onClose(); }}
    >
      <h2>{title}</h2>
      {children}
    </DialogBox>
  );
}

const MenuWrap = styled.div`
  position: relative;
  flex-shrink: 0;
`;

const MenuToggle = styled(Button)`
  width: 44px;
  padding: 0;
  font-size: 1.4rem;
  line-height: 1;
`;

const MenuList = styled.div`
  position: absolute;
  top: calc(100% + 6px);
  right: 0;
  z-index: 50;
  width: 270px;
  scroll-margin: 70px 0 12px;
  max-width: calc(100vw - 56px);
  padding: 6px;
  border: 1px solid #4a4a4a;
  border-radius: 10px;
  background: #262626;
  box-shadow: 0 10px 30px rgba(0, 0, 0, 0.7);
`;

const MenuItem = styled.button`
  display: block;
  width: 100%;
  min-height: 44px;
  padding: 9px 12px;
  border-radius: 6px;
  background: transparent;
  color: ${(props) => (props.$danger ? '#ff8080' : '#fff')};
  font: inherit;
  font-size: 1rem;
  text-align: left;

  small {
    display: block;
    margin-top: 2px;
    color: #aaa;
    font-size: 0.82rem;
  }

  &:hover:not(:disabled),
  &:focus-visible {
    outline: none;
    background: #3a3a3a;
    transform: none;
  }

  &:disabled {
    opacity: 0.5;
  }
`;

// items: [{ label, hint, onClick, danger, disabled }]
export function Menu({ label, items }) {
  const [open, setOpen] = useState(false);
  const ref = useRef(null);
  const toggleRef = useRef(null);
  const listRef = useRef(null);

  useEffect(() => {
    if (!open) return undefined;
    listRef.current.scrollIntoView({ block: 'nearest' });
    const onPointer = (e) => { if (!ref.current?.contains(e.target)) setOpen(false); };
    const onKey = (e) => {
      if (e.key !== 'Escape') return;
      setOpen(false);
      toggleRef.current?.focus();
    };
    document.addEventListener('pointerdown', onPointer);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('pointerdown', onPointer);
      document.removeEventListener('keydown', onKey);
    };
  }, [open]);

  return (
    <MenuWrap ref={ref}>
      <MenuToggle ref={toggleRef} type="button" aria-label={label} title={label} aria-expanded={open} onClick={() => setOpen(!open)}>
        ⋯
      </MenuToggle>
      {open && (
        <MenuList ref={listRef}>
          {items.map((item) => (
            <MenuItem
              key={item.label}
              type="button"
              $danger={item.danger}
              disabled={item.disabled}
              onClick={() => { setOpen(false); item.onClick(); }}
            >
              {item.label}
              {item.hint && <small>{item.hint}</small>}
            </MenuItem>
          ))}
        </MenuList>
      )}
    </MenuWrap>
  );
}

const ToastBox = styled.div`
  position: fixed;
  left: 50%;
  bottom: calc(20px + env(safe-area-inset-bottom, 0px));
  transform: translateX(-50%);
  z-index: 900;
  display: flex;
  align-items: center;
  gap: 10px;
  width: max-content;
  max-width: calc(100vw - 28px);
  box-sizing: border-box;
  padding: 10px 10px 10px 16px;
  border: 1px solid ${(props) => (props.$error ? '#ef4444' : '#10b981')};
  border-radius: 10px;
  background: ${(props) => (props.$error ? '#3b1010' : '#0d2b21')};
  color: #fff;
  overflow-wrap: anywhere;
  box-shadow: 0 8px 24px rgba(0, 0, 0, 0.6);

  button {
    min-width: 36px;
    min-height: 36px;
    padding: 0;
    background: transparent;
    color: #fff;
  }
`;

// toast: { text, error, busy }. Fehler und laufende Vorgänge bleiben stehen.
export function Toast({ toast, onClose }) {
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;

  useEffect(() => {
    if (!toast || toast.error || toast.busy) return undefined;
    const timer = setTimeout(() => onCloseRef.current(), 5000);
    return () => clearTimeout(timer);
  }, [toast]);

  if (!toast) return null;
  return (
    <ToastBox $error={toast.error} role={toast.error ? 'alert' : 'status'}>
      <span>{toast.text}</span>
      {!toast.busy && <button type="button" aria-label="Meldung schließen" onClick={onClose}>✕</button>}
    </ToastBox>
  );
}

export const formatGesamtdauer = (programmpunkte) => {
  const minuten = Math.round((programmpunkte || []).reduce((sum, pp) => sum + (pp.dauer || 0), 0) / 60);
  const h = Math.floor(minuten / 60);
  return h > 0 ? `${h} h ${String(minuten % 60).padStart(2, '0')} min` : `${minuten} min`;
};
