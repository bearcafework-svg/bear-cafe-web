import React from 'react';
import { Link, useLocation } from 'react-router-dom';
import { Shield, FileText, Database, ArrowLeft, Bot, Sparkles } from 'lucide-react';
import { t } from '@/content';

interface PolicyNavTabsProps {
  showBackToHome?: boolean;
  variant?: 'auto' | 'community' | 'kuma';
}

export const PolicyNavTabs: React.FC<PolicyNavTabsProps> = ({ 
  showBackToHome = false,
  variant = 'auto'
}) => {
  const location = useLocation();
  const currentPath = location.pathname;

  const isKuma = variant === 'kuma' || (variant === 'auto' && (
    currentPath === '/term-of-service' || 
    currentPath === '/privacy-policy' || 
    currentPath.startsWith('/kuma')
  ));

  const communityTabs = [
    {
      label: t('legal.tabs.termsLabel'),
      enLabel: 'Terms',
      path: '/terms',
      icon: FileText,
      description: t('legal.tabs.termsDesc'),
    },
    {
      label: t('legal.tabs.privacyLabel'),
      enLabel: 'Privacy',
      path: '/privacy',
      icon: Shield,
      description: t('legal.tabs.privacyDesc'),
    },
    {
      label: t('legal.tabs.permissionsLabel'),
      enLabel: 'Permissions',
      path: '/privacy/permissions',
      icon: Database,
      description: t('legal.tabs.permissionsDesc'),
    },
  ];

  const kumaTabs = [
    {
      label: t('legal.tabs.kumaTermsLabel'),
      enLabel: 'Terms of Service',
      path: '/term-of-service',
      icon: FileText,
      description: t('legal.tabs.kumaTermsDesc'),
    },
    {
      label: t('legal.tabs.kumaPrivacyLabel'),
      enLabel: 'Privacy Policy',
      path: '/privacy-policy',
      icon: Shield,
      description: t('legal.tabs.kumaPrivacyDesc'),
    },
  ];

  const activeTabs = isKuma ? kumaTabs : communityTabs;

  return (
    <div className="w-full flex flex-col sm:flex-row items-center justify-between gap-3 py-1">
      <div className="flex items-center gap-2 self-start sm:self-center">
        {showBackToHome && (
          <Link
            to="/"
            className="inline-flex items-center gap-1.5 text-xs sm:text-sm font-medium text-muted-foreground hover:text-foreground transition-colors mr-2"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>{t('legal.common.backToHome')}</span>
          </Link>
        )}

        {/* Cross switcher pill between Community & Kuma Bot */}
        {isKuma ? (
          <Link
            to="/terms"
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-medium text-foreground/85 hover:text-foreground cafe-kraft-surface hover:bg-[hsl(var(--cafe-note))] transition-colors"
            title={t('legal.common.switchToCommunityTitle')}
          >
            <Sparkles className="w-3.5 h-3.5 text-primary" />
            <span>{t('legal.common.switchToCommunity')}</span>
          </Link>
        ) : (
          <Link
            to="/term-of-service"
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-medium text-foreground/85 hover:text-foreground cafe-kraft-surface hover:bg-[hsl(var(--cafe-note))] transition-colors"
            title={t('legal.common.switchToKumaTitle')}
          >
            <Bot className="w-3.5 h-3.5 text-primary" />
            <span>{t('legal.common.switchToKuma')}</span>
          </Link>
        )}
      </div>

      {/* Pill Navigation Tabs (Cozy Café Menu Bar) */}
      <nav
        aria-label="Legal & Privacy Navigation"
        className="flex items-center p-1.5 rounded-2xl bg-[hsl(var(--cafe-paper-card))] border-[1.5px] border-[hsl(var(--cafe-ink-soft))] shadow-[3px_3px_0_0_var(--cafe-shadow-ink)] max-w-full overflow-x-auto no-scrollbar w-full sm:w-auto"
      >
        <div className="flex items-center gap-1.5 shrink-0 w-full sm:w-auto justify-start sm:justify-center">
          {activeTabs.map((tab) => {
            const Icon = tab.icon;
            const isActive = currentPath === tab.path || 
              (tab.path === '/term-of-service' && (currentPath === '/kuma/terms' || currentPath === '/kuma/term-of-service')) ||
              (tab.path === '/privacy-policy' && (currentPath === '/kuma/privacy' || currentPath === '/kuma/privacy-policy'));

            return (
              <Link
                key={tab.path}
                to={tab.path}
                className={`inline-flex items-center gap-2 px-3.5 sm:px-4 py-2 rounded-xl text-xs sm:text-sm font-medium transition-all duration-200 whitespace-nowrap ${
                  isActive
                    ? 'cafe-sticker-btn bg-primary text-primary-foreground font-semibold'
                    : 'text-muted-foreground hover:text-foreground hover:bg-[hsl(var(--cafe-kraft))]/60 border border-transparent'
                }`}
                title={tab.description}
              >
                <Icon className={`w-3.5 h-3.5 sm:w-4 sm:h-4 ${isActive ? 'text-primary-foreground' : 'text-muted-foreground'}`} />
                <span>{tab.label}</span>
                <span className="text-[11px] opacity-75 font-normal hidden md:inline">({tab.enLabel})</span>
              </Link>
            );
          })}
        </div>
      </nav>
    </div>
  );
};
