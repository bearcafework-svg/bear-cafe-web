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
import { Badge } from '@/components/ui/badge';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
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

  // AI prompt customizer inputs
  const [promptTopic, setPromptTopic] = useState('กฎและมารยาทคอมมูนิตี้ Bear Café');
  const [promptCount, setPromptCount] = useState('10');

  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const aiPromptText = useMemo(() => {
    const parsedCount = Math.max(1, Math.min(100, Number(promptCount) || 10));
    return buildExamAiPromptTemplate(promptTopic.trim() || '[ระบุหัวข้อ]', parsedCount);
  }, [promptTopic, promptCount]);

  const validation = useMemo(() => {
    if (!rawJson.trim()) return null;
    return validateExamJson(rawJson, mode);
  }, [rawJson, mode]);

  const handleCopyPrompt = async () => {
    try {
      await navigator.clipboard.writeText(aiPromptText);
      toast.success('คัดลอก Prompt + แม่แบบ JSON สำหรับ AI เรียบร้อยแล้ว');
    } catch {
      toast.error('ไม่สามารถคัดลอกได้ กรุณาเลือกข้อความแล้วกด Ctrl+C');
    }
  };

  const handleCopySampleJson = async () => {
    try {
      await navigator.clipboard.writeText(SAMPLE_EXAM_JSON_STRING);
      toast.success('คัดลอกตัวอย่าง JSON แล้ว');
    } catch {
      toast.error('ไม่สามารถคัดลอกได้');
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
      toast.success(`อ่านไฟล์ ${file.name} เรียบร้อยแล้ว`);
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

      toast.success(`นำเข้าคำถามเรียบร้อย ${data?.imported_count ?? 0} ข้อ`);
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
      <DialogContent className="max-w-3xl max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <FileJson className="w-5 h-5 text-primary" />
            นำเข้าชุดข้อสอบแบบ JSON / แม่แบบ AI
          </DialogTitle>
          <DialogDescription>
            คัดลอกแม่แบบ Prompt ไปให้ AI (ChatGPT / Gemini / Claude) ช่วยออกข้อสอบ แล้วนำไฟล์หรือโค้ด JSON มาอัปโหลดที่นี่ได้ทันที
          </DialogDescription>
        </DialogHeader>

        <Tabs value={activeTab} onValueChange={(v) => setActiveTab(v as 'import' | 'template')}>
          <TabsList className="grid w-full grid-cols-2">
            <TabsTrigger value="import" className="gap-1.5">
              <Upload className="w-4 h-4" />
              อัปโหลด / วาง JSON
            </TabsTrigger>
            <TabsTrigger value="template" className="gap-1.5">
              <Sparkles className="w-4 h-4" />
              แม่แบบ Prompt สำหรับ AI
            </TabsTrigger>
          </TabsList>

          {/* TAB 1: IMPORT JSON */}
          <TabsContent value="import" className="space-y-4 pt-3">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label>โหมดการนำเข้า</Label>
                <Select
                  value={mode}
                  onValueChange={(v) => setMode(v as ExamJsonImportMode)}
                >
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="new_set">สร้างชุดข้อสอบใหม่ทั้งชุด</SelectItem>
                    <SelectItem value="append_questions" disabled={existingSets.length === 0}>
                      เพิ่มคำถามเข้าชุดข้อสอบที่มีอยู่
                    </SelectItem>
                  </SelectContent>
                </Select>
              </div>

              {mode === 'append_questions' && (
                <div className="space-y-1.5">
                  <Label>เลือกชุดข้อสอบปลายทาง</Label>
                  <Select value={targetSetId} onValueChange={setTargetSetId}>
                    <SelectTrigger>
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
                onClick={() => fileInputRef.current?.click()}
              >
                <Upload className="w-4 h-4 mr-1.5" />
                เลือกไฟล์ .json
              </Button>
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={() => setRawJson(SAMPLE_EXAM_JSON_STRING)}
              >
                ใส่ตัวอย่าง JSON
              </Button>
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={() => setActiveTab('template')}
              >
                <Sparkles className="w-4 h-4 mr-1.5 text-amber-500" />
                ดูแม่แบบ AI Prompt
              </Button>
            </div>

            <div className="space-y-1.5">
              <Label>วางโค้ด JSON ที่ได้จาก AI หรือแก้ไขที่นี่</Label>
              <Textarea
                value={rawJson}
                onChange={(e) => setRawJson(e.target.value)}
                rows={9}
                placeholder='วาง JSON ที่นี่ (รองรับทั้งแบบมี ```json ... ``` ครอบอยู่)'
                className="font-mono text-xs"
              />
            </div>

            {/* Validation Status */}
            {validation && !validation.valid && (
              <div className="rounded-xl border border-destructive/40 bg-destructive/10 p-3.5 space-y-1.5">
                <div className="flex items-center gap-2 text-sm font-semibold text-destructive">
                  <AlertCircle className="w-4 h-4 shrink-0" />
                  พบข้อผิดพลาดใน JSON ({validation.errors.length} รายการ)
                </div>
                <ul className="list-disc pl-5 text-xs text-destructive/90 space-y-1 max-h-36 overflow-y-auto">
                  {validation.errors.map((err, i) => (
                    <li key={i}>{err}</li>
                  ))}
                </ul>
              </div>
            )}

            {validation?.valid && (
              <div className="rounded-xl border border-emerald-500/40 bg-emerald-500/10 p-3.5 space-y-2.5">
                <div className="flex items-center justify-between flex-wrap gap-2">
                  <div className="flex items-center gap-2 text-sm font-semibold text-emerald-700 dark:text-emerald-400">
                    <CheckCircle2 className="w-4 h-4 shrink-0" />
                    ตรวจสอบผ่านพร้อมนำเข้า ({previewQuestions.length} ข้อ)
                  </div>
                  {mode === 'new_set' && validation.parsedSet && (
                    <div className="flex flex-wrap gap-1.5">
                      <Badge variant="secondary">{validation.parsedSet.title}</Badge>
                      <Badge variant="outline">
                        {validation.parsedSet.time_limit_minutes
                          ? `${validation.parsedSet.time_limit_minutes} นาที`
                          : 'ไม่จำกัดเวลา'}
                      </Badge>
                      <Badge variant="outline">
                        เกณฑ์ผ่าน {validation.parsedSet.pass_percentage ?? 70}%
                      </Badge>
                    </div>
                  )}
                </div>

                {/* Preview first 3 questions */}
                <div className="space-y-2 max-h-48 overflow-y-auto pr-1">
                  {previewQuestions.slice(0, 3).map((q, idx) => (
                    <div
                      key={idx}
                      className="rounded-lg bg-background/80 border border-border/60 p-2.5 text-xs space-y-1.5"
                    >
                      <p className="font-semibold text-foreground">
                        {idx + 1}. {q.question_text}
                      </p>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-1">
                        {q.choices.map((c, cIdx) => (
                          <div
                            key={cIdx}
                            className={`px-2 py-1 rounded border text-[11px] ${
                              cIdx === q.correct_index
                                ? 'border-emerald-500/50 bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 font-semibold'
                                : 'border-border/50 text-muted-foreground'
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
                    <p className="text-[11px] text-muted-foreground text-center">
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
                <Label>หัวข้อที่ต้องการให้ AI ออกข้อสอบ</Label>
                <Input
                  value={promptTopic}
                  onChange={(e) => setPromptTopic(e.target.value)}
                  placeholder="เช่น กฎการดูแลห้องเสียง, มารยาททีมงาน"
                />
              </div>
              <div className="space-y-1.5">
                <Label>จำนวนข้อ</Label>
                <Input
                  type="number"
                  min={1}
                  max={100}
                  value={promptCount}
                  onChange={(e) => setPromptCount(e.target.value)}
                />
              </div>
            </div>

            <div className="flex flex-wrap gap-2">
              <Button type="button" size="sm" onClick={handleCopyPrompt}>
                <Copy className="w-4 h-4 mr-1.5" />
                คัดลอก Prompt + แม่แบบสำหรับ AI
              </Button>
              <Button type="button" size="sm" variant="outline" onClick={handleCopySampleJson}>
                <Copy className="w-4 h-4 mr-1.5" />
                คัดลอกเฉพาะ JSON ตัวอย่าง
              </Button>
              <Button type="button" size="sm" variant="outline" onClick={handleDownloadSample}>
                <Download className="w-4 h-4 mr-1.5" />
                ดาวน์โหลดไฟล์ตัวอย่าง (.json)
              </Button>
            </div>

            <div className="space-y-1.5">
              <Label>ข้อความ Prompt พร้อมนำไปวางใน ChatGPT / Gemini / Claude</Label>
              <Textarea
                readOnly
                value={aiPromptText}
                rows={13}
                className="font-mono text-xs bg-muted/40"
              />
            </div>

            <div className="rounded-lg border border-border/60 bg-muted/30 p-3 text-xs text-muted-foreground space-y-1">
              <p className="font-semibold text-foreground">หมายเหตุโครงสร้าง JSON:</p>
              <p>• <code>choices</code> ต้องมีครบ 4 ตัวเลือกเสมอ</p>
              <p>• <code>correct_index</code> นับเริ่มจาก 0 (0 = ตัวเลือกแรก, 1 = ตัวเลือกที่สอง, 2 = ตัวเลือกที่สาม, 3 = ตัวเลือกที่สี่)</p>
              <p>• <code>time_limit_minutes</code> ใส่จำนวนนาที หรือ <code>null</code> หากไม่จำกัดเวลา</p>
            </div>
          </TabsContent>
        </Tabs>

        <DialogFooter>
          <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
            ปิด
          </Button>
          {activeTab === 'import' && (
            <Button
              type="button"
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
