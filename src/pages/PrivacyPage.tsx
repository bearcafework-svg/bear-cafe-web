import React, { useState, useEffect } from 'react';
import { Link, useNavigate, useLocation } from 'react-router-dom';
import { motion } from 'framer-motion';
import { BearLogo } from '@/components/bear-cafe/BearLogo';
import { AnimatedThemeToggler } from '@/components/ui/animated-theme-toggler';
import { Button } from '@/components/ui/button';
import { PolicyNavTabs } from '@/components/bear-cafe/PolicyNavTabs';
import { CozyPageFooter } from '@/components/bear-cafe/CozyPageFooter';
import { ChristmasDoodle } from '@/components/christmas/ChristmasDoodle';
import { useSeoMeta } from '@/lib/seo';
import {
  ArrowLeft,
  ArrowUp,
  CheckCircle2,
  Clock,
  Database,
  ExternalLink,
  FileText,
  Globe,
  Lock,
  MessageCircle,
  ShieldCheck,
  UserCheck,
} from 'lucide-react';

interface TocItem {
  id: string;
  title: string;
  icon: React.ElementType;
}

const LAST_UPDATED = '16 ธันวาคม 2026';

const TOC_SECTIONS: TocItem[] = [
  { id: 'collection', title: '1. ข้อมูลที่เราจัดเก็บ', icon: Database },
  { id: 'discord-permissions', title: '2. สิทธิ์ Discord และการยกเลิก', icon: Lock },
  { id: 'third-parties', title: '3. ผู้ให้บริการภายนอก', icon: Globe },
  { id: 'retention', title: '4. ระยะเวลาการจัดเก็บ', icon: Clock },
  { id: 'security', title: '5. การรักษาความปลอดภัย', icon: ShieldCheck },
  { id: 'pdpa-rights', title: '6. สิทธิของคุณตาม PDPA', icon: UserCheck },
  { id: 'contact', title: '7. ช่องทางติดต่อ', icon: MessageCircle },
];

