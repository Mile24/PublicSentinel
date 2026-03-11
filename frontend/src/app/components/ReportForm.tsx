import React, { useCallback, useRef, useState } from "react";
import "leaflet/dist/leaflet.css";
import { MapPicker } from "./MapPicker";
import { apiRequest } from "../utils/api";

type ReportFormProps = {
  onCreated: () => Promise<void>;
};

type AiResult = {
  violationType: string;
  confidence: number;
  summary: string;
  provider: string;
  imageType?: "real_photo" | "non_real";
};

const violationOptions = [
  "helmet_violation",
  "seatbelt_violation",
  "mobile_usage",
  "signal_violation",
  "parking_violation",
  "speeding",
  "wrong_side",
  "littering",
  "noise_pollution",
  "public_smoking",
  "other"
];

const violationLabels: Record<string, string> = {
  helmet_violation: "Helmet Violation",
  seatbelt_violation: "Seatbelt Violation",
  mobile_usage: "Mobile Phone Usage",
  signal_violation: "Signal Violation",
  parking_violation: "Parking Violation",
  speeding: "Speeding",
  wrong_side: "Wrong Side Driving",
  littering: "Littering",
  noise_pollution: "Noise Pollution",
  public_smoking: "Public Smoking",
  other: "Other"
};

const confidenceColor = (c: number) =>
  c >= 0.8 ? "high" : c >= 0.6 ? "medium" : "low";

