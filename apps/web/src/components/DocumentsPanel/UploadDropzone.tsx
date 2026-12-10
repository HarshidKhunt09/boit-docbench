import { useRef, useState, type DragEvent } from "react";
import { Upload } from "lucide-react";

const ACCEPT = ".pdf,.txt,.md,.csv,.png,.jpg,.jpeg";

export function UploadDropzone({
  onFiles,
  limitsText,
  compact,
}: {
  onFiles: (files: File[]) => void;
  limitsText: string;
  compact: boolean;
}) {
  const input = useRef<HTMLInputElement>(null);
  const [over, setOver] = useState(false);
  const depth = useRef(0);

  const onDrop = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    depth.current = 0;
    setOver(false);
    const files = Array.from(e.dataTransfer.files);
    if (files.length) onFiles(files);
  };

  return (
    <div
      className={`dropzone${over ? " dropzone--over" : ""}${compact ? " dropzone--compact" : ""}`}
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
      <Upload size={compact ? 15 : 18} className="dropzone__icon" aria-hidden />
      <div className="dropzone__text">
        <span>
          Drop files or{" "}
          <button type="button" className="link" onClick={() => input.current?.click()}>
            browse
          </button>
        </span>
        <span className="dropzone__limits">{limitsText}</span>
      </div>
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
    </div>
  );
}
