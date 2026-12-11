import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { FirebaseError } from "firebase/app";
import { signInWithEmailAndPassword, signOut } from "firebase/auth";
import { useState } from "react";
import { toast } from "sonner";
import { AuthCard } from "@/components/AuthCard";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { consumeProtectedPath } from "@/lib/auth";
import { getAccountType } from "@/lib/cloud-data";
import { auth } from "@/lib/firebase";
import { seo } from "@/lib/seo";

export const Route = createFileRoute("/industry-login")({
  head: () =>
    seo("Industry Login", "Log in to your CarbonTracker industry account."),
  component: IndustryLogin,
});

function IndustryLogin() {
  const navigate = useNavigate();
  const [loading, setLoading] = useState(false);

  return (
    <AuthCard
      title="Industry Login"
      subtitle="Sign in to your facility reporting desk"
    >
      <form
        className="space-y-4"
        onSubmit={async (event) => {
          event.preventDefault();
          setLoading(true);
          const formData = new FormData(event.currentTarget);
          try {
            const credential = await signInWithEmailAndPassword(
              auth,
              String(formData.get("email")),
              String(formData.get("password")),
            );
            let accountType: Awaited<ReturnType<typeof getAccountType>>;
            try {
              accountType = await getAccountType(credential.user.uid);
            } catch (error) {
              await signOut(auth);
              throw error;
            }
            if (accountType !== "industry") {
              await signOut(auth);
              toast.error(
                "This is an individual account. Please use the regular login.",
              );
              return;
            }
            toast.success("Login successful");
            await navigate({ to: consumeProtectedPath("/industry") });
          } catch (error) {
            const message =
              error instanceof FirebaseError
                ? error.code === "auth/invalid-credential"
                  ? "Email or password is incorrect."
                  : error.code === "auth/operation-not-allowed"
                    ? "Email/password sign-in is not enabled for this Firebase project."
                    : `Unable to log in: ${error.message}`
                : "Unable to log in. Please try again.";
            toast.error(message);
          } finally {
            setLoading(false);
          }
        }}
      >
        <div>
          <Label htmlFor="industry-login-email">Work Email</Label>
          <Input
            id="industry-login-email"
            name="email"
            type="email"
            required
            placeholder="Enter your work email"
          />
        </div>
        <div>
          <Label htmlFor="industry-login-password">Password</Label>
          <Input
            id="industry-login-password"
            name="password"
            type="password"
            required
            placeholder="Enter your password"
          />
        </div>
        <Button className="w-full" type="submit" disabled={loading}>
          {loading ? "Logging in…" : "Login"}
        </Button>
        <p className="text-center text-sm text-muted-foreground">
          Need an industry account?{" "}
          <Link to="/industry-register" className="text-primary">
            Register
          </Link>
        </p>
        <p className="text-center text-sm text-muted-foreground">
          Individual user?{" "}
          <Link to="/login" className="text-primary">
            Regular login
          </Link>
        </p>
      </form>
    </AuthCard>
  );
}
