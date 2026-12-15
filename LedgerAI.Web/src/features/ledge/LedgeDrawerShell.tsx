import React, { useState } from 'react';
import { Bot, Send, X } from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { ApiClientError } from '@/core/api/apiClient';
import { aiChatApi } from '@/core/api/endpoints/aiChatApi';
import type { NormalizedIntentDto } from '@/types/api.types';

export interface LedgeDrawerShellProps {
  isOpen: boolean;
  onClose: () => void;
}

export const LedgeDrawerShell: React.FC<LedgeDrawerShellProps> = ({ isOpen, onClose }) => {
  const [prompt, setPrompt] = useState('');
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [history, setHistory] = useState<Array<{ id: string; text: string; intent: NormalizedIntentDto }>>([]);

  if (!isOpen) return null;

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    const text = prompt.trim();
    if (!text || sending) return;
    setSending(true);
    setError(null);
    try {
      const intent = await aiChatApi.extractIntent(text);
      setHistory((curr) => [{ id: String(Date.now()), text, intent }, ...curr]);
      setPrompt('');
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : 'Unable to extract intent from Ledge AI.');
    } finally {
      setSending(false);
    }
  };

  return (
    <aside
      aria-label="Ledge AI Co-Pilot Drawer"
      className="fixed inset-y-0 right-0 z-40 w-full sm:w-96 bg-surface border-l border-borderStrong shadow-drawer flex flex-col animate-fadeIn"
    >
      <div className="h-14 px-4 border-b border-borderSubtle flex items-center justify-between shrink-0">
        <div className="flex items-center gap-2">
          <div className="w-7 h-7 rounded-md bg-brass-soft border border-brass/30 text-brass flex items-center justify-center">
            <Bot className="w-4 h-4" />
          </div>
          <div>
            <p className="text-xs font-bold text-ink-primary">Ledge Co-Pilot</p>
            <p className="text-[10px] font-mono text-ink-muted">Proposal-Only · Human Sign-Off</p>
          </div>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="Close Ledge drawer"
          className="p-1 rounded-md text-ink-muted hover:text-ink-primary hover:bg-elevated"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      <div className="flex-1 p-4 overflow-y-auto space-y-3">
        <div className="rounded-md bg-elevated border border-borderSubtle p-3 text-xs text-ink-secondary leading-relaxed">
          Paste a customer message or Urdu/Roman Urdu order below to extract structured intent via{' '}
          <code className="font-mono text-pine">/api/aichat/message</code>.
        </div>
        {error && (
          <p role="alert" className="rounded-md border border-status-danger/30 bg-status-danger/10 px-3 py-2 text-xs text-status-danger">
            {error}
          </p>
        )}
        {history.map((entry) => (
          <div key={entry.id} className="rounded-md border border-borderSubtle bg-surface p-3 space-y-2 text-xs">
            <p className="text-ink-muted italic">“{entry.text}”</p>
            <div className="flex items-center justify-between border-t border-borderSubtle pt-2">
              <span className="font-mono font-semibold text-pine">{entry.intent.intentType}</span>
              <span className="font-mono text-ink-muted">
                {Math.round(entry.intent.confidenceScore * 100)}% confidence
              </span>
            </div>
            {entry.intent.customerIdentifier && (
              <p className="text-ink-secondary">Customer: <strong>{entry.intent.customerIdentifier}</strong></p>
            )}
            {entry.intent.items.length > 0 && (
              <ul className="space-y-1 text-[11px] text-ink-primary">
                {entry.intent.items.map((item, idx) => (
                  <li key={idx} className="flex justify-between">
                    <span>{item.productName} × {item.quantity} {item.unit ?? ''}</span>
                    {item.targetPrice != null && <span className="font-mono">{item.targetPrice}</span>}
                  </li>
                ))}
              </ul>
            )}
          </div>
        ))}
      </div>

      <form onSubmit={handleSubmit} className="p-3 border-t border-borderSubtle bg-canvas flex items-center gap-2 shrink-0">
        <Input
          value={prompt}
          onChange={(e) => setPrompt(e.target.value)}
          placeholder="Ask Ledge or paste WhatsApp order..."
          aria-label="Ledge AI prompt"
        />
        <Button type="submit" size="sm" variant="accent" isLoading={sending} disabled={!prompt.trim()}>
          <Send className="h-3.5 w-3.5" />
          Send
        </Button>
      </form>
    </aside>
  );
};
