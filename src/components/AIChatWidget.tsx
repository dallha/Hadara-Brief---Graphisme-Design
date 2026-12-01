import React, { useState, useRef, useEffect, useCallback } from 'react';
import { MessageSquare, X, Send, Bot, Phone, RefreshCw, ExternalLink } from 'lucide-react';
import { motion, AnimatePresence } from 'framer-motion';
import ReactMarkdown from 'react-markdown';
import { useTranslation } from 'react-i18next';
import { cn } from '../utils/cn';
import API_BASE from '../config';
import { formatDate, getLanguageHeaders } from '../i18n';

type Message = {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  timestamp: number;
  isError?: boolean;
};

const STORAGE_KEY = 'hadara-chat-messages';
const MAX_MESSAGES = 50;
const REQUEST_TIMEOUT = 30000;

const generateId = () => `${Date.now()}-${Math.random().toString(36).slice(2, 9)}`;

const loadMessages = (welcomeText: string): Message[] => {
  try {
    const stored = localStorage.getItem(STORAGE_KEY);
    if (stored) {
      const parsed = JSON.parse(stored);
      if (Array.isArray(parsed) && parsed.length > 0) return parsed;
    }
  } catch {}
  return [{
    id: generateId(),
    role: 'assistant',
    content: welcomeText,
    timestamp: Date.now(),
  }];
};

const saveMessages = (msgs: Message[]) => {
  try {
    const toStore = msgs.slice(-MAX_MESSAGES);
    localStorage.setItem(STORAGE_KEY, JSON.stringify(toStore));
  } catch {}
};

