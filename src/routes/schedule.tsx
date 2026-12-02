import { createFileRoute } from "@tanstack/react-router";
import { SchedulePage } from "@/components/public-site";

export const Route = createFileRoute("/schedule")({
  head: () => ({
    meta: [
      { title: "Schedule | Blue Jaguars Sports Karate" },
      {
        name: "description",
        content: "Blue Jaguars Sports Karate class calendar, upcoming tournaments and team events. Book a visit to see a class.",
      },
    ],
  }),
  component: SchedulePage,
});
