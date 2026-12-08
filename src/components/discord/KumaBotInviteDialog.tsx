import React from 'react';
import {
  Dialog,
  DialogContent,
  DialogTitle,
  DialogDescription,
} from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import {
  Bot,
  ExternalLink,
  ArrowRight,
  Headphones,
  Sparkles,
  CheckCircle2,
} from 'lucide-react';

interface KumaBotInviteDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  serverName?: string;
  serverIcon?: string | null;
  discordId?: string | null;
  hasKumaBot?: boolean;
  onContinueToPremium: () => void;
}

export function KumaBotInviteDialog({
  open,
  onOpenChange,
  serverName = 'เซิร์ฟเวอร์ดิสคอร์ด',
  serverIcon = null,
  discordId = null,
  hasKumaBot = false,
  onContinueToPremium,
}: KumaBotInviteDialogProps) {
  const inviteUrl = `https://discord.com/oauth2/authorize?client_id=1538896195253178409&permissions=8&scope=bot%20applications.commands${
    discordId ? `&guild_id=${discordId}` : ''
  }`;

  const handleOpenInvite = () => {
    window.open(inviteUrl, '_blank', 'noopener,noreferrer');
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        className="
          max-w-lg w-[95vw] p-0 overflow-hidden
          bg-[#FFFDF9] dark:bg-[#15110E]
          border border-[#EBDCD0] dark:border-[#2C221D]
          shadow-2xl rounded-3xl
        "
      >
        {/* Header */}
        <div className="relative p-6 pb-5 bg-gradient-to-br from-amber-500/15 via-orange-500/10 to-transparent border-b border-[#EBDCD0]/60 dark:border-[#2C221D]/60">
          <div className="flex items-center gap-3.5 min-w-0">
            {serverIcon ? (
              <img
                src={serverIcon}
                alt={serverName}
                className="w-12 h-12 rounded-2xl object-cover border-2 border-white/80 dark:border-[#2C221D] shadow-md shrink-0"
              />
            ) : (
              <div className="w-12 h-12 rounded-2xl bg-amber-500/20 border border-amber-500/30 flex items-center justify-center text-amber-600 dark:text-amber-400 shrink-0 shadow-xs">
                <Bot className="w-6 h-6" />
              </div>
            )}
            <div className="min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                <Badge className="bg-amber-500/15 text-amber-700 dark:text-amber-300 border border-amber-500/30 text-[11px] font-semibold px-2 py-0.5 rounded-full">
                  ขั้นตอนที่ 1 / 2 • แอดบอทคุมะ
                </Badge>
                {hasKumaBot && (
                  <Badge className="bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border border-emerald-500/30 text-[11px] font-semibold px-2 py-0.5 rounded-full gap-1">
                    <CheckCircle2 className="w-3 h-3" />
                    มีบอทแล้ว
                  </Badge>
                )}
              </div>
              <DialogTitle className="text-base sm:text-lg font-bold text-foreground mt-1 truncate">
                เพิ่มบอทคุมะเข้า {serverName}
              </DialogTitle>
              <DialogDescription className="text-xs text-muted-foreground mt-0.5">
                จำเป็นต้องมีบอทคุมะในเซิร์ฟเวอร์ก่อนจึงจะดึงข้อมูลห้องเสียงแบบสดได้
              </DialogDescription>
            </div>
          </div>
        </div>

        {/* Body */}
        <div className="p-6 space-y-4">
          <div className="rounded-2xl bg-[#FAF5EE] dark:bg-[#1E1815] border border-[#EBDCD0]/80 dark:border-[#2C221D] p-4 space-y-2.5 text-xs">
            <div className="flex items-start gap-2.5">
              <Headphones className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
              <span className="text-foreground/90 leading-relaxed">
                <strong>ซิงค์ห้องเสียงแบบ Real-time:</strong> แสดงจำนวนคนกำลังคุยไมค์และรายชื่อห้องเสียงบนหน้าเว็บ Bear Café
              </span>
            </div>
            <div className="flex items-start gap-2.5">
              <Sparkles className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
              <span className="text-foreground/90 leading-relaxed">
                <strong>ขั้นตอนถัดไป:</strong> หลังแอดบอทแล้ว กดปุ่มด้านล่างเพื่อดูรายละเอียดแพ็กเกจ <strong>Kuma Premium</strong> สำหรับเปิดใช้งานห้องเสียงสด
              </span>
            </div>
          </div>

          <div className="flex flex-col sm:flex-row gap-2.5 pt-1">
            <Button
              type="button"
              onClick={handleOpenInvite}
              className="flex-1 h-10 rounded-2xl bg-[#8C6239] hover:bg-[#734E2C] text-white font-semibold text-xs gap-2"
            >
              <Bot className="w-4 h-4" />
              แอดบอทคุมะเข้าเซิร์ฟเวอร์
              <ExternalLink className="w-3.5 h-3.5 opacity-80" />
            </Button>

            <Button
              type="button"
              variant="outline"
              onClick={() => {
                onOpenChange(false);
                onContinueToPremium();
              }}
              className="flex-1 h-10 rounded-2xl border-amber-500/40 bg-amber-500/10 hover:bg-amber-500/20 text-amber-800 dark:text-amber-300 font-semibold text-xs gap-1.5"
            >
              <span>{hasKumaBot ? 'ไปดูแพ็กเกจ Premium' : 'แอดบอทแล้ว • ถัดไป'}</span>
              <ArrowRight className="w-4 h-4" />
            </Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
