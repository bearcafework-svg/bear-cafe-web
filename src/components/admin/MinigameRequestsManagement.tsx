import React, { useState, useEffect, useCallback, useMemo } from 'react';
import { Card, CardContent } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter, DialogDescription } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import {
  AdminPageSection,
  AdminStatusBadge,
  AdminEmptyState,
  AdminSkeletonRows,
} from '@/components/admin/ui';
import { supabase } from '@/integrations/supabase/client';
import { useToast } from '@/hooks/use-toast';
import { useAuth } from '@/lib/auth-context';
import { cn } from '@/lib/utils';
import { MINIGAME_CONFIGS } from './MinigamesManagement';
import {
  Gamepad2, CheckCircle2, XCircle, Clock, AlertTriangle, Trash2, Edit3, Plus,
  RefreshCw, CheckSquare, Square, ArrowRight, User, ShieldCheck, ShieldAlert
} from 'lucide-react';

export interface MinigameChangeRequest {
  id: string;
  question_id: number | null;
  action_type: 'create' | 'update' | 'delete';
  game_id: number;
  new_data: {
    word_or_question?: string;
    answer?: string;
    category?: string;
    hints?: string[];
    options?: string[];
    difficulty?: 'easy' | 'medium' | 'hard' | null;
    is_active?: boolean;
  };
  old_data?: {
    word_or_question?: string;
    answer?: string;
    category?: string;
    hints?: string[];
    options?: string[];
    difficulty?: 'easy' | 'medium' | 'hard' | null;
    is_active?: boolean;
  } | null;
  requested_by: string;
  requested_by_name: string | null;
  status: 'pending' | 'approved' | 'rejected';
  approved_by?: string | null;
  approved_at?: string | null;
  rejected_by?: string | null;
  rejected_at?: string | null;
  rejection_reason?: string | null;
  created_at: string;
  updated_at: string;
}

interface MinigameRequestsManagementProps {
  onPendingCountChange?: (count: number) => void;
}

