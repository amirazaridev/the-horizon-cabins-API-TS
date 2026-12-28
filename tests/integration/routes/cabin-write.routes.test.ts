import { describe, it, expect, beforeEach, afterAll, vi } from "vitest";
import request from "supertest";
import { useIntegrationDb, isIntegrationDbAvailable } from "../../helpers/integration.js";
import { resetDatabase } from "../../helpers/db.js";
import { createCabin, createCity, createUser } from "../../helpers/factories.js";
import { getTestApp, API_BASE } from "../../helpers/app.js";
import { cookieFor } from "../../helpers/auth.js";
import { prisma } from "../../../src/config/database.js";
import env from "../../../src/config/env.js";
import * as uploadUtils from "../../../src/utils/upload.utils.js";

vi.mock("../../../src/utils/upload.utils.js", async (importOriginal) => {
  const actual = await importOriginal<typeof import("../../../src/utils/upload.utils.js")>();
  return {
    ...actual,
    uploadCabinImages: vi.fn(async (files: Express.Multer.File[] = []) =>
      files.map((_file, index) => `https://example.test/uploaded-${index}.jpg`),
    ),
    removeUploadedImages: vi.fn(async () => undefined),
  };
});

const ctx = useIntegrationDb();
void ctx;
const app = getTestApp();

const CABINS_PATH = `${API_BASE}/cabins`;
const IMAGE_BASE = `${env.SUPABASE_URL}/storage/v1/object/public/${env.SUPABASE_BUCKET_CABINS}/cabins`;
const OLD_IMAGE_A = `${IMAGE_BASE}/old-a.jpg`;
const OLD_IMAGE_B = `${IMAGE_BASE}/old-b.jpg`;
const UPLOADED_IMAGE = "https://example.test/uploaded-0.jpg";

const validCabinFields = (cityId: number, name: string) => ({
  name,
  maxCapacity: "4",
  regularPrice: "1000000",
  description: "Test cabin",
  amenities: JSON.stringify(["wifi"]),
  bedrooms: "2",
  bathrooms: "1",
  areaSqm: "80",
  latitude: "35.7",
  longitude: "51.4",
  cityId: String(cityId),
});

