import { useState, useEffect, useMemo, useCallback } from 'react';
import { Loader2, Check, Info } from 'lucide-react';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import { useToast } from '@/hooks/use-toast';
import { supabase } from '@/integrations/supabase/client';
import { cn } from '@/lib/utils';
import {
  VIBE_GOALS,
  VIBE_ATMOSPHERES,
  CURATED_TRAITS,
  type ServerVibeProfile,
} from '@/lib/discord-traits';
import { Doodle } from '@/components/ui/Doodle';
import { t } from '@/content';

interface DiscordServerForVibe {
  id: string;
  name: string;
  icon_url?: string | null;
  traits?: string[] | null;
  server_profile?: ServerVibeProfile | null;
  [key: string]: unknown;
}

interface EditVibeDialogProps {
  server: DiscordServerForVibe | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onSuccess: (serverId: string, updatedData: { traits: string[]; server_profile: ServerVibeProfile }) => void;
}

export function EditVibeDialog({ server, open, onOpenChange, onSuccess }: EditVibeDialogProps) {
  const { toast } = useToast();

  const [primaryGoal, setPrimaryGoal] = useState<string>('');
  const [atmosphere, setAtmosphere] = useState<string>('');
  const [selectedTraits, setSelectedTraits] = useState<string[]>([]);
  const [traitGroupFilter, setTraitGroupFilter] = useState<'all' | 'atmosphere' | 'activity' | 'interest'>('all');
  const [isSaving, setIsSaving] = useState<boolean>(false);

  useEffect(() => {
    if (!open || !server) return;

    const profile = (server.server_profile || {}) as ServerVibeProfile;
    setPrimaryGoal(profile.primary_goal || '');
    setAtmosphere(profile.atmosphere || '');
    setSelectedTraits(Array.isArray(server.traits) ? [...server.traits] : []);
    setTraitGroupFilter('all');
  }, [open, server]);

  const visibleTraits = useMemo(
    () =>
      traitGroupFilter === 'all'
        ? CURATED_TRAITS
        : CURATED_TRAITS.filter((item) => item.category === traitGroupFilter),
    [traitGroupFilter]
  );

  const toggleTrait = useCallback(
    (traitId: string) => {
      setSelectedTraits((prev) => {
        if (prev.includes(traitId)) {
          return prev.filter((id) => id !== traitId);
        }
        if (prev.length >= 7) {
          toast({
            title: t('addServer.errors.maxTraitsTitle'),
            description: t('addServer.errors.maxTraitsDesc'),
            variant: 'destructive',
          });
          return prev;
        }
        return [...prev, traitId];
      });
    },
    [toast]
  );

  const completedSteps =
    (primaryGoal ? 1 : 0) + (atmosphere ? 1 : 0) + (selectedTraits.length > 0 ? 1 : 0);

  const handleSave = async () => {
    if (!server) return;

    setIsSaving(true);
    try {
      const existingProfile =
        server.server_profile && typeof server.server_profile === 'object'
          ? { ...(server.server_profile as Record<string, unknown>) }
          : {};

      const updatedProfile: ServerVibeProfile & Record<string, unknown> = {
        ...existingProfile,
        primary_goal: primaryGoal || undefined,
        atmosphere: atmosphere || undefined,
      };

      const { error } = await supabase
        .from('discord_servers')
        .update({
          traits: selectedTraits,
          server_profile: updatedProfile,
          updated_at: new Date().toISOString(),
        } as any)
        .eq('id', server.id);

      if (error) throw error;

      toast({
        title: 'บันทึก Vibe เรียบร้อย! ✨',
        description: 'ข้อมูล Vibe และแท็กของเซิร์ฟเวอร์พร้อมนำไปจับคู่แนะนำเพื่อนๆ แล้วนะ',
        className: 'bg-emerald-600 text-white',
      });

      onSuccess(server.id, {
        traits: selectedTraits,
        server_profile: updatedProfile,
      });

      onOpenChange(false);
    } catch (err: any) {
      console.error('Failed to update server vibe:', err);
      toast({
        title: 'บันทึกไม่สำเร็จ',
        description: err.message || 'เกิดข้อผิดพลาดในการเชื่อมต่อฐานข้อมูล',
        variant: 'destructive',
      });
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-xl w-[95vw] max-h-[90vh] p-0 overflow-hidden flex flex-col rounded-3xl bg-[hsl(var(--cafe-paper-card))] border-[1.5px] border-[hsl(var(--cafe-ink-soft))] shadow-[6px_6px_0_0_var(--cafe-shadow-ink)]">
        {/* Cozy Header */}
        <DialogHeader className="p-5 sm:p-6 pb-4 bg-gradient-to-br from-primary/10 via-[hsl(var(--cafe-note))]/40 to-transparent border-b border-dashed border-[hsl(var(--cafe-ink-soft))] text-left space-y-0 shrink-0">
          <div className="flex items-start gap-3 pr-6">
            {server?.icon_url ? (
              <img
                src={server.icon_url}
                alt={server.name}
                className="w-12 h-12 rounded-2xl object-cover border-2 border-[hsl(var(--cafe-paper-card))] shadow-sm ring-1 ring-[hsl(var(--cafe-ink-soft))] shrink-0"
              />
            ) : (
              <div className="w-12 h-12 rounded-2xl cafe-kraft-surface border border-[hsl(var(--cafe-ink-soft))] flex items-center justify-center text-primary shrink-0">
                <Doodle name="sparkles-magic" className="w-7 h-7" />
              </div>
            )}

            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-2 flex-wrap">
                <span className="cafe-receipt-label text-primary font-semibold">
                  VIBE PROFILE • จุดเด่นเซิร์ฟเวอร์
                </span>
                <span
                  className={cn(
                    'inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-semibold border',
                    completedSteps === 3
                      ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-500/35'
                      : 'cafe-note-surface text-foreground/80 border-[hsl(var(--cafe-ink-soft))]'
                  )}
                >
                  ครบ {completedSteps}/3 หัวข้อ
                </span>
              </div>
              <DialogTitle className="text-base sm:text-lg font-bold text-foreground truncate mt-0.5">
                {server?.name || 'ตั้งค่า Vibe & จุดเด่น'}
              </DialogTitle>
              <DialogDescription className="text-xs text-muted-foreground mt-0.5 leading-relaxed">
                ระบุเป้าหมายและบรรยากาศจริง เพื่อให้ระบบ Find Your Vibe จับคู่เพื่อนที่ตรงสไตล์ให้แม่นยำขึ้น
              </DialogDescription>
            </div>
          </div>
        </DialogHeader>

        {/* Scrollable Content */}
        <div className="flex-1 overflow-y-auto p-4 sm:p-6 space-y-4">
          {/* Section 1: Primary Goal */}
          <section className="rounded-2xl border border-[hsl(var(--cafe-ink-soft))]/75 bg-[hsl(var(--cafe-paper))]/65 p-3.5 sm:p-4 space-y-3">
            <Label className="text-xs sm:text-sm font-bold text-foreground flex items-center justify-between gap-2">
              <span className="flex items-center gap-2">
                <span className="w-5 h-5 rounded-full bg-primary text-primary-foreground text-[11px] font-bold inline-flex items-center justify-center shrink-0">
                  1
                </span>
                <span>เป้าหมาย / จุดเด่นหลักของเซิร์ฟเวอร์</span>
              </span>
              <span className="text-xs font-medium text-muted-foreground px-2 py-0.5 rounded-full cafe-kraft-surface shrink-0">
                เลือก 1 ข้อ
              </span>
            </Label>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              {VIBE_GOALS.map((goal) => {
                const isSelected = primaryGoal === goal.id;
                return (
                  <button
                    key={goal.id}
                    type="button"
                    onClick={() => setPrimaryGoal(isSelected ? '' : goal.id)}
                    className={cn(
                      'group p-3 rounded-2xl border-[1.5px] text-left transition-all flex items-start gap-2.5 relative cursor-pointer active:scale-[0.99]',
                      isSelected
                        ? 'border-primary bg-[hsl(var(--cafe-note))] shadow-[2px_2px_0_0_var(--cafe-shadow-ink)]'
                        : 'border-[hsl(var(--cafe-ink-soft))]/60 bg-[hsl(var(--cafe-paper-card))] hover:border-primary/50 hover:bg-[hsl(var(--cafe-kraft))]/40'
                    )}
                  >
                    <span className="text-xl shrink-0 leading-none mt-0.5">{goal.icon}</span>
                    <div className="flex-1 min-w-0 pr-5">
                      <p className="text-xs sm:text-sm font-bold text-foreground leading-snug">
                        {goal.label}
                      </p>
                      <p
                        className={cn(
                          'text-xs text-muted-foreground mt-0.5 leading-relaxed transition-all',
                          isSelected
                            ? 'line-clamp-none text-foreground/80'
                            : 'line-clamp-1 group-hover:line-clamp-none'
                        )}
                      >
                        {goal.description}
                      </p>
                    </div>
                    {isSelected && (
                      <span className="absolute right-2.5 top-2.5 w-5 h-5 rounded-full bg-primary text-primary-foreground flex items-center justify-center shadow-xs">
                        <Check className="w-3 h-3 stroke-[2.5]" />
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          </section>

          {/* Section 2: Atmosphere */}
          <section className="rounded-2xl border border-[hsl(var(--cafe-ink-soft))]/75 bg-[hsl(var(--cafe-paper))]/65 p-3.5 sm:p-4 space-y-3">
            <Label className="text-xs sm:text-sm font-bold text-foreground flex items-center justify-between gap-2">
              <span className="flex items-center gap-2">
                <span className="w-5 h-5 rounded-full bg-amber-500 text-stone-950 text-[11px] font-bold inline-flex items-center justify-center shrink-0">
                  2
                </span>
                <span>บรรยากาศ & มู้ดในเซิร์ฟเวอร์</span>
              </span>
              <span className="text-xs font-medium text-muted-foreground px-2 py-0.5 rounded-full cafe-kraft-surface shrink-0">
                เลือก 1 ข้อ
              </span>
            </Label>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              {VIBE_ATMOSPHERES.map((vibe) => {
                const isSelected = atmosphere === vibe.id;
                return (
                  <button
                    key={vibe.id}
                    type="button"
                    onClick={() => setAtmosphere(isSelected ? '' : vibe.id)}
                    className={cn(
                      'group p-3 rounded-2xl border-[1.5px] text-left transition-all flex items-start gap-2.5 relative cursor-pointer active:scale-[0.99]',
                      isSelected
                        ? 'border-amber-500 bg-amber-500/15 shadow-[2px_2px_0_0_var(--cafe-shadow-ink)]'
                        : 'border-[hsl(var(--cafe-ink-soft))]/60 bg-[hsl(var(--cafe-paper-card))] hover:border-amber-500/50 hover:bg-[hsl(var(--cafe-kraft))]/40'
                    )}
                  >
                    <span className="text-xl shrink-0 leading-none mt-0.5">{vibe.icon}</span>
                    <div className="flex-1 min-w-0 pr-5">
                      <p className="text-xs sm:text-sm font-bold text-foreground leading-snug">
                        {vibe.label}
                      </p>
                      <p
                        className={cn(
                          'text-xs text-muted-foreground mt-0.5 leading-relaxed transition-all',
                          isSelected
                            ? 'line-clamp-none text-foreground/80'
                            : 'line-clamp-1 group-hover:line-clamp-none'
                        )}
                      >
                        {vibe.description}
                      </p>
                    </div>
                    {isSelected && (
                      <span className="absolute right-2.5 top-2.5 w-5 h-5 rounded-full bg-amber-500 text-stone-950 flex items-center justify-center shadow-xs">
                        <Check className="w-3 h-3 stroke-[2.5]" />
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          </section>

          {/* Section 3: Trait Tags */}
          <section className="rounded-2xl border border-[hsl(var(--cafe-ink-soft))]/75 bg-[hsl(var(--cafe-paper))]/65 p-3.5 sm:p-4 space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <Label className="text-xs sm:text-sm font-bold text-foreground flex items-center gap-2">
                <span className="w-5 h-5 rounded-full bg-emerald-600 text-white text-[11px] font-bold inline-flex items-center justify-center shrink-0">
                  3
                </span>
                <span>แท็ก Vibe & กิจกรรมในเซิร์ฟเวอร์</span>
              </Label>
              <span className="text-xs font-mono font-semibold px-2.5 py-0.5 rounded-full cafe-kraft-surface text-foreground/85 shrink-0">
                {selectedTraits.length}/7 แท็ก
              </span>
            </div>
            <p className="text-xs text-muted-foreground leading-relaxed">
              เลือกแท็กที่ตรงกับกิจกรรม ความสนใจ และสไตล์การพูดคุยของสมาชิก
            </p>

            {/* Mini Category Tabs (Matching AddServerDialog) */}
            <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-0.5">
              {(
                [
                  { id: 'all', label: t('addServer.step3.tabAll') },
                  { id: 'atmosphere', label: t('addServer.step3.tabAtmosphere') },
                  { id: 'activity', label: t('addServer.step3.tabActivity') },
                  { id: 'interest', label: t('addServer.step3.tabInterest') },
                ] as const
              ).map((tab) => {
                const active = traitGroupFilter === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setTraitGroupFilter(tab.id)}
                    className={cn(
                      'px-2.5 py-1 rounded-full text-xs font-medium whitespace-nowrap transition-all cursor-pointer shrink-0 border',
                      active
                        ? 'bg-primary text-primary-foreground border-primary font-semibold'
                        : 'bg-[hsl(var(--cafe-paper))] border-[hsl(var(--cafe-ink-soft))] text-muted-foreground hover:text-foreground hover:bg-[hsl(var(--cafe-kraft))]'
                    )}
                  >
                    {tab.label}
                  </button>
                );
              })}
              {selectedTraits.length > 0 && (
                <button
                  type="button"
                  onClick={() => setSelectedTraits([])}
                  className="ml-auto px-2 py-1 text-xs text-muted-foreground hover:text-destructive cursor-pointer shrink-0"
                >
                  {t('addServer.step3.clearTags')}
                </button>
              )}
            </div>

            {/* Tactile Inline Tag Chips (Matching AddServerDialog) */}
            <div className="p-3 rounded-2xl cafe-kraft-surface flex flex-wrap gap-1.5 max-h-48 overflow-y-auto">
              {visibleTraits.map((trait) => {
                const isSelected = selectedTraits.includes(trait.id);
                const isDisabled = !isSelected && selectedTraits.length >= 7;
                return (
                  <button
                    key={trait.id}
                    type="button"
                    onClick={() => toggleTrait(trait.id)}
                    disabled={isSaving}
                    title={trait.description}
                    className={cn(
                      'inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs transition-all cursor-pointer border',
                      isSelected
                        ? 'cafe-note-surface border-primary text-foreground font-semibold'
                        : isDisabled
                        ? 'bg-[hsl(var(--cafe-paper))]/40 border-border/40 text-muted-foreground/50 cursor-not-allowed'
                        : 'bg-[hsl(var(--cafe-paper-card))] border-[hsl(var(--cafe-ink-soft))] text-muted-foreground hover:text-foreground hover:border-primary/50'
                    )}
                  >
                    <span>{trait.icon}</span>
                    <span>{trait.label}</span>
                    {isSelected && <Check className="w-3 h-3 text-primary shrink-0" />}
                  </button>
                );
              })}
            </div>
          </section>

          {/* Cozy Tip */}
          <div className="rounded-2xl p-3.5 cafe-note-surface border border-dashed border-[hsl(var(--cafe-ink-soft))] flex items-start gap-2.5 text-xs text-foreground/85 leading-relaxed">
            <Info className="w-4 h-4 text-primary shrink-0 mt-0.5" />
            <span>
              ข้อมูลเหล่านี้ช่วยให้เพื่อนๆ ที่กำลังมองหาคอมมูนิตี้แนวนี้ผ่าน <strong>Find Your Vibe</strong> ค้นพบเซิร์ฟเวอร์ของคุณได้ง่ายขึ้น
            </span>
          </div>
        </div>

        {/* Sticky Footer */}
        <div className="px-4 sm:px-6 py-3.5 border-t border-dashed border-[hsl(var(--cafe-ink-soft))] bg-[hsl(var(--cafe-paper-card))] flex items-center justify-between gap-3 shrink-0">
          <div className="hidden sm:flex items-center gap-1.5 text-xs text-muted-foreground">
            <span className={cn(primaryGoal ? 'text-emerald-600 dark:text-emerald-400 font-medium' : '')}>
              เป้าหมาย {primaryGoal ? '✓' : '—'}
            </span>
            <span>·</span>
            <span className={cn(atmosphere ? 'text-emerald-600 dark:text-emerald-400 font-medium' : '')}>
              บรรยากาศ {atmosphere ? '✓' : '—'}
            </span>
            <span>·</span>
            <span className={cn(selectedTraits.length > 0 ? 'text-emerald-600 dark:text-emerald-400 font-medium' : '')}>
              {selectedTraits.length} แท็ก
            </span>
          </div>

          <div className="flex items-center gap-2 ml-auto">
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => onOpenChange(false)}
              disabled={isSaving}
              className="rounded-full h-10 px-4 text-xs border-[hsl(var(--cafe-ink-soft))] bg-transparent hover:bg-[hsl(var(--cafe-kraft))]/60"
            >
              ยกเลิก
            </Button>
            <Button
              type="button"
              size="sm"
              onClick={handleSave}
              disabled={isSaving}
              className="rounded-full h-10 px-5 cafe-sticker-btn bg-primary hover:bg-primary/90 text-primary-foreground font-semibold text-xs sm:text-sm gap-1.5"
            >
              {isSaving ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  <span>กำลังบันทึก...</span>
                </>
              ) : (
                <>
                  <Doodle name="sparkles-magic" className="w-5 h-5" />
                  <span>บันทึก Vibe</span>
                </>
              )}
            </Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