export default function PrivacyPage() {
  const navigate = useNavigate();
  const location = useLocation();
  const [activeSection, setActiveSection] = useState<string>('collection');
  const [showScrollTop, setShowScrollTop] = useState(false);

  useSeoMeta({
    title: 'นโยบายความเป็นส่วนตัว | Bear Café',
    description:
      'นโยบายความเป็นส่วนตัว การจัดเก็บข้อมูล สิทธิ์การเชื่อมต่อ Discord และวิธียกเลิกสิทธิ์บนเว็บไซต์ Bear Café',
    path: '/privacy',
  });

  useEffect(() => {
    const handleScroll = () => {
      setShowScrollTop(window.scrollY > 360);
      const scrollPos = window.scrollY + 180;
      for (let i = TOC_SECTIONS.length - 1; i >= 0; i--) {
        const el = document.getElementById(TOC_SECTIONS[i].id);
        if (el && el.offsetTop <= scrollPos) {
          setActiveSection(TOC_SECTIONS[i].id);
          break;
        }
      }
    };
    window.addEventListener('scroll', handleScroll, { passive: true });
    return () => window.removeEventListener('scroll', handleScroll);
  }, []);

  useEffect(() => {
    if (location.hash) {
      const id = location.hash.replace('#', '');
      const el = document.getElementById(id);
      if (el) {
        setTimeout(() => {
          el.scrollIntoView({ behavior: 'smooth', block: 'start' });
          setActiveSection(id);
        }, 120);
      }
    }
  }, [location.hash]);

  const scrollToSection = (id: string) => {
    const el = document.getElementById(id);
    if (el) {
      el.scrollIntoView({ behavior: 'smooth', block: 'start' });
      setActiveSection(id);
    }
  };

  return (
    <div className="min-h-screen cafe-paper-bg text-foreground transition-colors selection:bg-amber-500/30 selection:text-foreground flex flex-col font-sans">
      {/* Top Header */}
      <header className="sticky top-0 z-40 w-full backdrop-blur-xl bg-[hsl(var(--cafe-paper-card))]/92 border-b border-dashed border-[hsl(var(--cafe-ink-soft))]">
        <div className="w-full px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-4">
          <div
            onClick={() => navigate('/')}
            className="flex items-center gap-3 cursor-pointer group"
          >
            <div className="group-hover:scale-105 transition-transform">
              <BearLogo size="sm" noFloat />
            </div>
            <span className="font-semibold text-base sm:text-lg text-foreground tracking-tight flex items-center gap-2">
              Bear Café
              <span className="cafe-receipt-label font-semibold px-2.5 py-0.5 rounded-full cafe-kraft-surface text-foreground/80 hidden sm:inline-block">
                PRIVACY
              </span>
            </span>
          </div>

          <div className="flex items-center gap-2 sm:gap-3">
            <AnimatedThemeToggler variant="circle" />
            <Button
              variant="outline"
              size="sm"
              onClick={() => navigate('/')}
              className="rounded-full cafe-sticker-btn bg-[hsl(var(--cafe-paper-card))] hover:bg-[hsl(var(--cafe-kraft))] text-foreground text-xs sm:text-sm font-medium px-3.5"
            >
              <ArrowLeft className="w-4 h-4 mr-1.5" />
              กลับหน้าหลัก
            </Button>
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="mx-auto flex w-full max-w-6xl min-w-0 flex-col gap-6 px-4 py-6 sm:gap-8 sm:px-6 sm:py-8 flex-1">
        {/* Hero Banner */}
        <motion.div
          initial={{ opacity: 0.92, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.3 }}
          className="relative overflow-hidden rounded-2xl sm:rounded-3xl bg-cover bg-center bg-no-repeat border-[1.5px] border-[hsl(var(--cafe-ink-soft))] shadow-[4px_4px_0_0_var(--cafe-shadow-ink)]"
          style={{
            backgroundImage:
              "linear-gradient(to top, rgba(20,16,14,0.92) 0%, rgba(20,16,14,0.68) 55%, rgba(20,16,14,0.45) 100%), url('/banner/welcome_banner.jpg')",
          }}
        >
          <div className="flex flex-col justify-center gap-2.5 px-5 py-7 sm:px-8 sm:py-9 lg:px-10">
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-1.5 px-3 py-0.5 rounded-full bg-white/15 backdrop-blur-md border border-white/25 text-white/95 w-fit">
                <ChristmasDoodle name="xmas-books" className="w-4 h-4 shrink-0" />
                <span className="cafe-receipt-label font-semibold">CAFÉ PRIVACY • PDPA</span>
              </span>
              <span className="text-[11px] sm:text-xs text-[#E8DACD]/85 bg-black/30 px-2.5 py-0.5 rounded-full border border-white/15">
                อัปเดตล่าสุด: {LAST_UPDATED}
              </span>
            </div>

            <h1 className="text-2xl sm:text-3xl lg:text-4xl font-bold text-white tracking-tight">
              นโยบายความเป็นส่วนตัวเว็บไซต์ Bear Café
            </h1>
            <p className="text-xs sm:text-sm lg:text-base font-normal text-[#E8DACD] leading-relaxed max-w-2xl">
              Bear Café เก็บและใช้ข้อมูลของคุณเท่าที่จำเป็นต่อการให้บริการเว็บไซต์ค้นหาและโปรโมทเซิร์ฟเวอร์ Discord เท่านั้น คุณสามารถตรวจสอบข้อมูลที่เก็บ สิทธิ์การเชื่อมต่อ Discord และวิธียกเลิกสิทธิ์ได้ครบในหน้านี้
            </p>
          </div>
        </motion.div>

        {/* 2-Tab Navigation */}
        <PolicyNavTabs showBackToHome={false} />

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 lg:gap-8 items-start">
          {/* Desktop Sticky TOC */}
          <aside className="hidden lg:block lg:col-span-4 sticky top-24">
            <div className="rounded-2xl border-[1.5px] border-[hsl(var(--cafe-ink-soft))] bg-[hsl(var(--cafe-paper-card))] p-4 shadow-[3px_3px_0_0_var(--cafe-shadow-ink)] space-y-1">
              <div className="flex items-center gap-2 pb-3 mb-2 border-b border-dashed border-[hsl(var(--cafe-ink-soft))]">
                <FileText className="w-4 h-4 text-primary" />
                <span className="cafe-receipt-label font-semibold text-muted-foreground">
                  สารบัญนโยบาย
                </span>
              </div>
              <nav className="space-y-1">
                {TOC_SECTIONS.map((sec) => {
                  const Icon = sec.icon;
                  const isActive = activeSection === sec.id;
                  return (
                    <button
                      key={sec.id}
                      type="button"
                      onClick={() => scrollToSection(sec.id)}
                      className={`w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-xs sm:text-sm font-medium transition-all text-left cursor-pointer ${
                        isActive
                          ? 'cafe-note-surface text-foreground font-semibold'
                          : 'text-muted-foreground hover:bg-[hsl(var(--cafe-kraft))]/60 hover:text-foreground'
                      }`}
                    >
                      <Icon className={`w-4 h-4 shrink-0 ${isActive ? 'text-primary' : 'text-muted-foreground'}`} />
                      <span className="truncate">{sec.title}</span>
                    </button>
                  );
                })}
              </nav>

              <div className="pt-3 mt-3 border-t border-dashed border-[hsl(var(--cafe-ink-soft))] text-xs sm:text-sm">
                <Link
                  to="/terms"
                  className="text-primary hover:underline flex items-center justify-between font-medium"
                >
                  <span>อ่านข้อกำหนดการใช้งาน</span>
                  <ExternalLink className="w-3.5 h-3.5 shrink-0" />
                </Link>
              </div>
            </div>
          </aside>

          {/* Right Content */}
          <div className="lg:col-span-8 space-y-6">
            {/* Cross-link Note */}
            <div className="rounded-2xl cafe-note-surface px-4 py-3.5 text-xs sm:text-sm text-foreground/90 flex flex-wrap items-center justify-between gap-2">
              <span>สำหรับกฎการใช้งานเว็บไซต์และเงื่อนไขการลงโปรโมทเซิร์ฟเวอร์</span>
              <Link
                to="/terms"
                className="inline-flex items-center gap-1 font-semibold text-primary hover:underline shrink-0"
              >
                <span>ไปที่ข้อกำหนดการใช้งาน</span>
                <ExternalLink className="w-3.5 h-3.5" />
              </Link>
            </div>

            {/* 1. Data Collection */}
            <section
              id="collection"
              className="scroll-mt-24 rounded-2xl cafe-doodle-card p-5 sm:p-7 space-y-4"
            >
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl cafe-kraft-surface text-primary flex items-center justify-center shrink-0">
                  <Database className="w-5 h-5" />
                </div>
                <h2 className="text-lg sm:text-xl font-bold text-foreground tracking-tight">
                  1. ข้อมูลที่เราจัดเก็บและวัตถุประสงค์
                </h2>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {[
                  {
                    title: 'ข้อมูลบัญชี Discord พื้นฐาน',
                    desc: 'รหัสผู้ใช้ (User ID), ชื่อผู้ใช้, ชื่อที่แสดง และรูปโปรไฟล์ เพื่อยืนยันตัวตน แสดงผลโปรไฟล์ และระบุความเป็นเจ้าของเซิร์ฟเวอร์หรือผู้เขียนรีวิว',
                  },
                  {
                    title: 'ข้อมูลเซิร์ฟเวอร์ที่ลงโปรโมท',
                    desc: 'ชื่อเซิร์ฟเวอร์ คำอธิบาย หมวดหมู่ รูปไอคอน/แบนเนอร์ และลิงก์เชิญที่คุณส่งเข้าสู่ระบบ เพื่อแสดงผลให้ผู้ใช้งานคนอื่นค้นหาและเข้าร่วมได้',
                  },
                  {
                    title: 'ข้อมูลการใช้งานบนเว็บไซต์',
                    desc: 'รีวิว คะแนนที่คุณให้ และรายการเซิร์ฟเวอร์ที่คุณกดบันทึกไว้ เพื่อให้คุณกลับมาดูและจัดการได้ภายหลัง',
                  },
                  {
                    title: 'ข้อมูลการเข้าสู่ระบบบนเบราว์เซอร์',
                    desc: 'เก็บสถานะการล็อกอินไว้ในเบราว์เซอร์เพื่อให้ไม่ต้องเข้าสู่ระบบใหม่ทุกครั้งที่เปิดหน้าเว็บ และจะถูกลบออกทันทีเมื่อคุณกดออกจากระบบ',
                  },
                ].map((item) => (
                  <div
                    key={item.title}
                    className="p-4 rounded-xl border border-dashed border-[hsl(var(--cafe-ink-soft))] bg-[hsl(var(--cafe-kraft))]/35 space-y-1"
                  >
                    <h3 className="font-semibold text-sm text-foreground">{item.title}</h3>
                    <p className="text-xs sm:text-sm text-muted-foreground leading-relaxed">
                      {item.desc}
                    </p>
                  </div>
                ))}
              </div>
            </section>

            {/* 2. Discord Permissions & Self-Revoke */}
            <section
              id="discord-permissions"
              className="scroll-mt-24 rounded-2xl cafe-doodle-card p-5 sm:p-7 space-y-5 border-2 border-primary/45"
            >
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-primary/15 text-primary flex items-center justify-center shrink-0">
                  <Lock className="w-5 h-5" />
                </div>
                <div>
                  <h2 className="text-lg sm:text-xl font-bold text-foreground tracking-tight">
                    2. สิทธิ์การเชื่อมต่อ Discord และการยกเลิกสิทธิ์
                  </h2>
                  <p className="text-xs text-muted-foreground mt-0.5">
                    เมื่อเข้าสู่ระบบด้วย Discord เว็บไซต์จะขอสิทธิ์เพียง 2 รายการเท่านั้น
                  </p>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="p-4 rounded-xl border border-[hsl(var(--cafe-ink-soft))] bg-[hsl(var(--cafe-kraft))]/35 space-y-1.5">
                  <h3 className="font-semibold text-sm text-foreground flex items-center gap-2">
                    <span className="px-2 py-0.5 rounded-md bg-primary/15 text-primary font-mono text-xs">
                      identify
                    </span>
                    <span>ข้อมูลโปรไฟล์พื้นฐาน</span>
                  </h3>
                  <p className="text-xs sm:text-sm text-muted-foreground leading-relaxed">
                    ใช้แสดงชื่อและรูปโปรไฟล์ของคุณบนเว็บไซต์ รวมถึงเชื่อมโยงรีวิวและเซิร์ฟเวอร์ที่คุณลงโปรโมทเข้ากับบัญชีของคุณ
                  </p>
                </div>

                <div className="p-4 rounded-xl border border-[hsl(var(--cafe-ink-soft))] bg-[hsl(var(--cafe-kraft))]/35 space-y-1.5">
                  <h3 className="font-semibold text-sm text-foreground flex items-center gap-2">
                    <span className="px-2 py-0.5 rounded-md bg-primary/15 text-primary font-mono text-xs">
                      guilds
                    </span>
                    <span>ตรวจสอบรายชื่อเซิร์ฟเวอร์</span>
                  </h3>
                  <p className="text-xs sm:text-sm text-muted-foreground leading-relaxed">
                    ใช้เพื่อตรวจสอบเพียงอย่างเดียวว่าคุณเป็นสมาชิกหรือมีสิทธิ์จัดการเซิร์ฟเวอร์ที่เกี่ยวข้องหรือไม่{' '}
                    <strong className="font-semibold text-foreground">
                      ระบบไม่มีการเก็บ บันทึก หรือติดตามรายชื่อเซิร์ฟเวอร์อื่น ๆ ที่คุณเข้าร่วมลงในฐานข้อมูล
                    </strong>
                  </p>
                </div>
              </div>

              {/* Self-revoke 2 steps */}
              <div className="p-4 sm:p-5 rounded-2xl cafe-note-surface space-y-2.5">
                <h3 className="font-bold text-sm sm:text-base text-foreground flex items-center gap-2">
                  <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
                  <span>วิธียกเลิกสิทธิ์ด้วยตัวเอง</span>
                </h3>
                <ol className="list-decimal list-inside space-y-2 text-xs sm:text-sm text-foreground/90 leading-relaxed pl-1">
                  <li>
                    <strong className="font-semibold">ยกเลิกสิทธิ์บน Discord:</strong> เปิดแอป Discord ไปที่{' '}
                    <span className="font-medium">User Settings (ตั้งค่าผู้ใช้) &gt; Authorized Apps (แอปที่ได้รับอนุญาต)</span>{' '}
                    จากนั้นเลือก <strong className="font-semibold">Bear Café</strong> แล้วกด{' '}
                    <strong className="font-semibold">Deauthorize (ยกเลิกการอนุญาต)</strong>
                  </li>
                  <li>
                    <strong className="font-semibold">ล้างสถานะล็อกอินบนเว็บไซต์:</strong> กดปุ่ม{' '}
                    <strong className="font-semibold">ออกจากระบบ (Logout)</strong> บนหน้าเว็บไซต์ Bear Café เพื่อลบข้อมูลการเข้าสู่ระบบออกจากเบราว์เซอร์ของคุณทันที
                  </li>
                </ol>
              </div>
            </section>

            {/* 3. Third-Party Services */}
            <section
              id="third-parties"
              className="scroll-mt-24 rounded-2xl cafe-doodle-card p-5 sm:p-7 space-y-4"
            >
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl cafe-kraft-surface text-primary flex items-center justify-center shrink-0">
                  <Globe className="w-5 h-5" />
                </div>
                <h2 className="text-lg sm:text-xl font-bold text-foreground tracking-tight">
                  3. ผู้ให้บริการภายนอกที่จำเป็น
                </h2>
              </div>
              <p className="text-sm text-muted-foreground leading-relaxed">
                เพื่อให้เว็บไซต์ทำงานได้อย่างราบรื่นและปลอดภัย ระบบมีการเชื่อมต่อกับผู้ให้บริการภายนอกที่จำเป็น ได้แก่:
              </p>
              <ul className="list-disc list-inside space-y-2 text-sm text-muted-foreground leading-relaxed pl-1">
                <li>
                  <strong className="font-semibold text-foreground">Discord:</strong> สำหรับการเข้าสู่ระบบและยืนยันตัวตน
                </li>
                <li>
                  <strong className="font-semibold text-foreground">ผู้ให้บริการคลาวด์และเว็บโฮสติ้ง:</strong> สำหรับจัดเก็บข้อมูลและให้บริการหน้าเว็บไซต์
                </li>
                <li>
                  <strong className="font-semibold text-foreground">ระบบคัดกรองและป้องกันบอท:</strong> สำหรับป้องกันการใช้งานที่ผิดปกติและการสแปมในหน้าเข้าสู่ระบบ
                </li>
              </ul>
              <p className="text-xs sm:text-sm text-muted-foreground">
                ข้อมูลที่ส่งไปยังผู้ให้บริการเหล่านี้จำกัดเฉพาะส่วนที่จำเป็นต่อการทำงาน และอยู่ภายใต้นโยบายความปลอดภัยของผู้ให้บริการแต่ละราย
              </p>
            </section>

            {/* 4. Data Retention */}
            <section
              id="retention"
              className="scroll-mt-24 rounded-2xl cafe-doodle-card p-5 sm:p-7 space-y-3"
            >
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl cafe-kraft-surface text-primary flex items-center justify-center shrink-0">
                  <Clock className="w-5 h-5" />
                </div>
                <h2 className="text-lg sm:text-xl font-bold text-foreground tracking-tight">
                  4. ระยะเวลาการจัดเก็บข้อมูล
                </h2>
              </div>
              <ul className="list-disc list-inside space-y-2 text-sm text-muted-foreground leading-relaxed pl-1">
                <li>
                  <strong className="font-semibold text-foreground">ข้อมูลบัญชี รีวิว และรายการเซิร์ฟเวอร์:</strong> จัดเก็บไว้ตามอายุการใช้งานบัญชี หรือจนกว่าคุณจะลบรายการนั้นด้วยตนเอง หรือแจ้งขอลบข้อมูลกับทีมงาน
                </li>
                <li>
                  <strong className="font-semibold text-foreground">ข้อมูลสถานะการเข้าสู่ระบบบนเบราว์เซอร์:</strong> คงอยู่จนกว่าจะหมดอายุหรือคุณกดออกจากระบบ
                </li>
              </ul>
            </section>

            {/* 5. Security */}
            <section
              id="security"
              className="scroll-mt-24 rounded-2xl cafe-doodle-card p-5 sm:p-7 space-y-3"
            >
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl cafe-kraft-surface text-primary flex items-center justify-center shrink-0">
                  <ShieldCheck className="w-5 h-5" />
                </div>
                <h2 className="text-lg sm:text-xl font-bold text-foreground tracking-tight">
                  5. การรักษาความปลอดภัย
                </h2>
              </div>
              <p className="text-sm text-muted-foreground leading-relaxed">
                การรับส่งข้อมูลทั้งหมดบนเว็บไซต์ได้รับการเข้ารหัสผ่านมาตรฐาน HTTPS พร้อมจำกัดสิทธิ์การเข้าถึงข้อมูลอย่างเข้มงวด เพื่อให้ผู้ใช้งานแต่ละคนจัดการได้เฉพาะข้อมูลและเซิร์ฟเวอร์ของตนเองเท่านั้น และจำกัดการเข้าถึงระบบหลังบ้านเฉพาะผู้ดูแลที่ได้รับมอบหมาย
              </p>
            </section>

            {/* 6. PDPA Rights */}
            <section
              id="pdpa-rights"
              className="scroll-mt-24 rounded-2xl cafe-doodle-card p-5 sm:p-7 space-y-4"
            >
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl cafe-kraft-surface text-primary flex items-center justify-center shrink-0">
                  <UserCheck className="w-5 h-5" />
                </div>
                <h2 className="text-lg sm:text-xl font-bold text-foreground tracking-tight">
                  6. สิทธิของคุณตามกฎหมายคุ้มครองข้อมูลส่วนบุคคล (PDPA)
                </h2>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {[
                  {
                    title: 'สิทธิในการเข้าถึงข้อมูล',
                    desc: 'ตรวจสอบข้อมูลโปรไฟล์ รีวิว และรายการเซิร์ฟเวอร์ของคุณได้ตลอดเวลาผ่านหน้าเว็บไซต์',
                  },
                  {
                    title: 'สิทธิในการแก้ไขข้อมูล',
                    desc: 'ชื่อและรูปโปรไฟล์จะอัปเดตตามบัญชี Discord ของคุณโดยอัตโนมัติ และคุณสามารถแก้ไขข้อมูลเซิร์ฟเวอร์หรือรีวิวของตนเองได้โดยตรงบนเว็บไซต์',
                  },
                  {
                    title: 'สิทธิในการขอลบข้อมูล',
                    desc: 'คุณสามารถลบรายการเซิร์ฟเวอร์หรือรีวิวของตนเองได้ทันที หรือแจ้งขอลบบัญชีและข้อมูลส่วนตัวทั้งหมดกับทีมงาน โดยจะดำเนินการภายใน 7–15 วันทำการหลังยืนยันตัวตนเรียบร้อย',
                  },
                  {
                    title: 'สิทธิในการเพิกถอนสิทธิ์',
                    desc: 'สามารถยกเลิกการเชื่อมต่อ Discord และออกจากระบบได้เองทันทีตามขั้นตอนในหัวข้อที่ 2',
                  },
                ].map((right) => (
                  <div
                    key={right.title}
                    className="p-4 rounded-xl border border-dashed border-[hsl(var(--cafe-ink-soft))] bg-[hsl(var(--cafe-kraft))]/35 space-y-1"
                  >
                    <h3 className="font-semibold text-sm text-foreground">{right.title}</h3>
                    <p className="text-xs sm:text-sm text-muted-foreground leading-relaxed">
                      {right.desc}
                    </p>
                  </div>
                ))}
              </div>
            </section>

            {/* 7. Contact (Discord only) */}
            <section
              id="contact"
              className="scroll-mt-24 rounded-2xl cafe-doodle-card p-5 sm:p-7 space-y-4"
            >
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl cafe-kraft-surface text-primary flex items-center justify-center shrink-0">
                  <MessageCircle className="w-5 h-5" />
                </div>
                <h2 className="text-lg sm:text-xl font-bold text-foreground tracking-tight">
                  7. ช่องทางติดต่อ
                </h2>
              </div>
              <p className="text-sm text-muted-foreground leading-relaxed">
                หากมีคำถามเกี่ยวกับความเป็นส่วนตัว หรือต้องการแจ้งขอลบข้อมูล สามารถติดต่อทีมงานได้ทาง:
              </p>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="px-4 py-3.5 rounded-2xl border border-[hsl(var(--cafe-ink-soft))] bg-[hsl(var(--cafe-kraft))]/35 flex items-center gap-3.5">
                  <img
                    src="/icons/discord-icon.png"
                    alt="Discord"
                    className="w-9 h-9 object-contain rounded-full shrink-0"
                  />
                  <div className="min-w-0">
                    <p className="text-xs text-muted-foreground">Discord ผู้ดูแล</p>
                    <p className="text-sm font-semibold text-foreground">zeab1u</p>
                  </div>
                </div>

                <a
                  href="https://discord.gg/bearcafe"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="px-4 py-3.5 rounded-2xl border border-[hsl(var(--cafe-ink-soft))] bg-[hsl(var(--cafe-kraft))]/35 hover:bg-[hsl(var(--cafe-note))] transition-colors flex items-center gap-3.5 group"
                >
                  <div
                    className="w-9 h-9 rounded-full overflow-hidden shrink-0 protect-img-wrap"
                    onContextMenu={(e) => e.preventDefault()}
                    onDragStart={(e) => e.preventDefault()}
                  >
                    <img
                      src="/icons/bearcafe-mascot.png"
                      alt="Bear Café Server"
                      draggable={false}
                      className="w-9 h-9 object-contain protect-img"
                    />
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="text-xs text-muted-foreground flex items-center gap-1">
                      <span>เซิร์ฟเวอร์หลัก</span>
                      <ExternalLink className="w-3 h-3 text-primary shrink-0" />
                    </p>
                    <p className="text-sm font-semibold text-primary group-hover:underline">
                      discord.gg/bearcafe
                    </p>
                  </div>
                </a>
              </div>
            </section>
          </div>
        </div>
      </main>

      {showScrollTop && (
        <button
          type="button"
          onClick={() => window.scrollTo({ top: 0, behavior: 'smooth' })}
          className="fixed bottom-6 right-6 p-3 rounded-2xl cafe-sticker-btn bg-primary text-primary-foreground z-30 flex items-center justify-center cursor-pointer"
          title="เลื่อนขึ้นบนสุด"
          aria-label="เลื่อนขึ้นบนสุด"
        >
          <ArrowUp className="w-5 h-5" />
        </button>
      )}

      <CozyPageFooter />
    </div>
  );
}
