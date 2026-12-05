import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod";
import { accessAllowed, allowedHosts, endpointAllowed, forward, readServerDevices, validHost } from "@/lib/plasma/proxy.server";

const schema = z.object({
  target: z.discriminatedUnion("kind", [
    z.object({ kind: z.literal("server"), id: z.string().max(64) }),
    z.object({ kind: z.literal("local"), host: z.string().max(255), token: z.string().max(256) }),
  ]),
  method: z.enum(["GET", "POST"]),
  path: z.string().max(64),
  body: z.unknown().optional(),
});

const fail = (status: number, error: string) =>
  Response.json({ ok: false, status: 0, ms: 0, data: null, error, diagnosis: error }, { status });

export const Route = createFileRoute("/api/proxy")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        if (!accessAllowed(request)) return fail(401, "This Plasma Controller instance requires an access key.");
        let text: string;
        try {
          text = await request.text();
        } catch {
          // The browser hung up mid-request (page reload, navigation, closed tab, hot reload
          // during development). Nobody is waiting for an answer, so don't log a 500.
          return new Response(null, { status: 499 });
        }
        if (text.length > 4096) return fail(413, "Request too large");
        let input: z.infer<typeof schema>;
        try {
          input = schema.parse(JSON.parse(text));
        } catch {
          return fail(400, "Invalid proxy request");
        }
        if (!endpointAllowed(input.method, input.path)) return fail(400, "Endpoint is not part of the Plasma Controller API");

        let host: string;
        let token: string;
        if (input.target.kind === "server") {
          const id = input.target.id;
          const d = readServerDevices().find((x) => x.id === id);
          if (!d) return fail(404, "Unknown controller");
          host = d.host;
          token = d.token;
        } else {
          host = input.target.host.trim().toLowerCase();
          token = input.target.token;
          if (!validHost(host)) return fail(400, "Invalid host");
          if (!allowedHosts().includes(host))
            return fail(403, `Host ${host} is not in PLASMA_ALLOWED_HOSTS on this server, so the proxy will not contact it.`);
        }
        const result = await forward(host, token, input.method, input.path, input.body);
        return Response.json(result, { headers: { "Cache-Control": "no-store" } });
      },
    },
  },
});
