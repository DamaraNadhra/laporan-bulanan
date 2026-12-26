/** Runs once when the server starts. In its own file, because Next also builds this one for a runtime without Node. */
export async function register() {
  if (process.env.NEXT_RUNTIME === "nodejs") await (await import("./start")).start();
}
