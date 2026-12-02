import { createFileRoute } from "@tanstack/react-router";
import { RentPage } from "@/components/public-site";

export const Route = createFileRoute("/rent")({
  head: () => ({
    meta: [
      { title: "Rent the studio | Blue Jaguars Sports Karate" },
      {
        name: "description",
        content:
          "Rent the Blue Jaguars studio by the hour for a regular weekly yoga, stretching, core, mat Pilates, bodyweight fitness or martial arts class. Send a request and we'll reply with open times.",
      },
    ],
  }),
  component: RentPage,
});
