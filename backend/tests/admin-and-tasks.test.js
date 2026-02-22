import bcrypt from "bcryptjs";
import request from "supertest";
import app from "../src/app.js";
import User from "../src/models/User.js";

const createAdmin = async () => {
  const password = await bcrypt.hash("Admin@123", 10);
  await User.create({
    name: "Main Admin",
    email: "admin@test.local",
    password,
    role: "admin",
    isActive: true
  });
};

describe("Admin authority management and task workflows", () => {
  it("creates authorities, routing rules, auto-assigns task, and supports reassignment", async () => {
    await createAdmin();

    const adminLogin = await request(app)
      .post("/api/auth/login")
      .send({ email: "admin@test.local", password: "Admin@123" });

    const adminToken = adminLogin.body.token;

    const deptRes = await request(app)
      .post("/api/admin/departments")
      .set("Authorization", `Bearer ${adminToken}`)
      .send({ name: "Investigation Wing", code: "INVW", slaHours: 24 });

    expect(deptRes.statusCode).toBe(201);
    const departmentId = deptRes.body.department._id;

    const authARes = await request(app)
      .post("/api/admin/authorities")
      .set("Authorization", `Bearer ${adminToken}`)
      .send({
        name: "Authority A",
        email: "authority-a@test.local",
        password: "Authority@123",
        departmentId,
        specializations: ["investigation"],
        capacityLimit: 10
      });

    expect(authARes.statusCode).toBe(201);
    const authorityAId = authARes.body.authority.id;

    const authBRes = await request(app)
      .post("/api/admin/authorities")
      .set("Authorization", `Bearer ${adminToken}`)
      .send({
        name: "Authority B",
        email: "authority-b@test.local",
        password: "Authority@123",
        departmentId,
        specializations: ["investigation"],
        capacityLimit: 10
      });

    expect(authBRes.statusCode).toBe(201);
    const authorityBId = authBRes.body.authority.id;

    const ruleRes = await request(app)
      .post("/api/admin/routing-rules")
      .set("Authorization", `Bearer ${adminToken}`)
      .send({
        name: "Investigation default",
        taskType: "investigation",
        violationType: "*",
        departmentId,
        priority: 1,
        active: true
      });

    expect(ruleRes.statusCode).toBe(200);

    await request(app)
      .post("/api/auth/register")
      .send({ name: "Citizen Five", email: "citizen5@test.local", password: "Citizen@123" });

    const citizenLogin = await request(app)
      .post("/api/auth/login")
      .send({ email: "citizen5@test.local", password: "Citizen@123" });

    const createReport = await request(app)
      .post("/api/reports")
      .set("Authorization", `Bearer ${citizenLogin.body.token}`)
      .field("description", "Signal jump near central avenue")
      .field("violationType", "signal_violation")
      .field("lat", "40.7333")
      .field("lng", "-73.9999")
      .attach("media", Buffer.from("fake-image-content"), "signal.jpg");

    expect(createReport.statusCode).toBe(201);
    const caseId = createReport.body.report._id;

    const taskRes = await request(app)
      .post(`/api/cases/${caseId}/tasks`)
      .set("Authorization", `Bearer ${adminToken}`)
      .send({ taskType: "investigation", priority: "high" });

    expect(taskRes.statusCode).toBe(201);
    expect(taskRes.body.task.assignedTo).toBeTruthy();
    const taskId = taskRes.body.task._id;

    const reassignRes = await request(app)
      .patch(`/api/tasks/${taskId}/reassign`)
      .set("Authorization", `Bearer ${adminToken}`)
      .send({ assignedTo: authorityBId, note: "Manual override for workload balancing" });

    expect(reassignRes.statusCode).toBe(200);
    expect(reassignRes.body.task.assignedTo._id).toBe(authorityBId);

    const authorityBLogin = await request(app)
      .post("/api/auth/login")
      .send({ email: "authority-b@test.local", password: "Authority@123" });

    const deptTasksRes = await request(app)
      .get(`/api/authority/tasks/department/${departmentId}`)
      .set("Authorization", `Bearer ${authorityBLogin.body.token}`);

    expect(deptTasksRes.statusCode).toBe(200);
    expect(deptTasksRes.body.tasks.length).toBeGreaterThan(0);

    const myTasksRes = await request(app)
      .get("/api/authority/tasks/my")
      .set("Authorization", `Bearer ${authorityBLogin.body.token}`);

    expect(myTasksRes.statusCode).toBe(200);
    expect(myTasksRes.body.tasks.some((task) => task._id === taskId)).toBe(true);

    const statusRes = await request(app)
      .patch(`/api/tasks/${taskId}/status`)
      .set("Authorization", `Bearer ${authorityBLogin.body.token}`)
      .send({ status: "completed", closureNote: "Investigation completed" });

    expect(statusRes.statusCode).toBe(200);
    expect(statusRes.body.task.status).toBe("completed");

    const secondDeptRes = await request(app)
      .post("/api/admin/departments")
      .set("Authorization", `Bearer ${adminToken}`)
      .send({ name: "Secondary Wing", code: "SECW", slaHours: 72 });

    expect(secondDeptRes.statusCode).toBe(201);

    const outsiderAuthorityRes = await request(app)
      .post("/api/admin/authorities")
      .set("Authorization", `Bearer ${adminToken}`)
      .send({
        name: "Outsider Authority",
        email: "outsider@test.local",
        password: "Authority@123",
        departmentId: secondDeptRes.body.department._id,
        specializations: ["investigation"],
        capacityLimit: 10
      });

    expect(outsiderAuthorityRes.statusCode).toBe(201);

    const outsiderLogin = await request(app)
      .post("/api/auth/login")
      .send({ email: "outsider@test.local", password: "Authority@123" });

    const forbiddenDepartmentAccess = await request(app)
      .get(`/api/authority/tasks/department/${departmentId}`)
      .set("Authorization", `Bearer ${outsiderLogin.body.token}`);

    expect(forbiddenDepartmentAccess.statusCode).toBe(403);

    const authorityALogin = await request(app)
      .post("/api/auth/login")
      .send({ email: "authority-a@test.local", password: "Authority@123" });

    const myATasksRes = await request(app)
      .get("/api/authority/tasks/my")
      .set("Authorization", `Bearer ${authorityALogin.body.token}`);

    expect(myATasksRes.statusCode).toBe(200);
    expect(myATasksRes.body.tasks.some((task) => task._id === taskId)).toBe(false);
    expect(authorityAId).toBeTruthy();
  });
});
