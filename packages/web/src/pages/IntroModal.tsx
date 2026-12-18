import styles from "./IntroModal.module.css";

export function IntroModal({
  onClose,
  onSetupWizard,
}: {
  onClose: () => void;
  onSetupWizard: () => void;
}) {
  return (
    <div className={styles.overlay} onClick={onClose}>
      <div className={styles.modal} onClick={(e) => e.stopPropagation()}>
        <div className={styles.header}>
          <span className={styles.headerLabel}>Welcome to Meshtastic Foreman</span>
        </div>

        <div className={styles.body}>
          <p className={styles.lead}>
            Foreman is a local dashboard for your Meshtastic mesh network. It connects to your
            device over USB, shows every node on the mesh, and gives you messaging, map, and
            telemetry views — all from your browser.
          </p>

          <div className={styles.section}>
            <div className={styles.sectionTitle}>Getting started</div>
            <div className={styles.stepList}>
              <Step n="1" title="Connect a device">
                Plug your Meshtastic device in via USB. Set{" "}
                <code className={styles.code}>MESHTASTIC_PORT</code> in your{" "}
                <code className={styles.code}>.env</code> file (e.g.{" "}
                <code className={styles.code}>COM7</code> or{" "}
                <code className={styles.code}>/dev/ttyUSB0</code>) and the daemon will connect on
                startup. You can also connect manually via{" "}
                <strong className={styles.strong}>API → Devices</strong>.
              </Step>
              <Step n="2" title="Run the Setup Wizard">
                The wizard walks you through picking your LoRa region, enabling MQTT, and turning on
                optional features like Neighbor Info and Store & Forward. It lives in{" "}
                <strong className={styles.strong}>Settings → Device Config</strong>.
              </Step>
              <Step n="3" title="Explore your mesh">
                Once connected, nodes appear automatically. Use the tabs at the top to switch
                between views.
              </Step>
            </div>
          </div>

          <div className={styles.section}>
            <div className={styles.sectionTitle}>The main views</div>
            <div className={styles.pageGrid}>
              <PageCard
                name="Nodes"
                desc="Every node heard by your device — signal, battery, last seen."
              />
              <PageCard
                name="Map"
                desc="Geographic view of your mesh and MQTT nodes with coverage circles."
              />
              <PageCard name="Messages" desc="Send and receive direct and broadcast messages." />
              <PageCard
                name="Analytics"
                desc="SNR trends, hop counts, packet statistics, and telemetry."
              />
            </div>
          </div>

          <div className={styles.section}>
            <div className={styles.sectionTitle}>Tips</div>
            <ul className={styles.tips}>
              <li>
                The <strong className={styles.strong}>API</strong> header button shows connection
                status and lets you disconnect / reconnect a device.
              </li>
              <li>
                The <strong className={styles.strong}>MQTT</strong> header button toggles the
                gateway and filters nodes by region.
              </li>
              <li>
                The <strong className={styles.strong}>GPS</strong> header button shows your device's
                GPS fix details and lets you refresh its position.
              </li>
              <li>
                Click <strong className={styles.strong}>?</strong> in the header any time to reopen
                this guide.
              </li>
            </ul>
          </div>
        </div>

        <div className={styles.footer}>
          <button className={styles.skipBtn} onClick={onClose}>
            Skip for now
          </button>
          <button className={styles.wizardBtn} onClick={onSetupWizard}>
            Set up my device →
          </button>
        </div>
      </div>
    </div>
  );
}

function Step({ n, title, children }: { n: string; title: string; children: React.ReactNode }) {
  return (
    <div className={styles.stepRow}>
      <span className={styles.stepNum}>{n}</span>
      <div>
        <div className={styles.stepTitle}>{title}</div>
        <div className={styles.stepBody}>{children}</div>
      </div>
    </div>
  );
}

function PageCard({ name, desc }: { name: string; desc: string }) {
  return (
    <div className={styles.card}>
      <div className={styles.cardName}>{name}</div>
      <div className={styles.cardDesc}>{desc}</div>
    </div>
  );
}
