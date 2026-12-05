import { createFileRoute } from "@tanstack/react-router";
import { accessAllowed, allowedHosts, readServerDevices } from "@/lib/plasma/proxy.server";

export const Route = createFileRoute("/api/devices")({
  server: {
    handlers: {
      GET: async ({ request }) => {
        const keyRequired = Boolean(process.env["PLASMA_ACCESS_KEY"]);
        if (!accessAllowed(request)) return Response.json({ devices: [], keyRequired, authorised: false, localProfiles: false });
        return Response.json(
          {
            devices: readServerDevices().map(({ id, name, host, leds }) => ({ id, name, host, leds })),
            keyRequired,
            authorised: true,
            localProfiles: allowedHosts().length > 0,
          },
          { headers: { "Cache-Control": "no-store" } },
        );
      },
    },
  },
});
