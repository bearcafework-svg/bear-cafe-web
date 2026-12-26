import React, { useMemo, useRef, useState } from 'react';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { AdminStatusBadge } from '@/components/admin/ui';
import {
  Upload,
  Copy,
  Download,
  Sparkles,
  CheckCircle2,
  AlertCircle,
  FileJson,
  Loader2,
} from 'lucide-react';
import { toast } from 'sonner';
import { supabase } from '@/integrations/supabase/client';
import { getEdgeFunctionErrorMessage } from '@/lib/edge-error';
import {
  buildExamAiPromptTemplate,
  SAMPLE_EXAM_JSON_STRING,
  validateExamJson,
  type ExamJsonImportMode,
} from '@/lib/exam-json-template';

export interface SimpleExamSetOption {
  id: string;
  title: string;
}

interface ExamJsonImportDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  existingSets: SimpleExamSetOption[];
  defaultTargetSetId?: string | null;
  onImported: (createdSetId?: string) => void;
}

const controlInputClass =
  'h-9 rounded-[var(--admin-radius-control)] border-[var(--admin-border-default)] bg-[var(--admin-surface-card)] text-[var(--admin-text-body)]';

const outlineBtnClass =
  'h-9 rounded-[var(--admin-radius-control)] border-[var(--admin-border-default)] bg-[var(--admin-surface-card)] text-[var(--admin-text-body)] hover:bg-[var(--admin-surface-subtle)]';

