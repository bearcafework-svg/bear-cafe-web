import React, { useState, useRef, useEffect } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { ChevronDown, ArrowRight } from 'lucide-react';
import { cn } from '@/lib/utils';

export interface SubMenuItem {
  id?: string;
  label: string;
  description: string;
  icon: React.ElementType;
  link?: string;
  onClick?: () => void;
}

export interface SubMenu {
  title: string;
  items: SubMenuItem[];
}

export interface NavItem {
  id: string | number;
  label: string;
  link?: string;
  subMenus?: SubMenu[];
  onClick?: () => void;
}

export interface DropdownNavigationProps {
  navItems: NavItem[];
  activeId?: string;
  onItemClick?: (id: string) => void;
  className?: string;
}

export function DropdownNavigation({
  navItems,
  activeId,
  onItemClick,
  className,
}: DropdownNavigationProps) {
  const [openNavId, setOpenNavId] = useState<string | number | null>(null);
  const containerRef = useRef<HTMLDivElement>(null);
  const timeoutRef = useRef<NodeJS.Timeout | null>(null);

  const handleMouseEnter = (id: string | number, hasSub: boolean) => {
    if (timeoutRef.current) clearTimeout(timeoutRef.current);
    if (hasSub) {
      setOpenNavId(id);
    } else {
      setOpenNavId(null);
    }
  };

  const handleMouseLeave = () => {
    timeoutRef.current = setTimeout(() => {
      setOpenNavId(null);
    }, 180);
  };

  // Close on outside click
  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(event.target as Node)) {
        setOpenNavId(null);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      if (timeoutRef.current) clearTimeout(timeoutRef.current);
    };
  }, []);

  const currentOpenItem = navItems.find((item) => item.id === openNavId);

  return (
    <div
      ref={containerRef}
      onMouseLeave={handleMouseLeave}
      className={cn('relative z-40', className)}
    >
      {/* Top Navbar Row */}
      <nav className="flex items-center gap-1 p-1.5 rounded-[var(--admin-radius-card)] bg-[var(--admin-surface-card)] border border-[var(--admin-border-default)] shadow-xs">
        {navItems.map((item) => {
          const hasSub = Boolean(item.subMenus && item.subMenus.length > 0);
          const isOpen = openNavId === item.id;
          const isItemActive =
            hasSub &&
            item.subMenus?.some((sub) =>
              sub.items.some((subItem) => subItem.id === activeId)
            );

          return (
            <div
              key={item.id}
              className="relative"
              onMouseEnter={() => handleMouseEnter(item.id, hasSub)}
            >
              <button
                type="button"
                onClick={() => {
                  if (hasSub) {
                    setOpenNavId(isOpen ? null : item.id);
                  } else if (item.onClick) {
                    item.onClick();
                  } else if (item.link) {
                    window.location.href = item.link;
                  }
                }}
                className={cn(
                  'flex items-center gap-1.5 px-3.5 py-1.5 rounded-[var(--admin-radius-control)] text-xs sm:text-sm font-medium transition-all duration-200 select-none cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--admin-accent-amber)]',
                  isOpen
                    ? 'bg-[var(--admin-accent-amber-soft)] text-[var(--admin-accent-amber)] font-semibold'
                    : isItemActive
                    ? 'bg-[var(--admin-accent-amber-soft)] text-[var(--admin-accent-amber)] font-semibold'
                    : 'text-[var(--admin-text-body)] hover:text-[var(--admin-text-heading)] hover:bg-[var(--admin-surface-subtle)]'
                )}
              >
                <span>{item.label}</span>
                {hasSub && (
                  <ChevronDown
                    className={cn(
                      'w-3.5 h-3.5 transition-transform duration-200 opacity-60',
                      isOpen && 'rotate-180 opacity-100 text-[var(--admin-accent-amber)]'
                    )}
                  />
                )}
              </button>
            </div>
          );
        })}
      </nav>

      {/* Animated Dropdown Mega Menu */}
      <AnimatePresence>
        {currentOpenItem && currentOpenItem.subMenus && (
          <motion.div
            initial={{ opacity: 0, y: 10, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 8, scale: 0.98 }}
            transition={{ duration: 0.18, ease: 'easeOut' }}
            onMouseEnter={() => {
              if (timeoutRef.current) clearTimeout(timeoutRef.current);
            }}
            className="absolute left-0 top-full mt-2 w-max max-w-[92vw] min-w-[300px] sm:min-w-[560px] lg:min-w-[640px] rounded-[var(--admin-radius-section)] bg-[var(--admin-surface-card)] border border-[var(--admin-border-default)] shadow-2xl p-4 sm:p-5 overflow-hidden z-50"
          >
            <div
              className={cn(
                'grid gap-6',
                currentOpenItem.subMenus.length === 1
                  ? 'grid-cols-1'
                  : currentOpenItem.subMenus.length === 2
                  ? 'grid-cols-1 sm:grid-cols-2'
                  : 'grid-cols-1 sm:grid-cols-2 lg:grid-cols-3'
              )}
            >
              {currentOpenItem.subMenus.map((subMenu, idx) => (
                <div key={idx} className="space-y-2">
                  <div className="flex items-center gap-2 px-2 pb-1 border-b border-[var(--admin-border-subtle)]">
                    <span className="text-xs font-bold uppercase tracking-wider text-[var(--admin-accent-amber)]">
                      {subMenu.title}
                    </span>
                  </div>

                  <div className="space-y-1 pt-1">
                    {subMenu.items.map((subItem, itemIdx) => {
                      const Icon = subItem.icon;
                      const isSubActive = activeId && subItem.id === activeId;

                      return (
                        <button
                          key={itemIdx}
                          type="button"
                          onClick={() => {
                            setOpenNavId(null);
                            if (subItem.onClick) {
                              subItem.onClick();
                            } else if (subItem.id && onItemClick) {
                              onItemClick(subItem.id);
                            } else if (subItem.link) {
                              window.location.href = subItem.link;
                            }
                          }}
                          className={cn(
                            'w-full flex items-start gap-3 p-2.5 rounded-[var(--admin-radius-card)] text-left transition-all group cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--admin-accent-amber)] focus-visible:bg-[var(--admin-accent-amber-soft)]',
                            isSubActive
                              ? 'bg-[var(--admin-accent-amber-soft)] border border-[var(--admin-status-warning-border)] text-[var(--admin-text-heading)]'
                              : 'hover:bg-[var(--admin-surface-subtle)] border border-transparent text-[var(--admin-text-body)]'
                          )}
                        >
                          <div
                            className={cn(
                              'w-8 h-8 rounded-[var(--admin-radius-control)] flex items-center justify-center shrink-0 transition-colors',
                              isSubActive
                                ? 'bg-[var(--admin-accent-amber)] text-white font-bold shadow-xs'
                                : 'bg-[var(--admin-surface-subtle)] text-[var(--admin-text-muted)] group-hover:bg-[var(--admin-accent-amber-soft)] group-hover:text-[var(--admin-accent-amber)]'
                            )}
                          >
                            <Icon className="w-4 h-4" />
                          </div>

                          <div className="flex-1 min-w-0">
                            <div className="flex items-center gap-1.5">
                              <span
                                className={cn(
                                  'text-xs sm:text-sm font-semibold truncate',
                                  isSubActive
                                    ? 'text-[var(--admin-accent-amber)]'
                                    : 'text-[var(--admin-text-body)] group-hover:text-[var(--admin-accent-amber)]'
                                )}
                              >
                                {subItem.label}
                              </span>
                              {isSubActive && (
                                <span className="w-1.5 h-1.5 rounded-full bg-[var(--admin-accent-amber)]" />
                              )}
                            </div>
                            <p className="text-[11px] text-[var(--admin-text-muted)] line-clamp-2 leading-tight mt-0.5">
                              {subItem.description}
                            </p>
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </div>
              ))}
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

export default DropdownNavigation;
