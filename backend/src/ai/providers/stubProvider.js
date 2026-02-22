const TYPES = [
  "helmet_violation",
  "signal_violation",
  "parking_violation",
  "speeding",
  "mobile_usage",
  "other"
];

const hashString = (input) => {
  const value = String(input || "");
  let hash = 0;
  for (let i = 0; i < value.length; i += 1) {
    hash = ((hash << 5) - hash + value.charCodeAt(i)) | 0;
  }
  return Math.abs(hash);
};

const toConfidence = (hash) => {
  const score = 70 + (hash % 29);
  return Number((score / 100).toFixed(2));
};

export const classifyReport = (reportLike) => {
  const seed = [
    reportLike._id,
    reportLike.description,
    reportLike.location?.lat,
    reportLike.location?.lng
  ].join("|");

  const hash = hashString(seed);
  const violationType = TYPES[hash % TYPES.length];
  const confidence = toConfidence(hash);

  return {
    provider: "stub",
    violationType,
    confidence,
    summary: `Stub classification selected ${violationType} with confidence ${confidence}`
  };
};

export const scoreTrustImpact = (reportLike, decision) => {
  const confidence = reportLike.aiConfidenceScore || 0;
  if (decision === "accepted") {
    return confidence >= 0.8 ? 1 : 0.5;
  }
  if (decision === "rejected") {
    return -1;
  }
  return 0;
};

export const getProviderMetadata = () => {
  return [
    {
      id: "stub",
      name: "Deterministic Stub Provider",
      ready: true,
      description: "Replace this provider with your production model implementation."
    }
  ];
};
