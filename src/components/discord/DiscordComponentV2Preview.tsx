import React from 'react';
import { Check, ExternalLink, Play, Volume2 } from 'lucide-react';
import { cn } from '@/lib/utils';
import kumaAvatar from '@/assets/kuma-avatar.jpg';
import type {
  DiscordV2Button,
  DiscordV2Component,
  DiscordV2Emoji,
  DiscordV2Payload,
  MinigameSample,
} from '@/data/kumaMinigameComponents';

interface DiscordComponentV2PreviewProps {
  payload: DiscordV2Payload;
  sample?: MinigameSample;
  audioAttachment?: {
    filename: string;
    duration: string;
  };
  botName?: string;
  timestamp?: string;
  selectedButtonLabel?: string | null;
  onButtonClick?: (btn: DiscordV2Button, resolvedLabel: string) => void;
  className?: string;
}

const FALLBACK_EMOJI_MAP: Record<string, string> = {
  bearface: '🐻',
  strawberryv2: '🍓',
  '19097stary': '✨',
  '68492gift': '🎁',
  game_squirrel: '🐿️',
  game_applebasket: '🧺',
  game_leaf: '🍁',
  game_pie: '🥧',
  game_latte: '☕',
  game_pine: '🌲',
  game_pumpkin: '🎃',
  game_snail: '🐌',
  game_mushroom: '🍄',
  game_chestnut: '🌰',
};

function interpolate(text: string, vars?: Record<string, string>): string {
  if (!vars) return text;
  return text.replace(/\{([a-zA-Z0-9_]+)\}/g, (match, key) =>
    key in vars ? vars[key] : match
  );
}

function getDiscordEmojiUrl(id: string, animated?: boolean): string {
  return `https://cdn.discordapp.com/emojis/${id}.${animated ? 'gif' : 'webp'}?size=44`;
}

function DiscordEmojiImg({
  id,
  name,
  animated,
  sizeClass = 'w-4 h-4',
}: {
  id: string;
  name?: string;
  animated?: boolean;
  sizeClass?: string;
}) {
  const [failed, setFailed] = React.useState(false);

  if (failed) {
    return (
      <span className="inline-block leading-none align-middle">
        {(name && FALLBACK_EMOJI_MAP[name]) || '✨'}
      </span>
    );
  }

  return (
    <img
      src={getDiscordEmojiUrl(id, animated)}
      alt={name ? `:${name}:` : 'emoji'}
      draggable={false}
      onContextMenu={(e) => e.preventDefault()}
      onError={() => setFailed(true)}
      className={cn('inline-block object-contain align-text-bottom protect-img', sizeClass)}
      loading="lazy"
    />
  );
}

/**
 * Parses inline Discord markdown: custom emojis, `code`, __underline__, ***bold italic***, **bold**, *italic*
 */
