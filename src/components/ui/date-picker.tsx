import * as React from "react";
import { format, parse, isValid } from "date-fns";
import { Calendar as CalendarIcon, Clock, X } from "lucide-react";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Calendar } from "@/components/ui/calendar";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";

interface DatePickerProps {
  value?: string; // YYYY-MM-DD
  onChange?: (date: string) => void;
  placeholder?: string;
  className?: string;
  disabled?: boolean;
}

export function DatePicker({ value, onChange, placeholder = "วว/ดด/ปปปป", className, disabled }: DatePickerProps) {
  // Local state for the typed text
  const [inputValue, setInputValue] = React.useState("");
  const [popoverOpen, setPopoverOpen] = React.useState(false);

  // Sync value (YYYY-MM-DD) -> inputValue (dd/MM/yyyy)
  React.useEffect(() => {
    if (value) {
      const parts = value.split('-');
      if (parts.length === 3) {
        const formatted = `${parts[2].padStart(2, '0')}/${parts[1].padStart(2, '0')}/${parts[0]}`;
        setInputValue(formatted);
      }
    } else {
      setInputValue("");
    }
  }, [value]);

  const dateValue = React.useMemo(() => {
    if (!value) return undefined;
    const parts = value.split('-');
    if (parts.length !== 3) return undefined;
    const year = parseInt(parts[0], 10);
    const month = parseInt(parts[1], 10) - 1;
    const day = parseInt(parts[2], 10);
    return new Date(year, month, day);
  }, [value]);

  // Handle typing inside input
  const handleInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    let text = e.target.value;
    
    // Automatically format typing e.g. 15072026 -> 15/07/2026
    // Allow digits and slashes
    text = text.replace(/[^0-9/]/g, "");
    
    // Auto-insert slash for convenience
    if (text.length === 2 && !text.includes("/")) {
      text = text + "/";
    } else if (text.length === 5 && text.split("/").length === 2) {
      text = text + "/";
    }
    
    // Cap length at 10 (dd/MM/yyyy)
    if (text.length > 10) {
      text = text.slice(0, 10);
    }
    
    setInputValue(text);

    // Validate if it is a complete dd/MM/yyyy
    if (text.length === 10) {
      const parsedDate = parse(text, "dd/MM/yyyy", new Date());
      if (isValid(parsedDate)) {
        const year = parsedDate.getFullYear();
        const month = String(parsedDate.getMonth() + 1).padStart(2, '0');
        const day = String(parsedDate.getDate()).padStart(2, '0');
        onChange?.(`${year}-${month}-${day}`);
      }
    } else if (text === "") {
      onChange?.("");
    }
  };

  const handleSelect = (selectedDate: Date | undefined) => {
    if (selectedDate) {
      const year = selectedDate.getFullYear();
      const month = String(selectedDate.getMonth() + 1).padStart(2, '0');
      const day = String(selectedDate.getDate()).padStart(2, '0');
      onChange?.(`${year}-${month}-${day}`);
      setPopoverOpen(false);
    } else {
      onChange?.("");
    }
  };

  return (
    <div className={cn("relative flex items-center w-full", className)}>
      <Input
        value={inputValue}
        onChange={handleInputChange}
        placeholder={placeholder}
        disabled={disabled}
        className="w-full pr-10 border-latte/40 rounded-xl text-sm h-10 bg-background"
      />
      <Popover open={popoverOpen} onOpenChange={setPopoverOpen}>
        <PopoverTrigger asChild>
          <Button
            type="button"
            variant="ghost"
            size="icon"
            disabled={disabled}
            className="absolute right-1 top-1 h-8 w-8 hover:bg-cream/20 text-amber-700 rounded-lg shrink-0"
          >
            <CalendarIcon className="h-4.5 w-4.5" />
          </Button>
        </PopoverTrigger>
        <PopoverContent className="w-auto p-0 border-latte/40 rounded-2xl shadow-xl bg-card" align="start">
          <Calendar
            mode="single"
            selected={dateValue}
            onSelect={handleSelect}
            initialFocus
          />
          <div className="border-t border-latte/20 p-2 flex justify-center bg-muted/20 rounded-b-2xl">
            <Button
              type="button"
              variant="ghost"
              size="sm"
              className="w-full text-xs font-semibold text-amber-700 hover:text-amber-800 hover:bg-cream/10 h-8 rounded-lg"
              onClick={() => {
                const today = new Date();
                handleSelect(today);
              }}
            >
              เลือกวันนี้ (Today)
            </Button>
          </div>
        </PopoverContent>
      </Popover>
    </div>
  );
}

interface DateTimePickerProps {
  value?: string; // YYYY-MM-DDTHH:mm
  onChange?: (dateTime: string) => void;
  placeholder?: string;
  className?: string;
  disabled?: boolean;
}

