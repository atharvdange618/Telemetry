import { Button } from "@/components/ui/button";
import { API_URL, apiError, errorMessage } from "@/lib/api";
import { copyText } from "@/lib/clipboard";
import { SEGMENT_KEYS } from "@/lib/dashboard-params";
import { formatSharePeriod, getShareUrl } from "@/lib/share-links";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Share2, Copy, Check } from "lucide-react";
import { useState } from "react";
import { useMutation } from "@tanstack/react-query";
import { toast } from "sonner";
import type { ShareLink, ShareLinkConfig } from "@/lib/types/dashboard.types";


const fetchAPI = async (url: string, options?: RequestInit) => {
  const headers: Record<string, string> = {
    ...(options?.headers as Record<string, string>),
  };
  if (options?.body && !headers["Content-Type"])
    headers["Content-Type"] = "application/json";
  const res = await fetch(url, { ...options, credentials: "include", headers });
  if (!res.ok) throw await apiError(res);
  return res.json();
};

interface ShareButtonProps {
  tenantId: string;
  searchParams: URLSearchParams;
  /** The dashboard's current period, used as the starting choice. */
  currentPeriod: string;
}

export function ShareButton({
  tenantId,
  searchParams,
  currentPeriod,
}: ShareButtonProps) {
  const [open, setOpen] = useState(false);
  const [label, setLabel] = useState("");
  const [period, setPeriod] = useState<string>(currentPeriod);
  const [createdLink, setCreatedLink] = useState<ShareLink | null>(null);
  const [copied, setCopied] = useState(false);

  const createMutation = useMutation({
    mutationFn: (data: { tenantId: string; label?: string; config: ShareLinkConfig }) =>
      fetchAPI(`${API_URL}/api/share-links`, {
        method: "POST",
        body: JSON.stringify(data),
      }),
    onSuccess: (data: { shareLink: ShareLink }) => {
      setCreatedLink(data.shareLink);
      toast.success("Share link created");
    },
    onError: (error) => {
      toast.error(errorMessage(error, "Failed to create share link"));
    },
  });

  const segments: Record<string, string> = {};
  for (const key of SEGMENT_KEYS) {
    const val = searchParams.get(key);
    if (val) segments[key] = val;
  }
  const filters = Object.entries(segments).map(([key, val]) => `${key}: ${val}`);

  const handleCopy = async () => {
    if (!createdLink) return;
    if (!(await copyText(getShareUrl(createdLink.token)))) return;
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const handleCreate = () => {
    if (createMutation.isPending) return;
    const config: ShareLinkConfig = {};
    config.period = period;

    if (filters.length > 0) config.segments = segments;

    createMutation.mutate({
      tenantId,
      label: label.trim() || undefined,
      config,
    });
  };

  const handleOpenChange = (nextOpen: boolean) => {
    setOpen(nextOpen);
    if (nextOpen) setPeriod(currentPeriod);
    if (!nextOpen) {
      setLabel("");
      setCreatedLink(null);
      setCopied(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogTrigger asChild>
        <Button variant="outline" size="sm" className="h-11 gap-1 md:h-8">
          <Share2 className="h-3.5 w-3.5" /> Share
        </Button>
      </DialogTrigger>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Share Dashboard View</DialogTitle>
          <DialogDescription>
            Create a shareable link for the current dashboard view.
          </DialogDescription>
        </DialogHeader>

        {createdLink ? (
          <div className="space-y-4">
            <div className="flex gap-2">
              <Input
                readOnly
                aria-label="Share URL"
                value={getShareUrl(createdLink.token)}
                className="font-mono text-xs"
              />
              <Button
                variant="outline"
                size="icon"
                onClick={handleCopy}
                title="Copy to clipboard"
              >
                {copied ? (
                  <Check className="h-4 w-4 text-green-500" />
                ) : (
                  <Copy className="h-4 w-4" />
                )}
              </Button>
            </div>
            <p className="text-sm text-muted-foreground">
              Anyone with this link can view this dashboard.
            </p>
          </div>
        ) : (
          <div className="space-y-4">
            <Input
              placeholder="Label (optional)"
              aria-label="Link label (optional)"
              maxLength={100}
              value={label}
              onChange={(e) => setLabel(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter") handleCreate();
              }}
            />
            <div className="space-y-2">
              <p className="text-sm font-medium">Time Period</p>
              <div role="group" aria-label="Share period" className="flex rounded-full border border-border bg-muted/30 p-0.5">
                {(["24h", "7d", "30d", "90d"] as const).map((p) => (
                  <button
                    key={p}
                    type="button"
                    aria-pressed={period === p}
                    onClick={() => setPeriod(p)}
                    className={`flex-1 px-3 py-1.5 text-xs font-medium rounded-full transition-all duration-200 ${
                      period === p
                        ? "bg-primary text-primary-foreground shadow-sm"
                        : "text-muted-foreground hover:text-foreground"
                    }`}
                  >
                    {p}
                  </button>
                ))}
              </div>
            </div>
            <p className="text-sm text-muted-foreground break-words text-pretty">
              Viewers see only this period ({formatSharePeriod({ period }).toLowerCase()})
              {filters.length > 0
                ? ` and these filters (${filters.join(", ")}).`
                : ", with no filters."}
            </p>
            <DialogFooter>
              <Button
                onClick={handleCreate}
                disabled={createMutation.isPending}
              >
                {createMutation.isPending ? "Creating..." : "Create Link"}
              </Button>
            </DialogFooter>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}