function renderInlineMarkdown(
  text: string,
  emojiSizeClass = 'w-4 h-4'
): React.ReactNode[] {
  const tokenRegex =
    /(<a?:[a-zA-Z0-9_]+:\d+>|`[^`]+`|__[^_]+__|\*\*\*[^*]+\*\*\*|\*\*[^*]+\*\*|\*[^*]+\*)/g;
  const parts = text.split(tokenRegex);

  return parts.map((part, idx) => {
    if (!part) return null;

    // Custom Discord emoji: <a:name:id> or <:name:id>
    const emojiMatch = part.match(/^<(a?):([a-zA-Z0-9_]+):(\d+)>$/);
    if (emojiMatch) {
      return (
        <DiscordEmojiImg
          key={idx}
          animated={emojiMatch[1] === 'a'}
          name={emojiMatch[2]}
          id={emojiMatch[3]}
          sizeClass={emojiSizeClass}
        />
      );
    }

    // Inline code: `...`
    if (part.startsWith('`') && part.endsWith('`') && part.length >= 2) {
      return (
        <code
          key={idx}
          className="px-1.5 py-0.5 rounded bg-[#e3e5e8] dark:bg-[#1e1f22] text-[#060607] dark:text-[#f2f3f5] font-mono text-[0.9em]"
        >
          {part.slice(1, -1)}
        </code>
      );
    }

    // Underline: __...__
    if (part.startsWith('__') && part.endsWith('__') && part.length >= 4) {
      return (
        <span key={idx} className="underline underline-offset-2 decoration-current/60">
          {renderInlineMarkdown(part.slice(2, -2), emojiSizeClass)}
        </span>
      );
    }

    // Bold + Italic: ***...***
    if (part.startsWith('***') && part.endsWith('***') && part.length >= 6) {
      return (
        <strong key={idx} className="font-bold italic">
          {renderInlineMarkdown(part.slice(3, -3), emojiSizeClass)}
        </strong>
      );
    }

    // Bold: **...**
    if (part.startsWith('**') && part.endsWith('**') && part.length >= 4) {
      return (
        <strong key={idx} className="font-bold">
          {renderInlineMarkdown(part.slice(2, -2), emojiSizeClass)}
        </strong>
      );
    }

    // Italic: *...*
    if (part.startsWith('*') && part.endsWith('*') && part.length >= 2) {
      return (
        <em key={idx} className="italic">
          {renderInlineMarkdown(part.slice(1, -1), emojiSizeClass)}
        </em>
      );
    }

    return <React.Fragment key={idx}>{part}</React.Fragment>;
  });
}

function renderTextDisplay(content: string) {
  const lines = content.split('\n');
  return (
    <div className="space-y-1 text-[#313338] dark:text-[#dbdee1] break-words">
      {lines.map((line, idx) => {
        if (line.startsWith('### ')) {
          return (
            <div
              key={idx}
              className="text-[13px] sm:text-sm font-bold leading-snug text-[#060607] dark:text-[#f2f3f5]"
            >
              {renderInlineMarkdown(line.slice(4), 'w-4 h-4')}
            </div>
          );
        }
        if (line.startsWith('## ')) {
          return (
            <div
              key={idx}
              className="text-sm sm:text-base font-bold leading-snug text-[#060607] dark:text-[#f2f3f5]"
            >
              {renderInlineMarkdown(line.slice(3), 'w-5 h-5')}
            </div>
          );
        }
        if (line.startsWith('# ')) {
          return (
            <div
              key={idx}
              className="text-base sm:text-lg font-extrabold leading-snug text-[#060607] dark:text-[#f2f3f5]"
            >
              {renderInlineMarkdown(line.slice(2), 'w-6 h-6 sm:w-7 sm:h-7')}
            </div>
          );
        }
        if (line.startsWith('-# ')) {
          return (
            <div
              key={idx}
              className="text-[11px] text-[#5c5e66] dark:text-[#949ba4] leading-snug"
            >
              {renderInlineMarkdown(line.slice(3), 'w-3.5 h-3.5')}
            </div>
          );
        }
        if (line.startsWith('  - ')) {
          return (
            <div
              key={idx}
              className="pl-4 text-xs text-[#313338] dark:text-[#dbdee1] flex items-start gap-1.5 leading-relaxed"
            >
              <span className="opacity-70 select-none">◦</span>
              <span>{renderInlineMarkdown(line.slice(4), 'w-4 h-4')}</span>
            </div>
          );
        }
        if (line.startsWith('- ')) {
          return (
            <div
              key={idx}
              className="pl-1 text-xs text-[#313338] dark:text-[#dbdee1] flex items-start gap-1.5 leading-relaxed"
            >
              <span className="opacity-70 select-none">•</span>
              <span>{renderInlineMarkdown(line.slice(2), 'w-4 h-4')}</span>
            </div>
          );
        }
        return (
          <div key={idx} className="text-xs sm:text-[13px] leading-relaxed">
            {renderInlineMarkdown(line, 'w-4 h-4')}
          </div>
        );
      })}
    </div>
  );
}

function renderButtonEmoji(emoji?: DiscordV2Emoji) {
  if (!emoji) return null;
  if (emoji.id) {
    return (
      <DiscordEmojiImg
        id={emoji.id}
        name={emoji.name}
        animated={emoji.animated}
        sizeClass="w-4 h-4 shrink-0"
      />
    );
  }
  if (emoji.name) {
    return <span className="leading-none shrink-0">{emoji.name}</span>;
  }
  return null;
}

function getButtonStyleClass(style: DiscordV2Button['style'], isSelected?: boolean) {
  const ring = isSelected ? 'ring-2 ring-offset-1 ring-amber-400 dark:ring-offset-[#2b2d31]' : '';
  switch (style) {
    case 1: // Primary (Blurple)
      return cn('bg-[#5865F2] hover:bg-[#4752C4] text-white', ring);
    case 3: // Success (Green)
      return cn('bg-[#248046] hover:bg-[#1a6334] text-white', ring);
    case 4: // Danger (Red)
      return cn('bg-[#da373c] hover:bg-[#a12828] text-white', ring);
    case 2: // Secondary
    case 5: // Link
    default:
      return cn(
        'bg-[#e3e5e8] hover:bg-[#d4d7dc] text-[#060607] dark:bg-[#4e5058] dark:hover:bg-[#6d6f78] dark:text-white',
        ring
      );
  }
}

export function DiscordComponentV2Preview({
  payload,
  sample,
  audioAttachment,
  botName = 'คุมะ',
  timestamp = 'วันนี้ เวลา 20:30',
  selectedButtonLabel,
  onButtonClick,
  className,
}: DiscordComponentV2PreviewProps) {
  const renderButton = (btn: DiscordV2Button, key: React.Key) => {
    const label = btn.label ? interpolate(btn.label, sample?.vars) : '';
    const isSelected = Boolean(selectedButtonLabel && selectedButtonLabel === label);
    const baseClass = cn(
      'inline-flex items-center justify-center gap-1.5 min-h-[32px] px-3 py-1 rounded-[4px] text-xs font-medium transition-colors select-none',
      getButtonStyleClass(btn.style, isSelected),
      btn.disabled ? 'opacity-55 cursor-not-allowed' : 'cursor-pointer'
    );

    if (btn.style === 5 && btn.url) {
      return (
        <a
          key={key}
          href={btn.url}
          target="_blank"
          rel="noopener noreferrer"
          className={baseClass}
        >
          {renderButtonEmoji(btn.emoji)}
          <span>{label}</span>
          <ExternalLink className="w-3 h-3 opacity-80 shrink-0" />
        </a>
      );
    }

    return (
      <button
        key={key}
        type="button"
        disabled={btn.disabled}
        onClick={() => !btn.disabled && onButtonClick?.(btn, label)}
        className={baseClass}
      >
        {renderButtonEmoji(btn.emoji)}
        <span>{label}</span>
      </button>
    );
  };

  const renderNode = (node: DiscordV2Component, key: React.Key): React.ReactNode => {
    switch (node.type) {
      case 17: {
        // Container
        const accentHex =
          typeof node.accent_color === 'number'
            ? `#${node.accent_color.toString(16).padStart(6, '0')}`
            : undefined;
        return (
          <div
            key={key}
            className="rounded-xl border border-[#e3e5e8] dark:border-[#3f4147] bg-[#f2f3f5] dark:bg-[#2b2d31] p-3 sm:p-3.5 space-y-2.5 shadow-xs"
            style={accentHex ? { borderLeftWidth: 4, borderLeftColor: accentHex } : undefined}
          >
            {node.components.map((child, idx) => renderNode(child, idx))}
          </div>
        );
      }

      case 9: // Section
        return (
          <div key={key} className="flex items-start justify-between gap-3">
            <div className="min-w-0 flex-1 space-y-1">
              {node.components.map((child, idx) => renderNode(child, idx))}
            </div>
            {node.accessory && (
              <div className="shrink-0">
                {node.accessory.type === 2 ? (
                  renderButton(node.accessory, 'acc-btn')
                ) : (
                  <img
                    src={node.accessory.media.url}
                    alt={node.accessory.description || 'thumbnail'}
                    draggable={false}
                    onContextMenu={(e) => e.preventDefault()}
                    className="w-16 h-16 rounded-lg object-cover protect-img"
                  />
                )}
              </div>
            )}
          </div>
        );

      case 10: // TextDisplay
        return <div key={key}>{renderTextDisplay(interpolate(node.content, sample?.vars))}</div>;

      case 12: // MediaGallery
        return (
          <div key={key} className="flex flex-wrap gap-2">
            {node.items.map((item, idx) => {
              if (item.media.url.startsWith('canvas://') && sample?.canvasCard) {
                return (
                  <div
                    key={idx}
                    className="w-full max-w-[340px] rounded-lg border border-[#d4d7dc] dark:border-[#4e5058] bg-gradient-to-br from-[#ffffff] to-[#ebeef2] dark:from-[#1e1f22] dark:to-[#232428] px-4 py-3.5 text-center select-none shadow-inner"
                  >
                    <div className="text-[11px] font-medium text-[#5c5e66] dark:text-[#949ba4]">
                      {sample.canvasCard.label}
                    </div>
                    <div className="mt-1 text-lg sm:text-xl font-extrabold tracking-wide text-[#060607] dark:text-[#f2f3f5]">
                      {sample.canvasCard.text}
                    </div>
                    {sample.canvasCard.hint && (
                      <div className="mt-1 text-[10px] text-[#5c5e66] dark:text-[#949ba4]">
                        {sample.canvasCard.hint}
                      </div>
                    )}
                  </div>
                );
              }

              const resolvedUrl = sample?.mediaUrl || item.media.url;
              return (
                <div
                  key={idx}
                  className="relative inline-block rounded-lg overflow-hidden protect-img-wrap"
                  onContextMenu={(e) => e.preventDefault()}
                  onDragStart={(e) => e.preventDefault()}
                >
                  <img
                    src={resolvedUrl}
                    alt={item.description || 'minigame media'}
                    draggable={false}
                    className="max-h-[120px] w-auto rounded-lg border border-[#d4d7dc] dark:border-[#3f4147] shadow-xs object-contain protect-img"
                    loading="lazy"
                  />
                  <span aria-hidden="true" className="absolute inset-0" />
                </div>
              );
            })}
          </div>
        );

      case 14: // Separator
        return (
          <div
            key={key}
            className={cn(
              node.spacing === 2 ? 'my-2' : 'my-1',
              node.divider !== false && 'border-t border-[#d4d7dc] dark:border-[#3f4147]'
            )}
          />
        );

      case 1: // ActionRow
        return (
          <div key={key} className="flex flex-wrap items-center gap-2">
            {node.components.map((btn, idx) => renderButton(btn, idx))}
          </div>
        );

      case 2: // Standalone Button
        return renderButton(node, key);

      default:
        return null;
    }
  };

  return (
    <div
      className={cn(
        'w-full rounded-xl bg-[#ffffff] dark:bg-[#313338] text-[#313338] dark:text-[#dbdee1] p-3 sm:p-4 transition-colors',
        className
      )}
    >
      <div className="flex items-start gap-2.5 sm:gap-3">
        {/* Bot Avatar (Protected against right-click save / drag / iOS long-press) */}
        <div
          className="relative w-9 h-9 rounded-full bg-amber-100 dark:bg-amber-900/40 border border-[#e3e5e8] dark:border-[#3f4147] flex items-center justify-center shrink-0 overflow-hidden protect-img-wrap"
          onContextMenu={(e) => e.preventDefault()}
          onDragStart={(e) => e.preventDefault()}
        >
          <img
            src={kumaAvatar}
            alt={botName}
            draggable={false}
            className="w-full h-full object-cover protect-img"
          />
          <span aria-hidden="true" className="absolute inset-0" />
        </div>

        {/* Message Body */}
        <div className="min-w-0 flex-1 space-y-2">
          {/* Author + APP Badge + Timestamp */}
          <div className="flex items-center gap-1.5 flex-wrap leading-none">
            <span className="text-[13px] sm:text-sm font-semibold text-[#060607] dark:text-[#f2f3f5]">
              {botName}
            </span>
            <span className="inline-flex items-center gap-0.5 px-1.5 py-[2px] rounded-[4px] bg-[#5865F2] text-white text-[10px] font-semibold tracking-wide">
              <Check className="w-2.5 h-2.5 stroke-[3]" />
              APP
            </span>
            <span className="text-[11px] text-[#5c5e66] dark:text-[#949ba4]">{timestamp}</span>
          </div>

          {/* Optional Discord Audio Attachment Mock (for Voice Listening Games) */}
          {audioAttachment && (
            <div className="max-w-[300px] rounded-xl border border-[#e3e5e8] dark:border-[#3f4147] bg-[#f2f3f5] dark:bg-[#2b2d31] px-3 py-2 flex items-center gap-2.5">
              <span className="w-7 h-7 rounded-full bg-[#5865F2] text-white flex items-center justify-center shrink-0">
                <Play className="w-3.5 h-3.5 fill-current ml-0.5" />
              </span>
              <div className="flex-1 min-w-0">
                <div className="flex items-center gap-1 text-[11px] font-medium text-[#060607] dark:text-[#f2f3f5] truncate">
                  <Volume2 className="w-3.5 h-3.5 text-[#5865F2] shrink-0" />
                  <span className="truncate">{audioAttachment.filename}</span>
                </div>
                <div className="mt-1 h-1.5 w-full rounded-full bg-[#d4d7dc] dark:bg-[#4e5058] overflow-hidden">
                  <div className="h-full w-1/3 rounded-full bg-[#5865F2]" />
                </div>
              </div>
              <span className="text-[10px] font-mono text-[#5c5e66] dark:text-[#949ba4] shrink-0">
                {audioAttachment.duration}
              </span>
            </div>
          )}

          {/* Component V2 Tree */}
          <div className="space-y-2">
            {payload.components.map((comp, idx) => renderNode(comp, idx))}
          </div>
        </div>
      </div>
    </div>
  );
}
