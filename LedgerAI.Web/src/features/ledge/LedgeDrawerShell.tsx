import React from 'react';
import { Bot, X } from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';

export interface LedgeDrawerShellProps {
  isOpen: boolean;
  onClose: () => void;
}

export const LedgeDrawerShell: React.FC<LedgeDrawerShellProps> = ({ isOpen, onClose }) => {
  if (!isOpen) return null;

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
          Ledge drawer shell is ready. In the wiring phase, this panel connects to{' '}
          <code className="font-mono text-pine">/api/aichat/message</code> for Urdu/Roman Urdu intent extraction and
          approval proposals.
        </div>
      </div>

      <div className="p-3 border-t border-borderSubtle bg-canvas flex items-center gap-2 shrink-0">
        <Input placeholder="Ask Ledge or paste WhatsApp order..." disabled />
        <Button size="sm" variant="accent" disabled>
          Send
        </Button>
      </div>
    </aside>
  );
};
