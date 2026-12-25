"use client";

import { useActionState, useEffect, useState, startTransition } from "react";
import { Check, Clock, Loader2, MapPinOff } from "@/components/portal/product-icons";
import type { EmployeeShift } from "@/lib/attendance/shift";
import { employeeClockIn, employeeClockOut, type EmployeeActionState } from "@/app/(employee)/employee/actions";

import type { GeofenceConfig } from "@/lib/attendance/geofence";
import { distanceMeters } from "@/lib/attendance/geofence";
import type { TodayAttendance } from "@/lib/employee/attendance";
import { AustraliaLandmarkSvg } from "./australia-landmark";

type LocationState = "idle" | "loading" | "ready" | "denied" | "unsupported";

const initialClockState: EmployeeActionState = {};

function shiftTime(time: string) {
  const hours = Number(time.slice(0, 2));
  return `${hours % 12 || 12}:${time.slice(3, 5)} ${hours < 12 ? "AM" : "PM"}`;
}

const clockButton = "flex min-h-11 items-center justify-center gap-2 rounded-[10px] bg-[var(--accent-primary)] px-5 py-2 text-sm font-semibold text-white shadow-sm transition hover:bg-[var(--accent-hover)] disabled:opacity-60 sm:min-h-[46px] sm:px-6 sm:text-[15px]";

