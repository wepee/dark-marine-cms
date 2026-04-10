import * as Cesium from 'cesium';
import { useFleetStore } from '../core/store/fleetStore';
import { useUIStore } from '../core/store/uiStore';
import { useMissionStore } from '../core/store/missionStore';
import { useElevationStore } from '../core/store/elevationStore';

/** Shared ref so keyboard shortcuts and UI components can access the active controller */
export let activeCameraController: CameraController | null = null;

export class CameraController {
  private viewer: Cesium.Viewer;
  private animId: number | null = null;
  private running = false;
  private mode: 'rotate' | 'track' = 'rotate';
  // Smoothed lookAt center
  private cx = 0;
  private cy = 0;
  // Persisted pitch — survives tracking restarts (vessel selection, etc.)
  private userPitch = Cesium.Math.toRadians(-50);
  private userRange = 7000;

  constructor(viewer: Cesium.Viewer) {
    this.viewer = viewer;
    activeCameraController = this;
  }

  /** Slow globe spin for selector screen */
  startIdleRotation() {
    this.stop();
    this.mode = 'rotate';

    this.viewer.camera.lookAtTransform(Cesium.Matrix4.IDENTITY);
    this.viewer.camera.setView({
      destination: Cesium.Cartesian3.fromDegrees(50, 30, 12000000),
      orientation: { heading: 0, pitch: Cesium.Math.toRadians(-90), roll: 0 },
    });

    this.running = true;
    const tick = () => {
      if (!this.running || this.viewer.isDestroyed()) return;
      this.viewer.camera.rotate(Cesium.Cartesian3.UNIT_Z, Cesium.Math.toRadians(-0.025));
      this.animId = requestAnimationFrame(tick);
    };
    this.animId = requestAnimationFrame(tick);
  }

  /** Fly to mission start, then begin tracking */
  flyToMission() {
    this.stop();

    const plan = useMissionStore.getState().plan;
    let lon = 56.3, lat = 26.5;
    if (plan) {
      const wp = plan.phases[0]?.waypoints[0];
      if (wp) { lon = wp.lon; lat = wp.lat; }
      else { lon = plan.area.center[1]; lat = plan.area.center[0]; }
    }
    this.cx = lon;
    this.cy = lat;
    this.userPitch = Cesium.Math.toRadians(-50);
    this.userRange = 7000;

    // Must be in free camera mode to fly
    this.viewer.camera.lookAtTransform(Cesium.Matrix4.IDENTITY);

    const target = Cesium.Cartesian3.fromDegrees(lon, lat);
    this.viewer.camera.flyToBoundingSphere(
      new Cesium.BoundingSphere(target, 100),
      {
        offset: new Cesium.HeadingPitchRange(0, this.userPitch, this.userRange),
        duration: 3.5,
        easingFunction: Cesium.EasingFunction.CUBIC_IN_OUT,
        complete: () => this.beginTracking(),
        cancel: () => this.beginTracking(),
      },
    );
  }

  /** Switch to tracking a specific vessel (smooth, no zoom change) */
  trackVessel(lon: number, lat: number) {
    this.cx = lon;
    this.cy = lat;
    // If already tracking, just update center — DON'T restart tracking (preserves pitch/zoom)
    if (this.running && this.mode === 'track') return;
    this.beginTracking();
  }

  /** Resume tracking (public, for fleet track toggle) */
  startTracking() {
    this.beginTracking();
  }

  /** Adjust camera pitch by delta radians. Positive = toward horizontal, negative = toward vertical */
  adjustPitch(deltaRad: number) {
    this.userPitch = Cesium.Math.clamp(
      this.userPitch + deltaRad,
      Cesium.Math.toRadians(-90), // straight down
      Cesium.Math.toRadians(-5),  // nearly horizontal
    );
    this.broadcastPitch();
    // Apply immediately if tracking
    if (this.mode === 'track' && this.running) {
      const cam = this.viewer.camera;
      const range = Cesium.Cartesian3.magnitude(cam.position);
      const center = Cesium.Cartesian3.fromDegrees(this.cx, this.cy);
      cam.lookAt(center, new Cesium.HeadingPitchRange(cam.heading, this.userPitch, range));
    }
  }

