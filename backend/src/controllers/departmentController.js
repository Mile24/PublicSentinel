import Department from "../models/Department.js";

export const getDepartments = async (req, res) => {
  try {
    const query = {};
    if (req.query.activeOnly === "true") {
      query.active = true;
    }

    const departments = await Department.find(query).sort({ name: 1 });
    return res.status(200).json({ departments });
  } catch (error) {
    return res.status(500).json({ message: error.message });
  }
};

export const createDepartment = async (req, res) => {
  try {
    const name = String(req.body.name || "").trim();
    const code = String(req.body.code || "").trim().toUpperCase();
    const slaHours = Number.parseInt(String(req.body.slaHours || "72"), 10);
    const active = req.body.active !== false;
    const routingRules = Array.isArray(req.body.routingRules)
      ? req.body.routingRules.map((entry) => String(entry).trim()).filter(Boolean)
      : [];

    if (!name || !code) {
      return res.status(400).json({ message: "name and code are required" });
    }

    const department = await Department.create({
      name,
      code,
      slaHours: Number.isFinite(slaHours) && slaHours > 0 ? slaHours : 72,
      active,
      routingRules
    });

    return res.status(201).json({ message: "Department created", department });
  } catch (error) {
    if (error.code === 11000) {
      return res.status(409).json({ message: "Department code already exists" });
    }
    return res.status(400).json({ message: error.message });
  }
};

export const updateDepartment = async (req, res) => {
  try {
    const patch = {};
    if (req.body.name !== undefined) {
      patch.name = String(req.body.name || "").trim();
    }
    if (req.body.code !== undefined) {
      patch.code = String(req.body.code || "").trim().toUpperCase();
    }
    if (req.body.slaHours !== undefined) {
      const slaHours = Number.parseInt(String(req.body.slaHours), 10);
      patch.slaHours = Number.isFinite(slaHours) && slaHours > 0 ? slaHours : 72;
    }
    if (req.body.active !== undefined) {
      patch.active = Boolean(req.body.active);
    }
    if (req.body.routingRules !== undefined) {
      patch.routingRules = Array.isArray(req.body.routingRules)
        ? req.body.routingRules.map((entry) => String(entry).trim()).filter(Boolean)
        : [];
    }

    const department = await Department.findByIdAndUpdate(req.params.id, patch, { new: true });
    if (!department) {
      return res.status(404).json({ message: "Department not found" });
    }

    return res.status(200).json({ message: "Department updated", department });
  } catch (error) {
    if (error.code === 11000) {
      return res.status(409).json({ message: "Department code already exists" });
    }
    return res.status(400).json({ message: error.message });
  }
};