export function MinigameRequestsManagement({ onPendingCountChange }: MinigameRequestsManagementProps) {
  const { user } = useAuth();
  const { toast } = useToast();

  const [requests, setRequests] = useState<MinigameChangeRequest[]>([]);
  const [loading, setLoading] = useState(true);
  const [filterStatus, setFilterStatus] = useState<string>('pending');
  const [filterGame, setFilterGame] = useState<string>('all');
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [processing, setProcessing] = useState(false);

  // Rejection Dialog state
  const [rejectDialogTarget, setRejectDialogTarget] = useState<string[] | null>(null);
  const [rejectionReason, setRejectionReason] = useState('');

  const fetchRequests = useCallback(async () => {
    setLoading(true);
    try {
      const { data, error } = await (supabase as any)
        .from('minigame_change_requests')
        .select('*')
        .order('created_at', { ascending: false });

      if (error) {
        // If table doesn't exist yet, handle gracefully
        if (error.code === '42P01' || error.code === 'PGRST205') {
          setRequests([]);
          onPendingCountChange?.(0);
          return;
        }
        throw error;
      }

      const list = (data as MinigameChangeRequest[]) || [];
      setRequests(list);

      const pendingCount = list.filter((r) => r.status === 'pending').length;
      onPendingCountChange?.(pendingCount);
    } catch (err: any) {
      console.error('Error fetching minigame change requests:', err);
      toast({
        title: 'เกิดข้อผิดพลาดในการโหลดคำขอมินิเกม',
        description: err.message,
        variant: 'destructive',
      });
    } finally {
      setLoading(false);
    }
  }, [onPendingCountChange, toast]);

  useEffect(() => {
    fetchRequests();
  }, [fetchRequests]);

  // Filter requests
  const filteredRequests = useMemo(() => {
    return requests.filter((r) => {
      if (filterStatus !== 'all' && r.status !== filterStatus) return false;
      if (filterGame !== 'all' && String(r.game_id) !== filterGame) return false;
      return true;
    });
  }, [requests, filterStatus, filterGame]);

  const pendingRequests = useMemo(() => {
    return filteredRequests.filter((r) => r.status === 'pending');
  }, [filteredRequests]);

  const allPendingSelected = useMemo(() => {
    if (pendingRequests.length === 0) return false;
    return pendingRequests.every((r) => selectedIds.has(r.id));
  }, [pendingRequests, selectedIds]);

  // Toggle selection
  const handleToggleSelect = (id: string) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) {
        next.delete(id);
      } else {
        next.add(id);
      }
      return next;
    });
  };

  const handleSelectAllPending = () => {
    if (allPendingSelected) {
      setSelectedIds(new Set());
    } else {
      setSelectedIds(new Set(pendingRequests.map((r) => r.id)));
    }
  };

  // Approval logic (RPC first with JS atomic fallback)
  const handleApproveRequests = async (requestIds: string[]) => {
    if (!user?.is_owner) {
      toast({
        title: 'ไม่มีสิทธิ์ดำเนินการ',
        description: 'เฉพาะเจ้าของร้าน (Owner) เท่านั้นที่มีสิทธิ์อนุมัติคำขอ',
        variant: 'destructive',
      });
      return;
    }

    if (requestIds.length === 0) return;
    setProcessing(true);

    const approverId = user.discord_id || user.id;
    const approverName = user.username || user.discord_username || 'Owner';

    try {
      // 1. Try atomic RPC
      const { data: rpcRes, error: rpcErr } = await (supabase as any).rpc('batch_approve_minigame_requests', {
        _request_ids: requestIds,
        _approver_id: approverId,
        _approver_name: approverName,
      });

      if (!rpcErr) {
        toast({
          title: 'อนุมัติคำขอสำเร็จ 🎉',
          description: `อนุมัติคำขอมินิเกมจำนวน ${rpcRes?.approved_count ?? requestIds.length} รายการ และอัปเดตลงคลังโจทย์เรียบร้อยแล้ว`,
        });
        setSelectedIds(new Set());
        await fetchRequests();
        return;
      }

      // 2. Fallback JS Loop if RPC is not deployed yet
      console.warn('RPC batch_approve_minigame_requests unavailable, using JS fallback:', rpcErr);
      const targetReqs = requests.filter((r) => requestIds.includes(r.id) && r.status === 'pending');

      for (const req of targetReqs) {
        if (req.action_type === 'create') {
          const { data: inserted, error: insErr } = await (supabase as any)
            .from('minigame_questions')
            .insert({
              game_id: req.game_id,
              word_or_question: req.new_data?.word_or_question || '',
              answer: req.new_data?.answer || '',
              category: req.new_data?.category || 'คำทั่วไป',
              hints: req.new_data?.hints || [],
              options: req.new_data?.options || [],
              difficulty: req.new_data?.difficulty || null,
              is_active: req.new_data?.is_active ?? true,
              status: 'approved',
              created_by: req.requested_by,
              created_by_name: req.requested_by_name,
              updated_by: approverId,
              updated_by_name: approverName,
            })
            .select('id')
            .single();

          if (insErr) throw insErr;

          await (supabase as any)
            .from('minigame_change_requests')
            .update({
              status: 'approved',
              question_id: inserted?.id,
              approved_by: approverId,
              approved_at: new Date().toISOString(),
              updated_at: new Date().toISOString(),
            })
            .eq('id', req.id);
        } else if (req.action_type === 'update' && req.question_id) {
          const { error: updErr } = await (supabase as any)
            .from('minigame_questions')
            .update({
              word_or_question: req.new_data?.word_or_question,
              answer: req.new_data?.answer,
              category: req.new_data?.category || 'คำทั่วไป',
              hints: req.new_data?.hints || [],
              options: req.new_data?.options || [],
              difficulty: req.new_data?.difficulty || null,
              status: 'approved',
              pending_request_id: null,
              updated_by: req.requested_by,
              updated_by_name: req.requested_by_name,
              updated_at: new Date().toISOString(),
            })
            .eq('id', req.question_id);

          if (updErr) throw updErr;

          await (supabase as any)
            .from('minigame_change_requests')
            .update({
              status: 'approved',
              approved_by: approverId,
              approved_at: new Date().toISOString(),
              updated_at: new Date().toISOString(),
            })
            .eq('id', req.id);
        } else if (req.action_type === 'delete' && req.question_id) {
          const { error: delErr } = await (supabase as any)
            .from('minigame_questions')
            .delete()
            .eq('id', req.question_id);

          if (delErr) throw delErr;

          await (supabase as any)
            .from('minigame_change_requests')
            .update({
              status: 'approved',
              approved_by: approverId,
              approved_at: new Date().toISOString(),
              updated_at: new Date().toISOString(),
            })
            .eq('id', req.id);
        }
      }

      toast({
        title: 'อนุมัติคำขอสำเร็จ 🎉',
        description: `อนุมัติคำขอมินิเกมจำนวน ${targetReqs.length} รายการ เรียบร้อยแล้วค่ะ`,
      });
      setSelectedIds(new Set());
      await fetchRequests();
    } catch (err: any) {
      console.error('Error approving minigame request:', err);
      toast({
        title: 'เกิดข้อผิดพลาดในการอนุมัติ',
        description: err.message,
        variant: 'destructive',
      });
    } finally {
      setProcessing(false);
    }
  };

  // Rejection logic (RPC first with JS fallback)
  const handleRejectRequests = async (requestIds: string[], reason?: string) => {
    if (!user?.is_owner) {
      toast({
        title: 'ไม่มีสิทธิ์ดำเนินการ',
        description: 'เฉพาะเจ้าของร้าน (Owner) เท่านั้นที่มีสิทธิ์ปฏิเสธคำขอ',
        variant: 'destructive',
      });
      return;
    }

    if (requestIds.length === 0) return;
    setProcessing(true);

    const rejecterId = user.discord_id || user.id;

    try {
      // 1. Try atomic RPC
      const { data: rpcRes, error: rpcErr } = await (supabase as any).rpc('batch_reject_minigame_requests', {
        _request_ids: requestIds,
        _rejecter_id: rejecterId,
        _reason: reason?.trim() || null,
      });

      if (!rpcErr) {
        toast({
          title: 'ปฏิเสธคำขอเรียบร้อยแล้ว',
          description: `ปฏิเสธคำขอจำนวน ${rpcRes?.rejected_count ?? requestIds.length} รายการ`,
        });
        setSelectedIds(new Set());
        setRejectDialogTarget(null);
        setRejectionReason('');
        await fetchRequests();
        return;
      }

      // 2. Fallback JS Loop
      console.warn('RPC batch_reject_minigame_requests unavailable, using JS fallback:', rpcErr);
      const targetReqs = requests.filter((r) => requestIds.includes(r.id) && r.status === 'pending');

      for (const req of targetReqs) {
        if (req.question_id) {
          await (supabase as any)
            .from('minigame_questions')
            .update({
              status: 'approved',
              pending_request_id: null,
            })
            .eq('id', req.question_id);
        }

        await (supabase as any)
          .from('minigame_change_requests')
          .update({
            status: 'rejected',
            rejected_by: rejecterId,
            rejected_at: new Date().toISOString(),
            rejection_reason: reason?.trim() || null,
            updated_at: new Date().toISOString(),
          })
          .eq('id', req.id);
      }

      toast({
        title: 'ปฏิเสธคำขอเรียบร้อยแล้ว',
        description: `ปฏิเสธคำขอจำนวน ${targetReqs.length} รายการ`,
      });
      setSelectedIds(new Set());
      setRejectDialogTarget(null);
      setRejectionReason('');
      await fetchRequests();
    } catch (err: any) {
      console.error('Error rejecting minigame request:', err);
      toast({
        title: 'เกิดข้อผิดพลาดในการปฏิเสธคำขอ',
        description: err.message,
        variant: 'destructive',
      });
    } finally {
      setProcessing(false);
    }
  };

  return (
    <AdminPageSection
      icon={Gamepad2}
      title="คำขอปรับปรุงคลังคำศัพท์มินิเกม"
      description="คำขอเพิ่ม แก้ไข หรือลบคำถามจากทีมงาน สิทธิ์ Owner ตรวจสอบความถูกต้องและอนุมัติเข้าเกมได้ทันที"
      badge={
        pendingRequests.length > 0 ? (
          <AdminStatusBadge variant="warning" size="sm">
            {pendingRequests.length} รออนุมัติ
          </AdminStatusBadge>
        ) : undefined
      }
      actions={
        <div className="flex flex-wrap items-center gap-2 w-full sm:w-auto">
          {/* Status Filter */}
          <Select value={filterStatus} onValueChange={setFilterStatus}>
            <SelectTrigger className="w-36 h-9 text-xs rounded-[var(--admin-radius-control)] border-[var(--admin-border-default)] bg-[var(--admin-surface-card)]">
              <SelectValue placeholder="สถานะคำขอ" />
            </SelectTrigger>
            <SelectContent className="rounded-[var(--admin-radius-card)]">
              <SelectItem value="pending">⏳ รออนุมัติ</SelectItem>
              <SelectItem value="approved">✅ อนุมัติแล้ว</SelectItem>
              <SelectItem value="rejected">❌ ปฏิเสธ</SelectItem>
              <SelectItem value="all">ทั้งหมด</SelectItem>
            </SelectContent>
          </Select>

          {/* Game Filter */}
          <Select value={filterGame} onValueChange={setFilterGame}>
            <SelectTrigger className="w-44 h-9 text-xs rounded-[var(--admin-radius-control)] border-[var(--admin-border-default)] bg-[var(--admin-surface-card)]">
              <SelectValue placeholder="เลือกมินิเกม" />
            </SelectTrigger>
            <SelectContent className="max-h-72 rounded-[var(--admin-radius-card)]">
              <SelectItem value="all">🎮 ทุกมินิเกม</SelectItem>
              {Object.values(MINIGAME_CONFIGS).map((g) => (
                <SelectItem key={g.id} value={String(g.id)}>
                  {g.icon} เกม {g.id}: {g.name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>

          <Button
            size="icon"
            variant="outline"
            className="h-9 w-9 rounded-[var(--admin-radius-control)] border-[var(--admin-border-default)] bg-[var(--admin-surface-card)] hover:bg-[var(--admin-surface-subtle)] shrink-0"
            onClick={fetchRequests}
            title="รีเฟรชคำขอ"
          >
            <RefreshCw className={cn("w-3.5 h-3.5", loading && "animate-spin")} />
          </Button>
        </div>
      }
    >
      <div className="space-y-4">
        {/* Batch Operations Toolbar */}
        {user?.is_owner && pendingRequests.length > 0 && (
          <div className="flex flex-wrap items-center justify-between gap-3 p-3.5 rounded-[var(--admin-radius-card)] bg-[var(--admin-status-warning-bg)] border border-[var(--admin-status-warning-border)]">
            <div className="flex items-center gap-2">
              <Button
                variant="outline"
                size="sm"
                onClick={handleSelectAllPending}
                className="h-8 text-xs font-semibold rounded-[var(--admin-radius-control)] border-[var(--admin-status-warning-border)] gap-1.5 bg-[var(--admin-surface-card)]"
              >
                {allPendingSelected ? <CheckSquare className="w-3.5 h-3.5 text-[var(--admin-status-warning)]" /> : <Square className="w-3.5 h-3.5 text-[var(--admin-text-muted)]" />}
                {allPendingSelected ? 'ยกเลิกการเลือก' : `เลือกทั้งหมด (${pendingRequests.length})`}
              </Button>
              <span className="text-xs text-[var(--admin-text-heading)] font-medium">
                เลือกแล้ว <strong className="font-bold">{selectedIds.size}</strong> รายการ
              </span>
            </div>

            <div className="flex items-center gap-2">
              <Button
                size="sm"
                variant="destructive"
                disabled={selectedIds.size === 0 || processing}
                onClick={() => setRejectDialogTarget(Array.from(selectedIds))}
                className="h-8 text-xs font-bold rounded-[var(--admin-radius-control)] gap-1.5 cursor-pointer shadow-xs"
              >
                <XCircle className="w-3.5 h-3.5" />
                ปฏิเสธที่เลือก ({selectedIds.size})
              </Button>

              <Button
                size="sm"
                disabled={selectedIds.size === 0 || processing}
                onClick={() => handleApproveRequests(Array.from(selectedIds))}
                className="h-8 text-xs font-bold rounded-[var(--admin-radius-control)] gap-1.5 bg-[var(--admin-status-success)] hover:opacity-90 text-white cursor-pointer shadow-xs"
              >
                {processing ? <RefreshCw className="w-3.5 h-3.5 animate-spin" /> : <CheckCircle2 className="w-3.5 h-3.5" />}
                อนุมัติที่เลือก ({selectedIds.size}) ในคลิกเดียว
              </Button>
            </div>
          </div>
        )}

        {/* Requests List */}
        {loading ? (
          <AdminSkeletonRows rows={3} />
        ) : filteredRequests.length === 0 ? (
          <AdminEmptyState
            icon={Gamepad2}
            title="ไม่พบรายการคำขอ"
            description={
              filterStatus === 'pending'
                ? 'ไม่มีคำขอที่รออนุมัติในขณะนี้ ทุกอย่างเป็นปัจจุบันแล้ว'
                : 'ไม่พบรายการคำขอตามเงื่อนไขที่เลือก'
            }
          />
        ) : (
          <div className="space-y-3">
            {filteredRequests.map((req) => {
              const gConfig = MINIGAME_CONFIGS[req.game_id];
              const isPending = req.status === 'pending';
              const isSelected = selectedIds.has(req.id);

              const isCreate = req.action_type === 'create';
              const isUpdate = req.action_type === 'update';
              const isDelete = req.action_type === 'delete';

              const cardBorderClass =
                req.status === 'approved'
                  ? 'border-l-[var(--admin-status-success)]'
                  : req.status === 'rejected'
                  ? 'border-l-[var(--admin-status-danger)]'
                  : isCreate
                  ? 'border-l-[var(--admin-status-success)]'
                  : isUpdate
                  ? 'border-l-[var(--admin-status-warning)]'
                  : 'border-l-[var(--admin-status-danger)]';

              return (
                <Card
                  key={req.id}
                  className={cn(
                    "bg-[var(--admin-surface-card)] border border-[var(--admin-border-default)] border-l-4 rounded-[var(--admin-radius-card)] shadow-xs overflow-hidden transition-all",
                    cardBorderClass,
                    isSelected && "ring-2 ring-[var(--admin-accent-amber)]/40 bg-[var(--admin-accent-amber-soft)]/30"
                  )}
                >
                  <CardContent className="p-4 sm:p-5">
                    <div className="flex flex-col md:flex-row items-start justify-between gap-4">
                      {/* Left: Content & Diff */}
                      <div className="flex-1 min-w-0 space-y-3">
                        {/* Badges & Meta row */}
                        <div className="flex flex-wrap items-center gap-2">
                          {user?.is_owner && isPending && (
                            <Checkbox
                              checked={isSelected}
                              onCheckedChange={() => handleToggleSelect(req.id)}
                              className="mr-1 h-4 w-4 rounded border-[var(--admin-border-default)] data-[state=checked]:bg-[var(--admin-accent-amber)]"
                            />
                          )}

                          {/* Action Badge */}
                          <AdminStatusBadge
                            variant={isCreate ? 'success' : isUpdate ? 'warning' : 'danger'}
                            size="sm"
                            icon={
                              isCreate ? <Plus className="w-3 h-3" /> :
                              isUpdate ? <Edit3 className="w-3 h-3" /> :
                              <Trash2 className="w-3 h-3" />
                            }
                          >
                            {isCreate ? 'ขอเพิ่มคำถามใหม่' : isUpdate ? `ขอแก้ไขข้อ #${req.question_id}` : `ขอลบข้อ #${req.question_id}`}
                          </AdminStatusBadge>

                          {/* Game Badge */}
                          <AdminStatusBadge variant="neutral" size="sm">
                            <span>{gConfig?.icon || '🎮'}</span>
                            <span>เกม {req.game_id}: {gConfig?.name || `มินิเกม ${req.game_id}`}</span>
                          </AdminStatusBadge>

                          {/* Status Badge */}
                          <AdminStatusBadge
                            variant={req.status === 'pending' ? 'pending' : req.status === 'approved' ? 'approved' : 'rejected'}
                            size="sm"
                          >
                            {req.status === 'pending' ? 'รออนุมัติ' : req.status === 'approved' ? 'อนุมัติแล้ว' : 'ปฏิเสธ'}
                          </AdminStatusBadge>

                          <span className="text-xs text-[var(--admin-text-muted)] ml-auto">
                            ส่งเมื่อ {new Date(req.created_at).toLocaleString('th-TH')}
                          </span>
                        </div>

                        {/* Diff Box: Before vs After */}
                        {isUpdate && req.old_data && (
                          <div className="grid grid-cols-1 md:grid-cols-2 gap-3 p-3 rounded-[var(--admin-radius-card)] bg-[var(--admin-surface-subtle)] border border-[var(--admin-border-subtle)] text-xs">
                            {/* Old Data */}
                            <div className="space-y-1.5 p-2.5 rounded-[var(--admin-radius-control)] bg-[var(--admin-status-danger-bg)] border border-[var(--admin-status-danger-border)]">
                              <span className="text-xs font-bold text-[var(--admin-status-danger)] uppercase tracking-wider block">
                                ข้อมูลเดิม (Before)
                              </span>
                              <div className="space-y-1">
                                <div>
                                  <span className="text-[var(--admin-text-muted)] text-xs">โจทย์: </span>
                                  <strong className="text-[var(--admin-text-heading)]">{req.old_data.word_or_question}</strong>
                                </div>
                                <div>
                                  <span className="text-[var(--admin-text-muted)] text-xs">เฉลย: </span>
                                  <strong className="text-[var(--admin-status-danger)] font-mono">{req.old_data.answer}</strong>
                                </div>
                                <div>
                                  <span className="text-[var(--admin-text-muted)] text-xs">หมวดหมู่: </span>
                                  <span>{req.old_data.category || 'คำทั่วไป'}</span>
                                </div>
                                {req.old_data.hints && req.old_data.hints.length > 0 && (
                                  <div className="text-xs text-[var(--admin-text-muted)]">
                                    คำใบ้: {req.old_data.hints.join(' | ')}
                                  </div>
                                )}
                              </div>
                            </div>

                            {/* New Data */}
                            <div className="space-y-1.5 p-2.5 rounded-[var(--admin-radius-control)] bg-[var(--admin-status-success-bg)] border border-[var(--admin-status-success-border)]">
                              <span className="text-xs font-bold text-[var(--admin-status-success)] uppercase tracking-wider block">
                                ข้อมูลใหม่ที่ขอแก้ (Proposed After)
                              </span>
                              <div className="space-y-1">
                                <div>
                                  <span className="text-[var(--admin-text-muted)] text-xs">โจทย์: </span>
                                  <strong className="text-[var(--admin-status-success)]">{req.new_data.word_or_question}</strong>
                                </div>
                                <div>
                                  <span className="text-[var(--admin-text-muted)] text-xs">เฉลย: </span>
                                  <strong className="text-[var(--admin-status-success)] font-mono">{req.new_data.answer}</strong>
                                </div>
                                <div>
                                  <span className="text-[var(--admin-text-muted)] text-xs">หมวดหมู่: </span>
                                  <span>{req.new_data.category || 'คำทั่วไป'}</span>
                                </div>
                                {req.new_data.hints && req.new_data.hints.length > 0 && (
                                  <div className="text-xs text-[var(--admin-text-muted)]">
                                    คำใบ้: {req.new_data.hints.join(' | ')}
                                  </div>
                                )}
                              </div>
                            </div>
                          </div>
                        )}

                        {isCreate && (
                          <div className="p-3 rounded-[var(--admin-radius-card)] bg-[var(--admin-status-success-bg)] border border-[var(--admin-status-success-border)] text-xs space-y-1.5">
                            <span className="text-xs font-bold text-[var(--admin-status-success)] uppercase tracking-wider block">
                              คำถามใหม่ที่ขอเพิ่ม
                            </span>
                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                              <div>
                                <span className="text-[var(--admin-text-muted)] text-xs">โจทย์: </span>
                                <strong className="text-[var(--admin-text-heading)]">{req.new_data.word_or_question}</strong>
                              </div>
                              <div>
                                <span className="text-[var(--admin-text-muted)] text-xs">เฉลยคำตอบ: </span>
                                <strong className="text-[var(--admin-status-success)] font-mono">{req.new_data.answer}</strong>
                              </div>
                              <div>
                                <span className="text-[var(--admin-text-muted)] text-xs">หมวดหมู่: </span>
                                <span>{req.new_data.category || 'คำทั่วไป'}</span>
                              </div>
                              {req.new_data.difficulty && (
                                <div>
                                  <span className="text-[var(--admin-text-muted)] text-xs">ความยาก: </span>
                                  <span className="font-semibold">{req.new_data.difficulty}</span>
                                </div>
                              )}
                            </div>
                            {req.new_data.hints && req.new_data.hints.length > 0 && (
                              <div className="text-xs text-[var(--admin-text-muted)] pt-1 border-t border-[var(--admin-status-success-border)]">
                                คำใบ้: {req.new_data.hints.join(' | ')}
                              </div>
                            )}
                          </div>
                        )}

                        {isDelete && (
                          <div className="p-3 rounded-[var(--admin-radius-card)] bg-[var(--admin-status-danger-bg)] border border-[var(--admin-status-danger-border)] text-xs space-y-1.5">
                            <span className="text-xs font-bold text-[var(--admin-status-danger)] uppercase tracking-wider block">
                              ขอลบคำถามข้อ #{req.question_id} ออกจากระบบ
                            </span>
                            {req.old_data && (
                              <div>
                                <span className="text-[var(--admin-text-muted)] text-xs">โจทย์: </span>
                                <strong className="text-[var(--admin-text-heading)]">{req.old_data.word_or_question}</strong>
                                <span className="mx-2 text-[var(--admin-text-muted)]">•</span>
                                <span className="text-[var(--admin-text-muted)] text-xs">เฉลย: </span>
                                <strong className="font-mono">{req.old_data.answer}</strong>
                              </div>
                            )}
                          </div>
                        )}

                        {/* Requester & Audit Details */}
                        <div className="flex flex-wrap items-center gap-3 text-xs text-[var(--admin-text-muted)] pt-1">
                          <span className="flex items-center gap-1.5">
                            <User className="w-3.5 h-3.5 text-[var(--admin-accent-amber)]" />
                            <span>ผู้ส่งคำขอ:</span>
                            <strong className="text-[var(--admin-text-heading)] font-semibold">
                              {req.requested_by_name || req.requested_by || 'Staff'}
                            </strong>
                          </span>

                          {req.approved_by && (
                            <span className="flex items-center gap-1.5 text-[var(--admin-status-success)]">
                              <ShieldCheck className="w-3.5 h-3.5" />
                              <span>อนุมัติโดย: {req.approved_by} ({new Date(req.approved_at || '').toLocaleTimeString('th-TH')})</span>
                            </span>
                          )}

                          {req.rejected_by && (
                            <span className="flex items-center gap-1.5 text-[var(--admin-status-danger)]">
                              <ShieldAlert className="w-3.5 h-3.5" />
                              <span>ปฏิเสธโดย: {req.rejected_by}</span>
                              {req.rejection_reason && <span className="italic">({req.rejection_reason})</span>}
                            </span>
                          )}
                        </div>
                      </div>

                      {/* Right: Action Buttons (Only for Owner when status is pending) */}
                      {user?.is_owner && isPending && (
                        <div className="flex sm:flex-col items-center gap-2 w-full sm:w-auto shrink-0 pt-2 sm:pt-0 border-t sm:border-t-0 border-[var(--admin-border-subtle)]">
                          <Button
                            size="sm"
                            disabled={processing}
                            onClick={() => handleApproveRequests([req.id])}
                            className="flex-1 sm:flex-initial h-8 text-xs font-bold rounded-[var(--admin-radius-control)] gap-1.5 bg-[var(--admin-status-success)] hover:opacity-90 text-white cursor-pointer w-full"
                          >
                            <CheckCircle2 className="w-3.5 h-3.5" />
                            อนุมัติ
                          </Button>

                          <Button
                            size="sm"
                            variant="destructive"
                            disabled={processing}
                            onClick={() => setRejectDialogTarget([req.id])}
                            className="flex-1 sm:flex-initial h-8 text-xs font-bold rounded-[var(--admin-radius-control)] gap-1.5 cursor-pointer w-full"
                          >
                            <XCircle className="w-3.5 h-3.5" />
                            ปฏิเสธ
                          </Button>
                        </div>
                      )}
                    </div>
                  </CardContent>
                </Card>
              );
            })}
          </div>
        )}
      </div>

      {/* Reject Reason Dialog */}
      <Dialog open={!!rejectDialogTarget} onOpenChange={(open) => !open && setRejectDialogTarget(null)}>
        <DialogContent className="rounded-[var(--admin-radius-modal)] border-[var(--admin-border-default)] bg-[var(--admin-surface-section)] max-w-md">
          <DialogHeader>
            <DialogTitle className="text-base font-bold text-[var(--admin-status-danger)] flex items-center gap-2">
              <AlertTriangle className="w-5 h-5" />
              ปฏิเสธคำขอมินิเกม
            </DialogTitle>
            <DialogDescription className="text-xs text-[var(--admin-text-muted)]">
              คุณกำลังจะปฏิเสธคำขอจำนวน {rejectDialogTarget?.length ?? 1} รายการ คำขอที่ถูกปฏิเสธจะไม่ถูกนำไปใช้ในเกม
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-2 py-2">
            <label className="text-xs font-bold text-[var(--admin-text-heading)]">
              เหตุผลการปฏิเสธ (ระบุหรือไม่ก็ได้)
            </label>
            <Input
              value={rejectionReason}
              onChange={(e) => setRejectionReason(e.target.value)}
              placeholder="เช่น ข้อมูลเฉลยไม่ตรง, คำศัพท์ซ้ำซ้อน, กรอกผิดหมวดหมู่"
              className="text-xs rounded-[var(--admin-radius-control)] h-9 border-[var(--admin-border-default)] bg-[var(--admin-surface-card)]"
            />
          </div>

          <DialogFooter className="gap-2">
            <Button
              variant="outline"
              size="sm"
              onClick={() => setRejectDialogTarget(null)}
              className="h-9 rounded-[var(--admin-radius-control)] text-xs border-[var(--admin-border-default)]"
            >
              ยกเลิก
            </Button>
            <Button
              variant="destructive"
              size="sm"
              disabled={processing}
              onClick={() => rejectDialogTarget && handleRejectRequests(rejectDialogTarget, rejectionReason)}
              className="h-9 rounded-[var(--admin-radius-control)] text-xs font-bold gap-1.5"
            >
              ยืนยันการปฏิเสธ
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </AdminPageSection>
  );
}
