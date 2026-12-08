import React, { useEffect, useState } from 'react';
import { ArrowLeftRight, Users, ShieldBan, Trash2 } from 'lucide-react';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { RoleTransferManagement } from '@/components/admin/RoleTransferManagement';
import { BulkRoleManagement } from '@/components/admin/BulkRoleManagement';
import { NonTransferableRolesManagement } from '@/components/admin/NonTransferableRolesManagement';
import { RolesToDeleteManagement } from '@/components/admin/RolesToDeleteManagement';

export type DiscordRolesHubTab = 'transfer' | 'bulk' | 'non-transferable' | 'delete-on-transfer';

interface DiscordRolesHubProps {
  defaultTab?: DiscordRolesHubTab;
}

export function DiscordRolesHub({ defaultTab = 'transfer' }: DiscordRolesHubProps) {
  const [activeTab, setActiveTab] = useState<DiscordRolesHubTab>(defaultTab);

  useEffect(() => {
    setActiveTab(defaultTab);
  }, [defaultTab]);

  return (
    <div className="space-y-6">
      <Tabs
        value={activeTab}
        onValueChange={(value) => setActiveTab(value as DiscordRolesHubTab)}
        className="w-full space-y-6"
      >
        <TabsList className="bg-[var(--admin-surface-subtle)] p-1.5 rounded-[var(--admin-radius-card)] border border-[var(--admin-border-default)] grid grid-cols-2 lg:grid-cols-4 h-auto gap-1">
          <TabsTrigger
            value="transfer"
            className="rounded-[var(--admin-radius-control)] py-2.5 px-3 text-xs sm:text-sm font-bold gap-2 data-[state=active]:bg-[var(--admin-surface-card)] data-[state=active]:text-[var(--admin-text-heading)] data-[state=active]:shadow-xs"
          >
            <ArrowLeftRight className="w-4 h-4 text-[var(--admin-accent-amber)] shrink-0" />
            <span className="truncate">โอนย้ายยศ</span>
          </TabsTrigger>

          <TabsTrigger
            value="bulk"
            className="rounded-[var(--admin-radius-control)] py-2.5 px-3 text-xs sm:text-sm font-bold gap-2 data-[state=active]:bg-[var(--admin-surface-card)] data-[state=active]:text-[var(--admin-text-heading)] data-[state=active]:shadow-xs"
          >
            <Users className="w-4 h-4 text-[var(--admin-status-info)] shrink-0" />
            <span className="truncate">จัดการยศกลุ่ม</span>
          </TabsTrigger>

          <TabsTrigger
            value="non-transferable"
            className="rounded-[var(--admin-radius-control)] py-2.5 px-3 text-xs sm:text-sm font-bold gap-2 data-[state=active]:bg-[var(--admin-surface-card)] data-[state=active]:text-[var(--admin-text-heading)] data-[state=active]:shadow-xs"
          >
            <ShieldBan className="w-4 h-4 text-[var(--admin-status-warning)] shrink-0" />
            <span className="truncate">บทบาทห้ามย้าย</span>
          </TabsTrigger>

          <TabsTrigger
            value="delete-on-transfer"
            className="rounded-[var(--admin-radius-control)] py-2.5 px-3 text-xs sm:text-sm font-bold gap-2 data-[state=active]:bg-[var(--admin-surface-card)] data-[state=active]:text-[var(--admin-text-heading)] data-[state=active]:shadow-xs"
          >
            <Trash2 className="w-4 h-4 text-[var(--admin-status-danger)] shrink-0" />
            <span className="truncate">ยศที่ต้องลบเมื่อย้าย</span>
          </TabsTrigger>
        </TabsList>

        <TabsContent value="transfer" className="mt-0">
          <RoleTransferManagement />
        </TabsContent>

        <TabsContent value="bulk" className="mt-0">
          <BulkRoleManagement />
        </TabsContent>

        <TabsContent value="non-transferable" className="mt-0">
          <NonTransferableRolesManagement />
        </TabsContent>

        <TabsContent value="delete-on-transfer" className="mt-0">
          <RolesToDeleteManagement />
        </TabsContent>
      </Tabs>
    </div>
  );
}
