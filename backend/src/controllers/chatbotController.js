import aiService from "../services/aiService.js";

// POST /api/chat/citizen
// Body: { messages: [{role: "user"|"assistant", content: string}] }
export const citizenChat = async (req, res) => {
  try {
    const messages = req.body.messages;
    if (!Array.isArray(messages) || messages.length === 0) {
      return res.status(400).json({ message: "messages array is required" });
    }

    // Validate role
    if (req.user?.role !== "citizen") {
      return res.status(403).json({ message: "This endpoint is for citizens only" });
    }

    const reply = await aiService.chat("citizen", messages);
    return res.status(200).json({ reply });
  } catch (error) {
    return res.status(500).json({ message: error.message });
  }
};

// POST /api/chat/authority
// Body: { messages: [{role: "user"|"assistant", content: string}] }
export const authorityChat = async (req, res) => {
  try {
    const messages = req.body.messages;
    if (!Array.isArray(messages) || messages.length === 0) {
      return res.status(400).json({ message: "messages array is required" });
    }

    const role = req.user?.role;
    if (role !== "authority" && role !== "admin") {
      return res.status(403).json({ message: "This endpoint is for authority/admin users only" });
    }

    const reply = await aiService.chat("authority", messages);
    return res.status(200).json({ reply });
  } catch (error) {
    return res.status(500).json({ message: error.message });
  }
};
