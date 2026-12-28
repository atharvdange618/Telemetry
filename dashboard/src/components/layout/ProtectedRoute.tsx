import React, { useEffect } from "react";
import { Loader2 } from "lucide-react";
import { Navigate, Outlet } from "react-router-dom";
import { useMe } from "@/hooks/useMe";
import { useAuthStore } from "@/lib/state/auth";

export const ProtectedRoute: React.FC = () => {
  const { user, setUser } = useAuthStore();
  const { data, isLoading } = useMe();

  useEffect(() => {
    if (data?.user) {
      setUser(data.user);
    }
  }, [data, setUser]);

  if (isLoading) {
    return (
      <div role="status" className="flex min-h-dvh flex-col items-center justify-center gap-4 bg-background">
        <div className="flex items-center gap-2.5">
          <span className="flex items-center justify-center rounded-lg bg-primary/10 p-1.5">
            <img src="/logo.svg" alt="" width={20} height={20} className="h-5 w-5" />
          </span>
          <span className="text-base font-semibold tracking-tight">Telemetry</span>
        </div>
        <p className="flex items-center gap-2 text-sm text-muted-foreground">
          <Loader2 aria-hidden="true" className="h-4 w-4 animate-spin motion-reduce:animate-none" />
          Loading your dashboard
        </p>
      </div>
    );
  }

  if (!user && !data?.user) {
    return <Navigate to="/" replace />;
  }

  return <Outlet />;
};
