import { useQuery } from "@tanstack/react-query";
import { createFileRoute, Navigate } from "@tanstack/react-router";
import { Boot } from "@/components/boot";
import { JoinStage } from "@/components/join-stage";
import { PublicHome } from "@/components/public-site";
import { getMembership } from "@/lib/dojo-api";
import { useCurrentUserState } from "@/lib/auth/use-current-user";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "Blue Jaguars Sports Karate | Michigan sport karate team" },
      {
        name: "description",
        content:
          "Blue Jaguars Sports Karate: a Michigan sport karate team training forms, weapons and sparring. Try a class, see upcoming tournaments, or rent our studio for your yoga, Pilates or fitness class.",
      },
    ],
  }),
  component: Home,
});

function Home() {
  const { user, isPending } = useCurrentUserState();
  if (isPending) return <Boot />;
  // Visitors see the public site; signed-in families go to the team room.
  if (!user) return <PublicHome />;
  return <MemberDoor />;
}

function MemberDoor() {
  const membership = useQuery({
    queryKey: ["membership"],
    queryFn: () => getMembership(),
  });

  if (membership.isLoading) return <Boot label="Checking the team list" />;
  if (membership.data?.joined) return <Navigate to="/app" search={{ section: "home" }} />;
  return <JoinStage />;
}
