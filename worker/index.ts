import handler from "../.open-next/worker.js";
import { runSync } from "../src/lib/sync";
import type { Env } from "../src/lib/env";

/**
 * OpenNext generates a worker that only exports "fetch". Wrapping it lets us
 * add the Cron Trigger that runs the daily Instagram sync.
 */
export default {
  fetch: handler.fetch,

  async scheduled(
    _event: ScheduledController,
    env: Env,
    ctx: ExecutionContext,
  ): Promise<void> {
    ctx.waitUntil(
      (async () => {
        try {
          const result = await runSync(env);
          console.log(
            "[cron] sync complete",
            JSON.stringify({
              fetched: result.fetched,
              created: result.created,
              updated: result.updated,
              skipped: result.skipped,
            }),
          );
        } catch (error) {
          console.error("[cron] sync failed", error);
        }
      })(),
    );
  },
} satisfies ExportedHandler<Env>;
