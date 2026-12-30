import { HelpCircle } from "lucide-react";
import { useState } from "react";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip";

interface InfoTooltipProps {
  label: string;
  content: string;
  className?: string;
}

export function InfoTooltip({ label, content, className = "" }: InfoTooltipProps) {
  const [open, setOpen] = useState(false);

  return (
    <Tooltip delayDuration={200} open={open} onOpenChange={setOpen}>
      <TooltipTrigger asChild>
        <button
          type="button"
          aria-label={`About ${label}`}
          onClick={(event) => {
            // Radix closes on click by default, which hides the help on touch.
            event.preventDefault();
            setOpen(true);
          }}
          className={`inline-flex items-center rounded-sm text-muted-foreground hover:text-foreground transition-colors focus-visible:outline-2 focus-visible:outline-ring ${className}`}
        >
          <HelpCircle className="h-3.5 w-3.5" aria-hidden="true" />
        </button>
      </TooltipTrigger>
      <TooltipContent
        side="top"
        className="max-w-64 text-xs leading-relaxed font-normal"
      >
        {content}
      </TooltipContent>
    </Tooltip>
  );
}
