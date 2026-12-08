import React, { useState, useEffect } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from '@/components/ui/dialog';
import { Plus, Ban, Pencil, X } from 'lucide-react';
import { supabase } from '@/integrations/supabase/client';
import { useToast } from '@/hooks/use-toast';
import { useAuth } from '@/lib/auth-context';
import {
  AdminPageSection,
  AdminSearch,
  AdminConfirmDialog,
  AdminSkeleton,
  AdminEmptyState,
} from '@/components/admin/ui';

interface BannedWord {
  id: string;
  word: string;
  created_at: string;
  created_by: string | null;
  profiles?: {
    username: string;
  } | null;
}

export function BannedWordsManagement() {
  const [bannedWords, setBannedWords] = useState<BannedWord[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState('');
  const [dialogOpen, setDialogOpen] = useState(false);
  const [editDialogOpen, setEditDialogOpen] = useState(false);
  const [newWords, setNewWords] = useState('');
  const [editingWord, setEditingWord] = useState<BannedWord | null>(null);
  const [editWordValue, setEditWordValue] = useState('');
  const [deleteTarget, setDeleteTarget] = useState<BannedWord | null>(null);

  const { user } = useAuth();
  const { toast } = useToast();

  const filteredWords = bannedWords.filter((w) =>
    w.word.toLowerCase().includes(searchQuery.toLowerCase())
  );

  useEffect(() => {
    fetchData();
  }, []);

  async function fetchData() {
    try {
      const { data: wordsData, error: wordsError } = await supabase
        .from('banned_name')
        .select(`
          id,
          word,
          created_at,
          created_by,
          profiles:created_by (username)
        `)
        .order('created_at', { ascending: false });

      if (wordsError) throw wordsError;
      setBannedWords((wordsData as any) || []);
    } catch (error) {
      console.error('Error fetching data:', error);
      toast({
        title: 'เกิดข้อผิดพลาด',
        description: 'ไม่สามารถโหลดข้อมูลได้',
        variant: 'destructive',
      });
    } finally {
      setLoading(false);
    }
  }

  async function handleAddWords() {
    if (!newWords.trim()) {
      toast({ title: 'กรุณากรอกชื่อต้องห้าม', variant: 'destructive' });
      return;
    }

    try {
      const words = [...new Set(
        newWords.split(',').map(w => w.trim().toLowerCase()).filter(w => w.length > 0)
      )];

      if (words.length === 0) {
        toast({ title: 'กรุณากรอกชื่อต้องห้าม', variant: 'destructive' });
        return;
      }

      let addedCount = 0;
      let skippedCount = 0;

      for (const word of words) {
        const { error } = await supabase.from('banned_name').insert({
          word,
          created_by: user?.id,
        });
        if (error) { skippedCount++; } else { addedCount++; }
      }

      if (addedCount === 0) {
        toast({ title: 'ชื่อเหล่านี้มีอยู่แล้ว', description: 'ทุกชื่อที่กรอกมีอยู่ในระบบแล้ว', variant: 'destructive' });
        return;
      }

      toast({
        title: 'เพิ่มชื่อต้องห้ามแล้ว',
        description: `เพิ่ม ${addedCount} ชื่อ${skippedCount > 0 ? ` (ข้าม ${skippedCount} ชื่อที่ซ้ำ)` : ''}`,
      });

      setNewWords('');
      setDialogOpen(false);
      fetchData();
    } catch (error) {
      toast({ title: 'เกิดข้อผิดพลาด', description: 'ไม่สามารถเพิ่มชื่อต้องห้ามได้', variant: 'destructive' });
    }
  }

  function openEditDialog(word: BannedWord) {
    setEditingWord(word);
    setEditWordValue(word.word);
    setEditDialogOpen(true);
  }

  async function handleEditWord() {
    if (!editingWord || !editWordValue.trim()) {
      toast({ title: 'กรุณากรอกชื่อต้องห้าม', variant: 'destructive' });
      return;
    }

    try {
      const { error } = await supabase
        .from('banned_name')
        .update({
          word: editWordValue.trim().toLowerCase(),
        })
        .eq('id', editingWord.id);

      if (error) throw error;

      toast({ title: 'แก้ไขชื่อต้องห้ามแล้ว', description: `"${editWordValue}" ถูกแก้ไขเรียบร้อยแล้ว` });
      setEditDialogOpen(false);
      fetchData();
    } catch (error) {
      toast({ title: 'เกิดข้อผิดพลาด', description: 'ไม่สามารถแก้ไขชื่อต้องห้ามได้', variant: 'destructive' });
    }
  }

  async function handleDeleteWord() {
    if (!deleteTarget) return;
    try {
      const { error } = await supabase.from('banned_name').delete().eq('id', deleteTarget.id);
      if (error) throw error;
      setBannedWords(bannedWords.filter((w) => w.id !== deleteTarget.id));
      toast({ title: 'ลบชื่อต้องห้ามแล้ว', description: `"${deleteTarget.word}" ถูกลบเรียบร้อยแล้ว` });
      setDeleteTarget(null);
    } catch (error) {
      toast({ title: 'เกิดข้อผิดพลาด', variant: 'destructive' });
    }
  }

  return (
    <>
      <AdminPageSection
        title={
          <span className="flex items-center gap-2">
            <span>จัดการชื่อต้องห้าม</span>
            {!loading && (
              <span className="text-xs font-normal text-[var(--admin-text-muted)]">
                ({bannedWords.length} ชื่อ)
              </span>
            )}
          </span>
        }
        description="รายชื่อคำหรือข้อความที่ไม่อนุญาตให้ใช้เป็นชื่อผู้ใช้บนหน้าต่างระบบ"
        icon={Ban}
        actions={
          <div className="flex items-center gap-2 flex-wrap sm:flex-nowrap">
            <AdminSearch
              value={searchQuery}
              onChange={setSearchQuery}
              placeholder="ค้นหาชื่อ..."
              className="w-full sm:w-56"
            />
            <Button
              onClick={() => setDialogOpen(true)}
              className="h-9 gap-1.5 shrink-0 rounded-[var(--admin-radius-control)]"
            >
              <Plus className="w-4 h-4" />
              เพิ่มชื่อต้องห้าม
            </Button>
          </div>
        }
      >
        {loading ? (
          <div className="flex flex-wrap gap-2.5 p-4 rounded-[var(--admin-radius-card)] bg-[var(--admin-surface-subtle)] border border-[var(--admin-border-subtle)]">
            {Array.from({ length: 12 }).map((_, i) => (
              <AdminSkeleton key={i} className="h-8 w-24 rounded-full" />
            ))}
          </div>
        ) : filteredWords.length === 0 ? (
          <AdminEmptyState
            icon={Ban}
            title={searchQuery ? 'ไม่พบชื่อที่ค้นหา' : 'ยังไม่มีรายชื่อต้องห้ามในระบบ'}
            description={searchQuery ? 'ลองเปลี่ยนคำค้นหา' : 'กด "เพิ่มชื่อต้องห้าม" เพื่อเพิ่มคำแรก'}
          />
        ) : (
          <div className="space-y-4">
            <div className="flex flex-wrap gap-2.5 p-4 rounded-[var(--admin-radius-card)] bg-[var(--admin-surface-subtle)] border border-[var(--admin-border-subtle)]">
              {filteredWords.map((word) => {
                const creator = word.profiles?.username || 'ระบบ';
                const createdDate = new Date(word.created_at).toLocaleDateString('th-TH', {
                  day: 'numeric',
                  month: 'short',
                  year: '2-digit',
                });
                const tooltipText = `เพิ่มโดย: ${creator} เมื่อ: ${createdDate}`;

                return (
                  <div
                    key={word.id}
                    title={tooltipText}
                    className="group/chip inline-flex items-center gap-2 px-3 py-1.5 rounded-full bg-[var(--admin-surface-card)] border border-[var(--admin-border-default)] shadow-xs hover:border-[var(--admin-status-danger-border)] hover:bg-[var(--admin-status-danger-bg)] transition-all cursor-help"
                  >
                    <span className="text-sm font-medium text-[var(--admin-text-primary)]">
                      {word.word}
                    </span>

                    {/* Actions — accessible on hover, focus, and touch devices */}
                    <div className="flex items-center gap-1 opacity-70 sm:opacity-0 sm:group-hover/chip:opacity-100 group-focus-within/chip:opacity-100 transition-opacity ml-1">
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          openEditDialog(word);
                        }}
                        className="w-6 h-6 flex items-center justify-center rounded-full text-[var(--admin-text-muted)] hover:text-[var(--admin-text-primary)] hover:bg-[var(--admin-surface-hover)] focus-visible:ring-1 focus-visible:ring-[var(--admin-accent-primary)] focus-visible:outline-none transition-colors cursor-pointer"
                        title="แก้ไขชื่อต้องห้าม"
                        aria-label={`แก้ไขชื่อต้องห้าม ${word.word}`}
                      >
                        <Pencil className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          setDeleteTarget(word);
                        }}
                        className="w-6 h-6 flex items-center justify-center rounded-full text-[var(--admin-text-muted)] hover:text-[var(--admin-status-danger-text)] hover:bg-[var(--admin-status-danger-bg)] focus-visible:ring-1 focus-visible:ring-[var(--admin-status-danger-text)] focus-visible:outline-none transition-colors cursor-pointer"
                        title="ลบชื่อต้องห้าม"
                        aria-label={`ลบชื่อต้องห้าม ${word.word}`}
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}
      </AdminPageSection>

      {/* Add Words Dialog */}
      <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
        <DialogContent className="sm:max-w-[425px] rounded-[var(--admin-radius-modal)] border-[var(--admin-border-default)] bg-[var(--admin-surface-card)] text-[var(--admin-text-primary)]">
          <DialogHeader>
            <DialogTitle className="text-[var(--admin-text-primary)] font-bold">เพิ่มชื่อต้องห้าม</DialogTitle>
            <DialogDescription className="text-xs text-[var(--admin-text-muted)]">
              ระบุชื่อที่ต้องการห้ามใช้ในระบบ สามารถเพิ่มหลายชื่อได้โดยคั่นด้วยเครื่องหมายจุลภาค (,)
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-4 py-4">
            <div className="space-y-2">
              <Label htmlFor="words-input" className="text-xs text-[var(--admin-text-secondary)]">รายชื่อต้องห้าม</Label>
              <Input
                id="words-input"
                placeholder="ตัวอย่าง: แอดมิน, สตาฟ, admin, staff"
                value={newWords}
                onChange={(e) => setNewWords(e.target.value)}
                className="h-9 rounded-[var(--admin-radius-control)] border-[var(--admin-border-default)] bg-[var(--admin-surface-input)] text-[var(--admin-text-primary)]"
              />
              <p className="text-xs text-[var(--admin-text-muted)]">
                💡 คำแนะนำ: คั่นแต่ละชื่อด้วยจุลภาค เช่น "แอดมิน, ผู้ดูแล"
              </p>
            </div>
          </div>
          <DialogFooter className="gap-2">
            <Button variant="outline" onClick={() => setDialogOpen(false)} className="h-9 rounded-[var(--admin-radius-control)] border-[var(--admin-border-default)]">
              ยกเลิก
            </Button>
            <Button
              onClick={handleAddWords}
              className="h-9 rounded-[var(--admin-radius-control)]"
            >
              เพิ่มรายชื่อ
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Edit Word Dialog */}
      <Dialog open={editDialogOpen} onOpenChange={setEditDialogOpen}>
        <DialogContent className="sm:max-w-[425px] rounded-[var(--admin-radius-modal)] border-[var(--admin-border-default)] bg-[var(--admin-surface-card)] text-[var(--admin-text-primary)]">
          <DialogHeader>
            <DialogTitle className="text-[var(--admin-text-primary)] font-bold">แก้ไขชื่อต้องห้าม</DialogTitle>
            <DialogDescription className="text-xs text-[var(--admin-text-muted)]">แก้ไขชื่อผู้ใช้ที่ไม่ผ่านการยินยอม</DialogDescription>
          </DialogHeader>
          <div className="space-y-4 py-4">
            <div className="space-y-2">
              <Label htmlFor="edit-word-input" className="text-xs text-[var(--admin-text-secondary)]">ชื่อต้องห้าม</Label>
              <Input
                id="edit-word-input"
                placeholder="กรอกชื่อต้องห้าม..."
                value={editWordValue}
                onChange={(e) => setEditWordValue(e.target.value)}
                className="h-9 rounded-[var(--admin-radius-control)] border-[var(--admin-border-default)] bg-[var(--admin-surface-input)] text-[var(--admin-text-primary)]"
              />
            </div>
          </div>
          <DialogFooter className="gap-2">
            <Button variant="outline" onClick={() => setEditDialogOpen(false)} className="h-9 rounded-[var(--admin-radius-control)] border-[var(--admin-border-default)]">
              ยกเลิก
            </Button>
            <Button
              onClick={handleEditWord}
              className="h-9 rounded-[var(--admin-radius-control)]"
            >
              บันทึกการแก้ไข
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Delete Confirmation Dialog */}
      <AdminConfirmDialog
        open={!!deleteTarget}
        onOpenChange={(open) => !open && setDeleteTarget(null)}
        title="ยืนยันการลบชื่อต้องห้าม"
        description={
          <span>
            คุณต้องการลบชื่อต้องห้าม{' '}
            <span className="font-semibold text-[var(--admin-status-danger-text)]">"{deleteTarget?.word}"</span>{' '}
            ออกจากระบบใช่หรือไม่? เมื่อลบแล้วคำนี้จะไม่ถูกกรองในระบบอีกต่อไป
          </span>
        }
        confirmLabel="ยืนยันการลบ"
        cancelLabel="ยกเลิก"
        variant="destructive"
        onConfirm={handleDeleteWord}
      />
    </>
  );
}
