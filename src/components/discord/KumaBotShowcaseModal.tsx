import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Doodle } from '@/components/ui/Doodle';
import { cn } from '@/lib/utils';
import {
  ChevronLeft,
  ChevronRight,
  ExternalLink,
  Gamepad2,
  Trophy,
  ShoppingBag,
  Bell,
  Sparkles,
} from 'lucide-react';

interface KumaGamePreview {
  number: number;
  icon: string;
  name: string;
  shortName: string;
  description: string;
  image: string;
}

const KUMA_GAMES: KumaGamePreview[] = [
  {
    number: 1,
    icon: '🔢',
    name: 'สุ่มโจทย์คณิตศาสตร์',
    shortName: 'คิดเลขเร็ว',
    description: 'แข่งคิดเลขไวในห้องแชท ใครพิมพ์คำตอบถูกคนแรกรับแต้มทันที',
    image: '/images/kuma-games/game1.png',
  },
  {
    number: 2,
    icon: '🕵️',
    name: 'ทายคำจากคำใบ้',
    shortName: 'ทายคำใบ้',
    description: 'อ่านคำใบ้ปริศนาแล้วช่วยกันทายคำตอบให้ไวที่สุด',
    image: '/images/kuma-games/game2.png',
  },
  {
    number: 3,
    icon: '🔊',
    name: 'ฟังเสียงแล้วพิมพ์ตอบ (ไทย)',
    shortName: 'ฟังเสียงไทย',
    description: 'กดฟังคลิปเสียงภาษาไทยแล้วพิมพ์คำที่ได้ยินให้ถูกต้อง',
    image: '/images/kuma-games/3.png',
  },
  {
    number: 4,
    icon: '🎧',
    name: 'ฟังเสียงแล้วพิมพ์ตอบ (อังกฤษ)',
    shortName: 'ฟังเสียง ENG',
    description: 'ฝึกทักษะ Listening ภาษาอังกฤษพร้อมเก็บแต้มสนุกๆ',
    image: '/images/kuma-games/4.png',
  },
  {
    number: 5,
    icon: '⚡',
    name: 'พิมพ์คำต่อไปนี้ (ไทย)',
    shortName: 'พิมพ์ไวไทย',
    description: 'วัดความเร็วในการพิมพ์ภาษาไทยให้เป๊ะทุกตัวอักษร',
    image: '/images/kuma-games/5.png',
  },
  {
    number: 6,
    icon: '⌨️',
    name: 'พิมพ์คำต่อไปนี้ (อังกฤษ)',
    shortName: 'พิมพ์ไว ENG',
    description: 'แข่งพิมพ์คำศัพท์ภาษาอังกฤษไวที่สุดในเซิร์ฟเวอร์',
    image: '/images/kuma-games/6.png',
  },
  {
    number: 7,
    icon: '🌐',
    name: 'ทายคำแปลภาษาไทย',
    shortName: 'แปล TH → EN',
    description: 'เห็นคำศัพท์ภาษาไทยแล้วรีบพิมพ์คำแปลภาษาอังกฤษ',
    image: '/images/kuma-games/7.png',
  },
  {
    number: 8,
    icon: '📖',
    name: 'ทายคำแปลภาษาอังกฤษ',
    shortName: 'แปล EN → TH',
    description: 'เห็นคำศัพท์ภาษาอังกฤษแล้วรีบพิมพ์คำแปลภาษาไทย',
    image: '/images/kuma-games/8.png',
  },
  {
    number: 9,
    icon: '🔗',
    name: 'เกมต่อคำ',
    shortName: 'ต่อคำ',
    description: 'ต่อคำจากพยางค์สุดท้ายไปเรื่อยๆ สนุกได้ทั้งห้อง',
    image: '/images/kuma-games/9.png',
  },
  {
    number: 10,
    icon: '⚖️',
    name: 'จริงหรือเท็จ',
    shortName: 'จริง/เท็จ',
    description: 'ทายความรู้รอบตัวและเกร็ดน่ารู้ว่าจริงหรือหลอก',
    image: '/images/kuma-games/10.png',
  },
  {
    number: 11,
    icon: '🧩',
    name: 'เรียงประโยคภาษาอังกฤษ',
    shortName: 'เรียงประโยค',
    description: 'จัดเรียงคำภาษาอังกฤษที่สลับตำแหน่งให้เป็นประโยคที่ถูกต้อง',
    image: '/images/kuma-games/11.png',
  },
  {
    number: 12,
    icon: '🚩',
    name: 'ทายธงประเทศ',
    shortName: 'ทายธงชาติ',
    description: 'ดูภาพธงชาติแล้วทายชื่อประเทศให้ไวที่สุด',
    image: '/images/kuma-games/12.png',
  },
  {
    number: 13,
    icon: '🧸',
    name: 'นับจำนวนอีโมจิ',
    shortName: 'นับอีโมจิ',
    description: 'ตาไวแค่ไหน! นับจำนวนอีโมจิเป้าหมายในภาพแล้วพิมพ์ตอบ',
    image: '/images/kuma-games/13.png',
  },
];

