import React, { useState, useEffect } from 'react';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Crown, Sparkles, Loader2, Check, AlertCircle, Link2 } from 'lucide-react';
import { useToast } from '@/hooks/use-toast';
import { supabase } from '@/integrations/supabase/client';

interface EditSlugDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  server: {
    id: string;
    name: string;
    custom_slug?: string | null;
    server_profile?: any;
  } | null;
  onSaved: (serverId: string, newSlug: string | null) => void;
}

export function EditSlugDialog({
  open,
  onOpenChange,
  server,
  onSaved,
}: EditSlugDialogProps) {
  const { toast } = useToast();
  const [slug, setSlug] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    if (server) {
      setSlug(server.custom_slug || '');
      setErrorMsg(null);
    }
  }, [server, open]);

  const handleSlugChange = (val: string) => {
    // Format: lowercase alphanumeric and hyphens only
    const clean = val.toLowerCase().replace(/[^a-z0-9-]/g, '');
    setSlug(clean);

    if (clean.length > 0 && clean.length < 3) {
      setErrorMsg('ชื่อเฉพาะต้องมีความยาวอย่างน้อย 3 ตัวอักษร');
    } else if (clean.length > 30) {
      setErrorMsg('ชื่อเฉพาะต้องไม่เกิน 30 ตัวอักษร');
    } else {
      setErrorMsg(null);
    }
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!server) return;

    const trimmed = slug.trim().toLowerCase();

    // If clearing slug
    if (!trimmed) {
      setSubmitting(true);
      try {
        const nextProfile = {
          ...(server.server_profile || {}),
        };
        delete nextProfile.custom_slug;

        const { error } = await (supabase
          .from('discord_servers' as any)
          .update({
            server_profile: nextProfile,
          })
          .eq('id', server.id)) as any;

        if (error) throw error;

        toast({
          title: 'รีเซ็ตชื่อเฉพาะแล้ว',
          description: 'ลิงก์รีวิวจะกลับไปใช้รหัสเซิร์ฟเวอร์ตามเดิม',
        });
        onSaved(server.id, null);
        onOpenChange(false);
      } catch (err: any) {
        toast({
          title: 'เกิดข้อผิดพลาด',
          description: err.message || 'ไม่สามารถลบชื่อเฉพาะได้',
          variant: 'destructive',
        });
      } finally {
        setSubmitting(false);
      }
      return;
    }

    if (trimmed.length < 3 || trimmed.length > 30) {
      setErrorMsg('ชื่อเฉพาะต้องมีความยาวระหว่าง 3 - 30 ตัวอักษร');
      return;
    }

    setSubmitting(true);
    setErrorMsg(null);

    try {
      // Check duplicate in server_profile->>custom_slug
      const { data: existing, error: checkErr } = await (supabase
        .from('discord_servers' as any)
        .select('id, server_profile')
        .neq('id', server.id)) as any;

      if (checkErr) throw checkErr;
      const isDuplicate = (existing || []).some(
        (s: any) => s.server_profile?.custom_slug?.toLowerCase() === trimmed
      );

      if (isDuplicate) {
        setErrorMsg(`ชื่อ "${trimmed}" มีเซิร์ฟเวอร์อื่นใช้งานแล้ว`);
        setSubmitting(false);
        return;
      }

      // Update server_profile
      const updatedProfile = {
        ...(server.server_profile || {}),
        custom_slug: trimmed,
      };

      const { error: updateErr } = await (supabase
        .from('discord_servers' as any)
        .update({
          server_profile: updatedProfile,
        })
        .eq('id', server.id)) as any;

      if (updateErr) throw updateErr;

      toast({
        title: 'บันทึกชื่อเฉพาะสำเร็จ! 👑',
        description: `ลิงก์รีวิวของคุณคือ: ?review=${trimmed}`,
      });
      onSaved(server.id, trimmed);
      onOpenChange(false);
    } catch (err: any) {
      console.error('Error saving custom slug:', err);
      toast({
        title: 'บันทึกไม่สำเร็จ',
        description: err.message || 'เกิดข้อผิดพลาดในการบันทึกชื่อเฉพาะ',
        variant: 'destructive',
      });
    } finally {
      setSubmitting(false);
    }
  };

  const previewUrl = typeof window !== 'undefined'
    ? `${window.location.origin}/?review=${slug.trim() || (server?.custom_slug || server?.id || 'your-name')}`
    : `https://bearcafe.net/?review=${slug.trim() || 'your-name'}`;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-md w-[95vw] rounded-3xl p-6 bg-[#161210] border border-[#2D2420] text-foreground shadow-2xl">
        <DialogHeader className="space-y-1.5 text-left">
          <div className="flex items-center gap-2">
            <span className="p-1.5 rounded-xl bg-amber-500/15 text-amber-400 border border-amber-500/30">
              <Crown className="w-5 h-5" />
            </span>
            <DialogTitle className="text-lg font-bold text-foreground">
              ตั้งค่าชื่อลิงก์เฉพาะ (Vanity URL)
            </DialogTitle>
          </div>
          <DialogDescription className="text-xs text-muted-foreground leading-relaxed">
            สิทธิพิเศษสำหรับ <span className="text-amber-400 font-medium">Kuma Premium</span> ให้คุณตั้งชื่อต่อท้ายลิงก์รีวิวให้สวยงามและจดจำง่าย
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={handleSave} className="space-y-4 py-2">
          <div className="space-y-1.5">
            <Label htmlFor="slug-input" className="text-xs text-muted-foreground font-medium">
              ชื่อเฉพาะที่ต้องการ (Vanity Slug)
            </Label>
            <div className="relative flex items-center">
              <span className="absolute left-3 text-xs text-muted-foreground select-none font-mono">
                ?review=
              </span>
              <Input
                id="slug-input"
                value={slug}
                onChange={(e) => handleSlugChange(e.target.value)}
                placeholder="my-community"
                className="pl-20 rounded-xl bg-[#201A16] border-[#362B24] text-foreground focus-visible:ring-amber-500 text-sm font-mono"
                maxLength={30}
              />
            </div>
            {errorMsg ? (
              <p className="text-xs text-destructive flex items-center gap-1 mt-1">
                <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                <span>{errorMsg}</span>
              </p>
            ) : (
              <p className="text-[11px] text-muted-foreground/70">
                รองรับตัวอักษรภาษาอังกฤษตัวพิมพ์เล็ก (a-z), ตัวเลข (0-9) และขีดกลาง (-) ยาว 3-30 ตัว
              </p>
            )}
          </div>

          {/* Live Preview Box */}
          <div className="p-3 rounded-2xl bg-[#1C1613] border border-[#2B211B] space-y-1">
            <span className="text-[11px] text-muted-foreground flex items-center gap-1 font-medium">
              <Link2 className="w-3 h-3 text-amber-400" /> ตัวอย่างลิงก์แชร์รีวิว:
            </span>
            <p className="text-xs font-mono text-amber-300/90 break-all select-all">
              {previewUrl}
            </p>
          </div>

          <DialogFooter className="pt-2 flex items-center justify-between gap-2 sm:gap-0">
            {server?.custom_slug && (
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={() => {
                  setSlug('');
                  handleSlugChange('');
                }}
                disabled={submitting}
                className="text-xs text-muted-foreground hover:text-destructive rounded-xl"
              >
                ล้างชื่อเฉพาะ
              </Button>
            )}
            <div className="flex items-center gap-2 ml-auto">
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => onOpenChange(false)}
                disabled={submitting}
                className="rounded-xl border-[#362B24] text-xs"
              >
                ยกเลิก
              </Button>
              <Button
                type="submit"
                size="sm"
                disabled={submitting || !!errorMsg}
                className="rounded-xl bg-amber-500 hover:bg-amber-600 text-stone-950 font-semibold text-xs gap-1.5 shadow-md shadow-amber-500/20"
              >
                {submitting ? (
                  <>
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    <span>กำลังบันทึก...</span>
                  </>
                ) : (
                  <>
                    <Check className="w-3.5 h-3.5" />
                    <span>บันทึกชื่อเฉพาะ</span>
                  </>
                )}
              </Button>
            </div>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