  /** Set pitch to an absolute value in radians */
  setPitch(pitchRad: number) {
    this.userPitch = Cesium.Math.clamp(
      pitchRad,
      Cesium.Math.toRadians(-90),
      Cesium.Math.toRadians(-5),
    );
    this.broadcastPitch();
    if (this.mode === 'track' && this.running) {
      const cam = this.viewer.camera;
      const range = Cesium.Cartesian3.magnitude(cam.position);
      const center = Cesium.Cartesian3.fromDegrees(this.cx, this.cy);
      cam.lookAt(center, new Cesium.HeadingPitchRange(cam.heading, this.userPitch, range));
    }
  }

  /** Get current pitch in degrees (for UI display) */
  getPitchDegrees(): number {
    return Cesium.Math.toDegrees(this.userPitch);
  }

  /** Unlock camera for free movement */
  unlock() {
    this.stop();
    this.viewer.camera.lookAtTransform(Cesium.Matrix4.IDENTITY);
  }

  destroy() {
    this.unlock();
    if (activeCameraController === this) activeCameraController = null;
  }

  // ── Private ──

  private broadcastPitch() {
    useElevationStore.getState().setCameraPitch(Math.round(Cesium.Math.toDegrees(this.userPitch)));
  }

  private beginTracking() {
    this.stop();
    this.mode = 'track';
    this.running = true;

    // Capture heading and range from the current camera, but use persisted pitch
    const initHeading = this.viewer.camera.heading;
    // If camera has a valid range, use it; otherwise fall back to userRange
    const cameraRange = this.viewer.camera.positionCartographic?.height;
    const initRange = cameraRange && cameraRange > 100 ? cameraRange : this.userRange;
    let firstFrame = true;

    const tick = () => {
      if (!this.running || this.viewer.isDestroyed()) return;

      // Compute goal center
      const selectedId = useUIStore.getState().selectedVesselId;
      const vessels = useFleetStore.getState().vessels;
      let goalLon = this.cx, goalLat = this.cy;

      if (selectedId) {
        const v = vessels[selectedId];
        if (v?.position) { goalLon = v.position.lon; goalLat = v.position.lat; }
      } else {
        const all = Object.values(vessels).filter((v) => v?.position);
        if (all.length > 0) {
          let sLat = 0, sLon = 0;
          for (const v of all) { sLat += v.position.lat; sLon += v.position.lon; }
          goalLon = sLon / all.length;
          goalLat = sLat / all.length;
        }
      }

      const lerp = selectedId ? 0.12 : 0.05;
      this.cx += (goalLon - this.cx) * lerp;
      this.cy += (goalLat - this.cy) * lerp;

      const center = Cesium.Cartesian3.fromDegrees(this.cx, this.cy);

      if (firstFrame) {
        this.viewer.camera.lookAt(center, new Cesium.HeadingPitchRange(initHeading, this.userPitch, initRange));
        this.broadcastPitch();
        firstFrame = false;
      } else {
        // Read heading and range from user interaction (drag/scroll), but keep persisted pitch
        const range = Cesium.Cartesian3.magnitude(this.viewer.camera.position);
        this.userRange = range; // persist zoom level too
        this.viewer.camera.lookAt(
          center,
          new Cesium.HeadingPitchRange(this.viewer.camera.heading, this.userPitch, range),
        );
      }

      this.animId = requestAnimationFrame(tick);
    };
    this.animId = requestAnimationFrame(tick);
  }

  private stop() {
    this.running = false;
    if (this.animId !== null) {
      cancelAnimationFrame(this.animId);
      this.animId = null;
    }
  }
}
