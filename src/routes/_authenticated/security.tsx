import { createFileRoute } from "@tanstack/react-router";
import { KeyRound, ListChecks, Smartphone } from "lucide-react";
import { ModuleWorkbench } from "@/components/module-workbench";

export const Route = createFileRoute("/_authenticated/security")({
  head: () => ({ meta: [{ title: "Security · SmartERP" }] }),
  component: () => (
    <ModuleWorkbench
      config={{
        title: "Authentication & User Management",
        subtitle: "Registration, verification, login, roles, and account security",
        icon: KeyRound,
        actions: [
          { label: "Password Reset", icon: KeyRound },
          { label: "OTP Login", icon: Smartphone },
          { label: "Login History", icon: ListChecks },
        ],
        sections: [
          {
            title: "User Registration",
            description: "Account creation with email and mobile verification support.",
            items: ["Create Account", "Email Verification", "Mobile Verification"],
          },
          {
            title: "Login",
            description: "Multiple authentication modes for daily users.",
            items: ["Username/Email Login", "Password Login", "OTP Login", "Remember Me"],
          },
          {
            title: "Security",
            description: "Account and session security controls.",
            items: ["Password Reset", "Change Password", "Session Management", "Login History", "Two-factor Authentication"],
          },
        ],
      }}
    />
  ),
});