export function ExamJsonImportDialog({
  open,
  onOpenChange,
  existingSets,
  defaultTargetSetId,
  onImported,
}: ExamJsonImportDialogProps) {
  const [activeTab, setActiveTab] = useState<'import' | 'template'>('import');
  const [mode, setMode] = useState<ExamJsonImportMode>(
    defaultTargetSetId ? 'append_questions' : 'new_set',
  );
  const [targetSetId, setTargetSetId] = useState<string>(defaultTargetSetId || '');
  const [rawJson, setRawJson] = useState<string>('');
  const [submitting, setSubmitting] = useState(false);

  const [promptTopic, setPromptTopic] = useState('กฎและมารยาทคอมมูนิตี้ Bear Café');
  const [promptCount, setPromptCount] = useState('10');

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const dialogContentRef = useRef<HTMLDivElement | null>(null);

  const copyTextReliably = async (text: string): Promise<boolean> => {
    try {
      if (navigator.clipboard && window.isSecureContext && document.hasFocus()) {
        await navigator.clipboard.writeText(text);
        return true;
      }
    } catch {
      // Fall through to execCommand fallback
    }

    try {
      const container = dialogContentRef.current || document.body;
      const textarea = document.createElement('textarea');
      textarea.value = text;
      textarea.setAttribute('readonly', '');
      textarea.style.position = 'fixed';
      textarea.style.top = '0';
      textarea.style.left = '0';
      textarea.style.opacity = '0';
      container.appendChild(textarea);
      textarea.focus();
      textarea.select();
      textarea.setSelectionRange(0, text.length);
      const ok = document.execCommand('copy');
      container.removeChild(textarea);
      return ok;
    } catch {
      return false;
    }
  };

  const aiPromptText = useMemo(() => {
    const parsedCount = Math.max(1, Math.min(100, Number(promptCount) || 10));
    return buildExamAiPromptTemplate(promptTopic.trim() || '[ระบุหัวข้อ]', parsedCount);
  }, [promptTopic, promptCount]);

  const validation = useMemo(() => {
    if (!rawJson.trim()) return null;
    return validateExamJson(rawJson, mode);
  }, [rawJson, mode]);

  const handleCopyPrompt = async () => {
    const ok = await copyTextReliably(aiPromptText);
    if (ok) {
      toast.success('คัดลอกแม่แบบสำหรับ AI แล้ว');
    } else {
      toast.error('คัดลอกอัตโนมัติไม่ได้ กรุณาคลิกในกล่องข้อความแล้วกด Ctrl+A และ Ctrl+C');
    }
  };

  const handleCopySampleJson = async () => {
    const ok = await copyTextReliably(SAMPLE_EXAM_JSON_STRING);
    if (ok) {
      toast.success('คัดลอกตัวอย่าง JSON แล้ว');
    } else {
      toast.error('ไม่สามารถคัดลอกได้ กรุณาเลือกข้อความแล้วกด Ctrl+C');
    }
  };

  const handleDownloadSample = () => {
    const blob = new Blob([SAMPLE_EXAM_JSON_STRING], { type: 'application/json;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'bear-cafe-exam-template.json';
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 2 * 1024 * 1024) {
      toast.error('ไฟล์ใหญ่เกิน 2MB');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      setRawJson(String(reader.result ?? ''));
      toast.success(`อ่านไฟล์ ${file.name} แล้ว`);
    };
    reader.onerror = () => {
      toast.error('ไม่สามารถอ่านไฟล์ได้');
    };
    reader.readAsText(file, 'utf-8');
    e.target.value = '';
  };

  const handleImport = async () => {
    if (!validation?.valid) {
      toast.error('กรุณาแก้ไขข้อผิดพลาดใน JSON ก่อนนำเข้า');
      return;
    }
    if (mode === 'append_questions' && !targetSetId) {
      toast.error('กรุณาเลือกชุดข้อสอบปลายทาง');
      return;
    }

    setSubmitting(true);
    try {
      const payload =
        mode === 'new_set' && validation.parsedSet
          ? {
              action: 'admin_import_json',
              mode: 'new_set',
              ...validation.parsedSet,
            }
          : {
              action: 'admin_import_json',
              mode: 'append_questions',
              exam_set_id: targetSetId,
              questions: validation.parsedQuestions ?? [],
            };

      const { data, error } = await supabase.functions.invoke('exam-api', { body: payload });
      if (error) {
        const msg = await getEdgeFunctionErrorMessage(error, 'นำเข้า JSON ไม่สำเร็จ');
        toast.error(msg);
        return;
      }
      if (data?.error) {
        toast.error(data.error);
        return;
      }

      toast.success(`นำเข้าคำถามแล้ว ${data?.imported_count ?? 0} ข้อ`);
      setRawJson('');
      onOpenChange(false);
      onImported(data?.set?.id);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'เกิดข้อผิดพลาดในการนำเข้า');
    } finally {
      setSubmitting(false);
    }
  };

  const previewQuestions =
    mode === 'new_set'
      ? validation?.parsedSet?.questions ?? []
      : validation?.parsedQuestions ?? [];

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        ref={dialogContentRef}
        className="max-w-3xl max-h-[90vh] overflow-y-auto rounded-[var(--admin-radius-modal)] border-[var(--admin-border-default)] bg-[var(--admin-surface-section)]"
      >
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2 text-[var(--admin-text-heading)]">
            <FileJson className="w-5 h-5 text-[var(--admin-accent-amber)]" />
            นำเข้าข้อสอบจาก JSON
          </DialogTitle>
          <DialogDescription className="text-[var(--admin-text-muted)]">
            คัดลอกแม่แบบไปให้ AI ช่วยออกข้อสอบ แล้วนำไฟล์หรือข้อความ JSON มาวางที่นี่
          </DialogDescription>
        </DialogHeader>

        <Tabs value={activeTab} onValueChange={(v) => setActiveTab(v as 'import' | 'template')}>
          <TabsList className="grid w-full grid-cols-2 h-auto gap-1 p-1 rounded-[var(--admin-radius-control)] bg-[var(--admin-surface-subtle)] border border-[var(--admin-border-subtle)]">
            <TabsTrigger
              value="import"
              className="gap-1.5 py-2 text-xs sm:text-sm font-medium rounded-[10px] text-[var(--admin-text-muted)] data-[state=active]:bg-[var(--admin-surface-card)] data-[state=active]:text-[var(--admin-text-heading)]"
            >
              <Upload className="w-4 h-4" />
              วาง / อัปโหลด JSON
            </TabsTrigger>
            <TabsTrigger
              value="template"
              className="gap-1.5 py-2 text-xs sm:text-sm font-medium rounded-[10px] text-[var(--admin-text-muted)] data-[state=active]:bg-[var(--admin-surface-card)] data-[state=active]:text-[var(--admin-text-heading)]"
            >
              <Sparkles className="w-4 h-4" />
              แม่แบบสำหรับ AI
            </TabsTrigger>
          </TabsList>

          {/* TAB 1: IMPORT JSON */}
          <TabsContent value="import" className="space-y-4 pt-3">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label className="text-xs font-semibold text-[var(--admin-text-muted)]">รูปแบบการนำเข้า</Label>
                <Select value={mode} onValueChange={(v) => setMode(v as ExamJsonImportMode)}>
                  <SelectTrigger className={controlInputClass}>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="new_set">สร้างชุดข้อสอบใหม่ทั้งชุด</SelectItem>
                    <SelectItem value="append_questions" disabled={existingSets.length === 0}>
                      เพิ่มคำถามเข้าชุดข้อสอบเดิม
                    </SelectItem>
                  </SelectContent>
                </Select>
              </div>

              {mode === 'append_questions' && (
                <div className="space-y-1.5">
                  <Label className="text-xs font-semibold text-[var(--admin-text-muted)]">ชุดข้อสอบปลายทาง</Label>
                  <Select value={targetSetId} onValueChange={setTargetSetId}>
                    <SelectTrigger className={controlInputClass}>
                      <SelectValue placeholder="เลือกชุดข้อสอบ..." />
                    </SelectTrigger>
                    <SelectContent>
                      {existingSets.map((s) => (
                        <SelectItem key={s.id} value={s.id}>
                          {s.title}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <input
                ref={fileInputRef}
                type="file"
                accept=".json,application/json"
                className="hidden"
                onChange={handleFileUpload}
              />
              <Button
                type="button"
                variant="outline"
                size="sm"
                className={outlineBtnClass}
                onClick={() => fileInputRef.current?.click()}
              >
                <Upload className="w-4 h-4 mr-1.5" />
                เลือกไฟล์ .json
              </Button>
              <Button
                type="button"
                variant="ghost"
                size="sm"
                className="h-9 rounded-[var(--admin-radius-control)] text-xs"
                onClick={() => setRawJson(SAMPLE_EXAM_JSON_STRING)}
              >
                ใส่ตัวอย่าง JSON
              </Button>
              <Button
                type="button"
                variant="ghost"
                size="sm"
                className="h-9 rounded-[var(--admin-radius-control)] text-xs"
                onClick={() => setActiveTab('template')}
              >
                <Sparkles className="w-4 h-4 mr-1.5 text-[var(--admin-accent-amber)]" />
                ดูแม่แบบสำหรับ AI
              </Button>
            </div>

            <div className="space-y-1.5">
              <Label className="text-xs font-semibold text-[var(--admin-text-muted)]">ข้อความ JSON</Label>
              <Textarea
                value={rawJson}
                onChange={(e) => setRawJson(e.target.value)}
                rows={9}
                placeholder='วาง JSON ที่นี่ (รองรับทั้งแบบมี ```json ... ``` ครอบอยู่)'
                className="font-mono text-xs rounded-[var(--admin-radius-control)] border-[var(--admin-border-default)] bg-[var(--admin-surface-card)]"
              />
            </div>

            {validation && !validation.valid && (
              <div className="rounded-[var(--admin-radius-control)] border border-[var(--admin-status-danger-border)] bg-[var(--admin-status-danger-bg)] p-3.5 space-y-1.5">
                <div className="flex items-center gap-2 text-sm font-semibold text-[var(--admin-status-danger)]">
                  <AlertCircle className="w-4 h-4 shrink-0" />
                  พบข้อผิดพลาด ({validation.errors.length} รายการ)
                </div>
                <ul className="list-disc pl-5 text-xs text-[var(--admin-status-danger)] space-y-1 max-h-36 overflow-y-auto">
                  {validation.errors.map((err, i) => (
                    <li key={i}>{err}</li>
                  ))}
                </ul>
              </div>
            )}

            {validation?.valid && (
              <div className="rounded-[var(--admin-radius-control)] border border-[var(--admin-status-success-border)] bg-[var(--admin-status-success-bg)] p-3.5 space-y-2.5">
                <div className="flex items-center justify-between flex-wrap gap-2">
                  <div className="flex items-center gap-2 text-sm font-semibold text-[var(--admin-status-success)]">
                    <CheckCircle2 className="w-4 h-4 shrink-0" />
                    พร้อมนำเข้า ({previewQuestions.length} ข้อ)
                  </div>
                  {mode === 'new_set' && validation.parsedSet && (
                    <div className="flex flex-wrap gap-1.5">
                      <AdminStatusBadge variant="neutral" size="sm" showDefaultIcon={false}>
                        {validation.parsedSet.title}
                      </AdminStatusBadge>
                      <AdminStatusBadge variant="neutral" size="sm" showDefaultIcon={false}>
                        {validation.parsedSet.time_limit_minutes
                          ? `${validation.parsedSet.time_limit_minutes} นาที`
                          : 'ไม่จำกัดเวลา'}
                      </AdminStatusBadge>
                      <AdminStatusBadge variant="warning" size="sm" showDefaultIcon={false}>
                        ผ่าน {validation.parsedSet.pass_percentage ?? 70}%
                      </AdminStatusBadge>
                    </div>
                  )}
                </div>

                <div className="space-y-2 max-h-48 overflow-y-auto pr-1">
                  {previewQuestions.slice(0, 3).map((q, idx) => (
                    <div
                      key={idx}
                      className="rounded-[var(--admin-radius-control)] bg-[var(--admin-surface-card)] border border-[var(--admin-border-subtle)] p-2.5 text-xs space-y-1.5"
                    >
                      <p className="font-semibold text-[var(--admin-text-body)]">
                        {idx + 1}. {q.question_text}
                      </p>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-1">
                        {q.choices.map((c, cIdx) => (
                          <div
                            key={cIdx}
                            className={`px-2 py-1 rounded border text-[11px] ${
                              cIdx === q.correct_index
                                ? 'border-[var(--admin-status-success-border)] bg-[var(--admin-status-success-bg)] text-[var(--admin-status-success)] font-semibold'
                                : 'border-[var(--admin-border-subtle)] text-[var(--admin-text-muted)]'
                            }`}
                          >
                            {['A', 'B', 'C', 'D'][cIdx]}. {c}
                            {cIdx === q.correct_index ? ' ✓' : ''}
                          </div>
                        ))}
                      </div>
                    </div>
                  ))}
                  {previewQuestions.length > 3 && (
                    <p className="text-[11px] text-[var(--admin-text-muted)] text-center">
                      ...และอีก {previewQuestions.length - 3} ข้อ
                    </p>
                  )}
                </div>
              </div>
            )}
          </TabsContent>

          {/* TAB 2: AI PROMPT TEMPLATE */}
          <TabsContent value="template" className="space-y-4 pt-3">
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div className="sm:col-span-2 space-y-1.5">
                <Label className="text-xs font-semibold text-[var(--admin-text-muted)]">หัวข้อข้อสอบ</Label>
                <Input
                  value={promptTopic}
                  onChange={(e) => setPromptTopic(e.target.value)}
                  placeholder="เช่น กฎการดูแลห้องเสียง, มารยาททีมงาน"
                  className={controlInputClass}
                />
              </div>
              <div className="space-y-1.5">
                <Label className="text-xs font-semibold text-[var(--admin-text-muted)]">จำนวนข้อ</Label>
                <Input
                  type="number"
                  min={1}
                  max={100}
                  value={promptCount}
                  onChange={(e) => setPromptCount(e.target.value)}
                  className={controlInputClass}
                />
              </div>
            </div>

            <div className="flex flex-wrap gap-2">
              <Button
                type="button"
                size="sm"
                className="h-9 rounded-[var(--admin-radius-control)]"
                onClick={handleCopyPrompt}
              >
                <Copy className="w-4 h-4 mr-1.5" />
                คัดลอกแม่แบบสำหรับ AI
              </Button>
              <Button
                type="button"
                size="sm"
                variant="outline"
                className={outlineBtnClass}
                onClick={handleCopySampleJson}
              >
                <Copy className="w-4 h-4 mr-1.5" />
                คัดลอกตัวอย่าง JSON
              </Button>
              <Button
                type="button"
                size="sm"
                variant="outline"
                className={outlineBtnClass}
                onClick={handleDownloadSample}
              >
                <Download className="w-4 h-4 mr-1.5" />
                ดาวน์โหลดไฟล์ตัวอย่าง
              </Button>
            </div>

            <div className="space-y-1.5">
              <Label className="text-xs font-semibold text-[var(--admin-text-muted)]">
                ข้อความสำหรับนำไปวางใน ChatGPT / Gemini / Claude
              </Label>
              <Textarea
                readOnly
                value={aiPromptText}
                rows={12}
                className="font-mono text-xs rounded-[var(--admin-radius-control)] border-[var(--admin-border-default)] bg-[var(--admin-surface-subtle)]/50"
              />
            </div>

            <div className="rounded-[var(--admin-radius-control)] border border-[var(--admin-border-subtle)] bg-[var(--admin-surface-subtle)]/40 p-3 text-xs text-[var(--admin-text-muted)] space-y-1">
              <p className="font-semibold text-[var(--admin-text-body)]">โครงสร้างที่รองรับ:</p>
              <p>• <code>choices</code> ต้องมีครบ 4 ตัวเลือกเสมอ</p>
              <p>• <code>correct_index</code> ใช้เลข 0–3 (0 = ข้อ A, 1 = ข้อ B, 2 = ข้อ C, 3 = ข้อ D)</p>
              <p>• <code>time_limit_minutes</code> ใส่จำนวนนาที หรือ <code>null</code> หากไม่จำกัดเวลา</p>
            </div>
          </TabsContent>
        </Tabs>

        <DialogFooter>
          <Button type="button" variant="outline" className={outlineBtnClass} onClick={() => onOpenChange(false)}>
            ปิด
          </Button>
          {activeTab === 'import' && (
            <Button
              type="button"
              className="h-9 rounded-[var(--admin-radius-control)]"
              disabled={!validation?.valid || submitting || (mode === 'append_questions' && !targetSetId)}
              onClick={handleImport}
            >
              {submitting && <Loader2 className="w-4 h-4 mr-2 animate-spin" />}
              ยืนยันนำเข้า ({previewQuestions.length} ข้อ)
            </Button>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
