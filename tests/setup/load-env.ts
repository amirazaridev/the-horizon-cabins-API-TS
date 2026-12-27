import { config } from "dotenv";
import { resolve } from "node:path";

config({ path: resolve(process.cwd(), ".env.test"), quiet: true });

process.env.NODE_ENV = "test";
