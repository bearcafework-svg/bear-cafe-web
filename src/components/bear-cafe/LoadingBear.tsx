import { t } from '@/content';
import { DiscordServersSkeleton } from '@/components/bear-cafe/PageSkeletons';
import { SkeletonBlock } from '@/components/bear-cafe/SkeletonBlock';
import { Doodle } from '@/components/ui/Doodle';

interface LoadingBearProps {
  message?: string;
}

function NavbarBoneHeader() {
  return (
    <header
      aria-hidden="true"
      className="sticky top-0 z-40 w-full bg-[hsl(var(--cafe-paper-card))]/90 backdrop-blur-md border-b border-[hsl(var(--cafe-ink-soft))]/40"
    >
      <div className="w-full px-3 sm:px-6 lg:px-8 h-14 sm:h-16 flex items-center justify-between gap-2 sm:gap-4">
        <div className="flex items-center gap-2 sm:gap-2.5">
          <SkeletonBlock className="w-9 h-9 rounded-2xl shrink-0" />
          <SkeletonBlock className="h-5 w-24 sm:w-28 rounded-full" />
        </div>
        <div className="flex items-center gap-1.5 sm:gap-2.5">
          <SkeletonBlock className="h-9 w-9 rounded-xl" />
          <SkeletonBlock className="h-9 w-9 rounded-xl" />
          <SkeletonBlock className="h-9 w-9 rounded-xl" />
          <SkeletonBlock className="h-9 sm:h-10 w-24 sm:w-28 rounded-full" />
        </div>
      </div>
    </header>
  );
}

export function LoadingBear({ message }: LoadingBearProps) {
  return (
    <div className="w-full flex-1 flex flex-col">
      {message && (
        <div className="flex justify-center pt-4 px-4">
          <div className="inline-flex items-center gap-2 px-4 py-1.5 rounded-full cafe-note-surface text-xs sm:text-sm font-medium text-foreground">
            <Doodle name="loading-spinner" className="w-4 h-4 animate-spin text-primary shrink-0" />
            <span>{message}</span>
          </div>
        </div>
      )}
      <DiscordServersSkeleton />
    </div>
  );
}

interface LoadingPageProps {
  message?: string;
}

export function LoadingPage({ message = t('layout.loading.default') }: LoadingPageProps) {
  return (
    <div className="min-h-screen flex flex-col cafe-paper-bg text-foreground">
      <NavbarBoneHeader />
      <LoadingBear message={message} />
    </div>
  );
}
