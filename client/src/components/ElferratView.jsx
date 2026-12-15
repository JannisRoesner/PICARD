import React, { useState, useEffect, useLayoutEffect, useContext, useRef, useMemo, useCallback } from 'react';
import styled, { css, keyframes } from 'styled-components';
import axios from 'axios';
import { SitzungContext } from '../context/SitzungContext';
import { SocketContext } from '../context/SocketContext';
import { getZettelTypeLabel, getSenderLabel, formatTime } from './zettelUtils';

const ZETTEL_SYNC_INTERVAL_MS = 30000;
// Nachrichten desselben Absenders innerhalb dieses Abstands werden gruppiert
const GROUP_GAP_MS = 3 * 60 * 1000;
// Ab diesem Abstand zum unteren Rand gilt der Chat als "hochgescrollt"
const NEAR_BOTTOM_PX = 120;

const RECIPIENT_OPTIONS = [
  { value: 'anModeration', label: 'Moderation', icon: '🎤' },
  { value: 'anTechnik', label: 'Technik', icon: '🎛️' },
  { value: 'anKulissen', label: 'Kulissen', icon: '🎭' },
  { value: 'anKueche', label: 'Küche', icon: '🍽️' },
  { value: 'anAlle', label: 'Alle', icon: '📢' }
];

const PRIORITIES = ['normal', 'wichtig', 'dringend'];

const PRIORITY_META = {
  normal: { label: 'Normal', icon: '•', color: '#9ca3af' },
  wichtig: { label: 'Wichtig', icon: '⚠️', color: '#f59e0b' },
  dringend: { label: 'Dringend', icon: '🚨', color: '#ef4444' }
};

const SENDER_META = {
  moderation: { icon: '🎤', color: '#fbbf24' },
  technik: { icon: '🎛️', color: '#38bdf8' },
  kulissen: { icon: '🎭', color: '#a78bfa' },
  programmansicht: { icon: '📋', color: '#34d399' }
};

const getSenderMeta = (sender) => SENDER_META[sender] || { icon: '💬', color: '#9ca3af' };

const isTouchDevice = () =>
  typeof window !== 'undefined' && window.matchMedia?.('(pointer: coarse)').matches;

/**
 * Hält die sichtbare Viewport-Höhe als CSS-Variable aktuell, damit der Chat auch
 * bei eingeblendeter Bildschirmtastatur (iOS/Android) exakt in den sichtbaren
 * Bereich passt und das Eingabefeld nicht verdeckt wird.
 */
function useVisualViewportHeight(ref) {
  useEffect(() => {
    const vv = window.visualViewport;
    const el = ref.current;
    if (!vv || !el) return undefined;

    const update = () => {
      el.style.setProperty('--chat-vh', `${vv.height}px`);
      // iOS schiebt beim Fokus gern die ganze Seite hoch – zurück an den Anfang
      if (vv.offsetTop > 0 || window.scrollY > 0) window.scrollTo(0, 0);
    };

    update();
    vv.addEventListener('resize', update);
    vv.addEventListener('scroll', update);
    return () => {
      vv.removeEventListener('resize', update);
      vv.removeEventListener('scroll', update);
    };
  }, [ref]);
}

function dayLabel(date) {
  const today = new Date();
  const yesterday = new Date();
  yesterday.setDate(today.getDate() - 1);
  if (date.toDateString() === today.toDateString()) return 'Heute';
  if (date.toDateString() === yesterday.toDateString()) return 'Gestern';
  return date.toLocaleDateString('de-DE', { weekday: 'short', day: '2-digit', month: '2-digit' });
}

/* ------------------------------------------------------------------ */
/* Styles                                                              */
/* ------------------------------------------------------------------ */

const accent = props => props.theme?.colors?.primary || '#fbbf24';

const fadeUp = keyframes`
  from { transform: translateY(8px); opacity: 0; }
  to { transform: translateY(0); opacity: 1; }
`;

const pulse = keyframes`
  0%, 100% { box-shadow: 0 0 0 0 rgba(239, 68, 68, 0); }
  50% { box-shadow: 0 0 0 4px rgba(239, 68, 68, 0.45); }
`;

const highlight = keyframes`
  0%, 100% { box-shadow: 0 0 0 0 rgba(251, 191, 36, 0); }
  50% { box-shadow: 0 0 0 3px rgba(251, 191, 36, 0.45); }
`;

