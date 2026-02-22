import { useState } from "react";
import { apiRequest } from "../utils/api";

type ReportFormProps = {
  onCreated: () => Promise<void>;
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

export function ReportForm({ onCreated }: ReportFormProps) {
  const [description, setDescription] = useState("");
  const [violationType, setViolationType] = useState("other");
  const [lat, setLat] = useState("");
  const [lng, setLng] = useState("");
  const [media, setMedia] = useState<File | null>(null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");

  const useCurrentLocation = () => {
    if (!navigator.geolocation) {
      setError("Geolocation is not available in this browser.");
      return;
    }

    navigator.geolocation.getCurrentPosition(
      (position) => {
        setLat(position.coords.latitude.toString());
        setLng(position.coords.longitude.toString());
      },
      () => {
        setError("Unable to fetch location. Enter coordinates manually.");
      }
    );
  };

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    setBusy(true);
    setError("");
    setMessage("");

    try {
      if (!media) {
        throw new Error("Please attach a media file.");
      }

      const payload = new FormData();
      payload.append("description", description);
      payload.append("violationType", violationType);
      payload.append("lat", lat);
      payload.append("lng", lng);
      payload.append("media", media);

      await apiRequest("/reports", {
        method: "POST",
        body: payload
      });

      setDescription("");
      setViolationType("other");
      setMedia(null);
      setMessage("Report submitted successfully.");
      await onCreated();
    } catch (submitError) {
      setError((submitError as Error).message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <section className="card">
      <h3 style={{ marginTop: 0 }}>Submit New Report</h3>
      <form onSubmit={submit}>
        <label>
          Violation Type
          <select value={violationType} onChange={(event) => setViolationType(event.target.value)}>
            {violationOptions.map((option) => (
              <option key={option} value={option}>
                {option}
              </option>
            ))}
          </select>
        </label>

        <label>
          Description
          <textarea
            rows={3}
            value={description}
            onChange={(event) => setDescription(event.target.value)}
            required
          />
        </label>

        <div className="form-row">
          <label>
            Latitude
            <input value={lat} onChange={(event) => setLat(event.target.value)} required />
          </label>
          <label>
            Longitude
            <input value={lng} onChange={(event) => setLng(event.target.value)} required />
          </label>
        </div>

        <div className="button-row" style={{ marginTop: "0.75rem" }}>
          <button className="button button-secondary" type="button" onClick={useCurrentLocation}>
            Use Current Location
          </button>
        </div>

        <label>
          Media
          <input type="file" accept="image/*,video/*" onChange={(event) => setMedia(event.target.files?.[0] || null)} required />
        </label>

        <div className="button-row" style={{ marginTop: "1rem" }}>
          <button className="button button-primary" type="submit" disabled={busy}>
            {busy ? "Submitting..." : "Submit Report"}
          </button>
        </div>

        {message && <p className="message message-success">{message}</p>}
        {error && <p className="message message-error">{error}</p>}
      </form>
    </section>
  );
}
