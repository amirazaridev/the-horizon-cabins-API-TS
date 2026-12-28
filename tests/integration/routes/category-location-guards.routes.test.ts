import { describe, it, expect, beforeEach, afterAll } from "vitest";
import request from "supertest";
import { useIntegrationDb, isIntegrationDbAvailable } from "../../helpers/integration.js";
import { resetDatabase } from "../../helpers/db.js";
import { createRegion, createUser } from "../../helpers/factories.js";
import { getTestApp, API_BASE } from "../../helpers/app.js";
import { cookieFor } from "../../helpers/auth.js";

const ctx = useIntegrationDb();
void ctx;
const app = getTestApp();

const CATEGORIES_PATH = `${API_BASE}/categories`;
const CITIES_PATH = `${API_BASE}/locations/cities`;

describe.skipIf(!isIntegrationDbAvailable())("category & location role guards (integration)", () => {
  let admin: Awaited<ReturnType<typeof createUser>>;
  let owner: Awaited<ReturnType<typeof createUser>>;
  let guest: Awaited<ReturnType<typeof createUser>>;
  let regionId: number;
  let seq = 0;

  beforeEach(async () => {
    await resetDatabase();
    admin = await createUser({ role: "admin", withGuest: false });
    owner = await createUser({ role: "owner", withGuest: false });
    guest = await createUser({ role: "guest", withGuest: true });
    regionId = (await createRegion()).id;
    seq += 1;
  });

  afterAll(async () => {
    await resetDatabase().catch(() => undefined);
  });

  const categoryBody = () => ({
    title: `Category ${seq}`,
    slug: `category-${seq}`,
    icon: "Home",
    displayOrder: 0,
  });

  const cityBody = () => ({
    name: `City ${seq}`,
    regionId,
  });

  describe("POST /categories", () => {
    it("rejects anonymous requests with 401", async () => {
      const res = await request(app).post(CATEGORIES_PATH).send(categoryBody());
      expect(res.status).toBe(401);
    });

    it("rejects a guest with 403", async () => {
      const res = await request(app)
        .post(CATEGORIES_PATH)
        .set("Cookie", cookieFor(guest))
        .send(categoryBody());
      expect(res.status).toBe(403);
    });

    it("allows an admin (201)", async () => {
      const res = await request(app)
        .post(CATEGORIES_PATH)
        .set("Cookie", cookieFor(admin))
        .send(categoryBody());
      expect(res.status).toBe(201);
    });

    it("allows an owner (201)", async () => {
      const res = await request(app)
        .post(CATEGORIES_PATH)
        .set("Cookie", cookieFor(owner))
        .send(categoryBody());
      expect(res.status).toBe(201);
    });
  });

  describe("PATCH /categories/:id", () => {
    it("lets an owner update a category (200)", async () => {
      const created = await request(app)
        .post(CATEGORIES_PATH)
        .set("Cookie", cookieFor(admin))
        .send(categoryBody());
      const id = created.body.data.category.id as number;

      const res = await request(app)
        .patch(`${CATEGORIES_PATH}/${id}`)
        .set("Cookie", cookieFor(owner))
        .send({ title: "Updated Category" });
      expect(res.status).toBe(200);
    });
  });

  describe("POST /locations/cities", () => {
    it("rejects anonymous requests with 401", async () => {
      const res = await request(app).post(CITIES_PATH).send(cityBody());
      expect(res.status).toBe(401);
    });

    it("rejects a guest with 403", async () => {
      const res = await request(app)
        .post(CITIES_PATH)
        .set("Cookie", cookieFor(guest))
        .send(cityBody());
      expect(res.status).toBe(403);
    });

    it("allows an admin (201)", async () => {
      const res = await request(app)
        .post(CITIES_PATH)
        .set("Cookie", cookieFor(admin))
        .send(cityBody());
      expect(res.status).toBe(201);
    });

    it("allows an owner (201)", async () => {
      const res = await request(app)
        .post(CITIES_PATH)
        .set("Cookie", cookieFor(owner))
        .send(cityBody());
      expect(res.status).toBe(201);
    });
  });

  describe("PATCH /locations/cities/:id", () => {
    it("lets an owner update a city (200)", async () => {
      const created = await request(app)
        .post(CITIES_PATH)
        .set("Cookie", cookieFor(admin))
        .send(cityBody());
      const id = created.body.data.city.id as number;

      const res = await request(app)
        .patch(`${CITIES_PATH}/${id}`)
        .set("Cookie", cookieFor(owner))
        .send({ name: "Updated City" });
      expect(res.status).toBe(200);
    });
  });
});
