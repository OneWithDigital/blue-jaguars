import { createFileRoute } from "@tanstack/react-router";
import { getSql } from "@/lib/db";

/**
 * A team photo the owner or an admin chose for the public website. Anyone can
 * load it, but only while it is marked for a public section; every other photo
 * answers 404. ?size=thumb serves the small version for the photo wall.
 */
export const Route = createFileRoute("/api/public-photo/$id")({
  server: {
    handlers: {
      GET: async ({ request, params }) => {
        const id = Number(params.id);
        if (!Number.isInteger(id) || id <= 0) return new Response("Not found", { status: 404 });
        const thumb = new URL(request.url).searchParams.get("size") === "thumb";
        const sql = await getSql();
        const rows = await sql<{ poster: string; data: string | null }>`
          select i.poster, b.data
          from gallery_items i
          join gallery_blobs b on b.item_id = i.id
          where i.id = ${id} and i.kind = 'photo' and i.is_sample = false and i.public_section <> ''
        `;
        const row = rows[0];
        const source = thumb && row?.poster?.startsWith("data:") ? row.poster : row?.data;
        const match = source?.match(/^data:(image\/(?:jpeg|png|webp));base64,(.+)$/s);
        if (!match) return new Response("Not found", { status: 404 });
        return new Response(Buffer.from(match[2].replace(/\s/g, ""), "base64"), {
          headers: {
            "content-type": match[1],
            // Short cache so a photo taken off the site disappears within the hour.
            "cache-control": "public, max-age=3600",
            "x-content-type-options": "nosniff",
          },
        });
      },
    },
  },
});
