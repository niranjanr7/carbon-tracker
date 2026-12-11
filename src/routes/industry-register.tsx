import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { FirebaseError } from "firebase/app";
import { createUserWithEmailAndPassword, updateProfile } from "firebase/auth";
import { useState } from "react";
import { toast } from "sonner";
import { AuthCard } from "@/components/AuthCard";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { consumeProtectedPath } from "@/lib/auth";
import { setUser } from "@/lib/carbon";
import { auth } from "@/lib/firebase";
import { seo } from "@/lib/seo";

export const Route = createFileRoute("/industry-register")({
  head: () =>
    seo(
      "Industry Registration",
      "Create an industry CarbonTracker account for facility reporting.",
    ),
  component: IndustryRegister,
});

function IndustryRegister() {
  const navigate = useNavigate();
  const [loading, setLoading] = useState(false);

  return (
    <AuthCard
      title="Industry Registration"
      subtitle="Create an account for your organization"
    >
      <form
        className="space-y-3"
        onSubmit={async (event) => {
          event.preventDefault();
          setLoading(true);
          const formData = new FormData(event.currentTarget);
          const name = String(formData.get("name")).trim();
          const email = String(formData.get("email")).trim().toLowerCase();
          const organization = String(formData.get("organization")).trim();
          const sector = String(formData.get("sector"));
          const password = String(formData.get("password"));
          if (password !== String(formData.get("confirmPassword"))) {
            toast.error("Passwords don't match");
            setLoading(false);
            return;
          }
          try {
            const credential = await createUserWithEmailAndPassword(
              auth,
              email,
              password,
            );
            await updateProfile(credential.user, { displayName: name });
            await setUser({
              name,
              email,
              joined: new Date().toISOString().slice(0, 10),
              accountType: "industry",
              organization,
              sector,
            });
            toast.success("Industry account created");
            await navigate({ to: consumeProtectedPath("/industry") });
          } catch (error) {
            const message =
              error instanceof FirebaseError
                ? error.code === "auth/email-already-in-use"
                  ? "An account already exists for this email. Please log in."
                  : error.code === "auth/operation-not-allowed"
                    ? "Email/password registration is not enabled for this Firebase project."
                    : `Unable to create account: ${error.message}`
                : "Unable to create account. Please try again.";
            toast.error(message);
          } finally {
            setLoading(false);
          }
        }}
      >
        <div>
          <Label htmlFor="industry-register-name">Contact Name</Label>
          <Input
            id="industry-register-name"
            name="name"
            required
            autoComplete="name"
          />
        </div>
        <div>
          <Label htmlFor="industry-register-email">Work Email</Label>
          <Input
            id="industry-register-email"
            name="email"
            type="email"
            required
            autoComplete="email"
          />
        </div>
        <div>
          <Label htmlFor="industry-register-organization">
            Organization / Facility
          </Label>
          <Input
            id="industry-register-organization"
            name="organization"
            required
            autoComplete="organization"
          />
        </div>
        <div>
          <Label htmlFor="industry-register-sector">Industry Sector</Label>
          <select
            id="industry-register-sector"
            name="sector"
            required
            defaultValue="Other"
            className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
          >
            {[
              "Textiles",
              "Steel & Metals",
              "Cement",
              "Chemicals",
              "Food & Beverage",
              "Paper & Pulp",
              "Automotive",
              "Electronics",
              "Energy & Power",
              "Mining",
              "Logistics",
              "Other",
            ].map((sector) => (
              <option key={sector} value={sector}>
                {sector}
              </option>
            ))}
          </select>
        </div>
        <div>
          <Label htmlFor="industry-register-password">Password</Label>
          <Input
            id="industry-register-password"
            name="password"
            type="password"
            required
            minLength={6}
            autoComplete="new-password"
          />
        </div>
        <div>
          <Label htmlFor="industry-register-confirm-password">
            Confirm Password
          </Label>
          <Input
            id="industry-register-confirm-password"
            name="confirmPassword"
            type="password"
            required
            autoComplete="new-password"
          />
        </div>
        <Button className="w-full" type="submit" disabled={loading}>
          {loading ? "Creating account…" : "Register"}
        </Button>
        <p className="text-center text-sm text-muted-foreground">
          Already registered?{" "}
          <Link to="/industry-login" className="text-primary">
            Industry login
          </Link>
        </p>
      </form>
    </AuthCard>
  );
}
