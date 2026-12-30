import { Navigate, type RouteObject } from "react-router-dom";
import { ProtectedRoute } from "./components/layout/ProtectedRoute";
import { ToOverview } from "./components/layout/ToOverview";
import Home from "./pages/Home";
import NotFoundPage from "./pages/NotFoundPage";
import RouteErrorPage from "./pages/RouteErrorPage";

// Shared by the app's browser router and the router tests.
export const routes: RouteObject[] = [
  {
    errorElement: <RouteErrorPage />,
    HydrateFallback: () => (
      <div role="status" className="grid min-h-dvh place-items-center bg-background text-sm text-muted-foreground">
        Loading page
      </div>
    ),
    children: [
      {
        path: "/",
        element: <Home />,
      },
      {
        path: "/privacy",
        lazy: async () => ({ Component: (await import("./pages/PrivacyPage")).default }),
      },
      {
        path: "/terms",
        lazy: async () => ({ Component: (await import("./pages/TermsPage")).default }),
      },
      {
        path: "/shared/:token",
        lazy: async () => ({ Component: (await import("./pages/SharedDashboardPage")).default }),
      },
      {
        element: <ProtectedRoute />,
        children: [
          {
            path: "/dashboard",
            lazy: async () => ({ Component: (await import("./components/layout/DashboardIndexRedirect")).DashboardIndexRedirect }),
          },
          {
            lazy: async () => ({ Component: (await import("./components/layout/AppLayout")).AppLayout }),
            children: [
              {
                path: "/dashboard/:siteId",
                lazy: async () => ({ Component: (await import("./components/layout/StatsLayout")).StatsLayout }),
                children: [
                  { index: true, element: <ToOverview /> },
                  { path: "overview", lazy: async () => ({ Component: (await import("./pages/dashboard/OverviewPage")).default }) },
                  { path: "content", lazy: async () => ({ Component: (await import("./pages/dashboard/ContentPage")).default }) },
                  { path: "sources", lazy: async () => ({ Component: (await import("./pages/dashboard/SourcesPage")).default }) },
                  { path: "audience", lazy: async () => ({ Component: (await import("./pages/dashboard/AudiencePage")).default }) },
                  { path: "conversions", lazy: async () => ({ Component: (await import("./pages/dashboard/ConversionsPage")).default }) },
                  { path: "performance", lazy: async () => ({ Component: (await import("./pages/dashboard/PerformancePage")).default }) },
                  { path: "*", element: <ToOverview /> },
                ],
              },
              { path: "/sites", lazy: async () => ({ Component: (await import("./pages/SitesPage")).default }) },
              { path: "/settings", element: <Navigate to="/sites" replace /> },
            ],
          },
        ],
      },
      {
        path: "*",
        element: <NotFoundPage />,
      },
    ],
  },
];
