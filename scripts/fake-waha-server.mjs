import { startFakeWaha } from "./fake-waha.ts";

// The fake on its own, already linked, for a container next to the production image. Needs only Node.
const fake = await startFakeWaha({ port: 3000, host: "0.0.0.0", status: "WORKING" });
console.log(`Fake WAHA on ${fake.url}`);
