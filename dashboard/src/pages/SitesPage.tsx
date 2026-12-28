import { Button } from "@/components/ui/button";
import { API_URL, apiError, errorMessage } from "@/lib/api";
import { copyText } from "@/lib/clipboard";
import { Label } from "@/components/ui/label";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { SEO } from "@/components/SEO";
import { Input } from "@/components/ui/input";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import type { FormEvent } from "react";
import type { Tenant } from "@/lib/types/dashboard.types";
import { useTenants } from "@/hooks/useTenants";
import { Badge } from "@/components/ui/badge";
import { X, Copy, Check, Pencil } from "lucide-react";
import { toast } from "sonner";
import { normalizeOrigin } from "@/lib/utils";
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { PageHeader } from "@/components/layout/PageHeader";
import { ShareLinksDialog } from "@/components/dashboard/ShareLinksDialog";

const TRACKER_URL = import.meta.env.VITE_API_URL;

const fetchAPI = async (url: string, options?: RequestInit) => {
  const headers: Record<string, string> = {
    ...(options?.headers as Record<string, string>),
  };
  if (options?.body && !headers["Content-Type"])
    headers["Content-Type"] = "application/json";
  const res = await fetch(url, {
    ...options,
    credentials: "include",
    headers,
  });
  if (!res.ok) throw await apiError(res);
  if (res.status === 204) return null;
  return res.json();
};

const MIN_NAME = 3;
const MAX_NAME = 100;
const MAX_DOMAINS = 20;

function nameError(value: string): string | null {
  const length = value.trim().length;
  if (length === 0) return "Enter a site name.";
  if (length < MIN_NAME) return `Use at least ${MIN_NAME} characters.`;
  if (length > MAX_NAME) return `Use ${MAX_NAME} characters or fewer.`;
  return null;
}

function FieldError({ id, message }: { id: string; message: string | null }) {
  if (!message) return null;
  return (
    <p id={id} role="alert" className="text-sm text-destructive break-words">
      {message}
    </p>
  );
}

