'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { HelpCircle, ChevronDown, ChevronUp, ArrowRight } from 'lucide-react';

interface PageGuideProps {
  title: string;
  summary: string;
  tips: string[];
  links?: Array<{ label: string; href: string }>;
}

export function PageGuide({ title, summary, tips, links = [] }: PageGuideProps) {
  const [expanded, setExpanded] = useState(false);

  return (
    <div className="rounded-xl border border-primary/20 bg-primary/5 px-4 py-3 text-xs print:hidden">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <HelpCircle className="w-4 h-4 text-primary shrink-0" />
          <p className="font-semibold text-foreground">{title}:</p>
          <p className="text-text-secondary truncate sm:whitespace-normal">{summary}</p>
        </div>
        <button
          type="button"
          onClick={() => setExpanded((v) => !v)}
          className="inline-flex items-center gap-1 text-primary font-semibold hover:underline shrink-0"
        >
          <span>{expanded ? 'Ocultar ajuda' : 'Ver orientações'}</span>
          {expanded ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
        </button>
      </div>

      {expanded && (
        <div className="mt-3 pt-3 border-t border-primary/15 space-y-2.5">
          <ul className="space-y-1 text-text-secondary list-disc pl-4">
            {tips.map((tip, i) => (
              <li key={i}>{tip}</li>
            ))}
          </ul>
          {links.length > 0 && (
            <div className="flex flex-wrap items-center gap-2 pt-1">
              <span className="text-[11px] font-semibold text-foreground">Telas integradas:</span>
              {links.map((l) => (
                <Link
                  key={l.href}
                  href={l.href}
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-surface border border-border text-primary font-medium hover:border-primary/40"
                >
                  <span>{l.label}</span>
                  <ArrowRight className="w-3 h-3" />
                </Link>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}

export function FieldHelp({ text }: { text: string }) {
  return <p className="text-[11px] text-text-muted mt-1 leading-snug">{text}</p>;
}
