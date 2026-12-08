import React, { useEffect, useState } from 'react';
import { Users, ShieldCheck } from 'lucide-react';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { StaffManagement } from '@/components/admin/StaffManagement';
import { PermissionsManagement } from '@/components/admin/PermissionsManagement';

export type StaffAndPermissionsTab = 'staff' | 'permissions';

interface StaffAndPermissionsHubProps {
  currentUser: any;
  isOwner: boolean;
  defaultTab?: StaffAndPermissionsTab;
}

export function StaffAndPermissionsHub({
  currentUser,
  isOwner,
  defaultTab = 'staff',
}: StaffAndPermissionsHubProps) {
  const safeDefaultTab: StaffAndPermissionsTab =
    defaultTab === 'permissions' && isOwner ? 'permissions' : 'staff';

  const [activeTab, setActiveTab] = useState<StaffAndPermissionsTab>(safeDefaultTab);

  useEffect(() => {
    setActiveTab(defaultTab === 'permissions' && isOwner ? 'permissions' : 'staff');
  }, [defaultTab, isOwner]);

  if (!isOwner) {
    return <StaffManagement currentUser={currentUser} isOwner={false} />;
  }

  return (
    <div className="space-y-6">
      <Tabs
        value={activeTab}
        onValueChange={(value) => setActiveTab(value as StaffAndPermissionsTab)}
        className="w-full space-y-6"
      >
        <TabsList className="bg-[var(--admin-surface-subtle)] p-1.5 rounded-[var(--admin-radius-card)] border border-[var(--admin-border-default)] grid grid-cols-2 h-auto gap-1 max-w-md">
          <TabsTrigger
            value="staff"
            className="rounded-[var(--admin-radius-control)] py-2.5 px-4 text-xs sm:text-sm font-bold gap-2 data-[state=active]:bg-[var(--admin-surface-card)] data-[state=active]:text-[var(--admin-text-heading)] data-[state=active]:shadow-xs"
          >
            <Users className="w-4 h-4 text-[var(--admin-accent-amber)] shrink-0" />
            <span>จัดการทีมงาน</span>
          </TabsTrigger>

          <TabsTrigger
            value="permissions"
            className="rounded-[var(--admin-radius-control)] py-2.5 px-4 text-xs sm:text-sm font-bold gap-2 data-[state=active]:bg-[var(--admin-surface-card)] data-[state=active]:text-[var(--admin-text-heading)] data-[state=active]:shadow-xs"
          >
            <ShieldCheck className="w-4 h-4 text-[var(--admin-status-info)] shrink-0" />
            <span>จัดการสิทธิ์</span>
          </TabsTrigger>
        </TabsList>

        <TabsContent value="staff" className="mt-0">
          <StaffManagement currentUser={currentUser} isOwner={isOwner} />
        </TabsContent>

        <TabsContent value="permissions" className="mt-0">
          <PermissionsManagement />
        </TabsContent>
      </Tabs>
    </div>
  );
}
