import { useLocation, Link } from "react-router-dom";
import { useEffect } from "react";
import { Button } from "@/components/ui/button";
import { BearLogo } from "@/components/bear-cafe/BearLogo";
import { Home } from "lucide-react";
import { t } from "@/content";
import { useSeoMeta } from "@/lib/seo";

const NotFound = () => {
  const location = useLocation();
  useSeoMeta({
    title: "ไม่พบหน้าที่ต้องการ (404) | Bear Café",
    description: "ไม่พบหน้าเว็บไซต์ที่คุณกำลังค้นหา กลับสู่หน้าหลัก Bear Café เพื่อค้นหากลุ่มดิสคอร์ดไทย",
    path: location.pathname,
    noindex: true,
  });

  useEffect(() => {
    console.error("404 Error: User attempted to access non-existent route:", location.pathname);
  }, [location.pathname]);

  return (
    <div className="flex min-h-screen items-center justify-center bg-gradient-to-br from-cream via-peach/20 to-blush/30 dark:from-background dark:via-background dark:to-muted/20 p-4">
      <div className="text-center max-w-md mx-auto">
        <div className="mb-6 sm:mb-8">
          <BearLogo size="lg" noFloat className="mx-auto" />
        </div>
        <h1 className="mb-3 sm:mb-4 text-5xl sm:text-6xl font-bold text-foreground">404</h1>
        <p className="mb-2 text-lg sm:text-xl font-medium text-foreground">{t('notFound.title')}</p>
        <p className="mb-6 sm:mb-8 text-sm sm:text-base text-muted-foreground">
          {t('notFound.description')}
        </p>
        <Button asChild className="w-full sm:w-auto px-6">
          <Link to="/" className="gap-2">
            <Home className="w-4 h-4" />
            {t('notFound.backHome')}
          </Link>
        </Button>
      </div>
    </div>
  );
};

export default NotFound;
