import bcrypt from "bcryptjs";
import request from "supertest";
import app from "../src/app.js";
import Department from "../src/models/Department.js";
import Fine from "../src/models/Fine.js";
import User from "../src/models/User.js";

const createUser = async ({ name, email, role, password, authorityProfile = undefined }) => {
  const hashed = await bcrypt.hash(password, 10);
  return User.create({
    name,
    email,
    password: hashed,
    role,
    isActive: true,
    authorityProfile
  });
};

describe("Authority review, rewards, fines, and AI routes", () => {
  it("assigns fines to liable user and not reporter", async () => {
    const department = await Department.create({
      name: "Traffic Department",
      code: "TRAF",
      slaHours: 48
    });

    await createUser({
      name: "Authority One",
      email: "authority@test.local",
      role: "authority",
      password: "Authority@123",
      authorityProfile: {
        departmentId: department._id,
        specializations: ["investigation", "manual_collection"],
        capacityLimit: 10,
        isAssignable: true
      }
    });

    await createUser({
      name: "Offender User",
      email: "offender@test.local",
      role: "citizen",
      password: "Offender@123"
    });

    await request(app)
      .post("/api/auth/register")
      .send({ name: "Citizen Three", email: "citizen3@test.local", password: "Citizen@123" });

    const citizenLogin = await request(app)
      .post("/api/auth/login")
      .send({ email: "citizen3@test.local", password: "Citizen@123" });

    const authorityLogin = await request(app)
      .post("/api/auth/login")
      .send({ email: "authority@test.local", password: "Authority@123" });

    const offenderLogin = await request(app)
      .post("/api/auth/login")
      .send({ email: "offender@test.local", password: "Offender@123" });

    const createReport = await request(app)
      .post("/api/reports")
      .set("Authorization", `Bearer ${citizenLogin.body.token}`)
      .field("description", "Illegal parking near market")
      .field("violationType", "parking_violation")
      .field("lat", "40.7000")
      .field("lng", "-74.0000")
      .attach("media", Buffer.from("fake-image-content"), "parking.jpg");

    expect(createReport.statusCode).toBe(201);

    const reportId = createReport.body.report._id;
    const reviewRes = await request(app)
      .put(`/api/authority/reports/${reportId}/status`)
      .set("Authorization", `Bearer ${authorityLogin.body.token}`)
      .send({
        status: "accepted",
        comment: "Validated evidence",
        liableUserId: offenderLogin.body.user.id,
        collectionMode: "online"
      });

    expect(reviewRes.statusCode).toBe(200);
    expect(reviewRes.body.report.status).toBe("accepted");

    const reporterFines = await request(app)
      .get("/api/fines/my-fines")
      .set("Authorization", `Bearer ${citizenLogin.body.token}`);

    expect(reporterFines.statusCode).toBe(200);
    expect(reporterFines.body.fines.length).toBe(0);

    const offenderFines = await request(app)
      .get("/api/fines/my-fines")
      .set("Authorization", `Bearer ${offenderLogin.body.token}`);

    expect(offenderFines.statusCode).toBe(200);
    expect(offenderFines.body.fines.length).toBe(1);
    expect(offenderFines.body.fines[0].status).toBe("pending");

    const fineId = offenderFines.body.fines[0]._id;
    const payRes = await request(app)
      .post(`/api/fines/${fineId}/pay`)
      .set("Authorization", `Bearer ${offenderLogin.body.token}`);

    expect(payRes.statusCode).toBe(200);
    expect(payRes.body.fine.status).toBe("paid");
  });

  it("creates manual collection task and validates proof", async () => {
    const department = await Department.create({
      name: "Collection Department",
      code: "COLL",
      slaHours: 72
    });

    await createUser({
      name: "Authority Collector",
      email: "collector@test.local",
      role: "authority",
      password: "Authority@123",
      authorityProfile: {
        departmentId: department._id,
        specializations: ["manual_collection", "investigation"],
        capacityLimit: 10,
        isAssignable: true
      }
    });

    await request(app)
      .post("/api/auth/register")
      .send({ name: "Citizen Four", email: "citizen4@test.local", password: "Citizen@123" });

    const citizenLogin = await request(app)
      .post("/api/auth/login")
      .send({ email: "citizen4@test.local", password: "Citizen@123" });

    const authorityLogin = await request(app)
      .post("/api/auth/login")
      .send({ email: "collector@test.local", password: "Authority@123" });

    const createReport = await request(app)
      .post("/api/reports")
      .set("Authorization", `Bearer ${citizenLogin.body.token}`)
      .field("description", "No parking at hydrant")
      .field("violationType", "parking_violation")
      .field("lat", "40.7100")
      .field("lng", "-74.0200")
      .attach("media", Buffer.from("fake-image-content"), "parking2.jpg");

    const reportId = createReport.body.report._id;

    const acceptRes = await request(app)
      .put(`/api/authority/reports/${reportId}/status`)
      .set("Authorization", `Bearer ${authorityLogin.body.token}`)
      .send({
        status: "accepted",
        comment: "Valid offence with unidentified offender",
        collectionMode: "manual",
        offenderReference: {
          identifierType: "vehicle_plate",
          identifierHash: "hash-12345",
          identifierMasked: "AB12****"
        }
      });

    expect(acceptRes.statusCode).toBe(200);

    const fine = await Fine.findOne({ reportId });
    expect(fine).toBeTruthy();
    expect(fine.collectionMode).toBe("manual");

    const manualStartRes = await request(app)
      .post(`/api/fines/${fine._id}/manual-collect`)
      .set("Authorization", `Bearer ${authorityLogin.body.token}`)
      .send({ departmentId: department._id.toString(), reason: "Doorstep collection required" });

    expect(manualStartRes.statusCode).toBe(200);
    expect(manualStartRes.body.task.taskType).toBe("manual_collection");

    const proofRes = await request(app)
      .post(`/api/fines/${fine._id}/validate-payment-proof`)
      .set("Authorization", `Bearer ${authorityLogin.body.token}`)
      .send({
        url: "https://example.com/collection-receipt.png",
        label: "Receipt",
        note: "Collected in person",
        markPaid: true
      });

    expect(proofRes.statusCode).toBe(200);
    expect(proofRes.body.fine.status).toBe("paid");
    expect(proofRes.body.fine.paymentGateway).toBe("manual-collection");
  });

  it("exposes AI stub endpoints", async () => {
    const department = await Department.create({
      name: "AI Department",
      code: "AIDEPT",
      slaHours: 48
    });

    await createUser({
      name: "Authority Two",
      email: "authority2@test.local",
      role: "authority",
      password: "Authority@123",
      authorityProfile: {
        departmentId: department._id,
        specializations: ["investigation"],
        capacityLimit: 10,
        isAssignable: true
      }
    });

    const loginRes = await request(app)
      .post("/api/auth/login")
      .send({ email: "authority2@test.local", password: "Authority@123" });

    const token = loginRes.body.token;

    const providersRes = await request(app)
      .get("/api/ai/providers")
      .set("Authorization", `Bearer ${token}`);

    expect(providersRes.statusCode).toBe(200);
    expect(providersRes.body.providers[0].id).toBe("stub");

    const classifyRes = await request(app)
      .post("/api/ai/classify-report")
      .set("Authorization", `Bearer ${token}`)
      .send({ description: "Vehicle jumped signal", lat: 40.71, lng: -74.0 });

    expect(classifyRes.statusCode).toBe(200);
    expect(classifyRes.body.provider).toBe("stub");
    expect(classifyRes.body.violationType).toBeTruthy();
  });
});
