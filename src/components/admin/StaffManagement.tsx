import React, { useState, useEffect, useMemo } from 'react';
import { supabase } from '@/integrations/supabase/client';
import { useToast } from '@/hooks/use-toast';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Badge } from '@/components/ui/badge';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import {
  Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle
} from '@/components/ui/dialog';
import {
  AdminPageSection,
  AdminToolbar,
  AdminSearch,
  AdminDataTable,
  AdminTable,
  AdminTableHeader,
  AdminTableBody,
  AdminTableHead,
  AdminTableRow,
  AdminTableCell,
  AdminStatusBadge,
  AdminEmptyState,
} from '@/components/admin/ui';
import {
  Select, SelectContent, SelectItem, SelectTrigger, SelectValue
} from '@/components/ui/select';
import { RichSelect, type RichSelectItem } from '@/components/ui/rich-select';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { Command, CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList } from '@/components/ui/command';
import { 
  Users, UserPlus, Shield, Settings, Activity, Clock, Trash2, Edit2, 
  ArrowUpDown, Plus, Calendar, Save, History, Search, CheckCircle, Loader2, GripVertical,
  Pencil, Copy, ChevronsUpDown, Check, RefreshCw
} from 'lucide-react';
import { DragDropContext, Droppable, Draggable, DropResult } from '@hello-pangea/dnd';
import { DatePicker } from '@/components/ui/date-picker';
import { cn } from '@/lib/utils';
import { getEdgeFunctionErrorMessage } from '@/lib/edge-error';

interface Position {
  id: string;
  name: string;
  discord_role_id: string;
  display_order: number;
  color: string | null;
  icon: string | null;
  is_active: boolean;
}

interface Level {
  id: string;
  name: string;
  discord_role_id: string | null;
  next_level_id: string | null;
  prev_level_id: string | null;
  is_active: boolean;
}

interface StaffMember {
  id: string;
  discord_id: string;
  nickname: string | null;
  position_id: string | null;
  level_id: string | null;
  joined_at: string;
  intern_start_at: string | null;
  intern_end_at: string | null;
  notes: string | null;
  status: 'Active' | 'Vacation' | 'Suspended' | 'Resigned';
  created_at: string;
  staff_positions?: Position | null;
  staff_levels?: Level | null;
  discord_user?: {
    username: string;
    display_name: string;
    avatar_url: string;
  } | null;
  points?: number;
}

interface DiscordUserSearch {
  id: string;
  username: string;
  display_name: string;
  avatar_url: string;
}

interface TimelineEvent {
  id: string;
  event_type: string;
  details: string;
  created_at: string;
  profiles?: {
    username: string | null;
  } | null;
}

interface AuditLog {
  id: string;
  action: string;
  operator_name: string | null;
  created_at: string;
  before_data: any;
  after_data: any;
}

