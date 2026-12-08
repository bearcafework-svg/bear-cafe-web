import { useTheme } from "next-themes";
import { Toaster as Sonner, toast } from "sonner";

type ToasterProps = React.ComponentProps<typeof Sonner>;

const Toaster = ({ ...props }: ToasterProps) => {
  const { theme = "system" } = useTheme();

  return (
    <Sonner
      theme={theme as ToasterProps["theme"]}
      className="toaster group font-sans"
      position="bottom-right"
      closeButton
      richColors
      duration={3500}
      toastOptions={{
        classNames: {
          toast:
            "group toast group-[.toaster]:bg-[#FFFDF9]/95 dark:group-[.toaster]:bg-[#1C1815]/95 group-[.toaster]:text-[#2D241E] dark:group-[.toaster]:text-[#F5EFEA] group-[.toaster]:border group-[.toaster]:border-[#EADBCE]/80 dark:group-[.toaster]:border-[#382B24]/70 group-[.toaster]:shadow-[0_8px_30px_rgba(60,40,20,0.12)] dark:group-[.toaster]:shadow-[0_8px_32px_rgba(0,0,0,0.5)] group-[.toaster]:rounded-2xl group-[.toaster]:p-3.5 group-[.toaster]:backdrop-blur-md group-[.toaster]:transition-all",
          title: "font-semibold text-sm tracking-tight text-[#2D241E] dark:text-[#F5EFEA]",
          description: "text-xs text-[#786960] dark:text-[#A8988F] font-normal leading-relaxed mt-0.5",
          actionButton:
            "group-[.toast]:bg-primary group-[.toast]:text-primary-foreground group-[.toast]:rounded-xl text-xs font-medium px-3 py-1.5 transition-colors shadow-xs hover:brightness-105",
          cancelButton:
            "group-[.toast]:bg-muted group-[.toast]:text-muted-foreground group-[.toast]:rounded-xl text-xs font-medium px-3 py-1.5 transition-colors",
          closeButton:
            "group-[.toast]:bg-[#FFFDF9] dark:group-[.toast]:bg-[#1C1815] group-[.toast]:border group-[.toast]:border-[#EADBCE]/80 dark:group-[.toast]:border-[#382B24]/70 group-[.toast]:text-[#786960] dark:group-[.toast]:text-[#A8988F] hover:group-[.toast]:text-[#2D241E] dark:hover:group-[.toast]:text-[#F5EFEA] rounded-full transition-colors",
          success:
            "group-[.toaster]:border-emerald-500/35 dark:group-[.toaster]:border-emerald-500/35",
          error:
            "group-[.toaster]:border-rose-500/35 dark:group-[.toaster]:border-rose-500/35",
          warning:
            "group-[.toaster]:border-amber-500/35 dark:group-[.toaster]:border-amber-500/35",
          info:
            "group-[.toaster]:border-sky-500/35 dark:group-[.toaster]:border-sky-500/35",
        },
      }}
      {...props}
    />
  );
};

export { Toaster, toast };
