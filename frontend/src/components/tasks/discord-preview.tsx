'use client';

import { Bot } from 'lucide-react';
import { discordColorToHex } from '@/lib/formatters';
import type { DiscordWebhookPayload } from '@/types';

interface DiscordPreviewProps {
  payload: DiscordWebhookPayload | null;
  parseError?: string | null;
}

export function DiscordPreview({ payload, parseError }: DiscordPreviewProps) {
  if (parseError || !payload) {
    return (
      <div className="rounded-2xl border border-slate-700 bg-[#313338] p-5 text-sm text-[#949ba4]">
        <p className="font-medium text-amber-300">Discord Preview Unavailable</p>
        <p className="mt-1 text-xs">{parseError || 'Enter a valid Discord webhook JSON payload.'}</p>
      </div>
    );
  }

  const botName =
    typeof payload.username === 'string' && payload.username.trim().length > 0
      ? payload.username
      : 'Webhook Bot';
  const embeds = Array.isArray(payload.embeds) ? payload.embeds : [];

  return (
    <div className="rounded-2xl border border-slate-800 bg-[#313338] p-4 text-[#dbdee1] shadow-inner">
      <div className="mb-3 flex items-center justify-between border-b border-white/10 pb-2 text-[11px] font-medium text-[#949ba4]">
        <span># scheduled-alerts</span>
        <span>Discord Message Preview</span>
      </div>

      <div className="flex items-start gap-3">
        <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[#5865F2] text-white">
          <Bot className="h-5 w-5" />
        </div>

        <div className="min-w-0 flex-1 space-y-2">
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="text-sm font-semibold text-white">{botName}</span>
            <span className="rounded bg-[#5865F2] px-1.5 py-0.5 text-[10px] font-bold tracking-wide text-white uppercase">
              APP
            </span>
            <span className="text-[11px] text-[#949ba4]">Today at 09:00</span>
          </div>

          {typeof payload.content === 'string' && payload.content.trim().length > 0 && (
            <p className="break-words whitespace-pre-wrap text-sm leading-relaxed text-[#dbdee1]">
              {payload.content}
            </p>
          )}

          {embeds.length > 0 && (
            <div className="space-y-2">
              {embeds.slice(0, 10).map((embed, idx) => (
                <div
                  key={idx}
                  style={{ borderLeftColor: discordColorToHex(embed.color) }}
                  className="max-w-lg rounded-md border-l-4 bg-[#2b2d31] p-3.5 shadow-xs"
                >
                  {embed.author?.name && (
                    <p className="mb-1 text-xs font-semibold text-white">{embed.author.name}</p>
                  )}
                  {embed.title && (
                    <p className="text-sm font-bold text-white">{embed.title}</p>
                  )}
                  {embed.description && (
                    <p className="mt-1 break-words whitespace-pre-wrap text-xs leading-relaxed text-[#dbdee1]">
                      {embed.description}
                    </p>
                  )}
                  {Array.isArray(embed.fields) && embed.fields.length > 0 && (
                    <div className="mt-2.5 grid grid-cols-1 gap-2 sm:grid-cols-2">
                      {embed.fields.map((field, fi) => (
                        <div key={fi} className={field.inline ? '' : 'sm:col-span-2'}>
                          <p className="text-xs font-semibold text-white">{field.name}</p>
                          <p className="mt-0.5 break-words text-xs text-[#dbdee1]">{field.value}</p>
                        </div>
                      ))}
                    </div>
                  )}
                  {embed.footer?.text && (
                    <p className="mt-2.5 text-[11px] text-[#949ba4]">{embed.footer.text}</p>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