export function DateTimePicker({
  value = "",
  onChange,
  placeholder = "เลือกวันและเวลา",
  className,
  disabled,
}: DateTimePickerProps) {
  const [popoverOpen, setPopoverOpen] = React.useState(false);

  const parsed = React.useMemo(() => {
    if (!value) return { date: undefined as Date | undefined, hour: "00", minute: "00" };
    const [datePart, timePart = "00:00"] = value.split("T");
    const parts = datePart.split("-");
    if (parts.length !== 3) return { date: undefined as Date | undefined, hour: "00", minute: "00" };
    const year = parseInt(parts[0], 10);
    const month = parseInt(parts[1], 10) - 1;
    const day = parseInt(parts[2], 10);
    const d = new Date(year, month, day);
    const [hh = "00", mm = "00"] = timePart.split(":");
    return {
      date: isValid(d) ? d : undefined,
      hour: hh.padStart(2, "0").slice(0, 2),
      minute: mm.padStart(2, "0").slice(0, 2),
    };
  }, [value]);

  const emitValue = (d: Date, hour: string, minute: string) => {
    const year = d.getFullYear();
    const month = String(d.getMonth() + 1).padStart(2, "0");
    const day = String(d.getDate()).padStart(2, "0");
    onChange?.(`${year}-${month}-${day}T${hour.padStart(2, "0")}:${minute.padStart(2, "0")}`);
  };

  const displayText = React.useMemo(() => {
    if (!parsed.date) return "";
    return `${format(parsed.date, "dd/MM/yyyy")} ${parsed.hour}:${parsed.minute}`;
  }, [parsed]);

  const hours = React.useMemo(() => Array.from({ length: 24 }, (_, i) => String(i).padStart(2, "0")), []);
  const minutes = React.useMemo(() => Array.from({ length: 60 }, (_, i) => String(i).padStart(2, "0")), []);

  return (
    <Popover open={popoverOpen} onOpenChange={setPopoverOpen}>
      <div className={cn("relative flex items-center w-full", className)}>
        <PopoverTrigger asChild>
          <Button
            type="button"
            variant="outline"
            disabled={disabled}
            className={cn(
              "w-full h-9 justify-between px-3 font-normal rounded-[var(--admin-radius-control)] border-[var(--admin-border-default)] bg-[var(--admin-surface-card)] hover:bg-[var(--admin-surface-subtle)]/60 text-sm",
              !displayText && "text-[var(--admin-text-muted)]",
            )}
          >
            <span className="truncate">{displayText || placeholder}</span>
            <CalendarIcon className="h-4 w-4 shrink-0 text-[var(--admin-accent-amber)] ml-2" />
          </Button>
        </PopoverTrigger>
        {value && !disabled && (
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onChange?.("");
            }}
            className="absolute right-8 p-1 rounded-md text-[var(--admin-text-muted)] hover:text-[var(--admin-text-body)] hover:bg-[var(--admin-surface-subtle)]"
            title="ล้างวันเวลา"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        )}
      </div>

      <PopoverContent
        className="w-auto p-0 rounded-[var(--admin-radius-card)] border-[var(--admin-border-default)] bg-[var(--admin-surface-section)] shadow-xl"
        align="start"
      >
        <Calendar
          mode="single"
          selected={parsed.date}
          onSelect={(selectedDate) => {
            if (selectedDate) {
              emitValue(selectedDate, parsed.hour, parsed.minute);
            }
          }}
          initialFocus
        />
        <div className="border-t border-[var(--admin-border-subtle)] px-3 py-2.5 flex items-center justify-between gap-2 bg-[var(--admin-surface-subtle)]/40">
          <div className="flex items-center gap-1.5 text-xs font-semibold text-[var(--admin-text-muted)]">
            <Clock className="h-3.5 w-3.5 text-[var(--admin-accent-amber)]" />
            <span>เวลา</span>
          </div>
          <div className="flex items-center gap-1">
            <select
              aria-label="ชั่วโมง"
              value={parsed.hour}
              onChange={(e) => {
                const baseDate = parsed.date ?? new Date();
                emitValue(baseDate, e.target.value, parsed.minute);
              }}
              className="h-8 px-2 rounded-lg border border-[var(--admin-border-default)] bg-[var(--admin-surface-card)] text-xs font-mono text-[var(--admin-text-body)] focus:outline-none"
            >
              {hours.map((h) => (
                <option key={h} value={h}>
                  {h}
                </option>
              ))}
            </select>
            <span className="text-xs font-bold text-[var(--admin-text-muted)]">:</span>
            <select
              aria-label="นาที"
              value={parsed.minute}
              onChange={(e) => {
                const baseDate = parsed.date ?? new Date();
                emitValue(baseDate, parsed.hour, e.target.value);
              }}
              className="h-8 px-2 rounded-lg border border-[var(--admin-border-default)] bg-[var(--admin-surface-card)] text-xs font-mono text-[var(--admin-text-body)] focus:outline-none"
            >
              {minutes.map((m) => (
                <option key={m} value={m}>
                  {m}
                </option>
              ))}
            </select>
          </div>
        </div>
        <div className="border-t border-[var(--admin-border-subtle)] p-2 flex items-center gap-2 bg-[var(--admin-surface-subtle)]/20 rounded-b-[var(--admin-radius-card)]">
          <Button
            type="button"
            variant="ghost"
            size="sm"
            className="flex-1 h-8 text-xs font-semibold text-[var(--admin-accent-amber)] hover:bg-[var(--admin-surface-subtle)] rounded-lg"
            onClick={() => {
              const now = new Date();
              emitValue(now, String(now.getHours()).padStart(2, "0"), String(now.getMinutes()).padStart(2, "0"));
            }}
          >
            ตอนนี้
          </Button>
          <Button
            type="button"
            variant="ghost"
            size="sm"
            className="h-8 text-xs text-[var(--admin-text-muted)] hover:bg-[var(--admin-surface-subtle)] rounded-lg"
            onClick={() => {
              onChange?.("");
              setPopoverOpen(false);
            }}
          >
            ล้างค่า
          </Button>
          <Button
            type="button"
            size="sm"
            className="h-8 text-xs rounded-lg px-3"
            onClick={() => setPopoverOpen(false)}
          >
            ตกลง
          </Button>
        </div>
      </PopoverContent>
    </Popover>
  );
}
