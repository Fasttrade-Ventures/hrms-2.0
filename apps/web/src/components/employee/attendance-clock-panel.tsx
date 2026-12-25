"use client";

import { useActionState, useEffect, useState, startTransition } from "react";
import Link from "next/link";
import { Building2, ChevronRight, Loader2 } from "@/components/portal/product-icons";
import { clockLabel, durationLabel, shiftTime } from "@/lib/employee/time-display";
import { LocationPin } from "./attendance-history";
import { AustraliaLandmarkSvg } from "./australia-landmark";
import { Status, TimeDialog } from "./time-leave";

import { employeeClockIn, employeeClockOut, type EmployeeActionState } from "@/app/(employee)/employee/actions";
import { distanceMeters } from "@/lib/attendance/geofence";
import type { EmployeeAttendanceContext } from "@/lib/employee/attendance-context";
import type { TodayAttendance } from "@/lib/employee/attendance";

type LocationState = "idle" | "loading" | "ready" | "denied" | "unsupported";

export function AttendanceClockPanel({
  today,
  geofence,
  locationModuleEnabled,
  requireSelfie = false,
  timeZone,
  shift,
  locationVerified,
  country = "MY",
}: EmployeeAttendanceContext & {
  today: TodayAttendance | null;
  requireSelfie?: boolean;
  timeZone: string;
  locationVerified: boolean;
  country?: "MY" | "AU";
}) {
  const [locationState, setLocationState] = useState<LocationState>("idle");
  const [coords, setCoords] = useState<{ latitude: number; longitude: number } | null>(null);

  const [state, clock, pending] = useActionState(
    async (_prev: EmployeeActionState, data: FormData | null) => data ? employeeClockIn(data) : employeeClockOut(),
    {},
  );

  const [confirmOut, setConfirmOut] = useState(false);
  const [pendingClockInData, setPendingClockInData] = useState<FormData | null>(null);
  const showConfirmModal = Boolean(pendingClockInData);
  const [now, setNow] = useState<number | null>(null);
  useEffect(() => {
    setNow(Date.now());
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, []);

  // Load Leaflet dynamically and initialize map preview on coords change when confirmation modal is visible
  /* eslint-disable @typescript-eslint/no-explicit-any */
  useEffect(() => {
    if (!showConfirmModal || !coords) return;

    let map: any = null;

    const initMap = () => {
      const L = (window as any).L;
      if (!L) return;

      const container = document.getElementById("leaflet-map-preview");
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

    let script: HTMLScriptElement | undefined;
    if ((window as any).L) {
      initMap();
    } else {
      const link = document.createElement("link");
      link.rel = "stylesheet";
      link.href = "https://unpkg.com/leaflet@1.9.4/dist/leaflet.css";
      document.head.appendChild(link);

      script = document.createElement("script");
      script.src = "https://unpkg.com/leaflet@1.9.4/dist/leaflet.js";
      script.async = true;
      script.onload = initMap;
      document.head.appendChild(script);
    }

    return () => {
      if (script) script.onload = null;
      if (map) {
        map.remove();
      }
    };
  }, [showConfirmModal, coords]);
  /* eslint-enable @typescript-eslint/no-explicit-any */

  // Intercept clock-in to check location first before calling action
  const handleClockInSubmit = (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const formData = new FormData(e.currentTarget);
    if (!locationModuleEnabled) {
      startTransition(() => clock(formData));
      return;
    }

    if (!navigator.geolocation) {
      setLocationState("unsupported");
      return;
    }

    setLocationState("loading");
    navigator.geolocation.getCurrentPosition(
      (position) => {
        const lat = position.coords.latitude;
        const lng = position.coords.longitude;
        setCoords({ latitude: lat, longitude: lng });

        formData.set("latitude", lat.toString());
        formData.set("longitude", lng.toString());
        setPendingClockInData(formData);

        setLocationState("ready");
      },
      () => {
        setLocationState("denied");
      },
      { enableHighAccuracy: true, timeout: 10000 },
    );
  };

  const isClockedIn = Boolean(today && today.clockInAt && today.clockOutAt === null);
  const busy = pending || locationState === "loading";
  const outside = coords && geofence?.enabled && distanceMeters(coords, geofence) > geofence.radiusMeters;
  const elapsed = now && isClockedIn && today?.clockInAt
    ? Math.max(0, Math.floor((now - Date.parse(today.clockInAt)) / 1000)) : 0;
  const worked = durationLabel((today?.accumulatedSeconds ?? 0) + elapsed);
  const [time, period] = clockLabel(now, timeZone).split(/\s/);
  const events = (today?.sessions ?? []).flatMap(session => [
    { at: session.clockInAt, label: "Clocked in", selfie: session.selfieFileId },
    { at: session.clockOutAt, label: session.isAutoClockOut ? "Auto clock-out" : "Clocked out", selfie: null },
  ]).filter(event => event.at);

  return (
    <>
      <section className="tl-card tl-clock relative isolate overflow-hidden" data-country={country}>
        {country === "AU" ? (
          <>
            <AustraliaLandmarkSvg />
            <div aria-hidden className="pointer-events-none absolute inset-0 -z-10 bg-linear-to-r from-[#edf5ea] via-[#edf5ea]/88 via-48% to-transparent to-82%" />
          </>
        ) : null}
        <Status value={isClockedIn ? "clocked in" : today?.clockOutAt ? "clocked out" : "not clocked in"} />
        <p className="mt-3 text-[42px] leading-[1.1] font-bold tracking-[-0.045em] text-[#142b1f] tabular-nums sm:text-[52px]">
          {time && time !== "—" ? time : "--:--"}{" "}
          {period ? <span className="text-xl font-semibold tracking-tight text-[#355540] sm:text-2xl">{period}</span> : null}
        </p>
        <p className="mt-1 font-medium text-[#36553e]">{shift ? `Shift · ${shiftTime(shift.startTime)} – ${shiftTime(shift.endTime)}` : "No shift scheduled"}</p>
        <form className="mt-5 flex flex-wrap items-center gap-2 sm:mt-6 sm:gap-5" onSubmit={handleClockInSubmit}>
          {requireSelfie && !isClockedIn && (
            <label className="tl-field w-full max-w-[310px] rounded-lg bg-white/90 p-2">Clock-in selfie
              <input type="file" name="selfie" required accept="image/*" capture="user" disabled={busy} />
            </label>
          )}
          <button className="tl-primary" disabled={busy} type={isClockedIn ? "button" : "submit"}
            onClick={isClockedIn ? () => setConfirmOut(true) : undefined}>
            {busy ? <Loader2 className="animate-spin" /> : (
              <svg aria-hidden viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
                <path d={isClockedIn ? "M10 3H4v18h6m0-9h11m-4-4 4 4-4 4" : "M14 3h6v18h-6M3 12h11m-4-4 4 4-4 4"} />
              </svg>
            )}
            {locationState === "loading" ? "Locating…" : isClockedIn ? "Clock out" : today?.clockOutAt ? "Clock in again" : "Clock in"}
          </button>
          {locationModuleEnabled && <span className="tl-row rounded-md bg-[#edf5ea]/90 px-1.5 py-1 text-xs font-medium text-[#385c40]">
            <LocationPin />{!isClockedIn ? "GPS required" : locationVerified ? "Location verified" : today?.status === "out_of_range" ? "Outside branch" : "GPS enabled"}
          </span>}
        </form>
        {locationState === "denied" || locationState === "unsupported" ? (
          <p role="alert" className="tl-error mt-3">{locationState === "denied" ? "Couldn’t get your location. Allow location access and try again." : "Use a browser with location support to clock in."}</p>
        ) : !busy && state.error ? <p role="alert" className="tl-error mt-3">{state.error}</p>
          : !busy && state.success && <p role="status" className="sr-only">{state.success}</p>}
      </section>
      <section className="tl-card flex flex-col">
        <div className="tl-head"><h2 className="sm:!text-[17px]">Time worked today</h2><b className="text-xl font-semibold tracking-tight sm:text-2xl">{worked}</b></div>
        <ol className="tl-timeline my-4 flex-1">
          {events.map((event, i) => (
            <li key={i}>
              {event.label}
              {event.selfie && <a className="tl-link" href={`/api/files/${event.selfie}/download`}>Selfie</a>}
              <span className="ml-auto text-[#435e49]">{clockLabel(event.at, timeZone)}</span>
            </li>
          ))}
          {!events.length && <li>No clock-ins yet today.</li>}
        </ol>
        <div className="tl-head border-t border-[var(--line)] pt-3.5">
          {geofence?.branchName && <small className="tl-row"><Building2 />{geofence.branchName}</small>}
          <Link className="tl-link ml-auto shrink-0" href="/employee/schedule">My schedule <ChevronRight /></Link>
        </div>
      </section>
      {confirmOut && <TimeDialog title="Clock out?" close={() => setConfirmOut(false)}>
        <p>Time worked today: {worked}</p>
        <div className="tl-actions">
          <button className="tl-outline" onClick={() => setConfirmOut(false)}>Cancel</button>
          <button className="tl-primary" onClick={() => { setConfirmOut(false); startTransition(() => clock(null)); }}>Confirm clock out</button>
        </div>
      </TimeDialog>}
      {/* Geolocation Confirmation Modal */}
      {pendingClockInData && coords && (
        <TimeDialog title="Confirm location" close={() => setPendingClockInData(null)}>
            {outside && <p className="tl-error">{geofence?.outsideAction === "block"
              ? "You must be within the branch radius to clock in." : "This clock-in will be flagged as outside the branch."}</p>}

            {/* Map Preview */}
            <div className="w-full h-36 rounded-xl overflow-hidden border border-[var(--border-primary)]/80 relative bg-slate-100 shadow-inner">
              <div id="leaflet-map-preview" className="w-full h-full z-0" />
              <div className="absolute bottom-2 left-2 bg-slate-900/80 backdrop-blur-xs text-[9px] text-white px-2 py-0.5 rounded-full font-mono font-bold tracking-tight z-10">
                GPS: {coords.latitude.toFixed(5)}, {coords.longitude.toFixed(5)}
              </div>
            </div>

            {/* Buttons */}
            <div className="tl-actions">
              <button className="tl-outline" onClick={() => setPendingClockInData(null)}>Cancel</button>
              <button className="tl-primary" disabled={Boolean(outside && geofence?.outsideAction === "block")}
                onClick={() => {
                  startTransition(() => clock(pendingClockInData));
                  setPendingClockInData(null);
                }}
              >
                Confirm & Clock In
              </button>
            </div>
        </TimeDialog>
      )}
    </>
  );
}
