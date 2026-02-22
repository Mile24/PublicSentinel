import request from "supertest";
import app from "../src/app.js";

describe("Auth and report flows", () => {
  it("registers, logs in, and returns current user", async () => {
    const registerRes = await request(app)
      .post("/api/auth/register")
      .send({ name: "Citizen One", email: "citizen1@test.local", password: "Citizen@123" });

    expect(registerRes.statusCode).toBe(201);
    expect(registerRes.body.user.email).toBe("citizen1@test.local");

    const loginRes = await request(app)
      .post("/api/auth/login")
      .send({ email: "citizen1@test.local", password: "Citizen@123" });

    expect(loginRes.statusCode).toBe(200);
    expect(loginRes.body.token).toBeTruthy();

    const meRes = await request(app)
      .get("/api/auth/me")
      .set("Authorization", `Bearer ${loginRes.body.token}`);

    expect(meRes.statusCode).toBe(200);
    expect(meRes.body.name).toBe("Citizen One");
    expect(meRes.body.role).toBe("citizen");
  });

  it("creates report and auto-processes AI stub deterministically", async () => {
    await request(app)
      .post("/api/auth/register")
      .send({ name: "Citizen Two", email: "citizen2@test.local", password: "Citizen@123" });

    const loginRes = await request(app)
      .post("/api/auth/login")
      .send({ email: "citizen2@test.local", password: "Citizen@123" });

    const token = loginRes.body.token;

    const createRes = await request(app)
      .post("/api/reports")
      .set("Authorization", `Bearer ${token}`)
      .field("description", "Signal jump at intersection")
      .field("violationType", "other")
      .field("lat", "40.7128")
      .field("lng", "-74.0060")
      .attach("media", Buffer.from("fake-image-content"), "sample.jpg");

    expect(createRes.statusCode).toBe(201);
    expect(createRes.body.report).toBeTruthy();
    expect(createRes.body.report.status).toBe("pending");
    expect(createRes.body.report.aiProvider).toBe("stub");
    expect(createRes.body.report.aiConfidenceScore).toBeGreaterThan(0.69);
    expect(createRes.body.report.aiConfidenceScore).toBeLessThan(0.99);

    const listRes = await request(app)
      .get("/api/reports/my-reports")
      .set("Authorization", `Bearer ${token}`);

    expect(listRes.statusCode).toBe(200);
    expect(listRes.body.totalReports).toBe(1);
    expect(listRes.body.reports[0].description).toContain("Signal jump");
  });
});
