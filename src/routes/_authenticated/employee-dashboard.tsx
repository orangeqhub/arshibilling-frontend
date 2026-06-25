import { createFileRoute, Navigate } from "@tanstack/react-router";

export const Route = createFileRoute("/_authenticated/employee-dashboard")({
  component: () => <Navigate to="/billing" replace />,
});