describe.skipIf(!isIntegrationDbAvailable())("cabin create/update (integration)", () => {
  let cityId: number;
  let admin: Awaited<ReturnType<typeof createUser>>;

  beforeEach(async () => {
    await resetDatabase();
    vi.clearAllMocks();
    admin = await createUser({ role: "admin", withGuest: false });
    cityId = (await createCity()).id;
  });

  afterAll(async () => {
    await resetDatabase().catch(() => undefined);
  });

  async function seedCabinWithImages(images: string[] = [OLD_IMAGE_A, OLD_IMAGE_B]) {
    const cabin = await createCabin({ regularPrice: 1_000_000, cityId });
    await prisma.cabin.update({
      where: { id: cabin.id },
      data: { images, latitude: 35.7, longitude: 51.4, amenities: ["wifi"] },
    });
    return cabin.id;
  }

  describe("POST /cabins", () => {
    it("creates a cabin with an uploaded image and rebuilds its price calendar (201)", async () => {
      let req = request(app).post(CABINS_PATH).set("Cookie", cookieFor(admin));
      for (const [key, value] of Object.entries(validCabinFields(cityId, "Created Cabin"))) {
        req = req.field(key, value);
      }
      req = req.attach("newImages", Buffer.from("fake-image-bytes"), {
        filename: "cabin.jpg",
        contentType: "image/jpeg",
      });

      const res = await req;

      expect(res.status).toBe(201);
      expect(res.body.status).toBe("success");
      expect(res.body.data.cabin).toMatchObject({
        name: "Created Cabin",
        maxCapacity: 4,
        regularPrice: 1_000_000,
        amenities: ["wifi"],
        bedrooms: 2,
        bathrooms: 1,
        areaSqm: 80,
        latitude: 35.7,
        longitude: 51.4,
        cityId,
        images: [UPLOADED_IMAGE],
      });
      expect(res.body.data.cabin).not.toHaveProperty("keepExistingImages");

      expect(uploadUtils.uploadCabinImages).toHaveBeenCalledTimes(1);
      const uploadedFiles = vi.mocked(uploadUtils.uploadCabinImages).mock.calls[0][0];
      expect(uploadedFiles).toHaveLength(1);
      expect(uploadedFiles?.[0]).toMatchObject({
        originalname: "cabin.jpg",
        mimetype: "image/jpeg",
      });

      const row = await prisma.cabin.findUnique({ where: { id: res.body.data.cabin.id } });
      expect(row?.images).toEqual([UPLOADED_IMAGE]);
      expect(await prisma.cabinDailyPrice.count({ where: { cabinId: row!.id } })).toBeGreaterThan(
        0,
      );
    });

    it("ignores keepExistingImages in the create body", async () => {
      let req = request(app).post(CABINS_PATH).set("Cookie", cookieFor(admin));
      for (const [key, value] of Object.entries({
        ...validCabinFields(cityId, "Created With Extra Field"),
        keepExistingImages: JSON.stringify(["https://example.test/injected.jpg"]),
      })) {
        req = req.field(key, value);
      }
      req = req.attach("newImages", Buffer.from("fake-image-bytes"), {
        filename: "cabin.jpg",
        contentType: "image/jpeg",
      });

      const res = await req;

      expect(res.status).toBe(201);
      expect(res.body.data.cabin.images).toEqual([UPLOADED_IMAGE]);
    });

    it("rejects creation without an image (400)", async () => {
      let req = request(app).post(CABINS_PATH).set("Cookie", cookieFor(admin));
      for (const [key, value] of Object.entries(validCabinFields(cityId, "No Image Cabin"))) {
        req = req.field(key, value);
      }

      const res = await req;

      expect(res.status).toBe(400);
      expect(res.body).toMatchObject({
        status: "fail",
        code: "VALIDATION_ERROR",
        message: "At least one image is required",
      });
      expect(await prisma.cabin.count()).toBe(0);
    });
  });

  describe("PATCH /cabins/:id", () => {
    it("updates a name only without touching images, latitude, or longitude", async () => {
      const id = await seedCabinWithImages();

      const res = await request(app)
        .patch(`${CABINS_PATH}/${id}`)
        .set("Cookie", cookieFor(admin))
        .send({ name: "Updated Cabin" });

      expect(res.status).toBe(200);
      expect(res.body.data.cabin).toMatchObject({
        name: "Updated Cabin",
        images: [OLD_IMAGE_A, OLD_IMAGE_B],
        latitude: 35.7,
        longitude: 51.4,
      });

      const row = await prisma.cabin.findUnique({ where: { id } });
      expect(row).toMatchObject({
        name: "Updated Cabin",
        images: [OLD_IMAGE_A, OLD_IMAGE_B],
        latitude: 35.7,
        longitude: 51.4,
      });
    });

    it("filters keepExistingImages to currently stored images and removes the rest", async () => {
      const id = await seedCabinWithImages();

      const res = await request(app)
        .patch(`${CABINS_PATH}/${id}`)
        .set("Cookie", cookieFor(admin))
        .send({
          keepExistingImages: [OLD_IMAGE_A, "https://example.test/not-stored.jpg"],
        });

      expect(res.status).toBe(200);
      expect(res.body.data.cabin.images).toEqual([OLD_IMAGE_A]);

      const row = await prisma.cabin.findUnique({ where: { id } });
      expect(row?.images).toEqual([OLD_IMAGE_A]);
      expect(uploadUtils.removeUploadedImages).toHaveBeenCalledWith(["cabins/old-b.jpg"]);
    });

    it("keeps existing images when keepExistingImages is omitted and appends newly uploaded ones", async () => {
      const id = await seedCabinWithImages();

      let req = request(app).patch(`${CABINS_PATH}/${id}`).set("Cookie", cookieFor(admin));
      req = req.attach("newImages", Buffer.from("fake-image-bytes"), {
        filename: "new.jpg",
        contentType: "image/jpeg",
      });

      const res = await req;

      expect(res.status).toBe(200);
      expect(res.body.data.cabin.images).toEqual([
        OLD_IMAGE_A,
        OLD_IMAGE_B,
        UPLOADED_IMAGE,
      ]);

      expect(uploadUtils.uploadCabinImages).toHaveBeenCalledTimes(1);
      const uploadedFiles = vi.mocked(uploadUtils.uploadCabinImages).mock.calls[0][0];
      expect(uploadedFiles).toHaveLength(1);
      expect(uploadedFiles?.[0]).toMatchObject({
        originalname: "new.jpg",
        mimetype: "image/jpeg",
      });
    });

    it("replaces all images when keepExistingImages is empty and a new image is uploaded", async () => {
      const id = await seedCabinWithImages();

      let req = request(app).patch(`${CABINS_PATH}/${id}`).set("Cookie", cookieFor(admin));
      req = req.field("keepExistingImages", "[]");
      req = req.attach("newImages", Buffer.from("fake-image-bytes"), {
        filename: "new.jpg",
        contentType: "image/jpeg",
      });

      const res = await req;

      expect(res.status).toBe(200);
      expect(res.body.data.cabin.images).toEqual([UPLOADED_IMAGE]);
      expect(uploadUtils.removeUploadedImages).toHaveBeenCalledWith([
        "cabins/old-a.jpg",
        "cabins/old-b.jpg",
      ]);
    });

    it("rejects removing all images without uploading a new one (400)", async () => {
      const id = await seedCabinWithImages();

      const res = await request(app)
        .patch(`${CABINS_PATH}/${id}`)
        .set("Cookie", cookieFor(admin))
        .send({ keepExistingImages: [] });

      expect(res.status).toBe(400);
      expect(res.body).toMatchObject({
        status: "fail",
        code: "VALIDATION_ERROR",
        message: "At least one image is required",
      });

      const row = await prisma.cabin.findUnique({ where: { id } });
      expect(row?.images).toEqual([OLD_IMAGE_A, OLD_IMAGE_B]);
    });

    it("rejects an invalid keepExistingImages URL (400)", async () => {
      const id = await seedCabinWithImages();

      const res = await request(app)
        .patch(`${CABINS_PATH}/${id}`)
        .set("Cookie", cookieFor(admin))
        .send({ keepExistingImages: ["not-a-url"] });

      expect(res.status).toBe(400);
      expect(res.body).toMatchObject({ status: "fail", code: "VALIDATION_ERROR" });
    });
  });
});
