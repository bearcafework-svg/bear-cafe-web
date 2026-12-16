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
  AlertTriangle,
  ArrowLeft,
  ArrowUp,
  Copyright,
  ExternalLink,
  FileText,
  Info,
  MessageCircle,
  RefreshCw,
  ShieldCheck,
} from 'lucide-react';

interface TocItem {
  id: string;
  title: string;
  icon: React.ElementType;
}

const LAST_UPDATED = '16 ธันวาคม 2026';

const TOC_SECTIONS: TocItem[] = [
  { id: 'rules', title: '1. กฎการใช้งานเว็บไซต์', icon: AlertTriangle },
  { id: 'enforcement', title: '2. มาตรการจัดการและการอุทธรณ์', icon: ShieldCheck },
  { id: 'disclaimer', title: '3. ข้อจำกัดความรับผิดชอบ', icon: Info },
  { id: 'copyright', title: '4. ลิขสิทธิ์', icon: Copyright },
  { id: 'changes', title: '5. การเปลี่ยนแปลงข้อกำหนด', icon: RefreshCw },
  { id: 'contact', title: '6. ช่องทางติดต่อ', icon: MessageCircle },
];

export default function TermsPage() {
  const navigate = useNavigate();
  const location = useLocation();
  const [activeSection, setActiveSection] = useState<string>('rules');
  const [showScrollTop, setShowScrollTop] = useState(false);

  useSeoMeta({
    title: 'ข้อกำหนดการใช้งานเว็บไซต์ | Bear Café',
    description:
      'ข้อกำหนดและแนวทางการใช้งานเว็บไซต์ Bear Café สำหรับการค้นหา ลงโปรโมท และรีวิวเซิร์ฟเวอร์ Discord ของคนไทย',
    path: '/terms',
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
                TERMS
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
                <span className="cafe-receipt-label font-semibold">CAFÉ TERMS OF USE</span>
              </span>
              <span className="text-[11px] sm:text-xs text-[#E8DACD]/85 bg-black/30 px-2.5 py-0.5 rounded-full border border-white/15">
                อัปเดตล่าสุด: {LAST_UPDATED}
              </span>
            </div>

            <h1 className="text-2xl sm:text-3xl lg:text-4xl font-bold text-white tracking-tight">
              ข้อกำหนดการใช้งานเว็บไซต์ Bear Café
            </h1>
            <p className="text-xs sm:text-sm lg:text-base font-normal text-[#E8DACD] leading-relaxed max-w-2xl">
              Bear Café เป็นเว็บไซต์สำหรับค้นหาและรวบรวมเซิร์ฟเวอร์ Discord ของคนไทย รวมถึงเปิดให้เจ้าของเซิร์ฟเวอร์ลงโปรโมทและให้สมาชิกเขียนรีวิวชุมชน การเข้าใช้งานเว็บไซต์นี้ถือว่าคุณรับทราบและตกลงปฏิบัติตามข้อกำหนดด้านล่าง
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
                  สารบัญหัวข้อ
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
                  to="/privacy"
                  className="text-primary hover:underline flex items-center justify-between font-medium"
                >
                  <span>อ่านนโยบายความเป็นส่วนตัว</span>
                  <ExternalLink className="w-3.5 h-3.5 shrink-0" />
                </Link>
              </div>
            </div>
          </aside>

          {/* Right Content */}
          <div className="lg:col-span-8 space-y-6">
            {/* Cross-link Note */}
            <div className="rounded-2xl cafe-note-surface px-4 py-3.5 text-xs sm:text-sm text-foreground/90 flex flex-wrap items-center justify-between gap-2">
              <span>
                ต้องการดูรายละเอียดการดูแลข้อมูลส่วนบุคคลและสิทธิ์การเชื่อมต่อ Discord?
              </span>
              <Link
                to="/privacy"
                className="inline-flex items-center gap-1 font-semibold text-primary hover:underline shrink-0"
              >
                <span>ไปที่นโยบายความเป็นส่วนตัว</span>
                <ExternalLink className="w-3.5 h-3.5" />
              </Link>
            </div>

            {/* 1. Website Rules */}
            <section
              id="rules"
              className="scroll-mt-24 rounded-2xl cafe-doodle-card p-5 sm:p-7 space-y-4"
            >
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl cafe-kraft-surface text-primary flex items-center justify-center shrink-0">
                  <AlertTriangle className="w-5 h-5" />
                </div>
                <h2 className="text-lg sm:text-xl font-bold text-foreground tracking-tight">
                  1. กฎการใช้งานเว็บไซต์
                </h2>
              </div>

              <p className="text-sm text-muted-foreground leading-relaxed">
                เพื่อรักษาคุณภาพและความน่าเชื่อถือของรายการเซิร์ฟเวอร์บนเว็บไซต์ ผู้ใช้งานทุกคนต้องปฏิบัติตามข้อห้ามต่อไปนี้:
              </p>

              <div className="space-y-2.5">
                {[
                  {
                    title: 'ห้ามลงโปรโมทเซิร์ฟเวอร์ที่มีเนื้อหาผิดกฎหมายหรือเป็นอันตราย',
                    desc: 'ห้ามส่งเซิร์ฟเวอร์ที่มีเนื้อหาลามกอนาจาร การพนัน ฟิชชิ่ง ไวรัส หลอกลวง หรือขัดต่อกฎหมายทุกประเภท',
                  },
                  {
                    title: 'ห้ามกลั่นแกล้ง คุกคาม หรือใช้ถ้อยคำสร้างความเกลียดชัง',
                    desc: 'ห้ามใส่คำอธิบายเซิร์ฟเวอร์หรือเขียนรีวิวด้วยถ้อยคำหยาบคาย ใส่ร้าย ข่มขู่ หรือเปิดเผยข้อมูลส่วนตัวของผู้อื่นโดยไม่ได้รับอนุญาต',
                  },
                  {
                    title: 'ห้ามสแปมหรือปั่นข้อมูลบนเว็บไซต์',
                    desc: 'ห้ามลงเซิร์ฟเวอร์ซ้ำเพื่อปั่นอันดับ ปั่นคะแนนรีวิว หรือใช้บัญชีปลอมเพื่อสร้างความได้เปรียบ',
                  },
                  {
                    title: 'ห้ามแทรกแซงหรือเจาะระบบเว็บไซต์',
                    desc: 'ห้ามใช้บอทภายนอกยิงคำขอซ้ำผิดปกติ หรือใช้ช่องโหว่ของเว็บไซต์เพื่อประโยชน์ส่วนตัว หากพบปัญหาหรือช่องโหว่ กรุณาแจ้งทีมงานทันที',
                  },
                ].map((rule, idx) => (
                  <div
                    key={rule.title}
                    className="p-4 rounded-xl border border-dashed border-[hsl(var(--cafe-ink-soft))] bg-[hsl(var(--cafe-kraft))]/35 flex items-start gap-3"
                  >
                    <span className="w-6 h-6 rounded-full bg-rose-500/15 text-rose-600 dark:text-rose-400 font-bold text-xs flex items-center justify-center shrink-0 mt-0.5">
                      {idx + 1}
                    </span>
                    <div className="space-y-0.5">
                      <h3 className="font-semibold text-sm sm:text-base text-foreground">
                        {rule.title}
                      </h3>
                      <p className="text-xs sm:text-sm text-muted-foreground leading-relaxed">
                        {rule.desc}
                      </p>
                    </div>
                  </div>
                ))}
              </div>
            </section>

            {/* 2. Enforcement & Appeal */}
            <section
              id="enforcement"
              className="scroll-mt-24 rounded-2xl cafe-doodle-card p-5 sm:p-7 space-y-4"
            >
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl cafe-kraft-surface text-primary flex items-center justify-center shrink-0">
                  <ShieldCheck className="w-5 h-5" />
                </div>
                <h2 className="text-lg sm:text-xl font-bold text-foreground tracking-tight">
                  2. มาตรการจัดการและการอุทธรณ์
                </h2>
              </div>

              <p className="text-sm text-muted-foreground leading-relaxed">
                หากพบการใช้งานที่ฝ่าฝืนข้อกำหนด ทีมงานขอสงวนสิทธิ์ในการดำเนินการตามความเหมาะสม ได้แก่:
              </p>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div className="p-4 rounded-xl border border-amber-400/40 bg-amber-500/10 space-y-1">
                  <h3 className="font-semibold text-sm text-amber-900 dark:text-amber-200">
                    1. ตักเตือนหรือซ่อนเนื้อหา
                  </h3>
                  <p className="text-xs text-muted-foreground leading-relaxed">
                    ลบหรือซ่อนรีวิวและรายการเซิร์ฟเวอร์ที่ไม่เหมาะสมออกจากหน้าเว็บ
                  </p>
                </div>

                <div className="p-4 rounded-xl border border-orange-400/40 bg-orange-500/10 space-y-1">
                  <h3 className="font-semibold text-sm text-orange-900 dark:text-orange-200">
                    2. ระงับสิทธิ์ชั่วคราว (1–30 วัน)
                  </h3>
                  <p className="text-xs text-muted-foreground leading-relaxed">
                    ระงับการลงโปรโมท การดันเซิร์ฟเวอร์ หรือการเขียนรีวิวบนเว็บไซต์
                  </p>
                </div>

                <div className="p-4 rounded-xl border border-rose-400/40 bg-rose-500/10 space-y-1">
                  <h3 className="font-semibold text-sm text-rose-900 dark:text-rose-200">
                    3. แบนถาวร
                  </h3>
                  <p className="text-xs text-muted-foreground leading-relaxed">
                    เพิกถอนสิทธิ์การใช้งานเว็บไซต์และลบรายการเซิร์ฟเวอร์ที่เกี่ยวข้องออกถาวรสำหรับความผิดร้ายแรง
                  </p>
                </div>
              </div>

              <div className="p-4 rounded-xl cafe-note-surface text-xs sm:text-sm text-foreground/90 leading-relaxed space-y-1">
                <p className="font-semibold text-foreground">การขออุทธรณ์</p>
                <p>
                  หากคุณเห็นว่าการดำเนินการเกิดจากความเข้าใจผิด สามารถติดต่อทีมงานผ่าน Discord ด้านล่างภายใน 7 วันนับจากวันที่ได้รับแจ้ง พร้อมระบุรายละเอียดเพื่อให้ทีมงานตรวจสอบอีกครั้ง คำตัดสินหลังการทบทวนถือเป็นที่สิ้นสุด
                </p>
              </div>
            </section>

            {/* 3. Disclaimer */}
            <section
              id="disclaimer"
              className="scroll-mt-24 rounded-2xl cafe-doodle-card p-5 sm:p-7 space-y-3"
            >
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl cafe-kraft-surface text-primary flex items-center justify-center shrink-0">
                  <Info className="w-5 h-5" />
                </div>
                <h2 className="text-lg sm:text-xl font-bold text-foreground tracking-tight">
                  3. ข้อจำกัดความรับผิดชอบ
                </h2>
              </div>
              <ul className="list-disc list-inside space-y-2 text-sm text-muted-foreground leading-relaxed pl-1">
                <li>
                  Bear Café เป็นเพียงพื้นที่กลางในการรวบรวมลิงก์และข้อมูลเซิร์ฟเวอร์ Discord ทีมงานไม่สามารถรับผิดชอบต่อเนื้อหาหรือกิจกรรมที่เกิดขึ้นภายในเซิร์ฟเวอร์ภายนอกที่ผู้ใช้งานลงโปรโมทไว้
                </li>
                <li>
                  เว็บไซต์อาจมีการปิดปรับปรุงหรือเกิดเหตุขัดข้องชั่วคราวจากเครือข่ายและบริการภายนอก จึงไม่สามารถรับประกันว่าจะใช้งานได้ตลอด 24 ชั่วโมงโดยไม่มีสะดุด
                </li>
              </ul>
            </section>

            {/* 4. Copyright */}
            <section
              id="copyright"
              className="scroll-mt-24 rounded-2xl cafe-doodle-card p-5 sm:p-7 space-y-3"
            >
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl cafe-kraft-surface text-primary flex items-center justify-center shrink-0">
                  <Copyright className="w-5 h-5" />
                </div>
                <h2 className="text-lg sm:text-xl font-bold text-foreground tracking-tight">
                  4. ลิขสิทธิ์
                </h2>
              </div>
              <div className="space-y-1.5 text-sm text-muted-foreground leading-relaxed">
                <p className="font-semibold text-foreground">
                  © 2026 Bear Café by Zeabiu สงวนลิขสิทธิ์ทั้งหมด
                </p>
                <p>
                  งานออกแบบ ภาพประกอบ โครงสร้างหน้าเว็บ และเนื้อหาบนเว็บไซต์ Bear Café ได้รับความคุ้มครองตามกฎหมาย ห้ามคัดลอก ดัดแปลง หรือนำไปเผยแพร่ซ้ำโดยไม่ได้รับอนุญาต
                </p>
              </div>
            </section>

            {/* 5. Changes */}
            <section
              id="changes"
              className="scroll-mt-24 rounded-2xl cafe-doodle-card p-5 sm:p-7 space-y-3"
            >
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl cafe-kraft-surface text-primary flex items-center justify-center shrink-0">
                  <RefreshCw className="w-5 h-5" />
                </div>
                <h2 className="text-lg sm:text-xl font-bold text-foreground tracking-tight">
                  5. การเปลี่ยนแปลงข้อกำหนด
                </h2>
              </div>
              <p className="text-sm text-muted-foreground leading-relaxed">
                ทีมงานอาจปรับปรุงข้อกำหนดนี้ให้สอดคล้องกับการใช้งานที่เปลี่ยนไป โดยจะอัปเดตวันที่ด้านบนของหน้านี้เสมอ การใช้งานต่อหลังจากมีการแก้ไขถือว่าคุณยอมรับเงื่อนไขฉบับล่าสุด
              </p>
            </section>

            {/* 6. Contact (Discord only) */}
            <section
              id="contact"
              className="scroll-mt-24 rounded-2xl cafe-doodle-card p-5 sm:p-7 space-y-4"
            >
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl cafe-kraft-surface text-primary flex items-center justify-center shrink-0">
                  <MessageCircle className="w-5 h-5" />
                </div>
                <h2 className="text-lg sm:text-xl font-bold text-foreground tracking-tight">
                  6. ช่องทางติดต่อ
                </h2>
              </div>
              <p className="text-sm text-muted-foreground leading-relaxed">
                หากมีข้อสงสัย แจ้งปัญหา หรือต้องการยื่นอุทธรณ์ สามารถติดต่อทีมงานได้ที่:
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
