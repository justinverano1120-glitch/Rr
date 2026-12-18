import React, { useEffect, useRef, useState } from 'react';
import {
  ChevronDown,
  ChevronUp,
  MessageSquare,
  Send,
  Volume2,
  VolumeX,
  Wifi,
  WifiOff,
} from 'lucide-react';
import { HERO_MAP } from '../data/roster';
import { WorldChatMessage } from '../services/worldSyncClient';
import { HeroId } from '../types/game';

interface WorldChatBoxProps {
  messages: WorldChatMessage[];
  connected: boolean;
  playerCount: number;
  realmLabel: string;
  mySessionId: string;
  onSendChat: (text: string) => void;
  onFocusChange?: (focused: boolean) => void;
  talkAloud: boolean;
  onToggleTalkAloud: () => void;
  className?: string;
}

export const WorldChatBox: React.FC<WorldChatBoxProps> = ({
  messages,
  connected,
  playerCount,
  realmLabel,
  mySessionId,
  onSendChat,
  onFocusChange,
  talkAloud,
  onToggleTalkAloud,
  className = '',
}) => {
  const [open, setOpen] = useState(true);
  const [draft, setDraft] = useState('');
  const [unread, setUnread] = useState(0);
  const inputRef = useRef<HTMLInputElement | null>(null);
  const scrollRef = useRef<HTMLDivElement | null>(null);
  const lastSeenCountRef = useRef(messages.length);

  // Track unread messages while collapsed & auto-scroll when open
  useEffect(() => {
    const diff = messages.length - lastSeenCountRef.current;
    if (diff > 0) {
      if (open) {
        lastSeenCountRef.current = messages.length;
        setUnread(0);
      } else {
        setUnread((u) => Math.min(99, u + diff));
      }
    } else if (diff < 0) {
      lastSeenCountRef.current = messages.length;
    }

    if (open && scrollRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
    }
  }, [messages.length, open]);

  // Roblox-style "/" shortcut to open & focus chat input
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const isTyping =
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.isContentEditable);
      if (e.key === '/' && !isTyping) {
        e.preventDefault();
        setOpen(true);
        setUnread(0);
        lastSeenCountRef.current = messages.length;
        window.setTimeout(() => inputRef.current?.focus(), 20);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [messages.length]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = draft.trim();
    if (!cleaned) {
      inputRef.current?.blur();
      return;
    }
    onSendChat(cleaned);
    setDraft('');
    inputRef.current?.blur();
  };

  return (
    <div
      data-testid="world-chat-box"
      onPointerDown={(e) => e.stopPropagation()}
      className={`pointer-events-auto flex w-[228px] max-w-[44vw] flex-col overflow-hidden rounded-[10px] border-2 border-slate-950 bg-slate-950/78 shadow-[0_4px_14px_rgba(2,6,23,0.58)] sm:w-[268px] lg:w-[296px] ${className}`}
    >
      {/* Header Bar */}
      <div className="flex items-center justify-between gap-1 border-b border-slate-800/80 bg-slate-900/90 px-2 py-1">
        <button
          type="button"
          onClick={() => {
            setOpen((prev) => {
              const next = !prev;
              if (next) {
                setUnread(0);
                lastSeenCountRef.current = messages.length;
              }
              return next;
            });
          }}
          className="flex min-w-0 flex-1 items-center gap-1.5 text-left"
        >
          <MessageSquare className="h-3 w-3 shrink-0 text-sky-400" />
          <span className="truncate text-[10px] font-black text-white">
            {realmLabel}
          </span>
          <span className="flex shrink-0 items-center gap-0.5 rounded bg-slate-800 px-1 py-0.5 text-[8.5px] font-black text-emerald-300">
            {connected ? (
              <Wifi className="h-2.5 w-2.5 text-emerald-400" />
            ) : (
              <WifiOff className="h-2.5 w-2.5 text-amber-400" />
            )}
            {playerCount}
          </span>
          {!open && unread > 0 && (
            <span className="rounded-full bg-rose-500 px-1.5 py-0.5 text-[8px] font-black leading-none text-white">
              {unread}
            </span>
          )}
          {open ? (
            <ChevronUp className="ml-auto h-3 w-3 shrink-0 text-slate-400" />
          ) : (
            <ChevronDown className="ml-auto h-3 w-3 shrink-0 text-slate-400" />
          )}
        </button>

        <button
          type="button"
          onClick={onToggleTalkAloud}
          title={talkAloud ? 'Voice chat aloud: ON' : 'Voice chat aloud: OFF'}
          aria-label="Toggle chat voice aloud"
          className={`flex h-5 w-5 shrink-0 items-center justify-center rounded border border-slate-700 transition ${
            talkAloud
              ? 'bg-emerald-500/25 text-emerald-300'
              : 'bg-slate-800 text-slate-400 hover:text-white'
          }`}
        >
          {talkAloud ? <Volume2 className="h-3 w-3" /> : <VolumeX className="h-3 w-3" />}
        </button>
      </div>

      {/* Message Feed + Input */}
      {open && (
        <>
          <div
            ref={scrollRef}
            className="custom-scroll flex max-h-[88px] min-h-[56px] flex-col gap-0.5 overflow-y-auto px-2 py-1.5 text-[10px] leading-snug sm:max-h-[118px] lg:max-h-[140px] lg:text-[11px]"
          >
            {messages.length === 0 ? (
              <p className="py-2 text-center text-[9.5px] font-semibold text-slate-400">
                Press <span className="rounded bg-slate-800 px-1 text-slate-200">/</span> to chat with players here.
              </p>
            ) : (
              messages.map((msg) => {
                if (msg.kind === 'system') {
                  return (
                    <p
                      key={msg.id}
                      className="break-words text-[9px] font-bold italic text-amber-200/90"
                    >
                      {msg.text}
                    </p>
                  );
                }
                const hero = HERO_MAP[(msg.senderHeroId as HeroId) || 'jm'];
                const nameColor = hero?.accentColor || '#38BDF8';
                const isMe = msg.senderId === mySessionId;
                return (
                  <p key={msg.id} className="break-words text-slate-100">
                    <span
                      style={{ color: isMe ? '#86EFAC' : nameColor }}
                      className="font-black"
                    >
                      {msg.senderName}:
                    </span>{' '}
                    <span className="font-medium text-white">{msg.text}</span>
                  </p>
                );
              })
            )}
          </div>

          <form
            onSubmit={handleSubmit}
            className="flex items-center gap-1 border-t border-slate-800/80 bg-slate-900/90 px-1.5 py-1"
          >
            <input
              ref={inputRef}
              type="text"
              value={draft}
              maxLength={140}
              onChange={(e) => setDraft(e.target.value)}
              onFocus={() => onFocusChange?.(true)}
              onBlur={() => onFocusChange?.(false)}
              onKeyDown={(e) => {
                e.stopPropagation();
                if (e.key === 'Escape') {
                  inputRef.current?.blur();
                }
              }}
              placeholder="Say something... (/)"
              className="min-w-0 flex-1 rounded-[6px] border border-slate-700 bg-slate-950/90 px-2 py-1 text-[10px] font-semibold text-white placeholder-slate-500 outline-none focus:border-sky-400"
            />
            <button
              type="submit"
              aria-label="Send chat message"
              className="flex h-6 w-6 shrink-0 items-center justify-center rounded-[6px] border border-slate-950 bg-sky-500 text-white hover:bg-sky-400 active:scale-95"
            >
              <Send className="h-3 w-3" />
            </button>
          </form>
        </>
      )}
    </div>
  );
};
