import { useEffect, useState } from 'react';
import { useLocation } from 'react-router-dom';
import { Doodle, type DoodleName } from '@/components/ui/Doodle';
import { ChristmasDoodle } from '@/components/christmas/ChristmasDoodle';
import { useChristmasSnow, useChristmasTheme } from '@/lib/seasonal-theme';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { Button } from '@/components/ui/button';
import { jazzCafeAudio, type BgmState } from '@/lib/jazz-cafe-audio';
import { cn } from '@/lib/utils';

export function CafeBgmControl() {
  const location = useLocation();
  const [bgm, setBgm] = useState<BgmState>(() => jazzCafeAudio.getState());
  const isChristmas = useChristmasTheme();
  const [snowEnabled, setSnowEnabled] = useChristmasSnow();

  useEffect(() => {
    const unsubscribe = jazzCafeAudio.subscribe(setBgm);
    if (location.pathname.startsWith('/exam')) {
      jazzCafeAudio.pause();
    } else {
      jazzCafeAudio.initAutoStart();
    }
    return unsubscribe;
  }, [location.pathname]);

  const volumePercent = Math.round((bgm.isMuted ? 0 : bgm.volume) * 100);
  const isAudible = bgm.isPlaying && !bgm.isMuted && bgm.volume > 0;

  const volumeIconName: DoodleName = !isAudible
    ? 'bgm-volume-mute'
    : volumePercent < 50
    ? 'bgm-volume-low'
    : 'bgm-volume-high';

  return (
    <Popover>
      <PopoverTrigger asChild>
        <button
          type="button"
          className={cn(
            'group relative h-11 w-11 min-h-[44px] min-w-[44px] rounded-xl bg-transparent border-0 shadow-none transition-colors shrink-0 flex items-center justify-center cursor-pointer',
            'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2 focus-visible:ring-offset-background',
            isAudible ? 'text-primary' : 'text-muted-foreground hover:text-foreground'
          )}
          title={`เพลงพื้นหลัง Melody (${volumePercent}%)`}
          aria-label="ปรับเสียงเพลงพื้นหลัง Melody"
        >
          <Doodle
            name={volumeIconName}
            className="w-[28px] h-[28px] sm:w-[30px] sm:h-[30px] transition-transform duration-200 group-hover:scale-110 group-hover:-rotate-6 group-active:scale-95"
          />
          {isAudible && (
            <span className="absolute top-1.5 right-1.5 w-2 h-2 rounded-full bg-emerald-500 animate-pulse ring-2 ring-background" />
          )}
        </button>
      </PopoverTrigger>

      <PopoverContent
        align="end"
        sideOffset={8}
        className="w-64 p-3.5 rounded-2xl bg-[hsl(var(--cafe-paper-card))] border-[1.5px] border-[hsl(var(--cafe-ink-soft))] shadow-[4px_4px_0_0_var(--cafe-shadow-ink)] space-y-3 z-50"
      >
        {/* Header */}
        <div className="flex items-center justify-between gap-2 pb-2 border-b border-dashed border-[hsl(var(--cafe-ink-soft))]">
          <div className="flex items-center gap-2 min-w-0">
            <div className="w-9 h-9 rounded-xl cafe-kraft-surface flex items-center justify-center text-primary shrink-0">
              <Doodle name="music-note" className="w-7 h-7" />
            </div>
            <div className="min-w-0">
              <p className="cafe-receipt-label font-semibold text-foreground/90 truncate">
                MELODY
              </p>
              <p className="text-[11px] text-muted-foreground truncate">
                {isAudible
                  ? 'กำลังเปิดเพลงคลอเบาๆ'
                  : bgm.awaitingGesture
                  ? 'แตะหน้าจอหรือกดเล่น'
                  : 'ปิดเสียง / หยุดชั่วคราว'}
              </p>
            </div>
          </div>

          <Button
            type="button"
            size="icon"
            variant="outline"
            onClick={() => jazzCafeAudio.togglePlay()}
            className="h-9 w-9 rounded-xl cafe-sticker-btn bg-primary hover:bg-primary/90 text-primary-foreground shrink-0"
            title={bgm.isPlaying ? 'หยุดเพลงชั่วคราว' : 'เล่นเพลง Melody'}
            aria-label={bgm.isPlaying ? 'หยุดเพลงชั่วคราว' : 'เล่นเพลง Melody'}
          >
            {bgm.isPlaying ? <Doodle name="audio-pause" className="w-7 h-7" /> : <Doodle name="audio-play" className="w-7 h-7 ml-0.5" />}
          </Button>
        </div>

        {/* Volume Slider */}
        <div className="space-y-1.5">
          <div className="flex items-center justify-between text-xs">
            <span className="text-muted-foreground font-medium">ระดับเสียงเพลง</span>
            <span className="font-mono font-bold text-foreground">{volumePercent}%</span>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => jazzCafeAudio.toggleMute()}
              className="h-9 w-9 flex items-center justify-center rounded-lg hover:bg-[hsl(var(--cafe-kraft))] text-muted-foreground hover:text-foreground transition-colors cursor-pointer shrink-0"
              title={bgm.isMuted ? 'เปิดเสียง' : 'ปิดเสียง'}
              aria-label={bgm.isMuted ? 'เปิดเสียง' : 'ปิดเสียง'}
            >
              <Doodle name={volumeIconName} className="w-7 h-7" />
            </button>

            <input
              type="range"
              min={0}
              max={100}
              step={1}
              value={volumePercent}
              onChange={(e) => {
                const next = Number(e.target.value) / 100;
                jazzCafeAudio.setVolume(next);
                if (next > 0 && !bgm.isPlaying) {
                  jazzCafeAudio.play();
                }
              }}
              aria-label="ระดับเสียงเพลงพื้นหลัง"
              className="w-full h-2 rounded-full appearance-none bg-[hsl(var(--cafe-kraft))] accent-primary cursor-pointer"
            />
          </div>
        </div>

        {isChristmas && (
          <div className="pt-2 border-t border-dashed border-[hsl(var(--cafe-ink-soft))] flex items-center justify-between gap-2 text-xs">
            <span className="inline-flex items-center gap-1.5 text-muted-foreground font-medium">
              <ChristmasDoodle name="xmas-snowflake" className="w-4 h-4" />
              <span>เอฟเฟกต์หิมะตก</span>
            </span>
            <button
              type="button"
              onClick={() => setSnowEnabled(!snowEnabled)}
              className={cn(
                'px-2.5 py-1 rounded-full text-[11px] font-semibold border transition-colors cursor-pointer',
                snowEnabled
                  ? 'bg-primary text-primary-foreground border-primary'
                  : 'bg-[hsl(var(--cafe-paper))] text-muted-foreground border-[hsl(var(--cafe-ink-soft))] hover:text-foreground'
              )}
              aria-pressed={snowEnabled}
            >
              {snowEnabled ? 'เปิดอยู่' : 'ปิดอยู่'}
            </button>
          </div>
        )}
      </PopoverContent>
    </Popover>
  );
}