export function StaffManagement({ currentUser, isOwner }: { currentUser: any; isOwner: boolean }) {
  const { toast } = useToast();
  
  // Data States
  const [members, setMembers] = useState<StaffMember[]>([]);
  const [positions, setPositions] = useState<Position[]>([]);
  const [levels, setLevels] = useState<Level[]>([]);
  const [loading, setLoading] = useState(true);

  // Dialog States
  const [memberDialogOpen, setMemberDialogOpen] = useState(false);
  const [timelineDialogOpen, setTimelineDialogOpen] = useState(false);
  const [auditLogDialogOpen, setAuditLogDialogOpen] = useState(false);
  const [posDialogOpen, setPosDialogOpen] = useState(false);
  const [levelDialogOpen, setLevelDialogOpen] = useState(false);

  // Editing items
  const [selectedMember, setSelectedMember] = useState<StaffMember | null>(null);
  const [selectedTimeline, setSelectedTimeline] = useState<TimelineEvent[]>([]);
  const [loadingTimeline, setLoadingTimeline] = useState(false);
  const [auditLogs, setAuditLogs] = useState<AuditLog[]>([]);
  const [loadingAuditLogs, setLoadingAuditLogs] = useState(false);
  const [selectedAuditLog, setSelectedAuditLog] = useState<AuditLog | null>(null);

  // Forms
  const [memberForm, setMemberForm] = useState({
    discord_id: '',
    nickname: '',
    position_id: '',
    level_id: '',
    joined_at: new Date().toISOString().split('T')[0],
    intern_start_at: '',
    intern_end_at: '',
    notes: '',
    status: 'Active' as StaffMember['status'],
    level_change_reason: ''
  });
  const [internExtendDays, setInternExtendDays] = useState('');

  const handleExtendInternEndDate = (daysToAdd: number) => {
    if (!Number.isFinite(daysToAdd) || daysToAdd <= 0) return;
    let baseDate = new Date();
    if (memberForm.intern_end_at && /^\d{4}-\d{2}-\d{2}$/.test(memberForm.intern_end_at)) {
      const [y, m, d] = memberForm.intern_end_at.split('-').map(Number);
      baseDate = new Date(y, m - 1, d);
    }
    baseDate.setDate(baseDate.getDate() + Math.floor(daysToAdd));
    const yyyy = baseDate.getFullYear();
    const mm = String(baseDate.getMonth() + 1).padStart(2, '0');
    const dd = String(baseDate.getDate()).padStart(2, '0');
    setMemberForm(prev => ({ ...prev, intern_end_at: `${yyyy}-${mm}-${dd}` }));
    toast({ title: `เพิ่มวันสิ้นสุดฝึกงาน +${Math.floor(daysToAdd)} วันแล้ว` });
  };

  const [posForm, setPosForm] = useState({
    id: '',
    name: '',
    discord_role_id: '',
    display_order: 1,
    color: '#8C6239',
    icon: '',
    is_active: true
  });

  const [levelForm, setLevelForm] = useState({
    id: '',
    name: '',
    discord_role_id: '',
    next_level_id: null as string | null,
    prev_level_id: null as string | null,
    is_active: true
  });

  const ACTIVE_STATUS_RICH_OPTIONS: RichSelectItem[] = useMemo(() => [
    {
      id: 'status-yes',
      label: 'เปิดใช้งาน',
      value: 'yes',
      description: 'เปิดสถานะการทำงานในระบบ สามารถจัดสรรงานได้',
      icon: '🟢',
      badge: 'เปิดใช้งาน',
      badgeColor: 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border-emerald-500/20',
    },
    {
      id: 'status-no',
      label: 'ปิดใช้งาน',
      value: 'no',
      description: 'ปิดการใช้งานหรือระงับสถานะชั่วคราว',
      icon: '🔴',
      badge: 'ปิดใช้งาน',
      badgeColor: 'bg-rose-500/10 text-rose-600 dark:text-rose-400 border-rose-500/20',
    },
  ], []);

  const positionRichOptions = useMemo<RichSelectItem[]>(() => {
    return positions.map(p => ({
      id: p.id,
      label: p.name,
      value: p.id,
      icon: '💼',
      badge: 'ตำแหน่ง',
      badgeColor: 'bg-amber-500/10 text-amber-600 dark:text-amber-400 border-amber-500/20',
    }));
  }, [positions]);

  const levelRichOptions = useMemo<RichSelectItem[]>(() => {
    return levels.map(l => ({
      id: l.id,
      label: l.name,
      value: l.id,
      icon: '⭐',
      badge: 'ระดับ',
      badgeColor: 'bg-purple-500/10 text-purple-600 dark:text-purple-400 border-purple-500/20',
    }));
  }, [levels]);

  const nextLevelOptions = useMemo<RichSelectItem[]>(() => [
    { id: 'none', label: 'ไม่มี', value: 'none', description: 'ไม่มีการเลื่อนขั้นอัตโนมัติ', icon: '➖' },
    ...levels.filter(l => l.id !== levelForm.id).map(l => ({
      id: l.id,
      label: l.name,
      value: l.id,
      icon: '🔺',
      badge: 'เลื่อนขั้น',
    }))
  ], [levels, levelForm.id]);

  const prevLevelOptions = useMemo<RichSelectItem[]>(() => [
    { id: 'none', label: 'ไม่มี', value: 'none', description: 'ไม่มีการลดขั้นอัตโนมัติ', icon: '➖' },
    ...levels.filter(l => l.id !== levelForm.id).map(l => ({
      id: l.id,
      label: l.name,
      value: l.id,
      icon: '🔻',
      badge: 'ลดขั้น',
    }))
  ], [levels, levelForm.id]);

  // Discord Members Search State (Combobox matching /role-transfer behavior)
  const [profiles, setProfiles] = useState<any[]>([]);
  const [loadingProfiles, setLoadingProfiles] = useState(false);
  const [profileSearchQuery, setProfileSearchQuery] = useState('');
  const [profileComboboxOpen, setProfileComboboxOpen] = useState(false);
  const [selectedDiscordUser, setSelectedDiscordUser] = useState<DiscordUserSearch | null>(null);

  // Table filtering
  const [filterQuery, setFilterQuery] = useState('');
  const [filterCategory, setFilterCategory] = useState<'all' | 'active' | 'intern'>('all');

  const [submittingMember, setSubmittingMember] = useState(false);
  const [submittingPos, setSubmittingPos] = useState(false);
  const [submittingLevel, setSubmittingLevel] = useState(false);

  // Load profiles on mount
  useEffect(() => {
    async function loadProfiles() {
      setLoadingProfiles(true);
      try {
        const { data, error } = await supabase
          .from('profiles')
          .select('id, discord_id, username, discord_username, avatar_url')
          .order('username');
        if (error) throw error;
        setProfiles(data || []);
      } catch (e) {
        console.error('Error loading profiles:', e);
      } finally {
        setLoadingProfiles(false);
      }
    }
    loadProfiles();
    fetchInitialData();
  }, []);

  const fetchInitialData = async (isSilent = false) => {
    if (!isSilent) setLoading(true);
    try {
      const [posRes, lvlRes, memRes] = await Promise.all([
        supabase.from('staff_positions').select('*').order('display_order', { ascending: true }),
        supabase.from('staff_levels').select('*').order('name', { ascending: true }),
        supabase.from('staff_members').select(`
          *,
          staff_positions(*),
          staff_levels(*)
        `)
      ]);

      if (posRes.error) throw posRes.error;
      if (lvlRes.error) throw lvlRes.error;
      if (memRes.error) throw memRes.error;

      setPositions(posRes.data || []);
      setLevels(lvlRes.data || []);

      // Fetch Discord User Details (Avatar / Username) for each member
      const memberList: StaffMember[] = memRes.data || [];
      const discordIds = memberList.map(m => m.discord_id);
      
      if (discordIds.length > 0) {
        // Query profiles first for local cache to avoid slow edge function call
        const { data: dbProfiles, error: dbProfError } = await supabase
          .from('profiles')
          .select('discord_id, username, discord_username, avatar_url')
          .in('discord_id', discordIds);
          
        const localProfileMap = new Map();
        if (!dbProfError && dbProfiles) {
          dbProfiles.forEach(p => {
            localProfileMap.set(p.discord_id, {
              username: p.discord_username || p.username,
              display_name: p.username,
              avatar_url: p.avatar_url || "https://cdn.discordapp.com/embed/avatars/0.png"
            });
          });
        }

        const missingDiscordIds = discordIds.filter(id => !localProfileMap.has(id));

        let apiProfilesMap: Record<string, any> = {};
        if (missingDiscordIds.length > 0) {
          const { data: profiles, error: pError } = await supabase
            .functions.invoke('discord-users', { body: { ids: missingDiscordIds } });
          
          if (!pError && profiles?.profiles) {
            apiProfilesMap = profiles.profiles;
          }
        }

        const mappedMembers = memberList.map(m => {
          const prof = localProfileMap.get(m.discord_id) || (apiProfilesMap[m.discord_id] ? {
            username: apiProfilesMap[m.discord_id].username,
            display_name: apiProfilesMap[m.discord_id].display_name,
            avatar_url: apiProfilesMap[m.discord_id].avatar_url
          } : null);

          return {
            ...m,
            discord_user: prof
          };
        });
        setMembers(mappedMembers);
      } else {
        setMembers(memberList.map(m => ({ ...m })));
      }
    } catch (e: any) {
      console.error(e);
      toast({ title: 'เกิดข้อผิดพลาดในการดึงข้อมูล', description: e.message, variant: 'destructive' });
    } finally {
      setLoading(false);
    }
  };

  // Reordering handler for Positions
  const onDragEndPositions = async (result: DropResult) => {
    if (!result.destination || !isOwner) return;
    const reordered = Array.from(positions);
    const [removed] = reordered.splice(result.source.index, 1);
    reordered.splice(result.destination.index, 0, removed);
    
    // Recalculate orders
    const updated = reordered.map((pos, idx) => ({
      ...pos,
      display_order: idx + 1
    }));
    
    setPositions(updated);

    try {
      // Save changes to database in parallel updates
      const promises = updated.map(pos => 
        supabase
          .from('staff_positions')
          .update({ display_order: pos.display_order })
          .eq('id', pos.id)
      );
      await Promise.all(promises);
      toast({ title: 'เปลี่ยนลำดับตำแหน่งสำเร็จ' });
    } catch (e: any) {
      toast({ title: 'เกิดข้อผิดพลาดในการย้ายลำดับ', description: e.message, variant: 'destructive' });
      fetchInitialData();
    }
  };

  // Helper calculation functions
  const calculateInternship = (start: string | null, end: string | null) => {
    if (!start) return '-';
    const startDate = new Date(start);
    const endDate = end ? new Date(end) : new Date();
    const today = new Date();

    const diffTime = endDate.getTime() - startDate.getTime();
    const diffDays = Math.ceil(diffTime / (1000 * 60 * 60 * 24));

    const formatDaysToYearMonthDay = (totalDays: number) => {
      if (totalDays < 30) {
        return `${totalDays} วัน`;
      } else if (totalDays < 365) {
        const months = Math.floor(totalDays / 30);
        const remainingDays = totalDays % 30;
        return `${months} เดือน${remainingDays > 0 ? ` ${remainingDays} วัน` : ''}`;
      } else {
        const years = Math.floor(totalDays / 365);
        const remainingMonths = Math.floor((totalDays % 365) / 30);
        const remainingDays = (totalDays % 365) % 30;
        let res = `${years} ปี`;
        if (remainingMonths > 0) res += ` ${remainingMonths} เดือน`;
        if (remainingDays > 0) res += ` ${remainingDays} วัน`;
        return res;
      }
    };

    if (end) {
      const endParsed = new Date(end);
      if (today < endParsed) {
        const remaining = Math.ceil((endParsed.getTime() - today.getTime()) / (1000 * 60 * 60 * 24));
        return `เหลืออีก ${remaining} วัน`;
      } else {
        const passed = Math.ceil((today.getTime() - endParsed.getTime()) / (1000 * 60 * 60 * 24));
        return `ผ่านฝึกงานแล้ว ${formatDaysToYearMonthDay(passed)}`;
      }
    } else {
      const passed = Math.ceil((today.getTime() - startDate.getTime()) / (1000 * 60 * 60 * 24));
      return `ผ่านฝึกงานแล้ว ${formatDaysToYearMonthDay(passed)}`;
    }
  };

  const calculateDuration = (member: StaffMember) => {
    const today = new Date();
    const startDate = new Date(member.joined_at);
    
    const diffTime = today.getTime() - startDate.getTime();
    const diffDays = Math.ceil(diffTime / (1000 * 60 * 60 * 24));
    
    if (diffDays < 30) {
      return `${diffDays} วัน`;
    } else if (diffDays < 365) {
      const months = Math.floor(diffDays / 30);
      const remainingDays = diffDays % 30;
      return `${months} เดือน ${remainingDays} วัน`;
    } else {
      const years = Math.floor(diffDays / 365);
      const remainingMonths = Math.floor((diffDays % 365) / 30);
      const remainingDays = (diffDays % 365) % 30;
      
      let result = `${years} ปี`;
      if (remainingMonths > 0) result += ` ${remainingMonths} เดือน`;
      if (remainingDays > 0) result += ` ${remainingDays} วัน`;
      return result;
    }
  };

  // Open timeline logs for a staff member
  const handleOpenTimeline = async (member: StaffMember) => {
    setSelectedMember(member);
    setLoadingTimeline(true);
    setTimelineDialogOpen(true);
    try {
      const { data, error } = await supabase
        .from('staff_timeline')
        .select('*, profiles(username)')
        .eq('staff_member_id', member.id)
        .order('created_at', { ascending: false });
      if (error) throw error;
      setSelectedTimeline(data || []);
    } catch (e: any) {
      toast({ title: 'เกิดข้อผิดพลาดในการโหลด timeline', description: e.message, variant: 'destructive' });
    } finally {
      setLoadingTimeline(false);
    }
  };

  // Open Audit logs
  const handleOpenAuditLogs = async () => {
    setLoadingAuditLogs(true);
    setAuditLogDialogOpen(true);
    try {
      const { data, error } = await supabase
        .from('staff_audit_logs')
        .select('*')
        .order('created_at', { ascending: false })
        .limit(100);
      if (error) throw error;
      setAuditLogs(data || []);
    } catch (e: any) {
      toast({ title: 'โหลดประวัติระบบล้มเหลว', description: e.message, variant: 'destructive' });
    } finally {
      setLoadingAuditLogs(false);
    }
  };

  // CRUD member handlers
  const handleOpenAddMember = () => {
    setSelectedMember(null);
    setSelectedDiscordUser(null);
    setProfileSearchQuery('');
    setProfileComboboxOpen(false);
    setMemberForm({
      discord_id: '',
      nickname: '',
      position_id: positions[0]?.id || '',
      level_id: levels[0]?.id || '',
      joined_at: new Date().toISOString().split('T')[0],
      intern_start_at: '',
      intern_end_at: '',
      notes: 'ยินดีต้อนรับนะ ขอให้เธอได้เจอเพื่อนดี ๆ มีความสุข สนุกกับทุกช่วงเวลา และสมหวังในทุกสิ่งที่ตั้งใจ',
      status: 'Active',
      level_change_reason: ''
    });
    setMemberDialogOpen(true);
  };

  const handleOpenEditMember = (member: StaffMember) => {
    setSelectedMember(member);
    setSelectedDiscordUser(member.discord_user ? {
      id: member.discord_id,
      username: member.discord_user.username,
      display_name: member.discord_user.display_name,
      avatar_url: member.discord_user.avatar_url
    } : null);
    
    setMemberForm({
      discord_id: member.discord_id,
      nickname: member.nickname || '',
      position_id: member.position_id || '',
      level_id: member.level_id || '',
      joined_at: member.joined_at.split('T')[0],
      intern_start_at: member.intern_start_at ? member.intern_start_at.split('T')[0] : '',
      intern_end_at: member.intern_end_at ? member.intern_end_at.split('T')[0] : '',
      notes: member.notes || '',
      status: member.status,
      level_change_reason: ''
    });
    setMemberDialogOpen(true);
  };

  const handleSubmitMember = async () => {
    if (!selectedMember && !selectedDiscordUser) {
      toast({ title: 'กรุณาเลือกสมาชิก Discord', variant: 'destructive' });
      return;
    }

    setSubmittingMember(true);

    const parseDateOrNull = (dateStr?: string | null) => {
      if (!dateStr || !dateStr.trim()) return null;
      const d = new Date(dateStr);
      return isNaN(d.getTime()) ? null : d.toISOString();
    };

    const joinedDateIso = parseDateOrNull(memberForm.joined_at) || new Date().toISOString();

    const payload = {
      action: selectedMember ? 'update' : 'add',
      discord_id: selectedMember ? undefined : selectedDiscordUser?.id,
      member_id: selectedMember ? selectedMember.id : undefined,
      nickname: memberForm.nickname.trim() || null,
      position_id: memberForm.position_id,
      level_id: memberForm.level_id,
      joined_at: joinedDateIso,
      intern_start_at: parseDateOrNull(memberForm.intern_start_at),
      intern_end_at: parseDateOrNull(memberForm.intern_end_at),
      notes: memberForm.notes.trim() || null,
      status: memberForm.status,
      level_change_reason: memberForm.level_change_reason.trim()
    };

    // If level changed on edit, require reason
    if (selectedMember && selectedMember.level_id !== memberForm.level_id && !payload.level_change_reason) {
      toast({ title: 'กรุณาระบุเหตุผลการเปลี่ยนระดับ', variant: 'destructive' });
      setSubmittingMember(false);
      return;
    }

    try {
      const { error } = await supabase.functions.invoke('manage-staff', { body: payload });
      if (error) {
        throw error;
      }

      toast({ title: selectedMember ? 'อัปเดตข้อมูลทีมงานสำเร็จ' : 'เพิ่มทีมงานสำเร็จ' });
      setMemberDialogOpen(false);
      fetchInitialData(true);
    } catch (e: unknown) {
      toast({
        title: 'เกิดข้อผิดพลาดในการบันทึกข้อมูล',
        description: await getEdgeFunctionErrorMessage(e, 'บันทึกข้อมูลทีมงานไม่สำเร็จ'),
        variant: 'destructive',
      });
    } finally {
      setSubmittingMember(false);
    }
  };

  // CRUD positions handlers
  const handleOpenAddPos = () => {
    setPosForm({
      id: '',
      name: '',
      discord_role_id: '',
      display_order: positions.length + 1,
      color: '#8C6239',
      icon: '',
      is_active: true
    });
    setPosDialogOpen(true);
  };

  const handleOpenEditPos = (pos: Position) => {
    setPosForm({
      id: pos.id,
      name: pos.name,
      discord_role_id: pos.discord_role_id,
      display_order: pos.display_order,
      color: pos.color || '#8C6239',
      icon: pos.icon || '',
      is_active: pos.is_active
    });
    setPosDialogOpen(true);
  };

  const handleSubmitPos = async () => {
    if (!posForm.name.trim() || !posForm.discord_role_id.trim()) {
      toast({ title: 'กรุณากรอกข้อมูลให้ครบถ้วน', variant: 'destructive' });
      return;
    }
    setSubmittingPos(true);
    try {
      const { error } = await supabase
        .from('staff_positions')
        .upsert({
          id: posForm.id || undefined,
          name: posForm.name.trim(),
          discord_role_id: posForm.discord_role_id.trim(),
          display_order: posForm.display_order,
          color: posForm.color,
          icon: posForm.icon.trim() || null,
          is_active: posForm.is_active
        });

      if (error) throw error;
      toast({ title: 'บันทึกตำแหน่งสำเร็จ' });
      setPosDialogOpen(false);
      fetchInitialData();
    } catch (e: any) {
      toast({ title: 'ไม่สามารถบันทึกตำแหน่งได้', description: e.message, variant: 'destructive' });
    } finally {
      setSubmittingPos(false);
    }
  };

  const handleDeletePos = async (id: string) => {
    if (!confirm('ยืนยันที่จะลบตำแหน่งนี้หรือไม่?')) return;
    try {
      const { error } = await supabase.from('staff_positions').delete().eq('id', id);
      if (error) throw error;
      toast({ title: 'ลบตำแหน่งสำเร็จ' });
      fetchInitialData();
    } catch (e: any) {
      toast({ title: 'ไม่สามารถลบตำแหน่งได้', description: e.message, variant: 'destructive' });
    }
  };

  // CRUD levels handlers
  const handleOpenAddLevel = () => {
    setLevelForm({
      id: '',
      name: '',
      discord_role_id: '',
      next_level_id: null,
      prev_level_id: null,
      is_active: true
    });
    setLevelDialogOpen(true);
  };

  const handleOpenEditLevel = (lvl: Level) => {
    setLevelForm({
      id: lvl.id,
      name: lvl.name,
      discord_role_id: lvl.discord_role_id || '',
      next_level_id: lvl.next_level_id || null,
      prev_level_id: lvl.prev_level_id || null,
      is_active: lvl.is_active
    });
    setLevelDialogOpen(true);
  };

  const handleSubmitLevel = async () => {
    if (!levelForm.name.trim()) {
      toast({ title: 'กรุณากรอกชื่อระดับ', variant: 'destructive' });
      return;
    }
    setSubmittingLevel(true);
    try {
      const { error } = await supabase
        .from('staff_levels')
        .upsert({
          id: levelForm.id || undefined,
          name: levelForm.name.trim(),
          discord_role_id: levelForm.discord_role_id.trim() || null,
          next_level_id: levelForm.next_level_id || null,
          prev_level_id: levelForm.prev_level_id || null,
          is_active: levelForm.is_active
        });

      if (error) throw error;
      toast({ title: 'บันทึกระดับสำเร็จ' });
      setLevelDialogOpen(false);
      fetchInitialData();
    } catch (e: any) {
      toast({ title: 'ไม่สามารถบันทึกระดับได้', description: e.message, variant: 'destructive' });
    } finally {
      setSubmittingLevel(false);
    }
  };

  const handleDeleteLevel = async (id: string) => {
    if (!confirm('ยืนยันที่จะลบระดับนี้หรือไม่?')) return;
    try {
      const { error } = await supabase.from('staff_levels').delete().eq('id', id);
      if (error) throw error;
      toast({ title: 'ลบระดับสำเร็จ' });
      fetchInitialData();
    } catch (e: any) {
      toast({ title: 'ไม่สามารถลบระดับได้', description: e.message, variant: 'destructive' });
    }
  };

  const handleDeleteMember = async (member: StaffMember) => {
    if (!confirm(`ยืนยันที่จะลบข้อมูลทีมงาน "${member.nickname || member.discord_user?.display_name || member.discord_id}" หรือไม่?\nการลบนี้จะลบข้อมูลประวัติการทำงาน และการเลื่อนระดับทั้งหมดที่เกี่ยวข้องกับสตาฟคนนี้ออกจากระบบอย่างถาวร!`)) return;
    
    setLoading(true);
    try {
      const { error: memberErr } = await supabase
        .from('staff_members')
        .delete()
        .eq('id', member.id);
      
      if (memberErr) throw memberErr;

      toast({ title: 'ลบข้อมูลทีมงานสำเร็จ' });
      fetchInitialData();
    } catch (e: any) {
      toast({ title: 'ไม่สามารถลบข้อมูลทีมงานได้', description: e.message, variant: 'destructive' });
      setLoading(false);
    }
  };

  // Filtered members list
  const sortedAndFilteredMembers = useMemo(() => {
    let list = [...members];

    // Quick Stats Filter
    if (filterCategory === 'active') {
      list = list.filter(m => m.status === 'Active');
    } else if (filterCategory === 'intern') {
      const today = new Date();
      list = list.filter(m => m.intern_start_at && (!m.intern_end_at || new Date(m.intern_end_at) > today));
    }

    // Query Filter (Nickname, Username, Discord ID)
    if (filterQuery.trim()) {
      const q = filterQuery.toLowerCase().trim();
      list = list.filter(m => 
        (m.nickname || '').toLowerCase().includes(q) ||
        (m.discord_user?.username || '').toLowerCase().includes(q) ||
        (m.discord_user?.display_name || '').toLowerCase().includes(q) ||
        (m.discord_id || '').includes(q)
      );
    }

    // Sort by: 1. Position Display Order, 2. Level Name, 3. Date
    return list.sort((a, b) => {
      const posA = a.staff_positions?.display_order ?? 999;
      const posB = b.staff_positions?.display_order ?? 999;
      if (posA !== posB) return posA - posB;

      const lvlA = a.staff_levels?.name || '';
      const lvlB = b.staff_levels?.name || '';
      if (lvlA !== lvlB) return lvlA.localeCompare(lvlB, 'th');

      return new Date(a.joined_at).getTime() - new Date(b.joined_at).getTime();
    });
  }, [members, filterQuery, filterCategory]);

  // Filter and map profiles for selection in "Add Staff" Combobox
  const filteredProfiles = useMemo(() => {
    const q = profileSearchQuery.toLowerCase().trim();
    // Exclude existing staff members to avoid duplicates
    const existingStaffDiscordIds = new Set(members.map(m => m.discord_id));
    return profiles.filter(p => {
      if (existingStaffDiscordIds.has(p.discord_id)) return false;
      if (!q) return true;
      return (
        p.username.toLowerCase().includes(q) ||
        p.discord_id.includes(q) ||
        (p.discord_username ?? '').toLowerCase().includes(q)
      );
    });
  }, [profiles, profileSearchQuery, members]);

  const handleSelectProfile = (discordId: string) => {
    const selected = profiles.find(p => p.discord_id === discordId);
    if (selected) {
      setSelectedDiscordUser({
        id: selected.discord_id,
        username: selected.discord_username || selected.username,
        display_name: selected.username,
        avatar_url: selected.avatar_url || "https://cdn.discordapp.com/embed/avatars/0.png"
      });
      setMemberForm(prev => ({
        ...prev,
        discord_id: selected.discord_id,
        nickname: prev.nickname || selected.username
      }));
    }
  };

  return (
    <div className="space-y-6">
      {/* ── Header Banner Card ── */}
      <div className="rounded-[var(--admin-radius-section)] bg-[var(--admin-surface-section)] border border-[var(--admin-border-default)] p-5 sm:p-6 shadow-sm">
        <AdminToolbar
          left={
            <div className="space-y-1">
              <h2 className="text-xl font-bold text-[var(--admin-text-primary)] flex items-center gap-2">
                <span className="text-xl">👥</span>
                ระบบจัดการทีมงาน (Staff Management)
              </h2>
              <p className="text-xs text-[var(--admin-text-muted)]">
                จัดการข้อมูลทีมงาน ลำดับตำแหน่ง ระดับสตาฟ และติดตามประวัติกิจกรรม
              </p>
            </div>
          }
          actions={
            <div className="flex items-center gap-2.5 flex-wrap self-stretch md:self-auto">
              <Button
                variant="outline"
                size="sm"
                onClick={() => fetchInitialData()}
                disabled={loading}
                className="gap-1.5 h-9 rounded-[var(--admin-radius-control)] border-[var(--admin-border-default)] text-[var(--admin-text-secondary)] cursor-pointer"
              >
                <RefreshCw className={cn('w-3.5 h-3.5', loading && 'animate-spin')} />
                รีเฟรช
              </Button>
              <Button
                variant="outline"
                size="sm"
                onClick={handleOpenAuditLogs}
                className="gap-1.5 h-9 rounded-[var(--admin-radius-control)] border-[var(--admin-border-default)] text-[var(--admin-text-secondary)] cursor-pointer"
              >
                <History className="w-3.5 h-3.5" />
                ประวัติระบบ
              </Button>
              <Button
                size="sm"
                onClick={handleOpenAddMember}
                className="gap-1.5 h-9 rounded-[var(--admin-radius-control)] bg-[var(--admin-accent-primary)] hover:bg-[var(--admin-accent-primary-hover)] text-white font-medium cursor-pointer"
              >
                <UserPlus className="w-4 h-4 text-white" />
                เพิ่มทีมงานใหม่
              </Button>
            </div>
          }
        />
      </div>

      {/* ── Quick Stats Panel (Interactive Quick Filters) ── */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3.5">
        {[
          { key: 'all', label: 'ทีมงานทั้งหมด', count: members.length, icon: Users, color: 'text-[var(--admin-accent-primary)] bg-[var(--admin-accent-soft)] border-[var(--admin-border-default)]' },
          { key: 'active', label: 'ปฏิบัติงาน (Active)', count: members.filter(m => m.status === 'Active').length, icon: Shield, color: 'text-[var(--admin-status-success-text)] bg-[var(--admin-status-success-bg)] border-[var(--admin-status-success-border)]' },
          { key: 'positions', label: 'ตำแหน่งสตาฟ', count: positions.length, icon: Settings, color: 'text-[var(--admin-status-info-text)] bg-[var(--admin-status-info-bg)] border-[var(--admin-status-info-border)]' },
          { key: 'levels', label: 'ระดับสตาฟ', count: levels.length, icon: Activity, color: 'text-[var(--admin-accent-primary)] bg-[var(--admin-accent-soft)] border-[var(--admin-border-default)]' },
        ].map((stat) => {
          const Icon = stat.icon;
          const isFilterable = stat.key === 'all' || stat.key === 'active';
          const isActive = filterCategory === stat.key;
          return (
            <button
              key={stat.key}
              type="button"
              disabled={!isFilterable}
              onClick={() => isFilterable && setFilterCategory(stat.key as any)}
              className={cn(
                "rounded-[var(--admin-radius-card)] p-4 text-left transition-all border flex flex-col gap-2 relative overflow-hidden shadow-sm duration-200",
                isFilterable ? "cursor-pointer hover:border-[var(--admin-accent-primary)]" : "cursor-default",
                isActive
                  ? "border-[var(--admin-accent-primary)] bg-[var(--admin-accent-soft)] ring-1 ring-[var(--admin-accent-primary)]"
                  : "bg-[var(--admin-surface-card)] border-[var(--admin-border-default)]"
              )}
            >
              <div className="flex items-center justify-between w-full">
                <span className="text-xs font-bold text-[var(--admin-text-muted)]">{stat.label}</span>
                <div className={cn("p-1.5 rounded-[var(--admin-radius-control)] border", stat.color)}>
                  <Icon className="w-3.5 h-3.5" />
                </div>
              </div>
              <p className="text-2xl font-extrabold leading-none text-[var(--admin-text-primary)]">{stat.count}</p>
            </button>
          );
        })}
      </div>

      <Tabs defaultValue="staff" className="w-full">
        <TabsList className="bg-[var(--admin-surface-subtle)] border border-[var(--admin-border-default)] rounded-[var(--admin-radius-control)] p-1 mb-4">
          <TabsTrigger value="staff" className="rounded-[calc(var(--admin-radius-control)-4px)] px-4 py-2 text-xs font-bold data-[state=active]:bg-[var(--admin-surface-card)] data-[state=active]:text-[var(--admin-accent-primary)] data-[state=active]:shadow-sm">
            รายชื่อทีมงาน ({sortedAndFilteredMembers.length})
          </TabsTrigger>
          <TabsTrigger value="positions" className="rounded-[calc(var(--admin-radius-control)-4px)] px-4 py-2 text-xs font-bold data-[state=active]:bg-[var(--admin-surface-card)] data-[state=active]:text-[var(--admin-accent-primary)] data-[state=active]:shadow-sm">
            ระบบตำแหน่ง ({positions.length})
          </TabsTrigger>
          <TabsTrigger value="levels" className="rounded-[calc(var(--admin-radius-control)-4px)] px-4 py-2 text-xs font-bold data-[state=active]:bg-[var(--admin-surface-card)] data-[state=active]:text-[var(--admin-accent-primary)] data-[state=active]:shadow-sm">
            ระบบระดับ ({levels.length})
          </TabsTrigger>
        </TabsList>

        {/* TAB 1: STAFF LIST */}
        <TabsContent value="staff" className="space-y-4">
          <AdminPageSection
            title="รายชื่อทีมงานทั้งหมด"
            description="เรียงลำดับตาม: ตำแหน่ง → ระดับ → วันเริ่มงาน"
            actions={
              <div className="w-full sm:w-64">
                <AdminSearch
                  value={filterQuery}
                  onChange={setFilterQuery}
                  placeholder="ค้นหาชื่อเล่น / Discord..."
                />
              </div>
            }
          >
            <AdminDataTable>
              <AdminTable>
                <AdminTableHeader>
                  <AdminTableRow>
                    <AdminTableHead className="w-[220px]">สมาชิก</AdminTableHead>
                    <AdminTableHead>ชื่อเล่น</AdminTableHead>
                    <AdminTableHead>ตำแหน่ง</AdminTableHead>
                    <AdminTableHead>ระดับ</AdminTableHead>
                    <AdminTableHead>วันเริ่มงาน / อายุ</AdminTableHead>
                    <AdminTableHead>การฝึกงาน</AdminTableHead>
                    <AdminTableHead className="text-right">จัดการ</AdminTableHead>
                  </AdminTableRow>
                </AdminTableHeader>
                <AdminTableBody>
                  {loading ? (
                    <AdminTableRow><AdminTableCell colSpan={7} className="text-center py-12 text-xs text-[var(--admin-text-muted)]"><Loader2 className="w-6 h-6 animate-spin mx-auto mb-2 text-[var(--admin-accent-primary)]" />กำลังโหลดทีมงาน...</AdminTableCell></AdminTableRow>
                  ) : sortedAndFilteredMembers.length === 0 ? (
                    <AdminTableRow>
                      <AdminTableCell colSpan={7} className="p-4">
                        <AdminEmptyState icon={Users} title="ไม่พบข้อมูลทีมงาน" />
                      </AdminTableCell>
                    </AdminTableRow>
                  ) : sortedAndFilteredMembers.map(m => {
                    const isIntern = m.intern_start_at !== null;
                    const hasColor = m.staff_positions?.color;
                    return (
                      <AdminTableRow key={m.id}>
                        <AdminTableCell>
                          <div className="flex items-center gap-3">
                            <img
                              src={m.discord_user?.avatar_url || "https://cdn.discordapp.com/embed/avatars/0.png"}
                              alt="Discord Avatar"
                              className="w-9 h-9 rounded-full border border-[var(--admin-border-default)] shrink-0 object-cover shadow-sm"
                            />
                            <div className="flex flex-col min-w-0">
                              <span className="font-bold text-xs truncate text-[var(--admin-text-primary)]">{m.discord_user?.display_name || '—'}</span>
                              <div className="flex items-center gap-1 min-w-0">
                                <span className="text-xs text-[var(--admin-text-muted)] truncate">@{m.discord_user?.username || m.discord_id}</span>
                                <button
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    navigator.clipboard.writeText(m.discord_id);
                                    toast({ title: 'คัดลอก Member ID สำเร็จ', description: `ID: ${m.discord_id}` });
                                  }}
                                  title="คัดลอก Discord ID สมาชิก"
                                  className="text-[var(--admin-text-muted)] hover:text-[var(--admin-accent-primary)] transition-colors p-0.5 cursor-pointer shrink-0"
                                >
                                  <Copy className="w-3 h-3" />
                                </button>
                              </div>
                            </div>
                          </div>
                        </AdminTableCell>

                        <AdminTableCell className="font-bold text-xs">{m.nickname || '-'}</AdminTableCell>

                        {/* ตำแหน่ง: badge only (no copy button) */}
                        <AdminTableCell>
                          <Badge 
                            className="text-xs font-semibold py-0.5 px-2.5 rounded-[var(--admin-radius-badge)] shadow-sm"
                            style={{ 
                              backgroundColor: hasColor ? `${hasColor}15` : 'rgba(140, 98, 57, 0.1)',
                              color: hasColor || '#8C6239',
                              border: `1px solid ${hasColor ? `${hasColor}40` : '#8C623940'}`
                            }}
                          >
                            {m.staff_positions?.name || 'ไม่มี'}
                          </Badge>
                        </AdminTableCell>

                        {/* ระดับ: badge only (no copy button) */}
                        <AdminTableCell>
                          <Badge variant="outline" className="text-xs font-medium border-[var(--admin-border-default)] py-0.5 px-2.5 rounded-[var(--admin-radius-badge)] bg-[var(--admin-surface-subtle)]">
                            {m.staff_levels?.name || 'ไม่มี'}
                          </Badge>
                        </AdminTableCell>

                        {/* วันเริ่มงาน / อายุ: Strictly joined_at */}
                        <AdminTableCell className="text-xs">
                          {(() => {
                            const joinedDate = new Date(m.joined_at);
                            const unixTimestamp = Math.floor(joinedDate.getTime() / 1000);
                            return (
                              <div className="space-y-0.5">
                                <div className="flex items-center gap-1.5">
                                  <span className="font-semibold text-[var(--admin-text-primary)]">
                                    {joinedDate.toLocaleDateString('th-TH', { year: 'numeric', month: 'short', day: 'numeric' })}
                                  </span>
                                  <button
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      navigator.clipboard.writeText(String(unixTimestamp));
                                      toast({ title: 'คัดลอก Unix Timestamp สำเร็จ', description: `Timestamp: ${unixTimestamp}` });
                                    }}
                                    title="คัดลอก Unix Timestamp ของวันเริ่มงาน (joined_at)"
                                    className="text-[var(--admin-text-muted)] hover:text-[var(--admin-accent-primary)] transition-colors p-0.5 cursor-pointer shrink-0"
                                  >
                                    <Copy className="w-3 h-3" />
                                  </button>
                                </div>
                                <div className="text-xs text-[var(--admin-text-muted)] font-medium">
                                  <span>อายุ: {calculateDuration(m)}</span>
                                </div>
                              </div>
                            );
                          })()}
                        </AdminTableCell>

                        {/* การฝึกงาน: includes copy button for intern_start_at timestamp */}
                        <AdminTableCell className="text-xs">
                          {isIntern ? (
                            <div className="flex flex-col gap-0.5">
                              <div className="flex items-center gap-1.5">
                                <span className="font-semibold text-[var(--admin-accent-primary)] text-xs">
                                  {calculateInternship(m.intern_start_at, m.intern_end_at)}
                                </span>
                                {m.intern_start_at && (
                                  <button
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      const internUnix = Math.floor(new Date(m.intern_start_at!).getTime() / 1000);
                                      navigator.clipboard.writeText(String(internUnix));
                                      toast({ title: 'คัดลอก Unix Timestamp ฝึกงานสำเร็จ', description: `Timestamp: ${internUnix}` });
                                    }}
                                    title="คัดลอก Unix Timestamp ของวันเริ่มฝึกงาน"
                                    className="text-[var(--admin-text-muted)] hover:text-[var(--admin-accent-primary)] transition-colors p-0.5 cursor-pointer shrink-0"
                                  >
                                    <Copy className="w-3 h-3" />
                                  </button>
                                )}
                              </div>
                              <span className="text-xs text-[var(--admin-text-muted)]">
                                {new Date(m.intern_start_at!).toLocaleDateString('th-TH', { year: 'numeric', month: 'short', day: 'numeric' })}
                                {' - '}
                                {m.intern_end_at ? new Date(m.intern_end_at).toLocaleDateString('th-TH', { year: 'numeric', month: 'short', day: 'numeric' }) : 'ปัจจุบัน'}
                              </span>
                            </div>
                          ) : (
                            <span className="text-[var(--admin-text-muted)] text-xs font-medium">-</span>
                          )}
                        </AdminTableCell>

                        <AdminTableCell className="text-right">
                          <div className="flex justify-end gap-1">
                            <Button
                              size="icon" variant="ghost"
                              className="h-8 w-8 text-[var(--admin-text-muted)] hover:text-[var(--admin-accent-primary)] hover:bg-[var(--admin-surface-hover)] rounded-[var(--admin-radius-control)] cursor-pointer"
                              onClick={() => handleOpenTimeline(m)}
                              title="ดู Timeline การทำงาน"
                            >
                              <Activity className="w-3.5 h-3.5" />
                            </Button>
                            <Button
                              size="icon" variant="ghost"
                              className="h-8 w-8 text-[var(--admin-text-muted)] hover:text-[var(--admin-status-info-text)] hover:bg-[var(--admin-surface-hover)] rounded-[var(--admin-radius-control)] cursor-pointer"
                              onClick={() => handleOpenEditMember(m)}
                              title="แก้ไขข้อมูลทีมงาน"
                            >
                              <Edit2 className="w-3.5 h-3.5" />
                            </Button>
                            {isOwner && (
                              <Button
                                size="icon" variant="ghost"
                                className="h-8 w-8 text-[var(--admin-text-muted)] hover:text-[var(--admin-status-danger-text)] hover:bg-[var(--admin-status-danger-bg)] rounded-[var(--admin-radius-control)] cursor-pointer"
                                onClick={() => handleDeleteMember(m)}
                                title="ลบทีมงาน"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </Button>
                            )}
                          </div>
                        </AdminTableCell>
                      </AdminTableRow>
                    );
                  })}
                </AdminTableBody>
              </AdminTable>
            </AdminDataTable>
          </AdminPageSection>
        </TabsContent>

        {/* TAB 2: POSITIONS CRUD */}
        <TabsContent value="positions" className="space-y-4">
          <AdminPageSection
            title="ระบบตำแหน่ง (Positions)"
            description="ลากและวาง (Drag & Drop) เพื่อเปลี่ยนลำดับตำแหน่งในระบบ (มีผลกับการเรียงข้อมูลสตาฟและสิทธิ์)"
            actions={
              <Button onClick={handleOpenAddPos} size="sm" className="gap-1.5 h-9 rounded-[var(--admin-radius-control)] bg-[var(--admin-accent-primary)] hover:bg-[var(--admin-accent-primary-hover)] text-white font-medium cursor-pointer">
                <Plus className="w-4 h-4 text-white" /> เพิ่มตำแหน่ง
              </Button>
            }
          >
            <div className="rounded-[var(--admin-radius-card)] border border-[var(--admin-border-default)] bg-[var(--admin-surface-card)] overflow-hidden">
              <DragDropContext onDragEnd={onDragEndPositions}>
                <Droppable droppableId="positions-list">
                  {(provided) => (
                    <div {...provided.droppableProps} ref={provided.innerRef} className="divide-y divide-[var(--admin-border-subtle)]">
                      {positions.length === 0 ? (
                        <div className="p-8 text-center text-xs text-[var(--admin-text-muted)]">ไม่มีตำแหน่งในระบบ</div>
                      ) : positions.map((pos, idx) => (
                        <Draggable key={pos.id} draggableId={pos.id} index={idx} isDragDisabled={!isOwner}>
                          {(provided, snapshot) => (
                            <div
                              ref={provided.innerRef}
                              {...provided.draggableProps}
                              className={`flex items-center justify-between p-4 ${snapshot.isDragging ? 'bg-[var(--admin-surface-hover)] shadow-md' : 'hover:bg-[var(--admin-surface-hover)]'} transition-all`}
                            >
                              <div className="flex items-center gap-3">
                                {isOwner && (
                                  <div {...provided.dragHandleProps} className="text-[var(--admin-text-muted)] hover:text-[var(--admin-text-primary)] shrink-0 cursor-grab active:cursor-grabbing p-1 rounded-[var(--admin-radius-control)] hover:bg-[var(--admin-surface-subtle)]">
                                    <GripVertical className="w-4 h-4" />
                                  </div>
                                )}
                                <span className="text-xs font-mono font-bold text-[var(--admin-text-muted)] w-6">#{pos.display_order}</span>
                                <Badge 
                                  className="text-xs font-bold px-3 py-1 rounded-[var(--admin-radius-badge)] shadow-sm"
                                  style={{ 
                                    backgroundColor: pos.color ? `${pos.color}15` : 'rgba(140, 98, 57, 0.1)',
                                    color: pos.color || '#8C6239',
                                    border: `1px solid ${pos.color ? `${pos.color}40` : '#8C623940'}`
                                  }}
                                >
                                  {pos.name}
                                </Badge>
                                <span className="text-xs text-[var(--admin-text-muted)] font-mono bg-[var(--admin-surface-subtle)] px-2 py-0.5 rounded-[var(--admin-radius-control)] border border-[var(--admin-border-default)]">
                                  Role ID: {pos.discord_role_id}
                                </span>
                              </div>

                              <div className="flex items-center gap-2">
                                <AdminStatusBadge variant={pos.is_active ? 'success' : 'neutral'}>
                                  {pos.is_active ? 'ใช้งาน' : 'ปิด'}
                                </AdminStatusBadge>
                                <Button size="icon" variant="ghost" className="h-8 w-8 text-[var(--admin-text-muted)] hover:text-[var(--admin-status-info-text)] hover:bg-[var(--admin-surface-subtle)] rounded-[var(--admin-radius-control)] cursor-pointer" onClick={() => handleOpenEditPos(pos)}>
                                  <Edit2 className="w-3.5 h-3.5" />
                                </Button>
                                <Button size="icon" variant="ghost" className="h-8 w-8 text-[var(--admin-text-muted)] hover:text-[var(--admin-status-danger-text)] hover:bg-[var(--admin-status-danger-bg)] rounded-[var(--admin-radius-control)] cursor-pointer" onClick={() => handleDeletePos(pos.id)}>
                                  <Trash2 className="w-3.5 h-3.5" />
                                </Button>
                              </div>
                            </div>
                          )}
                        </Draggable>
                      ))}
                      {provided.placeholder}
                    </div>
                  )}
                </Droppable>
              </DragDropContext>
            </div>
          </AdminPageSection>
        </TabsContent>

        {/* TAB 3: LEVELS CRUD */}
        <TabsContent value="levels" className="space-y-4">
          <AdminPageSection
            title="ระบบระดับ (Levels)"
            description="ระดับงานของสตาฟที่ผูกกับยศตกแต่งของ Discord Role โดยตรง"
            actions={
              <Button onClick={handleOpenAddLevel} size="sm" className="gap-1.5 h-9 rounded-[var(--admin-radius-control)] bg-[var(--admin-accent-primary)] hover:bg-[var(--admin-accent-primary-hover)] text-white font-medium cursor-pointer">
                <Plus className="w-4 h-4 text-white" /> เพิ่มระดับ
              </Button>
            }
          >
            <div className="rounded-[var(--admin-radius-card)] border border-[var(--admin-border-default)] bg-[var(--admin-surface-card)] overflow-hidden divide-y divide-[var(--admin-border-subtle)]">
              {levels.length === 0 ? (
                <div className="p-8 text-center text-xs text-[var(--admin-text-muted)]">ไม่มีระดับงานในระบบ</div>
              ) : levels.map((lvl) => {
                const nextLvl = levels.find(l => l.id === lvl.next_level_id);
                const prevLvl = levels.find(l => l.id === lvl.prev_level_id);
                return (
                  <div key={lvl.id} className="flex items-center justify-between p-4 hover:bg-[var(--admin-surface-hover)] transition-colors">
                    <div className="flex flex-col gap-1">
                      <div className="flex items-center gap-3">
                        <span className="font-bold text-xs text-[var(--admin-text-primary)]">{lvl.name}</span>
                        <span className="text-xs text-[var(--admin-text-muted)] font-mono bg-[var(--admin-surface-subtle)] px-2 py-0.5 rounded-[var(--admin-radius-control)] border border-[var(--admin-border-default)]">
                          Role ID: {lvl.discord_role_id || 'ไม่ผูกยศ'}
                        </span>
                      </div>
                      <div className="flex gap-2 items-center text-xs text-[var(--admin-text-muted)] font-medium">
                        <span>เลื่อนขึ้น: <strong className="text-[var(--admin-status-success-text)] font-bold">{nextLvl ? nextLvl.name : 'ไม่มี'}</strong></span>
                        <span>•</span>
                        <span>ลดลง: <strong className="text-[var(--admin-status-danger-text)] font-bold">{prevLvl ? prevLvl.name : 'ไม่มี'}</strong></span>
                      </div>
                    </div>
                    <div className="flex items-center gap-2">
                      <AdminStatusBadge variant={lvl.is_active ? 'success' : 'neutral'}>
                        {lvl.is_active ? 'ใช้งาน' : 'ปิด'}
                      </AdminStatusBadge>
                      <Button size="icon" variant="ghost" className="h-8 w-8 text-[var(--admin-text-muted)] hover:text-[var(--admin-status-info-text)] hover:bg-[var(--admin-surface-subtle)] rounded-[var(--admin-radius-control)] cursor-pointer" onClick={() => handleOpenEditLevel(lvl)}>
                        <Edit2 className="w-3.5 h-3.5" />
                      </Button>
                      <Button size="icon" variant="ghost" className="h-8 w-8 text-[var(--admin-text-muted)] hover:text-[var(--admin-status-danger-text)] hover:bg-[var(--admin-status-danger-bg)] rounded-[var(--admin-radius-control)] cursor-pointer" onClick={() => handleDeleteLevel(lvl.id)}>
                        <Trash2 className="w-3.5 h-3.5" />
                      </Button>
                    </div>
                  </div>
                );
              })}
            </div>
          </AdminPageSection>
        </TabsContent>
      </Tabs>

      {/* DIALOG 1: ADD/EDIT STAFF */}
      <Dialog open={memberDialogOpen} onOpenChange={setMemberDialogOpen}>
        <DialogContent className="max-w-md bg-[var(--admin-surface-section)] border-[var(--admin-border-default)] rounded-[var(--admin-radius-modal)]">
          <DialogHeader>
            <DialogTitle className="text-lg font-bold text-[var(--admin-text-primary)]">
              {selectedMember ? 'แก้ไขข้อมูลทีมงาน' : 'เพิ่มทีมงานเข้าระบบ'}
            </DialogTitle>
            <DialogDescription className="text-xs text-[var(--admin-text-muted)]">
              กรอกข้อมูลเพื่อเชื่อมต่อบัญชีกับ Discord Server และเพิ่มบทบาท/สิทธิ์
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-4 my-2">
            {/* Search Discord user */}
            {!selectedMember ? (
              <div className="space-y-2">
                <Label className="text-xs">ค้นหาบัญชี Discord สมาชิก</Label>
                <Popover open={profileComboboxOpen} onOpenChange={setProfileComboboxOpen}>
                  <PopoverTrigger asChild>
                    <Button variant="outline" role="combobox" aria-expanded={profileComboboxOpen}
                      className="w-full justify-between h-9 border-[var(--admin-border-default)] rounded-[var(--admin-radius-control)] font-normal">
                      {selectedDiscordUser ? (
                        <div className="flex items-center gap-2 min-w-0">
                          <img src={selectedDiscordUser.avatar_url} alt="" className="w-5 h-5 rounded-full shrink-0" />
                          <span className="truncate">{selectedDiscordUser.display_name}</span>
                          <span className="text-xs text-[var(--admin-text-muted)] font-mono shrink-0">@{selectedDiscordUser.username}</span>
                        </div>
                      ) : (
                        <span className="text-[var(--admin-text-muted)]">เลือกผู้ใช้ Discord...</span>
                      )}
                      <ChevronsUpDown className="ml-2 h-4 w-4 shrink-0 opacity-50" />
                    </Button>
                  </PopoverTrigger>
                  <PopoverContent className="w-[380px] p-0" align="start">
                    <Command shouldFilter={false}>
                      <div className="flex items-center border-b px-3">
                        <Search className="mr-2 h-4 w-4 shrink-0 opacity-50" />
                        <input
                          className="flex h-10 w-full rounded-md bg-transparent py-3 text-sm outline-none placeholder:text-[var(--admin-text-muted)]"
                          placeholder="ค้นหาชื่อหรือ Discord ID..."
                          value={profileSearchQuery}
                          onChange={(e) => setProfileSearchQuery(e.target.value)}
                          autoFocus
                        />
                      </div>
                      <CommandList>
                        <CommandEmpty>
                          {loadingProfiles ? 'กำลังโหลด...' : 'ไม่พบผู้ใช้'}
                        </CommandEmpty>
                        <CommandGroup>
                          {filteredProfiles.slice(0, 50).map(profile => (
                            <CommandItem
                              key={profile.id}
                              value={profile.discord_id}
                              onSelect={() => {
                                handleSelectProfile(profile.discord_id);
                                setProfileComboboxOpen(false);
                                setProfileSearchQuery('');
                              }}
                              className="flex items-center gap-2"
                            >
                              <Check className={cn("mr-1 h-4 w-4", selectedDiscordUser?.id === profile.discord_id ? "opacity-100" : "opacity-0")} />
                              {profile.avatar_url ? (
                                <img src={profile.avatar_url} alt="" className="w-6 h-6 rounded-full shrink-0" />
                              ) : (
                                <div className="w-6 h-6 rounded-full bg-[var(--admin-accent-soft)] flex items-center justify-center text-xs shrink-0">👤</div>
                              )}
                              <div className="min-w-0 flex-1">
                                <p className="text-xs font-medium truncate">{profile.username}</p>
                                <p className="text-xs text-[var(--admin-text-muted)] font-mono">{profile.discord_id}</p>
                                {profile.discord_username && (
                                  <p className="text-xs text-[var(--admin-text-muted)]">@{profile.discord_username}</p>
                                )}
                              </div>
                            </CommandItem>
                          ))}
                        </CommandGroup>
                      </CommandList>
                    </Command>
                  </PopoverContent>
                </Popover>
              </div>
            ) : (
              <div className="flex items-center gap-3 p-2.5 bg-[var(--admin-surface-subtle)] border border-[var(--admin-border-default)] rounded-[var(--admin-radius-control)]">
                <img
                  src={selectedMember.discord_user?.avatar_url || "https://cdn.discordapp.com/embed/avatars/0.png"}
                  alt="Discord Avatar"
                  className="w-10 h-10 rounded-full"
                />
                <div className="flex flex-col">
                  <span className="font-bold text-sm">{selectedMember.discord_user?.display_name}</span>
                  <span className="text-xs text-[var(--admin-text-muted)]">@{selectedMember.discord_user?.username}</span>
                </div>
              </div>
            )}

            <div className="space-y-1">
              <Label className="text-xs">ชื่อเล่น</Label>
              <Input
                value={memberForm.nickname}
                onChange={e => setMemberForm(prev => ({ ...prev, nickname: e.target.value }))}
                placeholder="เช่น พี่หมี"
                className="h-9 border-[var(--admin-border-default)] rounded-[var(--admin-radius-control)]"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="space-y-1">
                <RichSelect
                  label="ตำแหน่งงาน"
                  value={memberForm.position_id}
                  onValueChange={v => setMemberForm(prev => ({ ...prev, position_id: v }))}
                  data={positionRichOptions}
                  placeholder="เลือกตำแหน่ง..."
                />
              </div>
              <div className="space-y-1">
                <RichSelect
                  label="ระดับทีมงาน"
                  value={memberForm.level_id}
                  onValueChange={v => setMemberForm(prev => ({ ...prev, level_id: v }))}
                  data={levelRichOptions}
                  placeholder="เลือกระดับ..."
                />
              </div>
            </div>

            <div className="space-y-1">
              <Label className="text-xs">วันเดือนปีเปิด</Label>
              <DatePicker
                value={memberForm.joined_at}
                onChange={date => setMemberForm(prev => ({ ...prev, joined_at: date }))}
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="space-y-1">
                <Label className="text-xs">วันเริ่มฝึกงาน</Label>
                <DatePicker
                  value={memberForm.intern_start_at}
                  onChange={date => setMemberForm(prev => ({ ...prev, intern_start_at: date }))}
                />
              </div>
              <div className="space-y-1.5">
                <Label className="text-xs">วันสิ้นสุดฝึกงาน</Label>
                <DatePicker
                  value={memberForm.intern_end_at}
                  onChange={date => setMemberForm(prev => ({ ...prev, intern_end_at: date }))}
                />
                <div className="flex flex-wrap items-center gap-1.5 pt-1">
                  {[7, 14, 30].map(d => (
                    <Button
                      key={d}
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={() => handleExtendInternEndDate(d)}
                      className="h-7 px-2 text-[11px] rounded-lg border-[var(--admin-border-default)] bg-[var(--admin-surface-card)] hover:bg-[var(--admin-surface-subtle)]"
                    >
                      +{d} วัน
                    </Button>
                  ))}
                  <div className="flex items-center gap-1">
                    <Input
                      type="number"
                      min="1"
                      max="3650"
                      value={internExtendDays}
                      onChange={e => setInternExtendDays(e.target.value)}
                      placeholder="วัน"
                      className="h-7 w-16 px-2 text-xs rounded-lg border-[var(--admin-border-default)] bg-[var(--admin-surface-card)]"
                    />
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      disabled={!internExtendDays || Number(internExtendDays) <= 0}
                      onClick={() => {
                        const n = Number(internExtendDays);
                        if (n > 0) {
                          handleExtendInternEndDate(n);
                          setInternExtendDays('');
                        }
                      }}
                      className="h-7 px-2 text-[11px] rounded-lg border-[var(--admin-border-default)] bg-[var(--admin-surface-card)] hover:bg-[var(--admin-surface-subtle)]"
                    >
                      + เพิ่ม
                    </Button>
                  </div>
                </div>
              </div>
            </div>

            {selectedMember && selectedMember.level_id !== memberForm.level_id && (
              <div className="space-y-1 p-2.5 bg-[var(--admin-status-warning-bg)] border border-[var(--admin-status-warning-border)] rounded-[var(--admin-radius-control)]">
                <Label className="text-xs text-[var(--admin-status-warning-text)] font-bold">ระบุเหตุผลในการเปลี่ยนระดับ</Label>
                <Input
                  value={memberForm.level_change_reason}
                  onChange={e => setMemberForm(prev => ({ ...prev, level_change_reason: e.target.value }))}
                  placeholder="เช่น ผลงานโดดเด่นประจำเดือน / ผ่านฝึกงาน"
                  className="h-9 border-[var(--admin-status-warning-border)] rounded-[var(--admin-radius-control)]"
                />
              </div>
            )}

            <div className="space-y-1">
              <div className="flex justify-between items-center">
                <Label className="text-xs">ข้อความต้อนรับ</Label>
                <span className="text-xs text-[var(--admin-text-muted)]">{memberForm.notes.length}/100</span>
              </div>
              <Textarea
                value={memberForm.notes}
                onChange={e => {
                  if (e.target.value.length <= 100) {
                    setMemberForm(prev => ({ ...prev, notes: e.target.value }));
                  }
                }}
                maxLength={100}
                placeholder="กรอกข้อความต้อนรับ..."
                className="border-[var(--admin-border-default)] rounded-[var(--admin-radius-control)] h-16"
              />
            </div>
          </div>

          <DialogFooter>
            <Button variant="ghost" onClick={() => setMemberDialogOpen(false)} className="h-9 rounded-[var(--admin-radius-control)]">ยกเลิก</Button>
            <Button onClick={handleSubmitMember} disabled={submittingMember} className="gap-2 h-9 rounded-[var(--admin-radius-control)] bg-[var(--admin-accent-primary)] hover:bg-[var(--admin-accent-primary-hover)] text-white">
              {submittingMember && <Loader2 className="w-4 h-4 animate-spin" />}
              <Save className="w-4 h-4" />
              บันทึกข้อมูล
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* DIALOG 2: TIMELINE VIEW */}
      <Dialog open={timelineDialogOpen} onOpenChange={setTimelineDialogOpen}>
        <DialogContent className="max-w-md bg-[var(--admin-surface-section)] border-[var(--admin-border-default)] rounded-[var(--admin-radius-modal)] max-h-[85vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle className="text-lg font-bold text-[var(--admin-text-primary)] flex items-center gap-2">
              <History className="w-5 h-5 text-[var(--admin-status-info-text)]" />
              Timeline การทำงาน
            </DialogTitle>
            <DialogDescription className="text-xs text-[var(--admin-text-muted)]">
              บันทึกประวัติการเปลี่ยนตำแหน่ง เลื่อนระดับ พักงาน และลาออกของ {selectedMember?.nickname || selectedMember?.discord_user?.display_name}
            </DialogDescription>
          </DialogHeader>

          <div className="py-4">
            {loadingTimeline ? (
              <div className="text-center py-6 text-sm text-[var(--admin-text-muted)]"><Loader2 className="w-5 h-5 animate-spin mx-auto mb-2" />กำลังโหลดประวัติ...</div>
            ) : selectedTimeline.length === 0 ? (
              <div className="text-center py-6 text-sm text-[var(--admin-text-muted)]">ไม่มีประวัติกิจกรรมของสมาชิกรายนี้</div>
            ) : (
              <div className="relative pl-6 border-l border-[var(--admin-border-default)] space-y-6">
                {selectedTimeline.map(ev => (
                  <div key={ev.id} className="relative">
                    {/* Timeline dot */}
                    <div className="absolute -left-[30px] top-1.5 w-2 h-2 rounded-full bg-[var(--admin-accent-primary)] ring-4 ring-[var(--admin-surface-section)] shrink-0" />
                    
                    <div className="space-y-1">
                      <div className="flex items-center justify-between">
                        <Badge variant="outline" className="text-xs uppercase tracking-wider">
                          {ev.event_type}
                        </Badge>
                        <span className="text-xs text-[var(--admin-text-muted)]">
                          {new Date(ev.created_at).toLocaleString('th-TH', { year: 'numeric', month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit' })}
                        </span>
                      </div>
                      <p className="text-xs font-semibold text-[var(--admin-text-primary)] leading-relaxed">{ev.details}</p>
                      <span className="text-xs text-[var(--admin-text-muted)] block">
                        ดำเนินการโดย: {ev.profiles?.username || 'ระบบอัตโนมัติ'}
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </DialogContent>
      </Dialog>

      {/* DIALOG 3: AUDIT LOGS */}
      <Dialog open={auditLogDialogOpen} onOpenChange={setAuditLogDialogOpen}>
        <DialogContent className="max-w-2xl bg-[var(--admin-surface-section)] border-[var(--admin-border-default)] rounded-[var(--admin-radius-modal)] max-h-[85vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle className="text-lg font-bold text-[var(--admin-text-primary)] flex items-center gap-2">
              <History className="w-5 h-5 text-[var(--admin-accent-primary)]" />
              ประวัติระบบบสตาฟ (Audit Logs)
            </DialogTitle>
            <DialogDescription className="text-xs text-[var(--admin-text-muted)]">
              การเปลี่ยนแปลงข้อมูลสตาฟ ตำแหน่ง และระดับทุกจุดจะถูกบันทึกที่นี่
            </DialogDescription>
          </DialogHeader>

          <div className="py-2">
            {loadingAuditLogs ? (
              <div className="text-center py-6 text-sm text-[var(--admin-text-muted)]"><Loader2 className="w-5 h-5 animate-spin mx-auto mb-2" />กำลังโหลดประวัติระบบ...</div>
            ) : auditLogs.length === 0 ? (
              <div className="text-center py-6 text-sm text-[var(--admin-text-muted)]">ไม่มีประวัติกิจกรรมบันทึกไว้</div>
            ) : (
              <AdminDataTable>
                <AdminTable>
                  <AdminTableHeader>
                    <AdminTableRow>
                      <AdminTableHead>วัน/เวลา</AdminTableHead>
                      <AdminTableHead>การทำงาน</AdminTableHead>
                      <AdminTableHead>ผู้ดำเนินการ</AdminTableHead>
                      <AdminTableHead className="text-right">ข้อมูล</AdminTableHead>
                    </AdminTableRow>
                  </AdminTableHeader>
                  <AdminTableBody>
                    {auditLogs.map(log => (
                      <AdminTableRow key={log.id}>
                        <AdminTableCell className="font-mono text-xs">{new Date(log.created_at).toLocaleString('th-TH', { year: 'numeric', month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit', second: '2-digit' })}</AdminTableCell>
                        <AdminTableCell>
                          <Badge variant="outline" className="text-xs">
                            {log.action}
                          </Badge>
                        </AdminTableCell>
                        <AdminTableCell>{log.operator_name || 'System'}</AdminTableCell>
                        <AdminTableCell className="text-right">
                          <Button variant="ghost" size="sm" className="h-8 text-xs text-[var(--admin-accent-primary)] rounded-[var(--admin-radius-control)]" onClick={() => setSelectedAuditLog(log)}>
                            เปิดดู JSON
                          </Button>
                        </AdminTableCell>
                      </AdminTableRow>
                    ))}
                  </AdminTableBody>
                </AdminTable>
              </AdminDataTable>
            )}
          </div>
        </DialogContent>
      </Dialog>

      {/* JSON Viewer Dialog */}
      <Dialog open={selectedAuditLog !== null} onOpenChange={() => setSelectedAuditLog(null)}>
        <DialogContent className="max-w-md bg-[var(--admin-surface-section)] border-[var(--admin-border-default)] rounded-[var(--admin-radius-modal)]">
          <DialogHeader>
            <DialogTitle className="text-sm font-bold">ข้อมูลการเปลี่ยนแปลง (JSON)</DialogTitle>
            <DialogDescription className="sr-only">แสดงข้อมูลเปรียบเทียบก่อนและหลังแก้ไขในรูปแบบ JSON</DialogDescription>
          </DialogHeader>
          <div className="p-3 bg-zinc-900 rounded-[var(--admin-radius-control)] text-xs font-mono text-zinc-300 max-h-80 overflow-y-auto space-y-3">
            <div>
              <p className="text-amber-400 font-bold mb-1">// ข้อมูลก่อน</p>
              <pre className="whitespace-pre-wrap">{JSON.stringify(selectedAuditLog?.before_data || null, null, 2)}</pre>
            </div>
            <div className="border-t border-zinc-800 pt-3">
              <p className="text-green-400 font-bold mb-1">// ข้อมูลหลัง</p>
              <pre className="whitespace-pre-wrap">{JSON.stringify(selectedAuditLog?.after_data || null, null, 2)}</pre>
            </div>
          </div>
        </DialogContent>
      </Dialog>

      {/* DIALOG 4: POSITION ADD/EDIT */}
      <Dialog open={posDialogOpen} onOpenChange={setPosDialogOpen}>
        <DialogContent className="max-w-sm bg-[var(--admin-surface-section)] border-[var(--admin-border-default)] rounded-[var(--admin-radius-modal)]">
          <DialogHeader>
            <DialogTitle className="text-base font-bold text-[var(--admin-text-primary)]">
              {posForm.id ? 'แก้ไขตำแหน่ง' : 'เพิ่มตำแหน่งใหม่'}
            </DialogTitle>
            <DialogDescription className="sr-only">ตั้งค่าข้อมูลตำแหน่งสตาฟในระบบ</DialogDescription>
          </DialogHeader>
          <div className="space-y-3 my-2 text-xs">
            <div className="space-y-1">
              <Label className="text-xs">ชื่อตำแหน่ง</Label>
              <Input
                value={posForm.name}
                onChange={e => setPosForm(prev => ({ ...prev, name: e.target.value }))}
                placeholder="เช่น Barista / Manager"
                className="h-9 border-[var(--admin-border-default)] rounded-[var(--admin-radius-control)]"
              />
            </div>
            <div className="space-y-1">
              <Label className="text-xs">Discord Role ID</Label>
              <Input
                value={posForm.discord_role_id}
                onChange={e => setPosForm(prev => ({ ...prev, discord_role_id: e.target.value }))}
                placeholder="พิมพ์ยศ ID จากดิสคอร์ด..."
                className="h-9 border-[var(--admin-border-default)] rounded-[var(--admin-radius-control)]"
              />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1">
                <Label className="text-xs">สียศ (HEX)</Label>
                <div className="flex gap-2 items-center">
                  <Input
                    type="color"
                    value={posForm.color.startsWith('#') && posForm.color.length === 7 ? posForm.color : '#ffffff'}
                    onChange={e => setPosForm(prev => ({ ...prev, color: e.target.value }))}
                    className="w-10 h-9 p-0 border border-[var(--admin-border-default)] rounded-[var(--admin-radius-control)] cursor-pointer"
                  />
                  <Input
                    value={posForm.color}
                    onChange={e => setPosForm(prev => ({ ...prev, color: e.target.value }))}
                    placeholder="#ffffff"
                    className="h-9 border-[var(--admin-border-default)] rounded-[var(--admin-radius-control)] font-mono text-center"
                  />
                </div>
              </div>
              <div className="space-y-1">
                <RichSelect
                  label="การเปิดใช้งาน"
                  value={posForm.is_active ? 'yes' : 'no'}
                  onValueChange={v => setPosForm(prev => ({ ...prev, is_active: v === 'yes' }))}
                  data={ACTIVE_STATUS_RICH_OPTIONS}
                  placeholder="เลือกสถานะ..."
                />
              </div>
            </div>
          </div>
          <DialogFooter>
            <Button variant="ghost" onClick={() => setPosDialogOpen(false)} className="h-9 rounded-[var(--admin-radius-control)]">ยกเลิก</Button>
            <Button onClick={handleSubmitPos} disabled={submittingPos} className="gap-2 h-9 rounded-[var(--admin-radius-control)] bg-[var(--admin-accent-primary)] hover:bg-[var(--admin-accent-primary-hover)] text-white">
              {submittingPos && <Loader2 className="w-4 h-4 animate-spin" />}
              บันทึก
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* DIALOG 5: LEVEL ADD/EDIT */}
      <Dialog open={levelDialogOpen} onOpenChange={setLevelDialogOpen}>
        <DialogContent className="max-w-sm bg-[var(--admin-surface-section)] border-[var(--admin-border-default)] rounded-[var(--admin-radius-modal)]">
          <DialogHeader>
            <DialogTitle className="text-base font-bold text-[var(--admin-text-primary)]">
              {levelForm.id ? 'แก้ไขระดับ' : 'เพิ่มระดับใหม่'}
            </DialogTitle>
            <DialogDescription className="sr-only">ตั้งค่าข้อมูลระดับของสตาฟและการสลับยศ</DialogDescription>
          </DialogHeader>
          <div className="space-y-3 my-2 text-xs">
            <div className="space-y-1">
              <Label className="text-xs">ชื่อระดับ</Label>
              <Input
                value={levelForm.name}
                onChange={e => setLevelForm(prev => ({ ...prev, name: e.target.value }))}
                placeholder="เช่น Trainee / Lead"
                className="h-9 border-[var(--admin-border-default)] rounded-[var(--admin-radius-control)]"
              />
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="space-y-1">
                <RichSelect
                  label="ระดับเมื่อเลื่อนขั้น"
                  value={levelForm.next_level_id || 'none'}
                  onValueChange={v => setLevelForm(prev => ({ ...prev, next_level_id: v === 'none' ? null : v }))}
                  data={nextLevelOptions}
                  placeholder="ไม่มี"
                />
              </div>
              <div className="space-y-1">
                <RichSelect
                  label="ระดับเมื่อลดขั้น"
                  value={levelForm.prev_level_id || 'none'}
                  onValueChange={v => setLevelForm(prev => ({ ...prev, prev_level_id: v === 'none' ? null : v }))}
                  data={prevLevelOptions}
                  placeholder="ไม่มี"
                />
              </div>
            </div>
            <div className="space-y-1">
              <Label className="text-xs">Discord Role ID (ผูกยศเพื่อ Sync)</Label>
              <Input
                value={levelForm.discord_role_id}
                onChange={e => setLevelForm(prev => ({ ...prev, discord_role_id: e.target.value }))}
                placeholder="พิมพ์ยศ ID จากดิสคอร์ด (เลือกเติมได้)..."
                className="h-9 border-[var(--admin-border-default)] rounded-[var(--admin-radius-control)]"
              />
            </div>
            <div className="space-y-1">
              <RichSelect
                label="การเปิดใช้งาน"
                value={levelForm.is_active ? 'yes' : 'no'}
                onValueChange={v => setLevelForm(prev => ({ ...prev, is_active: v === 'yes' }))}
                data={ACTIVE_STATUS_RICH_OPTIONS}
                placeholder="เลือกสถานะ..."
              />
            </div>
          </div>
          <DialogFooter>
            <Button variant="ghost" onClick={() => setLevelDialogOpen(false)} className="h-9 rounded-[var(--admin-radius-control)]">ยกเลิก</Button>
            <Button onClick={handleSubmitLevel} disabled={submittingLevel} className="gap-2 h-9 rounded-[var(--admin-radius-control)] bg-[var(--admin-accent-primary)] hover:bg-[var(--admin-accent-primary-hover)] text-white">
              {submittingLevel && <Loader2 className="w-4 h-4 animate-spin" />}
              บันทึก
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

    </div>
  );
}
