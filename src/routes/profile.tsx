import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { AppShell, Panel } from "@/components/AppShell";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { auth } from "@/lib/firebase";
import { useRecords, setUser, type User, useUser } from "@/lib/carbon";
import {
  publishLeaderboardEntry,
  removeLeaderboardEntry,
  saveCloudAccount,
  watchAccount,
} from "@/lib/cloud-data";
import { createLeaderboardEntry } from "@/lib/leaderboard";
import { seo } from "@/lib/seo";

export const Route = createFileRoute("/profile")({
  head: () => seo("Profile", "Update your information and account settings."),
  component: Profile,
});

function Profile() {
  const profile = useUser();
  const records = useRecords();
  const [edited, setEdited] = useState<User | null>(null);
  const [leaderboardPublic, setLeaderboardPublic] = useState(false);
  const [leaderboardAnonymous, setLeaderboardAnonymous] = useState(false);
  const [leaderboardPublicId, setLeaderboardPublicId] = useState<string | null>(
    null,
  );
  const [savingPrivacy, setSavingPrivacy] = useState(false);
  const u = edited ?? profile;

  useEffect(() => {
    const user = auth.currentUser;
    if (!user) return;
    return watchAccount(
      user.uid,
      (account) => {
        setLeaderboardPublic(account.leaderboardPublic ?? false);
        setLeaderboardAnonymous(account.leaderboardAnonymous ?? false);
        setLeaderboardPublicId(account.leaderboardPublicId ?? null);
      },
      (error) =>
        toast.error(`Unable to load leaderboard preferences: ${error.message}`),
    );
  }, []);

  const updateLeaderboardPrivacy = async (
    isPublic: boolean,
    anonymous = leaderboardAnonymous,
  ) => {
    const user = auth.currentUser;
    if (!user) {
      toast.error("Sign in again before changing leaderboard privacy.");
      return;
    }
    setSavingPrivacy(true);
    try {
      const publicId = isPublic
        ? (leaderboardPublicId ?? crypto.randomUUID())
        : null;
      if (
        (!isPublic && leaderboardPublicId) ||
        (leaderboardPublic && anonymous !== leaderboardAnonymous)
      ) {
        if (leaderboardPublicId) {
          await removeLeaderboardEntry(user.uid, leaderboardPublicId);
        }
      }
      await saveCloudAccount(user.uid, {
        leaderboardPublic: isPublic,
        leaderboardAnonymous: anonymous,
        leaderboardPublicId: publicId,
      });
      if (isPublic) {
        await publishLeaderboardEntry(
          user.uid,
          createLeaderboardEntry(
            publicId ?? crypto.randomUUID(),
            anonymous
              ? "Anonymous eco warrior"
              : profile.name || "CarbonTracker user",
            anonymous,
            records,
          ),
        );
      }
      setLeaderboardPublic(isPublic);
      setLeaderboardAnonymous(anonymous);
      setLeaderboardPublicId(publicId);
      toast.success(
        isPublic
          ? "Your rank is now visible on the leaderboard."
          : "Your rank is hidden.",
      );
    } catch (error) {
      toast.error(
        error instanceof Error
          ? `Unable to update leaderboard privacy: ${error.message}`
          : "Unable to update leaderboard privacy.",
      );
    } finally {
      setSavingPrivacy(false);
    }
  };

  return (
    <AppShell
      title="User Profile"
      subtitle="Update your information and account settings."
      artwork="profile"
    >
      <Panel className="w-full">
        <div className="mb-6 flex items-center gap-4">
          <div className="flex h-16 w-16 items-center justify-center rounded-full bg-primary font-display text-2xl font-bold text-primary-foreground">
            {u.name.charAt(0)}
          </div>
          <div>
            <p className="font-semibold">{u.name}</p>
            <p className="text-sm text-muted-foreground">{u.email}</p>
          </div>
        </div>
        <form
          className="space-y-4"
          onSubmit={async (e) => {
            e.preventDefault();
            try {
              await setUser(u);
              setEdited(null);
              toast.success("Profile saved");
            } catch (error) {
              toast.error(
                error instanceof Error
                  ? `Unable to save profile: ${error.message}`
                  : "Unable to save profile.",
              );
            }
          }}
        >
          <div>
            <Label>Full Name</Label>
            <Input
              value={u.name}
              onChange={(e) => setEdited({ ...u, name: e.target.value })}
            />
          </div>
          <div>
            <Label>Email Address</Label>
            <Input
              type="email"
              value={u.email}
              onChange={(e) => setEdited({ ...u, email: e.target.value })}
            />
          </div>
          <p className="text-sm text-muted-foreground">Joined: {u.joined}</p>
          <Button type="submit">Save Profile</Button>
        </form>
        <div className="mt-8 border-t pt-6">
          <h2 className="font-display text-lg font-bold">
            Leaderboard privacy
          </h2>
          <p className="mb-4 text-sm text-muted-foreground">
            Your footprint records stay private. If enabled, only your selected
            display name and summarized score are visible to signed-in users.
          </p>
          <div className="flex items-center gap-3">
            <Switch
              id="leaderboard-public"
              checked={leaderboardPublic}
              disabled={savingPrivacy}
              onCheckedChange={(checked) =>
                void updateLeaderboardPrivacy(checked)
              }
            />
            <Label htmlFor="leaderboard-public">Show me on leaderboard</Label>
          </div>
          {leaderboardPublic && (
            <div className="mt-4 max-w-xs">
              <Label htmlFor="leaderboard-name">Display as</Label>
              <select
                id="leaderboard-name"
                className="mt-1 h-10 w-full rounded-md border bg-background px-3 text-sm"
                value={leaderboardAnonymous ? "anonymous" : "name"}
                disabled={savingPrivacy}
                onChange={(event) =>
                  void updateLeaderboardPrivacy(
                    true,
                    event.target.value === "anonymous",
                  )
                }
              >
                <option value="name">{profile.name || "Your name"}</option>
                <option value="anonymous">Anonymous eco warrior</option>
              </select>
            </div>
          )}
        </div>
      </Panel>
    </AppShell>
  );
}
