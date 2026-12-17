import styles from "./GpsFailedIndicator.module.css";

import type { DeviceInfo } from "@foreman/shared";

interface Props {
  devices: DeviceInfo[];
  onOpenDebug: () => void;
}

/** Keeps a hung radio visible on every page, without opening the device menu. */
export function GpsFailedIndicator({ devices, onOpenDebug }: Props) {
  const names = devices
    .filter((device) => device.gpsFailed && !device.notResponding)
    .map((device) => device.name);
  if (names.length === 0) return null;

  return (
    <span role="alert" className={styles.alert}>
      <button
        className={styles.indicator}
        title="Open the Debug page to diagnose this"
        onClick={onOpenDebug}
      >
        GPS no fix: {names.join(", ")}
      </button>
    </span>
  );
}
