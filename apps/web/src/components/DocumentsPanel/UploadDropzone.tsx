import { useRef, useState, type DragEvent } from "react";
import { Upload } from "lucide-react";

export const ACCEPT = ".pdf,.txt,.md,.csv,.png,.jpg,.jpeg";

export function UploadDropzone({
  onFiles,
  limitsText,
  large = false,
}: {
  onFiles: (files: File[]) => void;
  /** Helper text; " · " marks the only places it may wrap. */
  limitsText: string;
  /** The roomier version shown as the sidebar's empty state. */
  large?: boolean;
}) {
  const input = useRef<HTMLInputElement>(null);
  const [over, setOver] = useState(false);
  const depth = useRef(0);

  const onDrop = (e: DragEvent<HTMLButtonElement>) => {
    e.preventDefault();
    depth.current = 0;
    setOver(false);
    const files = Array.from(e.dataTransfer.files);
    if (files.length) onFiles(files);
  };

  return (
    <>
      <button
        type="button"
        className={`dropzone${large ? " dropzone--large" : ""}${over ? " is-over" : ""}`}
        onClick={() => input.current?.click()}
        onDragEnter={(e) => {
          e.preventDefault();
          depth.current += 1;
          setOver(true);
        }}
        onDragOver={(e) => e.preventDefault()}
        onDragLeave={() => {
          depth.current -= 1;
          if (depth.current <= 0) setOver(false);
        }}
        onDrop={onDrop}
      >
        <span className="dropzone__icon" aria-hidden>
          <Upload size={16} strokeWidth={1.75} />
        </span>
        <span className="dropzone__text">
          <span className="dropzone__title">{over ? "Drop to upload" : "Add documents"}</span>
          <span className="dropzone__limits">
            {limitsText.split(" · ").map((part, i) => (
              <span key={part}>
                {i > 0 && " · "}
                <span className="nowrap">{part}</span>
              </span>
            ))}
          </span>
        </span>
      </button>
      <input
        ref={input}
        id="file-input"
        className="visually-hidden"
        type="file"
        multiple
        accept={ACCEPT}
        aria-label="Upload documents"
        tabIndex={-1}
        onChange={(e) => {
          const files = Array.from(e.target.files ?? []);
          e.target.value = "";
          if (files.length) onFiles(files);
        }}
      />
    </>
  );
}
