import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/ConfirmDialog";
import { API_URL, apiError, errorMessage } from "@/lib/api";
import { copyText } from "@/lib/clipboard";
import { getShareUrl } from "@/lib/share-links";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Link2, Copy, Check, Trash2 } from "lucide-react";
import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import type { ShareLink, ShareLinksResponse } from "@/lib/types/dashboard.types";


const fetchAPI = async (url: string, options?: RequestInit) => {
  const headers: Record<string, string> = {
    ...(options?.headers as Record<string, string>),
  };
  if (options?.body && !headers["Content-Type"])
    headers["Content-Type"] = "application/json";
  const res = await fetch(url, { ...options, credentials: "include", headers });
  if (!res.ok) throw await apiError(res);
  if (res.status === 204) return null;
  return res.json();
};

interface ShareLinksDialogProps {
  tenantId: string;
}

export function ShareLinksDialog({ tenantId }: ShareLinksDialogProps) {
  const [open, setOpen] = useState(false);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const queryClient = useQueryClient();

  const { data, isLoading, isError, isFetching, refetch } = useQuery<ShareLinksResponse>({
    queryKey: ["shareLinks", tenantId],
    queryFn: () =>
      fetchAPI(`${API_URL}/api/share-links?tenantId=${tenantId}`),
    enabled: open,
    // The dialog shows its own error state.
    meta: { silentError: true },
  });

  const deleteMutation = useMutation({
    mutationFn: (id: string) =>
      fetchAPI(`${API_URL}/api/share-links/${id}`, { method: "DELETE" }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["shareLinks", tenantId] });
      toast.success("Share link deleted");
    },
    onError: (error) => {
      toast.error(errorMessage(error, "Failed to delete share link"));
    },
  });

  const handleCopy = async (link: ShareLink) => {
    if (!(await copyText(getShareUrl(link.token)))) return;
    setCopiedId(link.id);
    setTimeout(() => setCopiedId(null), 2000);
  };

  const formatDate = (dateStr: string) => {
    return new Date(dateStr).toLocaleDateString("en-US", {
      month: "short",
      day: "numeric",
      year: "numeric",
    });
  };

  const formatConfig = (link: ShareLink) => {
    const parts: string[] = [];
    if (link.config.period) parts.push(link.config.period);
    if (link.config.segments) {
      for (const [k, v] of Object.entries(link.config.segments)) {
        if (v) parts.push(`${k}: ${v}`);
      }
    }
    return parts.join(", ") || "Default view";
  };

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button variant="ghost" size="sm" className="gap-2">
          <Link2 className="h-4 w-4" /> Manage Links
        </Button>
      </DialogTrigger>
      <DialogContent className="max-h-[85dvh] overflow-y-auto sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle>Share Links</DialogTitle>
          <DialogDescription>
            Manage all shareable links for this site.
          </DialogDescription>
        </DialogHeader>

        {isLoading ? (
          <p className="text-sm text-muted-foreground py-4">Loading...</p>
        ) : isError && !data ? (
          <div role="alert" className="flex flex-wrap items-center justify-between gap-3 py-4">
            <p className="text-sm text-destructive">Couldn't load share links.</p>
            <Button variant="outline" size="sm" disabled={isFetching} onClick={() => void refetch()}>
              {isFetching ? "Retrying..." : "Try again"}
            </Button>
          </div>
        ) : !data?.shareLinks?.length ? (
          <p className="text-sm text-muted-foreground py-4">
            No share links yet. Create one from the dashboard.
          </p>
        ) : (
          <Table scrollLabel="Share links" className="block sm:table">
            <TableHeader className="hidden sm:table-header-group">
              <TableRow>
                <TableHead>Label</TableHead>
                <TableHead>View</TableHead>
                <TableHead>Created</TableHead>
                <TableHead className="w-24">Actions</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody className="block sm:table-row-group">
              {data.shareLinks.map((link) => (
                <TableRow key={link.id} className="flex flex-col gap-1 py-3 sm:table-row sm:py-0">
                  <TableCell className="whitespace-normal break-words p-0 font-medium sm:whitespace-nowrap sm:p-2">
                    {link.label || "Untitled"}
                  </TableCell>
                  <TableCell className="whitespace-normal break-words p-0 text-muted-foreground text-sm sm:whitespace-nowrap sm:p-2">
                    {formatConfig(link)}
                  </TableCell>
                  <TableCell className="p-0 text-muted-foreground text-sm sm:p-2">
                    {formatDate(link.createdAt)}
                  </TableCell>
                  <TableCell className="p-0 sm:p-2">
                    <div className="flex gap-1">
                      <Button
                        variant="ghost"
                        size="icon"
                        className="size-11 sm:size-7"
                        onClick={() => handleCopy(link)}
                        title="Copy link"
                      >
                        {copiedId === link.id ? (
                          <Check className="h-3.5 w-3.5 text-green-500" />
                        ) : (
                          <Copy className="h-3.5 w-3.5" />
                        )}
                      </Button>
                      <ConfirmDialog
                        trigger={
                          <Button
                            variant="ghost"
                            size="icon"
                            className="size-11 text-destructive hover:text-destructive sm:size-7"
                            title="Delete link"
                            disabled={deleteMutation.isPending}
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </Button>
                        }
                        title={`Delete ${link.label || "Untitled"}?`}
                        description={`This deletes the ${link.label || "Untitled"} share link (${formatConfig(link)}, created ${formatDate(link.createdAt)}). Anyone using it will lose access to this dashboard.`}
                        confirmLabel="Delete link"
                        pendingLabel="Deleting..."
                        onConfirm={() => deleteMutation.mutateAsync(link.id)}
                      />
                    </div>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        )}
      </DialogContent>
    </Dialog>
  );
}
