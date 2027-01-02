import React from 'react';
import {
  LayoutDashboard,
  Users,
  AlertTriangle,
  ClipboardList,
  Home,
  Heart,
  ShoppingCart,
  ArrowLeftRight,
  Flag,
  Ticket,
  Pin,
  Gamepad2,
  Megaphone,
  Globe,
  Receipt,
  Gift,
  Target,
  Bot,
  Crown,
  CheckCircle2,
  ClipboardCheck,
  CalendarClock,
} from 'lucide-react';
import { NavItem } from '@/components/ui/dropdown-navigation';

/**
 * 🐻☕ Bear Cafe Admin Navigation Architecture
 * Organized with Thai Natural Language, logical group hierarchy,
 * and permission filtering.
 */
export function getAdminNavTree(
  canAccessPage: (pageId: string) => boolean
): NavItem[] {
  const allNav: NavItem[] = [
    {
      id: 'products',
      label: 'สินค้าและบริการ',
      subMenus: [
        {
          title: 'คลังสินค้าและการค้า',
          items: [
            {
              id: 'product-catalog',
              label: 'คลังสินค้า',
              description: 'จัดการแพ็กเกจ ยศตกแต่ง และสินค้าในร้าน',
              icon: ShoppingCart,
            },
            {
              id: 'contracts',
              label: 'สัญญาเช่า',
              description: 'ตรวจและจัดการสัญญาเช่าห้องหรือพื้นที่',
              icon: Home,
            },
            {
              id: 'installments',
              label: 'สัญญาผ่อนชำระ',
              description: 'จัดการสัญญาผ่อนสินค้า ผูกบิลชำระ และแจ้งเตือนค่างวด',
              icon: CalendarClock,
            },
            {
              id: 'trading-history',
              label: 'ประวัติซื้อขาย',
              description: 'เช็กบิล ยอดชำระ และสลิปโอนเงิน',
              icon: Receipt,
            },
          ],
        },
        {
          title: 'ของขวัญและโปรโมชัน',
          items: [
            {
              id: 'gift',
              label: 'ของรางวัลโยนเหรียญ',
              description: 'จัดการของรางวัล 4 ระดับ อัตราออก และสต็อก',
              icon: Gift,
            },
            {
              id: 'gift-claims',
              label: 'ตรวจเช็กการรับของขวัญ',
              description: 'ตรวจสอบประวัติและยืนยันการส่งมอบของขวัญแก่สมาชิก',
              icon: CheckCircle2,
            },
            {
              id: 'redeem-codes',
              label: 'โค้ดแลกรางวัล',
              description: 'สร้างโค้ดแจกแต้มหรือยศดิสคอร์ด',
              icon: Ticket,
            },
            {
              id: 'campaigns',
              label: 'จัดการโฆษณา',
              description: 'ดูแลแคมเปญสปอนเซอร์และโปรโมชัน',
              icon: Megaphone,
            },
          ],
        },
      ],
    },
    {
      id: 'community',
      label: 'ดูแลชุมชน',
      subMenus: [
        {
          title: 'ความปลอดภัยและกฎ',
          items: [
            {
              id: 'users',
              label: 'จัดการผู้ใช้',
              description: 'ค้นหา ตรวจสอบ และจัดการสมาชิก',
              icon: Users,
            },
            {
              id: 'tag-warn',
              label: 'ประวัติแท็กเตือน',
              description: 'บันทึกและตรวจการตักเตือนสมาชิก',
              icon: ClipboardList,
            },
            {
              id: 'banned-name',
              label: 'ชื่อต้องห้าม',
              description: 'จัดการคำและชื่อที่ห้ามใช้ในเซิร์ฟเวอร์',
              icon: AlertTriangle,
            },
            {
              id: 'reports',
              label: 'รายงานปัญหา',
              description: 'ตรวจคำร้องและเรื่องแจ้งจากสมาชิก',
              icon: Flag,
            },
          ],
        },
        {
          title: 'กิจกรรมและยศ',
          items: [
            {
              id: 'healing-messages',
              label: 'กระดานฮีลใจ',
              description: 'ตรวจและอนุมัติข้อความส่งต่อพลังบวก',
              icon: Heart,
            },
            {
              id: 'role-transfer',
              label: 'จัดการยศ Discord',
              description: 'โอนย้ายยศ จัดการยศกลุ่ม บทบาทห้ามย้าย และยศที่ต้องลบ',
              icon: ArrowLeftRight,
            },
            {
              id: 'daily-quests',
              label: 'เควสประจำวัน',
              description: 'จัดการเควสและดูสถิติภารกิจประจำวัน',
              icon: Target,
            },
            {
              id: 'exams',
              label: 'จัดการแบบทดสอบ',
              description: 'จัดการชุดข้อสอบ รันรหัสเข้าสอบ และตรวจผลสอบสมาชิก',
              icon: ClipboardCheck,
            },
          ],
        },
      ],
    },
    {
      id: 'content',
      label: 'สื่อและคอนเทนต์',
      subMenus: [
        {
          title: 'ประชาสัมพันธ์',
          items: [
            {
              id: 'discord-servers',
              label: 'จัดการเซิร์ฟเวอร์',
              description: 'ตรวจสอบและโปรโมทเซิร์ฟเวอร์พาร์ทเนอร์',
              icon: Globe,
            },
            {
              id: 'sticky-messages',
              label: 'ข้อความติดหนึบ',
              description: 'ปักหมุดข้อความในห้องดิสคอร์ด',
              icon: Pin,
            },
          ],
        },
        {
          title: 'มินิเกมและ AI',
          items: [
            {
              id: 'minigames',
              label: 'จัดการมินิเกม',
              description: 'คลังคำศัพท์และตั้งค่ามินิเกมทั้ง 13 เกม',
              icon: Gamepad2,
            },
            {
              id: 'kuma-tenants',
              label: 'จัดการบอท Kuma',
              description: 'ระบบสมาชิก Premium และเซิร์ฟเวอร์ภายนอก',
              icon: Crown,
            },
            {
              id: 'ai-assistant',
              label: 'จัดการ AI พี่หมี',
              description: 'คลังความรู้ กฎร้าน และ Sticker Triggers',
              icon: Bot,
            },
          ],
        },
      ],
    },
    {
      id: 'system',
      label: 'ระบบและการตั้งค่า',
      subMenus: [
        {
          title: 'การจัดการระบบ',
          items: [
            {
              id: 'overview',
              label: 'ภาพรวมระบบ',
              description: 'แดชบอร์ดสถิติและการทำงานรวม',
              icon: LayoutDashboard,
            },
            {
              id: 'manage-staff',
              label: 'ทีมงานและสิทธิ์',
              description: 'ตั้งระดับตำแหน่ง รายชื่อสตาฟฟ์ และสิทธิ์การเข้าถึงเมนู',
              icon: Users,
            },
          ],
        },
      ],
    },
  ];

  // Filter based on user page permissions
  return allNav
    .map((nav) => {
      if (!nav.subMenus) return nav;
      const filteredSub = nav.subMenus
        .map((sub) => ({
          ...sub,
          items: sub.items.filter((item) => (item.id ? canAccessPage(item.id) : true)),
        }))
        .filter((sub) => sub.items.length > 0);

      return {
        ...nav,
        subMenus: filteredSub,
      };
    })
    .filter((nav) => (nav.subMenus ? nav.subMenus.length > 0 : true));
}
