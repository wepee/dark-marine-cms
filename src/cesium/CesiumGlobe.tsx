import { useCallback, useEffect, useRef, useState } from 'react';
import { Viewer } from 'resium';
import * as Cesium from 'cesium';
import { useUIStore } from '../core/store/uiStore';
import { useFleetStore } from '../core/store/fleetStore';
import { useMissionStore } from '../core/store/missionStore';
import { CameraController } from './CameraController';
import { VesselEntities } from './VesselEntities';
import { useFormationLines } from './FormationLines';
import { RoutePolyline } from './RoutePolyline';
import { WizardOverlay } from './WizardOverlay';
import { ZoneLayer } from './ZoneLayer';
import { ScaleBar } from '../modules/ui/ScaleBar';
import { ElevationLegend } from '../modules/ui/ElevationLegend';
import { PitchControl } from '../modules/ui/PitchControl';
import { terrainService } from './terrainService';

Cesium.Ion.defaultAccessToken = import.meta.env.VITE_CESIUM_TOKEN ?? '';

async function setupDarkScene(viewer: Cesium.Viewer) {
  const scene = viewer.scene;
  if (scene.skyBox) scene.skyBox.show = false;
  scene.backgroundColor = Cesium.Color.fromCssColorString('#0a0f0a');
  scene.globe.baseColor = Cesium.Color.fromCssColorString('#0d140d');
  if (scene.sun) scene.sun.show = false;
  if (scene.moon) scene.moon.show = false;
  if (scene.skyAtmosphere) scene.skyAtmosphere.show = false;
  scene.fog.enabled = false;

  // Enable 3D terrain (coastlines, islands — important for naval context)
  try {
    const terrain = Cesium.Terrain.fromWorldTerrain({
      requestWaterMask: true,  // water surface rendering
      requestVertexNormals: true,  // better lighting on terrain
    });
    scene.setTerrain(terrain);
    // Register terrain provider for elevation sampling
    const removeListener = scene.globe.terrainProviderChanged.addEventListener(() => {
      const tp = scene.globe.terrainProvider;
      if (tp) {
        terrainService.setProvider(tp);
        removeListener();
      }
    });
    scene.globe.enableLighting = false;
    scene.globe.oceanNormalMapUrl = Cesium.buildModuleUrl('Assets/Textures/waterNormalsSmall.jpg');
    scene.globe.showWaterEffect = true;

    // ── Performance tuning ──
    // Higher value = less terrain detail = fewer tile requests (default 2, aggressive)
    scene.globe.maximumScreenSpaceError = 16;
    // Don't preload tiles outside the viewport
    scene.globe.preloadSiblings = false;
    scene.globe.preloadAncestors = false;
    // Cap tile cache to avoid memory bloat
    scene.globe.tileCacheSize = 200;

  } catch (e) {
    console.warn('Terrain loading failed (no Cesium Ion token?):', e);
  }
}

