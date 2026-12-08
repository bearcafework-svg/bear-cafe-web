import * as React from 'react';
import { useState, useMemo, useCallback } from 'react';
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from '@/components/ui/popover';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import {
  Tag,
  Check,
  ChevronDown,
  X,
  Search,
  Sparkles,
} from 'lucide-react';
import { CURATED_TRAITS, getTraitById, type DiscordTrait } from '@/lib/discord-traits';
import { cn } from '@/lib/utils';
import { useToast } from '@/hooks/use-toast';

export interface VibeTraitsDropdownProps {
  selectedTraits: string[];
  onTraitsChange: (traits: string[]) => void;
  maxSelected?: number;
  disabled?: boolean;
  className?: string;
  placeholder?: string;
}

const CATEGORY_CONFIG = {
  atmosphere: {
    label: 'บรรยากาศ & สไตล์',
    icon: '☕',
  },
  activity: {
    label: 'กิจกรรม & การพูดคุย',
    icon: '🎙️',
  },
  interest: {
    label: 'ความสนใจพิเศษ',
    icon: '🎨',
  },
} as const;

export function VibeTraitsDropdown({
  selectedTraits,
  onTraitsChange,
  maxSelected = 7,
  disabled = false,
  className,
  placeholder = 'เลือกแท็ก Vibe & กิจกรรม...',
}: VibeTraitsDropdownProps) {
  const { toast } = useToast();
  const [open, setOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [activeCategoryFilter, setActiveCategoryFilter] = useState<string>('all');

  const handleToggleTrait = useCallback(
    (traitId: string) => {
      if (disabled) return;
      if (selectedTraits.includes(traitId)) {
        onTraitsChange(selectedTraits.filter((t) => t !== traitId));
      } else {
        if (selectedTraits.length >= maxSelected) {
          toast({
            title: `เลือกได้สูงสุด ${maxSelected} แท็ก`,
            description: 'เอาแท็กที่ไม่ต้องการออกก่อน จึงจะเลือกแท็กใหม่ได้น้า',
            variant: 'destructive',
          });
          return;
        }
        onTraitsChange([...selectedTraits, traitId]);
      }
    },
    [disabled, maxSelected, onTraitsChange, selectedTraits, toast]
  );

  const handleRemoveTrait = useCallback(
    (traitId: string, e?: React.MouseEvent) => {
      e?.stopPropagation();
      if (disabled) return;
      onTraitsChange(selectedTraits.filter((t) => t !== traitId));
    },
    [disabled, onTraitsChange, selectedTraits]
  );

  const handleClearAll = useCallback(
    (e?: React.MouseEvent) => {
      e?.stopPropagation();
      if (disabled) return;
      onTraitsChange([]);
    },
    [disabled, onTraitsChange]
  );

  // Filtered traits based on search and category tab
  const filteredTraits = useMemo(() => {
    const q = searchQuery.toLowerCase().trim();
    return CURATED_TRAITS.filter((trait) => {
      if (activeCategoryFilter !== 'all' && trait.category !== activeCategoryFilter) {
        return false;
      }
      if (!q) return true;
      return (
        trait.label.toLowerCase().includes(q) ||
        trait.description.toLowerCase().includes(q) ||
        CATEGORY_CONFIG[trait.category]?.label.toLowerCase().includes(q)
      );
    });
  }, [searchQuery, activeCategoryFilter]);

  // Group traits by category
  const groupedTraits = useMemo(() => {
    const groups: {
      category: 'atmosphere' | 'activity' | 'interest';
      label: string;
      icon: string;
      items: DiscordTrait[];
    }[] = [
      {
        category: 'atmosphere',
        label: CATEGORY_CONFIG.atmosphere.label,
        icon: CATEGORY_CONFIG.atmosphere.icon,
        items: [],
      },
      {
        category: 'activity',
        label: CATEGORY_CONFIG.activity.label,
        icon: CATEGORY_CONFIG.activity.icon,
        items: [],
      },
      {
        category: 'interest',
        label: CATEGORY_CONFIG.interest.label,
        icon: CATEGORY_CONFIG.interest.icon,
        items: [],
      },
    ];

    filteredTraits.forEach((trait) => {
      const g = groups.find((grp) => grp.category === trait.category);
      if (g) {
        g.items.push(trait);
      }
    });

    return groups.filter((g) => g.items.length > 0);
  }, [filteredTraits]);

  // Resolve selected trait objects
  const selectedObjects = useMemo(() => {
    return selectedTraits
      .map((id) => getTraitById(id))
      .filter((t): t is DiscordTrait => Boolean(t));
  }, [selectedTraits]);

  return (
    <div className={cn('w-full space-y-2', className)}>
      <Popover open={open} onOpenChange={setOpen}>
        <PopoverTrigger asChild>
          <button
            type="button"
            disabled={disabled}
            className={cn(
              'w-full flex items-center justify-between gap-2 px-3.5 py-2.5 rounded-xl border transition-all text-left select-none',
              'bg-background/80 hover:bg-muted/40 border-border/80 shadow-xs',
              'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/30',
              disabled && 'opacity-60 cursor-not-allowed',
              open && 'border-primary/60 ring-2 ring-primary/10'
            )}
          >
            <div className="flex items-center gap-2 min-w-0">
              <span className="flex items-center justify-center w-6 h-6 rounded-lg bg-amber-500/10 text-amber-600 dark:text-amber-400 shrink-0">
                <Tag className="w-3.5 h-3.5" />
              </span>
              <div className="truncate">
                {selectedTraits.length === 0 ? (
                  <span className="text-xs sm:text-sm text-muted-foreground">
                    {placeholder}
                  </span>
                ) : (
                  <span className="text-xs sm:text-sm font-medium text-foreground">
                    เลือกแล้ว {selectedTraits.length} จาก {maxSelected} แท็ก
                  </span>
                )}
              </div>
            </div>

            <div className="flex items-center gap-1.5 shrink-0">
              <Badge
                variant="outline"
                className={cn(
                  'text-[11px] font-mono px-2 py-0.5 rounded-full border',
                  selectedTraits.length >= maxSelected
                    ? 'border-amber-500/40 text-amber-600 dark:text-amber-400 bg-amber-500/10 font-bold'
                    : 'border-border/60 text-muted-foreground'
                )}
              >
                {selectedTraits.length}/{maxSelected}
              </Badge>
              <ChevronDown
                className={cn(
                  'w-4 h-4 text-muted-foreground transition-transform duration-200',
                  open && 'rotate-180'
                )}
              />
            </div>
          </button>
        </PopoverTrigger>

        <PopoverContent
          align="start"
          sideOffset={6}
          onTouchMove={(e) => e.stopPropagation()}
          onWheel={(e) => e.stopPropagation()}
          className={cn(
            'w-[calc(100vw-2.5rem)] sm:w-[440px] max-w-[480px] p-0 rounded-2xl shadow-2xl',
            'border border-border/80 bg-popover/98 backdrop-blur-md overflow-hidden z-[60]'
          )}
        >
          {/* Header: Search + Category filter chips */}
          <div className="p-3 border-b border-border/60 space-y-2.5 bg-muted/20">
            <div className="relative">
              <Search className="w-4 h-4 text-muted-foreground absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <Input
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="ค้นหาแท็ก เช่น แชท, เกม, รอบดึก, วาดรูป..."
                className="pl-9 pr-8 h-9 text-xs rounded-xl bg-background/80 border-border/60 focus-visible:ring-1 focus-visible:ring-primary/40"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery('')}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground p-0.5"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>

            {/* Category tabs */}
            <div className="flex items-center gap-1 overflow-x-auto no-scrollbar pt-0.5">
              <button
                type="button"
                onClick={() => setActiveCategoryFilter('all')}
                className={cn(
                  'px-2.5 py-1 rounded-lg text-[11px] font-medium transition-all shrink-0',
                  activeCategoryFilter === 'all'
                    ? 'bg-primary text-primary-foreground font-semibold shadow-xs'
                    : 'bg-background/60 text-muted-foreground hover:bg-muted hover:text-foreground border border-border/40'
                )}
              >
                ทั้งหมด
              </button>
              {(Object.keys(CATEGORY_CONFIG) as (keyof typeof CATEGORY_CONFIG)[]).map((key) => {
                const conf = CATEGORY_CONFIG[key];
                const isCatActive = activeCategoryFilter === key;
                return (
                  <button
                    key={key}
                    type="button"
                    onClick={() => setActiveCategoryFilter(key)}
                    className={cn(
                      'inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-medium transition-all shrink-0',
                      isCatActive
                        ? 'bg-primary text-primary-foreground font-semibold shadow-xs'
                        : 'bg-background/60 text-muted-foreground hover:bg-muted hover:text-foreground border border-border/40'
                    )}
                  >
                    <span>{conf.icon}</span>
                    <span>{conf.label}</span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Quick status bar */}
          <div className="px-3 py-1.5 bg-muted/40 border-b border-border/40 flex items-center justify-between text-[11px]">
            <span className="text-muted-foreground">
              เลือกแล้ว{' '}
              <strong className="text-foreground font-semibold">
                {selectedTraits.length}/{maxSelected}
              </strong>{' '}
              แท็ก
            </span>
            {selectedTraits.length > 0 && (
              <button
                type="button"
                onClick={handleClearAll}
                className="text-muted-foreground hover:text-destructive text-[11px] font-medium underline-offset-2 hover:underline"
              >
                ล้างทั้งหมด
              </button>
            )}
          </div>

          {/* Trait items list */}
          <div
            className="max-h-[300px] overflow-y-auto p-2 space-y-3 touch-pan-y overscroll-contain"
            onTouchMove={(e) => e.stopPropagation()}
            onWheel={(e) => e.stopPropagation()}
          >
            {groupedTraits.length === 0 ? (
              <div className="py-8 text-center text-xs text-muted-foreground space-y-1">
                <p>ไม่พบแท็กที่ตรงกับคำค้นหา &ldquo;{searchQuery}&rdquo;</p>
                <button
                  type="button"
                  onClick={() => {
                    setSearchQuery('');
                    setActiveCategoryFilter('all');
                  }}
                  className="text-primary hover:underline text-[11px] pt-1"
                >
                  ล้างตัวกรองการค้นหา
                </button>
              </div>
            ) : (
              groupedTraits.map((group) => (
                <div key={group.category} className="space-y-1">
                  <div className="px-2 py-1 text-[11px] font-semibold text-muted-foreground flex items-center gap-1.5 uppercase tracking-wider">
                    <span>{group.icon}</span>
                    <span>{group.label}</span>
                    <span className="text-[10px] text-muted-foreground/60">({group.items.length})</span>
                  </div>

                  <div className="grid grid-cols-1 gap-1">
                    {group.items.map((trait) => {
                      const isSelected = selectedTraits.includes(trait.id);
                      const isAtMax = selectedTraits.length >= maxSelected && !isSelected;

                      return (
                        <button
                          key={trait.id}
                          type="button"
                          onClick={() => handleToggleTrait(trait.id)}
                          className={cn(
                            'w-full flex items-center justify-between gap-2.5 p-2 rounded-xl text-left transition-all border text-xs',
                            isSelected
                              ? 'bg-primary/10 border-primary/30 text-foreground font-medium shadow-2xs'
                              : isAtMax
                              ? 'opacity-40 bg-transparent border-transparent hover:bg-muted/30 cursor-not-allowed'
                              : 'bg-card/40 hover:bg-muted/60 border-transparent text-foreground'
                          )}
                        >
                          <div className="flex items-center gap-2.5 min-w-0">
                            <span className="w-7 h-7 rounded-lg bg-background/90 border border-border/50 flex items-center justify-center text-sm shrink-0 shadow-2xs">
                              {trait.icon}
                            </span>
                            <div className="min-w-0">
                              <div className="font-medium text-xs leading-tight truncate">
                                {trait.label}
                              </div>
                              <div className="text-[10px] text-muted-foreground leading-tight truncate mt-0.5">
                                {trait.description}
                              </div>
                            </div>
                          </div>

                          <div className="shrink-0 flex items-center pr-1">
                            <div
                              className={cn(
                                'w-4 h-4 rounded-md border flex items-center justify-center transition-colors',
                                isSelected
                                  ? 'bg-primary border-primary text-primary-foreground'
                                  : 'border-border/80 bg-background/60'
                              )}
                            >
                              {isSelected && <Check className="w-3 h-3 stroke-[2.5]" />}
                            </div>
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </div>
              ))
            )}
          </div>

          {/* Footer */}
          <div className="p-2.5 bg-muted/30 border-t border-border/60 flex items-center justify-between">
            <span className="text-[11px] text-muted-foreground flex items-center gap-1">
              <Sparkles className="w-3.5 h-3.5 text-primary" />
              <span>เลือกสูงสุดได้ 7 แท็ก</span>
            </span>
            <Button
              type="button"
              size="sm"
              onClick={() => setOpen(false)}
              className="h-8 px-4 text-xs rounded-xl font-medium"
            >
              เสร็จสิ้น
            </Button>
          </div>
        </PopoverContent>
      </Popover>

      {/* Selected tags pills display */}
      {selectedObjects.length > 0 ? (
        <div className="flex flex-wrap items-center gap-1.5 pt-1">
          {selectedObjects.map((trait) => (
            <span
              key={trait.id}
              className={cn(
                'inline-flex items-center gap-1.5 pl-2.5 pr-1.5 py-1 rounded-full text-xs font-medium border transition-all select-none',
                'bg-primary/10 text-primary border-primary/25 shadow-2xs'
              )}
            >
              <span className="text-xs">{trait.icon}</span>
              <span className="text-xs leading-none">{trait.label}</span>
              <button
                type="button"
                disabled={disabled}
                onClick={(e) => handleRemoveTrait(trait.id, e)}
                className="w-4 h-4 rounded-full flex items-center justify-center hover:bg-primary/20 text-primary/70 hover:text-primary transition-colors cursor-pointer"
                title={`ลบแท็ก ${trait.label}`}
              >
                <X className="w-3 h-3" />
              </button>
            </span>
          ))}

          {selectedObjects.length >= 2 && !disabled && (
            <button
              type="button"
              onClick={handleClearAll}
              className="text-[11px] text-muted-foreground hover:text-destructive px-1.5 py-0.5 transition-colors"
            >
              ล้าง
            </button>
          )}
        </div>
      ) : (
        <p className="text-[11px] text-muted-foreground/70 italic px-1">
          ยังไม่ได้เลือกแท็ก — คลิกปุ่มด้านบนเพื่อเลือกแท็กที่ตรงกับสไตล์เซิร์ฟเวอร์
        </p>
      )}
    </div>
  );
}
