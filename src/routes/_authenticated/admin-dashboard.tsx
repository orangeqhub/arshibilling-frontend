import { createFileRoute, Navigate } from "@tanstack/react-router";
import { useAuth } from "@/hooks/useAuth";

export const Route = createFileRoute("/_authenticated/admin-dashboard")({
  component: () => {
    const { role, loading } = useAuth();
    if (loading) return null;
    if (role !== "admin") return <Navigate to="/billing" replace />;
    return <Navigate to="/dashboard" replace />;
  },
});
