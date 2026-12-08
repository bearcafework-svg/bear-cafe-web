import { t } from '@/content';
import { ChristmasTileStrip } from '@/components/christmas/ChristmasTileStrip';
import { useChristmasTheme } from '@/lib/seasonal-theme';

export function Footer() {
  const isChristmas = useChristmasTheme();

  return (
    <footer className="w-full bg-gradient-to-t from-latte/50 to-transparent dark:from-coffee/50 dark:to-transparent border-t border-latte/30 dark:border-coffee/30 py-4 sm:py-6 px-4">
      {isChristmas && (
        <ChristmasTileStrip
          name="xmas-pine-garland"
          desktopHeight={20}
          mobileHeight={16}
          className="max-w-7xl mx-auto mb-3 sm:mb-4"
        />
      )}
      <div className="max-w-4xl mx-auto text-center space-y-2 sm:space-y-3">
        <p className="text-xs sm:text-sm font-semibold text-foreground">
          © 2026 BEAR CAFE by Zeabiu. All rights reserved.
        </p>
        <p className="text-[10px] sm:text-xs text-muted-foreground leading-relaxed">
          All illustrations, UI designs, layouts, concepts, visual styles, and creative elements on this website are protected by copyright law.
        </p>
        <p className="text-[10px] sm:text-xs text-muted-foreground leading-relaxed">
          Unauthorized use, reproduction, imitation, or redistribution in any form is strictly prohibited.
        </p>
        <div className="pt-2 flex flex-wrap items-center justify-center gap-x-4 gap-y-1.5 text-[11px] sm:text-xs">
          <a
            href="/terms"
            className="text-honey hover:underline font-medium transition-colors"
          >
            {t('layout.footer.terms')}
          </a>
          <span className="text-muted-foreground/40 hidden sm:inline">•</span>
          <a
            href="/privacy"
            className="text-honey hover:underline font-medium transition-colors"
          >
            {t('layout.footer.privacy')}
          </a>
          <span className="text-muted-foreground/40 hidden sm:inline">•</span>
          <a
            href="/privacy/permissions"
            className="text-honey hover:underline font-medium transition-colors"
          >
            {t('layout.footer.dataPermissions')}
          </a>
        </div>
      </div>
    </footer>
  );
}
