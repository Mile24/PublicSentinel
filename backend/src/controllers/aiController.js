import aiService from "../services/aiService.js";

export const classifyReport = async (req, res) => {
  try {
    const description = String(req.body.description || "");
    const lat = Number.parseFloat(String(req.body.lat));
    const lng = Number.parseFloat(String(req.body.lng));

    const result = await aiService.classifyReport({
      description,
      location: {
        lat: Number.isFinite(lat) ? lat : 0,
        lng: Number.isFinite(lng) ? lng : 0
      }
    });

    return res.status(200).json(result);
  } catch (error) {
    return res.status(500).json({ message: error.message });
  }
};

export const checkDuplicate = async (req, res) => {
  try {
    const lat = Number.parseFloat(String(req.body.lat));
    const lng = Number.parseFloat(String(req.body.lng));

    const result = await aiService.checkDuplicate({ lat, lng });
    return res.status(200).json(result);
  } catch (error) {
    return res.status(500).json({ message: error.message });
  }
};

export const processReport = async (req, res) => {
  try {
    const reportId = String(req.body.reportId || "").trim();
    if (!reportId) {
      return res.status(400).json({ message: "reportId is required" });
    }

    const result = await aiService.processReport(reportId);
    return res.status(200).json(result);
  } catch (error) {
    return res.status(500).json({ message: error.message });
  }
};

export const getProviders = async (req, res) => {
  try {
    const providers = await aiService.getProviders();
    return res.status(200).json({ providers });
  } catch (error) {
    return res.status(500).json({ message: error.message });
  }
};
