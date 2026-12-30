import { Button } from "@/components/ui/button";
import { toDateInputValue } from "@/lib/utils";
import type {
  BrowsersResponse,
  OsResponse,
  LanguagesResponse,
  LocationsResponse,
} from "@/lib/types/dashboard.types";

type Segments = {
  browser?: string;
  os?: string;
  country?: string;
  language?: string;
  device?: "mobile" | "tablet" | "desktop";
};

interface FiltersBarProps {
  show: boolean;
  customRange: boolean;
  startDate: string;
  endDate: string;
  segments: Segments;
  browsersData: BrowsersResponse | undefined;
  osData: OsResponse | undefined;
  locationsData: LocationsResponse | undefined;
  languagesData: LanguagesResponse | undefined;
  hasActiveFilters: boolean;
  onSetStartDate: (v: string) => void;
  onSetEndDate: (v: string) => void;
  onSetSegment: (key: keyof Segments, value: string) => void;
  onClearSegments: () => void;
}

export function FiltersBar({
  show,
  customRange,
  startDate,
  endDate,
  segments,
  browsersData,
  osData,
  locationsData,
  languagesData,
  hasActiveFilters,
  onSetStartDate,
  onSetEndDate,
  onSetSegment,
  onClearSegments,
}: FiltersBarProps) {
  const today = toDateInputValue(new Date());

  return (
    <>
      {customRange && (
        <div id="dashboard-date-range" className="flex flex-wrap items-center gap-3 mb-4 p-3 rounded-xl border border-border bg-card">
          <label htmlFor="dashboard-start-date" className="text-sm text-muted-foreground">From:</label>
          <input
            id="dashboard-start-date"
            type="date"
            value={startDate}
            max={endDate || today}
            onChange={(e) => onSetStartDate(e.target.value)}
            className="px-3 py-1 text-sm rounded-lg border border-border bg-background"
          />
          <label htmlFor="dashboard-end-date" className="text-sm text-muted-foreground">To:</label>
          <input
            id="dashboard-end-date"
            type="date"
            value={endDate}
            min={startDate}
            max={today}
            onChange={(e) => onSetEndDate(e.target.value)}
            className="px-3 py-1 text-sm rounded-lg border border-border bg-background"
          />
        </div>
      )}

      {show && (
        <div id="dashboard-filters" className="flex flex-wrap items-center gap-3 mb-4 p-3 rounded-xl border border-border bg-card">
          <span className="text-sm font-medium text-muted-foreground">
            Filters:
          </span>
          <select
            aria-label="Browser"
            value={segments.browser || ""}
            onChange={(e) => onSetSegment("browser", e.target.value)}
            className="px-2 py-1 text-sm rounded-lg border border-border bg-background"
          >
            <option value="">All Browsers</option>
            {browsersData?.browsers?.map((b) => (
              <option key={b.browser} value={b.browser}>
                {b.browser}
              </option>
            ))}
          </select>
          <select
            aria-label="Operating system"
            value={segments.os || ""}
            onChange={(e) => onSetSegment("os", e.target.value)}
            className="px-2 py-1 text-sm rounded-lg border border-border bg-background"
          >
            <option value="">All OS</option>
            {osData?.operatingSystems?.map((o) => (
              <option key={o.os} value={o.os}>
                {o.os}
              </option>
            ))}
          </select>
          <select
            aria-label="Country"
            value={segments.country || ""}
            onChange={(e) => onSetSegment("country", e.target.value)}
            className="px-2 py-1 text-sm rounded-lg border border-border bg-background"
          >
            <option value="">All Countries</option>
            {locationsData?.locations?.map((l) => (
              <option key={l.country} value={l.country}>
                {l.country}
              </option>
            ))}
          </select>
          <select
            aria-label="Language"
            value={segments.language || ""}
            onChange={(e) => onSetSegment("language", e.target.value)}
            className="px-2 py-1 text-sm rounded-lg border border-border bg-background"
          >
            <option value="">All Languages</option>
            {languagesData?.languages?.map((l) => (
              <option key={l.language} value={l.language}>
                {l.language}
              </option>
            ))}
          </select>
          <select
            aria-label="Device"
            value={segments.device || ""}
            onChange={(e) => onSetSegment("device", e.target.value)}
            className="px-2 py-1 text-sm rounded-lg border border-border bg-background"
          >
            <option value="">All Devices</option>
            <option value="desktop">Desktop</option>
            <option value="mobile">Mobile</option>
            <option value="tablet">Tablet</option>
          </select>
          {hasActiveFilters && (
            <Button
              variant="ghost"
              size="sm"
              onClick={onClearSegments}
              className="text-xs"
            >
              Clear
            </Button>
          )}
        </div>
      )}
    </>
  );
}