const Container = styled.div`
  /* Navigation: 60px + 2px Rahmen (50px/45px auf kleinen Displays) */
  --nav-h: 62px;
  display: flex;
  flex-direction: column;
  height: calc(100vh - var(--nav-h));
  height: calc(var(--chat-vh, 100dvh) - var(--nav-h));
  background:
    radial-gradient(120% 60% at 50% 0%, rgba(30, 58, 138, 0.22) 0%, rgba(0, 0, 0, 0) 60%),
    #0a0a0c;
  overflow: hidden;
  position: relative;

  @media (max-width: 480px) {
    --nav-h: 52px;
  }
  @media (max-width: 360px) {
    --nav-h: 47px;
  }
`;

const Header = styled.header`
  flex: 0 0 auto;
  display: flex;
  align-items: center;
  gap: 12px;
  padding: 10px 16px;
  padding-left: max(16px, env(safe-area-inset-left));
  padding-right: max(16px, env(safe-area-inset-right));
  background: rgba(17, 17, 20, 0.85);
  backdrop-filter: blur(12px);
  -webkit-backdrop-filter: blur(12px);
  border-bottom: 1px solid rgba(255, 255, 255, 0.06);
`;

const HeaderAvatar = styled.div`
  flex: 0 0 auto;
  width: 40px;
  height: 40px;
  border-radius: 50%;
  display: grid;
  place-items: center;
  font-size: 1.3rem;
  background: linear-gradient(135deg, #fbbf24 0%, #f59e0b 100%);
  box-shadow: 0 2px 10px rgba(251, 191, 36, 0.25);
`;

const HeaderText = styled.div`
  flex: 1 1 auto;
  min-width: 0;
  display: flex;
  flex-direction: column;
`;

const Title = styled.h2`
  margin: 0;
  font-size: 1.05rem;
  font-weight: 700;
  color: #fff;
  letter-spacing: 0.01em;
`;

const Subtitle = styled.span`
  display: flex;
  align-items: center;
  gap: 6px;
  font-size: 0.78rem;
  color: #9ca3af;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
`;

const StatusDot = styled.span`
  flex: 0 0 auto;
  width: 8px;
  height: 8px;
  border-radius: 50%;
  background: ${p => (p.$online ? '#22c55e' : '#6b7280')};
  box-shadow: ${p => (p.$online ? '0 0 6px rgba(34, 197, 94, 0.8)' : 'none')};
`;

const Segmented = styled.div`
  flex: 0 0 auto;
  display: inline-flex;
  padding: 3px;
  border-radius: 999px;
  background: rgba(255, 255, 255, 0.06);
  border: 1px solid rgba(255, 255, 255, 0.08);
`;

const SegmentButton = styled.button`
  min-height: 32px;
  padding: 0 12px;
  border-radius: 999px;
  border: none;
  background: ${p => (p.$active ? 'rgba(255, 255, 255, 0.14)' : 'transparent')};
  color: ${p => (p.$active ? '#fff' : '#9ca3af')};
  font-family: inherit;
  font-size: 0.8rem;
  font-weight: 600;
  cursor: pointer;
  white-space: nowrap;
  transition: background 0.15s ease, color 0.15s ease;
  -webkit-tap-highlight-color: transparent;
`;

const MessageArea = styled.div`
  flex: 1 1 auto;
  overflow-y: auto;
  overscroll-behavior: contain;
  -webkit-overflow-scrolling: touch;
  padding: 12px 12px 16px;
  padding-left: max(12px, env(safe-area-inset-left));
  padding-right: max(12px, env(safe-area-inset-right));
  display: flex;
  flex-direction: column;

  &::-webkit-scrollbar {
    width: 6px;
  }
  &::-webkit-scrollbar-track {
    background: transparent;
  }
  &::-webkit-scrollbar-thumb {
    background: rgba(255, 255, 255, 0.15);
  }
`;

const MessageList = styled.div`
  width: 100%;
  max-width: 860px;
  margin: 0 auto;
  display: flex;
  flex-direction: column;
  min-height: 100%;
`;

const EmptyState = styled.div`
  margin: auto;
  padding: 24px;
  text-align: center;
  color: #6b7280;
  font-size: 0.95rem;
  line-height: 1.5;

  span {
    display: block;
    font-size: 2.4rem;
    margin-bottom: 8px;
  }
`;