export function ReportForm({ onCreated }: ReportFormProps) {
  const [mediaFiles, setMediaFiles] = useState<File[]>([]);
  const [previews, setPreviews] = useState<string[]>([]);
  const [shortDesc, setShortDesc] = useState("");
  const [isDragging, setIsDragging] = useState(false);

  const [aiResult, setAiResult] = useState<AiResult | null>(null);
  const [aiLoading, setAiLoading] = useState(false);
  const [aiError, setAiError] = useState("");

  const [violationType, setViolationType] = useState("other");
  const [description, setDescription] = useState("");
  const [lat, setLat] = useState("");
  const [lng, setLng] = useState("");

  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [submitError, setSubmitError] = useState("");

  const fileInputRef = useRef<HTMLInputElement>(null);

  const addFiles = (incoming: FileList | File[]) => {
    const valid = Array.from(incoming).filter(
      (f) => f.type.startsWith("image/") || f.type.startsWith("video/")
    );
    if (!valid.length) return;

    setMessage(""); // clear any previous success message when adding new files
    setMediaFiles((prev) => {
      const merged = [...prev, ...valid].slice(0, 6); // cap at 6
      return merged;
    });
    setPreviews((prev) => {
      const newPreviews = valid.map((f) => URL.createObjectURL(f));
      return [...prev, ...newPreviews].slice(0, 6);
    });
    setAiResult(null);
    setAiError("");
  };

  const removeFile = (index: number) => {
    setMediaFiles((prev) => prev.filter((_, i) => i !== index));
    setPreviews((prev) => prev.filter((_, i) => i !== index));
    if (index === 0) setAiResult(null); // remove result if primary image removed
  };

  const onFileChange = (e: any) => {
    if (e.target.files) addFiles(e.target.files);
    e.target.value = "";
  };

  const onDrop = useCallback((e: any) => {
    e.preventDefault();
    setIsDragging(false);
    if (e.dataTransfer.files) addFiles(e.dataTransfer.files);
  }, []);

  const analyzeWithAI = async () => {
    if (!mediaFiles.length) return setAiError("Please upload an image first.");
    setAiLoading(true);
    setAiError("");
    setAiResult(null);

    try {
      const form = new FormData();
      // Send ALL uploaded images for full multimodal analysis
      mediaFiles.forEach((f) => form.append("images", f));
      form.append("description", shortDesc);

      const result = await apiRequest<AiResult>("/ai/analyze-image", {
        method: "POST",
        body: form
      });

      setAiResult(result);
      // Only prefill fields if it's a real photo
      if (result.imageType !== "non_real") {
        setViolationType(result.violationType || "other");
        setDescription(result.summary || "");
      }
    } catch (err) {
      setAiError((err as Error).message);
    } finally {
      setAiLoading(false);
    }
  };

  const useCurrentLocation = () => {
    navigator.geolocation?.getCurrentPosition(
      (pos) => {
        setLat(pos.coords.latitude.toFixed(6));
        setLng(pos.coords.longitude.toFixed(6));
      },
      () => setSubmitError("Unable to fetch location. Try pinning manually on the map.")
    );
  };

  const submit = async (event: any) => {
    event.preventDefault();
    if (!mediaFiles.length) return setSubmitError("Please attach at least one image.");
    if (!lat || !lng) return setSubmitError("Please pin a location on the map.");

    setBusy(true);
    setSubmitError("");
    setMessage("");

    try {
      const payload = new FormData();
      payload.append("description", description || shortDesc);
      payload.append("violationType", violationType);
      payload.append("lat", lat);
      payload.append("lng", lng);
      // Pass AI result fields so server doesn't need to re-run inference
      if (aiResult) {
        payload.append("aiConfidence", String(aiResult.confidence));
        payload.append("aiSummary", aiResult.summary);
        payload.append("aiProvider", aiResult.provider);
      }
      mediaFiles.forEach((f) => payload.append("media", f));

      await apiRequest("/reports", { method: "POST", body: payload });

      // Show message BEFORE resetting state
      setMessage("Report submitted successfully!");
      setMediaFiles([]);
      setPreviews([]);
      setShortDesc("");
      setDescription("");
      setViolationType("other");
      setAiResult(null);
      setLat("");
      setLng("");
      await onCreated();
    } catch (err) {
      setSubmitError((err as Error).message);
    } finally {
      setBusy(false);
    }
  };

  const hasFiles = mediaFiles.length > 0;

  return (
    <section className="card report-form-card">
      <div className="report-form-header">
        <h3 style={{ margin: 0 }}>Submit New Report</h3>
      </div>

      {/* ── Status messages always visible at top ─────────── */}
      {message && <p className="message message-success" style={{ margin: "0.5rem 0 0" }}>{message}</p>}
      {submitError && <p className="message message-error" style={{ margin: "0.5rem 0 0" }}>{submitError}</p>}

      <form onSubmit={submit}>

        {/* ── Image Upload ─────────────────────────────────────── */}
        <p className="field-label">Upload Photos / Videos</p>

        {/* Preview grid for multiple images */}
        {previews.length > 0 && (
          <div className="media-grid">
            {previews.map((src, i) => (
              <div key={i} className="media-thumb">
                <img src={src} alt={`Media ${i + 1}`} />
                <button
                  className="remove-img-btn"
                  type="button"
                  onClick={() => removeFile(i)}
                >
                  ✕
                </button>
                {i === 0 && <span className="primary-badge">AI</span>}
              </div>
            ))}
            {/* Add more button */}
            {previews.length < 6 && (
              <button
                type="button"
                className="media-add-more"
                onClick={() => fileInputRef.current?.click()}
              >
                <span>+</span>
                <small>Add more</small>
              </button>
            )}
          </div>
        )}

        {/* Drop zone — shown when no files yet */}
        {previews.length === 0 && (
          <div
            className={`drop-zone ${isDragging ? "dragging" : ""}`}
            onClick={() => fileInputRef.current?.click()}
            onDragOver={(e) => { e.preventDefault(); setIsDragging(true); }}
            onDragLeave={() => setIsDragging(false)}
            onDrop={onDrop}
          >
            <div className="drop-zone-placeholder">
              <span className="drop-zone-icon">&#128247;</span>
              <p>Drag &amp; drop photos here<br /><span>or click to browse (up to 6)</span></p>
            </div>
          </div>
        )}

        <input
          ref={fileInputRef}
          type="file"
          accept="image/*,video/*"
          multiple
          onChange={onFileChange}
          style={{ display: "none" }}
        />

        {/* ── Short Description ────────────────────────────────── */}
        <p className="field-label" style={{ marginTop: "1.1rem" }}>
          What did you witness? <span className="step-hint">(brief)</span>
        </p>
        <textarea
          className="short-desc-input"
          rows={2}
          placeholder="e.g. Car parked on footpath blocking pedestrians"
          value={shortDesc}
          onChange={(e) => setShortDesc(e.target.value)}
        />

        {/* ── AI Analyze Button ─────────────────────────────────── */}
        <div style={{ marginTop: "1rem" }}>
          <button
            className={`button ai-analyze-btn ${aiLoading ? "loading" : ""}`}
            type="button"
            disabled={!hasFiles || aiLoading}
            onClick={analyzeWithAI}
          >
            {aiLoading ? (
              <><span className="ai-spinner" /> Analyzing…</>
            ) : (
              <>Analyze with AI</>
            )}
          </button>
          {!hasFiles && (
            <span className="ai-hint">Upload an image first to enable AI analysis</span>
          )}
        </div>

        {aiError && <p className="message message-error" style={{ marginTop: "0.5rem" }}>{aiError}</p>}

        {/* ── AI Results Card ───────────────────────────────────── */}
        {aiResult && (
          <div className="ai-result-card">
            <div className="ai-result-header">
              <span>AI Analysis Complete</span>
              <span className={`confidence-badge conf-${confidenceColor(aiResult.confidence)}`}>
                {Math.round(aiResult.confidence * 100)}% confidence
              </span>
            </div>

            {/* Non-real image warning */}
            {aiResult.imageType === "non_real" && (
              <div className="ai-nonreal-warning">
                ⚠️ <strong>Non-real image detected.</strong> The submitted image appears to be a
                cartoon, illustration, or synthetic content. Please upload a real photograph for
                a valid civic violation report. Confidence score is low and the report may be rejected.
              </div>
            )}

            <label style={{ marginTop: "0.85rem" }}>
              Violation Type
              <select value={violationType} onChange={(e) => setViolationType(e.target.value)}>
                {violationOptions.map((opt) => (
                  <option key={opt} value={opt}>{violationLabels[opt] ?? opt}</option>
                ))}
              </select>
            </label>

            <label>
              Detailed Description <span className="step-hint">(AI-generated, editable)</span>
              <textarea
                rows={4}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="AI will fill this in..."
              />
            </label>

            <p className="ai-provider-note">Powered by {aiResult.provider}</p>
          </div>
        )}

        {/* Manual fields when no AI result yet */}
        {!aiResult && hasFiles && (
          <>
            <label style={{ marginTop: "1rem" }}>
              Violation Type
              <select value={violationType} onChange={(e) => setViolationType(e.target.value)}>
                {violationOptions.map((opt) => (
                  <option key={opt} value={opt}>{violationLabels[opt] ?? opt}</option>
                ))}
              </select>
            </label>
            <label>
              Description
              <textarea
                rows={3}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Describe the violation in detail..."
              />
            </label>
          </>
        )}

        {/* ── Location Map ─────────────────────────────────────── */}
        {hasFiles && (
          <>
            <p className="field-label" style={{ marginTop: "1.1rem" }}>Pin Location on Map</p>
            <div className="button-row" style={{ marginTop: "0.4rem", marginBottom: "0.5rem" }}>
              <button className="button button-secondary" type="button" onClick={useCurrentLocation}>
                Current Location
              </button>
              {lat && lng && (
                <span className="map-coords-display">{parseFloat(lat).toFixed(4)}, {parseFloat(lng).toFixed(4)}</span>
              )}
            </div>
            <MapPicker lat={lat} lng={lng} onChange={(newLat, newLng) => { setLat(newLat); setLng(newLng); }} />
            {!lat && !lng && (
              <p className="map-hint">Click anywhere on the map to drop a pin</p>
            )}
          </>
        )}

        {/* ── Submit ────────────────────────────────────────────── */}
        {hasFiles && (
          <div className="button-row" style={{ marginTop: "1.25rem" }}>
            <button
              className="button button-primary"
              type="submit"
              disabled={busy}
              style={{ flex: 1 }}
            >
              {busy ? "Submitting…" : "Submit Report"}
            </button>
          </div>
        )}

        {message && <p className="message message-success" style={{ marginTop: "0.75rem" }}>{message}</p>}
        {submitError && <p className="message message-error" style={{ marginTop: "0.75rem" }}>{submitError}</p>}
      </form>
    </section>
  );
}
