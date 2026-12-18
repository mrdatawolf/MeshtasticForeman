// The "API Reference" modal: renders API_PROMISES.md from the repo root with
// themed markdown elements. Opened from the shell's settings menu.
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";

import apiPromisesRaw from "../../../../../API_PROMISES.md?raw";

import styles from "./ApiDocsModal.module.css";

export function ApiDocsModal({ onClose }: { onClose: () => void }) {
  return (
    <div className={styles.modalOverlay} onClick={onClose}>
      <div className={styles.modalPanel} onClick={(event) => event.stopPropagation()}>
        <div className={styles.modalHeader}>
          <span className={styles.modalTitle}>API Reference</span>
          <button onClick={onClose} className={styles.modalClose}>
            ✕ close
          </button>
        </div>
        <div className={styles.modalBody}>
          <ReactMarkdown remarkPlugins={[remarkGfm]} components={mdComponents}>
            {apiPromisesRaw}
          </ReactMarkdown>
        </div>
      </div>
    </div>
  );
}

const mdComponents: React.ComponentProps<typeof ReactMarkdown>["components"] = {
  h1: ({ children }) => <h1 className={styles.mdH1}>{children}</h1>,
  h2: ({ children }) => <h2 className={styles.mdH2}>{children}</h2>,
  h3: ({ children }) => <h3 className={styles.mdH3}>{children}</h3>,
  h4: ({ children }) => <h4 className={styles.mdH4}>{children}</h4>,
  p: ({ children }) => <p className={styles.mdP}>{children}</p>,
  a: ({ href, children }) => (
    <a href={href} className={styles.mdA} target="_blank" rel="noreferrer">
      {children}
    </a>
  ),
  strong: ({ children }) => <strong className={styles.mdStrong}>{children}</strong>,
  code: ({ children, className }) =>
    className?.startsWith("language-") ? (
      <code className={styles.mdCodeBlock}>{children}</code>
    ) : (
      <code className={styles.mdCodeInline}>{children}</code>
    ),
  pre: ({ children }) => <pre className={styles.mdPre}>{children}</pre>,
  blockquote: ({ children }) => <blockquote className={styles.mdBlockquote}>{children}</blockquote>,
  hr: () => <hr className={styles.mdHr} />,
  ul: ({ children }) => <ul className={styles.mdUl}>{children}</ul>,
  ol: ({ children }) => <ol className={styles.mdOl}>{children}</ol>,
  li: ({ children }) => <li className={styles.mdLi}>{children}</li>,
  table: ({ children }) => (
    <div className={styles.mdTableWrap}>
      <table className={styles.mdTable}>{children}</table>
    </div>
  ),
  thead: ({ children }) => <thead className={styles.mdThead}>{children}</thead>,
  th: ({ children }) => <th className={styles.mdTh}>{children}</th>,
  td: ({ children }) => <td className={styles.mdTd}>{children}</td>,
  tr: ({ children }) => <tr className={styles.mdTr}>{children}</tr>,
};
