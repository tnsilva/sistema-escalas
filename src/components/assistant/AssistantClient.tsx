'use client';

import React, { useState } from 'react';
import { Bot, Send, Sparkles, ShieldCheck } from 'lucide-react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/FormControls';

interface Message {
  id: string;
  role: 'user' | 'assistant';
  text: string;
}

const SUGGESTED_QUESTIONS = [
  'Quem está fazendo mais fechamentos na última escala?',
  'Quais conflitos ou alertas existem hoje?',
  'Quais são as regras obrigatórias ativas?',
  'Qual o resumo atual da unidade e equipe?',
];

export function AssistantClient({
  aiQuotaMonthly,
  initialUsed,
}: {
  aiQuotaMonthly: number;
  initialUsed: number;
}) {
  const [messages, setMessages] = useState<Message[]>([
    {
      id: 'welcome',
      role: 'assistant',
      text: 'Olá! Sou o Assistente de Planejamento do Mogesca. Consulto os dados reais da sua unidade para explicar escalas, conflitos, regras e distribuição da equipe — sem alterar nenhuma regra sem sua autorização.',
    },
  ]);
  const [input, setInput] = useState('');
  const [loading, setLoading] = useState(false);
  const [used, setUsed] = useState(initialUsed);

  const ask = async (question: string) => {
    const trimmed = question.trim();
    if (!trimmed || loading) return;

    const userMsg: Message = { id: `u-${Date.now()}`, role: 'user', text: trimmed };
    setMessages((prev) => [...prev, userMsg]);
    setInput('');
    setLoading(true);

    try {
      const res = await fetch('/api/assistant', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ question: trimmed }),
      });
      const data = await res.json();
      if (res.ok) {
        setUsed((u) => u + 1);
      }
      setMessages((prev) => [
        ...prev,
        {
          id: `a-${Date.now()}`,
          role: 'assistant',
          text: data.answer || data.error || 'Não foi possível consultar os dados agora.',
        },
      ]);
    } catch {
      setMessages((prev) => [
        ...prev,
        {
          id: `e-${Date.now()}`,
          role: 'assistant',
          text: 'Erro de comunicação ao consultar o assistente.',
        },
      ]);
    } finally {
      setLoading(false);
    }
  };

  return (
    <Card>
      <CardHeader>
        <div className="flex items-center gap-2">
          <Bot className="w-4 h-4 text-primary" />
          <div>
            <CardTitle>Mogesca Intelligence</CardTitle>
            <CardDescription>
              Modo somente leitura — nenhuma alteração é feita sem sua aprovação
            </CardDescription>
          </div>
        </div>
        <div className="flex items-center gap-3 text-[11px]">
          {aiQuotaMonthly > 0 && (
            <span className="px-2 py-0.5 rounded bg-surface-secondary border border-border text-text-secondary tabular-nums">
              Franquia: {used}/{aiQuotaMonthly} este mês
            </span>
          )}
          <span className="inline-flex items-center gap-1 font-medium text-success">
            <ShieldCheck className="w-3.5 h-3.5" /> Dados reais
          </span>
        </div>
      </CardHeader>
      <CardContent className="space-y-4">
        <div className="flex flex-wrap gap-2">
          {SUGGESTED_QUESTIONS.map((q) => (
            <button
              key={q}
              type="button"
              onClick={() => ask(q)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-border bg-surface-secondary/50 hover:bg-surface-secondary text-xs font-medium text-foreground transition-colors"
            >
              <Sparkles className="w-3 h-3 text-primary" />
              <span>{q}</span>
            </button>
          ))}
        </div>

        <div className="space-y-3 max-h-[420px] overflow-y-auto p-3 rounded-xl bg-surface-secondary/30 border border-border">
          {messages.map((m) => (
            <div
              key={m.id}
              className={`flex ${m.role === 'user' ? 'justify-end' : 'justify-start'}`}
            >
              <div
                className={`max-w-[85%] rounded-2xl px-4 py-2.5 text-sm whitespace-pre-line ${
                  m.role === 'user'
                    ? 'bg-primary text-primary-foreground'
                    : 'bg-surface border border-border text-foreground shadow-soft'
                }`}
              >
                {m.text}
              </div>
            </div>
          ))}
          {loading && (
            <div className="text-xs text-text-muted italic">Consultando dados da unidade...</div>
          )}
        </div>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            ask(input);
          }}
          className="flex items-center gap-2"
        >
          <Input
            value={input}
            onChange={(e) => setInput(e.target.value)}
            placeholder="Pergunte sobre fechamentos, conflitos, cobertura ou regras..."
            aria-label="Pergunta para o assistente"
          />
          <Button type="submit" variant="primary" disabled={loading || !input.trim()}>
            <Send className="w-4 h-4" />
            <span>Enviar</span>
          </Button>
        </form>
      </CardContent>
    </Card>
  );
}
