import { TransportNodeSerial } from "@meshtastic/transport-node-serial";
import { SerialPort } from "serialport";

/** Avoid the upstream factory's close() on a port whose open failed. */
export function openSerialTransport(path: string, baudRate: number): Promise<TransportNodeSerial> {
  return new Promise((resolve, reject) => {
    const port = new SerialPort({ path, baudRate, autoOpen: false });
    // Supplying the callback makes serialport deliver open failures here rather
    // than emitting an error. No handle exists to close on this failure path.
    port.open((error) => {
      if (error) {
        reject(error);
        return;
      }
      resolve(new TransportNodeSerial(port));
    });
  });
}
