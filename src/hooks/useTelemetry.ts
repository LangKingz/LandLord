import { useEffect, useRef, useState } from 'react';
import { SystemTelemetryPayload, WifiConnectedEvent } from '../types/dragonland';

const DEFAULT_TELEMETRY: SystemTelemetryPayload = {
  hasBattery: false,
  batteryPercent: 100,
  isCharging: true,
  networkConnected: false,
  networkType: 'offline',
  networkName: 'Offline',
  pingMs: null,
  timestamp: Date.now(),
};

export function useTelemetry() {
  const [telemetry, setTelemetry] =
    useState<SystemTelemetryPayload>(DEFAULT_TELEMETRY);
  const [chargingFlash, setChargingFlash] = useState(false);
  const [wifiConnectedToast, setWifiConnectedToast] = useState<{
    ssid: string;
  } | null>(null);

  const hydratedRef = useRef(false);
  const prevChargingRef = useRef(true);
  const flashTimerRef = useRef<number | null>(null);
  const wifiTimerRef = useRef<number | null>(null);

  useEffect(() => {
    const api = window.dragonland;
    if (!api) return;

    const handleNext = (next: SystemTelemetryPayload) => {
      setTelemetry(next);

      if (!hydratedRef.current) {
        hydratedRef.current = true;
        prevChargingRef.current = next.isCharging;
        return;
      }

      if (!prevChargingRef.current && next.isCharging && next.hasBattery) {
        setChargingFlash(true);
        if (flashTimerRef.current !== null) {
          window.clearTimeout(flashTimerRef.current);
        }
        flashTimerRef.current = window.setTimeout(() => {
          setChargingFlash(false);
          flashTimerRef.current = null;
        }, 2500);
      }

      prevChargingRef.current = next.isCharging;
    };

    const handleWifiConnected = (event: WifiConnectedEvent) => {
      if (!event?.ssid) return;
      setWifiConnectedToast({ ssid: event.ssid });
      if (wifiTimerRef.current !== null) {
        window.clearTimeout(wifiTimerRef.current);
      }
      wifiTimerRef.current = window.setTimeout(() => {
        setWifiConnectedToast(null);
        wifiTimerRef.current = null;
      }, 2500);
    };

    let active = true;
    void api.getTelemetry().then((initial) => {
      if (active) handleNext(initial);
    });
    const unsubTelemetry = api.onTelemetryUpdate(handleNext);
    const unsubWifi = api.onWifiConnected(handleWifiConnected);

    return () => {
      active = false;
      unsubTelemetry();
      unsubWifi();
      if (flashTimerRef.current !== null) {
        window.clearTimeout(flashTimerRef.current);
      }
      if (wifiTimerRef.current !== null) {
        window.clearTimeout(wifiTimerRef.current);
      }
    };
  }, []);

  return {
    telemetry,
    chargingFlash,
    wifiConnectedToast,
  };
}