const DaySeparator = styled.div`
  align-self: center;
  margin: 14px 0 8px;
  padding: 4px 12px;
  border-radius: 999px;
  background: rgba(255, 255, 255, 0.06);
  color: #9ca3af;
  font-size: 0.72rem;
  font-weight: 600;
  letter-spacing: 0.04em;
  text-transform: uppercase;
`;

const Row = styled.div`
  display: flex;
  align-items: flex-end;
  gap: 8px;
  justify-content: ${p => (p.$own ? 'flex-end' : 'flex-start')};
  margin-top: ${p => (p.$grouped ? '3px' : '12px')};
  animation: ${fadeUp} 0.2s ease;
`;

const Avatar = styled.div`
  flex: 0 0 auto;
  width: 32px;
  height: 32px;
  border-radius: 50%;
  display: grid;
  place-items: center;
  font-size: 1rem;
  background: ${p => `${p.$color}22`};
  border: 1px solid ${p => `${p.$color}55`};
  visibility: ${p => (p.$hidden ? 'hidden' : 'visible')};

  @media (max-width: 360px) {
    display: none;
  }
`;

const Bubble = styled.div`
  position: relative;
  max-width: min(82%, 600px);
  padding: 8px 12px 6px;
  border-radius: 18px;
  opacity: ${p => (p.$closed ? 0.55 : 1)};
  transition: opacity 0.2s ease;

  ${p => p.$own
    ? css`
      background: linear-gradient(135deg, #2563eb 0%, #1d4ed8 100%);
      color: #fff;
      border-bottom-right-radius: ${p.$tail ? '6px' : '18px'};
      box-shadow: 0 2px 10px rgba(37, 99, 235, 0.25);
    `
    : css`
      background: #1b1b21;
      color: #f3f4f6;
      border: 1px solid rgba(255, 255, 255, 0.07);
      border-bottom-left-radius: ${p.$tail ? '6px' : '18px'};
    `}

  ${p => !p.$own && p.$priority === 'wichtig' && css`
    border-color: rgba(245, 158, 11, 0.55);
    background: linear-gradient(0deg, rgba(245, 158, 11, 0.08), rgba(245, 158, 11, 0.08)), #1b1b21;
  `}

  ${p => !p.$own && p.$priority === 'dringend' && css`
    border-color: rgba(239, 68, 68, 0.7);
    background: linear-gradient(0deg, rgba(239, 68, 68, 0.12), rgba(239, 68, 68, 0.12)), #1b1b21;
  `}

  ${p => p.$isNew && css`
    animation: ${p.$priority === 'dringend' ? pulse : highlight} 1s ease-in-out 3;
  `}

  @media (max-width: 480px) {
    max-width: 86%;
  }
`;

const SenderLine = styled.div`
  display: flex;
  align-items: center;
  gap: 6px;
  flex-wrap: wrap;
  margin-bottom: 2px;
  font-size: 0.78rem;
  font-weight: 700;
  color: ${p => p.$color || 'inherit'};
`;

const RecipientTag = styled.span`
  font-weight: 600;
  font-size: 0.72rem;
  color: rgba(255, 255, 255, 0.8);
`;

const PriorityBadge = styled.span`
  display: inline-flex;
  align-items: center;
  gap: 3px;
  padding: 1px 7px;
  border-radius: 999px;
  font-size: 0.68rem;
  font-weight: 700;
  text-transform: uppercase;
  letter-spacing: 0.03em;
  color: #fff;
  background: ${p => (p.$priority === 'dringend' ? '#dc2626' : '#d97706')};
`;

const Text = styled.div`
  font-size: 1rem;
  line-height: 1.4;
  overflow-wrap: anywhere;
  white-space: pre-wrap;
`;

const Meta = styled.div`
  display: flex;
  align-items: center;
  justify-content: flex-end;
  gap: 8px;
  margin-top: 3px;
  font-size: 0.7rem;
  color: ${p => (p.$own ? 'rgba(255, 255, 255, 0.75)' : '#9ca3af')};
  font-variant-numeric: tabular-nums;
`;

const DoneTag = styled.span`
  display: inline-flex;
  align-items: center;
  gap: 3px;
  color: #22c55e;
  font-weight: 600;
`;

const DoneButton = styled.button`
  font-family: inherit;
  flex: 0 0 auto;
  align-self: center;
  min-width: 40px;
  min-height: 40px;
  padding: 0 12px;
  border-radius: 999px;
  border: 1px solid rgba(34, 197, 94, 0.45);
  background: rgba(34, 197, 94, 0.1);
  color: #4ade80;
  font-size: 0.8rem;
  font-weight: 700;
  cursor: pointer;
  display: inline-flex;
  align-items: center;
  gap: 4px;
  transition: background 0.15s ease, transform 0.1s ease;
  -webkit-tap-highlight-color: transparent;

  &:hover {
    background: rgba(34, 197, 94, 0.2);
  }
  &:active {
    transform: scale(0.95);
  }

  @media (max-width: 480px) {
    padding: 0;
    width: 40px;
    justify-content: center;

    span {
      display: none;
    }
  }
`;

const JumpButton = styled.button`
  font-family: inherit;
  position: absolute;
  right: max(16px, env(safe-area-inset-right));
  bottom: calc(var(--composer-h, 120px) + 12px);
  min-width: 44px;
  height: 44px;
  padding: 0 14px;
  border-radius: 999px;
  border: 1px solid rgba(255, 255, 255, 0.12);
  background: rgba(30, 30, 36, 0.92);
  backdrop-filter: blur(8px);
  -webkit-backdrop-filter: blur(8px);
  color: #fff;
  font-size: 0.85rem;
  font-weight: 600;
  cursor: pointer;
  box-shadow: 0 6px 20px rgba(0, 0, 0, 0.45);
  display: inline-flex;
  align-items: center;
  gap: 6px;
  animation: ${fadeUp} 0.2s ease;
  z-index: 5;

  b {
    min-width: 20px;
    height: 20px;
    padding: 0 6px;
    border-radius: 999px;
    background: ${accent};
    color: #111;
    font-size: 0.72rem;
    display: inline-grid;
    place-items: center;
  }
`;

const Composer = styled.form`
  flex: 0 0 auto;
  padding: 8px 12px;
  padding-left: max(12px, env(safe-area-inset-left));
  padding-right: max(12px, env(safe-area-inset-right));
  padding-bottom: max(10px, env(safe-area-inset-bottom));
  background: rgba(17, 17, 20, 0.92);
  backdrop-filter: blur(12px);
  -webkit-backdrop-filter: blur(12px);
  border-top: 1px solid rgba(255, 255, 255, 0.06);
`;

const ComposerInner = styled.div`
  max-width: 860px;
  margin: 0 auto;
  display: flex;
  flex-direction: column;
  gap: 8px;
`;

const ChipRow = styled.div`
  display: flex;
  align-items: center;
  gap: 6px;
  overflow-x: auto;
  scrollbar-width: none;
  margin: 0 -12px;
  padding: 0 12px;
  -webkit-overflow-scrolling: touch;

  &::-webkit-scrollbar {
    display: none;
  }
`;

const ChipLabel = styled.span`
  flex: 0 0 auto;
  font-size: 0.75rem;
  color: #6b7280;
  font-weight: 600;
  margin-right: 2px;
`;

const Chip = styled.button`
  font-family: inherit;
  flex: 0 0 auto;
  min-height: 34px;
  padding: 0 12px;
  border-radius: 999px;
  border: 1px solid ${p => (p.$active ? accent(p) : 'rgba(255, 255, 255, 0.12)')};
  background: ${p => (p.$active ? accent(p) : 'rgba(255, 255, 255, 0.04)')};
  color: ${p => (p.$active ? '#111' : '#d1d5db')};
  font-size: 0.85rem;
  font-weight: ${p => (p.$active ? 700 : 500)};
  cursor: pointer;
  display: inline-flex;
  align-items: center;
  gap: 5px;
  white-space: nowrap;
  transition: background 0.15s ease, color 0.15s ease, border-color 0.15s ease;
  -webkit-tap-highlight-color: transparent;

  &:hover {
    border-color: ${accent};
  }
`;

const InputRow = styled.div`
  display: flex;
  align-items: flex-end;
  gap: 8px;
`;

const PriorityButton = styled.button`
  font-family: inherit;
  flex: 0 0 auto;
  height: 44px;
  min-width: 44px;
  padding: 0 10px;
  border-radius: 22px;
  border: 1px solid ${p => (p.$priority === 'normal' ? 'rgba(255, 255, 255, 0.12)' : PRIORITY_META[p.$priority].color)};
  background: ${p => (p.$priority === 'normal' ? 'rgba(255, 255, 255, 0.04)' : `${PRIORITY_META[p.$priority].color}26`)};
  color: ${p => PRIORITY_META[p.$priority].color};
  font-size: 0.8rem;
  font-weight: 700;
  cursor: pointer;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 4px;
  transition: all 0.15s ease;
  -webkit-tap-highlight-color: transparent;

  .icon {
    font-size: 1rem;
    line-height: 1;
  }

  @media (max-width: 480px) {
    .label {
      display: none;
    }
  }
`;

const InputWrap = styled.div`
  flex: 1 1 auto;
  min-width: 0;
  display: flex;
  border-radius: 22px;
  background: #1f1f25;
  border: 1px solid rgba(255, 255, 255, 0.1);
  transition: border-color 0.15s ease, box-shadow 0.15s ease;

  &:focus-within {
    border-color: ${accent};
    box-shadow: 0 0 0 3px rgba(251, 191, 36, 0.15);
  }
`;

const Textarea = styled.textarea`
  flex: 1 1 auto;
  min-width: 0;
  min-height: 42px;
  max-height: 140px;
  padding: 10px 16px;
  border: none;
  background: transparent;
  color: #fff;
  /* 16px verhindert das automatische Hineinzoomen auf iOS */
  font-size: 16px;
  line-height: 22px;
  font-family: inherit;
  resize: none;
  outline: none;

  &::placeholder {
    color: #6b7280;
  }
`;

const SendButton = styled.button`
  flex: 0 0 auto;
  width: 44px;
  height: 44px;
  border-radius: 50%;
  border: none;
  background: ${accent};
  color: #111;
  cursor: pointer;
  display: grid;
  place-items: center;
  box-shadow: 0 4px 14px rgba(251, 191, 36, 0.3);
  transition: transform 0.1s ease, background 0.15s ease, box-shadow 0.15s ease;
  -webkit-tap-highlight-color: transparent;

  svg {
    width: 20px;
    height: 20px;
    margin-left: 2px;
  }

  &:active:not(:disabled) {
    transform: scale(0.92);
  }

  &:disabled {
    background: #2a2a30;
    color: #6b7280;
    box-shadow: none;
    cursor: not-allowed;
  }
`;

const ErrorBar = styled.div`
  font-size: 0.8rem;
  color: #fca5a5;
  background: rgba(239, 68, 68, 0.12);
  border: 1px solid rgba(239, 68, 68, 0.35);
  border-radius: 10px;
  padding: 6px 10px;
`;

const NoSitzungMessage = styled.div`
  display: flex;
  justify-content: center;
  align-items: center;
  min-height: calc(100vh - 100px);
  font-size: 1.1rem;
  color: #ccc;
  text-align: center;
  padding: 20px;
`;

const SendIcon = () => (
  <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
    <path d="M3.4 20.4 20.85 12.9a1 1 0 0 0 0-1.8L3.4 3.6a.99.99 0 0 0-1.39 1.11L4 11l9 1-9 1-1.99 6.29a.99.99 0 0 0 1.39 1.11Z" />
  </svg>
);

/* ------------------------------------------------------------------ */
/* Komponente                                                          */
/* ------------------------------------------------------------------ */

function ElferratView() {
  const { aktiveSitzung } = useContext(SitzungContext);
  const socket = useContext(SocketContext);

  const [zettel, setZettel] = useState([]);
  const [text, setText] = useState('');
  const [recipient, setRecipient] = useState('anModeration');
  const [priority, setPriority] = useState('normal');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [sendError, setSendError] = useState('');
  const [hideDone, setHideDone] = useState(false);
  const [online, setOnline] = useState(() => Boolean(socket?.connected));
  const [atBottom, setAtBottom] = useState(true);
  const [unread, setUnread] = useState(0);

  const containerRef = useRef(null);
  const scrollRef = useRef(null);
  const composerRef = useRef(null);
  const textareaRef = useRef(null);
  const prevCountRef = useRef(0);
  const initialScrollDone = useRef(false);
  const atBottomRef = useRef(true);

  useVisualViewportHeight(containerRef);

  const loadZettel = useCallback(async () => {
    if (!aktiveSitzung) return;
    try {
      const response = await axios.get(`/api/sitzung/${aktiveSitzung}/zettel`);
      setZettel(Array.isArray(response.data) ? response.data : []);
    } catch (error) {
      console.error('Fehler beim Laden der Zettel:', error);
    }
  }, [aktiveSitzung]);

  useEffect(() => {
    if (!aktiveSitzung) return;
    initialScrollDone.current = false;
    prevCountRef.current = 0;
    loadZettel();
  }, [aktiveSitzung, loadZettel]);

  useEffect(() => {
    if (!socket || !aktiveSitzung) return undefined;

    const joinAndSync = () => {
      setOnline(true);
      socket.emit('joinSitzung', aktiveSitzung);
      loadZettel();
    };
    const handleDisconnect = () => setOnline(false);

    if (socket.connected) joinAndSync();

    socket.on('connect', joinAndSync);
    socket.on('disconnect', handleDisconnect);

    return () => {
      socket.off('connect', joinAndSync);
      socket.off('disconnect', handleDisconnect);
      socket.emit('leaveSitzung', aktiveSitzung);
    };
  }, [socket, aktiveSitzung, loadZettel]);

  useEffect(() => {
    if (!socket || !aktiveSitzung) return undefined;

    const handleZettelUpdate = () => loadZettel();
    socket.on('zettelHinzugefuegt', handleZettelUpdate);
    socket.on('zettelGeschlossen', handleZettelUpdate);

    return () => {
      socket.off('zettelHinzugefuegt', handleZettelUpdate);
      socket.off('zettelGeschlossen', handleZettelUpdate);
    };
  }, [socket, aktiveSitzung, loadZettel]);

  useEffect(() => {
    if (!aktiveSitzung) return undefined;
    const syncInterval = setInterval(loadZettel, ZETTEL_SYNC_INTERVAL_MS);
    return () => clearInterval(syncInterval);
  }, [aktiveSitzung, loadZettel]);

  // Höhe des Eingabebereichs für die Position des "Nach unten"-Knopfs merken
  useEffect(() => {
    const composer = composerRef.current;
    const container = containerRef.current;
    if (!composer || !container || typeof ResizeObserver === 'undefined') return undefined;
    const ro = new ResizeObserver(() => {
      container.style.setProperty('--composer-h', `${composer.offsetHeight}px`);
    });
    ro.observe(composer);
    return () => ro.disconnect();
  }, [aktiveSitzung]);

  // Wenn Tastatur oder Eingabefeld den Chat verkleinern, unten "kleben" bleiben
  useEffect(() => {
    const el = scrollRef.current;
    if (!el || typeof ResizeObserver === 'undefined') return undefined;
    const ro = new ResizeObserver(() => {
      if (atBottomRef.current) el.scrollTop = el.scrollHeight;
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, [aktiveSitzung]);

  const allMessages = useMemo(() => {
    return [...zettel]
      .filter((z) => {
        if (z.sender === 'elferrat') return true;
        return z.type === 'anModeration' || z.type === 'anAlle';
      })
      .sort((a, b) => new Date(a.timestamp).getTime() - new Date(b.timestamp).getTime());
  }, [zettel]);

  const openCount = useMemo(
    () => allMessages.filter(m => m.sender !== 'elferrat' && !m.geschlossen).length,
    [allMessages]
  );

  const messages = useMemo(
    () => (hideDone ? allMessages.filter(m => !m.geschlossen) : allMessages),
    [allMessages, hideDone]
  );

  // Liste mit Tagestrennern und Gruppierungsinfos aufbereiten
  const items = useMemo(() => {
    const result = [];
    let prev = null;
    messages.forEach((msg, idx) => {
      const date = new Date(msg.timestamp);
      if (!prev || new Date(prev.timestamp).toDateString() !== date.toDateString()) {
        result.push({ kind: 'day', key: `day-${date.toDateString()}`, label: dayLabel(date) });
        prev = null;
      }
      const next = messages[idx + 1];
      const sameAsPrev = prev
        && prev.sender === msg.sender
        && (msg.sender !== 'elferrat' || prev.type === msg.type)
        && date - new Date(prev.timestamp) < GROUP_GAP_MS;
      const sameAsNext = next
        && next.sender === msg.sender
        && (msg.sender !== 'elferrat' || next.type === msg.type)
        && new Date(next.timestamp) - date < GROUP_GAP_MS
        && new Date(next.timestamp).toDateString() === date.toDateString();
      result.push({ kind: 'msg', key: msg.id, msg, grouped: Boolean(sameAsPrev), last: !sameAsNext });
      prev = msg;
    });
    return result;
  }, [messages]);

  const scrollToBottom = useCallback((behavior = 'smooth') => {
    const el = scrollRef.current;
    if (!el) return;
    el.scrollTo({ top: el.scrollHeight, behavior });
    setUnread(0);
  }, []);

  const handleScroll = () => {
    const el = scrollRef.current;
    if (!el) return;
    const near = el.scrollHeight - el.scrollTop - el.clientHeight < NEAR_BOTTOM_PX;
    atBottomRef.current = near;
    setAtBottom(near);
    if (near) setUnread(0);
  };

  // Automatisch nach unten scrollen – aber nur, wenn man nicht gerade hochgescrollt hat
  useLayoutEffect(() => {
    const count = messages.length;
    const prevCount = prevCountRef.current;
    prevCountRef.current = count;
    if (count === 0) return;

    if (!initialScrollDone.current) {
      initialScrollDone.current = true;
      scrollToBottom('auto');
      return;
    }
    if (count <= prevCount) return;

    const newest = messages[count - 1];
    if (atBottom || newest?.sender === 'elferrat') {
      scrollToBottom('smooth');
    } else {
      setUnread(u => u + (count - prevCount));
    }
  }, [messages, atBottom, scrollToBottom]);

  // Eingabefeld mit dem Text mitwachsen lassen
  useLayoutEffect(() => {
    const ta = textareaRef.current;
    if (!ta) return;
    ta.style.height = 'auto';
    ta.style.height = `${Math.min(ta.scrollHeight, 140)}px`;
  }, [text]);

  const handleSend = async (e) => {
    e?.preventDefault();
    const trimmed = text.trim();
    if (!trimmed || !aktiveSitzung || isSubmitting) return;

    setIsSubmitting(true);
    setSendError('');
    try {
      await axios.post(`/api/sitzung/${aktiveSitzung}/zettel`, {
        text: trimmed,
        type: recipient,
        priority,
        sender: 'elferrat'
      });
      setText('');
      setPriority('normal');
      loadZettel();
    } catch (error) {
      console.error('Fehler beim Senden des Zettels:', error);
      setSendError('Nachricht konnte nicht gesendet werden. Bitte erneut versuchen.');
    } finally {
      setIsSubmitting(false);
      // Tastatur auf dem Handy offen lassen
      textareaRef.current?.focus();
    }
  };

  const handleKeyDown = (e) => {
    // Auf Touch-Geräten macht Enter eine neue Zeile; gesendet wird per Knopf
    if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing && !isTouchDevice()) {
      e.preventDefault();
      handleSend();
    }
  };

  const cyclePriority = () => {
    setPriority(p => PRIORITIES[(PRIORITIES.indexOf(p) + 1) % PRIORITIES.length]);
  };

  const handleMarkDone = async (zettelId) => {
    if (!aktiveSitzung) return;
    // Optimistisch als erledigt anzeigen
    setZettel(prev => prev.map(z => (z.id === zettelId ? { ...z, geschlossen: true } : z)));
    try {
      await axios.delete(`/api/sitzung/${aktiveSitzung}/zettel/${zettelId}`);
    } catch (error) {
      console.error('Fehler beim Markieren als erledigt:', error);
      loadZettel();
    }
  };

  if (!aktiveSitzung) {
    return (
      <NoSitzungMessage>
        Keine aktive Sitzung ausgewählt. Bitte wählen Sie eine Sitzung aus.
      </NoSitzungMessage>
    );
  }

  const prioMeta = PRIORITY_META[priority];
  const placeholder = isTouchDevice()
    ? 'Nachricht …'
    : 'Nachricht … (Enter sendet, Shift+Enter neue Zeile)';

  return (
    <Container ref={containerRef}>
      <Header>
        <HeaderAvatar aria-hidden="true">🎩</HeaderAvatar>
        <HeaderText>
          <Title>Elferrat-Chat</Title>
          <Subtitle>
            <StatusDot $online={online} />
            {online ? 'live' : 'offline'}
            {' · '}
            {openCount === 0 ? 'nichts offen' : `${openCount} offen`}
          </Subtitle>
        </HeaderText>
        <Segmented role="group" aria-label="Filter">
          <SegmentButton type="button" $active={hideDone} aria-pressed={hideDone} onClick={() => setHideDone(true)}>
            Offen
          </SegmentButton>
          <SegmentButton type="button" $active={!hideDone} aria-pressed={!hideDone} onClick={() => setHideDone(false)}>
            Alle
          </SegmentButton>
        </Segmented>
      </Header>

      <MessageArea ref={scrollRef} onScroll={handleScroll}>
        <MessageList>
          {items.length === 0 ? (
            <EmptyState>
              <span aria-hidden="true">💬</span>
              {hideDone && allMessages.length > 0
                ? 'Keine offenen Nachrichten.'
                : <>Noch keine Nachrichten.<br />Schreib die erste Nachricht unten.</>}
            </EmptyState>
          ) : (
            items.map((item) => {
              if (item.kind === 'day') {
                return <DaySeparator key={item.key}>{item.label}</DaySeparator>;
              }
              const { msg, grouped, last } = item;
              const own = msg.sender === 'elferrat';
              const isNew = Date.now() - new Date(msg.timestamp).getTime() < 5000;
              const sender = getSenderMeta(msg.sender);
              const showPrio = msg.priority === 'wichtig' || msg.priority === 'dringend';

              return (
                <Row key={item.key} $own={own} $grouped={grouped}>
                  {!own && (
                    <Avatar $color={sender.color} $hidden={!last} aria-hidden="true">
                      {sender.icon}
                    </Avatar>
                  )}
                  <Bubble
                    $own={own}
                    $priority={msg.priority}
                    $closed={msg.geschlossen}
                    $isNew={isNew}
                    $tail={last}
                  >
                    {(!grouped || showPrio) && (
                      <SenderLine $color={own ? undefined : sender.color}>
                        {!grouped && (own
                          ? <RecipientTag>→ {getZettelTypeLabel(msg.type).replace(/^An /, '')}</RecipientTag>
                          : <span>{getSenderLabel(msg.sender)}</span>)}
                        {showPrio && (
                          <PriorityBadge $priority={msg.priority}>
                            {PRIORITY_META[msg.priority].icon} {PRIORITY_META[msg.priority].label}
                          </PriorityBadge>
                        )}
                      </SenderLine>
                    )}
                    <Text>{msg.text}</Text>
                    <Meta $own={own}>
                      {msg.geschlossen && <DoneTag>✓ erledigt</DoneTag>}
                      <span>{formatTime(msg.timestamp)}</span>
                    </Meta>
                  </Bubble>
                  {!own && !msg.geschlossen && (
                    <DoneButton
                      type="button"
                      onClick={() => handleMarkDone(msg.id)}
                      aria-label="Als erledigt markieren"
                      title="Als erledigt markieren"
                    >
                      ✓<span>Erledigt</span>
                    </DoneButton>
                  )}
                </Row>
              );
            })
          )}
        </MessageList>
      </MessageArea>

      {!atBottom && messages.length > 0 && (
        <JumpButton type="button" onClick={() => scrollToBottom('smooth')} aria-label="Zu den neuesten Nachrichten">
          {unread > 0 && <b>{unread}</b>}
          ↓
        </JumpButton>
      )}

      <Composer ref={composerRef} onSubmit={handleSend}>
        <ComposerInner>
          {sendError && <ErrorBar role="alert">{sendError}</ErrorBar>}
          <ChipRow role="radiogroup" aria-label="Empfänger">
            <ChipLabel>An</ChipLabel>
            {RECIPIENT_OPTIONS.map(opt => (
              <Chip
                key={opt.value}
                type="button"
                role="radio"
                aria-checked={recipient === opt.value}
                $active={recipient === opt.value}
                onClick={() => setRecipient(opt.value)}
              >
                <span aria-hidden="true">{opt.icon}</span>
                {opt.label}
              </Chip>
            ))}
          </ChipRow>
          <InputRow>
            <PriorityButton
              type="button"
              $priority={priority}
              onClick={cyclePriority}
              aria-label={`Priorität: ${prioMeta.label} (tippen zum Ändern)`}
              title={`Priorität: ${prioMeta.label} – klicken zum Ändern`}
            >
              <span className="icon" aria-hidden="true">{priority === 'normal' ? '!' : prioMeta.icon}</span>
              <span className="label">{prioMeta.label}</span>
            </PriorityButton>
            <InputWrap>
              <Textarea
                ref={textareaRef}
                value={text}
                onChange={(e) => setText(e.target.value)}
                onKeyDown={handleKeyDown}
                placeholder={placeholder}
                rows={1}
                enterKeyHint={isTouchDevice() ? 'enter' : 'send'}
                aria-label="Nachricht"
              />
            </InputWrap>
            <SendButton
              type="submit"
              disabled={isSubmitting || !text.trim()}
              aria-label="Senden"
              onMouseDown={(e) => e.preventDefault()}
            >
              <SendIcon />
            </SendButton>
          </InputRow>
        </ComposerInner>
      </Composer>
    </Container>
  );
}

export default ElferratView;