export function CesiumGlobe() {
  const [viewer, setViewer] = useState<Cesium.Viewer | null>(null);
  const cameraCtrl = useRef<CameraController | null>(null);
  const appMode = useUIStore((s) => s.appMode);
  const selectVessel = useUIStore((s) => s.selectVessel);
  const selectedVesselId = useUIStore((s) => s.selectedVesselId);
  const fleetTrack = useUIStore((s) => s.fleetTrack);

  useFormationLines(viewer);

  const viewerRef = useCallback((ref: { cesiumElement?: Cesium.Viewer } | null) => {
    if (ref?.cesiumElement) setViewer(ref.cesiumElement);
  }, []);

  // 1. Scene setup + create controller
  useEffect(() => {
    if (!viewer || viewer.isDestroyed()) return;
    setupDarkScene(viewer);

    const ctrl = new CameraController(viewer);
    cameraCtrl.current = ctrl;

    // Start in the right mode immediately
    if (appMode === 'selector') {
      ctrl.startIdleRotation();
    } else if (appMode === 'simulation') {
      ctrl.flyToMission();
    } else if (appMode === 'planning') {
      ctrl.unlock();
    }

    return () => { ctrl.destroy(); cameraCtrl.current = null; };
  }, [viewer]); // appMode intentionally excluded — handled below

  // 2. App mode changes after initial setup
  useEffect(() => {
    const ctrl = cameraCtrl.current;
    if (!ctrl) return;

    if (appMode === 'selector') {
      ctrl.startIdleRotation();
    } else if (appMode === 'simulation') {
      ctrl.flyToMission();
    } else if (appMode === 'planning') {
      ctrl.unlock();
    }
  }, [appMode]);

  // 3. Fleet tracking on/off
  useEffect(() => {
    const ctrl = cameraCtrl.current;
    if (!ctrl) return;
    if (fleetTrack) {
      ctrl.startTracking();
    } else {
      ctrl.unlock();
    }
  }, [fleetTrack]);

  // 4. Vessel selection → smooth track to vessel (no fly, preserves zoom)
  useEffect(() => {
    const ctrl = cameraCtrl.current;
    if (!ctrl || !selectedVesselId) return;

    const vessel = useFleetStore.getState().vessels[selectedVesselId];
    if (vessel?.position) {
      ctrl.trackVessel(vessel.position.lon, vessel.position.lat);
    }
  }, [selectedVesselId]);

  // 5. Click handler
  useEffect(() => {
    if (!viewer || viewer.isDestroyed()) return;

    const handler = new Cesium.ScreenSpaceEventHandler(viewer.scene.canvas);
    handler.setInputAction(
      (event: { position: Cesium.Cartesian2 }) => {
        const missionState = useMissionStore.getState();

        // Wizard: handle globe clicks based on current step
        if (missionState.wizardOpen) {
          const ray = viewer.camera.getPickRay(event.position);
          if (!ray) return;
          const cartesian = viewer.scene.globe.pick(ray, viewer.scene);
          if (!cartesian) return;
          const carto = Cesium.Cartographic.fromCartesian(cartesian);
          const lat = Cesium.Math.toDegrees(carto.latitude);
          const lon = Cesium.Math.toDegrees(carto.longitude);

          if (missionState.wizardStep === 'phases') {
            // Add waypoint to active phase with initial terrain elevation
            const activePhase = missionState.wizardDraft.phases[missionState.wizardDraft.activePhaseIndex];
            const elevation = carto.height !== undefined ? Math.round(carto.height * 10) / 10 : undefined;
            missionState.addWaypoint({ lat, lon, speed: activePhase?.defaultSpeed ?? 10, elevation });
            // Refine with precise terrain sampling
            const phaseIdx = missionState.wizardDraft.activePhaseIndex;
            const wpIdx = activePhase ? activePhase.waypoints.length : 0; // new wp will be at this index
            terrainService.sampleElevation(lat, lon).then((precise) => {
              if (precise !== null) {
                useMissionStore.getState().setWaypointElevation(phaseIdx, wpIdx, precise);
              }
            });
          }
          return;
        }

        // Normal mode: entity selection
        const picked = viewer.scene.pick(event.position);
        const entityId = picked?.id?.id as string | undefined;
        // Only select if it's an actual vessel (has a known id like "mothership" or "dm-XX")
        if (entityId && (entityId === 'mothership' || entityId.startsWith('dm-'))) {
          selectVessel(entityId);
        } else {
          selectVessel(null);
        }
      },
      Cesium.ScreenSpaceEventType.LEFT_CLICK,
    );

    return () => { handler.destroy(); };
  }, [viewer, selectVessel]);

  return (
    <>
      <Viewer
        ref={viewerRef}
        full
        timeline={false}
        animation={false}
        baseLayerPicker={false}
        geocoder={false}
        homeButton={false}
        sceneModePicker={false}
        navigationHelpButton={false}
        fullscreenButton={false}
        selectionIndicator={false}
        infoBox={false}
        targetFrameRate={30}
        style={{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0 }}
      >
        <VesselEntities />
        <RoutePolyline />
        <WizardOverlay />
        <ZoneLayer />
      </Viewer>
      <ScaleBar viewer={viewer} />
      <ElevationLegend viewer={viewer} />
      <PitchControl />
    </>
  );
}