export function DashboardClockPanel({
  today,
  timeZone,
  shift,
  geofence,
  locationModuleEnabled,
  requireSelfie = false,
  country = "MY",
}: {
  today: TodayAttendance | null;
  timeZone: string;
  shift: EmployeeShift | null;
  geofence: GeofenceConfig | null;
  locationModuleEnabled: boolean;
  requireSelfie?: boolean;
  country?: "MY" | "AU";
}) {
  const [timeStr, setTimeStr] = useState<string>("");
  const [locationState, setLocationState] = useState<LocationState>("idle");
  const [coords, setCoords] = useState<{ latitude: number; longitude: number } | null>(null);
  const [activeOverlay, setActiveOverlay] = useState<"gps_denied" | "geofence_outside" | null>(null);
  const [processedMessage, setProcessedMessage] = useState<string | null>(null);
  const [showConfirmModal, setShowConfirmModal] = useState(false);
  const [pendingClockInData, setPendingClockInData] = useState<FormData | null>(null);

  const [clockInState, clockInAction, clockInPending] = useActionState(
    async (prev: EmployeeActionState, formData: FormData) => {
      void prev;
      return employeeClockIn(formData);
    },
    initialClockState,
  );

  const [clockOutState, clockOutAction, clockOutPending] = useActionState(
    async (prev: EmployeeActionState) => {
      void prev;
      return employeeClockOut();
    },
    initialClockState,
  );

  // Sync action messages to popup modal overlays
  const currentMessage = clockInState.error || clockOutState.error;
  useEffect(() => {
    if (currentMessage && currentMessage !== processedMessage) {
      if (
        currentMessage.toLowerCase().includes("outside the allowed") ||
        currentMessage.toLowerCase().includes("out of range") ||
        currentMessage.toLowerCase().includes("geofence")
      ) {
        setActiveOverlay("geofence_outside");
      } else if (currentMessage.toLowerCase().includes("location is required")) {
        setActiveOverlay("gps_denied");
      }
      setProcessedMessage(currentMessage);
    }
  }, [currentMessage, processedMessage]);

  // 1. Live ticking clock
  useEffect(() => {
    const formatter = new Intl.DateTimeFormat("en-US", { timeZone, hour: "numeric", minute: "2-digit" });
    const updateTime = () => {
      setTimeStr(formatter.format(new Date()));
    };
    updateTime();
    const interval = setInterval(updateTime, 1000);
    return () => clearInterval(interval);
  }, [timeZone]);

  // 2. Geolocation tracking
  useEffect(() => {
    if (!locationModuleEnabled || !geofence?.enabled) {
      setLocationState("idle");
      return;
    }

    if (!navigator.geolocation) {
      setLocationState("unsupported");
      return;
    }

    setLocationState("loading");
    navigator.geolocation.getCurrentPosition(
      (position) => {
        setCoords({
          latitude: position.coords.latitude,
          longitude: position.coords.longitude,
        });
        setLocationState("ready");
      },
      () => setLocationState("denied"),
      { enableHighAccuracy: true, timeout: 10000 },
    );
  }, [geofence?.enabled, locationModuleEnabled]);

  // 3. Load Leaflet dynamically and initialize map preview on coords change when confirmation modal is visible
  /* eslint-disable @typescript-eslint/no-explicit-any */
  useEffect(() => {
    if (!showConfirmModal || !coords) return;

    let map: any = null;

    const initMap = () => {
      const L = (window as any).L;
      if (!L) return;

      const container = document.getElementById("leaflet-dashboard-map-preview");
      if (!container) return;

      // Clean up pre-existing Leaflet map inside this container just in case
      if ((container as any)._leaflet_id) {
        return;
      }

      map = L.map(container, {
        zoomControl: false,
        attributionControl: false,
      }).setView([coords.latitude, coords.longitude], 15);

      L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", {
        maxZoom: 19,
      }).addTo(map);

      // Define default marker icons explicitly to bypass Leaflet's assets path resolution bugs
      const defaultIcon = L.icon({
        iconUrl: "https://unpkg.com/leaflet@1.9.4/dist/images/marker-icon.png",
        shadowUrl: "https://unpkg.com/leaflet@1.9.4/dist/images/marker-shadow.png",
        iconSize: [25, 41],
        iconAnchor: [12, 41],
        popupAnchor: [1, -34],
        shadowSize: [41, 41],
      });

      L.marker([coords.latitude, coords.longitude], { icon: defaultIcon }).addTo(map);
    };

    if ((window as any).L) {
      const timeout = setTimeout(initMap, 50);
      return () => clearTimeout(timeout);
    } else {
      const link = document.createElement("link");
      link.rel = "stylesheet";
      link.href = "https://unpkg.com/leaflet@1.9.4/dist/leaflet.css";
      document.head.appendChild(link);

      const script = document.createElement("script");
      script.src = "https://unpkg.com/leaflet@1.9.4/dist/leaflet.js";
      script.async = true;
      script.onload = () => {
        setTimeout(initMap, 50);
      };
      document.head.appendChild(script);
    }

    return () => {
      if (map) {
        map.remove();
      }
    };
  }, [showConfirmModal, coords]);
  /* eslint-enable @typescript-eslint/no-explicit-any */

  const geofenceRequired = Boolean(geofence?.enabled);
  // Multi-session: allow clock-in again after clock-out (matches /employee/attendance).
  const isClockedIn = Boolean(today?.sessions?.some((session) => session.clockOutAt === null));
  const completedSessions = today?.sessions?.filter((session) => session.clockOutAt) ?? [];
  const lastCompleted = completedSessions[completedSessions.length - 1];
  const canClockIn = !isClockedIn && (!geofenceRequired || locationState === "ready");
  const canClockOut = isClockedIn;

  const [clockTime, period] = timeStr.split(/\s+/);
  const previousPunch = isClockedIn ? today?.clockInAt : lastCompleted?.clockOutAt;
  const punchTime = previousPunch && new Date(previousPunch).toLocaleTimeString("en-US", {
    hour: "numeric", minute: "2-digit", timeZone,
  });
  let hintText = "";
  if (!isClockedIn && geofenceRequired) {
    if (locationState === "loading") {
      hintText = "Verifying GPS location…";
    } else if (locationState === "ready" && coords && geofence) {
      const meters = distanceMeters(coords, {
        latitude: geofence.latitude,
        longitude: geofence.longitude,
      });
      const within = meters <= geofence.radiusMeters;
      hintText = within
        ? "Location verified"
        : `Outside range (~${Math.round(meters)}m of ${geofence.radiusMeters}m)`;
    } else if (locationState === "denied") {
      hintText = "Location permission denied";
    } else if (locationState === "unsupported") {
      hintText = "GPS not supported on this device";
    }
  }

  // Intercept clock-in to show confirm modal first
  const handleClockInSubmit = (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (!locationModuleEnabled || !geofenceRequired) {
      startTransition(() => {
        clockInAction(new FormData(e.currentTarget));
      });
      return;
    }

    if (locationState === "denied" || locationState === "unsupported") {
      setActiveOverlay("gps_denied");
      return;
    }

    if (coords) {
      const formData = new FormData(e.currentTarget);
      formData.set("latitude", coords.latitude.toString());
      formData.set("longitude", coords.longitude.toString());
      setPendingClockInData(formData);
      setShowConfirmModal(true);
    }
  };

  return (
    <>
      <section className="relative isolate flex min-h-[214px] min-w-0 flex-col justify-center overflow-hidden rounded-[20px] border border-[#cfe0d4] bg-[#edf5ea] p-5 shadow-[var(--shadow-card)] sm:min-h-[252px] sm:p-6 xl:px-[30px]">
        {country === "AU" ? (
          <AustraliaLandmarkSvg />
        ) : (
          <div aria-hidden className="absolute inset-0 -z-10 bg-[url('/employee-skyline.webp')] bg-size-[auto_100%] bg-position-[right_-24px_bottom] bg-no-repeat xl:bg-right-bottom" />
        )}
        <div aria-hidden className="absolute inset-0 -z-10 bg-linear-to-r from-[#edf5ea] via-[#edf5ea]/88 via-48% to-transparent to-82%" />
        <span className="inline-flex w-fit items-center gap-2 rounded-full border border-[#cfe0d4] bg-white/90 px-3 py-1 text-xs font-semibold text-[#1f4d32]">
          <span
            aria-hidden
            className={`h-2 w-2 rounded-full ${isClockedIn ? "bg-[#16a34a]" : "bg-[#d97706]"}`}
          />
          <Clock className="size-3.5" />
          {isClockedIn
            ? punchTime
              ? `Active shift · Clocked in at ${punchTime}`
              : "Active shift"
            : "Ready to clock in"}
        </span>
        <div className="mt-3 mb-2 text-[42px] leading-[1.1] font-bold tracking-[-0.045em] text-[#142b1f] tabular-nums sm:text-[52px]">
          {clockTime || "--:--"} <span className="text-[0.41em] font-semibold tracking-tight text-[#355540]">{period}</span>
        </div>
        <div className="flex flex-wrap items-center gap-1.5 text-xs">
          <p className="w-fit rounded-lg border border-[#d6e4d7] bg-white/85 px-2.5 py-1 font-medium text-[#2c4a37] backdrop-blur-[2px]">
            {shift ? (
              <>
                Today’s shift: <strong>{shiftTime(shift.startTime)} – {shiftTime(shift.endTime)}</strong>
              </>
            ) : (
              "No scheduled shift"
            )}
          </p>
          {requireSelfie ? (
            <span className="rounded-lg border border-[#d6e4d7] bg-white/85 px-2.5 py-1 font-medium text-[#2c4a37] backdrop-blur-[2px]">
              Selfie check required
            </span>
          ) : null}
          {!isClockedIn && punchTime ? (
            <span className="rounded-lg border border-[#d6e4d7] bg-white/85 px-2.5 py-1 font-medium text-[#2c4a37] backdrop-blur-[2px]">
              Last clocked out at {punchTime}
            </span>
          ) : null}
        </div>
        <div className="mt-4 flex flex-wrap items-center gap-2 sm:mt-6 sm:gap-4">
          <div>
            {!isClockedIn ? (
              <form action={clockInAction} onSubmit={handleClockInSubmit}>
                <input name="latitude" type="hidden" value={coords?.latitude ?? ""} />
                <input name="longitude" type="hidden" value={coords?.longitude ?? ""} />
                {requireSelfie ? (
                  <label className="mb-2 block w-fit max-w-full rounded-lg bg-white/90 p-2 text-xs font-medium">
                    Clock-in selfie (required)
                    <input accept="image/*" capture="user" className="mt-1 block max-w-[200px] file:mr-2 file:rounded file:bg-[var(--surface-accent-soft)] file:p-1" name="selfie" required type="file" />
                  </label>
                ) : null}
                <button
                  type="submit"
                  disabled={clockInPending || !canClockIn || locationState === "loading"}
                  className={clockButton}
                >
                  {clockInPending || locationState === "loading" ? (
                    <>
                      <Loader2 className="size-3 animate-spin" />
                      {locationState === "loading" ? "Locating..." : "Clocking In..."}
                    </>
                  ) : (
                    <>
                      <svg aria-hidden width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
                        <path d="M14 3h5a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2h-5M3 12h12m-5-5 5 5-5 5" />
                      </svg>
                      {completedSessions.length > 0 ? "Clock In Again" : "Clock In"}
                    </>
                  )}
                </button>
              </form>
            ) : canClockOut ? (
              <form action={clockOutAction}>
                <button
                  type="submit"
                  disabled={clockOutPending}
                  className={clockButton}
                >
                  {clockOutPending ? "Clocking Out..." : "Clock Out"}
                </button>
              </form>
            ) : null}
          </div>
          {hintText && <p role="status" className="rounded-md bg-[#edf5ea]/90 px-1 py-0.5 text-xs font-medium text-[#425e4a] sm:text-[13px]">{hintText}</p>}
        </div>
        
        {/* Display errors if they occur (excluding geofence/location errors shown in modals) */}
        {(clockInState.error || clockOutState.error) && 
         !(clockInState.error?.toLowerCase().includes("outside the allowed") || 
           clockInState.error?.toLowerCase().includes("out of range") || 
           clockInState.error?.toLowerCase().includes("location is required")) && (
          <div role="alert" className="mt-2 w-fit rounded-lg bg-white/95 p-2 text-sm font-medium text-[var(--danger)]">
            {clockInState.error || clockOutState.error}
          </div>
        )}
      </section>

      {/* Geofence Overlay Modal */}
      {activeOverlay && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/40 backdrop-blur-sm animate-in fade-in duration-200">
          <div className="bg-[var(--surface-card)] border border-[var(--border-primary)] rounded-2xl p-6 w-full max-w-sm flex flex-col items-center gap-5 shadow-2xl animate-in zoom-in-95 duration-200">
            {activeOverlay === "gps_denied" && (
              <div className="w-12 h-12 rounded-full bg-amber-500/10 text-amber-600 flex items-center justify-center shrink-0">
                <MapPinOff className="size-6" />
              </div>
            )}
            {activeOverlay === "geofence_outside" && (
              <div className="w-12 h-12 rounded-full bg-red-500/10 text-red-600 flex items-center justify-center shrink-0">
                <MapPinOff className="size-6" />
              </div>
            )}

            {/* Modal Text */}
            <div className="text-center space-y-2">
              <h4 className="text-base font-bold text-[var(--foreground-primary)]">
                {activeOverlay === "gps_denied" && "Location required"}
                {activeOverlay === "geofence_outside" && "Outside Allowed Area"}
              </h4>
              <p className="text-xs text-[var(--foreground-muted)] leading-relaxed">
                {activeOverlay === "gps_denied" &&
                  "Enable GPS to allow location tracking when clocking in."}
                {activeOverlay === "geofence_outside" &&
                  "You are outside the allowed clock-in radius for this branch. Please move within the approved geofence to clock in."}
              </p>
            </div>

            {/* Close button */}
            <button
              onClick={() => setActiveOverlay(null)}
              className="w-full py-2.5 rounded-xl text-sm font-semibold bg-[var(--accent-primary)] hover:bg-[var(--accent-hover)] text-white shadow-sm transition-colors cursor-pointer"
            >
              OK
            </button>
          </div>
        </div>
      )}

      {/* Geolocation Confirmation Modal */}
      {showConfirmModal && coords && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/40 backdrop-blur-sm animate-in fade-in duration-200">
          <div className="bg-[var(--surface-card)] border border-[var(--border-primary)] rounded-2xl p-6 w-full max-w-md flex flex-col gap-5 shadow-2xl animate-in zoom-in-95 duration-200">
            {/* Modal Header */}
            <div className="text-center space-y-1">
              <h4 className="text-lg font-extrabold text-[var(--foreground-primary)] flex items-center justify-center gap-2">
                <Check className="size-5 text-[var(--success)] shrink-0" />
                Confirm Geolocation
              </h4>
              <p className="text-xs text-[var(--foreground-muted)]">
                Review your location coordinates on the map before clocking in.
              </p>
            </div>

            {/* Map Preview */}
            <div className="w-full h-36 rounded-xl overflow-hidden border border-[var(--border-primary)]/80 relative bg-slate-100 shadow-inner">
              <div id="leaflet-dashboard-map-preview" className="w-full h-full z-0" />
              <div className="absolute bottom-2 left-2 bg-slate-900/80 backdrop-blur-xs text-[9px] text-white px-2 py-0.5 rounded-full font-mono font-bold tracking-tight z-10">
                GPS: {coords.latitude.toFixed(5)}, {coords.longitude.toFixed(5)}
              </div>
            </div>

            {/* Buttons */}
            <div className="flex items-center gap-3">
              <button
                onClick={() => setShowConfirmModal(false)}
                className="flex-1 py-2.5 rounded-xl text-sm font-semibold border border-[var(--border-primary)] bg-[var(--surface-card)] hover:bg-[var(--surface-primary)] text-[var(--foreground-secondary)] shadow-sm transition-colors cursor-pointer text-center"
              >
                Cancel
              </button>
              <button
                onClick={() => {
                  if (pendingClockInData) {
                    startTransition(() => {
                      clockInAction(pendingClockInData);
                    });
                  }
                  setShowConfirmModal(false);
                }}
                className="flex-1 py-2.5 rounded-xl text-sm font-bold bg-[var(--accent-primary)] hover:bg-[var(--accent-hover)] text-white shadow-md transition-colors cursor-pointer text-center"
              >
                Confirm & Clock In
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