export const AIChatWidget: React.FC = () => {
  const { t } = useTranslation('app');
  const [isOpen, setIsOpen] = useState(false);
  const [messages, setMessages] = useState<Message[]>(() => loadMessages(t('chat.welcome')));
  const [inputValue, setInputValue] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [lastError, setLastError] = useState<string | null>(null);
  const [isOnline, setIsOnline] = useState(navigator.onLine);
  const messagesEndRef = useRef<HTMLDivElement>(null);
  const abortControllerRef = useRef<AbortController | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  const scrollToBottom = useCallback(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, []);

  useEffect(() => {
    if (isOpen) {
      scrollToBottom();
      setTimeout(() => inputRef.current?.focus(), 100);
    }
  }, [messages, isOpen, scrollToBottom]);

  useEffect(() => {
    saveMessages(messages);
  }, [messages]);

  useEffect(() => {
    const handleOnline = () => setIsOnline(true);
    const handleOffline = () => setIsOnline(false);
    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);
    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, []);

  useEffect(() => {
    if (!isOpen) return;
    const handleViewport = () => {
      const viewport = window.visualViewport;
      if (viewport) {
        const bottom = window.innerHeight - viewport.height - viewport.offsetTop;
        document.documentElement.style.setProperty('--chat-bottom', `${Math.max(96, bottom + 16)}px`);
      }
    };
    window.visualViewport?.addEventListener('resize', handleViewport);
    window.visualViewport?.addEventListener('scroll', handleViewport);
    handleViewport();
    return () => {
      window.visualViewport?.removeEventListener('resize', handleViewport);
      window.visualViewport?.removeEventListener('scroll', handleViewport);
      document.documentElement.style.removeProperty('--chat-bottom');
    };
  }, [isOpen]);

  const sendMessage = useCallback(async ( msgs: Message[], retryMessage?: Message) => {
    const outgoing = retryMessage ? [...msgs.slice(0, -1), retryMessage] : msgs;
    const payload = outgoing.map(m => ({ role: m.role, content: m.content }));

    const controller = new AbortController();
    abortControllerRef.current = controller;

    const timeoutId = setTimeout(() => controller.abort(), REQUEST_TIMEOUT);

    try {
      const response = await fetch(`${API_BASE}/api/chat/`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...getLanguageHeaders(),
        },
        body: JSON.stringify({ messages: payload }),
        signal: controller.signal,
      });

      clearTimeout(timeoutId);

      if (!response.ok) {
        const errorData = await response.json().catch(() => null);
        const errorMsg = errorData?.reply || errorData?.error || t('chat.serverError', { status: response.status });
        throw new Error(errorMsg);
      }

      const data = await response.json();
      if (!data.reply || typeof data.reply !== 'string') {
        throw new Error(t('chat.invalidResponse'));
      }

      return data.reply;
    } catch (error: any) {
      clearTimeout(timeoutId);
      if (error.name === 'AbortError') {
        throw new Error(t('chat.timeoutError'));
      }
      if (!navigator.onLine) {
        throw new Error(t('chat.offlineError'));
      }
      throw error;
    } finally {
      abortControllerRef.current = null;
    }
  }, [t]);

  const handleSend = useCallback(async (e?: React.FormEvent) => {
    e?.preventDefault();
    if (!inputValue.trim() || isLoading) return;

    const userMessage: Message = {
      id: generateId(),
      role: 'user',
      content: inputValue.trim(),
      timestamp: Date.now(),
    };

    const newMessages = [...messages, userMessage];
    setMessages(newMessages);
    setInputValue('');
    setIsLoading(true);
    setLastError(null);

    try {
      const reply = await sendMessage(newMessages);
      setMessages(prev => [...prev, {
        id: generateId(),
        role: 'assistant',
        content: reply,
        timestamp: Date.now(),
      }]);
    } catch (error: any) {
      const errorContent = error.message || t('chat.genericError');
      setLastError(errorContent);
      setMessages(prev => [...prev, {
        id: generateId(),
        role: 'assistant',
        content: errorContent,
        timestamp: Date.now(),
        isError: true,
      }]);
    } finally {
      setIsLoading(false);
    }
  }, [inputValue, isLoading, messages, sendMessage, t]);

  const handleRetry = useCallback(async () => {
    if (isLoading || messages.length < 2) return;

    const lastUserMsg = [...messages].reverse().find(m => m.role === 'user');
    if (!lastUserMsg) return;

    const messagesWithoutLastError = messages.filter(
      m => !(m.role === 'assistant' && m.isError)
    );

    setIsLoading(true);
    setLastError(null);

    try {
      const reply = await sendMessage(messagesWithoutLastError, lastUserMsg);
      setMessages(prev => {
        const filtered = prev.filter(m => !(m.role === 'assistant' && m.isError));
        return [...filtered, {
          id: generateId(),
          role: 'assistant',
          content: reply,
          timestamp: Date.now(),
        }];
      });
    } catch (error: any) {
      setLastError(error.message);
      setMessages(prev => {
        const filtered = prev.filter(m => !(m.role === 'assistant' && m.isError));
        return [...filtered, {
          id: generateId(),
          role: 'assistant',
          content: error.message,
          timestamp: Date.now(),
          isError: true,
        }];
      });
    } finally {
      setIsLoading(false);
    }
  }, [isLoading, messages, sendMessage]);

  const handleWhatsApp = useCallback(() => {
    const text = encodeURIComponent(t('chat.whatsappMessage'));
    window.open(`https://wa.me/221776232741?text=${text}`, '_blank');
  }, [t]);

  const handleBrief = useCallback(() => {
    window.open('/brief', '_blank');
  }, []);

  const handleCancel = useCallback(() => {
    abortControllerRef.current?.abort();
    setIsLoading(false);
  }, []);

  const formatTime = (ts: number) => {
    return formatDate(new Date(ts), { hour: '2-digit', minute: '2-digit' });
  };

  return (
    <div
      className="fixed end-4 sm:end-6 z-[100] flex flex-col items-end"
      style={{ bottom: 'var(--chat-bottom, 96px)' }}
    >
      <AnimatePresence>
        {isOpen && (
          <motion.div
            initial={{ opacity: 0, scale: 0.9, y: 20 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.9, y: 20 }}
            className="mb-4 w-[calc(100vw-2rem)] sm:w-[380px] bg-slate-900 border border-slate-700/50 rounded-2xl shadow-2xl shadow-black/50 overflow-hidden flex flex-col"
            style={{ height: 'min(560px, calc(100vh - 140px))' }}
          >
            {/* Header */}
            <div className="bg-slate-800 p-4 border-b border-slate-700/50 flex items-center justify-between shrink-0">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 bg-amber-400 rounded-full flex items-center justify-center shrink-0">
                  <Bot className="w-6 h-6 text-slate-900" />
                </div>
                <div>
                  <h3 className="font-bold text-slate-100">{t('chat.assistantName')}</h3>
                  <p className={cn("text-xs", isOnline ? "text-green-400" : "text-slate-500")}>
                    {isOnline ? t('chat.online') : t('chat.offline')}
                  </p>
                </div>
              </div>
              <button
                onClick={() => setIsOpen(false)}
                className="p-2 rounded-full hover:bg-slate-700 text-slate-400 hover:text-slate-200 transition-colors"
                aria-label={t('chat.closeChat')}
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Messages */}
            <div
              className="flex-1 overflow-y-auto p-4 space-y-4 bg-slate-900/50"
              role="log"
              aria-label={t('chat.conversationLabel')}
              aria-live="polite"
            >
              {messages.map((msg) => (
                <div key={msg.id} className={cn("flex", msg.role === 'user' ? "justify-end" : "justify-start")}>
                  <div className={cn(
                    "max-w-[85%] rounded-2xl px-4 py-2.5 text-sm",
                    msg.role === 'user'
                      ? "bg-amber-400 text-slate-950 rounded-te-sm"
                      : msg.isError
                        ? "bg-red-900/30 text-red-200 border border-red-700/50 rounded-ts-sm"
                        : "bg-slate-800 text-slate-200 border border-slate-700/50 rounded-ts-sm"
                  )}>
                    {msg.role === 'assistant' ? (
                      <div className="prose prose-invert prose-sm max-w-none prose-p:my-1 prose-a:text-amber-400 prose-strong:text-slate-100">
                        <ReactMarkdown>{msg.content}</ReactMarkdown>
                      </div>
                    ) : (
                      msg.content
                    )}
                    <div className={cn(
                      "text-[10px] mt-1 opacity-50",
                      msg.role === 'user' ? "text-slate-950" : "text-slate-400"
                    )}>
                      {formatTime(msg.timestamp)}
                    </div>
                  </div>
                </div>
              ))}
              {isLoading && (
                <div className="flex justify-start">
                  <div className="bg-slate-800 text-slate-400 border border-slate-700/50 rounded-2xl rounded-ts-sm px-4 py-3 flex gap-1 items-center">
                    <span className="w-2 h-2 bg-slate-500 rounded-full animate-bounce"></span>
                    <span className="w-2 h-2 bg-slate-500 rounded-full animate-bounce" style={{ animationDelay: '0.2s' }}></span>
                    <span className="w-2 h-2 bg-slate-500 rounded-full animate-bounce" style={{ animationDelay: '0.4s' }}></span>
                  </div>
                </div>
              )}
              <div ref={messagesEndRef} />
            </div>

            {/* Error + Retry */}
            {lastError && !isLoading && (
              <div className="px-3 py-2 bg-red-900/20 border-t border-red-700/30 flex items-center gap-2">
                <button
                  onClick={handleRetry}
                  className="flex items-center gap-1.5 px-3 py-1.5 bg-amber-400 text-slate-900 text-xs font-medium rounded-full hover:bg-amber-300 transition-colors"
                >
                  <RefreshCw className="w-3 h-3" />
                  {t('chat.retry')}
                </button>
                <button
                  onClick={handleWhatsApp}
                  className="flex items-center gap-1.5 px-3 py-1.5 bg-green-600 text-white text-xs font-medium rounded-full hover:bg-green-500 transition-colors"
                >
                  <Phone className="w-3 h-3" />
                  {t('chat.whatsappButton')}
                </button>
              </div>
            )}

            {/* Footer / Input */}
            <div className="p-3 bg-slate-800 border-t border-slate-700/50 space-y-2 shrink-0">
              <form onSubmit={handleSend} className="relative flex items-center">
                <input
                  ref={inputRef}
                  type="text"
                  value={inputValue}
                  onChange={(e) => setInputValue(e.target.value)}
                  placeholder={isOnline ? t('chat.placeholderOnline') : t('chat.placeholderOffline')}
                  disabled={!isOnline}
                  enterKeyHint="send"
                  inputMode="text"
                  className="w-full bg-slate-900 border border-slate-700 rounded-full ps-4 pe-12 py-3 text-sm text-slate-200 focus:outline-none focus:border-amber-400/50 transition-colors disabled:opacity-50"
                  aria-label={t('chat.inputLabel')}
                />
                {isLoading ? (
                  <button
                    type="button"
                    onClick={handleCancel}
                    className="absolute end-2 p-2 rounded-full bg-red-500 text-white hover:bg-red-400 transition-colors"
                    aria-label={t('chat.cancel')}
                  >
                    <X className="w-4 h-4" />
                  </button>
                ) : (
                  <button
                    type="submit"
                    disabled={!inputValue.trim() || !isOnline}
                    className="absolute end-2 p-2 rounded-full bg-amber-400 text-slate-900 hover:bg-amber-300 disabled:opacity-50 disabled:hover:bg-amber-400 transition-colors"
                    aria-label={t('chat.send')}
                  >
                    <Send className="w-4 h-4 rtl-flip" />
                  </button>
                )}
              </form>
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={handleBrief}
                  className="flex-1 py-2 bg-slate-900/50 hover:bg-slate-700 text-slate-300 text-xs font-medium rounded-full transition-colors flex items-center justify-center gap-1.5 border border-slate-700/30"
                >
                  <ExternalLink className="w-3 h-3 rtl-flip" />
                  {t('chat.briefButton')}
                </button>
                <button
                  type="button"
                  onClick={handleWhatsApp}
                  className="flex-1 py-2 bg-slate-900/50 hover:bg-slate-700 text-slate-300 text-xs font-medium rounded-full transition-colors flex items-center justify-center gap-1.5 border border-slate-700/30"
                >
                  <Phone className="w-3 h-3 text-green-400" />
                  {t('chat.whatsappButton')}
                </button>
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      <button
        onClick={() => setIsOpen(!isOpen)}
        className={cn(
          "w-14 h-14 rounded-full flex items-center justify-center shadow-2xl transition-transform hover:scale-110 active:scale-95",
          isOpen ? "bg-slate-800 text-slate-200 border border-slate-700" : "bg-amber-400 text-slate-950"
        )}
        aria-label={isOpen ? t('chat.closeChat') : t('chat.openChat')}
        aria-expanded={isOpen}
      >
        {isOpen ? <X className="w-6 h-6" /> : <MessageSquare className="w-6 h-6" />}
      </button>
    </div>
  );
};