const KUMA_INVITE_URL =
  'https://discord.com/oauth2/authorize?client_id=1538896195253178409&permissions=8&scope=bot%20applications.commands';

export interface KumaPublicStats {
  guildCount: number;
  playerCount: number;
  totalWins: number;
}

interface KumaBotShowcaseModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  stats?: KumaPublicStats | null;
}

export function KumaBotShowcaseModal({ open, onOpenChange, stats }: KumaBotShowcaseModalProps) {
  const [activeIdx, setActiveIdx] = useState(0);
  const currentGame = KUMA_GAMES[activeIdx];

  const handlePrev = () => {
    setActiveIdx((prev) => (prev - 1 + KUMA_GAMES.length) % KUMA_GAMES.length);
  };

  const handleNext = () => {
    setActiveIdx((prev) => (prev + 1) % KUMA_GAMES.length);
  };

  const handleInvite = () => {
    window.open(KUMA_INVITE_URL, '_blank', 'noopener,noreferrer');
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-2xl w-[95vw] max-h-[90vh] p-0 overflow-hidden flex flex-col rounded-3xl bg-[hsl(var(--cafe-paper-card))] border-[1.5px] border-[hsl(var(--cafe-ink-soft))] shadow-[6px_6px_0_0_var(--cafe-shadow-ink)]">
        {/* Cozy Header */}
        <DialogHeader className="p-5 sm:p-6 pb-4 bg-gradient-to-br from-primary/10 via-[hsl(var(--cafe-note))]/45 to-transparent border-b border-dashed border-[hsl(var(--cafe-ink-soft))] text-left space-y-0 shrink-0">
          <div className="flex items-start gap-3.5 pr-6">
            <div className="w-12 h-12 rounded-2xl cafe-kraft-surface border border-[hsl(var(--cafe-ink-soft))] flex items-center justify-center text-primary shrink-0 shadow-xs">
              <Doodle name="gamepad-bot" className="w-8 h-8" />
            </div>
            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-1.5 flex-wrap">
                <span className="cafe-receipt-label text-primary font-semibold">
                  KUMA MINIGAME BOT • ฟรี 100%
                </span>
                <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-semibold bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border border-emerald-500/30">
                  13 มินิเกมภาษาไทย
                </span>
              </div>
              <DialogTitle className="text-base sm:text-xl font-bold text-foreground mt-1 leading-snug">
                ปลุกแชทเซิร์ฟเวอร์ให้คึกคักด้วยบอทคุมะ
              </DialogTitle>
              <DialogDescription className="text-xs text-muted-foreground mt-0.5 leading-relaxed">
                ติดตั้งฟรีใน 10 วินาที สมาชิกแค่พิมพ์ตอบในแชทก็เล่นได้เลย พร้อมระบบแต้มและร้านค้าแลกยศ
              </DialogDescription>
            </div>
          </div>
        </DialogHeader>

        {/* Scrollable Content */}
        <div className="flex-1 overflow-y-auto p-4 sm:p-6 space-y-5">
          {/* Real Usage Social Proof Strip */}
          {stats && (stats.guildCount > 0 || stats.playerCount > 0) && (
            <section className="grid grid-cols-3 gap-2 sm:gap-3">
              <div className="rounded-2xl cafe-note-surface border border-[hsl(var(--cafe-ink-soft))]/80 px-3 py-2.5 text-center">
                <div className="text-base sm:text-lg font-extrabold text-primary font-mono leading-tight">
                  {stats.guildCount.toLocaleString()}+
                </div>
                <div className="text-[11px] sm:text-xs text-muted-foreground font-medium mt-0.5">
                  เซิร์ฟเวอร์ที่ติดตั้ง
                </div>
              </div>
              <div className="rounded-2xl cafe-note-surface border border-[hsl(var(--cafe-ink-soft))]/80 px-3 py-2.5 text-center">
                <div className="text-base sm:text-lg font-extrabold text-emerald-600 dark:text-emerald-400 font-mono leading-tight">
                  {stats.playerCount.toLocaleString()}+
                </div>
                <div className="text-[11px] sm:text-xs text-muted-foreground font-medium mt-0.5">
                  ผู้เล่นมินิเกม
                </div>
              </div>
              <div className="rounded-2xl cafe-note-surface border border-[hsl(var(--cafe-ink-soft))]/80 px-3 py-2.5 text-center">
                <div className="text-base sm:text-lg font-extrabold text-amber-600 dark:text-amber-400 font-mono leading-tight">
                  {stats.totalWins.toLocaleString()}+
                </div>
                <div className="text-[11px] sm:text-xs text-muted-foreground font-medium mt-0.5">
                  รอบชนะสะสม
                </div>
              </div>
            </section>
          )}

          {/* Interactive 13-Game Preview Showcase */}
          <section className="space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <p className="text-xs sm:text-sm font-bold text-foreground flex items-center gap-1.5">
                <Sparkles className="w-4 h-4 text-primary shrink-0" />
                <span>ตัวอย่างหน้าตาเกมจริงใน Discord</span>
              </p>
              <div className="flex items-center gap-1">
                <span className="text-xs font-mono text-muted-foreground mr-1">
                  {activeIdx + 1} / {KUMA_GAMES.length}
                </span>
                <Button
                  type="button"
                  variant="outline"
                  size="icon"
                  onClick={handlePrev}
                  className="h-7 w-7 rounded-full border-[hsl(var(--cafe-ink-soft))] bg-[hsl(var(--cafe-paper))]"
                  aria-label="เกมก่อนหน้า"
                >
                  <ChevronLeft className="w-4 h-4" />
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  size="icon"
                  onClick={handleNext}
                  className="h-7 w-7 rounded-full border-[hsl(var(--cafe-ink-soft))] bg-[hsl(var(--cafe-paper))]"
                  aria-label="เกมถัดไป"
                >
                  <ChevronRight className="w-4 h-4" />
                </Button>
              </div>
            </div>

            {/* Game Selector Chips */}
            <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-1">
              {KUMA_GAMES.map((g, idx) => {
                const isActive = idx === activeIdx;
                return (
                  <button
                    key={g.number}
                    type="button"
                    onClick={() => setActiveIdx(idx)}
                    className={cn(
                      'inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs whitespace-nowrap transition-all cursor-pointer shrink-0 border',
                      isActive
                        ? 'bg-primary text-primary-foreground border-primary font-semibold shadow-xs'
                        : 'bg-[hsl(var(--cafe-paper))] border-[hsl(var(--cafe-ink-soft))] text-muted-foreground hover:text-foreground hover:bg-[hsl(var(--cafe-kraft))]'
                    )}
                  >
                    <span>{g.icon}</span>
                    <span>{g.shortName}</span>
                  </button>
                );
              })}
            </div>

            {/* Real Screenshot Preview Frame */}
            <div className="rounded-2xl border-[1.5px] border-[hsl(var(--cafe-ink-soft))] bg-[#2B2D31] overflow-hidden shadow-sm">
              <div className="px-3.5 py-2 bg-[#1E1F22] border-b border-white/10 flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 min-w-0">
                  <span className="text-sm">{currentGame.icon}</span>
                  <span className="text-xs font-semibold text-white truncate">
                    #{currentGame.number} {currentGame.name}
                  </span>
                </div>
                <span className="text-[11px] font-mono text-emerald-400 shrink-0">
                  LIVE PREVIEW
                </span>
              </div>

              <div className="p-3 sm:p-4 flex items-center justify-center bg-[#313338] min-h-[190px] sm:min-h-[240px]">
                <img
                  key={currentGame.image}
                  src={currentGame.image}
                  alt={`ตัวอย่างเกม ${currentGame.name}`}
                  className="max-h-[260px] w-auto max-w-full rounded-xl object-contain shadow-md"
                />
              </div>

              <div className="px-3.5 py-2.5 bg-[hsl(var(--cafe-paper))] border-t border-[hsl(var(--cafe-ink-soft))]/70 text-xs text-foreground/85 flex items-center gap-2">
                <span className="font-semibold text-primary shrink-0">วิธีเล่น:</span>
                <span className="leading-relaxed">{currentGame.description}</span>
              </div>
            </div>
          </section>

          {/* 4 Key Highlights (2x2) */}
          <section className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            <div className="rounded-2xl border border-[hsl(var(--cafe-ink-soft))]/70 bg-[hsl(var(--cafe-paper))]/70 p-3 flex items-start gap-2.5">
              <div className="w-8 h-8 rounded-xl bg-primary/15 text-primary flex items-center justify-center shrink-0">
                <Gamepad2 className="w-4 h-4" />
              </div>
              <div className="min-w-0">
                <p className="text-xs font-bold text-foreground">เล่นอัตโนมัติในห้องแชท</p>
                <p className="text-xs text-muted-foreground mt-0.5 leading-relaxed">
                  สมาชิกแค่พิมพ์ตอบในห้อง ไม่ต้องจำคำสั่งยาก
                </p>
              </div>
            </div>

            <div className="rounded-2xl border border-[hsl(var(--cafe-ink-soft))]/70 bg-[hsl(var(--cafe-paper))]/70 p-3 flex items-start gap-2.5">
              <div className="w-8 h-8 rounded-xl bg-amber-500/15 text-amber-600 dark:text-amber-400 flex items-center justify-center shrink-0">
                <Trophy className="w-4 h-4" />
              </div>
              <div className="min-w-0">
                <p className="text-xs font-bold text-foreground">ระบบแต้ม & ตารางอันดับ</p>
                <p className="text-xs text-muted-foreground mt-0.5 leading-relaxed">
                  แข่งสะสมแต้มและสถิติชนะ กระตุ้นให้สมาชิกแวะมาคุยทุกวัน
                </p>
              </div>
            </div>

            <div className="rounded-2xl border border-[hsl(var(--cafe-ink-soft))]/70 bg-[hsl(var(--cafe-paper))]/70 p-3 flex items-start gap-2.5">
              <div className="w-8 h-8 rounded-xl bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 flex items-center justify-center shrink-0">
                <ShoppingBag className="w-4 h-4" />
              </div>
              <div className="min-w-0">
                <p className="text-xs font-bold text-foreground">ร้านค้าแลกยศด้วยแต้มฟรี</p>
                <p className="text-xs text-muted-foreground mt-0.5 leading-relaxed">
                  สร้างไอเทมให้สมาชิกนำแต้มเกมมาแลกยศพิเศษได้เอง
                </p>
              </div>
            </div>

            <div className="rounded-2xl border border-[hsl(var(--cafe-ink-soft))]/70 bg-[hsl(var(--cafe-paper))]/70 p-3 flex items-start gap-2.5">
              <div className="w-8 h-8 rounded-xl bg-sky-500/15 text-sky-600 dark:text-sky-400 flex items-center justify-center shrink-0">
                <Bell className="w-4 h-4" />
              </div>
              <div className="min-w-0">
                <p className="text-xs font-bold text-foreground">เชื่อมต่อเว็บ Bear Café</p>
                <p className="text-xs text-muted-foreground mt-0.5 leading-relaxed">
                  แจ้งเตือนสมาชิกเข้าเซิร์ฟจริงและรีวิวใหม่ลงห้องอัตโนมัติ
                </p>
              </div>
            </div>
          </section>

          {/* 3-Step Quick Start */}
          <section className="rounded-2xl p-3.5 cafe-note-surface border border-dashed border-[hsl(var(--cafe-ink-soft))]">
            <p className="text-xs font-bold text-foreground mb-2">เริ่มต้นใช้งานง่ายๆ ใน 3 ขั้นตอน</p>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 text-xs text-foreground/85">
              <div className="flex items-center gap-2">
                <span className="w-5 h-5 rounded-full bg-primary text-primary-foreground text-[11px] font-bold inline-flex items-center justify-center shrink-0">
                  1
                </span>
                <span>กดเชิญบอทคุมะเข้าเซิร์ฟ</span>
              </div>
              <div className="flex items-center gap-2">
                <span className="w-5 h-5 rounded-full bg-primary text-primary-foreground text-[11px] font-bold inline-flex items-center justify-center shrink-0">
                  2
                </span>
                <span>
                  พิมพ์ <code className="px-1.5 py-0.5 rounded bg-background/80 font-mono text-[11px]">/ติดตั้งเกม</code>
                </span>
              </div>
              <div className="flex items-center gap-2">
                <span className="w-5 h-5 rounded-full bg-primary text-primary-foreground text-[11px] font-bold inline-flex items-center justify-center shrink-0">
                  3
                </span>
                <span>บอทสร้างห้องให้ เล่นได้เลย!</span>
              </div>
            </div>
          </section>
        </div>

        {/* Sticky Footer CTA */}
        <div className="px-4 sm:px-6 py-3.5 border-t border-dashed border-[hsl(var(--cafe-ink-soft))] bg-[hsl(var(--cafe-paper-card))] flex flex-wrap items-center justify-between gap-2.5 shrink-0">
          <Link
            to="/kuma-terms"
            onClick={() => onOpenChange(false)}
            className="text-xs text-muted-foreground hover:text-primary underline-offset-2 hover:underline"
          >
            เงื่อนไขการใช้งานบอทคุมะ
          </Link>

          <div className="flex items-center gap-2 ml-auto">
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => onOpenChange(false)}
              className="rounded-full h-10 px-4 text-xs border-[hsl(var(--cafe-ink-soft))] bg-transparent hover:bg-[hsl(var(--cafe-kraft))]/60"
            >
              ปิด
            </Button>
            <Button
              type="button"
              size="sm"
              onClick={handleInvite}
              className="rounded-full h-10 px-5 cafe-sticker-btn bg-primary hover:bg-primary/90 text-primary-foreground font-semibold text-xs sm:text-sm gap-1.5"
            >
              <ExternalLink className="w-4 h-4 shrink-0" />
              <span>เชิญบอทคุมะเข้าเซิร์ฟเวอร์ฟรี</span>
            </Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
