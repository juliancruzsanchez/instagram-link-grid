/**
 * The OpenNext build output is generated, so it has no type declaration in the
 * repository. This keeps the Worker wrapper type-checkable before the first build.
 */
declare module "*.open-next/worker.js" {
  const handler: {
    fetch: (request: Request, env: unknown, ctx: unknown) => Response | Promise<Response>;
  };
  export default handler;
}