const SitesPage = () => {
  const queryClient = useQueryClient();
  const [newSiteName, setNewSiteName] = useState("");
  const [newSiteDomains, setNewSiteDomains] = useState("");
  const [editingTenantId, setEditingTenantId] = useState<string | null>(null);
  const [editingNameId, setEditingNameId] = useState<string | null>(null);
  const [editingName, setEditingName] = useState("");
  const [newDomain, setNewDomain] = useState("");
  const [copiedTenantId, setCopiedTenantId] = useState<string | null>(null);
  const [createErrors, setCreateErrors] = useState<{ name: string | null; domains: string | null }>({
    name: null,
    domains: null,
  });
  const [renameError, setRenameError] = useState<string | null>(null);
  const [domainError, setDomainError] = useState<string | null>(null);

  const { data: tenantsData, isLoading, isFetching, isError, refetch } = useTenants();

  const createTenant = useMutation({
    mutationFn: (data: { name: string; domains: string[] }) =>
      fetchAPI(`${API_URL}/api/tenants`, {
        method: "POST",
        body: JSON.stringify(data),
      }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["tenants"] });
      setNewSiteName("");
      setNewSiteDomains("");
      toast.success("Site created");
    },
    onError: (error) => toast.error(errorMessage(error, "Couldn't create the site. Try again.")),
  });

  const updateTenant = useMutation({
    mutationFn: ({ id, domains }: { id: string; domains: string[] }) =>
      fetchAPI(`${API_URL}/api/tenants/${id}`, {
        method: "PUT",
        body: JSON.stringify({
          name: tenantsData?.tenants?.find((t: Tenant) => t.id === id)?.name,
          domains,
        }),
      }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["tenants"] });
      setEditingTenantId(null);
      setNewDomain("");
      setDomainError(null);
      toast.success("Domains updated");
    },
    onError: (error) => toast.error(errorMessage(error, "Couldn't update domains. Try again.")),
  });

  const renameTenant = useMutation({
    mutationFn: ({ id, name }: { id: string; name: string }) =>
      fetchAPI(`${API_URL}/api/tenants/${id}`, {
        method: "PUT",
        body: JSON.stringify({
          name,
          domains:
            tenantsData?.tenants?.find((t: Tenant) => t.id === id)?.domains ??
            [],
        }),
      }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["tenants"] });
      setEditingNameId(null);
      setEditingName("");
      toast.success("Site renamed");
    },
    onError: (error) => toast.error(errorMessage(error, "Couldn't rename the site. Try again.")),
  });

  const deleteTenant = useMutation({
    mutationFn: (tenantId: string) =>
      fetchAPI(`${API_URL}/api/tenants/${tenantId}`, {
        method: "DELETE",
      }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["tenants"] });
      toast.success("Site deleted");
    },
    onError: (error) => toast.error(errorMessage(error, "Couldn't delete the site. Try again.")),
  });

  const handleCreateSite = (e: FormEvent) => {
    e.preventDefault();
    if (createTenant.isPending) return;
    const inputs = newSiteDomains
      .split(",")
      .map((d) => d.trim())
      .filter(Boolean);
    const origins = inputs.map(normalizeOrigin);
    const invalid = inputs.filter((_, i) => origins[i] === null);
    const domains = [
      ...new Set(origins.filter((o): o is string => o !== null)),
    ];
    const errors = {
      name: nameError(newSiteName),
      domains: invalid.length > 0
        ? `Not a valid domain: ${invalid.join(", ")}`
        : domains.length > MAX_DOMAINS
          ? `Add ${MAX_DOMAINS} domains or fewer.`
          : null,
    };
    setCreateErrors(errors);
    if (errors.name || errors.domains) {
      document.getElementById(errors.name ? "new-site-name" : "new-site-domains")?.focus();
      return;
    }
    createTenant.mutate({ name: newSiteName.trim(), domains });
  };

  const closeRename = () => {
    setEditingNameId(null);
    setEditingName("");
    setRenameError(null);
  };

  const handleRename = (id: string) => {
    if (renameTenant.isPending) return;
    const error = nameError(editingName);
    setRenameError(error);
    if (!error) renameTenant.mutate({ id, name: editingName.trim() });
  };

  const handleAddDomain = (e: FormEvent, tenant: Tenant) => {
    e.preventDefault();
    if (updateTenant.isPending) return;
    // One draft is shared by every card, so only read it on the card it belongs to.
    const input = editingTenantId === tenant.id ? newDomain.trim() : "";
    const origin = normalizeOrigin(input);
    const error = !input
      ? "Enter a domain."
      : !origin
        ? `Not a valid domain: ${input}`
        : tenant.domains.includes(origin)
          ? `${origin} is already added.`
          : tenant.domains.length >= MAX_DOMAINS
            ? `A site can have up to ${MAX_DOMAINS} domains.`
            : null;
    if (error || !origin) {
      if (editingTenantId !== tenant.id) setNewDomain("");
      setEditingTenantId(tenant.id);
      setDomainError(error);
      document.getElementById(`add-domain-${tenant.id}`)?.focus();
      return;
    }
    setDomainError(null);
    // The input clears in onSuccess, so a failed save keeps what was typed.
    updateTenant.mutate({ id: tenant.id, domains: [...tenant.domains, origin] });
  };

  const handleRemoveDomain = (tenant: Tenant, domain: string) => {
    const domains = tenant.domains.filter((d) => d !== domain);
    updateTenant.mutate({ id: tenant.id, domains });
  };

  const getEmbedScript = (tenant: Tenant) => {
    const apiKeyAttr = tenant.apiKey ? ` data-api-key="${tenant.apiKey}"` : "";
    return `<script async defer src="${TRACKER_URL}/analytics.js" data-tenant-id="${tenant.id}"${apiKeyAttr}></script>`;
  };

  const handleCopyScript = async (tenant: Tenant) => {
    if (!(await copyText(getEmbedScript(tenant)))) return;
    setCopiedTenantId(tenant.id);
    setTimeout(() => setCopiedTenantId(null), 2000);
  };

  return (
    <>
      <SEO
        title="Sites"
        description="Configure your tracked domains, view tracking snippet integration scripts, and manage site parameters."
        noindex={true}
      />
      <PageHeader title="Sites" />
      <div className="p-4 md:p-6">
        <Card>
        <CardHeader>
          <CardTitle>Create New Site</CardTitle>
          <CardDescription>Add a new website to your account.</CardDescription>
        </CardHeader>
        <CardContent>
          <form onSubmit={handleCreateSite} noValidate className="space-y-4">
            <div className="space-y-2">
              <Label htmlFor="new-site-name">Site name</Label>
              <Input
                id="new-site-name"
                placeholder="My Awesome Blog"
                value={newSiteName}
                aria-invalid={createErrors.name !== null}
                aria-describedby={createErrors.name ? "new-site-name-error" : "new-site-name-hint"}
                onChange={(e) => {
                  setNewSiteName(e.target.value);
                  if (createErrors.name) setCreateErrors({ ...createErrors, name: nameError(e.target.value) });
                }}
              />
              {createErrors.name ? (
                <FieldError id="new-site-name-error" message={createErrors.name} />
              ) : (
                <p id="new-site-name-hint" className="text-sm text-muted-foreground">
                  {MIN_NAME} to {MAX_NAME} characters.
                </p>
              )}
            </div>
            <div className="space-y-2">
              <Label htmlFor="new-site-domains">Allowed domains</Label>
              <Input
                id="new-site-domains"
                placeholder="example.com, blog.example.com"
                value={newSiteDomains}
                aria-invalid={createErrors.domains !== null}
                aria-describedby={createErrors.domains ? "new-site-domains-error" : "new-site-domains-hint"}
                onChange={(e) => {
                  setNewSiteDomains(e.target.value);
                  if (createErrors.domains) setCreateErrors({ ...createErrors, domains: null });
                }}
              />
              {createErrors.domains ? (
                <FieldError id="new-site-domains-error" message={createErrors.domains} />
              ) : (
                <p id="new-site-domains-hint" className="text-sm text-muted-foreground">
                  Optional. Separate several with commas.
                </p>
              )}
            </div>
            <Button type="submit" disabled={createTenant.isPending}>
              {createTenant.isPending ? "Creating..." : "Create"}
            </Button>
          </form>
        </CardContent>
      </Card>

      <div className="mt-8">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-2xl font-bold">Your Sites</h2>
          <Button variant="outline" size="sm" disabled={isFetching} onClick={() => void refetch()}>
            Refresh tracking status
          </Button>
        </div>
        {isError && <p role="alert">Couldn't load tracking status. Try again.</p>}
        <div className="space-y-4">
          {isLoading && <p>Loading sites...</p>}
          {tenantsData?.tenants?.map((tenant: Tenant) => (
            <Card key={tenant.id}>
              <CardHeader>
                {editingNameId === tenant.id ? (
                  <div className="space-y-2">
                    <div className="flex items-center gap-2">
                      <Input
                        aria-label="Site name"
                        aria-invalid={renameError !== null}
                        aria-describedby={renameError ? "rename-site-error" : undefined}
                        value={editingName}
                        onChange={(e) => {
                          setEditingName(e.target.value);
                          if (renameError) setRenameError(nameError(e.target.value));
                        }}
                        onKeyDown={(e) => {
                          if (e.key === "Enter") {
                            e.preventDefault();
                            handleRename(tenant.id);
                          }
                          if (e.key === "Escape") closeRename();
                        }}
                        autoFocus
                        className="text-lg font-bold"
                      />
                      <Button
                        size="sm"
                        onClick={() => handleRename(tenant.id)}
                        disabled={renameTenant.isPending}
                      >
                        {renameTenant.isPending ? "Saving..." : "Save"}
                      </Button>
                      <Button size="sm" variant="ghost" onClick={closeRename}>
                        Cancel
                      </Button>
                    </div>
                    <FieldError id="rename-site-error" message={renameError} />
                  </div>
                ) : (
                  <div className="flex items-center gap-1">
                    <CardTitle>{tenant.name}</CardTitle>
                    <Button
                      variant="ghost"
                      size="icon"
                      aria-label={`Rename ${tenant.name}`}
                      title="Rename"
                      onClick={() => {
                        setEditingNameId(tenant.id);
                        setEditingName(tenant.name);
                        setRenameError(null);
                      }}
                    >
                      <Pencil className="h-4 w-4" />
                    </Button>
                  </div>
                )}
              </CardHeader>
              <CardContent className="space-y-4">
                <h3 className="font-semibold">Embed Script</h3>
                <div className="flex gap-2">
                  <Input
                    readOnly
                    value={getEmbedScript(tenant)}
                    className="font-mono text-xs"
                  />
                  <Button
                    variant="outline"
                    size="icon"
                    onClick={() => handleCopyScript(tenant)}
                    title="Copy to clipboard"
                  >
                    {copiedTenantId === tenant.id ? (
                      <Check className="h-4 w-4 text-green-500" />
                    ) : (
                      <Copy className="h-4 w-4" />
                    )}
                  </Button>
                </div>
                <p className="text-sm text-muted-foreground">
                  {tenant.lastEventAt ? (
                    <>Last event received{" "}
                      <time dateTime={tenant.lastEventAt}>
                        {new Date(tenant.lastEventAt).toLocaleString()}
                      </time>
                    </>
                  ) : tenant.lastEventAt === null ? (
                    "No events received yet"
                  ) : (
                    "Tracking status unavailable"
                  )}
                </p>

                <h3 className="font-semibold">Allowed Domains</h3>
                <div className="flex flex-wrap gap-2">
                  {tenant.domains?.map((domain) => (
                    <Badge key={domain} variant="secondary" className="gap-1">
                      {domain}
                      <button
                        onClick={() => handleRemoveDomain(tenant, domain)}
                        aria-label={`Remove ${domain}`}
                        className="-my-1 -mr-1.5 ml-0.5 rounded-full p-1.5 hover:bg-muted-foreground/20"
                      >
                        <X className="h-3 w-3" />
                      </button>
                    </Badge>
                  ))}
                </div>
                <form onSubmit={(e) => handleAddDomain(e, tenant)} noValidate className="space-y-2">
                  <Label htmlFor={`add-domain-${tenant.id}`}>Add a domain</Label>
                  <div className="flex gap-2">
                    <Input
                      id={`add-domain-${tenant.id}`}
                      placeholder="example.com"
                      value={editingTenantId === tenant.id ? newDomain : ""}
                      aria-invalid={editingTenantId === tenant.id && domainError !== null}
                      aria-describedby={
                        editingTenantId === tenant.id && domainError ? `add-domain-${tenant.id}-error` : undefined
                      }
                      onChange={(e) => {
                        setEditingTenantId(tenant.id);
                        setNewDomain(e.target.value);
                        setDomainError(null);
                      }}
                    />
                    <Button type="submit" variant="outline" disabled={updateTenant.isPending}>
                      {updateTenant.isPending && updateTenant.variables.id === tenant.id ? "Saving..." : "Add"}
                    </Button>
                  </div>
                  <FieldError
                    id={`add-domain-${tenant.id}-error`}
                    message={editingTenantId === tenant.id ? domainError : null}
                  />
                </form>

                <div className="flex justify-end gap-2">
                  <ShareLinksDialog tenantId={tenant.id} />
                  <Dialog>
                    <DialogTrigger asChild>
                      <Button
                        variant="outline"
                        className="text-destructive hover:bg-destructive/10 hover:text-destructive"
                      >
                        Delete Site
                      </Button>
                    </DialogTrigger>
                    <DialogContent>
                      <DialogHeader>
                        <DialogTitle>Are you sure?</DialogTitle>
                        <DialogDescription>
                          This action cannot be undone. This will permanently
                          delete all data associated with this site.
                        </DialogDescription>
                      </DialogHeader>
                      <DialogFooter>
                        <DialogClose asChild>
                          <Button variant="outline">Cancel</Button>
                        </DialogClose>
                        <DialogClose asChild>
                          <Button
                            variant="destructive"
                            onClick={() => deleteTenant.mutate(tenant.id)}
                          >
                            Delete
                          </Button>
                        </DialogClose>
                      </DialogFooter>
                    </DialogContent>
                  </Dialog>
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      </div>
    </div>
    </>
  );
};
export default SitesPage;
