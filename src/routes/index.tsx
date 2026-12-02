import { useQuery } from "@tanstack/react-query";
import { createFileRoute, Navigate } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { Boot } from "@/components/boot";
import { IntroFilm } from "@/components/intro-film";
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
  const [seen, setSeen] = useState<boolean | null>(null);

  useEffect(() => {
    setSeen(sessionStorage.getItem("bj-intro") === "1");
  }, []);

  if (isPending || seen === null) return <Boot />;
  // Visitors land straight on the public site; no intro film for them.
  if (!user) return <PublicHome />;
  // The splash plays once per browser session for signed-in families.
  if (!seen) {
    return (
      <IntroFilm
        onDone={() => {
          sessionStorage.setItem("bj-intro", "1");
          setSeen(true);
        }}
      />
    );
  }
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
